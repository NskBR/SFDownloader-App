import React from "react";
import ReactDOM from "react-dom/client";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { applyExternalSettings, loadSettings, SETTINGS_STORAGE_KEY } from "./services/settingsStorage";
import { applyThemeSettings } from "./services/theme";
import type { AppSettings } from "./domain/settings";
import "./styles/app.css";
import {installTooltips} from "./components/ui/tooltips";
import "./styles/warm-palettes.css";
import "./styles/dialog-language.css";
import "./styles/rgb-controls.css";
import "./styles/download-surfaces.css";
import "./styles/field-focus.css";
import "@fontsource-variable/inter/index.css";
import "@fontsource-variable/manrope/index.css";
import "@fontsource-variable/nunito/index.css";
import "@fontsource-variable/source-sans-3/index.css";
import "./styles/font-picker.css";
import "./styles/transfer-panel.css";

// Prevent only the browser default; custom React context-menu handlers still run.
document.addEventListener("contextmenu", event => event.preventDefault());

const App = React.lazy(() => import("./app/App").then(page => ({ default: page.App })));
const ConfirmationPage = React.lazy(() => import("./pages/ConfirmationPage").then(page => ({ default: page.ConfirmationPage })));
const DownloadWindow = React.lazy(() => import("./pages/DownloadWindow").then(page => ({ default: page.DownloadWindow })));
const TorrentConfirmationPage = React.lazy(() => import("./pages/TorrentConfirmationPage").then(page => ({ default: page.TorrentConfirmationPage })));
const TorrentProgressWindow = React.lazy(() => import("./pages/TorrentProgressWindow").then(page => ({ default: page.TorrentProgressWindow })));
const TorrentFileSelectionWindow = React.lazy(() => import("./pages/TorrentFileSelectionWindow").then(page => ({ default: page.TorrentFileSelectionWindow })));
const BrowserIntegrationPage = React.lazy(() => import("./pages/BrowserIntegrationPage").then(page => ({ default: page.BrowserIntegrationPage })));
const DebugLogsWindow = React.lazy(() => import("./pages/DebugLogsWindow").then(page => ({ default: page.DebugLogsWindow })));
const MediaConfirmationWindow = React.lazy(() => import("./pages/MediaConfirmationWindow").then(page => ({ default: page.MediaConfirmationWindow })));
const MediaProgressWindow = React.lazy(() => import("./pages/MediaProgressWindow").then(page => ({ default: page.MediaProgressWindow })));

const label = getCurrentWindow().label;
const mediaConfirmMatch = label.match(/^media-confirm-(.*)$/);
const mediaProgressMatch = label.match(/^media-progress-(.*)$/);
const torrentConfirmMatch = label.match(/^download-torrent-confirm-(.*)$/);
const confirmationMatch = label.match(/^download-confirm-(.*)$/);
const torrentProgressMatch = label.match(/^(?:torrent-progress-|download-torrent-live-)(.*)$/);
const torrentFileSelectionMatch = label.match(/^torrent-file-selection-(.*)$/);
const isTorrentConfirmation = Boolean(torrentConfirmMatch);
const isConfirmationWindow = Boolean(confirmationMatch);
const isTorrentLiveWindow = Boolean(torrentProgressMatch);
const isTorrentFileSelectionWindow = Boolean(torrentFileSelectionMatch);
const isLiveWindow = label.startsWith("download-") && !isConfirmationWindow && !isTorrentConfirmation && !isTorrentLiveWindow;
const isBrowserIntegrationWindow = label === "browser-integration";
const isDebugWindow = label === "debug-logs";
const isMainWindow = label === "main";

// Só a janela principal possui a permissão Tauri para controlar o zoom do
// webview. As janelas auxiliares ainda recebem tema, mas não devem tentar
// chamar a API, pois isso polui o console com um erro de permissão a cada
// abertura de confirmação de torrent.
const applyWindowZoom = (scale: number) => {
  if (isMainWindow) {
    void getCurrentWebview().setZoom(scale).catch(console.error);
  }
};

if (isMainWindow) {
  document.documentElement.classList.add("window-type-main");
  document.body.classList.add("window-type-main");
} else if (mediaConfirmMatch || mediaProgressMatch) {
  document.documentElement.classList.add("window-type-media");
  document.body.classList.add("window-type-media");
} else if (isConfirmationWindow || isTorrentConfirmation) {
  document.documentElement.classList.add("window-type-confirmation");
  document.body.classList.add("window-type-confirmation");
} else if (isLiveWindow || isTorrentLiveWindow) {
  document.documentElement.classList.add("window-type-live");
  document.body.classList.add("window-type-live");
} else if (isTorrentFileSelectionWindow) {
  document.documentElement.classList.add("window-type-live");
  document.body.classList.add("window-type-live");
} else if (isBrowserIntegrationWindow) {
  document.documentElement.classList.add("window-type-integration");
  document.body.classList.add("window-type-integration");
} else if (isDebugWindow) {
  document.documentElement.classList.add("window-type-debug");
  document.body.classList.add("window-type-debug");
}

const confirmationToken = torrentConfirmMatch?.[1] ?? confirmationMatch?.[1];
const confirmationSettings = (() => {
  if (!confirmationToken) return null;
  try {
    const raw = localStorage.getItem(`sf-downloader.confirmation-${confirmationToken}`);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed?.themeSettings as AppSettings | undefined;
  } catch {
    return null;
  }
})();
const initialSettings = confirmationSettings ?? loadSettings();
applyThemeSettings(initialSettings);
applyWindowZoom(initialSettings.uiScale);

void listen<AppSettings>("settings-changed", (event) => {
  if (event.payload) {
    const settings = applyExternalSettings(event.payload);
    applyThemeSettings(settings);
    applyWindowZoom(settings.uiScale);
  }
});

void invoke<unknown>("current_theme_settings")
  .then((cached) => {
    if (!cached) return;
    const settings = applyExternalSettings(cached);
    applyThemeSettings(settings);
    applyWindowZoom(settings.uiScale);
  })
  .catch(() => {});

window.addEventListener("storage", (event) => {
  if (event.key === SETTINGS_STORAGE_KEY && event.newValue) {
    const updated = loadSettings();
    applyThemeSettings(updated);
    applyWindowZoom(updated.uiScale);
  }
});

const disposeTooltips = installTooltips();
if (import.meta.hot) import.meta.hot.dispose(disposeTooltips);

// Start the reveal sequence only after the selected window chunk has mounted.
function RevealWindow() {
  React.useEffect(() => {
    if (isMainWindow) return;
    let active = true;
    const reveal = () => {
      if (!active) return;
      active = false;
      void invoke("show_ready_window").catch(console.error);
    };
    const fallback = window.setTimeout(reveal, 2000);
    requestAnimationFrame(() => requestAnimationFrame(async () => {
      await document.fonts?.ready;
      window.clearTimeout(fallback);
      reveal();
    }));
    return () => { active = false; window.clearTimeout(fallback); };
  }, []);
  return null;
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <React.Suspense fallback={null}>
    <RevealWindow />
    {mediaConfirmMatch ? (
      <MediaConfirmationWindow />
    ) : mediaProgressMatch ? (
      <MediaProgressWindow id={mediaProgressMatch[1]} />
    ) : isDebugWindow ? (
      <DebugLogsWindow />
    ) : isTorrentConfirmation ? (
      <TorrentConfirmationPage token={torrentConfirmMatch![1]} />
    ) : isConfirmationWindow ? (
      <ConfirmationPage token={confirmationMatch![1]} />
    ) : isTorrentLiveWindow ? (
      <TorrentProgressWindow downloadId={torrentProgressMatch![1]} />
    ) : isTorrentFileSelectionWindow ? (
      <TorrentFileSelectionWindow taskId={torrentFileSelectionMatch![1]} />
    ) : isLiveWindow ? (
      <DownloadWindow downloadId={label.substring("download-".length)} />
    ) : isBrowserIntegrationWindow ? (
      <BrowserIntegrationPage />
    ) : (
      <App />
    )}
    </React.Suspense>
  </React.StrictMode>,
);
