// Shared by the background worker and the isolated YouTube content script.
// Never accept lookalike domains or arbitrary media URLs.
globalThis.sfIsYouTubePage = function (value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.port
      && ["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be"].includes(url.hostname);
  } catch { return false; }
};
globalThis.sfYouTubeSource = function (value) {
  try {
    if (!globalThis.sfIsYouTubePage(value)) return null;
    const url = new URL(value);
    if (url.pathname === "/playlist" || (url.searchParams.has("list") && (url.pathname === "/watch" || (url.hostname === "youtu.be" && /^\/[a-zA-Z0-9_-]{11}$/.test(url.pathname))))) {
      const list = url.searchParams.get("list") || "";
      if (!/^[a-zA-Z0-9_-]{10,150}$/.test(list) && list !== "RDMM") return null;
      if (/^(RD|UL)/.test(list)) {
        const seed = url.hostname === "youtu.be" ? url.pathname.slice(1) : url.searchParams.get("v");
        if (seed != null) {
          if (!/^[a-zA-Z0-9_-]{11}$/.test(seed)) return null;
          return `https://www.youtube.com/watch?v=${seed}&list=${list}`;
        }
      }
      return `https://www.youtube.com/playlist?list=${list}`;
    }
    let id;
    if (url.hostname === "youtu.be") id = url.pathname.slice(1);
    else if (url.pathname === "/watch") id = url.searchParams.get("v");
    else id = /^\/shorts\/([^/]+)\/?$/.exec(url.pathname)?.[1];
    if (!/^[a-zA-Z0-9_-]{11}$/.test(id || "")) return null;
    const host = url.hostname === "music.youtube.com" ? "music.youtube.com" : "www.youtube.com";
    return `https://${host}/watch?v=${id}`;
  } catch { return null; }
};

globalThis.sfMediaPlatform = function (value) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
    if (["instagram.com", "www.instagram.com"].includes(url.hostname)) return "instagram";
    if (["facebook.com", "www.facebook.com", "m.facebook.com", "web.facebook.com"].includes(url.hostname)) return "facebook";
    if (["reddit.com", "www.reddit.com", "old.reddit.com", "sh.reddit.com", "redd.it", "v.redd.it"].includes(url.hostname)) return "reddit";
    if (["tiktok.com", "www.tiktok.com", "m.tiktok.com", "vm.tiktok.com", "vt.tiktok.com"].includes(url.hostname)) return "tiktok";
    if (["x.com","www.x.com","twitter.com","www.twitter.com","mobile.twitter.com"].includes(url.hostname)) return "twitter";
    return globalThis.sfIsYouTubePage(value) ? "youtube" : null;
  } catch { return null; }
};

globalThis.sfSocialMediaSource = function (value) {
  try {
    const platform = globalThis.sfMediaPlatform(value);
    const url = new URL(value);
    const path = url.pathname;
    if (platform === 'twitter') {
      const match=/^\/(?:[A-Za-z0-9_]{1,15}\/status|i\/web\/status)\/(\d{5,25})(?:\/(?:video|photo)\/\d+)?\/?$/.exec(path);
      return match ? `https://x.com/i/web/status/${match[1]}` : null;
    }
    if(platform === 'facebook') {
      const reel=/^\/reel\/(\d{5,30})\/?$/.exec(path);
      const watch=/^\/(?:watch\/?|video\.php)$/.test(path) && url.searchParams.get('v');
      const id=reel?.[1] || watch;
      return /^\d{5,30}$/.test(id || '') ? `https://www.facebook.com/reel/${id}/` : null;
    }
    if (platform === "reddit") {
      if (url.hostname === 'v.redd.it') {
        const video = /^\/([a-z0-9]{1,32})(?:\/(?:DASHPlaylist\.mpd|HLSPlaylist\.m3u8|(?:CMAF|DASH)_\d+\.mp4))?\/?$/i.exec(path);
        return video ? `https://v.redd.it/${video[1]}/DASHPlaylist.mpd` : null;
      }
      const match = /^(?:\/r\/[A-Za-z0-9_]+)?\/comments\/([a-z0-9]+)(?:\/[^/]+)?\/?$/i.exec(path);
      const short = url.hostname === "redd.it" && /^\/([a-z0-9]+)\/?$/i.exec(path);
      const id = match?.[1] || short?.[1];
      return id ? `https://www.reddit.com/comments/${id.toLowerCase()}/` : null;
    }
    if (platform === "instagram") {
      const match = /^\/(?:[A-Za-z0-9_.]{1,128}\/)?(p|reel|reels|tv)\/([A-Za-z0-9_-]{1,128})\/?$/.exec(path);
      return match ? `https://www.instagram.com/${match[1] === "reels" ? "reel" : match[1]}/${match[2]}/` : null;
    }
    if (platform === "tiktok") {
      const video = /^\/@([A-Za-z0-9_.-]{1,128})\/video\/(\d{10,25})\/?$/.exec(path);
      if (video && !["vm.tiktok.com", "vt.tiktok.com"].includes(url.hostname)) return `https://www.tiktok.com/@${video[1]}/video/${video[2]}`;
      const short = ["vm.tiktok.com", "vt.tiktok.com"].includes(url.hostname)
        ? /^\/([A-Za-z0-9_-]{1,128})\/?$/.exec(path) : /^\/t\/([A-Za-z0-9_-]{1,128})\/?$/.exec(path);
      if (short) return `https://${["vm.tiktok.com", "vt.tiktok.com"].includes(url.hostname) ? url.hostname : "www.tiktok.com/t"}/${short[1]}/`;
    }
    return null;
  } catch { return null; }
};

(() => {
let closeMediaPanel;
globalThis.sfQualityMenu = (button, english, select, arrow, source = () => globalThis.sfYouTubeSource(location.href)) => {
  function open(event) {
    if (!event.isTrusted) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    closeMediaPanel?.();
    const page = location.href;
    const url = source();
    const text = (pt,en) => english() ? en : pt;
    const host = document.createElement("div");
    const shadow = host.attachShadow({mode:"closed"});
    const box = document.createElement("section");
    box.setAttribute("popover","auto");
    box.setAttribute("role","dialog");
    box.setAttribute("aria-label", text("Opções de download","Download options"));
    const css = document.createElement("style");
    css.textContent = `
      section{position:fixed;inset:auto;margin:0;width:min(304px,calc(100vw - 16px));box-sizing:border-box;
        padding:16px;background:#fff;color:#191b20;box-shadow:0 8px 32px #0003;border:1px solid #8883;
        border-radius:18px;z-index:2147483647;font:14px/1.4 Roboto,Arial,sans-serif;overflow:auto;
        --fill:#0000000e;--selected:#fff;--muted:#585e68;--ink:#fff;--action:#18191c;color-scheme:light}
      section.dark{background:#202124;color:#fafafa;--fill:#ffffff12;--selected:#48494e;--muted:#b9bec8;--ink:#151619;--action:#fafafa;color-scheme:dark}
      header,nav,label{display:flex;align-items:center;justify-content:space-between;gap:8px}
      header{font-size:16px;font-weight:600}header button{font-size:21px;width:28px}
      button,select{cursor:pointer;font:inherit;color:inherit;border:0;background:none;border-radius:9px}
      nav{margin:14px 0 10px;background:var(--fill);padding:4px;border-radius:12px}
      nav button{flex:1;padding:7px;font-weight:500}
      button[aria-pressed=true]{background:var(--selected);box-shadow:0 1px 4px #0002}
      label{height:45px;color:var(--muted);font-size:13px}
      select{background:var(--fill);color:var(--action);padding:8px;width:148px;font-weight:500}
      option{background:Canvas;color:CanvasText}
      input{appearance:none;width:36px;height:21px;border-radius:14px;background:#8888;padding:3px;cursor:pointer;margin:0}
      input:checked{background:#2774df}input:before{content:"";display:block;width:15px;height:15px;background:white;border-radius:50%}
      input:checked:before{transform:translateX(15px)}
      footer button{display:block;width:100%;margin-top:12px;padding:11px 6px;background:var(--action);color:var(--ink);font-weight:600;border-radius:20px}
      button:hover{opacity:.8}button:focus-visible,select:focus-visible,input:focus-visible{outline:2px solid #559aff}
      .notice{font-size:13px;line-height:1.5;color:var(--muted);padding:16px 0 4px}
      button:disabled{opacity:.45;cursor:default}
      [hidden]{display:none!important}`;
    shadow.append(css,box);
    function add(parent,tag,label) {
      const node=document.createElement(tag);
      if(label) node.textContent=label;
      if(tag==="button") node.type="button";
      parent.append(node);
      return node;
    }
    const header=add(box,"header","SF Downloader");
    const dismiss=add(header,"button","×");
    dismiss.setAttribute("aria-label",text("Fechar","Close"));
    const notice=add(box,"div");
    notice.className="notice";
    notice.setAttribute("role","status");
    const tabs=add(box,"nav");
    const video=add(tabs,"button",text("Vídeo","Video"));
    const audio=add(tabs,"button","MP3");
    const videoPanel=add(box,"div"), audioPanel=add(box,"div");
    function field(parent,label,values,unit,defaultLabel) {
      const input=add(add(parent,"label",label),"select");
      for(const value of values) add(input,"option",value ? value+unit : defaultLabel).value=value;
      return input;
    }
    const resolution=field(videoPanel,text("Resolução","Resolution"),[],"p");
    const fps=field(videoPanel,"FPS",[]," FPS");
    const bitrate=field(audioPanel,text("Qualidade","Quality"),[320,256,192,128]," kbps");
    bitrate.value="192";
    const cover=add(add(audioPanel,"label",text("Incluir capa","Include artwork")),"input");
    cover.type="checkbox";cover.checked=true;
    const submit=add(add(box,"footer"),"button");
    const manualButton=add(box,"button",text("Mais opções no aplicativo","More options in the app"));
    manualButton.style.cssText="width:100%;font-size:12px;color:var(--muted);padding:10px 0 0";
    manualButton.onclick=click=>{
      if(!click.isTrusted) return;
      close();
      if(page===location.href && button.isConnected && source()===url) select(undefined);
    };
    function change(mp3) {
      videoPanel.hidden=mp3;audioPanel.hidden=!mp3;
      video.setAttribute("aria-pressed",String(!mp3));
      audio.setAttribute("aria-pressed",String(mp3));
      submit.textContent=text("Baixar ","Download ")+(mp3?"MP3":"MP4");
    }
    video.onclick=()=>change(false);audio.onclick=()=>change(true);
    let manual=false;
    function fallback(message) {
      manual=true;manualButton.hidden=true;
      notice.textContent=message;
      submit.hidden=false;
      submit.textContent=text("Escolher no aplicativo","Choose in the app");
    }
    async function loadFormats() {
      tabs.hidden=videoPanel.hidden=audioPanel.hidden=submit.hidden=true;
      notice.textContent=text("Consultando qualidades…","Checking available formats…");
      try {
        const result=await chrome.runtime.sendMessage({type:"media-formats",url});
        if (!host.isConnected) return;
        if (!result?.ok) throw new Error();
        const data=result.formats;
        if (data.playlist) return fallback(text("Escolha as faixas da playlist no aplicativo.","Select playlist items in the app."));
        const heights=[...new Set(data.resolutions)].filter(h=>Number.isInteger(h)&&h>1).sort((a,b)=>b-a);
        if (!heights.length && !data.hasAudio) throw new Error();
        for(const h of heights) add(resolution,"option",h+"p").value=h;
        function updateRates() {
          const rates=[...new Set(data.availableFps?.[resolution.value] || [])]
            .filter(n=>Number.isFinite(n)&&n>0).sort((a,b)=>b-a);
          fps.replaceChildren();
          for(const rate of rates) add(fps,"option",rate+" FPS").value=rate;
          fps.parentElement.hidden=!rates.length;
          fps.disabled=rates.length<2;
        }
        resolution.onchange=updateRates;
        updateRates();
        video.disabled=!heights.length;
        audio.disabled=!data.hasAudio;
        notice.hidden=true;
        tabs.hidden=submit.hidden=false;
        change(video.disabled);
        if (shadow.activeElement===dismiss) (video.disabled?audio:video).focus({preventScroll:true});
      } catch {
        fallback(text("Não foi possível consultar os formatos. Verifique se o SFDownloader está aberto e atualizado.","Could not load formats. Check that SFDownloader is running and up to date."));
      }
    }
    let frame;
    const outside=e=>{if(!e.composedPath().includes(host)) close();};
    function close() {
      document.removeEventListener("pointerdown",outside,true);
      cancelAnimationFrame(frame);
      host.remove();
      if(closeMediaPanel===close) closeMediaPanel=undefined;
    }
    closeMediaPanel=close;
    dismiss.onclick=close;
    submit.onclick=click=>{
      if(!click.isTrusted) return;
      close();
      if(page!==location.href || !button.isConnected || source()!==url) return;
      if(manual) return select(undefined);
      select(videoPanel.hidden
        ? {quality:1,mediaSettings:{bitrate:Number(bitrate.value),cover:cover.checked}}
        : {quality:Number(resolution.value),mediaSettings:{fps:Number(fps.value)||null}});
    };
    document.body.append(host);
    void loadFormats();
    box.addEventListener("toggle",e=>{if(e.newState==="closed") close();});
    if(box.showPopover) box.showPopover();
    else document.addEventListener("pointerdown",outside,true);
    let previous="";
    function position() {
      const anchor=arrow?.offsetWidth ? arrow : button;
      const r=anchor.getBoundingClientRect();
      if (!button.isConnected || page!==location.href || !r.width || r.bottom<=0 || r.top>=innerHeight || r.right<=0 || r.left>=innerWidth) return close();
      const key=[r.left,r.right,r.top,r.bottom,innerWidth,innerHeight,box.scrollHeight,box.offsetHeight].join("/");
      if(key!==previous) {
        previous=key;
        const dark=document.documentElement.hasAttribute("dark") || location.hostname==="music.youtube.com" ||
          (!document.querySelector("ytd-app") && window.matchMedia?.("(prefers-color-scheme:dark)").matches);
        box.classList.toggle("dark",!!dark);
        const above=r.top-14,below=innerHeight-r.bottom-14;
        const down=below>=box.scrollHeight+2 || below>=above;
        box.style.maxHeight=Math.max(0,down?below:above)+"px";
        box.style.left=Math.max(8,Math.min(r.right-box.offsetWidth,innerWidth-box.offsetWidth-8))+"px";
        box.style.top=(down?r.bottom+6:r.top-box.offsetHeight-6)+"px";
      }
      frame=requestAnimationFrame(position);
    }
    position();
    dismiss.focus({preventScroll:true});
  }
  button.addEventListener("click", event => {
    if (!arrow) open(event);
  },true);
  button.addEventListener("contextmenu",open,true);
  arrow?.addEventListener("contextmenu",open,true);
  arrow?.addEventListener("click",open);
};
})();

globalThis.sfButtonLogo = encoded => {
  if (typeof encoded === "string" && encoded.length === 5464) {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 32;
      const pixels = Uint8ClampedArray.from(atob(encoded), char => char.charCodeAt(0));
      canvas.getContext("2d").putImageData(new ImageData(pixels,32,32),0,0);
      return canvas.toDataURL();
    } catch { /* Use the bundled logo until the next sync. */ }
  }
  return chrome.runtime.getURL?.("icons/sf-logo.svg") || "";
};
