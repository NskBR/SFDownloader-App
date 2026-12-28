const capture = document.querySelector("#capture");
const status = document.querySelector("#status");
const connection = document.querySelector("#connection");
const disabledInput = document.querySelector("#disabled-extensions-input");
const btnResetDefault = document.querySelector("#btn-reset-default");
const versionBadge = document.querySelector("#version-badge");
const updateButton = document.querySelector("#update-extension");
const updateResult = document.querySelector("#update-result");

// Extensões ignoradas por padrão (formatos que o navegador lida melhor nativamente)
const DEFAULT_DISABLED_EXTENSIONS = [
  ".JPG",
  ".JPEG",
  ".PNG",
  ".WEBP",
  ".GIF",
  ".TXT",
];

const i18n = {
  "pt-BR": {
    appTitle: "SF Downloader",
    updateExtension: "Atualizar extensão",
    updatingExtension: "Verificando no aplicativo…",
    updateCurrent: "A extensão já está atualizada.",
    updateAppOlder: "Atualize o aplicativo primeiro: ele contém uma extensão mais antiga.",
    updateManual: "Confirme a instalação do XPI no Firefox.",
    updateDone: "Extensão atualizada. Recarregue as páginas abertas.",
    updateFolder: "A extensão usa outra pasta. Carregue a pasta atualizada: ",
    updateUnavailable: "Abra o SFDownloader atualizado e tente novamente.",
    updateOldApp: "Atualize o SFDownloader para usar este botão.",
    autoCaptureTitle: "Captura automática",
    autoCaptureDesc: "Intercepta downloads do navegador",
    ignoredExtsTitle: "Formatos ignorados",
    restoreDefault: "Restaurar padrão",
    ignoredPlaceholder: "Ex: JPG PNG GIF TXT",
    ignoredHint: "Separar por espaço. Esses formatos serão baixados pelo navegador.",
    statusChecking: "Verificando conexão...",
    statusDisabled: "Ative a captura automática para conectar",
    statusConnected: "Conectado ao aplicativo",
    statusDisconnected: "Abra o SF Downloader para conectar",
    titleDisabled: "Integração desativada pelo usuário",
    titleConnected: "SF Downloader conectado e ativo",
    titleDisconnected: "SF Downloader desconectado",
  },
  "en-US": {
    appTitle: "SF Downloader",
    updateExtension: "Update extension",
    updatingExtension: "Checking the app…",
    updateCurrent: "The extension is already up to date.",
    updateAppOlder: "Update the app first: it contains an older extension.",
    updateManual: "Confirm the XPI installation in Firefox.",
    updateDone: "Extension updated. Reload your open pages.",
    updateFolder: "The extension uses a different folder. Load the updated folder: ",
    updateUnavailable: "Open the updated SFDownloader app and try again.",
    updateOldApp: "Update SFDownloader to use this button.",
    autoCaptureTitle: "Automatic capture",
    autoCaptureDesc: "Intercepts browser downloads",
    ignoredExtsTitle: "Ignored extensions",
    restoreDefault: "Restore defaults",
    ignoredPlaceholder: "Ex: JPG PNG GIF TXT",
    ignoredHint: "Separate with space. These formats will be downloaded by the browser.",
    statusChecking: "Checking connection...",
    statusDisabled: "Enable automatic capture to connect",
    statusConnected: "Connected to the app",
    statusDisconnected: "Open SF Downloader to connect",
    titleDisabled: "Integration disabled by user",
    titleConnected: "SF Downloader connected and active",
    titleDisconnected: "SF Downloader disconnected",
  }
};

let currentLanguage = "pt-BR";

function applyLanguage(lang) {
  currentLanguage = (lang && String(lang).toLowerCase().startsWith("en")) ? "en-US" : "pt-BR";
  const dict = i18n[currentLanguage];
  if (updateButton && !updateButton.disabled) updateButton.textContent = dict.updateExtension;

  const elAutoCaptureTitle = document.querySelector("#auto-capture-title");
  if (elAutoCaptureTitle) elAutoCaptureTitle.textContent = dict.autoCaptureTitle;

  const elAutoCaptureDesc = document.querySelector("#auto-capture-desc");
  if (elAutoCaptureDesc) elAutoCaptureDesc.textContent = dict.autoCaptureDesc;

  const elIgnoredExtsTitle = document.querySelector("#ignored-exts-title");
  if (elIgnoredExtsTitle) elIgnoredExtsTitle.textContent = dict.ignoredExtsTitle;

  if (btnResetDefault) btnResetDefault.textContent = dict.restoreDefault;

  if (disabledInput) {
    disabledInput.placeholder = dict.ignoredPlaceholder;
    disabledInput.setAttribute("aria-label", dict.ignoredExtsTitle);
  }
  document.querySelectorAll("[data-en]").forEach(el => {
    el.dataset.pt ||= el.textContent;
    el.textContent = currentLanguage === "en-US" ? el.dataset.en : el.dataset.pt;
  });
  refreshCount();

  const elIgnoredHint = document.querySelector("#exclusion-hint");
  if (elIgnoredHint) elIgnoredHint.textContent = dict.ignoredHint;

  return dict;
}

const version = chrome.runtime.getManifest().version;
if (versionBadge) {
  versionBadge.textContent = `v${version}`;
}

function storageGet(keys) {
  return new Promise(resolve => chrome.storage.local.get(keys, resolve));
}

function storageSet(values) {
  return new Promise(resolve => chrome.storage.local.set(values, resolve));
}

function refreshCount() {
  const count = new Set(parseExclusionInput(disabledInput.value)).size;
  document.querySelector("#filter-count").textContent = currentLanguage === "en-US"
    ? count + (count === 1 ? " format" : " formats") + " in browser"
    : count + (count === 1 ? " formato" : " formatos") + " no navegador";
}
function openPanel(id) {
  if (id === "activity") { void showRecent(); refreshActivity(); }
  document.querySelectorAll("nav button").forEach(button => {
    const panel = button.getAttribute("aria-controls");
    button.setAttribute("aria-pressed",String(panel === id));
    document.getElementById(panel).hidden = panel !== id;
  });
}
document.querySelectorAll("nav button").forEach(button =>
  button.addEventListener("click",() => openPanel(button.getAttribute("aria-controls"))));
document.querySelector("#filters").addEventListener("click",() => {
  openPanel("prefs");
  disabledInput.focus();
});

let renderedLogo;
function applyLogo(encoded) {
  if (!encoded || encoded === renderedLogo || encoded.length !== 5464) return;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 32;
    const rgba = Uint8ClampedArray.from(atob(encoded), c => c.charCodeAt(0));
    canvas.getContext("2d").putImageData(new ImageData(rgba,32,32),0,0);
    const url = canvas.toDataURL();
    document.querySelectorAll(".app-logo").forEach(img => { img.src = url; });
    renderedLogo = encoded;
  } catch { /* Keep the bundled fallback. */ }
}

function renderCapture(enabled) {
  capture.setAttribute("aria-checked", String(enabled));
}

// Parse the textarea content into a normalized array of extensions
function parseExclusionInput(text) {
  return text
    .split(/[\s,;]+/)
    .map(v => v.trim().toUpperCase())
    .filter(v => v.length > 0)
    .map(v => (v.startsWith(".") ? v : `.${v}`));
}

// Format the array back to display text (without dots, space-separated)
function formatExclusions(arr) {
  return arr
    .map(v => v.replace(/^\./, "").toUpperCase())
    .join(" ");
}

async function updateDisabledExtensions(disabledArray) {
  const value = [...new Set(disabledArray)].sort();
  refreshCount();
  await storageSet({ disabledExtensions: value });
  chrome.runtime.sendMessage({
    type: "extension-filters-updated",
    disabledExtensions: value,
  });
}

// Debounce to avoid saving on every keystroke
let saveTimeout = null;
function onInputChange() {
  if (saveTimeout) clearTimeout(saveTimeout);
  saveTimeout = setTimeout(() => {
    const parsed = parseExclusionInput(disabledInput.value);
    void updateDisabledExtensions(parsed);
  }, 400);
}

if (disabledInput) {
  disabledInput.addEventListener("input", onInputChange);
}

if (btnResetDefault) {
  btnResetDefault.addEventListener("click", (e) => {
    e.stopPropagation();
    const defaults = [...DEFAULT_DISABLED_EXTENSIONS];
    if (disabledInput) {
      disabledInput.value = formatExclusions(defaults);
    }
    void updateDisabledExtensions(defaults);
  });
}

function applyTheme(themeAccent, themeBg) {
  const root = document.documentElement;
  const colors = (themeBg || '').match(/#[0-9a-f]{6}\b/gi) || [];
  const luminance = hex => {
    const channels = [1,3,5].map(i => parseInt(hex.slice(i,i+2),16)/255)
      .map(v => v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4);
    return channels[0]*.2126 + channels[1]*.7152 + channels[2]*.0722;
  };
  const light = colors.length > 0 && colors.reduce((sum,c)=>sum+luminance(c),0)/colors.length > .4;
  root.dataset.theme = light ? 'light' : 'dark';
  root.style.colorScheme = light ? 'light' : 'dark';
  if (themeAccent && /^#[0-9a-f]{6}$/i.test(themeAccent)) {
    const bright = luminance(themeAccent) > .179;
    root.style.setProperty("--ink", bright ? "#070b10" : "#fff");
    const ink = light ? `color-mix(in srgb, ${themeAccent} 65%, #132334)` : bright ? themeAccent : `color-mix(in srgb, ${themeAccent} 55%, white)`;
    root.style.setProperty('--ember', ink);
    root.style.setProperty('--ember-solid', themeAccent);
    root.style.setProperty('--accent-cyan', ink);
    root.style.setProperty('--st-connected', light ? '#087649' : themeAccent);
    root.style.setProperty('--ember-soft', `color-mix(in srgb, ${themeAccent} 16%, transparent)`);
  }
  if (themeBg && !/url\s*\(/i.test(themeBg)) root.style.setProperty('--bg-fill', themeBg);
}

function updateThemeAndLangFromStorage() {
  chrome.storage.local.get(["themeAccent", "themeBg", "language", "themeLogo"], ({ themeAccent, themeBg, language, themeLogo }) => {
    applyLogo(themeLogo);
    applyTheme(themeAccent, themeBg);
    if (language) applyLanguage(language);
  });
}

function checkConnection() {
  updateThemeAndLangFromStorage();
  const dict = i18n[currentLanguage];
  chrome.storage.local.get("captureEnabled", ({ captureEnabled = false }) => {
    if (!captureEnabled) {
      connection.classList.remove("connected");
      connection.title = dict.titleDisabled;
      status.textContent = dict.statusDisabled;
      status.classList.remove("connected");
      return;
    }
    chrome.runtime.sendMessage({ type: "bridge-status" }, response => {
      const connected = !chrome.runtime.lastError && response?.connected;
      connection.classList.toggle("connected", Boolean(connected));
      connection.title = connected ? dict.titleConnected : dict.titleDisconnected;
      status.textContent = connected ? dict.statusConnected : dict.statusDisconnected;
      status.classList.toggle("connected", Boolean(connected));
      if (response?.themeAccent || response?.themeBg) {
        applyTheme(response.themeAccent, response.themeBg);
      }
      if (response?.language) {
        applyLanguage(response.language);
      }
    });
  });
}

storageGet({ captureEnabled: false, disabledExtensions: null, themeAccent: null, themeBg: null, language: "pt-BR" }).then(
  ({ captureEnabled = false, disabledExtensions, themeAccent, themeBg, language }) => {
    applyTheme(themeAccent, themeBg);
    applyLanguage(language);
    const disabled = Array.isArray(disabledExtensions)
      ? disabledExtensions
      : [...DEFAULT_DISABLED_EXTENSIONS];
    if (!Array.isArray(disabledExtensions)) {
      storageSet({ disabledExtensions: disabled });
    }
    renderCapture(captureEnabled);
    if (disabledInput) {
      disabledInput.value = formatExclusions(disabled);
      refreshCount();
    }
  },
);

capture.addEventListener("click", () => {
  const next = capture.getAttribute("aria-checked") !== "true";
  renderCapture(next);
  chrome.storage.local.set({ captureEnabled: next }, () => {
    checkConnection();
    chrome.runtime.sendMessage({ type: "capture-toggled", enabled: next });
  });
});

checkConnection();
setInterval(checkConnection, 2000);

updateButton?.addEventListener("click", () => {
  if (updateButton.disabled) return;
  updateButton.disabled = true;
  updateButton.textContent = i18n[currentLanguage].updatingExtension;
  if (updateResult) updateResult.textContent = "";
  chrome.runtime.sendMessage({type:"update-extension"}, async response => {
    const dict=i18n[currentLanguage];
    const error=chrome.runtime.lastError;
    if (response?.ok && response.mode === "reload") {
      // Check the loaded manifest next time: an unpacked copy might be installed
      // from Downloads instead of the app-managed extension directory.
      await storageSet({pendingExtensionUpdate:{version:response.version,path:response.path}});
      chrome.runtime.reload();
      return;
    }
    if (updateResult) updateResult.textContent = error || !response?.ok
      ? response?.error === "app-too-old" ? dict.updateOldApp : response?.error && !["Failed to fetch","fetch failed","app-unavailable"].includes(response.error) ? response.error : dict.updateUnavailable
      : response.mode === "manual" ? dict.updateManual : response.mode === "app-older" ? dict.updateAppOlder : dict.updateCurrent;
    updateButton.disabled = false;
    updateButton.textContent = dict.updateExtension;
  });
});
void storageGet(["pendingExtensionUpdate","language"]).then(({pendingExtensionUpdate:pending,language}) => {
  if (!pending || !updateResult) return;
  const dict=i18n[language?.toLowerCase().startsWith("en") ? "en-US" : "pt-BR"];
  updateResult.textContent = version === pending.version ? dict.updateDone : dict.updateFolder + pending.path;
  chrome.storage.local.remove("pendingExtensionUpdate");
});

// Manual fallback uses the active tab, without relying on injected page controls.
const downloadPageButton=document.querySelector('#download-page');
const downloadPageHint=document.querySelector('#download-page-hint');
let pageDownloadBusy=false;
const pageText=(pt,en)=>currentLanguage==='en-US'?en:pt;
const activeMediaTab=()=>new Promise(resolve=>{
  if(!chrome.tabs?.query){resolve(null);return;}
  chrome.tabs.query({active:true,currentWindow:true},tabs=>{
    if(chrome.runtime.lastError){resolve(null);return;}
    const tab=tabs?.[0];
    const url=tab?.url && (globalThis.sfYouTubeSource(tab.url) || globalThis.sfSocialMediaSource(tab.url));
    resolve(url?{url,privateTab:tab.incognito,title:tab.title,platform:globalThis.sfMediaPlatform(url)}:null);
  });
});
async function refreshDownloadPage(){
  const media=await activeMediaTab();
  downloadPageButton.textContent=pageText('Baixar desta página','Download from this page');
  downloadPageButton.disabled=!media;
  const title=document.querySelector("#page-title");
  title.textContent=media?.title || (media ? pageText("Mídia disponível","Media available") : pageText("Nenhuma mídia detectada","No media detected"));
  title.title=title.textContent;
  const thumb=document.querySelector("#thumbnail");
  const id=media?.platform==="youtube" && new URL(media.url).searchParams.get("v");
  thumb.hidden=true;
  if (id && /^[a-zA-Z0-9_-]{11}$/.test(id)) {
    thumb.onload=()=>{thumb.hidden=false;};
    thumb.src="https://i.ytimg.com/vi/"+id+"/mqdefault.jpg";
  }
  downloadPageHint.textContent=media
    ?pageText('Vídeo detectado em ','Video detected on ')+({youtube:'YouTube',instagram:'Instagram',tiktok:'TikTok',reddit:'Reddit',facebook:'Facebook',twitter:'Twitter / X'}[media.platform] || '')
    :pageText('Abra um vídeo ou Reel do YouTube, Instagram, TikTok, Reddit, X ou Facebook.','Open a video or Reel on YouTube, Instagram, TikTok, Reddit, X or Facebook.');
}
downloadPageButton?.addEventListener('click',async()=>{
  if(pageDownloadBusy)return;
  pageDownloadBusy=true;downloadPageButton.disabled=true;
  downloadPageButton.textContent=pageText('Abrindo…','Opening…');
  try{
    // Query again on click: never reuse a URL cached before tab navigation.
    const media=await activeMediaTab();
    if(!media){await refreshDownloadPage();return;}
    const result=await new Promise(resolve=>chrome.runtime.sendMessage({type:'popup-download-media',url:media.url,...(media.title && !media.privateTab ? {title:media.title} : {}),...(media.privateTab ? {privateTab:true} : {})},response=>resolve(chrome.runtime.lastError?null:response)));
    downloadPageHint.textContent=result?.ok
      ?result.delivery==='protocol'?pageText('Confirme a abertura do SFDownloader no navegador.','Confirm opening SFDownloader in your browser.'):pageText('Escolha vídeo ou áudio no SFDownloader.','Choose video or audio in SFDownloader.')
      :pageText('Não foi possível abrir. Inicie o SFDownloader e tente novamente.','Could not open. Start SFDownloader and try again.');
  }catch{downloadPageHint.textContent=pageText('Não foi possível consultar a aba atual.','Could not check the current tab.');}
  finally{pageDownloadBusy=false;downloadPageButton.disabled=!(await activeMediaTab());downloadPageButton.textContent=pageText('Baixar desta página','Download from this page');}
});
if(downloadPageButton)void storageGet(['language']).then(({language})=>{applyLanguage(language);return refreshDownloadPage();});
const field = id => document.getElementById(id);
async function configureSites() {
  const {hiddenButtons = [], excludedHosts = [], language} = await storageGet(["hiddenButtons","excludedHosts","language"]);
  applyLanguage(language);
  function bind(input, key, list, value) {
    input.checked = !list.includes(value);
    input.onchange = async () => {
      const saved = await storageGet([key]);
      const entries = new Set(saved[key] || []);
      if (input.checked) entries.delete(value);
      else entries.add(value);
      chrome.storage.local.set({[key]:Array.from(entries)});
    };
  }
  chrome.tabs.query({active:true,currentWindow:true}, tabs => {
    let host;
    try {
      const url = new URL(tabs[0].url);
      if (["http:","https:"].includes(url.protocol)) host = url.hostname;
    } catch {}
    field("site-name").textContent = host ? pageText("Capturar em ","Capture on ") + host : pageText("Site indisponível","Site unavailable");
    if (!host) return;
    field("site-name").title = host;
    field("site-capture").disabled = false;
    bind(field("site-capture"),"excludedHosts",excludedHosts,host);
  });
  for (const [id,name] of Object.entries({youtube:"YouTube",twitter:"X / Twitter",instagram:"Instagram",tiktok:"TikTok",reddit:"Reddit",facebook:"Facebook"})) {
    const row = document.createElement("label");
    row.className = "rule";
    const input = document.createElement("input");
    input.type = "checkbox";
    bind(input,"hiddenButtons",hiddenButtons,id);
    row.append(name,input);
    field("platforms").append(row);
  }
}
void configureSites();

async function showRecent() {
  const {recentLinks = []} = await storageGet(["recentLinks"]);
  const list = field("recent-list");
  list.replaceChildren();
  for (const link of recentLinks) {
    if (!/^https?:\/\//i.test(link)) continue;
    const anchor = document.createElement("a");
    let url;
    try {url = new URL(link);} catch {continue;}
    anchor.href = anchor.title = link;
    const host = url.hostname.replace(/^www\./,"");
    const platform = globalThis.sfMediaPlatform(link);
    const brand = ({youtube:"YouTube",twitter:"X",instagram:"Instagram",reddit:"Reddit",facebook:"Facebook",tiktok:"TikTok"})[platform] || host;
    const id = url.searchParams.get("list") || url.searchParams.get("v") || url.pathname.split("/").filter(Boolean).pop();
    const kind = url.searchParams.has("list") ? (/^(RD|UL)/.test(id) ? "Mix" : "Playlist") :
      platform === "twitter" ? "Post" : pageText("Vídeo","Video");
    anchor.dataset.symbol = platform === "youtube" ? "▶" : brand.charAt(0).toUpperCase();
    const name = document.createElement("strong");
    name.textContent = brand;
    anchor.append(name);
    if(id) {
      const detail = document.createElement("small");
      detail.textContent = kind + " · " + id;
      anchor.append(detail);
    }
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    list.append(anchor);
  }
  field("clear").hidden = !list.childElementCount;
  if (!list.childElementCount) list.textContent = pageText("Nenhum envio recente","No recent transfers");
}
let checkingActivity = false;
function refreshActivity() {
  if (checkingActivity) return;
  checkingActivity = true;
  field("retry").title = field("retry").ariaLabel = pageText("Verificar conexão e downloads","Check connection and downloads");
  chrome.runtime.sendMessage({type:"activity"}, response => {
    checkingActivity = false;
    const state = chrome.runtime.lastError ? "error" : response?.state;
    field("diagnosis").textContent = ({
      ok:pageText("Aplicativo conectado","App connected"),
      paused:pageText("Ative a captura automática para conectar.","Enable automatic capture to connect."),
      blocked:pageText("Confira se esta extensão está ativada no app.","Check if this extension is enabled in the app."),
      old:pageText("Atualize o app para ver a atividade.","Update the app to see activity."),
      offline:pageText("Abra o SFDownloader e tente novamente.","Open SFDownloader and retry.")
    })[state] || pageText("Falha ao consultar o app.","Could not reach the app.");
    field("diagnosis").hidden = state === "ok";
    field("active-count").textContent = state === "ok" ? response.rows.length : "";
    const list = field("active-list");
    list.hidden = state !== "ok";
    list.replaceChildren();
    if (state !== "ok") { list.textContent = "—"; return; }
    for (const item of response.rows) {
      const row = document.createElement("div");
      const name = document.createElement("span");
      const bar = document.createElement("progress");
      name.title = name.textContent = item.name;
      const info = document.createElement("small");
      if (item.size > 0) {
        bar.max = item.size;
        bar.value = item.bytes;
        info.textContent = Math.floor(bar.position*100)+"%";
      } else info.textContent = (item.bytes/1048576).toFixed(1)+" MB";
      row.append(name,bar,info);
      list.append(row);
    }
    if (!list.childElementCount) {
      const empty = document.createElement("small");
      empty.className = "empty";
      empty.textContent = pageText("Nenhum download em andamento","No downloads in progress");
      list.append(empty);
    }
  });
}
field("retry").onclick = refreshActivity;
field("clear").onclick = () => chrome.storage.local.set({recentLinks:[]},showRecent);
setInterval(() => { if (!field("activity").hidden) refreshActivity(); },3000);
