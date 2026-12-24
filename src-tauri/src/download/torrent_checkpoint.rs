//! Private resume hints. Never store a second torrent session or trust byte counts.
use sha2::{Digest, Sha256};
use std::{
    fs,
    path::{Path, PathBuf},
    time::UNIX_EPOCH,
};

#[derive(Clone)]
pub struct Checkpoint {
    path: PathBuf,
    key: [u8; 32],
    paused: std::sync::Arc<std::sync::Mutex<Option<[u8; 32]>>>,
}

impl Checkpoint {
    pub fn new(hash: &str, dir: &Path) -> Self {
        let mut h = Sha256::new();
        h.update(b"sf-verified-v1");
        h.update(hash.as_bytes());
        h.update(dir.as_os_str().as_encoded_bytes());
        let key = h.finalize();
        #[cfg(test)]
        let root = dir.join(".sf-test-cache");
        #[cfg(not(test))]
        let root = super::torrent_session::persistence_root().join("verified");
        Self {
            path: root.join(format!("{key:x}.bits")),
            key: key.into(),
            paused: Default::default(),
        }
    }

    pub fn changed(&self, paths: &[PathBuf]) -> bool {
        let saved = self.paused.lock().ok().and_then(|s| *s);
        saved.is_some() && self.stamp(paths) != saved
    }

    fn stamp(&self, paths: &[PathBuf]) -> Option<[u8; 32]> {
        let mut h = Sha256::new();
        h.update(self.key);
        for path in paths {
            let meta = fs::metadata(path).ok()?;
            if !meta.is_file() {
                return None;
            }
            h.update(meta.len().to_le_bytes());
            for time in [meta.created().ok()?, meta.modified().ok()?] {
                h.update(
                    time.duration_since(UNIX_EPOCH)
                        .ok()?
                        .as_nanos()
                        .to_le_bytes(),
                );
            }
            #[cfg(windows)]
            {
                use std::os::windows::io::AsRawHandle;
                use windows_sys::Win32::Storage::FileSystem::{
                    FileBasicInfo, GetFileInformationByHandleEx, FILE_BASIC_INFO,
                };
                let file = fs::File::open(path).ok()?;
                let mut info = FILE_BASIC_INFO::default();
                // File change time also covers edits followed by restoring last-write time.
                let ok = unsafe {
                    GetFileInformationByHandleEx(
                        file.as_raw_handle(),
                        FileBasicInfo,
                        (&mut info as *mut FILE_BASIC_INFO).cast(),
                        std::mem::size_of_val(&info) as u32,
                    )
                };
                if ok == 0 || info.ChangeTime <= 0 {
                    return None;
                }
                h.update(info.ChangeTime.to_le_bytes());
            }
        }
        Some(h.finalize().into())
    }

    fn signature(stamp: [u8; 32], bits: &[u8]) -> [u8; 32] {
        let mut h = Sha256::new();
        h.update(stamp);
        h.update(bits);
        h.finalize().into()
    }

    pub fn load(&self, paths: &[PathBuf], bytes: usize) -> Option<Vec<u8>> {
        if fs::metadata(&self.path).ok()?.len() != bytes.checked_add(32)? as u64 {
            return None;
        }
        let data = fs::read(&self.path).ok()?;
        if data.len() != bytes + 32 {
            return None;
        }
        let (digest, bits) = data.split_at(32);
        (digest == Self::signature(self.stamp(paths)?, bits)).then(|| bits.to_vec())
    }

    pub fn save(&self, paths: &[PathBuf], bits: &[u8]) {
        let stamp = self.stamp(paths);
        if let Ok(mut saved) = self.paused.lock() {
            *saved = stamp;
        }
        if bits.iter().all(|b| *b == 0) {
            let _ = fs::remove_file(&self.path);
            return;
        }
        let Some(stamp) = stamp else { return };
        let signature = Self::signature(stamp, bits);
        let Some(root) = self.path.parent() else {
            return;
        };
        if fs::create_dir_all(root).is_err() {
            return;
        }
        let temp = self.path.with_extension(uuid::Uuid::new_v4().to_string());
        let data = [signature.as_slice(), bits].concat();
        if fs::write(&temp, data)
            .and_then(|_| fs::rename(&temp, &self.path))
            .is_err()
        {
            let _ = fs::remove_file(temp);
        }
    }
}
