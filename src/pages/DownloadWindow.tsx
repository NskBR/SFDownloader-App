import { open } from "@tauri-apps/plugin-dialog";
import { downloadRecovery } from "../domain/downloadRecovery";
import { TransferGraph } from "../components/TransferGraph";
import { visibleInterval } from "../services/visibleInterval";
import { useTaskbarProgress } from "../hooks/useTaskbarProgress";
import {
  AlertTriangle,
  Ban,
  ChevronDown,
  Clock3,
  Copy,
  Check,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  Link2,
  Minus,
  Pause,
  Play,
  Trash2,
  X,
  ArrowLeft,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { LogicalSize } from "@tauri-apps/api/dpi";
import { listen } from "@tauri-apps/api/event";
import { FileIcon } from "../components/downloads/FileIcon";
import * as service from "../services/downloadService";
import type {
  DownloadProgress,
  DownloadStatus,
  DownloadTask,
} from "../domain/download";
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

const eta = (seconds: number) => {
  if (!Number.isFinite(seconds) || seconds < 0) return "—";
  if (seconds < 60) return `${Math.ceil(seconds)}s`;
  if (seconds < 3600) return `${Math.ceil(seconds / 60)}min`;
  const totalHours = Math.ceil(seconds / 3600);
  if (totalHours < 24) return `${totalHours}h`;

  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days < 365) return `${days}d${hours ? ` ${hours}h` : ""}`;

  const years = Math.floor(days / 365);
  const remainingDays = days % 365;
  return `${years}a${remainingDays ? ` ${remainingDays}d` : ""}`;
};

const sourceDomain = (value: string) => {
  try {
    return new URL(value).hostname.replace(/^www\./, "");
  } catch {
    return "—";
  }
};

const formatDateTime = (value: string | null) => {
  if (!value) return "—";
  const date = new Date(value);
  return (
    date.toLocaleDateString("pt-BR") +
    " " +
    date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
  );
};

function Donut({ value, status }: { value: number; status: DownloadStatus }) {
  const size = 74,
    stroke = 5,
    radius = (size - stroke) / 2,
    circumference = 2 * Math.PI * radius,
    clamped = Math.max(0, Math.min(100, value)),
    offset = circumference - (clamped / 100) * circumference;
  const strokeColor =
    status === "completed"
      ? "var(--st-completed)"
      : status === "failed" || status === "cancelled"
        ? "var(--st-failed)"
        : status === "paused"
          ? "var(--st-paused)"
          : "url(#dw-donut-gradient)";

  return (
    <div className="dw-donut" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <defs>
          <linearGradient
            id="dw-donut-gradient"
            x1="0%"
            y1="0%"
            x2="100%"
            y2="100%"
          >
            <stop offset="0%" stopColor="var(--ember-stop-1, var(--ember-solid))" />
            <stop offset="100%" stopColor="var(--ember-stop-2, var(--ember-solid))" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--dw-track)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{
            transition: "stroke 0.2s ease",
          }}
        />
      </svg>
      <div className="dw-donut-center">
        <strong>{status === "completed" ? <Check aria-label="100%" /> : Math.round(clamped) + "%"}</strong>
        
      </div>
    </div>
  );
}

function TitleDownloadIcon({ status }: { status: DownloadStatus }) {
  const strokeColor =
    status === "completed"
      ? "var(--st-completed)"
      : status === "failed" || status === "cancelled"
        ? "var(--st-failed)"
        : status === "paused"
          ? "var(--st-paused)"
          : "url(#dw-title-gradient)";

  return (
    <svg
      className="dw-title-icon"
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke={strokeColor}
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ transition: "stroke 0.25s ease", flexShrink: 0 }}
    >
      <defs>
        <linearGradient
          id="dw-title-gradient" gradientUnits="userSpaceOnUse"
          x1="0%"
          y1="0%"
          x2="100%"
          y2="100%"
        >
          <stop offset="0%" stopColor="var(--ember-stop-1, var(--ember-solid))" />
          <stop offset="100%" stopColor="var(--ember-stop-2, var(--ember-solid))" />
        </linearGradient>
      </defs>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <g className="dw-title-arrow"><polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" /></g>
    </svg>
  );
}

export function DownloadWindow({ downloadId }: { downloadId: string }) {
  useTaskbarProgress();
  const { t, language } = useTranslation();
  const [task, setTask] = useState<DownloadTask | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [downloaded, setDownloaded] = useState(0);
  const [speed, setSpeed] = useState(0);
  const [diskWriteSpeed,setDiskWriteSpeed]=useState<number|null>(null);
  const [status, setStatus] = useState<DownloadStatus>("pending");
  const [error, setError] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedError, setCopiedError] = useState(false);
  const [editor, setEditor] = useState<"link" | "password" | null>(null);
  const [value, setValue] = useState("");
  const [actionError, setActionError] = useState("");
  const pt = language === "pt-BR";
  const [extraction, setExtraction] = useState<string | null>(null);
  const appWindow = getCurrentWindow();
  const mainRef = useRef<HTMLElement>(null);
  const notFoundCount = useRef(0);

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

  const showProtectionNotice = editor === "password" && /OFME/i.test(task?.fileName ?? "");

  useEffect(() => {
    const fit = async () => {
      await document.fonts?.ready.catch(() => {});
      const targetHeight = cancelOpen ? 276 : showProtectionNotice ? 304 : 212;
      const [innerSize, scaleFactor] = await Promise.all([
        appWindow.innerSize(),
        appWindow.scaleFactor(),
      ]);
      void appWindow
        .setSize(new LogicalSize(innerSize.width / scaleFactor, targetHeight))
        .catch(() => {});
    };
    void fit();
  }, [cancelOpen, showProtectionNotice]);

  useEffect(() => {
    let active = true;
    const activeStatuses = [
      "downloading",
      "checking_files",
      "assembling",
      "extracting",
      "completed",
    ];

    let fetching = false;
    const fetchTask = () => {
      if (fetching) return;
      fetching = true;
      void service.getDownload(downloadId).then(found => {
        if (!active) return;
        if (found) {
          if (["completed", "failed", "extracting"].includes(found.status)) {
            void service.extractionStatus(downloadId).then(result => {
              if (active) setExtraction(result);
            }).catch(() => {});
          }
          if (found.status === "failed") {
            void service.lastTransferError(downloadId).then(message => {
              if (active && message) setError(previous => previous ?? message);
            }).catch(() => {});
          }
          setLoadError(null);
          notFoundCount.current = 0;
          setTask((current) => {
            if (!current) return found;
            const isDownloading = activeStatuses.includes(found.status);
            return {
              ...found,
              totalDownloaded: isDownloading
                ? Math.max(current.totalDownloaded, found.totalDownloaded)
                : found.totalDownloaded,
              speedCurrent:
                found.status === "downloading" && found.speedCurrent === 0
                  ? current.speedCurrent
                  : found.speedCurrent,
            };
          });

          setDownloaded((prev) => {
            const isDownloading = activeStatuses.includes(found.status);
            return isDownloading
              ? Math.max(prev, found.totalDownloaded)
              : found.totalDownloaded;
          });

          setSpeed((prev) => {
            if (found.status === "downloading" && found.speedCurrent === 0) {
              return prev;
            }
            return found.speedCurrent;
          });

          setStatus(found.status);
        } else {
          notFoundCount.current += 1;
          if (notFoundCount.current >= 3) {
            void appWindow.close();
          }
        }
      }).catch(cause => {
        if (active) setLoadError(String(cause));
      }).finally(() => { fetching = false; });
    };

    const stopRefresh = visibleInterval(fetchTask, task ? 3000 : 400);

    const archiveListener = listen<[string, string]>("archive-status", ({ payload: [id, message] }) => {
      if (active && id === downloadId) setExtraction(message);
    });
    const listener = listen<DownloadProgress>(
      "download-progress",
      ({ payload }) => {
        if (payload.id !== downloadId) return;

        setStatus(payload.status);
        if (payload.status !== "failed") {
          setError(null);
        }
        if (payload.status !== "failed" && payload.status !== "completed") {
          setActionError("");
          setEditor(null);
          setValue("");
        }
        if (payload.status === "completed") {
          void service.extractionStatus(downloadId).then(result => {
            if (active) setExtraction(result);
          }).catch(() => {});
        }

        setDownloaded((prev) => {
          const isDownloading = activeStatuses.includes(payload.status);
          return isDownloading
            ? Math.max(prev, payload.downloaded)
            : payload.downloaded;
        });

        setDiskWriteSpeed(payload.status==="downloading"?payload.diskWriteSpeed??null:null);
        setSpeed((prev) => {
          if (payload.status === "downloading" && payload.speed === 0) {
            return prev;
          }
          return payload.speed;
        });

        setTask((current) => {
          if (!current) {
            fetchTask();
            return current;
          }
          const isDownloading = activeStatuses.includes(payload.status);
          return {
            ...current,
            status: payload.status,
            totalDownloaded: isDownloading
              ? Math.max(current.totalDownloaded, payload.downloaded)
              : payload.downloaded,
            speedCurrent:
              payload.status === "downloading" && payload.speed === 0
                ? current.speedCurrent
                : payload.speed,
          };
        });
        if (payload.error) {
          setError(payload.error);
        }
      },
    );

    return () => {
      active = false;
      stopRefresh();
      void archiveListener.then((dispose) => dispose());
      void listener.then((dispose) => dispose());
    };
  }, [downloadId, task === null]);

  const extractionError = status === "completed" && extraction?.startsWith("Erro na extração:") ? extraction : null;
  const recovery = downloadRecovery(extractionError || error, !!extractionError);
  const needsPassword = recovery === "password";
  const labels = pt
    ? { link:"Atualizar link", folder:"Alterar destino", password:"Nova senha", retry:"Tentar novamente" }
    : { link:"Update link", folder:"Change folder", password:"New password", retry:"Retry" };
  const dismissEditor = () => { setValue(""); setEditor(null); setActionError(""); };
  const recover = async () => {
    if (busy) return;
    if (!editor && (recovery === "password" || recovery === "link")) {
      setActionError("");
      setEditor(recovery);
      return;
    }
    if (recovery === "retry" && !editor) return pauseResume();
    setBusy(true);
    setActionError("");
    try {
      if (editor === "password") {
        const message = await service.retryArchiveExtraction(downloadId, value);
        setExtraction(message);
        dismissEditor();
        return;
      }
      if (editor === "link") {
        const link = value.trim();
        if (!/^https?:\/\//i.test(link)) throw new Error(pt ? "Informe um link HTTP ou HTTPS." : "Enter an HTTP or HTTPS link.");
        setTask(await service.replaceDownloadUrl(downloadId, new URL(link).href));
      } else {
        const folder = await open({directory:true, multiple:false});
        if (typeof folder !== "string") return;
        setTask(await service.changeDownloadDestination(downloadId, folder));
      }
      dismissEditor();
      setError(null);
      const resumed = await service.resumeDownload(downloadId);
      setStatus(current => current === "failed" ? resumed.status : current);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      setActionError(message);
      if (editor === "password") setValue("");
    } finally { setBusy(false); }
  };

  const pauseResume = async () => {
    if (busy) return;
    setBusy(true);
    setActionError("");
    setError(null);
    try {
      if (["pending", "downloading"].includes(status)) {
        await service.pauseDownload(downloadId);
        setStatus("paused");
        setSpeed(0);
      } else {
        const resumed = await service.resumeDownload(downloadId);
        setStatus(current => ["failed","cancelled","paused"].includes(current) ? resumed.status : current);
      }
    } catch (cause) {
      setError(String(cause));
    } finally { setBusy(false); }
  };

  const cancel = async (deleteFiles: boolean) => {
    setBusy(true);
    try {
      await service.cancelDownload(downloadId, deleteFiles);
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

  const copyError = (text: string) => {
    void navigator.clipboard.writeText(text).then(() => {
      setCopiedError(true);
      window.setTimeout(() => setCopiedError(false), 1600);
    });
  };

  const copyUrl = (text: string) => {
    void navigator.clipboard.writeText(text).then(() => {
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1600);
    });
  };

  if (!task)
    return (
      <main className="dw-window">
        <header className="dw-title" data-tauri-drag-region>
          <span>
            <Download />
            {t.downloadWindow.title}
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
            <button
              type="button"
              title={t.common.close}
              aria-label={t.common.close}
              onClick={() => void appWindow.close()}
            >
              <X />
            </button>
          </div>
        </header>
        <div className="dw-loading" aria-busy={!loadError}>
          {loadError ? <p className="dw-load-error" role="alert"><AlertTriangle size={18}/>{loadError}</p> : <>
            <div className="dw-loading-preview" aria-hidden="true"><span className="dw-skeleton dw-skeleton-icon"/><div><span className="dw-skeleton dw-skeleton-name"/><span className="dw-skeleton dw-skeleton-meta"/><span className="dw-skeleton dw-skeleton-size"/></div></div>
            <p className="dw-loading-label" role="status">{t.downloadWindow.loadingDetails}</p>
          </>}
        </div>
      </main>
    );

  const total = task.fileSize ?? 0,
    isAssembling = status === "assembling",
    isExtracting = status === "extracting",
    isChecking = status === "checking_files",
    isCompleted = status === "completed",
    isActive = [
      "downloading",
      "assembling",
      "extracting",
      "checking_files",
    ].includes(status),
    isFailed = status === "failed" || status === "cancelled",
    progress = total > 0 ? Math.min(100, (downloaded / total) * 100) : 0,
    remaining =
      speed > 0 && total > downloaded ? (total - downloaded) / speed : -1,
    domain = sourceDomain(task.originalUrl),
    destination = task.finalPath.replace(/[\\/][^\\/]*$/, ""),
    fileType = task.extension?.trim().toUpperCase() || "—";

  const warning = actionError || error || extractionError;
  const prompt = editor === "password" ? (pt ? "Senha do arquivo" : "Archive password") : (pt ? "Cole o novo link do arquivo" : "Paste the new file URL");
  return (
    <main
      ref={mainRef}
      className={`dw-window transfer-panel status-${status} ${isCompleted ? "dw-complete" : "dw-progress"}${cancelOpen ? " cancel-open" : ""}`}
    >
      <header className="dw-title" data-tauri-drag-region>
        <span className="dw-title-text" data-tauri-drag-region>
          <TitleDownloadIcon status={status} />
          <span className="dw-title-copy">
            <span
              className="dw-title-name"
              data-tooltip-overflow="" data-tooltip={task.fileName}
              data-tauri-drag-region
            >
              {task.fileName}
            </span>
            <span className="dw-title-subtitle">
              {t.downloadWindow.fileType} {fileType}
            </span>
          </span>
        </span>
        <div className="dw-controls">
          <button
            title={t.titlebar.minimizeTooltip}
            aria-label={t.titlebar.minimizeTooltip}
            onClick={() => void appWindow.minimize()}
          >
            <Minus />
          </button>
          <button
            title={t.titlebar.closeTooltip}
            aria-label={t.titlebar.closeTooltip}
            onClick={() => void appWindow.close()}
          >
            <X />
          </button>
        </div>
      </header>

      {!detailsOpen && !cancelOpen && (
        <>
          <section className="dw-body">
            <div className="dw-left">
              <Donut value={isCompleted ? 100 : progress} status={status} />
            </div>

            <div className="dw-right">
              <div className="dw-right-top">
                <div className="dw-right-info">
                  <p className="dw-origin">
                    <Link2 size={14} aria-hidden="true" />
                    <span className="dw-origin-domain" data-tooltip-overflow="" data-tooltip={domain}>{domain}</span>
                  </p>

                  {isCompleted && (
                    <p className="dw-meta dw-inline-status">
                      {extractionError ? (pt ? "Falha na extração" : "Extraction failed") : <>{t.downloadWindow.completedIn} {formatElapsed(elapsedSeconds(task.createdAt, task.completedAt))}</>}
                    </p>
                  )}
<div className="dw-size-row">
                    
                    {isCompleted && (
                      <button
                        className="dw-icon-btn"
                        title={
                          copied
                            ? t.downloadWindow.copiedPath
                            : t.downloadWindow.copyDestination
                        }
                        onClick={() => copyPath(task.finalPath)}
                      >
                        {copied ? <Check /> : <Copy />}
                      </button>
                    )}
                    <p className="dw-size">
                      {bytes(downloaded)}
                      {!isCompleted && total ? (
                        <em> / {bytes(total)}</em>
                      ) : null}
                    </p>
                  </div>

                  {!isCompleted && (
                    <p className="dw-meta dw-meta-progress">
                      {error ? (
                        <span>{statusLabels[status]}</span>
                      ) : isExtracting ? (
                        <span>{t.downloadWindow.extractingFiles}</span>
                      ) : isAssembling ? (
                        <span>{t.downloadWindow.assemblingParts}</span>
                      ) : isChecking ? (
                        <span className="dw-meta-checking">{t.downloadWindow.checkingIntegrity}</span>
                      ) : (
                        <>
                          {isActive ? `${bytes(speed)}/s` : "0 B/s"}
                          {status === "downloading" && remaining >= 0 && <><span className="dw-dot">•</span>{eta(remaining)}</>}
                          <span className="dw-dot">•</span><span className="dw-inline-status">{statusLabels[status]}</span>
                        </>
                      )}
                    </p>
                  )}
                </div>

                <div className="dw-file-badge">
                  <FileIcon extension={task.extension} width={50} height={56} />
                </div>
              </div>

            </div>
          </section>
          {editor ? (
            <form className="transfer-editor" id="transfer-recovery" onSubmit={event => {event.preventDefault(); if (value) void recover();}}>
              <input autoFocus aria-label={prompt} autoComplete="off" spellCheck={false} disabled={busy}
                type={editor === "password" ? "password" : "url"} value={value} placeholder={prompt}
                onChange={event => {setValue(event.target.value);setActionError("");}}
                onKeyDown={event => {if(event.key === "Escape" && !busy) dismissEditor();}} />
            </form>
          ) : isCompleted && !warning && extraction?.startsWith("Aguardando partes do arquivo") ? (
            <div className="transfer-notice" role="status"><span>{pt ? extraction : extraction.replace("Aguardando partes do arquivo · falta a parte", "Waiting for archive volumes · missing part")}</span></div>
          ) : isCompleted && !warning ? (
            <div className="transfer-destination" data-tooltip-overflow="" data-tooltip={destination}>
              <FolderOpen size={15}/><span>{destination}</span>
            </div>
          ) : warning || (isExtracting && extraction) ? (
            <div className={`transfer-notice${warning ? " is-error" : ""}`} role={warning ? "alert" : "status"} data-tooltip={warning || extraction || undefined}>
              {warning && <AlertTriangle size={15}/>}<span>{warning || extraction}</span>
            </div>
          ) : (
            <div className="transfer-history">
              <span className="download-disk-write" title={language === "en-US" ? "File writes may include the Windows cache." : "A escrita nos arquivos pode incluir o cache do Windows."}>
                {language === "en-US" ? "Disk write" : "Escrita"} · {status === "downloading" && diskWriteSpeed !== null ? `${bytes(diskWriteSpeed)}/s` : "—"}
              </span>
              <TransferGraph speed={speed} running={status==="downloading"} percent={total ? Math.round(progress) : undefined} label={statusLabels[status]}/>
            </div>
          )}

          {showProtectionNotice && (
            <aside className="transfer-protection-notice">
              <p>{pt ? "O nome do arquivo contém OFME. Consulte o histórico para verificar se o Microsoft Defender detectou algo." : "The filename contains OFME. Check Protection History for any Microsoft Defender detections."}</p>
              <button type="button" onClick={() => {
                void service.openProtectionHistory().catch(() => setActionError(pt
                  ? "Abra Segurança do Windows → Histórico de proteção."
                  : "Open Windows Security → Protection History."));
              }}>
                {pt ? "Abrir Histórico de proteção" : "Open Protection History"}
              </button>
            </aside>
          )}
          <footer className="dw-footer">
            {editor ? (
              <div className="recovery-feedback" role="status" data-tooltip={actionError || undefined}>
                {actionError || (editor === "link" ? (pt ? "Use o mesmo arquivo" : "Use the same file") : (pt ? "Sem baixar novamente" : "No new download"))}
              </div>
            ) : (
              <button className="dw-details-toggle" onClick={() => setDetailsOpen(true)}>
                <ChevronDown />{t.downloadWindow.moreDetails}
              </button>
            )}
            {editor ? (
              <div className="dw-footer-actions">
                <button className="dw-btn-ghost" disabled={busy} onClick={dismissEditor}>{pt ? "Voltar" : "Back"}</button>
                <button className="dw-btn-primary" form="transfer-recovery" type="submit" disabled={busy || !value}>
                  {busy ? "…" : editor === "link" ? (pt ? "Retomar" : "Resume") : (pt ? "Extrair" : "Extract")}
                </button>
              </div>
            ) : isCompleted && !needsPassword ? (

              <div className="dw-footer-actions">
                <button
                  className="dw-btn-ghost"
                  onClick={async () => {
                    try {
                      await service.revealInFolder(task.finalPath);
                    } finally {
                      void appWindow.close();
                    }
                  }}
                >
                  <FolderOpen size={16} />
                  {t.common.openFolder}
                </button>
                <button
                  className="dw-btn-primary"
                  onClick={async () => {
                    try {
                      await service.openFile(task.finalPath);
                    } finally {
                      void appWindow.close();
                    }
                  }}
                >
                  <FileText size={16} />
                  {t.common.openFile}
                </button>
              </div>
            ) : isFailed || needsPassword ? (
              <div className="dw-footer-actions">
                <button className="dw-btn-ghost" disabled={busy} onClick={()=>void appWindow.close()}>{t.common.close}</button>
                <button className="dw-btn-primary" disabled={busy} onClick={()=>void recover()}>
                  {busy ? "…" : labels[recovery]}
                </button>
              </div>
            ) : (
              <div className="dw-footer-actions">
                <button className="dw-btn-ghost" disabled={busy} onClick={() => setCancelOpen(true)}>
                  <Ban size={15} />{t.common.cancel}
                </button>
                <button className="dw-btn-primary" disabled={busy || !["pending","downloading","paused"].includes(status)} onClick={()=>void pauseResume()}>
                  {status==="paused" ? <Play size={15}/> : <Pause size={15}/>}
                  {status==="paused" ? t.downloads.resumeDownload : t.downloads.pauseDownload}
                </button>
              </div>
            )}
          </footer>
        </>
      )}

      {detailsOpen && !cancelOpen && (
        <div className="dw-details dw-details-full">
          <div className="dw-details-header" data-tauri-drag-region>
            <button
              className="dw-details-back nodrag"
              onClick={() => setDetailsOpen(false)}
            >
              <ArrowLeft size={16} />
              {t.common.back}
            </button>
            <span className="dw-details-header-title">
              {t.downloadWindow.detailsTitle}
            </span>
            <button type="button" className="dw-details-close nodrag" aria-label={t.common.close} title={t.common.close} onClick={() => void appWindow.close()}><X size={16}/></button>
          </div>

          <div className="dw-details-compact-body">
            <div className="dw-details-card">
              <div className="dw-detail-row">
                <span className="dw-detail-label">
                  {t.downloadWindow.currentSpeed}
                </span>
                <span className="dw-detail-val">{bytes(speed)}/s</span>
              </div>
              <div className="dw-detail-row">
                <span className="dw-detail-label">
                  {t.downloadWindow.remainingTime}
                </span>
                <span className="dw-detail-val">{eta(remaining)}</span>
              </div>
              <div className="dw-detail-row">
                <span className="dw-detail-label">
                  {t.downloadWindow.elapsedTime}
                </span>
                <span className="dw-detail-val">
                  {formatElapsed(
                    elapsedSeconds(task.createdAt, task.completedAt),
                  )}
                </span>
              </div>
              <div className="dw-detail-row">
                <span className="dw-detail-label">
                  {t.downloadWindow.createdAt}
                </span>
                <span className="dw-detail-val">
                  {formatDateTime(task.createdAt)}
                </span>
              </div>
              <div className="dw-detail-row">
                <span className="dw-detail-label">
                  {t.downloadWindow.completedAt}
                </span>
                <span className="dw-detail-val">
                  {formatDateTime(task.completedAt)}
                </span>
              </div>
              <div className="dw-detail-row">
                <span className="dw-detail-label">
                  {t.downloadWindow.originalUrl}
                </span>
                <div className="dw-detail-value-actions">
                  <span
                    className="dw-detail-val dw-detail-url"
                    title={task.originalUrl}
                  >
                    {task.originalUrl}
                  </span>
                  <button
                    type="button"
                    className={`dw-copy-url-btn ${copiedUrl ? "is-copied" : ""}`}
                    title={copiedUrl ? t.common.copied : t.downloads.copyUrl}
                    aria-label={copiedUrl ? t.common.copied : t.downloads.copyUrl}
                    onClick={() => copyUrl(task.originalUrl)}
                  >
                    {copiedUrl ? <Check size={13} /> : <Copy size={13} />}
                  </button>
                </div>
              </div>
              <div className="dw-detail-row">
                <span className="dw-detail-label">
                  {t.downloadWindow.destinationFolder}
                </span>
                <span className="dw-detail-val" title={destination}>{destination}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {cancelOpen && (
        <div className="dw-confirm-cancel">
          <p>{t.downloadWindow.confirmCancelTitle}</p>
          <div className="dw-confirm-cancel-actions">
            <button className="dw-btn-danger" onClick={() => void cancel(true)}>
              {t.downloadWindow.confirmCancelDelete}
            </button>
            <button
              className="dw-btn-warning"
              onClick={() => void cancel(false)}
            >
              {t.downloadWindow.confirmCancelKeep}
            </button>
            <button
              className="dw-btn-secondary"
              onClick={() => setCancelOpen(false)}
            >
              {t.downloadWindow.confirmCancelBack}
            </button>
          </div>
        </div>
      )}
    </main>
  );
}






