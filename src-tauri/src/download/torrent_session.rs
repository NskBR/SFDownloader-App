use librqbit::dht::DhtPersistenceConfig;
use librqbit::{
    AddTorrent, AddTorrentOptions, DhtSessionConfig, ManagedTorrent, Session, SessionOptions,
};
use std::{
    path::{Path, PathBuf},
    sync::Arc,
};
use tokio::sync::RwLock;

pub fn persistence_root() -> PathBuf {
    std::env::var_os("LOCALAPPDATA")
        .or_else(|| std::env::var_os("APPDATA"))
        .map(PathBuf::from)
        .unwrap_or_else(std::env::temp_dir)
        .join("SF Downloader")
        .join("torrent-session")
}

pub fn cached_torrent_path(info_hash: &str) -> PathBuf {
    persistence_root().join(format!("{info_hash}.torrent"))
}

pub fn preferred_restore_source(info_hash: &str, original_source: &str) -> String {
    let cached = cached_torrent_path(info_hash);
    if cached.is_file() {
        cached.to_string_lossy().into_owned()
    } else {
        original_source.to_string()
    }
}

pub fn cache_metainfo(info_hash: &str, bytes: &[u8]) -> Result<PathBuf, String> {
    if bytes.is_empty() {
        return Err("Metadados vazios não podem ser armazenados.".into());
    }
    let root = persistence_root();
    std::fs::create_dir_all(&root)
        .map_err(|error| format!("Falha ao preparar cache do torrent: {error}"))?;
    let target = cached_torrent_path(info_hash);
    if target.metadata().is_ok_and(|metadata| metadata.len() > 0) {
        return Ok(target);
    }
    let temporary = root.join(format!("{info_hash}.{}.tmp", uuid::Uuid::new_v4()));
    std::fs::write(&temporary, bytes)
        .map_err(|error| format!("Falha ao gravar metadados do torrent: {error}"))?;
    if target.exists() {
        let _ = std::fs::remove_file(&target);
    }
    std::fs::rename(&temporary, &target).map_err(|error| {
        let _ = std::fs::remove_file(&temporary);
        format!("Falha ao concluir cache do torrent: {error}")
    })?;
    Ok(target)
}

pub async fn get_or_create(
    slot: &Arc<RwLock<Option<Arc<Session>>>>,
    default_output_dir: &Path,
) -> Result<Arc<Session>, String> {
    let mut guard = slot.write().await;
    if let Some(session) = guard.as_ref() {
        return Ok(session.clone());
    }
    let mut persistence_root = persistence_root();
    if cfg!(test) {
        persistence_root = default_output_dir
            .join("torrent-session")
            .join(uuid::Uuid::new_v4().to_string());
    }
    std::fs::create_dir_all(&persistence_root)
        .map_err(|error| format!("Falha ao preparar persistência do motor Torrent: {error}"))?;
    let opts = SessionOptions {
        dht: Some(DhtSessionConfig {
            persistence: Some(DhtPersistenceConfig {
                config_filename: Some(persistence_root.join("dht.json")),
                ..Default::default()
            }),
            ..Default::default()
        }),
        // O SFDownloader restaura torrents pelo próprio banco de dados. Ativar
        // também a persistência de sessão do librqbit duplica essa responsabilidade
        // e pode bloquear a inicialização ao tentar reabrir handles temporários.
        persistence: None,
        fastresume: false,
        ..Default::default()
    };
    let session = match Session::new_with_opts(default_output_dir.to_path_buf(), opts).await {
        Ok(session) => session,
        Err(persistent_error) => {
            // Um encerramento forçado ou outra instância de desenvolvimento pode
            // deixar ocupada a porta gravada pelo DHT. Não inutilize o Torrent por
            // isso: reinicie o DHT em uma porta livre. A restauração dos downloads
            // continua sendo feita pelo banco de dados do SFDownloader.
            crate::commands::debug::log_warn(
                "torrent",
                "A persistência DHT falhou; o motor será reiniciado sem persistência.",
                Some(persistent_error.to_string()),
                None,
                None,
                None,
            );
            let fallback_opts = SessionOptions {
                dht: Some(DhtSessionConfig {
                    persistence: None,
                    ..Default::default()
                }),
                persistence: None,
                fastresume: false,
                ..Default::default()
            };
            Session::new_with_opts(default_output_dir.to_path_buf(), fallback_opts)
                .await
                .map_err(|fallback_error| {
                    format!(
                        "Falha ao inicializar motor Torrent: {fallback_error} (DHT persistente: {persistent_error})"
                    )
                })?
        }
    };
    *guard = Some(session.clone());
    Ok(session)
}

pub async fn add_handle(
    session: &Arc<Session>,
    source: &str,
    output_dir: &Path,
    paused: bool,
    only_files: Option<Vec<usize>>,
) -> Result<Arc<ManagedTorrent>, String> {
    add_handle_impl(
        session,
        source,
        output_dir,
        paused,
        only_files,
        Default::default(),
        false,
    )
    .await
}
pub async fn add_handle_with_limits(
    session: &Arc<Session>,
    source: &str,
    output_dir: &Path,
    paused: bool,
    only_files: Option<Vec<usize>>,
    limits: librqbit::limits::LimitsConfig,
) -> Result<Arc<ManagedTorrent>, String> {
    // Restored paused tasks must not scan their payload until the user resumes.
    add_handle_impl(
        session, source, output_dir, paused, only_files, limits, true,
    )
    .await
}
async fn add_handle_impl(
    session: &Arc<Session>,
    source: &str,
    output_dir: &Path,
    paused: bool,
    only_files: Option<Vec<usize>>,
    limits: librqbit::limits::LimitsConfig,
    defer_initial_check: bool,
) -> Result<Arc<ManagedTorrent>, String> {
    use librqbit::storage::StorageFactoryExt;
    let opts = AddTorrentOptions {
        ratelimits: limits,
        storage_factory: Some(
            super::torrent_io::MeteredStorageFactory {
                output_dir: output_dir.to_path_buf(),
            }
            .boxed(),
        ),
        output_folder: Some(output_dir.to_string_lossy().to_string()),
        overwrite: true,
        paused,
        defer_initial_check,
        only_files,
        ..Default::default()
    };
    let response = if source.starts_with("magnet:") {
        session
            .add_torrent(AddTorrent::from_url(source), Some(opts))
            .await
    } else {
        let bytes = std::fs::read(source)
            .map_err(|_| "Não foi possível ler os metadados deste torrent.".to_string())?;
        session
            .add_torrent(AddTorrent::from_bytes(bytes), Some(opts))
            .await
    }
    .map_err(|error| format!("Falha ao adicionar torrent: {error}"))?;
    response
        .into_handle()
        .ok_or_else(|| "Torrents em lista não suportados".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;

    #[tokio::test]
    async fn restart_reuses_only_unchanged_verified_pieces() {
        const PIECE: usize = 16 * 1024;
        let root = std::env::temp_dir().join(format!("sf-restart-{}", uuid::Uuid::new_v4()));
        let output = root.join("out");
        std::fs::create_dir_all(&output).unwrap();
        let source = root.join("sample.bin");
        let payload = output.join("sample.bin");
        let mut bytes = vec![13u8; 512 * PIECE];
        std::fs::write(&source, &bytes).unwrap();
        bytes.truncate(400 * PIECE);
        std::fs::write(&payload, &bytes).unwrap();
        let torrent = librqbit::create_torrent(
            &source, librqbit::CreateTorrentOptions {piece_length:Some(PIECE as u32),..Default::default()},
            &librqbit::spawn_utils::BlockingSpawner::new(1),
        ).await.unwrap();
        let meta = root.join("sample.torrent");
        std::fs::write(&meta, torrent.as_bytes().unwrap()).unwrap();
        for attempt in 0..3 {
            if attempt == 2 {
                bytes[100 * PIECE] ^= 1;
                std::fs::write(&payload, &bytes).unwrap();
            }
            let session = Session::new_with_opts(output.clone(), SessionOptions {
                dht:None,disable_trackers:true,listen:None,persistence:None,..Default::default()
            }).await.unwrap();
            let handle = add_handle_with_limits(&session,meta.to_str().unwrap(),&output,true,None,Default::default()).await.unwrap();
            session.unpause(&handle).await.unwrap();
            tokio::time::timeout(Duration::from_secs(20),handle.wait_until_initialized()).await.unwrap().unwrap();
            let hash = super::super::torrent_metadata::sanitize_info_hash(&format!("{:?}",handle.info_hash()));
            let read = super::super::torrent_io::totals(&hash).unwrap().0;
            let verified = handle.stats().progress_bytes;
            println!("restart test {attempt}: read={read} verified={verified}");
            assert_eq!(verified, (if attempt==2 {399} else {400} * PIECE) as u64);
            if attempt==1 { assert_eq!(read,(2*PIECE) as u64); }
            else { assert_eq!(read,bytes.len() as u64); }
            session.pause(&handle).await.unwrap();
            session.delete(librqbit::api::TorrentIdOrHash::Id(handle.id()),false).await.unwrap();
            drop(handle);
            session.stop().await;
            drop(session);
        }
        std::fs::remove_dir_all(root).unwrap();
    }

    #[tokio::test]
    async fn restored_paused_torrent_reads_nothing_until_explicit_resume() {
        let root = std::env::temp_dir().join(format!("sf-deferred-check-{}", uuid::Uuid::new_v4()));
        let output = root.join("output");
        std::fs::create_dir_all(&output).unwrap();
        let source = root.join("pack.bin");
        std::fs::write(&source, vec![7u8; 128 * 1024]).unwrap();
        // An incomplete existing file must be checked, never treated as complete.
        std::fs::write(output.join("pack.bin"), vec![7u8; 64 * 1024]).unwrap();
        let torrent = librqbit::create_torrent(
            &source,
            librqbit::CreateTorrentOptions {
                piece_length: Some(16384),
                ..Default::default()
            },
            &librqbit::spawn_utils::BlockingSpawner::new(1),
        )
        .await
        .unwrap();
        let metainfo = root.join("pack.torrent");
        std::fs::write(&metainfo, torrent.as_bytes().unwrap()).unwrap();
        let session = Session::new_with_opts(
            output.clone(),
            SessionOptions {
                dht: None,
                disable_trackers: true,
                listen: None,
                persistence: None,
                ..Default::default()
            },
        )
        .await
        .unwrap();
        let handle = add_handle_with_limits(
            &session,
            metainfo.to_str().unwrap(),
            &output,
            true,
            None,
            librqbit::limits::LimitsConfig {
                upload_bps: std::num::NonZeroU32::new(32768),
                ..Default::default()
            },
        )
        .await
        .unwrap();
        let hash = super::super::torrent_metadata::sanitize_info_hash(&format!(
            "{:?}",
            handle.info_hash()
        ));

        assert!(
            tokio::time::timeout(Duration::from_millis(250), handle.wait_until_initialized())
                .await
                .is_err()
        );
        assert!(handle.is_paused());
        assert_eq!(handle.stats().progress_bytes, 0);
        assert_eq!(
            super::super::torrent_io::totals(&hash),
            Some((0, 0)),
            "restoring paused must not read or write payloads"
        );
        assert_eq!(handle.upload_limit().unwrap().get(), 32768);

        session
            .update_only_files(&handle, &std::collections::HashSet::from([0]))
            .await
            .unwrap();
        assert_eq!(handle.only_files(), Some(vec![0]));
        assert_eq!(super::super::torrent_io::totals(&hash), Some((0, 0)));

        session.unpause(&handle).await.unwrap();
        assert!(matches!(
            handle.stats().state,
            librqbit::TorrentStatsState::Initializing { paused: false }
        ));
        tokio::time::timeout(Duration::from_secs(10), handle.wait_until_initialized())
            .await
            .unwrap()
            .unwrap();
        assert!(super::super::torrent_io::totals(&hash).unwrap().0 > 0);
        assert!(!handle.stats().finished);
        assert_eq!(handle.stats().progress_bytes, 64 * 1024);
        assert!(matches!(
            handle.stats().state,
            librqbit::TorrentStatsState::Live
        ));
        assert_eq!(handle.upload_limit().unwrap().get(), 32768);

        session.pause(&handle).await.unwrap();
        let io_after_pause = super::super::torrent_io::totals(&hash);
        tokio::time::sleep(Duration::from_millis(100)).await;
        assert_eq!(super::super::torrent_io::totals(&hash), io_after_pause);
        session.unpause(&handle).await.unwrap();
        assert!(matches!(handle.stats().state, librqbit::TorrentStatsState::Live));
        assert_eq!(super::super::torrent_io::totals(&hash), io_after_pause);
        session.pause(&handle).await.unwrap();
        let mut edited = vec![7u8; 64 * 1024];
        edited[20000] = 9;
        std::fs::write(output.join("pack.bin"), &edited).unwrap();
        session.unpause(&handle).await.unwrap();
        tokio::time::timeout(Duration::from_secs(10),handle.wait_until_initialized()).await.unwrap().unwrap();
        assert_eq!(handle.stats().progress_bytes, 48 * 1024);
        session.pause(&handle).await.unwrap();
        session
            .delete(librqbit::api::TorrentIdOrHash::Id(handle.id()), false)
            .await
            .unwrap();
        drop(handle);
        session.stop().await;
        drop(session);
        std::fs::remove_dir_all(root).unwrap();
    }
}
