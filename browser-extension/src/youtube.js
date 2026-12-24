(() => {
  if (window.top !== window || globalThis.sfYouTubeButtonMounted) return;
  globalThis.sfYouTubeButtonMounted = true;

  // A browser can invalidate a previous extension context while leaving its DOM behind.
  document.getElementById("sfdownloader-youtube-action")?.remove();

  const host = document.createElement("span");
  host.id = "sfdownloader-youtube-action";
  host.style.cssText = "display:inline-flex;flex:0 0 auto;margin:0 8px 0 0;vertical-align:middle;";
  const scheme = window.matchMedia?.("(prefers-color-scheme: dark)");
  function syncColors() {
    const root = document.documentElement;
    const dark = root.hasAttribute("dark") || location.hostname === "music.youtube.com" ||
      (!root.hasAttribute("light") && !document.querySelector("ytd-app") && scheme?.matches);
    host.toggleAttribute("data-dark", Boolean(dark));
  }
  syncColors();
  scheme?.addEventListener("change",syncColors);
  new MutationObserver(syncColors).observe(document.documentElement,{attributes:true,attributeFilter:["dark","light","style"]});
  const shadow = host.attachShadow({ mode: "closed" });
  const style = document.createElement("style");
  style.textContent = `
    :host {
      font-family: Roboto, Arial, sans-serif;
      color:var(--yt-spec-text-primary, #0f0f0f);
      --sf-chip:var(--yt-spec-badge-chip-background, rgba(0,0,0,.055));
      --sf-hover:var(--yt-spec-button-chip-background-hover, rgba(0,0,0,.12));
    }
    :host([data-dark]) {
      color:var(--yt-spec-text-primary, #f1f1f1);
      --sf-chip:var(--yt-spec-badge-chip-background, rgba(255,255,255,.1));
      --sf-hover:var(--yt-spec-button-chip-background-hover, rgba(255,255,255,.2));
    }
    button { display:inline-flex; align-items:center; justify-content:center; gap:8px; min-height:36px;
      box-sizing:border-box; padding:0 14px; border:0;
      border-radius:18px; background:var(--sf-chip); color:inherit;
      font:500 14px/20px Roboto, Arial, sans-serif; white-space:nowrap; cursor:pointer;
      transition:background 150ms, border-color 150ms; }
    :host([data-shorts]) { display:flex !important; justify-content:center; margin:0 0 12px !important; }
    :host([data-shorts]) button { width:48px; height:48px; padding:12px; border:0; border-radius:50%; }
    :host([data-shorts]) button > span { display:none; }
    :host(:not([data-shorts])) button:first-of-type {border-radius:18px 0 0 18px;padding-right:10px;border-right:0}
    button.quality {border-radius:0 18px 18px 0;padding:0 12px 0 10px;border-left:1px solid color-mix(in srgb,currentColor 18%,transparent)}
    button.quality::after {content:"";width:6px;height:6px;border:solid currentColor;border-width:0 1.6px 1.6px 0;transform:translateY(-2px) rotate(45deg)}
    :host([data-shorts]) {flex-direction:column;align-items:center;gap:3px}
    :host([data-shorts]) button.quality {width:38px;height:24px;min-height:24px;padding:0;border:0;border-radius:12px}
    button:hover { background:var(--sf-hover); }
    button:focus-visible { outline:2px solid #02adfd; outline-offset:3px; }
    button:disabled { cursor:wait; opacity:.7; }
    img { width:20px; height:22px; object-fit:contain; flex:none; pointer-events:none; }
    .status { position:fixed; bottom:24px; left:50%; transform:translateX(-50%); z-index:2147483647;
      max-width:min(420px,calc(100vw - 48px)); padding:12px 18px; border-radius:8px;
      background:#202020; color:#fff; font:400 14px/20px Roboto, Arial, sans-serif;
      box-shadow:0 4px 16px #0004; pointer-events:none; }
    .status:empty { display:none; }
    @media (prefers-reduced-motion:reduce) { button { transition:none; } }
  `;
  const button = document.createElement("button");
  button.type = "button";
  const logo = document.createElement("img");
  function applyButtonLogo(encoded) {
    logo.src = globalThis.sfButtonLogo(encoded);
  }
  applyButtonLogo();
  logo.alt = "";
  logo.draggable = false;
  const label = document.createElement("span");
  const status = document.createElement("span");
  status.className = "status";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  button.append(logo, label);
  const arrow = document.createElement("button");
  arrow.type = "button";
  arrow.className = "quality";
  arrow.setAttribute("aria-haspopup","dialog");
  shadow.append(style, button, arrow, status);

  let language = document.documentElement.lang || "pt-BR";
  let enabled = true;
  let captureOn = true;
  let hiddenButtons = [];
  function refreshVisibility() {
    enabled = captureOn && !hiddenButtons.includes(globalThis.sfMediaPlatform(location.href));
  }
  let inFlight = false;
  let statusTimer;
  let updateScheduled = false;
  let navigating = false;
  const english = () => language.toLowerCase().startsWith("en");
  function updateLabel() {
    label.textContent = inFlight
      ? (english() ? "Opening…" : "Abrindo…")
      : (english() ? "Download" : "Baixar");
    button.setAttribute("aria-label", english() ? "Download with SFDownloader" : "Baixar com SFDownloader");
    button.title = english() ? "SFDownloader · Right-click for quality" : "SFDownloader · Botão direito para escolher qualidade";
    arrow.title = english() ? "Choose download quality" : "Escolher qualidade do download";
    arrow.setAttribute("aria-label",arrow.title);
    arrow.disabled = button.disabled = inFlight;
  }
  function notify(message) {
    clearTimeout(statusTimer);
    status.textContent = message;
    statusTimer = setTimeout(() => { status.textContent = ""; }, 5000);
  }
  // Re-read the URL at click time: YouTube reuses the same document between videos.
  let preferred;
  globalThis.sfQualityMenu?.(button, english, value => { preferred = value; button.click(); }, arrow);
  button.addEventListener("click", async event => {
    const choice = preferred; preferred = undefined;
    event.preventDefault();
    event.stopPropagation();
    if (inFlight || !enabled || navigating) return;
    const url = globalThis.sfYouTubeSource(location.href);
    if (!url) return;
    inFlight = true;
    updateLabel();
    try {
      const response = await chrome.runtime.sendMessage({ type: "youtube-download", url, ...(choice ? {...choice, qualitySelected:true} : {}) });
      if (!response?.ok) throw new Error("delivery failed");
      notify(response.delivery === "protocol"
        ? (english() ? "Confirm opening SFDownloader in your browser." : "Confirme a abertura do SFDownloader no navegador.")
        : (english() ? "Choose the format in SFDownloader." : "Escolha o formato no SFDownloader."));
    } catch (error) {
      if (/context invalidated|receiving end does not exist/i.test(String(error)) || (extensionId && !chrome.runtime?.id)) {
        notify(english() ? "Reload this YouTube tab to reconnect the extension." : "Recarregue esta aba do YouTube para reconectar a extensão.");
      } else {
        notify(english() ? "Could not open SFDownloader. Check Activity in the extension." : "Não foi possível abrir o SFDownloader. Verifique a aba Atividade da extensão.");
      }
    } finally {
      inFlight = false;
      updateLabel();
    }
  });

  function findContainer() {
    if (location.hostname === "music.youtube.com") {
      if (location.pathname === "/playlist") {
        return document.querySelector("ytmusic-detail-header-renderer .buttons, ytmusic-responsive-header-renderer .buttons");
      }
      return document.querySelector("ytmusic-player-bar #right-controls, ytmusic-player-bar .right-controls");
    }
    if (location.pathname.startsWith("/shorts/")) {
      const players = [...document.querySelectorAll('ytd-shorts ytd-reel-video-renderer, ytd-reel-video-renderer')]
        .filter(player => !player.closest('[hidden], [aria-hidden="true"]'));
      // Current desktop Shorts extracts the action bar and omits is-active.
      // Choose the largest visible player, never an offscreen preloaded Short.
      const visibleArea = element => {
        const r = element.getBoundingClientRect();
        return Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) *
          Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
      };
      const player = players.filter(p => visibleArea(p) > 0).sort((a,b) => visibleArea(b)-visibleArea(a))[0]
        || players.find(p => p.hasAttribute('is-active'));
      if (!player) return null;
      return player.querySelector('reel-action-bar-view-model, .ytwReelActionBarViewModelHost, #actions, .reel-player-overlay-actions, .ytReelPlayerOverlayViewModelHostActions, #actions-container');
    }
    if (location.pathname === "/playlist") {
      for (const selector of ["ytd-playlist-header-renderer #top-level-buttons-computed", "ytd-playlist-sidebar-primary-info-renderer #menu", "yt-page-header-renderer .yt-page-header-view-model__page-header-headline"]) {
        const target = Array.from(document.querySelectorAll(selector)).find(element => !element.closest("[hidden], [aria-hidden='true']"));
        if (target) return target;
      }
      return null;
    }
    // Scope to the watch page so unrelated buttons and hidden pages are untouched.
    for (const selector of ["ytd-watch-metadata #top-level-buttons-computed", "ytd-watch-metadata #actions-inner", "ytd-watch-flexy:not([hidden]) #menu #top-level-buttons-computed"]) {
      const target = Array.from(document.querySelectorAll(selector)).find(element => !element.closest("[hidden], [aria-hidden='true']"));
      if (target) return target;
    }
    return null;
  }
  const extensionId = chrome.runtime.id;
  function reconcile() {
    if (extensionId && !chrome.runtime?.id) return;
    syncColors();
    const mounted = document.getElementById(host.id);
    if (mounted && mounted !== host) return;
    updateScheduled = false;
    const source = globalThis.sfYouTubeSource(location.href);
    const target = source && enabled && !navigating ? findContainer() : null;
    if (!target) { host.remove(); return; }
    host.toggleAttribute("data-shorts", location.pathname.startsWith("/shorts/"));
    if (host.parentElement !== target) target.prepend(host);
  }
  function scheduleUpdate() {
    if (updateScheduled) return;
    updateScheduled = true;
    requestAnimationFrame(reconcile);
  }
  chrome.storage.local.get(["captureEnabled","language","hiddenButtons","themeLogo"], prefs => {
    applyButtonLogo(prefs.themeLogo);
    captureOn = prefs.captureEnabled !== false; hiddenButtons = prefs.hiddenButtons || []; refreshVisibility();
    language = prefs.language || language;
    updateLabel();
    scheduleUpdate();
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (changes.themeLogo) applyButtonLogo(changes.themeLogo.newValue);
    if (changes.captureEnabled) captureOn = changes.captureEnabled.newValue !== false;
    if (changes.hiddenButtons) hiddenButtons = changes.hiddenButtons.newValue || [];
    refreshVisibility();
    if (changes.language) language = changes.language.newValue || document.documentElement.lang || "pt-BR";
    updateLabel();
    scheduleUpdate();
  });
  document.addEventListener("yt-navigate-start", () => { navigating = true; host.remove(); });
  document.addEventListener("yt-navigate-finish", () => { navigating = false; status.textContent = ""; scheduleUpdate(); });
  document.addEventListener("yt-page-data-updated", scheduleUpdate);
  document.addEventListener("scroll", scheduleUpdate, {capture:true, passive:true});
  window.addEventListener("resize", scheduleUpdate);
  window.addEventListener("popstate", () => { navigating = false; scheduleUpdate(); });
  // Also restores the action when YouTube replaces the toolbar asynchronously.
  const observer = new MutationObserver(scheduleUpdate);
  observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["is-active", "hidden", "aria-hidden"] });
  updateLabel();
  scheduleUpdate();
})();
