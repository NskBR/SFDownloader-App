import {TorrentPeerDetails,peerRatio,type ConnectionDetails} from "../components/torrent/TorrentPeerDetails";
import {invoke} from "@tauri-apps/api/core";
import {TorrentTelemetryTooltip} from "../components/torrent/TorrentTelemetryTooltip";
import "./torrent-transfer.css";
import {
  AlertTriangle,
  Ban,
  Disc3, Orbit, Server, ChartNoAxesColumn, Files,
  Clock3,
  Copy,
  Check,
  Download,
  FileText,
  FolderOpen,
  Gauge,
  HardDriveDownload,
  Minus,
  Pause,
  Play,

  ArrowLeft,
  Users,

  Upload,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { LogicalSize } from "@tauri-apps/api/dpi";
import { listen } from "@tauri-apps/api/event";

import { TorrentWindowCloseButton } from "../components/torrent/TorrentWindowCloseButton";
import * as service from "../services/downloadService";
import type { DownloadStatus, DownloadTask } from "../domain/download";
import { elapsedSeconds, formatElapsed } from "../utils/elapsedTime";
import { useTranslation } from "../i18n";

const bytes = (value: number | null) => {
  if (value === null || value < 0) return "Desconhecido";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let size = value,
    index = 0;
  while (size >= 1024 && index < 4) {
    size /= 1024;
    index++;
  }
  return `${size.toFixed(index ? 1 : 0)} ${units[index]}`;
};

const formatRemaining=(seconds:number)=>{if(!Number.isFinite(seconds)||seconds<0)return "Calculando…";const total=Math.ceil(seconds),hours=Math.floor(total/3600),minutes=Math.floor(total%3600/60),rest=total%60;return [hours?`${hours} h`:"",minutes?`${minutes} min`:"",rest||!hours&&!minutes?`${rest} s`:""].filter(Boolean).join(" ");};
const smoothedDownloadSpeed = (previous: number, next: number, status: DownloadStatus) => {
  if (status !== "downloading") return 0;
  if (next <= 0) return previous * 0.82;
  return previous <= 0 ? next : previous * 0.7 + next * 0.3;
};
interface TorrentProgressPayload {
  id: string;
  downloaded: number;
  verifiedBytes?: number;
  verificationTotal?: number;
  verificationSpeed?: number;
  verificationReadBytes?: number;
  diskWriteSpeed?: number;
  total: number | null;
  speed: number;
  uploadSpeed?: number;
  totalUploaded?: number;
  seeds?: number;
  peers?: number;
  trackers?: number;
  status: string;
  error?: string | null;
}

export function TorrentProgressWindow({ downloadId }: { downloadId: string }) {
  const { t } = useTranslation();
  const [task, setTask] = useState<DownloadTask | null>(null);
  const [downloaded, setDownloaded] = useState(0);
  const [verifiedBytes, setVerifiedBytes] = useState(0);
  const [verificationTotal,setVerificationTotal]=useState(0);
  const [verificationSpeed,setVerificationSpeed]=useState(0);
  const [verificationReadBytes,setVerificationReadBytes]=useState<number|null>(null);
  const [speed, setSpeed] = useState(0);
  const [diskWriteSpeed,setDiskWriteSpeed]=useState<number|null>(null);
  const [uploadSpeed, setUploadSpeed] = useState(0);
  const [totalUploaded,setTotalUploaded]=useState(0);
  const [peers, setPeers] = useState(0);
  const [trackers, setTrackers] = useState(0);
  const [status, setStatus] = useState<DownloadStatus>("pending");
  const [verificationComplete,setVerificationComplete]=useState(false);
  const previousVerificationStatus=useRef<DownloadStatus>("pending");
  const verificationCompletionTimer=useRef<ReturnType<typeof setTimeout>>();
  useEffect(()=>{
    const previous=previousVerificationStatus.current;
    previousVerificationStatus.current=status;
    if(previous==="checking_files" && (status==="downloading" || status==="connecting")){
      setVerificationComplete(true);
      clearTimeout(verificationCompletionTimer.current);
      verificationCompletionTimer.current=setTimeout(()=>setVerificationComplete(false),800);
    }else if(!["downloading","connecting"].includes(status)){
      clearTimeout(verificationCompletionTimer.current);
      setVerificationComplete(false);
    }
  },[status]);
  useEffect(()=>()=>clearTimeout(verificationCompletionTimer.current),[]);

  const [error, setError] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [detailsTab,setDetailsTab]=useState<"download"|"peers">("download");
  const detailsPanel=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(!detailsOpen)return;
    const area=detailsPanel.current?.firstElementChild as HTMLElement|null;
    if(!area)return;
    const wheel=(event:WheelEvent)=>{
      if(event.ctrlKey || event.shiftKey || Math.abs(event.deltaX)>Math.abs(event.deltaY))return;
      if(area.scrollHeight<=area.clientHeight)return;
      event.preventDefault();event.stopPropagation();
      const unit=event.deltaMode===1?16:event.deltaMode===2?area.clientHeight:1;
      area.scrollTop+=event.deltaY*unit*0.4;
    };
    area.addEventListener("wheel",wheel,{passive:false});
    return()=>area.removeEventListener("wheel",wheel);
  },[detailsOpen,detailsTab]);

  const [connectionDetails,setConnectionDetails]=useState<ConnectionDetails|null>(null);
  const [connectionError,setConnectionError]=useState(false);
  useEffect(()=>{
    if(!detailsOpen)return;
    let disposed=false;
    let previous:{time:number;details:ConnectionDetails}|null=null;
    let timer:ReturnType<typeof setTimeout>;
    const refresh=async()=>{
      try{const details=await invoke<NonNullable<typeof connectionDetails>>("torrent_connection_details",{id:downloadId});if(!disposed){
        const now=performance.now();
        for(const [address,peer] of Object.entries(details.peers)){
          const before=previous?.details.peers[address];const seconds=previous?(now-previous.time)/1000:0;
          if(before&&seconds>0){peer.downloadRate=Math.max(0,peer.counters.fetched_bytes-before.counters.fetched_bytes)/seconds;peer.uploadRate=Math.max(0,peer.counters.uploaded_bytes-before.counters.uploaded_bytes)/seconds;}
        }
        previous={time:now,details};setConnectionDetails(details);setConnectionError(false);
      }}
      catch{if(!disposed)setConnectionError(true);}
      if(!disposed)timer=setTimeout(()=>void refresh(),2000);
    };
    void refresh();return()=>{disposed=true;clearTimeout(timer);};
  },[detailsOpen,downloadId]);

  const [cancelOpen, setCancelOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const transportLock=useRef(false);
  const [transportAction,setTransportAction]=useState<"pausing"|"resuming"|null>(null);
  const transportLabel=transportAction==="resuming" ? (t.common.back==="Voltar"?"Retomando…":"Resuming…") : (t.common.back==="Voltar"?"Pausando…":"Pausing…");

  const [copied, setCopied] = useState(false);
  const appWindow = getCurrentWindow();
  const mainRef = useRef<HTMLElement>(null);

  const statusLabels: Record<DownloadStatus, string> = {
    pending: t.downloadWindow.pending,
    connecting: t.downloadWindow.pending,
    checking_files: t.downloadWindow.checkingFiles,
    downloading: t.downloadWindow.downloading,
    paused: t.downloadWindow.paused,
    assembling: t.downloadWindow.assembling,
    extracting: t.downloadWindow.extracting,
    completed: t.downloadWindow.completed,
    failed: t.downloadWindow.failed,
    cancelled: t.downloadWindow.cancelled,
  };

  useEffect(() => {
    void appWindow.show().catch(() => {});
    void appWindow.setFocus().catch(() => {});
  }, []);

  useEffect(() => {
    const fit = async () => {
      await document.fonts?.ready.catch(() => {});
      const targetHeight = cancelOpen ? 276 : 316;
      const [innerSize, scaleFactor] = await Promise.all([
        appWindow.innerSize(),
        appWindow.scaleFactor(),
      ]);
      void appWindow
        .setSize(new LogicalSize(innerSize.width / scaleFactor, targetHeight))
        .catch(() => {});
    };
    void fit();
  }, [cancelOpen]);

  const notFoundCount = useRef(0);

  useEffect(() => {
    let active = true;
    const activeStatuses = ["downloading", "checking_files", "assembling", "extracting", "completed"];

    const fetchTask = () => {
      void service.listDownloads().then((list) => {
        if (!active) return;
        const found = list.find((item) => item.id === downloadId || item.infoHash === downloadId);
        if (found) {
          notFoundCount.current = 0;
          setTask((current) => {
            if (!current) return found;
            const isDownloading = activeStatuses.includes(found.status);
            return {
              ...found,
              totalDownloaded: isDownloading
                ? Math.max(current.totalDownloaded, found.totalDownloaded)
                : found.totalDownloaded,
              speedCurrent: found.status === "downloading" && found.speedCurrent === 0
                ? current.speedCurrent
                : found.speedCurrent,
            };
          });

          setDownloaded((prev) => {
            const isDownloading = activeStatuses.includes(found.status);
            return isDownloading ? Math.max(prev, found.totalDownloaded) : found.totalDownloaded;
          });

          setSpeed((prev) => smoothedDownloadSpeed(prev, found.speedCurrent, found.status));

          setUploadSpeed(found.uploadSpeed ?? 0);
          setTotalUploaded(found.totalUploaded ?? 0);
          setPeers(found.peers ?? 0);
          if (found.trackers != null) setTrackers(found.trackers);
          setStatus((prev) => (prev === "pending" ? found.status : prev));
        } else {
          notFoundCount.current += 1;
          if (notFoundCount.current >= 3) {
            void appWindow.close();
          }
        }
      });
    };

    fetchTask();
    const interval = setInterval(fetchTask, task ? 2000 : 400);

    const listener = listen<TorrentProgressPayload>("download-progress", ({ payload }) => {
      if (payload.id !== downloadId) {
        return;
      }
      setStatus(payload.status as DownloadStatus);

      setDownloaded((prev) => {
        const isDownloading = activeStatuses.includes(payload.status);
        return isDownloading ? Math.max(prev, payload.downloaded) : payload.downloaded;
      });

      if (payload.verifiedBytes !== undefined) setVerifiedBytes(payload.verifiedBytes);
      setVerificationTotal(payload.verificationTotal??0);
      setVerificationReadBytes(payload.verificationReadBytes??null);
      setDiskWriteSpeed(payload.status==="downloading"||payload.status==="connecting"?payload.diskWriteSpeed??null:null);
      setVerificationSpeed(payload.status==="checking_files"?payload.verificationSpeed??0:0);

      setSpeed((prev) =>
        smoothedDownloadSpeed(prev, payload.speed, payload.status as DownloadStatus),
      );

      if (payload.uploadSpeed !== undefined) setUploadSpeed(payload.uploadSpeed);
      if (payload.totalUploaded !== undefined) setTotalUploaded(payload.totalUploaded);
      if (payload.peers !== undefined) setPeers(payload.peers);
      if (payload.trackers !== undefined) setTrackers(payload.trackers);

      setTask((current) => {
        if (!current) {
          fetchTask();
          return current;
        }
        const isDownloading = activeStatuses.includes(payload.status);
        return {
          ...current,
          status: payload.status as DownloadStatus,
          totalDownloaded: isDownloading
            ? Math.max(current.totalDownloaded, payload.downloaded)
            : payload.downloaded,
          speedCurrent: payload.status === "downloading" && payload.speed === 0
            ? current.speedCurrent
            : payload.speed,
        };
      });
      if (payload.error) setError(payload.error);
    });

    return () => {
      active = false;
      clearInterval(interval);
      void listener.then((dispose) => dispose());
    };
  }, [downloadId, task === null]);

  const pauseResume = async () => {
    if(transportLock.current || busy)return;
    transportLock.current=true;
    const resuming=!["pending","connecting","checking_files","downloading"].includes(status);
    setTransportAction(resuming?"resuming":"pausing");
    setError(null);
    const taskId = task?.id ?? downloadId;
    try {
      if (["pending", "connecting", "checking_files", "downloading"].includes(status)) {
        await service.pauseDownload(taskId);
        setStatus("paused");
        setSpeed(0);
      } else {
        const resumed = await service.resumeDownload(taskId);
        // A progress event may already have advanced the task while the command
        // was pending. Never replace that state with a stale command response.
        setStatus(current => ["paused", "failed", "cancelled"].includes(current) ? resumed.status : current);
      }
    } catch (cause) {
      if(resuming && String(cause).includes("Este download já está ativo.")){
        const current = (await service.listDownloads()).find(item => item.id === taskId);
        if (current) setStatus(current.status);
      }else{
        setError(String(cause));
      }
    } finally {
      transportLock.current=false;
      setTransportAction(null);
    }
  };

  const cancel = async (deleteFiles: boolean) => {
    setBusy(true);
    try {
      await service.cancelDownload(task?.id ?? downloadId, deleteFiles);
      setStatus("cancelled");
      setSpeed(0);
      setCancelOpen(false);
      await appWindow.close();
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  };

  const copyPath = (text: string) => {
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    });
  };

  const [history,setHistory] = useState<number[]>([]);
  const latestSpeed = useRef(speed);
  useEffect(()=>{ latestSpeed.current = speed; },[speed]);
  useEffect(()=>{
    if(status!=="downloading") return;
    const sample=()=>setHistory(previous=>[...previous.slice(-59), latestSpeed.current]);
    sample();
    const timer=window.setInterval(sample,1000);
    return ()=>window.clearInterval(timer);
  },[status,downloadId]);
  const [fileCount,setFileCount] = useState<number>();
  useEffect(()=>{
    if(!task?.infoHash) return;
    let current=true;
    const refresh=()=>void service.getTorrentFileSelection(task.infoHash!)
      .then(selection=>{if(current)setFileCount(selection?.selectedFileIndexes?.length);}).catch(()=>{});
    refresh();
    window.addEventListener("focus",refresh);
    return ()=>{current=false;window.removeEventListener("focus",refresh);};
  },[task?.infoHash]);
  if (!task)
    return (
      <main className="dw-window">
        <header className="dw-title" data-tauri-drag-region>
          <span>
            <Gauge />
            {t.torrentWindow.title}
          </span>
          <div className="dw-controls">
            <button
              type="button"
              title={t.common.minimize}
              aria-label={t.common.minimize}
              onClick={() => void appWindow.minimize()}
            >
              <Minus />
            </button>
            <TorrentWindowCloseButton title={t.common.close} onClose={() => void appWindow.close()} />
          </div>
        </header>
        <WindowSkeleton label={t.torrentWindow.loading}/>
      </main>
    );

  const total = task.fileSize ?? 0,
    isChecking = status === "checking_files",
    isCompleted = status === "completed",
    isActive = status === "downloading",
    isRunning = ["pending", "connecting", "checking_files", "downloading"].includes(status),
    isFailed = status === "failed" || status === "cancelled",

    verifyProgress = isChecking && verificationTotal > 0 ? Math.min(100, (verifiedBytes / verificationTotal) * 100) : 0,
    downloadProgress = total > 0 ? Math.min(100, (downloaded / total) * 100) : 0,
    progress = verificationComplete ? 100 : isChecking ? verifyProgress : (isCompleted ? 100 : downloadProgress),
    remaining = isActive && speed > 0 && total > downloaded ? (total - downloaded) / speed : -1,
    destination = task.finalPath.replace(/[\\/][^\\/]*$/, ""),

    isDiskSpaceError = Boolean(
      error && /os error 112|espaço insuficiente|not enough space/i.test(error),
    ),
    errorTitle = isDiskSpaceError
      ? t.downloadWindow.diskSpaceErrorTitle
      : t.downloadWindow.downloadErrorTitle,
    errorMessage = isDiskSpaceError
      ? t.downloadWindow.diskSpaceErrorHint
      : error;

  const pt=t.common.back==="Voltar";
  const rate=isActive ? bytes(speed)+"/s" : "0 B/s";
  const up=isActive ? bytes(uploadSpeed)+"/s" : "0 B/s";
  const write=isRunning && diskWriteSpeed!==null ? bytes(diskWriteSpeed)+"/s" : "—";
  const peak=Math.max(1,...history);
  const points=history.map((value,index)=>[502-(history.length-index-1)*8.45,78-value/peak*64]);
  const path=points.map(([x,y],index)=>(index?"L":"M")+x+" "+y).join(" ");
  return (
    <main ref={mainRef} className={`dw-window torrent-download-window tx-shell status-${verificationComplete ? "checking_files" : status} ${isCompleted ? "dw-complete" : "dw-progress"}${cancelOpen ? " cancel-open" : ""}`}>

      {!detailsOpen && <header className="tx-head" data-tauri-drag-region>
        <Orbit size={19}/>{pt?"Transferência torrent":"Torrent transfer"}
        <button title={t.common.minimize} aria-label={t.common.minimize} onClick={()=>void appWindow.minimize()}><Minus size={18}/></button>
        <TorrentWindowCloseButton title={t.common.close} onClose={()=>void appWindow.close()} size={18}/>
      </header>}
      {!detailsOpen && !cancelOpen && <>
        <div className="tx-hero">
          <span className="tx-disc"><Disc3 size={26}/></span>
          <div className="tx-copy">
            <h1 data-tooltip-overflow="" data-tooltip={task.fileName}>{task.fileName}</h1>
            <small>{bytes(downloaded)}{total>0 && " / "+bytes(total)}
              {!!fileCount && " · "+fileCount+(pt?" arquivo":" file")+(fileCount===1?"":"s")}
              {isCompleted && <button title={copied?t.downloadWindow.copiedPath:t.downloadWindow.copyDestination} onClick={()=>copyPath(task.finalPath)}>{copied?<Check size={14}/>:<Copy size={14}/>}</button>}
            </small>
            {isActive && <TorrentTelemetryTooltip className="tx-write" label="Escrita nos arquivos" title="Escrita nos arquivos" rows={[["Taxa atual",write]]} note="Bytes gravados pelo aplicativo. Pode incluir cache do Windows."><HardDriveDownload size={13}/><span>Escrita · {write}</span></TorrentTelemetryTooltip>}
          </div>
          <span className="tx-status" role="status">{transportAction?transportLabel:verificationComplete?(pt?"Verificação concluída":"Verification complete"):statusLabels[status]}</span>
        </div>
        <section className="tx-dashboard">
          <div className="tx-chart">
            {error ? <div className="tx-warning" role="alert"><AlertTriangle size={16}/> <strong>{errorTitle}</strong><p title={errorMessage??undefined}>{errorMessage}</p></div> : <>
              <strong>{Math.floor(progress)}%</strong>
              {isChecking ? <small>Leitura · {bytes(verificationSpeed)}/s{verificationReadBytes!==null && " · "+bytes(verificationReadBytes)+" lidos"}</small> :
                isCompleted ? <small>{formatElapsed(elapsedSeconds(task.createdAt, task.completedAt))}</small> :
                <TorrentTelemetryTooltip label={t.downloadWindow.remainingTime} title={t.downloadWindow.remainingTime}
                  rows={[["Estimativa",remaining>=0?formatRemaining(remaining):"—"],["Falta baixar",total>0?bytes(Math.max(0,total-downloaded)):"—"]]}>
                  <Clock3 size={14}/><span>{remaining>=0?formatRemaining(remaining)+(pt?" restantes":" left"):"—"}</span>
                </TorrentTelemetryTooltip>}
              {!isChecking && points.length>0 && <svg className="tx-curve" viewBox="0 0 506 85" preserveAspectRatio="none" aria-hidden="true">
                <defs><linearGradient id="tx-fill" x2="0" y2="1"><stop stopColor="currentColor" stopOpacity=".26"/><stop offset="1" stopColor="currentColor" stopOpacity="0"/></linearGradient></defs>
                <path d={path+" V85 H"+points[0][0]+" Z"} fill="url(#tx-fill)"/>
                <path d={path} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/>
                <circle cx="502" cy={points[points.length-1][1]} r="3.5" fill="currentColor"/>
              </svg>}
            </>}
          </div>
          <div className="tx-track" role="progressbar" aria-label={statusLabels[status]} aria-valuenow={Math.floor(progress)}><i style={{width:progress+"%"}}/></div>
          <div className="tx-metrics">
            <div><TorrentTelemetryTooltip label={t.torrentWindow.downloadSpeed} title="Velocidade de transferência" rows={[["Download",rate],["Upload",up]]}><Download size={14}/>Download</TorrentTelemetryTooltip><b>{rate}</b></div>
            <div><TorrentTelemetryTooltip label={t.torrentWindow.uploadSpeed} title="Upload" rows={[["Upload",up],["Total enviado",bytes(totalUploaded)]]}><Upload size={14}/>Upload</TorrentTelemetryTooltip><b>{up}</b></div>
            <div><TorrentTelemetryTooltip label={peers+" peers transferindo, "+trackers+" trackers configurados"} title="Conexões do torrent" rows={[["Peers transferindo",peers],["Trackers configurados",trackers],["Total enviado",bytes(totalUploaded)]]}><Users size={14}/>Peers</TorrentTelemetryTooltip><b>{peers}</b></div>
            <div><TorrentTelemetryTooltip label="Trackers" title="Trackers" rows={[["Trackers configurados",trackers]]}><Server size={14}/>Trackers</TorrentTelemetryTooltip><b>{trackers}</b></div>
          </div>
        </section>
        <footer className="tx-foot">
          <button className="tx-quiet" aria-label={t.downloadWindow.moreDetails} onClick={()=>setDetailsOpen(true)}><ChartNoAxesColumn size={16}/>{pt?"Detalhes":"Details"}</button>
          {!isCompleted && !isFailed && <button className="tx-quiet" onClick={()=>void service.openTorrentFileSelectionWindow(task.id)}><Files size={16}/>{pt?"Editar arquivos":"Edit files"}</button>}
          {isCompleted ? <>
            <button className="tx-btn tx-push" onClick={()=>void service.revealInFolder(task.finalPath).finally(()=>appWindow.close())}><FolderOpen size={16}/>{t.common.openFolder}</button>
            <button className="tx-btn tx-primary" onClick={()=>void service.openFile(task.finalPath).finally(()=>appWindow.close())}><FileText size={16}/>{t.common.openFile}</button>
          </> : <>
            <button className="tx-btn tx-push" onClick={()=>isFailed?void appWindow.close():setCancelOpen(true)} disabled={busy}>{isFailed?t.common.close:t.common.cancel}</button>
            <button className="tx-btn tx-primary" disabled={busy || !!transportAction || (!isRunning && !isFailed && status!=="paused")} aria-busy={!!transportAction}
              aria-label={transportAction?transportLabel:isFailed?(pt?"Tentar novamente":"Retry"):isRunning?t.downloads.pauseDownload:t.downloads.resumeDownload} onClick={()=>void pauseResume()}>
              {isRunning?<Pause size={16}/>:<Play size={16}/>}{isFailed?(pt?"Tentar novamente":"Retry"):isRunning?(pt?"Pausar":"Pause"):(pt?"Retomar":"Resume")}
            </button>
          </>}
        </footer>
      </>}
      {detailsOpen && (
        <div className="dw-details dw-details-full">
          <div className="dw-details-header" data-tauri-drag-region>
            <button className="dw-details-back nodrag" onClick={() => setDetailsOpen(false)}>
              <ArrowLeft size={16} />
              {t.common.back}
            </button>
            <span className="dw-details-header-title">{t.torrentWindow.detailsTitle}</span>
          <div className="torrent-details-tabs nodrag" role="tablist" aria-label={t.torrentWindow.detailsTitle}>
            {(["download","peers"] as const).map(tab=><button key={tab} type="button" role="tab" id={`torrent-tab-${tab}`} aria-selected={detailsTab===tab} aria-controls={`torrent-panel-${tab}`} onClick={()=>setDetailsTab(tab)} onKeyDown={event=>{if(["ArrowLeft","ArrowRight","Home","End"].includes(event.key)){event.preventDefault();const next=event.key==="Home"?"download":event.key==="End"?"peers":tab==="download"?"peers":"download";setDetailsTab(next);document.getElementById(`torrent-tab-${next}`)?.focus();}}} tabIndex={detailsTab===tab?0:-1}>{tab==="download"?<Download size={14}/>:<Users size={14}/>} {tab==="download"?"Download":"Peers"}</button>)}
          </div>
            <button type="button" className="dw-details-close nodrag" aria-label={t.common.close} title={t.common.close} onClick={() => void appWindow.close()}><X size={16}/></button>
          </div>

          <div ref={detailsPanel} className="dw-details-compact-body torrent-details-panel" role="tabpanel" id={`torrent-panel-${detailsTab}`} aria-labelledby={`torrent-tab-${detailsTab}`}>

            {detailsTab==="peers" ? <div className="dw-details-card torrent-connection-details">
              <TorrentPeerDetails details={connectionDetails} error={connectionError} formatBytes={bytes}/>
            </div> : <div className="dw-details-card">
              <div className="dw-detail-row"><span className="dw-detail-label">Info hash</span><span className="dw-detail-val" title={task.infoHash || undefined}>{task.infoHash || "—"}</span></div>
              <div className="dw-detail-row"><span className="dw-detail-label">Recebido / total</span><span className="dw-detail-val">{bytes(downloaded)} / {bytes(total)}</span></div>
              <div className="dw-detail-row"><span className="dw-detail-label">Total enviado</span><span className="dw-detail-val">{bytes(totalUploaded)}</span></div>
              <div className="dw-detail-row"><span className="dw-detail-label">Ratio (enviado / recebido)</span><span className="dw-detail-val">{peerRatio(downloaded,totalUploaded)}</span></div>
              <div className="dw-detail-row"><span className="dw-detail-label">Tempo estimado</span><span className="dw-detail-val">{remaining>=0?formatRemaining(remaining):"—"}</span></div>
              <div className="dw-detail-row">
                <span className="dw-detail-label">{t.torrentWindow.downloadSpeed}</span>
                <span className="dw-detail-val">{bytes(speed)}/s</span>
              </div>
              <div className="dw-detail-row"><span className="dw-detail-label">Escrita nos arquivos</span><span className="dw-detail-val">{isRunning&&diskWriteSpeed!==null?`${bytes(diskWriteSpeed)}/s`:"—"}</span></div>
              {isChecking&&<div className="dw-detail-row"><span className="dw-detail-label">Leitura na verificação</span><span className="dw-detail-val">{bytes(verificationSpeed)}/s</span></div>}
              <div className="dw-detail-row">
                <span className="dw-detail-label">{t.torrentWindow.uploadSpeed}</span>
                <span className="dw-detail-val">{bytes(uploadSpeed)}/s</span>
              </div>
              <div className="dw-detail-row">
                <span className="dw-detail-label">{t.torrentWindow.peers}</span>
                <span className="dw-detail-val">{peers}</span>
              </div>
              <div className="dw-detail-row">
                <span className="dw-detail-label">{t.torrentWindow.trackers}</span>
                <span className="dw-detail-val">{trackers || "—"}</span>
              </div>
              <div className="dw-detail-row">
                <span className="dw-detail-label">{t.downloadWindow.destinationFolder}</span>
                <span className="dw-detail-val">{destination}</span>
              </div>
            </div>}
          </div>
        </div>
      )}

      {cancelOpen && (
        <section className="dw-cancel-sheet" role="dialog" aria-modal="true" aria-labelledby="torrent-cancel-title">
          <div className="dw-cancel-sheet-header">
            <span className="dw-cancel-sheet-icon"><Ban aria-hidden="true" /></span>
            <div className="dw-cancel-sheet-text">
              <h2 id="torrent-cancel-title" className="dw-cancel-sheet-title">Cancelar torrent?</h2>
              <p className="dw-cancel-sheet-desc">Escolha se os arquivos locais devem permanecer no diretório.</p>
            </div>
          </div>
          <div className="dw-cancel-sheet-sep" />
          <div className="dw-cancel-sheet-actions">
            <button className="dw-cancel-btn-keep" onClick={() => setCancelOpen(false)} disabled={busy}>Voltar</button>
            <button className="dw-cancel-btn-keep" onClick={() => void cancel(false)} disabled={busy}>
              Manter arquivos
            </button>
            <button className="dw-cancel-btn-delete" onClick={() => void cancel(true)} disabled={busy}>
              Excluir arquivos
            </button>
          </div>
        </section>
      )}
    </main>
  );
}






import { WindowSkeleton } from "../components/WindowSkeleton";
