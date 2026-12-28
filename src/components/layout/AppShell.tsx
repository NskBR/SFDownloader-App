import {DialogVisualRail} from "../DialogVisualRail";
import {WindowOutline} from "../WindowOutline";
import {BrowserIntegrationWizard} from "../BrowserIntegrationWizard";
import {
  Check,
  Copy,
  Archive,
  Download,
  FileText,
  Grid2X2,
  Menu,
  Music2,
  Settings,
  Video,
  X,
  ChevronDown,
  ChevronRight,
  Puzzle,
  Info,
  MoreHorizontal,
  BarChart3,
  Magnet,
} from "../icons";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PropsWithChildren } from "react";
import { createPortal } from "react-dom";
import { categoryPages, type PageId } from "../../app/navigation";
import { listen } from "@tauri-apps/api/event";
import * as downloadService from "../../services/downloadService";
import { TitleBar } from "./TitleBar";
import { invoke } from "@tauri-apps/api/core";
import logo from "../../assets/sf-logo.svg";
import { version } from "../../../package.json";
import { useTranslation } from "../../i18n";

interface Props extends PropsWithChildren {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  sidebarAnimation: boolean;
  navigationPosition?:"left"|"right"|"top"|"bottom"|"titlebar";
  navigationLabels?:boolean;
  updateInfo?: downloadService.UpdateCheckResult | null;
}

const groups = {
  documents: ["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "csv"],
  music: ["mp3", "wav", "flac", "ogg", "m4a", "aac"],
  videos: ["mp4", "mkv", "mov", "avi", "webm"],
  archives: ["zip", "rar", "7z", "tar", "gz"],
  applications: ["exe", "msi", "apk", "bat", "appimage", "dmg", "pkg"],
};

type CategoryRow = [extension: string, files: number, torrents: number];

export function categoryCounts(rows: CategoryRow[]) {
  const counts = { all: 0, torrents: 0, documents: 0, music: 0, videos: 0, archives: 0, applications: 0, others: 0 };
  for (const [extension, files, torrents] of rows) {
    counts.all += files;
    counts.torrents += torrents;
    const group = (Object.keys(groups) as Array<keyof typeof groups>).find(key => groups[key].includes(extension));
    counts[group ?? "others"] += files;
  }
  return counts;
}

const MAX_EXPANDED_WIDTH = 240;
const DEFAULT_WIDTH = MAX_EXPANDED_WIDTH;
const COMPACT_WIDTH = 68;

export function AppShell({
  activePage,
  onNavigate,
  sidebarAnimation,
  navigationPosition="left",navigationLabels=true,
  updateInfo,
  children,
}: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [copiedDiscord, setCopiedDiscord] = useState(false);
  const copyDiscord = () => {
    navigator.clipboard.writeText("nskbr1").then(() => {
      setCopiedDiscord(true);
      setTimeout(() => setCopiedDiscord(false), 2000);
    });
  };
  const [typesOpen, setTypesOpen] = useState(true);
  const [counts, setCounts] = useState(() => categoryCounts([]));
  const sidebarRef = useRef<HTMLElement | null>(null);
  const [indicator, setIndicator] = useState<{ top: number; left: number; width: number; height: number; visible: boolean }>({
    top: 0,
    left: 0,
    width: 0,
    height: 0,
    visible: false,
  });

  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    try {
      const saved = localStorage.getItem("sf_sidebar_width");
      if (saved) {
        const parsed = parseInt(saved, 10);
        if (!isNaN(parsed)) {
          if (parsed <= 90) return COMPACT_WIDTH;
          return Math.min(Math.max(parsed, 140), MAX_EXPANDED_WIDTH);
        }
      }
    } catch {}
    return DEFAULT_WIDTH;
  });
  const [isResizing, setIsResizing] = useState(false);
  useEffect(()=>{const reset=()=>setSidebarWidth(DEFAULT_WIDTH);window.addEventListener('sf-reset-sidebar-width',reset);return()=>window.removeEventListener('sf-reset-sidebar-width',reset);},[]);
  const [integrationOpen,setIntegrationOpen]=useState(false);
  const closeIntegration=useCallback(()=>setIntegrationOpen(false),[]);
  useEffect(()=>{const open=()=>setIntegrationOpen(true);window.addEventListener("sf-open-integration",open);return()=>window.removeEventListener("sf-open-integration",open);},[]);
  const horizontal=navigationPosition==="top" || navigationPosition==="bottom";
  // Label visibility is independent from the sidebar width and resize controls.
  const isCompact = !horizontal && sidebarWidth <= 90;

  const startResizing = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizing(true);
  };

  useEffect(() => {
    if (!isResizing) return;

    const handleMouseMove = (e: MouseEvent) => {
      const sidebar = sidebarRef.current;
      if (!sidebar) return;
      const baseLeft = sidebar.getBoundingClientRect().left;
      const rawWidth = navigationPosition==="right" ? sidebar.getBoundingClientRect().right-e.clientX : e.clientX-baseLeft;

      let finalWidth: number;
      if (rawWidth < 115) {
        finalWidth = COMPACT_WIDTH;
      } else {
        finalWidth = Math.min(Math.max(rawWidth, 140), MAX_EXPANDED_WIDTH);
      }

      setSidebarWidth(finalWidth);
      localStorage.setItem("sf_sidebar_width", finalWidth.toString());
    };

    const handleMouseUp = () => {
      setIsResizing(false);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isResizing,navigationPosition]);

  const toggleSidebarWidth = () => {
    const targetWidth = isCompact ? DEFAULT_WIDTH : COMPACT_WIDTH;
    setSidebarWidth(targetWidth);
    localStorage.setItem("sf_sidebar_width", targetWidth.toString());
  };

  useEffect(() => {
    let active = true;
    let busy = false;
    let dirty = true;
    let timer: number | undefined;
    const refresh = async () => {
      if (!active || busy || document.hidden || !dirty) return;
      busy = true;
      dirty = false;
      try {
        const rows = await invoke<CategoryRow[]>("download_category_counts");
        if (active) setCounts(categoryCounts(rows));
      } catch (error) {
        console.error(error);
      } finally {
        busy = false;
        if (dirty) schedule();
      }
    };
    function schedule() {
      if (!active) return;
      dirty = true;
      window.clearTimeout(timer);
      timer = window.setTimeout(refresh, 120);
    }
    const subscriptions = ["download-created", "download-updated"].map(name => listen(name, schedule));
    window.addEventListener("sf-library-changed", schedule);
    document.addEventListener("visibilitychange", schedule);
    void refresh();
    // Reconcile changes from a window that closed before it could emit its event.
    const fallback = window.setInterval(schedule, 60_000);
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.clearInterval(fallback);
      window.removeEventListener("sf-library-changed", schedule);
      document.removeEventListener("visibilitychange", schedule);
      for (const subscription of subscriptions) void subscription.then(dispose => dispose()).catch(console.error);
    };
  }, []);

  useLayoutEffect(() => {
    const sidebar = sidebarRef.current;
    if (!sidebar) return;

    const updatePosition = () => {
      const active =
        sidebar.querySelector<HTMLElement>(".navigation__item--active") ??
        sidebar.querySelector<HTMLElement>(".sidebar-footer-btn.active");
      if (!active) {
        setIndicator((prev) => ({ ...prev, visible: false }));
        return;
      }
      const base = sidebar.getBoundingClientRect();
      const rect = active.getBoundingClientRect();
      setIndicator({
        top: rect.top - base.top,
        left: rect.left - base.left,
        width: rect.width,
        height: rect.height,
        visible: true,
      });
    };

    updatePosition();

    window.addEventListener("resize", updatePosition);
    sidebar.addEventListener("scroll", updatePosition, true);
    const resizeObserver = new ResizeObserver(updatePosition);
    resizeObserver.observe(sidebar);

    const active =
      sidebar.querySelector<HTMLElement>(".navigation__item--active") ??
      sidebar.querySelector<HTMLElement>(".sidebar-footer-btn.active");
    if (active) {
      resizeObserver.observe(active);
    }

    return () => {
      window.removeEventListener("resize", updatePosition);
      sidebar.removeEventListener("scroll", updatePosition, true);
      resizeObserver.disconnect();
    };
  }, [activePage, typesOpen, sidebarWidth, isCompact, navigationPosition, navigationLabels]);

  const navigate = (page: PageId) => {
    onNavigate(page);
    setOpen(false);
  };

  const openExternal = (url: string) => {
    void invoke("open_url", { url }).catch(console.error);
  };

  const { all: allCount, torrents: torrentsCount, archives: archivesCount, documents: documentsCount,
    videos: videosCount, music: musicCount, applications: applicationsCount, others: othersCount } = counts;

  const typeItems = [
    { id: "archives" as PageId, label: t.sidebar.archives, icon: Archive, count: archivesCount },
    { id: "torrents" as PageId, label: t.sidebar.torrents, icon: Magnet, count: torrentsCount },
    { id: "documents" as PageId, label: t.sidebar.documents, icon: FileText, count: documentsCount },
    { id: "videos" as PageId, label: t.sidebar.videos, icon: Video, count: videosCount },
    { id: "music" as PageId, label: t.sidebar.music, icon: Music2, count: musicCount },
    { id: "applications" as PageId, label: t.sidebar.applications, icon: Grid2X2, count: applicationsCount },
    { id: "others" as PageId, label: t.sidebar.others, icon: MoreHorizontal, count: othersCount },
  ];

  return (
    <div className="window-frame">
      <WindowOutline/>
      <TitleBar
        updateInfo={updateInfo}
        showBrandInTitleBar={navigationPosition === "titlebar"}
        showFooterActionsInTitleBar={isCompact || horizontal || navigationPosition==='titlebar'}
        navigation={navigationPosition==='titlebar' ? <nav className="titlebar-navigation nodrag" aria-label="Navegação principal" onDoubleClick={event=>event.stopPropagation()}>{[{id:'downloads' as PageId,label:t.sidebar.all,icon:Download,count:allCount},...typeItems].map(item=><button key={item.id} type="button" className={`titlebar-theme-btn ${activePage===item.id?'active':''}`} aria-label={item.label} aria-current={activePage===item.id?'page':undefined} title={`${item.label} (${item.count})`} onClick={()=>navigate(item.id)}><item.icon size={16}/></button>)}</nav> : undefined}
        activePage={activePage}
        onNavigate={navigate}
        onOpenHelp={() => setHelpOpen(true)}
      />
      <div className="app-shell">
        <button
          className="mobile-menu"
          onClick={() => setOpen(true)}
          aria-label="Abrir menu"
        >
          <Menu size={21} />
        </button>
        {open && (
          <button
            className="sidebar-backdrop"
            onClick={() => setOpen(false)}
            aria-label="Fechar menu"
          />
        )}
        {navigationPosition!=="titlebar" && <aside
          className={`sidebar ${isCompact ? "sidebar--compact" : ""} ${open ? "sidebar--open" : ""} ${sidebarAnimation !== false ? "" : "sidebar--no-animation"} ${isResizing ? "sidebar--resizing" : ""}`}
          ref={sidebarRef}
          style={{ width: horizontal?undefined:`${isCompact?COMPACT_WIDTH:sidebarWidth}px` }}
        >
          <span
            className="sidebar-indicator"
            style={{
              transform: `translate(${indicator.left}px, ${indicator.top}px)`,
              width: indicator.width,
              height: indicator.height,
              opacity: indicator.visible ? 1 : 0,
            }}
            aria-hidden="true"
          />
          <div className="brand">
            {isCompact ? (
              <img className="brand__logo" src={logo} data-app-logo="true" alt="SF Downloader" draggable={false} />
            ) : (
              <div className="brand__identity">
                <img className="brand__logo" src={logo} data-app-logo="true" alt="SF Downloader" draggable={false} />
              </div>
            )}
          </div>
          <nav className="navigation sidebar-nav" aria-label="Navegação principal">
            <button
              className={`navigation__item ${activePage === "downloads" ? "navigation__item--active" : ""}`}
              onClick={() => navigate("downloads")}
              title={isCompact || horizontal ? `${t.sidebar.all} (${allCount})` : undefined}
            >
              <div>
                <span className="navigation__icon"><Download /></span>
                <span>{t.sidebar.all}</span>
              </div>
              <span className="counter-badge">{allCount}</span>
            </button>

            <div className="navigation__types">
              <button
                className={`navigation__group ${isCompact ? "navigation__group--compact" : ""}`}
                onClick={() => setTypesOpen((value) => !value)}
                aria-expanded={typesOpen}
                aria-hidden={isCompact}
                tabIndex={isCompact ? -1 : undefined}
              >
                <span className="navigation__group-label">
                  {typesOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                  {t.sidebar.fileTypes}
                </span>
              </button>

              {(typesOpen || isCompact || horizontal) && typeItems.map((item) => {
                const isActive = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    className={`navigation__item navigation__item--child ${isActive ? "navigation__item--active" : ""}`}
                    onClick={() => navigate(item.id)}
                    title={isCompact || horizontal ? `${item.label} (${item.count})` : undefined}
                  >
                    <div>
                      <span className="navigation__icon"><item.icon /></span>
                      <span>{item.label}</span>
                    </div>
                    <span className="counter-badge">{item.count}</span>
                  </button>
                );
              })}
            </div>
          </nav>

          {!isCompact && !horizontal && (
            <div className="sidebar-actions">
              <div className="sidebar-footer-row">
                <button
                  className={`sidebar-footer-btn ${activePage === "settings" ? "active" : ""}`}
                  onClick={() => navigate("settings")}
                  title={t.sidebar.settings}
                >
                  <Settings size={18} />
                </button>

                <button
                  className={`sidebar-footer-btn ${activePage === "metrics" ? "active" : ""}`}
                  onClick={() => navigate("metrics")}
                  title={t.sidebar.metrics}
                >
                  <BarChart3 size={18} />
                </button>

                <button
                  className="sidebar-footer-btn"
                  onClick={() => setHelpOpen(true)}
                  title={t.sidebar.about}
                >
                  <Info size={18} />
                </button>
              </div>
            </div>
          )}

          <div
            className="sidebar-resizer"
            onMouseDown={startResizing}
            onDoubleClick={toggleSidebarWidth}
            title={t.sidebar.collapse}
          />
        </aside>}

        <main className="main-content">
          {/* Categories filter the same mounted history and progress subscription. */}
          <div key={categoryPages.includes(activePage) ? "downloads" : activePage} className="page-transition">{children}</div>
        </main>
      </div>

      {integrationOpen && <BrowserIntegrationWizard onClose={closeIntegration}/>}
      {helpOpen && createPortal(
        <div className="help-overlay" onMouseDown={() => setHelpOpen(false)}>
          <section
            className="help-dialog sf-dialog-split"
            role="dialog" aria-modal="true" aria-labelledby="about-dialog-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <DialogVisualRail kind="about"/>
            <header>
              <div className="help-brand">
                <img className="help-logo" src={logo} data-app-logo="true" alt="SF Downloader" />
                <div>
                  <span>SF DOWNLOADER</span>
                  <h2 id="about-dialog-title">{t.about.title}</h2>
                </div>
              </div>
              <button onClick={() => setHelpOpen(false)} aria-label={t.common.close}>
                <X />
              </button>
            </header>

            <div className="help-body">
            <p className="help-intro">
              {t.about.description}
            </p>

            <ul className="help-features">
              <li><Download size={15} /> {t.about.featureSegmented}</li>
              <li><Archive size={15} /> {t.about.featureAutoExtract}</li>
              <li><Grid2X2 size={15} /> {t.about.featureCategories}</li>
              <li><Puzzle size={15} /> {t.about.featureBrowserExt}</li>
            </ul>

            <p className="help-intro">{t.about.mediaTools}</p>

            <div className="help-meta">
              <div className="help-meta-row"><span>{t.about.version}</span><b>v{version}</b></div>
              <div className="help-meta-row">
                <span>{t.about.contactDiscord}</span>
                <button
                  className="help-contact-btn"
                  onClick={copyDiscord}
                  title="Discord"
                >
                  <b>nskbr1</b>
                  {copiedDiscord ? <Check size={12} /> : <Copy size={12} />}
                </button>
              </div>
              <div className="help-meta-row"><span>{t.about.technology}</span><b>Tauri · React · Rust</b></div>
              <div className="help-meta-row">
                <span>{t.about.releaseStatus}</span>
                <b>{t.about.privateBetaFuture}</b>
              </div>
            </div>

            </div>
            <footer>
              <button
                className="help-link"
                onClick={() => openExternal("https://github.com/NskBR/SFDownloader-App")}
              >
                {t.about.githubRepo}
              </button>
              <button
                className="help-link"
                onClick={() => openExternal(`https://github.com/NskBR/SFDownloader-App/releases/tag/v${version}`)}
              >
                {t.about.mediaLicenses}
              </button>
              <button className="help-close-action" onClick={() => setHelpOpen(false)}>{t.common.close}</button>
            </footer>
          </section>
        </div>,document.body
      )}
    </div>
  );
}
