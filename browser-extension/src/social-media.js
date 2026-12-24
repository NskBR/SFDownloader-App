(() => {
  if (window.top !== window || globalThis.sfSocialButtonsMounted) return;
  globalThis.sfSocialButtonsMounted = true;
  const platform = globalThis.sfMediaPlatform(location.href);
  if (!['instagram', 'tiktok', 'reddit', 'facebook', 'twitter'].includes(platform)) return;
  document.querySelectorAll('[data-sf-social-action]').forEach(node => node.remove());
  const actions = new Map();
  let logoUrl = globalThis.sfButtonLogo();
  function syncLogo(encoded) {
    logoUrl = globalThis.sfButtonLogo(encoded);
    for (const action of actions.values()) action.icon.src = logoUrl;
  }
  const observedRoots = new WeakSet();
  let enabled = true;
  let captureOn = true;
  let hiddenButtons = [];
  function refreshVisibility() {
    enabled = captureOn && !hiddenButtons.includes(globalThis.sfMediaPlatform(location.href));
  }
  let language = document.documentElement.lang || 'pt-BR';
  let scheduled = false;
  const english = () => language.toLowerCase().startsWith('en');
  const facebookVideo = () => {
    const videos=[...document.querySelectorAll('video')].filter(video=>!video.closest('[hidden],[aria-hidden="true"]') && getComputedStyle(video).display!=='none' && getComputedStyle(video).visibility!=='hidden');
    const visible=videos.map(video=>{const r=video.getBoundingClientRect();return {video,area:Math.max(0,Math.min(r.right,innerWidth)-Math.max(0,r.left))*Math.max(0,Math.min(r.bottom,innerHeight)-Math.max(0,r.top))};}).filter(item=>item.area>0).sort((a,b)=>b.area-a.area);
    return visible[0]?.video || (videos.length===1?videos[0]:null);
  };
  const tweetSelector='article,[data-testid="tweet"],[role="article"]';
  const playerSelector='video,[data-testid="videoPlayer"],[data-testid="videoComponent"],[data-testid="videoPlayerContainer"]';
  const twitterSource = scope => {
    const links=[...scope.querySelectorAll('a[href*="/status/"]')]
      .filter(link=>link.closest(tweetSelector)===scope);
    const ordered=[...links.filter(link=>link.querySelector("time")),...links];
    for(const link of ordered){
      if(!link.hostname)continue;
      const url=new URL(link.href);
      url.pathname=url.pathname.replace(/\/analytics\/?$/,'');
      const source=globalThis.sfSocialMediaSource(url.href);
      if(source)return source;
    }
    // Only a standalone post can safely use the address bar without a permalink.
    const posts=document.querySelectorAll(tweetSelector);
    return posts.length===1 && posts[0]===scope ? globalThis.sfSocialMediaSource(location.href) : null;
  };
  const sourceFor = scope => {
    if(platform === 'facebook') {
      const direct=/^\/reel\/\d+\/?$/.test(location.pathname) && globalThis.sfSocialMediaSource(location.href);
      const active=facebookVideo();
      if(direct && active && scope.contains(active))return direct;
      const candidates=[...scope.querySelectorAll('a[href]')].map(a=>a.href).map(globalThis.sfSocialMediaSource).filter(Boolean);
      if(candidates.length)return candidates[0];
      const visible=[...document.querySelectorAll('video')].filter(video=>!video.closest('[hidden],[aria-hidden="true"]'));
      return visible.length===1 && scope.contains(visible[0]) ? globalThis.sfSocialMediaSource(location.href) : null;
    }
    if (platform === 'reddit') {
      const mediaLinks = [scope.getAttribute('content-href'),
        ...[...scope.querySelectorAll('shreddit-player,video,source')].flatMap(node => [node.getAttribute('src'),node.getAttribute('src-url')])];
      for (const candidate of mediaLinks.filter(Boolean)) {
        const direct = globalThis.sfSocialMediaSource(candidate);
        if (direct && new URL(direct).hostname === 'v.redd.it') return direct;
      }
      const permalink = scope.getAttribute('permalink');
      const links = [permalink && new URL(permalink, location.origin).href,
        ...[...scope.querySelectorAll('a[href*="/comments/"]')].map(a => a.href)].filter(Boolean);
      return links.map(globalThis.sfSocialMediaSource).find(Boolean) || null;
    }
    // A feed contains several posts. Never use the page URL for a different card.
    if (scope === document.body) return globalThis.sfSocialMediaSource(location.href);
    if (platform === 'twitter') return twitterSource(scope);
    const candidates = [...scope.querySelectorAll('a[href]')].map(a => a.href);
    if (scope.matches('[role="dialog"]') || !scope.closest('article') || document.querySelectorAll('article').length === 1) candidates.push(location.href);
    return candidates.map(globalThis.sfSocialMediaSource).find(Boolean) || null;
  };
  function matchActionLayout(action, target, after) {
    if (platform === 'reddit') {
      const reference = after || target.querySelector('shreddit-post-share-button,button,a');
      const height = reference?.getBoundingClientRect().height;
      const desired = {position:'relative',zIndex:'3',pointerEvents:'auto',verticalAlign:'top', lineHeight:'0', height:height > 0 ? `${height}px` : '32px'};
      for (const [key,value] of Object.entries(desired)) {
        if (action.host.style[key] !== value) action.host.style[key] = value;
      }
      return;
    }
    if (!['instagram','facebook'].includes(platform) || !after || after.parentElement !== target) return;
    const vertical = getComputedStyle(target).flexDirection === 'column';
    action.host.toggleAttribute('data-stacked',vertical);
    const style = getComputedStyle(after);
    const rect = after.getBoundingClientRect();
    const desired = {
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      boxSizing: 'border-box', flexShrink: '0', alignSelf: 'center',
      width: vertical && rect.width > 0 ? `${rect.width}px` : '',
      height: vertical && rect.height > 0 ? `${rect.height}px` : '',
      marginTop: vertical ? style.marginTop : '0px',
      marginBottom: vertical ? style.marginBottom : '0px',
      paddingTop: vertical ? style.paddingTop : '0px',
      paddingBottom: vertical ? style.paddingBottom : '0px',
    };
    // Avoid observer loops: only write styles when layout actually changes.
    for (const [key,value] of Object.entries(desired)) {
      if (action.host.style[key] !== value) action.host.style[key] = value;
    }
  }
  function mount(target, scope, after = null) {
    let action = actions.get(target);
    if (action) {
      action.scope = scope;
      if (platform === 'twitter' && action.host.parentElement!==target) target.append(action.host);
      matchActionLayout(action,target,after);
      return;
    }
    const host = document.createElement('span');
    host.dataset.sfSocialAction = platform;
    host.style.cssText = platform === 'tiktok'
      ? 'display:flex;flex-direction:column;align-items:center;margin:8px 0;flex:none;'
      : 'display:inline-flex;align-items:center;justify-content:center;flex:none;margin:0;align-self:center;vertical-align:middle;';
    const shadow = host.attachShadow({mode:'closed'});
    const style = document.createElement('style');
    style.textContent = `
      :host { color:inherit; font:inherit; }
      button { font:600 12px/1.2 Arial,sans-serif; color:inherit; display:inline-flex; align-items:center;
        justify-content:center; gap:6px; border:0; background:transparent; cursor:pointer; padding:8px;
        border-radius:8px; transition:background .15s; }
      button:hover { background:rgba(128,128,128,.16); }
      button:focus-visible { outline:2px solid currentColor; outline-offset:2px; }
      button:disabled { opacity:.55; cursor:wait; }
      img { pointer-events:none;object-fit:contain;width:23px; height:23px; flex:none; }
      .label { display:none; }
      :host([data-sf-social-action="twitter"]) button { color:white;background:#10141bd9;padding:6px;border-radius:50%;box-shadow:0 2px 8px #0004; }
      :host([data-sf-social-action="twitter"]) button:hover { color:white;background:#13171c; }
      :host([data-sf-social-action="twitter"]) {position:absolute!important;top:10px;right:10px;z-index:20;pointer-events:auto}
      :host([data-sf-social-action="twitter"]) img { width:23px;height:23px; }
      :host([data-sf-social-action="reddit"]) .label { display:inline; }
      :host([data-sf-social-action="reddit"]) { vertical-align:top; line-height:0; }
      :host([data-sf-social-action="reddit"]) button { box-sizing:border-box; height:100%; font:600 12px/1 var(--font-sans,Arial,sans-serif); min-height:32px; padding:0 12px; gap:6px; border-radius:999px; color:var(--color-neutral-content-strong,inherit); background:var(--color-secondary-background,rgba(128,128,128,.16)); margin:0; }
      :host([data-sf-social-action="reddit"]) button:hover { background:var(--color-secondary-background-hover,rgba(128,128,128,.26)); }
      :host([data-sf-social-action="reddit"]) img { width:20px; height:20px; }
      :host([data-sf-social-action="instagram"]) button { box-sizing:border-box; width:40px; height:40px; padding:8px; flex-shrink:0; }
      :host([data-sf-social-action="facebook"]) { color:#fff; opacity:1; }
      :host([data-sf-social-action="facebook"]) button { box-sizing:border-box; width:40px; height:40px; padding:9px; border-radius:50%; background:rgba(24,27,31,.85); color:#fff; border:1px solid rgba(255,255,255,.18); }
      :host([data-sf-social-action="facebook"]) button:hover { background:rgba(58,62,68,.95); }
      :host([data-sf-social-action="facebook"]) img { color:#fff; stroke:#fff; }
      :host([data-sf-facebook-overlay]) { position:absolute !important; right:14px; bottom:58px; z-index:100; }
      :host([data-sf-facebook-overlay]) button { width:auto; height:36px; padding:0 12px; border-radius:20px; background:rgba(20,23,27,.85); color:white; box-shadow:0 2px 8px #0005; }
      :host([data-sf-facebook-overlay]) .label { display:inline; }
      :host([data-sf-social-action="tiktok"]) button { flex-direction:column; gap:6px; border-radius:24px; padding:8px 6px; }
      :host([data-sf-social-action="tiktok"]) img { box-sizing:content-box; width:24px; height:24px; padding:12px; border-radius:50%; background:rgba(128,128,128,.18); }
      :host {pointer-events:auto}
      :host([data-sf-social-action="reddit"]) button:first-of-type,
      :host([data-sf-facebook-overlay]) button:first-of-type {border-radius:24px 0 0 24px;padding-right:9px}
      :host([data-sf-social-action]) button.quality {
        box-sizing:border-box;width:28px;height:100%;min-height:30px;padding:0 3px 0 0;
        border-radius:0 24px 24px 0;border-left:1px solid color-mix(in srgb,currentColor 15%,transparent);
        pointer-events:auto;flex:none;
      }
      button.quality::after {content:"";width:6px;height:6px;border:solid currentColor;border-width:0 1.6px 1.6px 0;transform:translateY(-2px) rotate(45deg)}
      :host([data-sf-facebook-overlay]) button.quality {height:36px}
      :host([data-sf-social-action="instagram"]) button.quality {width:24px;height:36px}
      :host([data-stacked]),:host([data-sf-social-action="tiktok"]) {height:auto!important;flex-direction:column;gap:2px}
      :host([data-stacked]) button.quality,:host([data-sf-social-action="tiktok"]) button.quality {
        width:36px;height:23px;min-height:23px;border:0;border-radius:12px;background:rgba(128,128,128,.2);padding:0
      }
      :host([data-sf-social-action="tiktok"]) button:first-of-type {padding:0}
      button.quality:hover {filter:brightness(1.2)}
      output { position:fixed; bottom:24px; left:50%; transform:translateX(-50%); z-index:2147483647;
        max-width:min(400px,calc(100vw - 48px)); background:#262626; color:#fff; border-radius:8px;
        padding:12px 16px; font:400 13px/1.5 Arial,sans-serif; pointer-events:none; }
      output:empty { display:none; }
      @media(prefers-reduced-motion:reduce) { button { transition:none; } }
    `;
    const button = document.createElement('button'); button.type = 'button';
    // Static extension-owned markup; no page-provided HTML enters the shadow tree.
    const icon = document.createElement("img");
    icon.alt = "";
    icon.draggable = false;
    icon.src = logoUrl;
    const label = document.createElement('span'); label.className = 'label'; const status = document.createElement('output');
    status.setAttribute('role','status'); status.setAttribute('aria-live','polite');
    button.append(icon,label);
    const arrow = platform === "twitter" ? undefined : document.createElement("button");
    if (arrow) {
      arrow.type="button";
      arrow.className="quality";
      arrow.setAttribute("aria-haspopup","dialog");
    }
    shadow.append(style,button);
    if (arrow) shadow.append(arrow);
    shadow.append(status);
    for (const name of ["pointerdown","mousedown","pointerup","mouseup"]) {
      host.addEventListener(name,event=>event.stopPropagation());
    }
    if (after?.parentElement === target) after.after(host); else target.append(host);
    action = {host,button,arrow,icon,label,scope,busy:false,timer:null}; actions.set(target,action);
    matchActionLayout(action,target,after);
    let preferred;
    globalThis.sfQualityMenu?.(button, english, value => { preferred = value; button.click(); }, arrow, () => sourceFor(action.scope));
    button.addEventListener('click', async event => {
      const choice = preferred; preferred = undefined;
      event.preventDefault(); event.stopPropagation();
      if (!enabled || action.busy || !action.host.isConnected) return;
      const url = sourceFor(action.scope);
      if (!url) return;
      action.busy = true; refreshLabel(action);
      try {
        const response = await chrome.runtime.sendMessage({type:'social-download',url,...(choice ? {...choice, qualitySelected:true} : {})});
        if (!response?.ok) throw new Error('unavailable');
        status.textContent = response.delivery === 'protocol'
          ? (english() ? 'Confirm opening SFDownloader in your browser.' : 'Confirme a abertura do SFDownloader no navegador.')
          : (english() ? 'Choose MP4 or MP3 in SFDownloader.' : 'Escolha MP4 ou MP3 no SFDownloader.');
      } catch {
        status.textContent = english() ? 'Open SFDownloader and reload the extension.' : 'Abra o SFDownloader e recarregue a extensão.';
      } finally {
        action.busy = false; refreshLabel(action); clearTimeout(action.timer);
        action.timer = setTimeout(() => { status.textContent = ''; },5000);
      }
    });
    refreshLabel(action);
  }
  function refreshLabel(action) {
    const text = action.busy ? (english() ? 'Opening…' : 'Abrindo…') : (english() ? 'Download' : 'Baixar');
    if (action.label.textContent !== text) action.label.textContent = text;
    action.button.disabled = action.busy;
    if (action.arrow) {
      action.arrow.disabled = action.busy;
      action.arrow.title = english() ? "Choose quality in browser" : "Escolher qualidade no navegador";
      action.arrow.setAttribute("aria-label",action.arrow.title);
      action.button.title = english() ? "Choose format in SFDownloader" : "Escolher formato no SFDownloader";
    } else {
      action.button.title = english() ? "SFDownloader · Choose video or audio" : "SFDownloader · Escolher vídeo ou áudio";
    }
    const ariaLabel = english() ? 'Download with SFDownloader' : 'Baixar com SFDownloader';
    if (action.button.getAttribute('aria-label') !== ariaLabel) action.button.setAttribute('aria-label',ariaLabel);
  }
  const extensionId = chrome.runtime.id;
  function reconcile() {
    if (extensionId && !chrome.runtime?.id) return;
    scheduled = false;
    const targets = new Map();
    if (enabled && platform === 'twitter') {
      const posts=new Set();
      for (const player of document.querySelectorAll(playerSelector)) {
        const scope=player.closest(tweetSelector);
        if(scope)posts.add(scope);
      }
      for (const scope of posts) {
        if (!sourceFor(scope)) continue;
        const player = [...scope.querySelectorAll(playerSelector)].find(node =>
          node.closest(tweetSelector) === scope && !node.closest('[hidden],[aria-hidden="true"]'));
        const target = player?.tagName === "VIDEO" ? player.parentElement : player;
        if (target) targets.set(target, {scope, overlay:true});
      }
    }
    if(enabled && platform==='facebook') {
      for(const share of document.querySelectorAll('button,[role="button"]')) {
        if(share.closest('[hidden],[aria-hidden="true"]'))continue;
        const label=(share.getAttribute('aria-label') || share.querySelector('[aria-label]')?.getAttribute('aria-label') || share.getAttribute('title') || share.textContent || '').trim();
        if(!/^(Compartilhar|Share|Del)(?:\b|$)/i.test(label))continue;
        let scope=share.parentElement;
        while(scope && scope!==document.body && !scope.querySelector('video'))scope=scope.parentElement;
        if(!scope || scope===document.body || !sourceFor(scope))continue;
        const target=share.parentElement;
        if(target)targets.set(target,{scope,after:share});
      }
      const active=facebookVideo();
      if(![...targets.values()].some(item=>active && item.scope.contains(active)) && /^\/reel\/\d+\/?$/.test(location.pathname)) {
        const video=active;const target=video?.parentElement;
        if(target && sourceFor(target))targets.set(target,{scope:target,overlay:true});
      }
    }
    if (enabled && platform === 'reddit') {
      for (const scope of document.querySelectorAll('shreddit-post, article, .thing.link')) {
        const roots = [scope];
        for (let index=0; index<roots.length; index++) {
          const root = roots[index];
          if (root.host && !observedRoots.has(root)) {
            new MutationObserver(schedule).observe(root,{childList:true,subtree:true});
            observedRoots.add(root);
          }
          for (const node of [root, ...root.querySelectorAll('*')]) {
            if (node.shadowRoot && !roots.includes(node.shadowRoot)) roots.push(node.shadowRoot);
          }
        }
        if (scope.getAttribute('post-type') !== 'video' && !roots.some(root =>
          root.querySelector('video,shreddit-player,shreddit-async-loader[bundlename*="video"]'))) continue;
        if (!sourceFor(scope)) continue;
        let target, after;
        for (const root of roots) {
          const share = root.querySelector('shreddit-post-share-button, [slot="share-button"], button[aria-label="Share"], button[aria-label="Compartilhar"], button[data-post-click-location="share"]');
          target = share?.parentElement || root.querySelector('[slot="post-actions"], .flat-list.buttons, [part="post-actions"]');
          if (target) { after = share; break; }
        }
        if (!target) continue;
        targets.set(target, {scope,after});
      }
    }
    if (enabled && platform === 'tiktok') {
      for (const share of document.querySelectorAll('[data-e2e="share-icon"], [data-e2e="browse-share"], [data-e2e="share-button"]')) {
        const target = share.closest('button')?.parentElement || share.parentElement;
        const scope = share.closest('[data-e2e="recommend-list-item-container"], [data-e2e="browse-video"], article, [role="dialog"]')
          || (globalThis.sfSocialMediaSource(location.href) ? document.body : null);
        if (target && scope && sourceFor(scope)) targets.set(target,{scope});
      }
    }
    if (enabled && platform === 'instagram') {
      for (const share of document.querySelectorAll('svg[aria-label]')) {
        if (!/^(Share|Compartilhar|Send|Enviar|Share Post|Compartilhar publicação)$/i.test(share.getAttribute('aria-label'))) continue;
        let scope = share.closest('article, [role="dialog"]');
        if (!scope) {
          // New desktop layouts no longer use <article>. Find the nearest media card.
          for (let parent=share.parentElement;parent && parent !== document.body;parent=parent.parentElement) {
            if (parent.querySelector('video')) { scope=parent; break; }
          }
        }
        const directReel = /\/reels?\//.test(location.pathname) && globalThis.sfSocialMediaSource(location.href);
        if (!scope && directReel) scope = share.closest('section')?.parentElement;
        if (!scope || (!scope.querySelector('video') && !directReel) || !sourceFor(scope)) continue;
        const nativeButton = share.closest('button, [role="button"]');
        let target = nativeButton?.parentElement || share.closest('section');
        let after = nativeButton;
        // Reel actions form a vertical toolbar. Add a separate sibling action,
        // rather than widening the Share row and shifting its icon sideways.
        for (let group=nativeButton;group?.parentElement && group !== scope;group=group.parentElement) {
          const parent=group.parentElement;
          const actions=[...parent.children].filter(child => !child.hasAttribute('data-sf-social-action') &&
            (child.matches('button,[role="button"]') || child.querySelector('button,[role="button"],svg[aria-label]')));
          if (getComputedStyle(parent).flexDirection === 'column' && actions.length >= 3) {
            target=parent; after=group; break;
          }
        }
        if (target) targets.set(target,{scope,after});
      }
    }
    for (const [target,action] of actions) {
      if (!target.isConnected || !targets.has(target)) { clearTimeout(action.timer); action.host.remove(); if(action.restorePosition!==undefined)target.style.position=action.restorePosition; actions.delete(target); }
    }
    for (const [target,{scope,after,overlay}] of targets) {
      mount(target,scope,after);const action=actions.get(target);
      if (platform === "twitter") {
        if (getComputedStyle(target).position === "static" || !getComputedStyle(target).position) {
          action.restorePosition=target.style.position;
          target.style.position="relative";
        }
      } else if(overlay){
        if(!action.host.hasAttribute('data-sf-facebook-overlay'))action.host.setAttribute('data-sf-facebook-overlay','');
        if(getComputedStyle(target).position==='static' || getComputedStyle(target).position==='') {action.restorePosition=target.style.position;target.style.position='relative';}
      } else if(action.host.hasAttribute('data-sf-facebook-overlay')) {action.host.removeAttribute('data-sf-facebook-overlay');if(action.restorePosition!==undefined){target.style.position=action.restorePosition;delete action.restorePosition;}}
      refreshLabel(action);
    }
  }
  function schedule() {
    if (scheduled) return;
    scheduled = true; requestAnimationFrame(reconcile);
  }
  chrome.storage.local.get(["captureEnabled","language","hiddenButtons","themeLogo"], prefs => {
    syncLogo(prefs.themeLogo);
    captureOn = prefs.captureEnabled !== false; hiddenButtons = prefs.hiddenButtons || []; refreshVisibility(); language = prefs.language || language; schedule();
  });
  chrome.storage.onChanged.addListener((changes,area) => {
    if (area !== 'local') return;
    if (changes.themeLogo) syncLogo(changes.themeLogo.newValue);
    if (changes.captureEnabled) captureOn = changes.captureEnabled.newValue !== false;
    if (changes.hiddenButtons) hiddenButtons = changes.hiddenButtons.newValue || [];
    refreshVisibility();
    if (changes.language) language = changes.language.newValue || document.documentElement.lang || 'pt-BR';
    schedule();
  });
  new MutationObserver(schedule).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['href',...(platform==='twitter'?['data-testid','role','hidden','aria-hidden']:[]),'data-e2e','aria-label','permalink','post-type','content-href','src','src-url']});
  window.addEventListener('popstate',schedule);
  if(platform==='facebook') {
    window.addEventListener('scroll',schedule,{passive:true});
    window.addEventListener('resize',schedule);
    document.addEventListener('loadedmetadata',schedule,true);
    document.addEventListener('play',schedule,true);
  }
  // pushState has no native event; polling only the URL also covers reused Reel cards.
  let previous = location.href;
  const timer = setInterval(() => { if (location.href !== previous) { previous = location.href; schedule(); } },500);
  window.addEventListener('pagehide',() => clearInterval(timer),{once:true});
  schedule();
})();
