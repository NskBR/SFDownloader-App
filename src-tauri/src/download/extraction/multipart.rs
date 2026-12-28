//! Multipart RARs join only after the HTTP engine has closed and renamed each part.
use super::*;
use crate::database::models::DownloadTask;
use crate::download::paths;
use std::collections::BTreeMap;
use std::sync::Arc;
use tauri::{AppHandle, Emitter};
use unrar_ng::{
    error::{Code, UnrarError},
    Archive, VolumeInfo,
};

pub(crate) fn part(name: &str) -> Option<(&str, u32)> {
    let lower = name.to_ascii_lowercase();
    let (base, digits) = lower.strip_suffix(".rar")?.rsplit_once(".part")?;
    if base.is_empty() || !digits.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    Some((&name[..base.len()], digits.parse().ok().filter(|n| *n > 0)?))
}

#[derive(Clone)]
struct Volume {
    id: String,
    path: PathBuf,
    expected: Option<u64>,
    delete: bool,
}
#[derive(Default)]
struct Group {
    parts: BTreeMap<u32, Volume>,
    armed: bool,
    password: Option<String>,
}
type Groups = HashMap<(PathBuf, String), Arc<tokio::sync::Mutex<Group>>>;
static GROUPS: LazyLock<Mutex<Groups>> = LazyLock::new(|| Mutex::new(HashMap::new()));

enum Failure {
    Missing(u32),
    Password,
    Damaged,
    Other(String),
}
impl Failure {
    fn message(&self) -> String {
        match self {
            Self::Missing(n) => format!("Aguardando partes do arquivo · falta a parte {n}"),
            Self::Password => "Erro na extração: Senha incorreta ou ausente.".into(),
            Self::Damaged => "Erro na extração: Volume RAR corrompido ou incompleto.".into(),
            Self::Other(s) => format!("Erro na extração: {s}"),
        }
    }
}
impl From<String> for Failure {
    fn from(s: String) -> Self {
        Self::Other(s)
    }
}
impl From<io::Error> for Failure {
    fn from(e: io::Error) -> Self {
        Self::Other(e.to_string())
    }
}
fn classify(error: UnrarError, next: Option<u32>) -> Failure {
    match error.code {
        Code::MissingPassword | Code::BadPassword => Failure::Password,
        Code::EOpen if next.is_some() => Failure::Missing(next.unwrap()),
        Code::BadData | Code::BadArchive | Code::UnknownFormat | Code::ERead => Failure::Damaged,
        _ => Failure::Other(error.to_string()),
    }
}
fn archive<'a>(path: &'a Path, password: Option<&'a str>) -> Archive<'a> {
    match password {
        Some(p) => Archive::with_password(path, p),
        None => Archive::new(path),
    }
}

// UnRAR may treat EOF like end-of-archive. Check the actual ENDARC block on
// clear RAR5 headers. For encrypted headers and RAR4, let UnRAR follow the chain.
fn continuation(path: &Path, number: u32) -> Result<Option<bool>, Failure> {
    use std::io::{Read, Seek, SeekFrom};
    fn vint(reader: &mut impl Read) -> Result<u64, Failure> {
        let mut value = 0;
        for shift in (0..64).step_by(7) {
            let mut buf = [0];
            reader.read_exact(&mut buf).map_err(|_| Failure::Damaged)?;
            if shift == 63 && buf[0] > 1 {
                return Err(Failure::Damaged);
            }
            value |= u64::from(buf[0] & 127) << shift;
            if buf[0] & 128 == 0 {
                return Ok(value);
            }
        }
        Err(Failure::Damaged)
    }
    let mut f = fs::File::open(path)?;
    let len = f.metadata()?.len();
    let mut signature = [0; 8];
    f.read_exact(&mut signature).map_err(|_| Failure::Damaged)?;
    if signature != *b"Rar!\x1a\x07\x01\x00" {
        return Ok(None);
    }
    let mut main = false;
    loop {
        let mut crc = [0; 4];
        f.read_exact(&mut crc).map_err(|_| Failure::Damaged)?;
        let start = f.stream_position()?;
        let size = vint(&mut f)?;
        let prefix = f.stream_position()? - start;
        if prefix > 3 || size > 2 * 1024 * 1024 {
            return Err(Failure::Damaged);
        }
        f.seek(SeekFrom::Start(start))?;
        let mut block = vec![0; (size + prefix) as usize];
        f.read_exact(&mut block).map_err(|_| Failure::Damaged)?;
        let mut check = flate2::Crc::new();
        check.update(&block);
        if check.sum() != u32::from_le_bytes(crc) {
            return Err(Failure::Damaged);
        }
        let mut header = &block[prefix as usize..];
        let kind = vint(&mut header)?;
        let flags = vint(&mut header)?;
        if flags & 1 != 0 {
            vint(&mut header)?;
        }
        let data = if flags & 2 != 0 {
            vint(&mut header)?
        } else {
            0
        };
        let end = f
            .stream_position()?
            .checked_add(data)
            .filter(|end| *end <= len)
            .ok_or(Failure::Damaged)?;
        match kind {
            4 if !main => return Ok(None),
            1 if !main => {
                let archive_flags = vint(&mut header)?;
                let index = if archive_flags & 2 != 0 {
                    vint(&mut header)?
                } else {
                    0
                };
                if index != u64::from(number - 1) {
                    return Err(Failure::Damaged);
                }
                main = true;
            }
            5 if main => return Ok(Some(vint(&mut header)? & 1 != 0)),
            _ if !main => return Err(Failure::Damaged),
            _ => {}
        }
        if data > 0 {
            f.seek(SeekFrom::Start(end))?;
        }
    }
}

struct Output {
    path: PathBuf,
    read: u64,
}

// Only expose finished, validated volumes to UnRAR's automatic next-file lookup.
// Same-directory links avoid copying the archive and normalize part1/part01.
fn process(parts: &BTreeMap<u32, Volume>, password: Option<&str>) -> Result<Output, Failure> {
    let first = parts.get(&1).ok_or(Failure::Missing(1))?;
    let folder = first.path.parent().ok_or(Failure::Damaged)?;
    let view = tempfile::Builder::new()
        .prefix(".sf-rar-")
        .tempdir_in(folder)?;
    let mut compressed = 0u64;
    let mut next = 1;
    for (&n, v) in parts {
        if n != next {
            return Err(Failure::Missing(next));
        }
        if !v.path.try_exists()? {
            return Err(Failure::Missing(n));
        }
        let path = paths::canonical_existing_file(&v.path)?;
        if path.parent() != Some(folder) {
            return Err(Failure::Damaged);
        }
        let length = fs::metadata(&path)?.len();
        if length == 0 || v.expected.is_some_and(|size| size != length) {
            return Err(Failure::Damaged);
        }
        match continuation(&path, n)? {
            Some(true) if n as usize == parts.len() => return Err(Failure::Missing(n + 1)),
            Some(false) if n as usize != parts.len() => return Err(Failure::Damaged),
            _ => {}
        }
        compressed = compressed.saturating_add(length);
        next += 1;
    }
    for (&n, v) in parts {
        let path = paths::canonical_existing_file(&v.path)?;
        if path.parent() != Some(folder) {
            return Err(Failure::Damaged);
        }
        let alias = view.path().join(format!("set.part{n}.rar"));
        if fs::hard_link(&path, &alias).is_err() {
            fs::copy(&path, &alias)?;
        }
    }
    let entry = view.path().join("set.part1.rar");
    let listing = archive(&entry, password)
        .open_for_listing_split()
        .map_err(|e| classify(e, None))?;
    if !listing.has_encrypted_headers()
        && !matches!(listing.volume_info(), VolumeInfo::First)
        && !(parts.len() == 1 && matches!(listing.volume_info(), VolumeInfo::None))
    {
        return Err(Failure::Damaged);
    }
    let mut count = 0;
    let mut expanded = 0u64;
    let mut split = false;
    // RARReadHeaderEx follows ENDARC.NextVolume even between two distinct files.
    // RARProcessFile also follows SplitAfter. EOpen here means the next link is absent.
    for item in listing {
        let header = item.map_err(|e| classify(e, Some(next)))?;
        if !safe_archive_path(&header.filename) {
            return Err("O RAR contém um caminho inseguro.".to_owned().into());
        }
        if header.is_split_before() != split {
            return Err(Failure::Damaged);
        }
        if !header.is_split_before() {
            count += 1;
            expanded = expanded.saturating_add(header.unpacked_size);
            validate_archive_size(count, expanded, compressed)?;
        }
        split = header.is_split_after();
    }
    if split {
        return Err(Failure::Missing(next));
    }
    if count == 0 {
        return Err(Failure::Damaged);
    }
    // Test the full chain without writing output. This also validates payload-only passwords.
    let mut cursor = archive(&entry, password)
        .open_for_processing()
        .map_err(|e| classify(e, None))?;
    while let Some(file) = cursor.read_header().map_err(|e| classify(e, Some(next)))? {
        cursor = file.test().map_err(|e| classify(e, Some(next)))?;
    }
    let reader = archive(&entry, password)
        .open_for_processing()
        .map_err(|e| classify(e, None))?;
    let (destination, temporary) = prepare_extraction_destination(&first.path)?;
    if let Err(error) = reader.extract_all(&temporary) {
        cleanup_extraction_dir(temporary);
        return Err(classify(error, None));
    }
    Ok(Output {
        path: finish_extraction(destination, temporary)?,
        read: compressed,
    })
}

// The per-set lock covers admission, inspection, extraction and publication. Different
// sets share the existing extraction semaphore, not each other's pending state.
async fn admit(
    key: (PathBuf, String),
    number: u32,
    volume: Volume,
    request: Option<Option<String>>,
    retry: bool,
    mut notify: impl FnMut(&str, &str),
) -> Result<(i64, i64), String> {
    let group = GROUPS
        .lock()
        .map_err(|_| "Fila de volumes indisponível.")?
        .entry(key.clone())
        .or_default()
        .clone();
    let mut state = group.lock().await;
    if extraction_status(volume.id.clone()).is_some_and(|s| s.starts_with("Extração concluída"))
    {
        return Ok((0, 0));
    }
    if retry && !state.parts.get(&number).is_some_and(|v| v.id == volume.id) {
        return Err("Não há uma extração pendente para este conjunto.".into());
    }
    if let Some(password) = request {
        state.armed = true;
        if password.is_some() {
            state.password = password;
        }
    }
    if !retry {
        state.parts.insert(number, volume);
    }
    if !state.armed {
        return Ok((0, 0));
    }
    let parts = state.parts.clone();
    let publish = |notify: &mut dyn FnMut(&str, &str), message: &str| {
        for v in parts.values() {
            save_result(&v.id, message.to_owned());
            notify(&v.id, message);
        }
    };
    let mut next = 1;
    for n in parts.keys() {
        if *n != next {
            publish(&mut notify, &Failure::Missing(next).message());
            return Ok((0, 0));
        }
        next += 1;
    }
    let _permit = EXTRACTION_PERMIT
        .acquire()
        .await
        .map_err(|_| "Fila de extração encerrada.")?;
    let snapshot = parts.clone();
    let password = state.password.clone();
    let result = tauri::async_runtime::spawn_blocking(move || {
        let _guard = BackgroundResourceGuard::enter();
        process(&snapshot, password.as_deref())
    })
    .await
    .map_err(|e| e.to_string())?;
    match result {
        Err(error) => {
            if !matches!(error, Failure::Missing(_)) {
                state.password = None;
            }
            publish(&mut notify, &error.message());
            Ok((0, 0))
        }
        Ok(output) => {
            let written = extracted_size(output.path.clone()).await;
            publish(
                &mut notify,
                &format!("Extração concluída em {}", output.path.display()),
            );
            for v in parts.values().filter(|v| v.delete) {
                if let Ok(path) = paths::validate_destructive_path(&key.0, &v.path) {
                    let _ = tokio::fs::remove_file(path).await;
                }
            }
            state.password = None;
            GROUPS
                .lock()
                .map_err(|_| "Fila de volumes indisponível.")?
                .remove(&key);
            Ok((output.read as i64, written as i64))
        }
    }
}

pub(crate) async fn handle(
    app: &AppHandle,
    task: &DownloadTask,
    request: Option<Option<String>>,
    retry: bool,
) -> Result<(i64, i64), String> {
    let path =
        paths::validate_destructive_path(Path::new(&task.save_path), Path::new(&task.final_path))?;
    let (base, number) = path
        .file_name()
        .and_then(|s| s.to_str())
        .and_then(part)
        .ok_or("Nome de volume inválido.")?;
    let key = (
        path.parent().ok_or("Pasta inválida.")?.to_owned(),
        base.to_lowercase(),
    );
    let volume = Volume {
        id: task.id.clone(),
        path,
        expected: task.file_size.filter(|s| *s > 0).map(|s| s as u64),
        delete: task.delete_archive_after_extract && request.is_some(),
    };
    admit(key, number, volume, request, retry, |id, message| {
        let _ = app.emit("archive-status", (id, message));
    })
    .await
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn names() {
        assert_eq!(part("jogo.part1.rar"), Some(("jogo", 1)));
        assert_eq!(part("jogo.PART01.RAR"), Some(("jogo", 1)));
        assert_eq!(part("jogo.rar"), None);
        assert_eq!(part("jogo.part0.rar"), None);
    }
    fn fixture(dir: &Path, flavor: &str, n: u32) -> Volume {
        let src = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("tests/fixtures/rar")
            .join(format!("{flavor}.part{n}.rar"));
        let path = dir.join(format!("jogo.part{n:02}.rar"));
        let expected = Some(fs::copy(src, &path).unwrap());
        Volume {
            id: uuid::Uuid::new_v4().to_string(),
            path,
            expected,
            delete: false,
        }
    }
    #[tokio::test]
    async fn library_verifies_chain_and_password() {
        let _permit = EXTRACTION_PERMIT.acquire().await.unwrap();
        for flavor in ["plain", "secret", "data"] {
            let temp = tempfile::tempdir().unwrap();
            let dir = temp.path().canonicalize().unwrap();
            let mut parts = BTreeMap::new();
            let pass = (flavor != "plain").then_some("test212");
            for n in 1..=3 {
                parts.insert(n, fixture(&dir, flavor, n));
                if n < 3 {
                    match process(&parts, pass) {
                        Err(Failure::Missing(m)) => assert_eq!(m, n + 1),
                        Err(e) => panic!("{flavor} {n}: {}", e.message()),
                        Ok(_) => panic!("premature output"),
                    }
                }
            }
            if pass.is_some() {
                for wrong in [None, Some("wrong")] {
                    match process(&parts, wrong) {
                        Err(Failure::Password) => (),
                        Err(e) => panic!("{flavor}: {}", e.message()),
                        Ok(_) => panic!("unexpected extraction"),
                    }
                }
            }
            let output =
                process(&parts, pass).unwrap_or_else(|e| panic!("{flavor}: {}", e.message()));
            let bytes = fs::read(output.path.join("sample.bin")).unwrap();
            assert_eq!(bytes, (0..=255u8).cycle().take(81920).collect::<Vec<_>>());
        }
    }

    #[tokio::test]
    async fn concurrent_out_of_order() {
        let temp = tempfile::tempdir().unwrap();
        let dir = temp.path().canonicalize().unwrap();
        let key = (dir.clone(), "jogo".to_owned());
        let last = fixture(&dir, "plain", 3);
        let id = last.id.clone();
        admit(key.clone(), 3, last, Some(None), false, |_, _| {})
            .await
            .unwrap();
        assert!(extraction_status(id.clone()).unwrap().ends_with("parte 1"));
        let (a, b) = tokio::join!(
            admit(
                key.clone(),
                1,
                fixture(&dir, "plain", 1),
                Some(None),
                false,
                |_, _| {}
            ),
            admit(
                key,
                2,
                fixture(&dir, "plain", 2),
                Some(None),
                false,
                |_, _| {}
            )
        );
        assert_ne!(a.unwrap().0 > 0, b.unwrap().0 > 0);
        assert!(extraction_status(id)
            .unwrap()
            .starts_with("Extração concluída"));
    }
    #[tokio::test]
    async fn gap_and_retry() {
        let temp = tempfile::tempdir().unwrap();
        let dir = temp.path().canonicalize().unwrap();
        let key = (dir.clone(), "jogo".to_owned());
        let first = fixture(&dir, "secret", 1);
        for n in [3, 1, 2] {
            let v = if n == 1 {
                first.clone()
            } else {
                fixture(&dir, "secret", n)
            };
            admit(
                key.clone(),
                n,
                v,
                Some(Some("wrong".into())),
                false,
                |_, _| {},
            )
            .await
            .unwrap();
            if n == 1 {
                assert!(extraction_status(first.id.clone())
                    .unwrap()
                    .ends_with("parte 2"));
            }
        }
        assert!(extraction_status(first.id.clone())
            .unwrap()
            .contains("Senha"));
        assert!(
            admit(key, 1, first, Some(Some("test212".into())), true, |_, _| {})
                .await
                .unwrap()
                .0
                > 0
        );
    }
    #[tokio::test]
    async fn corruption() {
        let _permit = EXTRACTION_PERMIT.acquire().await.unwrap();
        let temp = tempfile::tempdir().unwrap();
        let dir = temp.path().canonicalize().unwrap();
        let parts: BTreeMap<_, _> = (1..=3).map(|n| (n, fixture(&dir, "plain", n))).collect();
        let path = &parts[&2].path;
        let mut bytes = fs::read(path).unwrap();
        bytes[1000] ^= 1;
        fs::write(path, bytes).unwrap();
        assert!(matches!(process(&parts, None), Err(Failure::Damaged)));
    }

    #[tokio::test]
    async fn rejects_missing_end_header() {
        let _permit = EXTRACTION_PERMIT.acquire().await.unwrap();
        let temp = tempfile::tempdir().unwrap();
        let dir = temp.path().canonicalize().unwrap();
        let mut parts: BTreeMap<_, _> = (1..=3).map(|n| (n, fixture(&dir, "plain", n))).collect();
        let last = parts.get_mut(&3).unwrap();
        last.expected = None;
        let f = fs::OpenOptions::new().write(true).open(&last.path).unwrap();
        f.set_len(f.metadata().unwrap().len() - 8).unwrap();
        drop(f);
        assert!(matches!(process(&parts, None), Err(Failure::Damaged)));
    }
}
