use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use tauri::WebviewWindow;
use uuid::Uuid;

static LOCK: Mutex<()> = Mutex::new(());
const ERROR: &str = "Não foi possível acessar as senhas de extração.";
#[derive(Serialize, Deserialize)]
struct Entry {
    id: String,
    site: String,
    secret: String,
}

#[cfg(windows)]
mod store {
    use super::*;
    use windows_sys::Win32::Security::Credentials::*;
    fn target() -> Vec<u16> {
        #[cfg(test)]
        let name = format!("SFDownloader/TestVault/{}", std::process::id());
        #[cfg(not(test))]
        let name = "SFDownloader/ArchivePasswords/v1";
        name.encode_utf16().chain(Some(0)).collect()
    }
    pub fn read() -> Result<Vec<Entry>, String> {
        let mut ptr = std::ptr::null_mut();
        // The credential buffer belongs to Windows until CredFree.
        unsafe {
            if CredReadW(target().as_ptr(), CRED_TYPE_GENERIC, 0, &mut ptr) == 0 {
                if std::io::Error::last_os_error().raw_os_error() == Some(1168) {
                    return Ok(vec![]);
                }
                return Err(ERROR.into());
            }
            let entry = &*ptr;
            let result = if entry.CredentialBlob.is_null() {
                Err(ERROR.to_owned())
            } else {
                let data = std::slice::from_raw_parts(
                    entry.CredentialBlob,
                    entry.CredentialBlobSize as usize,
                );
                serde_json::from_slice(data).map_err(|_| ERROR.to_owned())
            };
            CredFree(ptr.cast());
            result
        }
    }
    pub fn write(entries: &[Entry]) -> Result<(), String> {
        let mut name = target();
        if entries.is_empty() {
            return if unsafe { CredDeleteW(name.as_ptr(), CRED_TYPE_GENERIC, 0) } != 0 {
                Ok(())
            } else {
                Err(ERROR.into())
            };
        }
        let mut bytes = serde_json::to_vec(entries).map_err(|_| ERROR)?;
        if bytes.len() > CRED_MAX_CREDENTIAL_BLOB_SIZE as usize {
            return Err("Cofre cheio. Remova uma senha antes de salvar outra.".into());
        }
        let credential = CREDENTIALW {
            Type: CRED_TYPE_GENERIC,
            TargetName: name.as_mut_ptr(),
            Persist: CRED_PERSIST_LOCAL_MACHINE,
            CredentialBlob: bytes.as_mut_ptr(),
            CredentialBlobSize: bytes.len() as u32,
            ..Default::default()
        };
        // Both backing buffers remain alive until the synchronous write returns.
        if unsafe { CredWriteW(&credential, 0) } == 0 {
            return Err(ERROR.into());
        }
        Ok(())
    }
}
#[cfg(not(windows))]
mod store {
    use super::*;
    pub fn read() -> Result<Vec<Entry>, String> {
        Ok(vec![])
    }
    pub fn write(_: &[Entry]) -> Result<(), String> {
        Err(ERROR.into())
    }
}
fn remember(entries: &mut Vec<Entry>, site: String, secret: String) -> Result<(), String> {
    if secret.trim().is_empty() {
        return Err(ERROR.into());
    }
    let mut id = Uuid::new_v4().to_string();
    if let Some(index) = entries.iter().position(|e| e.secret == secret) {
        id = entries.remove(index).id;
    }
    entries.insert(
        0,
        Entry {
            id,
            site: site.chars().take(128).collect(),
            secret,
        },
    );
    Ok(())
}

fn upsert(
    entries: &mut Vec<Entry>,
    id: Option<String>,
    site: String,
    secret: Option<String>,
) -> Result<(), String> {
    let label = site.trim();
    if label.is_empty() || label.chars().count() > 128 {
        return Err(ERROR.into());
    }
    let secret = secret.filter(|s| !s.is_empty());
    if let Some(value) = &secret {
        if value.trim().is_empty() {
            return Err(ERROR.into());
        }
        if entries
            .iter()
            .any(|e| Some(&e.id) != id.as_ref() && e.secret == *value)
        {
            return Err("duplicate".into());
        }
    }
    if let Some(id) = id {
        let entry = entries.iter_mut().find(|e| e.id == id).ok_or(ERROR)?;
        entry.site = label.to_owned();
        if let Some(secret) = secret {
            entry.secret = secret;
        }
        Ok(())
    } else {
        remember(entries, label.to_owned(), secret.ok_or(ERROR)?)
    }
}

#[tauri::command]
pub fn archive_vault(
    window: WebviewWindow,
    action: String,
    id: Option<String>,
    site: Option<String>,
    secret: Option<String>,
) -> Result<serde_json::Value, String> {
    if window.label() != "main" && !window.label().starts_with("download-confirm-") {
        return Err(ERROR.into());
    }
    let _lock = LOCK.lock().map_err(|_| ERROR)?;
    let mut entries = store::read()?;
    match action.as_str() {
        "list" => {}
        "upsert" if window.label() == "main" => {
            upsert(&mut entries, id, site.ok_or(ERROR)?, secret)?
        }
        "save" => remember(&mut entries, site.ok_or(ERROR)?, secret.ok_or(ERROR)?)?,
        "get" | "remove" => {
            let i = entries
                .iter()
                .position(|e| Some(&e.id) == id.as_ref())
                .ok_or(ERROR)?;
            if action == "get" {
                return Ok(serde_json::Value::String(entries.remove(i).secret));
            }
            entries.remove(i);
        }
        _ => return Err(ERROR.into()),
    }
    if action != "list" {
        store::write(&entries).map_err(|e| {
            if e.starts_with("Cofre cheio") {
                "full".to_string()
            } else {
                e
            }
        })?;
    }
    Ok(serde_json::Value::Array(
        entries
            .into_iter()
            .map(|e| serde_json::json!({"id":e.id,"site":e.site}))
            .collect(),
    ))
}
#[test]
fn editing_vault_preserves_the_secret_and_rejects_duplicates() {
    let mut entries = vec![];
    upsert(&mut entries, None, "Primeiro".into(), Some("one".into())).unwrap();
    let id = Some(entries[0].id.clone());
    upsert(&mut entries, id.clone(), "Renomeado".into(), None).unwrap();
    assert_eq!(entries[0].secret, "one");
    assert_eq!(entries[0].site, "Renomeado");
    upsert(&mut entries, id, "Renomeado".into(), Some("two".into())).unwrap();
    assert_eq!(entries[0].secret, "two");
    assert_eq!(
        upsert(&mut entries, None, "Outro".into(), Some("two".into())).unwrap_err(),
        "duplicate"
    );
    assert_eq!(entries.len(), 1);
}
#[test]
fn preserves_password_and_deduplicates() {
    let mut entries = vec![];
    for value in [" abc ", "outra", " abc "] {
        remember(&mut entries, "site".into(), value.into()).unwrap()
    }
    assert_eq!(entries.len(), 2);
    assert_eq!(entries[0].secret, " abc ");
    assert!(remember(&mut entries, "site".into(), " ".into()).is_err());
}

#[cfg(windows)]
#[test]
fn temporary_windows_vault_round_trip() {
    let mut entries = vec![];
    remember(&mut entries, "example.test".into(), " teste-ç ".into()).unwrap();
    store::write(&entries).unwrap();
    let result = store::read();
    store::write(&[]).unwrap();
    assert_eq!(result.unwrap()[0].secret, " teste-ç ");
    assert!(store::read().unwrap().is_empty());
}
