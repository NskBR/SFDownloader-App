use crate::{
    database::{
        models::{DownloadStatus, DownloadTask},
        repositories::{chunks, downloads},
        Database,
    },
    download::{
        extraction, paths,
        runtime::{DownloadRuntime, TaskControl},
    },
};
use std::{
    fs, io,
    path::{Path, PathBuf},
};
use tauri::{Emitter, State};

#[tauri::command]
pub async fn retry_archive_extraction(
    app: tauri::AppHandle,
    database: State<'_, Database>,
    id: String,
    password: String,
) -> Result<String, String> {
    let task = downloads::find(&database.connect()?, &id)
        .map_err(|e| e.to_string())?
        .ok_or("Download não encontrado.")?;
    if task.status != DownloadStatus::Completed
        || task.download_type != "http"
        || !extraction::extraction_status(id.clone())
            .is_some_and(|s| s.starts_with("Erro na extração:"))
    {
        return Err("Não há uma extração pendente para este arquivo.".into());
    }
    if password.is_empty() {
        return Err("Informe a senha do arquivo.".into());
    }
    paths::validate_destructive_path(Path::new(&task.save_path), Path::new(&task.final_path))?;
    if extraction::multipart::part(&task.file_name).is_some() {
        extraction::multipart::handle(&app, &task, Some(Some(password)), true).await?;
        return extraction::extraction_status(id).ok_or_else(|| "Resultado indisponível.".into());
    }
    let outcome = extraction::extract_archive(task.final_path.clone(), Some(password)).await;
    let _ = extraction::take_extracted_size(&task.final_path);
    let message = match outcome {
        Ok(path) => format!("Extração concluída em {}", path.display()),
        Err(error) => format!("Erro na extração: {error}"),
    };
    extraction::save_result(&id, message.clone());
    Ok(message)
}

#[tauri::command]
pub async fn change_download_destination(
    app: tauri::AppHandle,
    database: State<'_, Database>,
    runtime: State<'_, DownloadRuntime>,
    id: String,
    folder: String,
) -> Result<DownloadTask, String> {
    let db = database.inner().clone();
    let free = super::windows::torrent_destination_space(folder.clone())
        .await
        .map(|s| s.0);
    runtime.register(id.clone(), TaskControl::new())?;
    let key = id.clone();
    let result = tauri::async_runtime::spawn_blocking(move || {
        relocate(&db.connect()?, &key, Path::new(&folder), free)
    })
    .await;
    runtime.remove(&id);
    let task = result.map_err(|e| e.to_string())??;
    let _ = app.emit("download-updated", id);
    Ok(task)
}

pub(crate) fn relocate(
    db: &rusqlite::Connection,
    id: &str,
    folder: &Path,
    free: Option<u64>,
) -> Result<DownloadTask, String> {
    let task = downloads::find(db, id)
        .map_err(|e| e.to_string())?
        .ok_or("Download não encontrado.")?;
    if task.download_type != "http" || task.status != DownloadStatus::Failed {
        return Err("Apenas downloads HTTP com falha podem mudar de destino.".into());
    }
    let root = paths::canonical_existing_directory(folder)?;
    let old = Path::new(&task.save_path);
    if root == paths::canonical_existing_directory(old)? {
        return Err("Escolha outra pasta.".into());
    }
    if free
        .zip(task.file_size)
        .is_some_and(|(bytes, size)| size > 0 && bytes < size as u64)
    {
        return Err("Espaço insuficiente. Escolha outra unidade.".into());
    }
    let name = Path::new(&task.final_path)
        .file_name()
        .and_then(|s| s.to_str())
        .ok_or("Nome inválido.")?;
    let final_path = folder.join(name);
    let dir = folder.join(".sf-temp");
    paths::validate_destructive_path(&root, &dir)?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    paths::validate_destructive_path(&root, &dir)?;
    let temp = dir.join(format!("{name}.part"));
    if final_path.exists()
        || temp.exists()
        || downloads::taken_paths(db, true)
            .map_err(|e| e.to_string())?
            .iter()
            .any(|p| Path::new(p) == final_path)
    {
        return Err("Já existe um arquivo com esse nome. Escolha outra pasta.".into());
    }
    let mut pairs = vec![(PathBuf::from(&task.temp_path), temp.clone())];
    for part in chunks::list(db, id).map_err(|e| e.to_string())? {
        pairs.push((
            format!("{}.chunk-{}", task.temp_path, part.index).into(),
            dir.join(format!("{name}.part.chunk-{}", part.index)),
        ));
    }
    let mut copies = Vec::new();
    let result = (|| -> Result<(), String> {
        for (src, dst) in &pairs {
            if dst.try_exists().map_err(|e| e.to_string())? {
                return Err("Já existe uma parte no destino.".into());
            }
            if !src.try_exists().map_err(|e| e.to_string())? {
                continue;
            }
            paths::validate_destructive_path(old, src)?;
            let mut input = fs::File::open(src).map_err(|e| e.to_string())?;
            let mut output = fs::OpenOptions::new()
                .write(true)
                .create_new(true)
                .open(dst)
                .map_err(|e| e.to_string())?;
            copies.push((src, dst));
            io::copy(&mut input, &mut output)
                .and_then(|_| output.sync_all())
                .map_err(|e| e.to_string())?;
        }
        if copies.is_empty() && task.total_downloaded > 0 {
            return Err("Arquivo parcial não encontrado.".into());
        }
        let changed=db.execute("UPDATE download_tasks SET save_path=?1,temp_path=?2,final_path=?3,updated_at=CURRENT_TIMESTAMP WHERE id=?4 AND status='failed' AND temp_path=?5",
            rusqlite::params![folder.to_string_lossy(),temp.to_string_lossy(),final_path.to_string_lossy(),id,task.temp_path]).map_err(|e|e.to_string())?;
        if changed != 1 {
            return Err("O estado do download mudou.".into());
        }
        Ok(())
    })();
    // Only discard the originals after the new copies are flushed and SQLite commits.
    for (src, dst) in copies {
        let _ = fs::remove_file(if result.is_ok() { src } else { dst });
    }
    result?;
    downloads::find(db, id)
        .map_err(|e| e.to_string())?
        .ok_or("Download não encontrado.".into())
}

// A failure can arrive before the progress webview has subscribed.
static FAILURES: std::sync::Mutex<std::collections::VecDeque<(String, String)>> =
    std::sync::Mutex::new(std::collections::VecDeque::new());

pub(crate) fn remember_failure(id: &str, message: &str) {
    if let Ok(mut entries) = FAILURES.lock() {
        entries.retain(|(key, _)| key != id);
        if entries.len() >= 64 {
            entries.pop_front();
        }
        entries.push_back((id.to_owned(), message.chars().take(1024).collect()));
    }
}

#[tauri::command]
pub fn last_transfer_error(id: String) -> Option<String> {
    FAILURES
        .lock()
        .ok()?
        .iter()
        .find(|(key, _)| key == &id)
        .map(|(_, msg)| msg.clone())
}
