use crate::{
    database::{
        models::{CreateDownloadInput, DownloadTask},
        repositories::downloads,
        Database,
    },
    download::{
        media::{self, MediaDetails, MediaOptions, MediaPreview, PlaylistContext},
        media_query::QueryError,
        paths,
        runtime::DownloadRuntime,
    },
};
use serde::Deserialize;
use std::{
    collections::{BTreeSet, HashMap},
    path::Path,
    time::Duration,
    sync::{LazyLock, Mutex},
};
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

static SOURCES: LazyLock<Mutex<HashMap<String, String>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));
static PREVIEWS: LazyLock<Mutex<HashMap<String, MediaPreview>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));
static START_LOCK: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());
static WINDOW_LOCK: Mutex<()> = Mutex::new(());
static RESIZES: LazyLock<Mutex<HashMap<String, tokio_util::sync::CancellationToken>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));
static INSPECTIONS: LazyLock<Mutex<HashMap<String, tokio_util::sync::CancellationToken>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));

fn authorize(window: &WebviewWindow, id: Option<&str>) -> Result<(), String> {
    if window.label() == "main"
        || window.label().starts_with("media-confirm-")
        || id.is_some_and(|id| window.label() == format!("media-progress-{id}"))
    {
        Ok(())
    } else {
        Err("Esta janela não possui acesso ao fluxo de mídia.".into())
    }
}
pub fn open_window(
    app: &AppHandle,
    label: &str,
    title: &str,
    width: f64,
    height: f64,
) -> Result<(), String> {
    open_with_quality(app, label, title, width, height, None, None)
}

fn open_with_quality(
    app: &AppHandle,
    label: &str,
    title: &str,
    width: f64,
    height: f64,
    quality: Option<u16>,
    media_settings: Option<crate::browser_bridge::MediaSettings>,
) -> Result<(), String> {
    let _guard = WINDOW_LOCK
        .lock()
        .map_err(|_| "Falha ao abrir a janela de mídia.")?;
    if let Some(window) = app.get_webview_window(label) {
        let _ = window.unminimize();
        let _ = window.show();
        return window.set_focus().map_err(|e| e.to_string());
    }
    let (width, height) = if let Some(monitor) = app
        .get_webview_window("main")
        .and_then(|w| w.current_monitor().ok().flatten())
    {
        (
            width.min((monitor.size().width as f64 / monitor.scale_factor() - 32.0).max(320.0)),
            height.min((monitor.size().height as f64 / monitor.scale_factor() - 80.0).max(height.min(240.0))),
        )
    } else {
        (width, height)
    };
    #[cfg(debug_assertions)]
    let url = app
        .config()
        .build
        .dev_url
        .clone()
        .map(WebviewUrl::External)
        .unwrap_or_else(|| WebviewUrl::App("index.html".into()));
    #[cfg(not(debug_assertions))]
    let url = WebviewUrl::App("index.html".into());
    let window = WebviewWindowBuilder::new(app, label, url)
        .initialization_script(format!("window.sfMediaSettings = {};", serde_json::to_string(&media_settings).map_err(|e| e.to_string())?))
        .initialization_script(format!("window.sfPreferredQuality = {};", quality.map(i32::from).unwrap_or(-1)))
        .title(title)
        .inner_size(width, height)
        .resizable(label.starts_with("media-confirm-playlist-"))
        .decorations(false)
        .shadow(false)
        .transparent(true)
        .visible(false)
        .center()
        .build()
        .map_err(|e| e.to_string())?;
    if label.starts_with("media-confirm-") {
        let label = label.to_owned();
        window.on_window_event(move |event| {
            if matches!(event, tauri::WindowEvent::Destroyed) {
                if let Ok(mut resizes) = RESIZES.lock() {
                    if let Some(token) = resizes.remove(&label) { token.cancel(); }
                }
                if let Ok(mut sources) = SOURCES.lock() {
                    sources.remove(&label);
                }
                if let Ok(mut previews) = PREVIEWS.lock() {
                    previews.remove(&label);
                }
                if let Ok(mut inspections) = INSPECTIONS.lock() {
                    if let Some(token) = inspections.remove(&label) {
                        token.cancel();
                    }
                }
            }
        });
    }
    Ok(())
}

#[tauri::command]
pub async fn open_media_confirmation(
    app: AppHandle,
    window: WebviewWindow,
    url: String,
    quality: Option<u16>,
    media_settings: Option<crate::browser_bridge::MediaSettings>,
) -> Result<(), String> {
    if window.label() != "main" {
        return Err("Abra o link pela janela principal.".into());
    }
    let (canonical, id, _) = media::media_source(&url)?;
    let playlist = media::is_playlist_source(&canonical);
    let label = if playlist {
        format!("media-confirm-playlist-{id}")
    } else {
        format!("media-confirm-{id}")
    };
    let mut sources = SOURCES
        .lock()
        .map_err(|_| "Falha ao abrir a confirmação de mídia.")?;
    if !app.get_webview_window(&label).is_some() {
        sources.insert(label.clone(), url);
    }
    drop(sources);
    // Window creation must run outside the synchronous WebView2 IPC callback on Windows.
    open_with_quality(
        &app,
        &label,
        if playlist && media::is_mix_id(&id) {
            "Baixar Mix"
        } else if playlist {
            "Baixar playlist"
        } else {
            "Baixar vídeo ou música"
        },
        440.0,
        370.0,
        quality,
        media_settings,
    )
}

#[tauri::command]
pub async fn resize_media_confirmation(window: WebviewWindow, ready: bool, animate: Option<bool>) -> Result<(), String> {
    if !window.label().starts_with("media-confirm-") {
        return Err("Janela de confirmação inválida.".into());
    }
    let token = tokio_util::sync::CancellationToken::new();
    if let Some(previous) = RESIZES.lock().map_err(|_| "Falha ao ajustar a janela.")?.insert(window.label().into(),token.clone()) { previous.cancel(); }
    let playlist = ready && PREVIEWS.lock().map_err(|_| "Falha ao ler a prévia.")?
        .get(window.label()).is_some_and(|preview| preview.playlist.is_some());
    let (mut width, mut height): (f64, f64) = if !ready { (440.0,370.0) } else if playlist { (1020.0,590.0) } else { (620.0,480.0) };
    let position = window.outer_position().map_err(|e|e.to_string())?;
    let monitor = window.current_monitor().map_err(|e|e.to_string())?;
    window.set_resizable(playlist).map_err(|e|e.to_string())?;
    if let Some(monitor) = monitor {
        let scale = monitor.scale_factor();
        let area = monitor.work_area();
        width = width.min((area.size.width as f64 / scale - 32.0).max(1.0));
        height = height.min((area.size.height as f64 / scale - 32.0).max(1.0));
        let initial = window.inner_size().map_err(|e|e.to_string())?;
        let left = area.position.x + (16.0*scale) as i32;
        let top = area.position.y + (16.0*scale) as i32;
        let right = area.position.x + area.size.width as i32 - (width*scale) as i32 - (16.0*scale) as i32;
        let bottom = area.position.y + area.size.height as i32 - (height*scale) as i32 - (16.0*scale) as i32;
        let target_x = position.x.clamp(left,right.max(left));
        let target_y = position.y.clamp(top,bottom.max(top));
        let started = std::time::Instant::now();
        loop {
            if token.is_cancelled() { return Ok(()); }
            let progress = if ready && animate.unwrap_or(false) { (started.elapsed().as_secs_f64() / 0.26).min(1.0) } else { 1.0 };
            let eased = progress * progress * (3.0 - 2.0 * progress);
            let w = initial.width as f64 / scale + (width - initial.width as f64 / scale) * eased;
            let h = initial.height as f64 / scale + (height - initial.height as f64 / scale) * eased;
            window.set_size(tauri::LogicalSize::new(w,h)).map_err(|e|e.to_string())?;
            window.set_position(tauri::PhysicalPosition::new(
                (position.x as f64 + (target_x-position.x) as f64*eased).round() as i32,
                (position.y as f64 + (target_y-position.y) as f64*eased).round() as i32,
            )).map_err(|e|e.to_string())?;
            if progress >= 1.0 { break; }
            tokio::time::sleep(std::time::Duration::from_millis(16)).await;
        }
    } else {
        window.set_size(tauri::LogicalSize::new(width,height)).map_err(|e|e.to_string())?;
    }
    Ok(())
}

#[derive(serde::Serialize)]
pub struct YouTubePreview {
    collection: bool,
    channel: Option<String>,
    tiles: Vec<String>,
    title: String,
    thumbnail: Option<String>,
}

// Read only the initial playlist page. The full extractor runs independently.
fn collection_data(data: &serde_json::Value, id: &str) -> Option<YouTubePreview> {
    use serde_json::Value;
    fn tracks(node: &Value, ids: &mut Vec<String>) {
        if ids.len() >= 4 { return; }
        match node {
            Value::Array(items) => for item in items {
                tracks(item, ids);
                if ids.len() >= 4 { break; }
            },
            Value::Object(fields) => for (key, child) in fields {
                if matches!(key.as_str(), "playlistVideoRenderer" | "playlistPanelVideoRenderer") {
                    if let Some(video) = child["videoId"].as_str().filter(|s| s.len()==11 &&
                        s.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')) {
                        ids.push(video.to_owned());
                    }
                } else { tracks(child, ids); }
                if ids.len() >= 4 { break; }
            },
            _ => {}
        }
    }
    let mix = media::is_mix_id(id);
    let list = &data["contents"]["twoColumnWatchNextResults"]["playlist"]["playlist"];
    let meta = &data["metadata"]["playlistMetadataRenderer"];
    let header = &data["header"]["playlistHeaderRenderer"];
    let mut tiles = vec![];
    tracks(if mix && !list.is_null() { &list["contents"] } else { &data["contents"] }, &mut tiles);
    let title = list["title"].as_str().or(meta["title"].as_str())
        .or(header["title"]["simpleText"].as_str()).unwrap_or(if mix {"Mix"} else {"Playlist"});
    let image = [&meta["thumbnail"]["thumbnails"], &header["playlistHeaderBanner"]["heroPlaylistThumbnailRenderer"]["thumbnail"]["thumbnails"],
        &list["thumbnail"]["thumbnails"], &data["microformat"]["microformatDataRenderer"]["thumbnail"]["thumbnails"]]
        .into_iter().filter_map(Value::as_array).flat_map(|items|items.iter().rev())
        .filter_map(|item|item["url"].as_str())
        .find(|url| !url.contains("/vi/") && !url.contains("/vi_webp/"));
    if tiles.is_empty() && image.is_none() { return None; }
    Some(YouTubePreview {
        collection:true, tiles, title:title.chars().take(250).collect(),
        channel:header["ownerText"]["runs"][0]["text"].as_str()
            .or(list["ownerName"].as_str()).map(str::to_owned),
        thumbnail:image.map(str::to_owned),
    })
}

async fn collection_preview(url: &str, id: &str) -> Option<YouTubePreview> {
    use futures_util::StreamExt;
    let client = reqwest::Client::builder().redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(5)).build().ok()?;
    let mut stream = client.get(url).send().await.ok()?.error_for_status().ok()?.bytes_stream();
    let mut bytes = Vec::new();
    while let Some(chunk) = stream.next().await {
        let chunk = chunk.ok()?;
        if bytes.len() + chunk.len() > 6 * 1024 * 1024 { return None; }
        bytes.extend_from_slice(&chunk);
    }
    let html = std::str::from_utf8(&bytes).ok()?;
    let (_, json) = html.split_once("var ytInitialData = ")
        .or_else(||html.split_once("ytInitialData="))?;
    let data = serde_json::Value::deserialize(&mut serde_json::Deserializer::from_str(json)).ok()?;
    let mut info = collection_data(&data,id)?;
    if let Some(image) = info.thumbnail.take() {
        info.thumbnail = if image.starts_with("https://i.ytimg.com/") { Some(image) }
            else { tokio::time::timeout(Duration::from_secs(2),media::thumbnail(&image)).await.ok().flatten() };
    }
    Some(info)
}

#[tauri::command]
pub async fn preview_youtube(window: WebviewWindow) -> Option<YouTubePreview> {
    let source = SOURCES.lock().ok()?.get(window.label())?.clone();
    let (url, id, playlist) = media::youtube_source(&source).ok()?;
    if playlist {
        return collection_preview(&url, &id).await;
    }
    let client = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(std::time::Duration::from_secs(3))
        .build().ok()?;
    #[derive(Deserialize)]
    struct Embed { title: String }
    let response = client.get("https://www.youtube.com/oembed")
        .query(&[("url", url.as_str()), ("format", "json")])
        .send().await.ok()?.error_for_status().ok()?;
    let embed: Embed = response.json().await.ok()?;
    let title = embed.title.trim().to_owned();
    if title.is_empty() { return None; }
    Some(YouTubePreview { collection:false, channel:None, tiles:vec![], title, thumbnail: Some(format!("https://i.ytimg.com/vi/{id}/mqdefault.jpg")) })
}

#[tauri::command]
pub async fn inspect_media(
    app: AppHandle,
    window: WebviewWindow,
) -> Result<MediaPreview, QueryError> {
    let source = SOURCES
        .lock()
        .map_err(|_| "Falha ao consultar a mídia.")?
        .get(window.label())
        .cloned()
        .ok_or("Link de mídia indisponível. Abra-o novamente na busca.")?;
    let token = tokio_util::sync::CancellationToken::new();
    if let Some(previous) = INSPECTIONS
        .lock()
        .map_err(|_| "Falha ao consultar a mídia.")?
        .insert(window.label().into(), token.clone())
    {
        previous.cancel();
    }
    let preview = tokio::select! { preview = media::inspect_with_wait(&app, &source, |wait| { let _ = app.emit_to(window.label(), "media-query-wait", wait); }) => preview?, _ = token.cancelled() => return Err("Consulta encerrada.".into()) };
    if app.get_webview_window(window.label()).is_none() {
        return Err("A janela de mídia foi fechada.".into());
    }
    let mut previews = PREVIEWS
        .lock()
        .map_err(|_| "Falha ao salvar a consulta de mídia.")?;
    // Keep only live confirmations; metadata never persists signed CDN URLs.
    previews.retain(|label, _| app.get_webview_window(label).is_some());
    previews.insert(window.label().into(), preview.clone());
    Ok(preview)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StartMediaInput {
    pub cover: Option<bool>,
    pub format: String,
    pub quality: u32,
    #[serde(default)]
    pub fps: Option<f64>,
    pub root_folder: String,
    pub auto_organize: bool,
    pub max_parallel_downloads: usize,
    pub speed_limit_download: i64,
    pub priority: i64,
    #[serde(default)]
    pub selected_video_ids: Option<Vec<String>>,
}

#[tauri::command]
pub async fn start_media_download(
    app: AppHandle,
    window: WebviewWindow,
    database: State<'_, Database>,
    runtime: State<'_, DownloadRuntime>,
    input: StartMediaInput,
) -> Result<DownloadTask, String> {
    let _guard = START_LOCK.lock().await;
    let preview = PREVIEWS
        .lock()
        .map_err(|_| "Consulta de mídia indisponível.")?
        .get(window.label())
        .cloned()
        .ok_or("Consulte o vídeo novamente antes de baixar.")?;
    let options = MediaOptions {
        cover: input.cover,
        thumbnail: preview.thumbnail.clone(),
        format: input.format.clone(),
        quality: input.quality,
        fps: input.fps,
        video_id: preview.video_id.clone(),
        playlist: None,
    };
    media::validate_options(&preview, &options)?;
    if input.root_folder.trim().is_empty() || !Path::new(&input.root_folder).is_absolute() {
        return Err("Escolha uma pasta de destino válida.".into());
    }
    std::fs::create_dir_all(&input.root_folder)
        .map_err(|_| "Não foi possível abrir a pasta de destino.")?;
    let root = paths::canonical_existing_directory(Path::new(&input.root_folder))?;
    let folder = media::destination_folder(
        &root,
        input.auto_organize,
        &options.format,
        preview.playlist.as_ref().map(|_| preview.title.as_str()),
    )?;
    let created = create_tasks(&database, &preview, &options, &folder, &input)?;
    let task = created
        .first()
        .cloned()
        .ok_or("Todas as faixas desta playlist já estão em andamento ou pausadas nesta pasta.")?;
    for queued in created {
        let _ = app.emit("download-created", &queued);
        if let Err(error) = media::spawn(
            app.clone(),
            database.inner().clone(),
            runtime.inner().clone(),
            queued.clone(),
        ) {
            // The batch is already persisted. Make a queue failure visible and resumable.
            if let Ok(c) = database.connect() {
                let _ = c.execute(
                    "UPDATE download_tasks SET status='failed' WHERE id=?1",
                    [&queued.id],
                );
                let _ = c.execute(
                    "UPDATE media_downloads SET phase='failed',last_error=?2 WHERE download_id=?1",
                    rusqlite::params![queued.id, error],
                );
            }
        }
    }
    let _ = open_window(
        &app,
        &format!("media-progress-{}", task.id),
        "Download de mídia",
        460.0,
        254.0,
    );
    PREVIEWS
        .lock()
        .map_err(|_| "Falha ao encerrar a consulta.")?
        .remove(window.label());
    SOURCES
        .lock()
        .map_err(|_| "Falha ao encerrar a consulta.")?
        .remove(window.label());
    Ok(task)
}

// One transaction reserves the complete playlist before any worker starts.
fn create_tasks(
    database: &Database,
    preview: &MediaPreview,
    options: &MediaOptions,
    folder: &Path,
    input: &StartMediaInput,
) -> Result<Vec<DownloadTask>, String> {
    let mut c = database.connect()?;
    let mut active = BTreeSet::new();
    {
        // Read only active options, without reconnecting for every playlist entry.
        let mut query = c.prepare(
            "SELECT t.original_url, t.save_path, m.options FROM download_tasks t
             JOIN media_downloads m ON m.download_id=t.id WHERE t.download_type='media'
             AND t.status NOT IN ('completed','failed','cancelled')"
        ).map_err(|e| e.to_string())?;
        let rows = query.query_map([], |row| Ok((
            row.get::<_,String>(0)?, row.get::<_,String>(1)?, row.get::<_,String>(2)?
        ))).map_err(|e| e.to_string())?;
        for row in rows {
            let (url, path, raw) = row.map_err(|e| e.to_string())?;
            if let Ok(saved) = serde_json::from_str::<MediaOptions>(&raw) {
                active.insert((url, saved.format, saved.quality, saved.fps.map(f64::to_bits), path));
            }
        }
    }
    let entries = if let Some(playlist) = &preview.playlist {
        let selected = input
            .selected_video_ids
            .as_ref()
            .ok_or("Selecione as faixas da playlist antes de baixar.")?;
        if selected.is_empty() {
            return Err("Selecione pelo menos uma faixa da playlist.".into());
        }
        let ids: BTreeSet<_> = selected.iter().collect();
        if ids.len() != selected.len()
            || ids
                .iter()
                .any(|id| !playlist.entries.iter().any(|e| &e.video_id == *id))
        {
            return Err("A seleção contém faixas que não pertencem à playlist consultada.".into());
        }
        playlist
            .entries
            .iter()
            .filter(|e| ids.contains(&e.video_id))
            .cloned()
            .collect()
    } else {
        vec![media::PlaylistEntry {
            video_id: preview.video_id.clone(),
            title: preview.title.clone(),
            index: 1,
            duration: Some(preview.duration),
        }]
    };
    let selected_count = entries.len();
    let mut taken = downloads::taken_paths(&c, true).map_err(|e| e.to_string())?;
    let tx = c.transaction().map_err(|e| e.to_string())?;
    let mut created = Vec::new();
    for (position, entry) in entries.into_iter().enumerate() {
        let url = if preview.playlist.is_some() {
            format!("https://www.youtube.com/watch?v={}", entry.video_id)
        } else {
            preview.url.clone()
        };
        if active.iter().any(|(u, f, q, fps, dest)| {
            u == &url
                && f == &options.format
                && *q == options.quality
                && *fps == options.fps.map(f64::to_bits)
                && (preview.playlist.is_none() || Path::new(dest) == folder)
        }) {
            if preview.playlist.is_none() {
                return Err("Este vídeo nesta qualidade já está em andamento ou pausado.".into());
            }
            continue;
        }
        let mut options = options.clone();
        options.video_id = entry.video_id;
        if preview.playlist.is_some() { options.thumbnail = None; }
        options.playlist = preview.playlist.as_ref().map(|_| PlaylistContext {
            id: preview.video_id.clone(),
            title: preview.title.clone(),
            index: position + 1,
            count: selected_count,
        });
        let final_path = media::available_media_path(folder, &entry.title, &options.format, &taken);
        taken.push(final_path.to_string_lossy().into_owned());
        let temp_path = folder
            .join(".sf-temp")
            .join(format!("media-{}", uuid::Uuid::new_v4()));
        paths::validate_destructive_path(&folder, &temp_path)?;
        let task = downloads::create(
            &tx,
            CreateDownloadInput {
                file_name: final_path
                    .file_name()
                    .unwrap()
                    .to_string_lossy()
                    .into_owned(),
                file_size: None,
                original_url: url,
                save_path: folder.to_string_lossy().into_owned(),
                temp_path: temp_path.to_string_lossy().into_owned(),
                final_path: final_path.to_string_lossy().into_owned(),
                mime_type: Some(
                    if options.format == "mp3" {
                        "audio/mpeg"
                    } else {
                        "video/mp4"
                    }
                    .into(),
                ),
                extension: Some(options.format.clone()),
                supports_range: false,
                max_connections: 1,
                max_parallel_downloads: input.max_parallel_downloads.clamp(1, 50) as i64,
                speed_limit_download: input.speed_limit_download.max(0),
                speed_limit_inherited: true,
                etag: None,
                last_modified: None,
                delete_archive_after_extract: false,
                download_type: "media".into(),
                info_hash: None,
                priority: input.priority.clamp(0, 3),
            },
        )
        .map_err(|e| e.to_string())?;
        tx.execute(
            "INSERT INTO media_downloads(download_id,options,phase) VALUES(?1,?2,'queued')",
            rusqlite::params![
                task.id,
                serde_json::to_string(&options).map_err(|e| e.to_string())?
            ],
        )
        .map_err(|e| e.to_string())?;
        created.push(task);
    }
    tx.commit().map_err(|e| e.to_string())?;
    Ok(created)
}

#[tauri::command]
pub async fn media_download_details(
    window: WebviewWindow,
    database: State<'_, Database>,
    id: String,
) -> Result<MediaDetails, String> {
    authorize(&window, Some(&id))?;
    let mut detail = media::details(&database, &id)?;
    let video_id = &detail.options.video_id;
    let youtube = reqwest::Url::parse(&detail.task.original_url).is_ok_and(|url| {
        matches!(url.host_str(), Some("youtube.com" | "www.youtube.com" | "m.youtube.com" | "music.youtube.com" | "youtu.be"))
    });
    if detail.options.thumbnail.is_none() && youtube && video_id.len() == 11
        && video_id.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'_' || c == b'-')
    {
        let url = format!("https://i.ytimg.com/vi/{video_id}/hqdefault.jpg");
        if let Some(thumbnail) = media::thumbnail(&url).await {
            // Re-read preferences so a concurrent state update is preserved.
            let mut current = media::details(&database, &id)?;
            current.options.thumbnail = Some(thumbnail);
            let connection = database.connect()?;
            connection.execute(
                "UPDATE media_downloads SET options=?1 WHERE download_id=?2",
                rusqlite::params![serde_json::to_string(&current.options).map_err(|e| e.to_string())?, id],
            ).map_err(|e| e.to_string())?;
            detail = current;
        }
    }
    Ok(detail)
}

#[tauri::command]
pub async fn open_media_progress(
    app: AppHandle,
    window: WebviewWindow,
    database: State<'_, Database>,
    id: String,
) -> Result<(), String> {
    authorize(&window, Some(&id))?;
    media::details(&database, &id)?;
    open_window(
        &app,
        &format!("media-progress-{id}"),
        "Download de mídia",
        460.0,
        254.0,
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn social_tasks_keep_the_platform_url_and_identity() {
        let root = std::env::temp_dir().join(format!("sf-social-queue-{}", uuid::Uuid::new_v4()));
        let database = Database::initialize(&root.join("db")).unwrap();
        let url = "https://www.instagram.com/reel/ABC_123/";
        let preview=media::parse_preview(serde_json::json!({"id":"ABC_123","webpage_url":url,"title":"Reel","formats":[{"height":720,"ext":"mp4","vcodec":"h264","acodec":"aac"}]}),url.into(),"instagram-ABC_123".into(),false).unwrap();
        let options = MediaOptions {
            cover: None,
            thumbnail: None,
            format: "mp4".into(),
            quality: 720,
            fps: None,
            video_id: preview.video_id.clone(),
            playlist: None,
        };
        let input = StartMediaInput {
            cover: None,
            format: "mp4".into(),
            quality: 720,
            fps: None,
            root_folder: root.to_string_lossy().into_owned(),
            auto_organize: false,
            max_parallel_downloads: 1,
            speed_limit_download: 0,
            priority: 1,
            selected_video_ids: None,
        };
        let tasks = create_tasks(
            &database,
            &preview,
            &options,
            &paths::canonical_existing_directory(&root).unwrap(),
            &input,
        )
        .unwrap();
        assert_eq!(tasks[0].original_url, url);
        assert_eq!(
            media::details(&database, &tasks[0].id)
                .unwrap()
                .options
                .video_id,
            "instagram-ABC_123"
        );
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn playlist_batch_persists_queue_context_and_reserves_duplicates_atomically() {
        let root = std::env::temp_dir().join(format!("sf-playlist-queue-{}", uuid::Uuid::new_v4()));
        let database = Database::initialize(&root.join("db")).unwrap();
        let preview = media::parse_playlist(serde_json::json!({"_type":"playlist","id":"PL0123456789","title":"My playlist","entries":[
            {"id":"BaW_jenozKc","title":"Same title"}, {"id":"jNQXAC9IVRw","title":"Same title"}
        ]}), "https://www.youtube.com/playlist?list=PL0123456789".into(), "PL0123456789".into()).unwrap();
        let options = MediaOptions {
            cover: None,
            thumbnail: None,
            format: "mp3".into(),
            quality: 192,
            fps: None,
            video_id: preview.video_id.clone(),
            playlist: None,
        };
        let input = StartMediaInput {
            cover: None,
            format: "mp3".into(),
            quality: 192,
            fps: None,
            root_folder: root.to_string_lossy().into_owned(),
            auto_organize: true,
            max_parallel_downloads: 2,
            speed_limit_download: 1024,
            priority: 3,
            selected_video_ids: Some(vec!["BaW_jenozKc".into(), "jNQXAC9IVRw".into()]),
        };
        std::fs::create_dir_all(root.join("downloads")).unwrap();
        let folder = media::destination_folder(
            &paths::canonical_existing_directory(&root.join("downloads")).unwrap(),
            true,
            "mp3",
            Some(&preview.title),
        )
        .unwrap();
        let mut invalid = StartMediaInput {
            selected_video_ids: Some(vec![]),
            ..StartMediaInput {
                cover: None,
                format: input.format.clone(),
                quality: input.quality,
                fps: None,
                root_folder: input.root_folder.clone(),
                auto_organize: input.auto_organize,
                max_parallel_downloads: input.max_parallel_downloads,
                speed_limit_download: input.speed_limit_download,
                priority: input.priority,
                selected_video_ids: None,
            }
        };
        assert!(create_tasks(&database, &preview, &options, &folder, &invalid).is_err());
        invalid.selected_video_ids = Some(vec!["abcdefghijk".into()]);
        assert!(create_tasks(&database, &preview, &options, &folder, &invalid).is_err());
        invalid.selected_video_ids = Some(vec!["BaW_jenozKc".into(), "BaW_jenozKc".into()]);
        assert!(create_tasks(&database, &preview, &options, &folder, &invalid).is_err());
        assert!(downloads::list(&database.connect().unwrap())
            .unwrap()
            .is_empty());
        invalid.selected_video_ids = Some(vec!["jNQXAC9IVRw".into()]);
        let selected = create_tasks(&database, &preview, &options, &folder, &invalid).unwrap();
        assert_eq!(selected.len(), 1);
        assert!(selected[0].original_url.ends_with("jNQXAC9IVRw"));
        let c = database.connect().unwrap();
        c.execute("DELETE FROM download_tasks WHERE id=?1", [&selected[0].id])
            .unwrap();
        drop(c);
        let tasks = create_tasks(&database, &preview, &options, &folder, &input).unwrap();
        assert_eq!(tasks.len(), 2);
        assert_eq!(tasks[0].file_name, "Same title-sfd.mp3");
        assert_eq!(tasks[1].file_name, "Same title (1)-sfd.mp3");
        assert_ne!(tasks[0].temp_path, tasks[1].temp_path);
        assert!(tasks[0].queue_order < tasks[1].queue_order);
        for task in &tasks {
            assert_eq!(task.priority, 3);
            assert_eq!(task.max_parallel_downloads, 2);
            assert_eq!(task.speed_limit_download, 1024);
            assert_eq!(Path::new(&task.save_path), folder);
            assert!(task
                .original_url
                .starts_with("https://www.youtube.com/watch?v="));
        }
        assert!(create_tasks(&database, &preview, &options, &folder, &input)
            .unwrap()
            .is_empty());
        let c = database.connect().unwrap();
        c.execute(
            "UPDATE download_tasks SET status='paused' WHERE id=?1",
            [&tasks[0].id],
        )
        .unwrap();
        drop(c);
        drop(database);
        let reopened = Database::initialize(&root.join("db")).unwrap();
        let saved = media::details(&reopened, &tasks[0].id).unwrap();
        assert_eq!(saved.options.video_id, "BaW_jenozKc");
        assert_eq!(saved.options.playlist.unwrap().title, "My playlist");
        assert_eq!(saved.task.status, crate::database::models::DownloadStatus::Paused);
        let c = reopened.connect().unwrap();
        c.execute(
            "UPDATE download_tasks SET status='cancelled' WHERE id=?1",
            [&tasks[0].id],
        )
        .unwrap();
        drop(c);
        let retry = create_tasks(&reopened, &preview, &options, &folder, &input).unwrap();
        assert_eq!(retry.len(), 1);
        assert_eq!(retry[0].file_name, "Same title (2)-sfd.mp3");
        assert_eq!(
            media::details(&reopened, &tasks[1].id)
                .unwrap()
                .options
                .playlist
                .unwrap()
                .index,
            2
        );
        drop(reopened);
        std::fs::remove_dir_all(root).unwrap();
    }
}
