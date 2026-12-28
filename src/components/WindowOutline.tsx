import {roundedOutlinePath} from "../domain/windowOutlineGeometry";
import {rgbVector,rgbShift} from "../domain/rgbTheme";
import {useEffect,useRef,useState} from "react";
import {normalizeWindowBorder} from "../domain/windowBorder";
export function WindowOutline(){
 const ref=useRef<SVGSVGElement>(null);
 const [geometry,setGeometry]=useState({width:1,height:1,path:'',radius:0,polygon:false});
 const [mode,setMode]=useState('');
 const [rgb,setRgb]=useState(normalizeWindowBorder(undefined).rgb);
 useEffect(()=>{
  const frame=ref.current?.parentElement;if(!frame)return;
  const refresh=()=>{
   const style=getComputedStyle(frame),rect=frame.getBoundingClientRect();
   const clip=style.clipPath;const points=clip.startsWith('polygon(')?clip.slice(8,-1).split(','):[];
   const coordinate=(raw:string,size:number)=>{const v=raw.trim();if(v.startsWith('calc(')){const m=/([\d.]+)%\s*([-+])\s*([\d.]+)px/.exec(v);if(m)return size*Number(m[1])/100+(m[2]==='-'?-1:1)*Number(m[3]);}return v.endsWith('%')?size*parseFloat(v)/100:parseFloat(v)||0;};
   const path=points.map((point,i)=>{const values=point.trim().match(/calc\([^)]*\)|[^\s]+/g)||[];return `${i?'L':'M'}${coordinate(values[0]||'0',rect.width)} ${coordinate(values[1]||'0',rect.height)}`;}).join(' ')+' Z';
   const readRadius=(raw:string)=>{const parts=raw.trim().split(/\s+/);const resolve=(part:string,size:number)=>part.endsWith('%')?parseFloat(part)*size/100:parseFloat(part)||0;return [resolve(parts[0],rect.width),resolve(parts[1]||parts[0],rect.height)];};
   let radii=[style.borderTopLeftRadius,style.borderTopRightRadius,style.borderBottomRightRadius,style.borderBottomLeftRadius].map(readRadius);
   const round=/round\s+([^)]*)/.exec(clip);
   if(round){const entries=round[1].trim().split(/\s+/);const values=entries.length===1?[entries[0],entries[0],entries[0],entries[0]]:entries.length===2?[entries[0],entries[1],entries[0],entries[1]]:entries.length===3?[entries[0],entries[1],entries[2],entries[1]]:entries;radii=values.slice(0,4).map(readRadius);}
   const outline=points.length?path:roundedOutlinePath(rect.width,rect.height,radii);
   setGeometry(previous => previous.width===rect.width && previous.height===rect.height && previous.path===outline
     ? previous : {width:rect.width,height:rect.height,path:outline,radius:0,polygon:true});
   const root=document.documentElement;
   setMode(`${root.dataset.windowBorder}-${root.dataset.interfaceMotion}`);
   try {const next=JSON.parse(root.dataset.windowBorderRgb||'{}');setRgb(current=>JSON.stringify(current)===JSON.stringify(next)?current:next);}catch{}
  };
  refresh();const resize=new ResizeObserver(refresh);resize.observe(frame);
  const changes=new MutationObserver(refresh);changes.observe(document.documentElement,{
    attributes:true,
    // Root style changes every RGB frame. Shape and radius changes are signalled by applyWindowBorder.
    attributeFilter:['class','data-window-shape','data-window-border','data-window-border-rgb','data-window-maximized','data-interface-motion','data-theme','data-interface-style','data-test-theme','data-game-theme']
  });changes.observe(frame,{attributes:true,attributeFilter:['class','style']});
  return()=>{resize.disconnect();changes.disconnect();};
 },[]);
 const config=normalizeWindowBorder({rgb}).rgb;
 const delta=rgbVector(config.angle,geometry.width,geometry.height);
 const x=(geometry.width-delta.x)/2, y=(geometry.height-delta.y)/2;
 useEffect(()=>{
  const gradient=ref.current?.querySelector("linearGradient");
  if(!gradient)return;
  const moving=mode==="rgb-true" && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  let id=0;
  const paint=(time:number)=>{
    const shift=moving ? rgbShift(config,time) : 0;
    gradient.setAttribute("gradientTransform",`translate(${delta.x*shift} ${delta.y*shift})`);
    if(moving && !document.hidden)id=requestAnimationFrame(paint);
  };
  paint(performance.now());
  const sync=()=>{cancelAnimationFrame(id);if(!document.hidden)paint(performance.now());};
  if(moving)document.addEventListener("visibilitychange",sync);
  return()=>{cancelAnimationFrame(id);document.removeEventListener("visibilitychange",sync);};
 },[rgb,mode,delta.x,delta.y]);
 return <svg ref={ref} className="app-window-outline" viewBox={`0 0 ${geometry.width} ${geometry.height}`} aria-hidden="true">
   <defs><linearGradient id="window-outline-spectrum" gradientUnits="userSpaceOnUse" spreadMethod="repeat"
     x1={x} y1={y} x2={x+delta.x} y2={y+delta.y}>
     {[...config.colors,config.colors[0]].map((color,i)=><stop key={i} offset={i/config.colors.length} stopColor={color}/>)}
   </linearGradient></defs>{geometry.polygon?<path d={geometry.path}/>:<rect x="0" y="0" width={geometry.width} height={geometry.height} rx={geometry.radius}/>}</svg>;
}
