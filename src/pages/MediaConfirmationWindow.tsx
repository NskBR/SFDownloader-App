import { MediaQueryLoading } from "../components/MediaQueryLoading";
import { Video, Film, Music2, Minus, Square, X, Folder, Download, RotateCcw, LoaderCircle, AlertCircle, Check, BadgeCheck, Search, Info, MonitorPlay } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open } from "@tauri-apps/plugin-dialog";
import { loadSettings } from "../services/settingsStorage";
import { CustomSelect } from "../components/ui/CustomSelect";
import { useTranslation } from "../i18n";
import * as media from "../services/mediaService";

export function MediaWindowControls({ expandable = false }: { expandable?: boolean }) {
  const { language } = useTranslation();
  return <div className="media-controls">
    <button type="button" aria-label={language === "pt-BR" ? "Minimizar" : "Minimize"} onClick={() => void getCurrentWindow().minimize()}><Minus size={17} /></button>
    {expandable && <button type="button" aria-label={language === "pt-BR" ? "Maximizar ou restaurar" : "Maximize or restore"} onClick={() => void getCurrentWindow().toggleMaximize()}><Square size={12} /></button>}
    <button type="button" className="media-close" aria-label={language === "pt-BR" ? "Fechar" : "Close"} onClick={() => void getCurrentWindow().close()}><X size={18} /></button>
  </div>;
}

function CollectionCover({image,ids}:{image?:string|null;ids:string[]}) {
  const [failed,setFailed] = useState<string[]>([]);
  const tiles = ids.filter(id=>/^[a-zA-Z0-9_-]{11}$/.test(id) && !failed.includes(id)).slice(0,4);
  if (image && !failed.includes(image)) return <img src={image} alt="" draggable={false} onError={()=>setFailed(prev=>[...prev,image])}/>;
  if (!tiles.length) return <MonitorPlay size={28}/>;
  return <div className="collection-mosaic" data-size={tiles.length}>{tiles.map((id,i)=>
    <img key={i} src={`https://i.ytimg.com/vi/${id}/mqdefault.jpg`} alt="" draggable={false} onError={()=>setFailed(prev=>[...prev,id])}/>
  )}</div>;
}

export function MediaConfirmationWindow() {
  const { language } = useTranslation();
  const pt = language === "pt-BR";
  const text = (br: string, en: string) => pt ? br : en;
  const [settings] = useState(loadSettings);
  // -1 or absent = normal confirmation, 0 = best video, 1 = MP3, otherwise height.
  const preferred = (window as Window & {sfPreferredQuality?: number}).sfPreferredQuality ?? -1;
  const quick = (window as Window & {sfMediaSettings?: {fps?:number;bitrate?:number;cover?:boolean}}).sfMediaSettings;
  const attemptedQuickStart = useRef(false);
  const [quickPreview, setQuickPreview] = useState<Awaited<ReturnType<typeof media.previewYouTube>>>(null);
  const basicRequest = useRef<ReturnType<typeof media.previewYouTube>>();
  const [preview, setPreview] = useState<media.MediaPreview | null>(null);
  const [format, setFormat] = useState<media.MediaFormat>("mp4");
  const [fps, setFps] = useState<number>();
  const [videoQuality, setVideoQuality] = useState(0);
  const [audioQuality, setAudioQuality] = useState(192);
  const [destination, setDestination] = useState(settings.rootDownloadFolder);
  const [customDestination, setCustomDestination] = useState(false);
  const destinationSettings = customDestination ? { ...settings, autoOrganizeEnabled: false, organizeFoldersOnDemand: false } : settings;
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState("");
  const selectionAnchor = useRef<number | null>(null);
  const selectionList = useRef<HTMLDivElement>(null);
  const request = useRef<{ attempt: number; promise: Promise<media.MediaPreview> }>();
  const starting = useRef(false);
  const active = useRef(false);
  const [queryWait, setQueryWait] = useState<media.MediaQueryWait | null>(null);
  const [retryDeadline, setRetryDeadline] = useState(0);
  const [retrySeconds, setRetrySeconds] = useState(0);
  useEffect(()=>{
    const animate=settings.sidebarAnimation!==false && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    void media.resizeMediaConfirmation(!loading && !!preview,animate).catch(error=>console.warn("[MEDIA] Window size",error));
  },[loading,preview]);

  useEffect(() => {
    let disposed = false;
    basicRequest.current ??= media.previewYouTube();
    void basicRequest.current.then(result => { if (!disposed) setQuickPreview(result); }).catch(() => {});
    return () => { disposed = true; };
  }, []);
  useEffect(() => {
    let disposed = false;
    active.current = true;
    setLoading(true); setError(null); setQueryWait(null);
    if (!request.current || request.current.attempt !== attempt) request.current = { attempt, promise: media.inspectMedia(wait => {
      if (active.current && request.current?.attempt === attempt) setQueryWait(wait.reason === "query" ? null : wait);
    }) };
    void request.current.promise.then(p => {
      if (disposed) return;
      setPreview(p);
      const resolution = preferred > 1 ? preferred : p.resolutions[0];
      const rates = p.availableFps?.[resolution] ?? [];
      setFps(preferred !== 1 && quick?.fps ? (rates.includes(quick.fps) ? quick.fps : rates.find(rate => Math.round(rate) === quick.fps)) : undefined);
      if (preferred === 1 && quick?.bitrate && [128,192,256,320].includes(quick.bitrate)) setAudioQuality(quick.bitrate);
      setFormat(p.music || !p.resolutions.length || (preferred === 1 && p.hasAudio !== false) ? "mp3" : "mp4");
      setVideoQuality(preferred && p.resolutions.includes(preferred) ? preferred : p.playlist ? 1080 : p.resolutions[0] ?? 0);
      setSelected(new Set(p.playlist?.entries.map(entry => entry.videoId) ?? []));
      selectionAnchor.current = null;
    }).catch(e => { if (!disposed) { const failure = media.mediaQueryError(e); setError(failure.message); setRetrySeconds(failure.retryAfterSeconds); setRetryDeadline(Date.now() + failure.retryAfterSeconds * 1000); } }).finally(() => { if (!disposed) { setLoading(false); setQueryWait(null); } });
    return () => { disposed = true; active.current = false; };
  }, [attempt]);
  useEffect(() => {
    if (!retryDeadline) return;
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((retryDeadline-Date.now())/1000));
      setRetrySeconds(remaining);
      if (!remaining) window.clearInterval(timer);
    }, 250);
    return () => window.clearInterval(timer);
  }, [retryDeadline]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && !starting.current) void getCurrentWindow().close(); };
    window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key);
  }, []);

  const selectFolder = async () => {
    try { const selected = await open({ directory: true, multiple: false, defaultPath: destination || undefined }); if (typeof selected === "string") { setDestination(selected); setCustomDestination(true); } }
    catch (e) { setError(String(e)); }
  };
  const start = async () => {
    if (!preview || starting.current) return;
    starting.current = true; setBusy(true); setError(null);
    try {
      const quality = format === "mp4" ? videoQuality : audioQuality;
      if (preview.playlist) {
        await media.startMediaDownload(format, quality, destination, destinationSettings, preview.playlist.entries.filter(entry => selected.has(entry.videoId)).map(entry => entry.videoId));
      } else if (format === "mp3" && preferred === 1 && quick?.cover === false) {
        await media.startMediaDownload(format, quality, destination, destinationSettings, undefined, undefined, false);
      } else if (format === "mp4" && fps) {
        await media.startMediaDownload(format, quality, destination, destinationSettings, undefined, fps);
      } else {
        await media.startMediaDownload(format, quality, destination, destinationSettings);
      }
      await getCurrentWindow().close();
    } catch (e) { setError(String(e)); starting.current = false; setBusy(false); }
  };

  useEffect(() => {
    if (loading || !preview || preferred < 0 || attemptedQuickStart.current) return;
    attemptedQuickStart.current = true;
    if (preview.playlist || !destination.trim()) return;
    const available = preferred === 1
      ? preview.hasAudio !== false && format === "mp3"
      : format === "mp4" && videoQuality > 0 && (!quick?.fps || fps !== undefined) && (preferred === 0 || videoQuality === preferred);
    if (available) void start();
  }, [loading, preview, preferred, format, videoQuality, destination, fps, quick]);

  const largest = preview?.resolutions[0] ?? 0;
  const playlist = preview?.playlist;
  const expanded = !!playlist || !!getCurrentWindow().label?.startsWith("media-confirm-playlist-");
  const mix = playlist?.mix;
  const trackCount = playlist?.entries.length ?? 0;
  const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase();
  const visibleEntries = playlist?.entries.filter(entry => normalize(entry.title).includes(normalize(filter.trim()))) ?? [];
  const selectAll = () => { if (!busy) setSelected(current => new Set([...current,...visibleEntries.map(entry => entry.videoId)])); };
  const clearSelection = () => { if (!busy) { setSelected(current => new Set([...current].filter(id => !visibleEntries.some(entry => entry.videoId === id)))); selectionAnchor.current = null; } };
  const toggleTrack = (id: string, index: number, range = false) => {
    if (busy || !playlist) return;
    setSelected(current => {
      const next = new Set(current);
      if (range && selectionAnchor.current !== null) {
        const low = Math.min(index, selectionAnchor.current), high = Math.max(index, selectionAnchor.current);
        visibleEntries.slice(low, high + 1).forEach(entry => next.add(entry.videoId));
      } else { if (next.has(id)) next.delete(id); else next.add(id); selectionAnchor.current = index; }
      return next;
    });
  };
  const selectRow = (id: string, index: number, event: React.MouseEvent) => {
    if (busy) return;
    if (event.shiftKey || event.ctrlKey || event.metaKey) toggleTrack(id, index, event.shiftKey);
    else { setSelected(new Set([id])); selectionAnchor.current = index; }
  };
  const rates = preview?.availableFps?.[videoQuality] ?? [];
  const showFps = format === "mp4" && !playlist;
  const qualityLabel = (q: number) => {
    if (format === "mp3") return `${q} kbps${q === 192 ? text(" — Recomendado", " — Recommended") : ""}`;
    if (playlist) return `${text("Até", "Up to")} ${q}p${q === 1080 ? text(" — Recomendado", " — Recommended") : ""}`;
    const names: Record<number, string> = { 4320: "8K", 2160: "4K", 1440: "Quad HD", 1080: "Full HD", 720: "HD" };
    return `${q}p${names[q] ? ` · ${names[q]}` : ""}${q === largest ? text(" — Recomendado", " — Recommended") : ""}`;
  };
  const fileName = playlist ? `${selected.size} ${text("arquivos", "files")} .${format}` : preview ? `${preview.fileStem || preview.title}-sfd.${format}` : "";
  const separator = destination.includes("\\") ? "\\" : "/";
  const joinFolder = (parent: string, child: string) => `${parent.replace(/[\\/]+$/, "")}${separator}${child}`;
  const categoryFolder = destination && (destinationSettings.autoOrganizeEnabled || destinationSettings.organizeFoldersOnDemand)
    ? joinFolder(destination, format === "mp3" ? "Músicas" : "Vídeos") : destination;
  const folder = playlist && categoryFolder ? joinFolder(categoryFolder, preview?.fileStem || preview?.title || "") : categoryFolder;

  const checkedEntries = playlist?.entries.filter(entry => selected.has(entry.videoId)) ?? [];
  const estimatedBytes = format === "mp3" && checkedEntries.length > 0 && checkedEntries.every(entry => (entry.duration ?? 0) > 0)
    ? checkedEntries.reduce((total, entry) => total + entry.duration! * audioQuality * 1000 / 8, 0) : null;
  const estimatedSize = estimatedBytes === null ? "" : ` (~${new Intl.NumberFormat(pt ? "pt-BR" : "en-US", {maximumFractionDigits:0}).format(estimatedBytes / 1024 / 1024)} MB)`;
  const failure = error && <div className="media-error" role="alert"><AlertCircle size={15} /><span>{error}</span></div>;
  const actions = <footer className="media-footer"><span className="media-filename" title={estimatedSize ? text("Tamanho aproximado do áudio; capa e metadados podem alterar o tamanho final.", "Estimated audio size; cover and metadata may change the final size.") : fileName}>{preview ? playlist ? `${fileName}${estimatedSize}` : `${text("arquivo", "file")}: ${fileName}` : "MP4 · MP3"}</span><button className="media-button media-quiet" disabled={busy} onClick={() => void getCurrentWindow().close()}>{text("Cancelar", "Cancel")}</button><button className="media-button media-primary" disabled={loading || busy || !preview || !destination || (!!playlist && selected.size === 0) || (format === "mp4" && !videoQuality)} onClick={() => void start()}>{busy ? <LoaderCircle className="media-spinner" size={16} /> : <Download size={16} />}{busy ? text("Preparando…", "Preparing…") : mix ? text("Baixar Mix", "Download Mix") : playlist ? text("Baixar playlist", "Download playlist") : format === "mp4" ? text("Baixar vídeo", "Download video") : text("Baixar áudio", "Download audio")}</button></footer>;
  const information = preview && <>
    <div className="media-preview">
      <div className="media-thumbnail">{playlist ? <CollectionCover image={quickPreview?.collection ? quickPreview.thumbnail : preview.thumbnail} ids={playlist.entries.map(e=>e.videoId)}/> : preview.thumbnail ? <img src={preview.thumbnail} alt="" draggable={false} /> : <Film size={32} />}<span>{playlist ? `${trackCount} ${text("faixas", "tracks")}` : media.formatDuration(preview.duration)}</span></div>
      <div><h2 title={preview.title}>{preview.title}</h2><p className="media-channel"><strong>{preview.channel}</strong>{preview.channelVerified && <BadgeCheck size={13} className="media-verified" aria-label={text("Canal verificado", "Verified channel")} />}{preview.viewCount != null && <span>· {new Intl.NumberFormat(pt ? "pt-BR" : "en-US", { notation: "compact", maximumFractionDigits: 1 }).format(preview.viewCount)} {text("visualizações", "views")}</span>}</p><div className="media-preview-state"><span className="media-video-kind">{mix ? text("Mix · lista atual", "Mix · current list") : playlist ? text("Playlist · pasta própria", "Playlist · separate folder") : text("Vídeo individual", "Single video")}</span>{playlist && <span className="media-ready"><Check size={12} />{text("Pronto", "Ready")}</span>}</div></div>
    </div>
    <div className="media-output-settings">
      {playlist && <label className="media-section-label" id="media-format-label">{text("Formato do download", "Download format")}</label>}
      <div className="media-format" role="group" aria-label={text("Formato", "Format")}>
        <button disabled={busy || !preview.resolutions.length} aria-pressed={format === "mp4"} onClick={() => setFormat("mp4")}><Video size={17} /><span>{text("Vídeo", "Video")}<small>MP4</small></span></button>
        <button disabled={busy || preview.hasAudio === false} title={preview.hasAudio === false ? text("Este vídeo não possui áudio", "This video has no audio") : undefined} aria-pressed={format === "mp3"} onClick={() => setFormat("mp3")}><Music2 size={17} /><span>{text("Áudio", "Audio")}<small>MP3</small></span></button>
      </div>
      <div className="media-quality">
        <div className="media-field-heading">
          <label>{text("Qualidade de saída", "Output quality")}</label>
          {showFps ? <label>FPS</label> : <span>{playlist && format === "mp4" ? text("Resolução nativa, sem ampliação", "Native resolution, no upscaling") : text("Capa e metadados", "Cover and metadata")}</span>}
        </div>
        <div className={showFps ? "media-resolution-fps" : undefined}>
          <CustomSelect disabled={busy} ariaLabel={text("Qualidade de saída", "Output quality")}
            value={String(format === "mp4" ? videoQuality : audioQuality)}
            options={(format === "mp4" ? preview.resolutions : [128,192,256,320]).map(q => ({value:String(q), label:qualityLabel(q)}))}
            onChange={value => {
              if (busy) return;
              if (format === "mp3") return setAudioQuality(Number(value));
              setVideoQuality(Number(value));
              if (fps && !preview.availableFps?.[value]?.includes(fps)) setFps(undefined);
            }}/>
          {showFps && <CustomSelect disabled={busy || !rates.length} ariaLabel="FPS"
            value={String(fps ?? "auto")}
            options={[{value:"auto",label:text("Automático","Auto")}, ...rates.map(rate => ({value:String(rate),label:`${rate} fps`}))]}
            onChange={value => setFps(value === "auto" ? undefined : Number(value))}/>}
        </div>
      </div>
    </div>
    {!playlist && <p className="media-help"><Check size={13} />{format === "mp3" ? text("Áudio convertido com capa e tags ID3. A qualidade depende da fonte original.", "Converted audio with cover and ID3 tags. Quality depends on the original source.") : preview.hasAudio === false ? text("Vídeo sem faixa de áudio na origem.", "The source video has no audio track.") : text("Resolução original com vídeo e áudio, sem aumento artificial de qualidade.", "Original resolution with video and audio, without artificial upscaling.")}</p>}
    <div className="media-destination-section">
      {playlist && <label className="media-section-label">{text("Destino do arquivo", "File destination")}</label>}
      <div className="media-destination"><Folder size={17} /><div><label>{text("Salvar em:", "Save to:")}</label><span className="media-path" title={folder}>{folder || text("Escolha uma pasta", "Choose a folder")}</span></div><button disabled={busy} onClick={() => void selectFolder()}>{text("Alterar", "Change")}</button></div>
    </div>
    {!!playlist?.unavailableCount && <p className="media-help media-playlist-notice" role="status"><Info size={15} />{playlist.unavailableCount} {text("faixa(s) indisponível(is) serão ignoradas. Outras falhas aparecem na fila.", "unavailable track(s) will be skipped. Other failures appear in the queue.")}</p>}
    {mix && <p className="media-help media-playlist-notice" role="status"><Info size={15} />{text(`Mix dinâmico: até ${playlist?.snapshotLimit ?? 50} faixas desta consulta. A seleção permanece fixa ao iniciar o download.`, `Dynamic Mix: up to ${playlist?.snapshotLimit ?? 50} tracks from this query. Your selection stays fixed when downloading.`)}</p>}
  </>;
  const trackList = playlist && <section className="media-playlist" aria-label={text("Selecionar músicas da playlist", "Select playlist tracks")}>
    <div className="media-playlist-toolbar"><strong>{selected.size} {text("de", "of")} {trackCount} {text("selecionadas", "selected")}</strong>{selected.size === trackCount && <span className="media-selection-state">{mix ? text("Mix completo", "Complete Mix") : text("Playlist completa", "Complete playlist")}</span>}<button className="media-button" disabled={busy || !visibleEntries.length} onClick={selectAll}>{text("Selecionar todas", "Select all")}</button><button className="media-button media-quiet" disabled={busy || !visibleEntries.length} onClick={clearSelection}>{text("Desmarcar todas", "Deselect all")}</button></div>
    <div className="media-playlist-filter"><Search size={14} /><input type="search" aria-label={text("Filtrar faixas da lista", "Filter tracks")} placeholder={text("Filtrar faixas da lista…", "Filter tracks…")} value={filter} disabled={busy} onChange={event => {setFilter(event.target.value);selectionAnchor.current=null;}} />{filter && <button aria-label={text("Limpar filtro", "Clear filter")} onClick={() => {setFilter("");selectionAnchor.current=null;}}><X size={13}/></button>}</div>
    <div className="media-playlist-list" ref={selectionList} role="group" aria-label={text("Músicas", "Tracks")}>{visibleEntries.map((entry, index) => <div className="media-playlist-row" data-selected={selected.has(entry.videoId)} key={entry.videoId} tabIndex={busy ? -1 : 0} onClick={event => selectRow(entry.videoId, index, event)} onKeyDown={event => {
      // Let the native checkbox handle Space once; row navigation remains shared.
      if (event.target instanceof HTMLInputElement && event.key === " ") return;
      if (event.key === " " || event.key === "Enter") { event.preventDefault(); toggleTrack(entry.videoId, index, event.shiftKey); }
      else if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
        event.preventDefault(); const next = event.key === "Home" ? 0 : event.key === "End" ? visibleEntries.length - 1 : Math.max(0, Math.min(visibleEntries.length - 1, index + (event.key === "ArrowDown" ? 1 : -1)));
        if (event.shiftKey) { selectionAnchor.current ??= index; toggleTrack(visibleEntries[next].videoId, next, true); }
        (selectionList.current?.children[next] as HTMLElement | undefined)?.focus();
      }
    }}><input type="checkbox" aria-label={entry.title} checked={selected.has(entry.videoId)} disabled={busy} onClick={event => {event.stopPropagation();}} onChange={event => toggleTrack(entry.videoId, index, (event.nativeEvent as MouseEvent).shiftKey)} /><Music2 size={14}/><span title={entry.title}>{entry.title}</span><time className="media-track-duration" title={entry.duration ? text("Duração", "Duration") : text("Duração não informada", "Duration not provided")}>{entry.duration ? media.formatDuration(entry.duration) : "—"}</time><small>{entry.index}</small></div>)}</div>
    {!visibleEntries.length && <div className="media-playlist-empty"><Search size={22}/><span>{text("Nenhuma faixa encontrada", "No tracks found")}</span></div>}
    <div className="media-playlist-shortcuts"><span>Ctrl+A {text("seleciona todas", "selects all")}</span><i>·</i><span>Shift+{text("clique seleciona intervalo", "click selects range")}</span><i>·</i><span>Ctrl+{text("clique alterna", "click toggles")}</span></div>
  </section>;

  return <main className={`media-window media-confirmation ${!loading && preview && expanded ? "is-playlist" : ""} ${loading || !preview ? "is-querying" : ""}`} onKeyDown={event => {
    if (!playlist || busy || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "a") return;
    if (event.target instanceof HTMLElement && event.target.closest("input:not([type=checkbox]), textarea, [contenteditable=true]")) return;
    event.preventDefault(); selectAll();
  }}>
    <header className="media-header" data-tauri-drag-region>
      <span className="media-header-icon">{playlist ? <Music2 size={19} /> : <Download size={19} />}</span>
      <div className="media-heading" data-tauri-drag-region><div className="media-title-line" data-tauri-drag-region><h1>{mix ? text("Baixar Mix", "Download Mix") : playlist ? text("Baixar playlist", "Download playlist") : text("Baixar vídeo ou música", "Download video or music")}</h1>{preview && <span className="media-quality-badge" data-tauri-drag-region>{mix ? `Mix · ${trackCount} ${text("faixas", "tracks")}` : playlist ? `${trackCount} ${text("faixas", "tracks")}` : largest >= 4320 ? "HD 8K" : largest >= 2160 ? "HD 4K" : largest >= 720 ? "HD" : largest > 0 ? "MP4 / MP3" : "MP3"}</span>}</div><p><span className="media-source-dot" />{media.mediaPlatform(preview?.url ?? "") ?? text("Mídia", "Media")} <span className="media-heading-separator">·</span> {text("Link detectado", "Link detected")}</p></div>
      <MediaWindowControls expandable={!loading && !!preview && expanded} />
    </header>
    <div className="media-body">
      {loading ? quickPreview ? <>
        <div className="media-preview">
          <div className="media-thumbnail">{quickPreview.collection ? <CollectionCover image={quickPreview.thumbnail} ids={quickPreview.tiles ?? []}/> : quickPreview.thumbnail && <img src={quickPreview.thumbnail} alt="" draggable={false}/>}</div>
          <div><h2 title={quickPreview.title}>{quickPreview.title}</h2>{quickPreview.channel && <p className="media-channel">{quickPreview.channel}</p>}<p role="status">{quickPreview.collection ? text("Consultando faixas…","Loading tracks…") : text("Consultando qualidades…", "Checking available qualities…")}</p></div>
        </div>
        {queryWait ? <MediaQueryLoading pt={pt} wait={queryWait}/> :
          <div className="media-query-skeleton" aria-hidden="true">
            <i/><i/><i/><i/>
          </div>}
      </> : <MediaQueryLoading pt={pt} wait={queryWait}/> : preview ? playlist ? <>
        <div className="media-playlist-options"><div className="media-playlist-settings">{information}{failure}</div>{actions}</div>
        {trackList}
      </> : <>{information}{failure}</> : <>
        <div className="media-placeholder"><AlertCircle size={28} /><strong>{text("Não foi possível consultar o link", "Could not load the link")}</strong><button className="media-button" disabled={retrySeconds > 0} onClick={() => setAttempt(a => a + 1)}><RotateCcw size={15} />{retrySeconds > 0 ? `${text("Tentar novamente em", "Retry in")} ${retrySeconds}s` : text("Tentar novamente", "Try again")}</button></div>
        {failure}
      </>}
    </div>
    {loading || !preview ? <footer className="media-footer media-query-footer"><button className="media-button media-quiet" onClick={()=>void getCurrentWindow().close()}>{text("Cancelar","Cancel")}</button></footer> : !playlist && actions}
  </main>;
}
