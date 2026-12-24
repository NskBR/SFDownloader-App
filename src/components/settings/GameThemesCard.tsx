import {Info} from "lucide-react";
import {currentThemeManifest,readThemeManifest,refreshThemeManifest} from "../../services/gameThemeManifest";
import {themeWallpapers,selectedWallpaper,remoteThemePresets} from "../../domain/themeWallpapers";
import {invoke} from "@tauri-apps/api/core";
import {useState,useRef,useEffect,useId} from "react";
import {Gamepad2,Check,RefreshCw,RotateCcw,Trash2,ChevronDown,ChevronUp,ChevronLeft,ChevronRight} from "../icons";
import type {GameTheme} from "../../domain/settings";
import {createGameTheme,gameThemePresets} from "../../domain/testThemePresets";
import {validateTestTheme,invalidateGameThemeImages} from "../../services/testThemes";
import {useTranslation} from "../../i18n";
import {reloadInstalledThemeCatalog,cachedThemeCatalog,loadThemeCatalog,markThemeDownloaded} from "../../services/themeCatalog";
interface Props {selected:GameTheme;wallpapers?:Record<string,string>;onSelect:(theme:GameTheme,wallpaperId?:string)=>void}
export function GameThemesCard({selected,onSelect,wallpapers={}}:Props){
 const {language}=useTranslation();const text=(pt:string,en:string)=>language==="pt-BR"?pt:en;
 const helpId=useId();
 const help=useRef<HTMLDivElement>(null);
 useEffect(()=>{
   const dismiss=()=>help.current?.hidePopover?.();
   window.addEventListener("scroll",dismiss,true);
   window.addEventListener("resize",dismiss);
   return ()=>{
     window.removeEventListener("scroll",dismiss,true);
     window.removeEventListener("resize",dismiss);
   };
 },[]);
 const showHelp=(trigger:HTMLElement)=>{
   const panel=help.current;
   if(!panel || panel.matches(":popover-open"))return;
   panel.showPopover();
   const rect=trigger.getBoundingClientRect();
   panel.style.left=Math.max(8,Math.min(rect.left-12,window.innerWidth-panel.offsetWidth-8))+"px";
   panel.style.top=(rect.bottom+panel.offsetHeight<window.innerHeight-8?rect.bottom-1:Math.max(8,rect.top-panel.offsetHeight+1))+"px";
 };
 const hideHelp=()=>help.current?.hidePopover?.();
 const [busy,setBusy]=useState<GameTheme|null>(null);const [error,setError]=useState<string|null>(null);
 const [installed,setInstalled]=useState<string[]>(()=>cachedThemeCatalog()??[]);
 const [cacheChecked,setCacheChecked]=useState(()=>cachedThemeCatalog()!==null);
 const [checking,setChecking]=useState(false),[notice,setNotice]=useState('');
 const [revision,catalogRevision]=useState(0);
 const catalog=[...gameThemePresets,...remoteThemePresets()];
 useEffect(()=>{let active=true;void readThemeManifest().then(()=>{if(active)catalogRevision(v=>v+1);});return()=>{active=false;};},[]);
 useEffect(()=>{
  if(!notice)return;
  const timer=window.setTimeout(()=>setNotice(""),5000);
  return ()=>window.clearTimeout(timer);
 },[notice]);
 const checkThemes=async()=>{
  if(locked.current||checking)return;locked.current=true;setChecking(true);setError(null);setNotice('');
  try{
   const previous=new Map(currentThemeManifest().map(entry=>[entry.id,entry.sha256]));
   const catalog=await refreshThemeManifest();
   const changed=catalog.filter(entry=>!entry.id.endsWith('-medium')&&!entry.id.endsWith('-compact')&&previous.get(entry.id)!==entry.sha256).length;
   setInstalled(await reloadInstalledThemeCatalog());catalogRevision(v=>v+1);
   for(const entry of catalog)if(previous.get(entry.id)!==entry.sha256)invalidateGameThemeImages(entry.id);
   setNotice(changed?text(`${changed} ${changed===1?"novidade":"novidades"} na galeria.`,`${changed} new or updated wallpapers.`):text('A galeria está atualizada.','The gallery is up to date.'));
  }catch(cause){setError(String(cause));}finally{setChecking(false);locked.current=false;}
 };
 const [expanded,setExpanded]=useState(false);
 const [visibleCount,setVisibleCount]=useState(4);
 const [choices,setChoices]=useState<Record<string,string>>({});
 const wallpaperFor=(id:Exclude<GameTheme,"none">,preview="")=>selectedWallpaper(id,choices[id]??wallpapers[id],preview);
 useEffect(()=>{
  if(!expanded){setVisibleCount(4);return;}
  // Spread first paint/texture uploads over small batches, rather than one burst.
  let count=4;let timer:number;
  const reveal=()=>{count=Math.min(catalog.length,count+2);setVisibleCount(count);if(count<catalog.length)timer=window.setTimeout(reveal,32);};
  timer=window.setTimeout(reveal,16);
  return()=>window.clearTimeout(timer);
 },[expanded,revision]);
 const toggleCatalog=()=>setExpanded(value=>!value);
 useEffect(()=>{let disposed=false;void loadThemeCatalog().then(value=>{if(!disposed)setInstalled(value);}).catch(()=>{}).finally(()=>{if(!disposed)setCacheChecked(true);});return()=>{disposed=true;};},[]);
 const [cooldown,setCooldown]=useState(0);const locked=useRef(false);
 useEffect(()=>{if(!cooldown)return;const timer=window.setTimeout(()=>{setCooldown(value=>value-1);if(cooldown===1)locked.current=false;},1000);return()=>window.clearTimeout(timer);},[cooldown]);
 const apply=async(id:GameTheme,requestedWallpaper?:string)=>{
  if(locked.current || id==="none" && id===selected)return;
  locked.current=true;setBusy(id);setError(null);
  try{
   if(id!=="none"){
    const wallpaper=selectedWallpaper(id,requestedWallpaper??wallpaperFor(id).id);
    await invoke("download_game_theme",{id:wallpaper.id});invalidateGameThemeImages(wallpaper.id);
    const theme=createGameTheme(id,wallpaper.id);await validateTestTheme(theme.css,theme.imageId);
    markThemeDownloaded(wallpaper.id,true);setInstalled(current=>[...new Set([...current,wallpaper.id])]);
    if(themeWallpapers(id).length>1)onSelect(id,wallpaper.id);else onSelect(id);
   }else onSelect(id);
   setCooldown(1);
  }
  catch(cause){setError(String(cause));locked.current=false;}finally{setBusy(null);}
 };
 const remove=async(id:Exclude<GameTheme,"none">)=>{
  if(locked.current)return;
  locked.current=true;setBusy(id);setError(null);
  try{
   const wallpaper=wallpaperFor(id);
   await invoke("delete_game_theme",{id:wallpaper.id});invalidateGameThemeImages(wallpaper.id);
   markThemeDownloaded(wallpaper.id,false);
   setInstalled(current=>current.filter(value=>value!==wallpaper.id));
   if(selected===id)onSelect("none");
  }catch(cause){setError(String(cause));}
  finally{locked.current=false;setBusy(null);}
 };
 const cycle=(id:Exclude<GameTheme,"none">,direction:number)=>{
  if(locked.current)return;
  const variants=themeWallpapers(id);const current=variants.findIndex(item=>item.id===wallpaperFor(id).id);
  const next=variants[(current+direction+variants.length)%variants.length];
  setChoices(value=>({...value,[id]:next.id}));
  if(selected===id)void apply(id,next.id);
 };
 return <section className="cfg-card game-themes-card">
  <div className="cfg-card-header game-themes-header"><div className="cfg-card-icon-box"><Gamepad2 size={18}/></div><div><div className="theme-help-heading">
    <h3 className="cfg-card-title">{text("Temas personalizados","Custom themes")}</h3>
    <div className="theme-help" onMouseEnter={e=>showHelp(e.currentTarget)}
      onMouseLeave={e=>{if(!e.currentTarget.matches(":focus-visible, :has(:focus-visible)"))hideHelp();}}
      onFocus={e=>showHelp(e.currentTarget)}
      onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))hideHelp();}}
      onKeyDown={e=>{if(e.key==="Escape"){e.stopPropagation();e.currentTarget.querySelector("button")?.focus();hideHelp();}}}>
      <button className="theme-help-trigger" type="button" aria-label={text("Sobre temas personalizados","About custom themes")}
        aria-describedby={helpId} onClick={e=>showHelp(e.currentTarget)}><Info size={16}/></button>
      <div {...{popover:"manual"}} ref={help} id={helpId} className="theme-help-panel" role="group" aria-label={text("Informações","Information")}>
  <p className="game-themes-resource-note">{text("Temas com imagens e transparência podem aumentar o uso de memória RAM e GPU, principalmente com várias janelas abertas. Para menor consumo, use o tema padrão.","Themes with images and transparency may increase RAM and GPU memory usage, especially with multiple windows open. For lower resource usage, use the default theme.")}</p>
  <p className="game-themes-community">{text("A comunidade também pode criar wallpapers e temas.","The community can create wallpapers and themes too.")}<button type="button" onClick={()=>void invoke("open_url",{url:"https://github.com/NskBR/SFDownloader-App/blob/main/docs/custom-themes.md"}).catch(cause=>setError(String(cause)))}>{text("Como contribuir","How to contribute")}</button></p>
      </div>
    </div>
  </div>
    <p className="cfg-card-subtitle gallery-subtitle">
      <span style={{visibility:cooldown>0||notice||checking?"hidden":"visible"}}>{text("Baixe uma vez e aplique. Disponível offline após baixar.","Download once and apply. Available offline after downloading.")}</span>
      {(cooldown>0||notice||checking)&&<span role="status">{cooldown>0?text("Aguarde 1s para trocar o tema.","Wait 1s before switching themes."):checking?text("Consultando…","Checking…"):notice}</span>}
    </p></div><button type="button" className="cfg-btn-import-font game-themes-check" disabled={busy!==null||checking||cooldown>0} onClick={()=>void checkThemes()}><RefreshCw size={14} className={checking?'theme-check-spinning':''}/>{text('Consultar novos temas','Check for new themes')}</button>{selected!=="none"&&<button type="button" className="cfg-btn-import-font" disabled={busy!==null||checking||cooldown>0} onClick={()=>void apply("none")}><RotateCcw size={14}/>{text("Desativar tema personalizado","Disable custom theme")}</button>}</div>
  <div className="game-themes-grid" id="game-themes-list" aria-busy={expanded&&visibleCount<catalog.length}>{catalog.map((theme,index)=>{const wallpaper=wallpaperFor(theme.id,theme.image);const variants=themeWallpapers(theme.id,theme.image);return <div className="game-theme-entry" key={theme.id} hidden={index>=(expanded?visibleCount:4)}><button type="button" className={`game-theme-tile ${selected===theme.id?"is-selected":""}`}
   aria-label={`${text("Aplicar","Apply")} ${theme.id==="cs2"?"CS2":theme.name}`} aria-pressed={selected===theme.id} disabled={busy!==null||checking||cooldown>0}
   title={language==="pt-BR"?theme.pt:theme.en} onClick={()=>void apply(theme.id)}>
   <span className="game-theme-preview"><img src={wallpaper.image} alt="" draggable={false} loading="lazy" decoding="async" width={360} height={204}/>{selected===theme.id&&<span className="game-theme-check"><Check size={13}/></span>}</span>
   <strong>{theme.name}</strong><span className="game-theme-state">{busy===theme.id?installed.includes(wallpaper.id)?text("Aplicando…","Applying…"):text("Baixando…","Downloading…"):!cacheChecked?text("Verificando…","Checking…"):installed.includes(wallpaper.id)?selected===theme.id?text("Baixado · Atual","Downloaded · Current"):text("Baixado · Aplicar","Downloaded · Apply"):text("Não baixado · Clique para baixar","Not downloaded · Click to download")}</span>
  </button>{installed.includes(wallpaper.id)&&<button type="button" className="game-theme-delete" aria-label={`${text("Apagar tema","Delete theme")} ${theme.name}`} title={text("Apagar tema baixado","Delete downloaded theme")} disabled={busy!==null||checking||cooldown>0} onClick={()=>void remove(theme.id)}><Trash2 size={13}/></button>}{variants.length>1&&<div className="theme-wallpaper-controls"><button type="button" aria-label={`${text("Wallpaper anterior","Previous wallpaper")} ${theme.name}`} disabled={busy!==null||checking||cooldown>0} onClick={()=>cycle(theme.id,-1)}><ChevronLeft size={15}/></button><span>{variants.findIndex(item=>item.id===wallpaper.id)+1}/{variants.length}</span><button type="button" aria-label={`${text("Próximo wallpaper","Next wallpaper")} ${theme.name}`} disabled={busy!==null||checking||cooldown>0} onClick={()=>cycle(theme.id,1)}><ChevronRight size={15}/></button></div>}</div>})}</div>
  <button type="button" className="game-themes-expand cfg-btn-import-font" aria-expanded={expanded} aria-controls="game-themes-list" onClick={toggleCatalog}>{expanded?<ChevronUp size={14}/>:<ChevronDown size={14}/>} {expanded?text("Mostrar menos temas","Show fewer themes"):text("Mostrar todos os temas","Show all themes")}</button>

  {error&&<p role="alert" className="test-themes-error game-themes-error">{error}</p>}
 </section>;
}
