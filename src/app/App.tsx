import {recordSpeed,flushSpeedHistory} from "../services/speedHistory";
import {useScrollInertia} from "../hooks/useScrollInertia";
import {watchUpdates} from "../services/updatePolling";
import {prepareThemeCatalog} from "../services/themeCatalog";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrent, onOpenUrl } from "@tauri-apps/plugin-deep-link";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { listen } from "@tauri-apps/api/event";
import { AppShell } from "../components/layout/AppShell";
import { FolderSetup, setupKey } from "../components/FolderSetup";
import { DownloadsPage } from "../pages/DownloadsPage";
import { useTaskbarProgress } from "../hooks/useTaskbarProgress";
import { useSettings } from "../hooks/useSettings";
import { isPageId, type PageId } from "./navigation";
import * as downloadService from "../services/downloadService";
import { applyThemeSettings } from "../services/theme";
import { completionSoundGate } from "../domain/completionSound";
import type { DownloadProgress } from "../domain/download";
import { UpdateBanner } from "../components/UpdateBanner";
import { SplashScreen } from "../components/ui/SplashScreen";
const SettingsPage = lazy(() => import("../pages/SettingsPage").then(page => ({ default: page.SettingsPage })));
const MetricsPage = lazy(() => import("../pages/MetricsPage").then(page => ({ default: page.MetricsPage })));
const ProfilePage = lazy(() => import("../pages/ProfilePage").then(page => ({ default: page.ProfilePage })));
interface BrowserDownloadRequest { mediaSettings?: {fps?:number;bitrate?:number;cover?:boolean}; quality?:number; requestId:string;url:string;fileName:string|null;fileSize:number|null;mimeType:string|null }
const categoryPages:PageId[]=["downloads","active","completed","documents","music","videos","archives","applications","torrents","others"];
const normalizePage=(page:PageId):PageId=>({home:"downloads",organization:"settings",active:"downloads",completed:"downloads"} as Partial<Record<PageId,PageId>>)[page]??page;
const pageFromHash = (): PageId => { const hash = location.hash.slice(1); if(isPageId(hash))return normalizePage(hash); const saved=localStorage.getItem("sf-downloader.last-page")??""; return isPageId(saved)?normalizePage(saved):"active"; };
export function App() {
  useTaskbarProgress();
  const [activePage, setActivePage] = useState<PageId>(pageFromHash);
  const previousPage=useRef<PageId>("active");
  const { settings, persist, saved } = useSettings();
  const [personalizationPreview,setPersonalizationPreview]=useState<typeof settings|null>(null);
  useEffect(()=>{const preview=(event:Event)=>setPersonalizationPreview((event as CustomEvent<typeof settings>).detail);const end=()=>setPersonalizationPreview(null);window.addEventListener('sf-personalization-preview',preview);window.addEventListener('sf-personalization-preview-end',end);return()=>{window.removeEventListener('sf-personalization-preview',preview);window.removeEventListener('sf-personalization-preview-end',end);};},[]);
  const motionSettings=personalizationPreview??settings;
  useScrollInertia(motionSettings.scrollInertia===true,motionSettings.scrollInertiaStrength??"soft");
  const currentSettings = useRef(settings);
  currentSettings.current = settings;
  const processedLinks=useRef(new Set<string>(JSON.parse(sessionStorage.getItem("sf-downloader.processed-links")||"[]")));
  const processedTorrentPaths=useRef(new Set<string>());
  const [updateInfo, setUpdateInfo] = useState<downloadService.UpdateCheckResult | null>(null);
  const [setupOpen,setSetupOpen] = useState(()=>!settings.rootDownloadFolder && !localStorage.getItem(setupKey));
  const [splashVisible, setSplashVisible] = useState(true);
  const [splashFading, setSplashFading] = useState(false);
  const revealMainAfterSplashPaint = useCallback(() => {
    void invoke<boolean>("is_autostart_boot")
      .then((isAutostart) => {
        if (!isAutostart) return invoke<void>("show_ready_window");
        return undefined;
      })
      .catch(console.error);
  }, []);

  useEffect(() => {
    let disposed=false;let fadeTimer:ReturnType<typeof setTimeout>|undefined;
    let minimumTimer:ReturnType<typeof setTimeout>|undefined;
    let fallbackTimer:ReturnType<typeof setTimeout>|undefined;
    const minimum=new Promise<void>(resolve=>{minimumTimer=setTimeout(resolve,1500);});
    // Never leave the app stuck behind the splash on a damaged disk/cache.
    const fallback=new Promise<void>(resolve=>{fallbackTimer=setTimeout(resolve,8000);});
    void Promise.race([Promise.all([minimum,prepareThemeCatalog(currentSettings.current.gameTheme,currentSettings.current.themeWallpapers?.[currentSettings.current.gameTheme])]),fallback]).then(()=>{
      if(disposed)return;
      clearTimeout(fallbackTimer);setSplashFading(true);
      fadeTimer=setTimeout(()=>setSplashVisible(false),450);
    });
    return()=>{disposed=true;clearTimeout(minimumTimer);clearTimeout(fallbackTimer);clearTimeout(fadeTimer);};
  }, []);

  useEffect(() => watchUpdates(setUpdateInfo), []);

  useEffect(()=>{document.documentElement.lang=settings.language},[settings.language]);
  useEffect(()=>{
    applyThemeSettings(settings, true);
  },[settings.fontFamily,settings.fontScale,settings.fontWeightOffset,settings.logoAdaptive,settings.logoColorSource,settings.logoColors,settings.appLogo,settings.fileIconStyle,settings.interfaceStyle,settings.scrollbarStyle,settings.windowControlsStyle,settings.windowBorder,settings.automaticAccent,settings.localThemeId,settings.accentColor, settings.appColor, settings.interfaceGradient, settings.testTheme, settings.gameTheme, settings.sidebarAnimation, settings.navigationPosition,settings.navigationLabels,settings.iconStyle,settings.rgbConfig,settings.accentRgbConfig]);

  useEffect(() => {
    void invoke("cache_theme_settings", { themeSettings: settings }).catch(console.error);
  }, [settings]);
  useEffect(() => {
    let disposed = false;
    const acceptCompletion = completionSoundGate();
    const speedMetadata=new Map<string,{fileName:string;downloadType?:string}>();
    void downloadService.listDownloads().then(tasks=>{if(!disposed)tasks.forEach(task=>speedMetadata.set(task.id,{fileName:task.fileName, downloadType:task.downloadType}));}).catch(()=>{});
    const createdMetadata=listen<import("../domain/download").DownloadTask>("download-created",({payload})=>{speedMetadata.set(payload.id,{fileName:payload.fileName, downloadType:payload.downloadType});});
    const flush=()=>{void flushSpeedHistory().catch(error=>console.error("[METRICS] Falha ao salvar velocidades:",error));};window.addEventListener('pagehide',flush);
    const forget = (event: Event) => {
      for (const id of (event as CustomEvent<string[]>).detail ?? []) speedMetadata.delete(id);
    };
    window.addEventListener("sf-library-changed", forget);
    const saveTimer=window.setInterval(flush,10000);
    const listener = listen<DownloadProgress>("download-progress", ({ payload }) => {
      if(!disposed)recordSpeed(payload,Date.now(),speedMetadata.get(payload.id));
      if (!acceptCompletion(payload) || !currentSettings.current.playSoundOnComplete) return;
      if (disposed) return;
      void invoke("play_completion_sound",{soundId:currentSettings.current.completionSound??"default"}).catch((error) => {
        console.error("[SOUND] Falha ao reproduzir o som de conclusão:", error);
      });
    });
    return () => {
      disposed = true;
      window.removeEventListener('pagehide',flush);window.clearInterval(saveTimer);flush();
      window.removeEventListener("sf-library-changed", forget);
      void createdMetadata.then(unlisten=>unlisten());
      void listener.then((unlisten) => unlisten());
    };
  }, []);
  useEffect(()=>{void getCurrentWebview().setZoom(settings.uiScale).catch(console.error)},[settings.uiScale]);
  useEffect(() => { const handler = () => setActivePage(pageFromHash()); addEventListener("hashchange", handler); return () => removeEventListener("hashchange", handler); }, []);
  const navigate = (page: PageId) => { if(page!=="settings")previousPage.current=page;localStorage.setItem("sf-downloader.last-page",page); location.hash = page; setActivePage(page); };
  const openTorrentFile = useCallback((rawPath: string) => {
    const path = rawPath.trim();
    if (!path || !path.toLowerCase().endsWith(".torrent") || processedTorrentPaths.current.has(path)) return;
    processedTorrentPaths.current.add(path);
    window.setTimeout(() => processedTorrentPaths.current.delete(path), 1_000);
    localStorage.setItem("sf-downloader.pending-browser-url", path);
    navigate("active");
    window.setTimeout(() => window.dispatchEvent(new CustomEvent("sf-download-request", { detail: path })), 0);
  }, []);
  useEffect(()=>{let dispose:(()=>void)|undefined;const receive=(urls:string[])=>{for(const raw of urls){if(processedLinks.current.has(raw))continue;try{const link=new URL(raw);const target=link.searchParams.get("url");if(link.protocol!=="sfdownloader:"||link.hostname!=="download"||!target||!/^(https?:\/\/|magnet:\?)/i.test(target))continue;processedLinks.current.add(raw);sessionStorage.setItem("sf-downloader.processed-links",JSON.stringify([...processedLinks.current]));localStorage.setItem("sf-downloader.pending-browser-url",target);navigate("active");window.setTimeout(()=>window.dispatchEvent(new CustomEvent("sf-download-request",{detail:target})),0)}catch{continue}}};void getCurrent().then(urls=>{if(urls)receive(urls)});void onOpenUrl(receive).then(unlisten=>{dispose=unlisten});return()=>dispose?.()},[]);
  useEffect(() => {
    let disposeDrop: (() => void) | undefined;
    let disposeOpen: (() => void) | undefined;
    void getCurrentWebview().onDragDropEvent(({ payload }) => {
      if (payload.type !== "drop") return;
      const torrent = payload.paths.find((path) => path.toLowerCase().endsWith(".torrent"));
      if (torrent) openTorrentFile(torrent);
    }).then((unlisten) => { disposeDrop = unlisten; });
    void listen<string>("torrent-file-open", ({ payload }) => openTorrentFile(payload))
      .then((unlisten) => { disposeOpen = unlisten; });
    void invoke<string[]>("take_pending_torrent_files")
      .then((paths) => paths.forEach(openTorrentFile))
      .catch(console.error);
    return () => { disposeDrop?.(); disposeOpen?.(); };
  }, [openTorrentFile]);
  useEffect(()=>{let dispose:(()=>void)|undefined;void listen<BrowserDownloadRequest>("browser-download-request",async({payload})=>{if(!downloadService.shouldOpenConfirmation(payload.url))return;const extension=payload.fileName?.split(".").pop()?.toLowerCase()||null;const token=crypto.randomUUID();localStorage.setItem(`sf-downloader.confirmation-${token}`,JSON.stringify({url:payload.url,destination:settings.rootDownloadFolder,themeSettings:settings,requestId:payload.requestId,preview:{url:payload.url,fileName:payload.fileName||"download",fileSize:payload.fileSize,mimeType:payload.mimeType,extension}}));navigate("active");await downloadService.openDownloadConfirmation(token,payload.url,payload.quality,payload.mediaSettings)}).then(unlisten=>{dispose=unlisten});return()=>dispose?.()},[settings]);
  const content = activePage === "settings" ? <SettingsPage settings={settings} onSave={persist} saved={saved} onBack={()=>navigate(previousPage.current)} />
    : activePage === "profile" ? <ProfilePage />
    : activePage === "metrics" ? <MetricsPage />
    : <DownloadsPage settings={settings} onSave={persist} filter={categoryPages.includes(activePage)?activePage:"active"} />;
   return (
     <>
       {!splashVisible && setupOpen && <FolderSetup settings={settings} onSave={persist} onClose={()=>setSetupOpen(false)} />}
       {splashVisible && <SplashScreen fade={splashFading} onReady={revealMainAfterSplashPaint} />}
       <AppShell activePage={activePage} onNavigate={navigate} sidebarAnimation={motionSettings.sidebarAnimation} navigationPosition={motionSettings.navigationPosition} navigationLabels={motionSettings.navigationLabels} updateInfo={updateInfo}><Suspense fallback={null}>{content}</Suspense></AppShell>
     </>
   );
}
