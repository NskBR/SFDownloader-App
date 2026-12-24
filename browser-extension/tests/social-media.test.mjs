import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {JSDOM} from 'jsdom';

const helper = await readFile(new URL('../src/youtube-url.js',import.meta.url),'utf8');
const script = await readFile(new URL('../src/social-media.js',import.meta.url),'utf8');
const instagram = 'https://www.instagram.com/reel/ABC_123/';
const tiktok = 'https://www.tiktok.com/@user.test/video/1234567890123456789';
const card = url => `<article><video></video><a href="${url}">video</a><section><button aria-label="Share"><svg aria-label="Compartilhar"></svg></button></section></article>`;
function fixture(url,html,prefs={}) {
  const dom = new JSDOM(html,{url,runScripts:'outside-only'});
  const {window} = dom; const frames=[]; const messages=[]; const shadows=[]; let change;
  const original = window.Element.prototype.attachShadow;
  window.Element.prototype.attachShadow = function(options) { const shadow=original.call(this,options); shadows.push(shadow); return shadow; };
  window.requestAnimationFrame = callback => frames.push(callback);
  window.chrome = {runtime:{getURL:path=>'moz-extension://test/'+path,sendMessage:async message => { messages.push(message); return {ok:true,delivery:'bridge'}; }},storage:{local:{get(_keys,callback){callback(prefs);}},onChanged:{addListener(callback){change=callback;}}}};
  window.eval(helper); window.eval(script);
  const flush = async () => {
    for (let i=0;i<8;i++) { await new Promise(resolve => setImmediate(resolve)); const pending=frames.splice(0); pending.forEach(callback => callback()); }
    assert.equal(frames.length,0,'reconciliation must settle instead of observing its own mutations forever');
  };
  return {window,shadows,messages,flush,close:()=>window.close(),change:changes=>change(changes,'local')};
}
test('Facebook Reel buttons identify each card and strip tracking parameters',async()=>{
  const first='https://www.facebook.com/reel/1368202691917922/';
  const second='https://www.facebook.com/reel/1234567890123456/';
  const f=fixture('https://www.facebook.com/reels/',card(first+'?locale=nb_NO')+card(second));
  try {
    await f.flush();assert.equal(f.window.document.querySelectorAll('[data-sf-social-action="facebook"]').length,2);
    f.shadows[1].querySelector('button').click();await f.flush();assert.equal(f.messages[0].url,second);
    assert.equal(f.window.sfSocialMediaSource('https://m.facebook.com/watch/?v=1368202691917922&_rdr'),first);
    assert.equal(f.window.sfSocialMediaSource('https://facebook.com.evil.test/reel/1368202691917922/'),null);
    assert.equal(f.window.sfSocialMediaSource('https://www.facebook.com/profile.php?id=123456'),null);
    f.change({captureEnabled:{newValue:false}});await f.flush();assert.equal(f.window.document.querySelector('[data-sf-social-action]'),null);
  }finally{f.close();}
});
test('Facebook direct Reel follows navigation when there is only one visible player',async()=>{
  const f=fixture('https://www.facebook.com/reel/1368202691917922/', '<main><video></video><aside><div role="button" aria-label="Compartilhar"></div></aside></main>');
  try {
    await f.flush();assert.equal(f.shadows.length,1);
    f.window.history.pushState({},'', '/reel/1234567890123456/');
    f.shadows[0].querySelector('button').click();await f.flush();assert.equal(f.messages[0].url,'https://www.facebook.com/reel/1234567890123456/');
  }finally{f.close();}
});
test('Facebook shows a video overlay when its share controls cannot be recognized',async()=>{
  const url='https://www.facebook.com/reel/1368202691917922/';
  const f=fixture(url,'<main><div id="player"><video></video></div><div role="button" aria-label="Enviar para amigos"></div></main>');
  try {
    await f.flush();
    const host=f.window.document.querySelector('[data-sf-facebook-overlay]');
    assert.equal(host.parentElement.id,'player');
    assert.equal(host.parentElement.style.position,'relative');
    f.shadows[0].querySelector('button').click();await f.flush();assert.equal(f.messages[0].url,url);
    f.change({captureEnabled:{newValue:false}});await f.flush();
    assert.equal(f.window.document.querySelector('[data-sf-social-action]'),null);
    assert.equal(f.window.document.querySelector('#player').style.position,'');
  }finally{f.close();}
});
test('Reddit feed buttons send the permalink of each video post', async () => {
  const html = id => `<shreddit-post post-type="video" permalink="/r/test/comments/${id}/video/"><div slot="post-actions"></div></shreddit-post>`;
  const f = fixture('https://www.reddit.com/', html('abc123') + html('def456'));
  try {
    await f.flush();
    assert.equal(f.shadows.length, 2);
    f.shadows[1].querySelector('button').click();
    await f.flush();
    assert.equal(f.messages[0].url, 'https://www.reddit.com/comments/def456/');
    assert.equal(f.window.sfSocialMediaSource('https://reddit.com.evil.test/comments/abc123/'), null);
    assert.equal(f.window.sfSocialMediaSource('https://www.reddit.com/r/test/'), null);
  } finally { f.close(); }
});
test('Reddit uses the public video manifest beside share in the action shadow root',async()=>{
  const f=fixture('https://www.reddit.com/comments/1y3s259/', '<shreddit-post post-type="video" content-href="https://v.redd.it/97tokfai1f3i1" permalink="/comments/1y3s259/"></shreddit-post>');
  try {
    const post=f.window.document.querySelector('shreddit-post');
    const root=post.attachShadow({mode:'open'});
    root.innerHTML='<div id="actions"><shreddit-post-share-button></shreddit-post-share-button></div>';
    await f.flush();
    const host=root.querySelector('[data-sf-social-action]');
    assert.equal(host.parentElement.id,'actions');
    const action=f.shadows.find(shadow=>shadow.host===host);
    assert.equal(action.querySelector('button.quality').title,'Escolher qualidade no navegador');
    action.querySelector('button').click(); await f.flush();
    assert.equal(f.messages[0].url,'https://v.redd.it/97tokfai1f3i1/DASHPlaylist.mpd');
    assert.equal(f.window.sfSocialMediaSource('https://v.redd.it.evil.test/97tokfai1f3i1'),null);
    root.querySelector('shreddit-post-share-button').remove();
    await f.flush();
    assert.equal(root.querySelector('[data-sf-social-action]'),null);
  } finally { f.close(); }
});

test('validates social URL structure, strips tracking and refuses unsupported content', async () => {
  const f=fixture(instagram,card(instagram));
  try {
    await f.flush(); const parse=f.window.sfSocialMediaSource;
    assert.equal(parse(instagram+'?igsh=tracking'),instagram);
    assert.equal(parse('https://www.instagram.com/instagram/reel/ABC_123/'),instagram);
    assert.equal(parse(tiktok+'?list=not-a-playlist'),tiktok);
    assert.equal(parse('https://vm.tiktok.com/Short123/?tracking=1'),'https://vm.tiktok.com/Short123/');
    for(const url of ['https://instagram.com.evil.test/reel/a/','https://user@instagram.com/reel/a/','https://instagram.com:1234/reel/a/','http://instagram.com/reel/a/','https://instagram.com/stories/user/123/','https://instagram.com/user/','https://tiktok.com/@user/live','https://tiktok.com/@user/photo/1234567890123456789']) assert.equal(parse(url),null);
  } finally {f.close();}
});
test('each Instagram feed card sends its own video and reused cards use the current permalink', async () => {
  const second='https://www.instagram.com/reel/Second/';
  const f=fixture('https://www.instagram.com/',card(instagram)+card(second));
  try {
    await f.flush(); assert.equal(f.shadows.length,2);
    f.shadows[1].querySelector('button').click(); await f.flush(); assert.equal(f.messages[0].url,second);
    f.window.document.querySelectorAll('article a')[1].href='https://www.instagram.com/reel/Third/';
    await f.flush(); f.shadows[1].querySelector('button').click(); await f.flush();
    assert.equal(f.messages[1].url,'https://www.instagram.com/reel/Third/');
    f.window.eval(script); await f.flush(); assert.equal(f.window.document.querySelectorAll('[data-sf-social-action]').length,2);
    f.change({captureEnabled:{newValue:false}}); await f.flush(); assert.equal(f.window.document.querySelectorAll('[data-sf-social-action]').length,0);
    f.change({captureEnabled:{newValue:true},language:{newValue:'en-US'}}); await f.flush(); assert.equal(f.window.document.querySelectorAll('[data-sf-social-action]').length,2);
    assert.equal(f.shadows.at(-1).querySelector('button').textContent,'Download');
  } finally {f.close();}
});
test('TikTok inserts beside share and restores itself after the action column is replaced',async()=>{
  const html=`<article data-e2e="recommend-list-item-container"><video></video><a href="${tiktok}">Video</a><aside><button data-e2e="share-icon">Share</button></aside></article>`;
  const f=fixture(tiktok,html);
  try {
    await f.flush(); assert.equal(f.window.document.querySelector('[data-sf-social-action]').parentElement.tagName,'ASIDE');
    f.shadows[0].querySelector('button').click(); await f.flush(); assert.equal(f.messages[0].url,tiktok);
    f.window.document.body.innerHTML=html; await f.flush(); assert.equal(f.window.document.querySelectorAll('[data-sf-social-action]').length,1);
  }finally{f.close();}
});
test('Instagram does not add controls to image-only posts',async()=>{
  const photo='https://www.instagram.com/p/PHOTO123/';
  const f=fixture(photo,card(photo).replace('<video></video>','<img alt="photo">'));
  try{await f.flush();assert.equal(f.window.document.querySelector('[data-sf-social-action]'),null);}finally{f.close();}
});
test('Instagram supports desktop Reel actions without an article wrapper',async()=>{
  const html='<main><div><video></video><section><div><div role="button"><svg aria-label="Compartilhar"></svg></div></div></section></div></main>';
  const f=fixture(instagram,html);
  try {await f.flush();assert.equal(f.window.document.querySelectorAll('[data-sf-social-action]').length,1);f.shadows[0].querySelector('button').click();await f.flush();assert.equal(f.messages[0].url,instagram);} finally {f.close();}
});
test('Reel download is a separate icon action and never widens the share row',async()=>{
  const html=`<article><video></video><a href="${instagram}">Video</a><aside style="display:flex;flex-direction:column;align-items:center"><div id="like"><button><svg aria-label="Curtir"></svg></button></div><div id="share" style="margin-top:8px;margin-bottom:16px;padding-top:4px;padding-bottom:4px"><button><svg aria-label="Compartilhar"></svg></button></div><div id="save"><button><svg aria-label="Salvar"></svg></button></div></aside></article>`;
  const f=fixture(instagram,html);
  try {
    await f.flush();
    const host=f.window.document.querySelector('[data-sf-social-action]');
    assert.equal(host.parentElement.tagName,'ASIDE');
    assert.equal(host.style.alignSelf,'center');
    assert.equal(host.previousElementSibling.id,'share');
    assert.equal(host.style.marginTop,'8px');
    assert.equal(host.style.marginBottom,'16px');
    assert.equal(host.style.paddingTop,'4px');
    assert.equal(host.nextElementSibling.id,'save');
    assert.equal(f.window.document.querySelector('#share').children.length,1);
    assert.equal(f.shadows[0].querySelector('button').title,'Escolher formato no SFDownloader');
    assert.match(f.shadows[0].querySelector('style').textContent,/\.label\s*\{\s*display:none/);
  } finally {f.close();}
});


test('Reddit finds nested action roots and waits for a video to load there',async()=>{
  const f=fixture('https://www.reddit.com/r/SonicTheHedgehog/comments/1y4fl59/i_was_wondering_why_he_was_on_a_treadmill_and/', '<shreddit-post permalink="/r/SonicTheHedgehog/comments/1y4fl59/example/"><post-controls></post-controls></shreddit-post>');
  try {
    const root=f.window.document.querySelector('post-controls').attachShadow({mode:'open'});
    root.innerHTML='<div id="actions"><shreddit-post-share-button></shreddit-post-share-button></div>';
    await f.flush();assert.equal(root.querySelector('[data-sf-social-action]'),null);
    root.insertAdjacentHTML ? root.insertAdjacentHTML('afterbegin','<video></video>') : root.appendChild(f.window.document.createElement('video'));
    await f.flush();const host=root.querySelector('[data-sf-social-action="reddit"]');assert.ok(host);
    f.shadows.at(-1).querySelector('button').click();await f.flush();
    assert.equal(f.messages[0].url,'https://www.reddit.com/comments/1y4fl59/');
    await f.flush();assert.equal(root.querySelectorAll('[data-sf-social-action]').length,1);
  }finally{f.close();}
});


test('Twitter video buttons use each post permalink and skip image-only posts',async()=>{
  const tweet=(id,video)=>`<article data-testid="tweet"><a href="https://x.com/test/status/${id}"><time>Now</time></a>${video?'<div data-testid="videoPlayer"><video></video></div>':'<img/>'}<div role="group"><button>Share</button></div></article>`;
  const f=fixture('https://x.com/home',tweet('123456789012345',true)+tweet('123456789012346',true)+tweet('123456789012347',false));
  try {
    await f.flush();assert.equal(f.window.document.querySelectorAll('[data-sf-social-action="twitter"]').length,2);
    f.shadows[1].querySelector('button').click();await f.flush();
    assert.equal(f.messages[0].url,'https://x.com/i/web/status/123456789012346');
    const parse=f.window.sfSocialMediaSource;
    assert.equal(parse('https://twitter.com/test/status/123456789012345/video/1?s=20'),'https://x.com/i/web/status/123456789012345');
    for(const url of ['https://x.com.evil.test/test/status/123456789012345','https://x.com/test','https://user@x.com/test/status/123456789012345'])assert.equal(parse(url),null);
    f.change({captureEnabled:{newValue:false}});await f.flush();assert.equal(f.window.document.querySelector('[data-sf-social-action]'),null);
  }finally{f.close();}
});

test('X standalone post uses the page permalink and survives action bar redraws',async()=>{
 const f=fixture('https://x.com/test/status/123456789012345/video/1',
  '<article><div data-testid="videoPlayer"><div role="group"></div></div><div id="actions" role="group"><button data-testid="like"></button></div></article>');
 try{
  await f.flush();
  const row=f.window.document.querySelector('[data-testid=videoPlayer]');
  const selector='[data-sf-social-action="twitter"]';
  const host=row.querySelector(selector);
  assert.ok(host);
  assert.equal(f.shadows[0].querySelector("button.quality"),null);
  assert.equal(f.shadows[0].querySelector("button img").src,"moz-extension://test/icons/sf-logo.svg");
  row.innerHTML='<button data-testid="unlike"></button>';
  await f.flush();
  assert.equal(row.querySelector(selector),host);
  assert.equal(f.window.document.querySelectorAll(selector).length,1);
  f.shadows[0].querySelector('button').click();await f.flush();
  assert.equal(f.messages[0].url,'https://x.com/i/web/status/123456789012345');
 }finally{f.close();}
});
test('X resolves a lazy player and an unlabelled action row without borrowing another post URL',async()=>{
 const f=fixture('https://x.com/test/status/123456789012345',
  '<div data-testid="tweet"><a href="/example/status/123456789012346/analytics"></a><div id="player"></div><div id="row"><div><button data-testid="reply"></button></div><div><button data-testid="like"></button></div></div></div><article><video></video><div role="group"></div></article>');
 try{
  await f.flush();assert.equal(f.shadows.length,0);
  f.window.document.querySelector('#player').dataset.testid='videoPlayerContainer';
  await f.flush();
  assert.ok(f.window.document.querySelector('#player > [data-sf-social-action="twitter"]'));
  f.shadows[0].querySelector('button').click();await f.flush();
  assert.equal(f.messages[0].url,'https://x.com/i/web/status/123456789012346');
 }finally{f.close();}
});
