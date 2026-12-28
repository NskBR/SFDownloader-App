import { visibleInterval } from "../services/visibleInterval";
import {useEffect,useMemo,useState,useRef} from "react";
import type {DownloadTask} from "../domain/download";
import {chartSeries,readSpeedMonth,listSpeedMonths,speedMonth,comparisonSpeedSamples,averageProgressSpeeds,groupSpeedSeries,type ProgressSpeedPoint,type SpeedSeries} from "../services/speedHistory";
import {ChevronLeft,ChevronRight} from "./icons";
const speed=(n:number)=>n<1024?Math.round(n)+" B/s":n>=1048576?`${(n/1048576).toFixed(1)} MB/s`:`${Math.round(n/1024)} KB/s`;
const color=(i:number)=>["#37b9ca","#a190ef","#f08086","#54bb91","#6c9ff5","#dd83bf"][i]??`hsl(${i*137.5%360} 58% 60%)`;
const label=(month:string)=>new Date(Number(month.slice(0,4)),Number(month.slice(5))-1,1).toLocaleDateString(undefined,{month:'long',year:'numeric'});
export function DownloadSpeedChart({tasks}:{tasks:DownloadTask[]}){
 const [month,setMonth]=useState(speedMonth),[months,setMonths]=useState<string[]>([]),[rows,setRows]=useState<SpeedSeries[]>([]),[hidden,setHidden]=useState<string[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState('');
 useEffect(()=>{
  let active=true,busy=false;setLoading(true);setError('');setHidden([]);
  const refresh=async()=>{if(busy)return;busy=true;try{const [data,available]=await Promise.all([readSpeedMonth(month),listSpeedMonths()]);if(active){setRows(data);setMonths([...new Set([speedMonth(),...available])].sort().reverse());setError('');}}catch{if(active)setError('Não foi possível carregar o histórico mensal de velocidade.');}finally{busy=false;if(active)setLoading(false);}};
  const stop=month===speedMonth()?visibleInterval(refresh,5000):undefined;
  if(!stop)void refresh();
  return()=>{active=false;stop?.();};
 },[month]);
 const picker=useRef<HTMLDialogElement>(null);
 const [query,setQuery]=useState("");
 const [excluded,setExcluded]=useState(new Set<string>());
 const [focusId,setFocusId]=useState<string|null>(null);
 const [cursor,setCursor]=useState<number|null>(null);
 const [grouped,setGrouped]=useState(true);
 const taskMetadata=useMemo(()=>new Map(tasks.map(task=>[task.id,task])),[tasks]);
 // One mean per transfer in each 5% band, so long downloads do not dominate.
 const series=useMemo(()=>rows.map(row=>chartSeries(row,month,taskMetadata.get(row.id))),[rows,month,taskMetadata]);
 const bands=useMemo(()=>series.map(row=>({...row,points:row.points.map(point=>
   point.progress===undefined || point.progress<0 || point.progress>100 ? point :
   {...point,progress:point.progress===100?100:Math.min(95,Math.round(point.progress/5)*5)}
 )})),[series]);
 const omitted=useMemo(()=>new Set(hidden),[hidden]);
 const displayCurves=useMemo(()=>groupSpeedSeries((grouped?bands:series).filter(row=>!omitted.has(row.id)),taskMetadata,grouped),[bands,series,taskMetadata,grouped,omitted]);
 const curves=useMemo(()=>bands.map(row=>({...row,points:comparisonSpeedSamples(row.points)})).filter(row=>row.points.length),[bands]);
 const included=useMemo(()=>curves.filter(row=>!omitted.has(row.id)),[curves,omitted]);
 const average=useMemo(()=>averageProgressSpeeds(included.map(row=>row.points)),[included]);
 const visible=displayCurves;
 const focusIndex=visible.findIndex(row=>row.id===focusId);
 const focused=visible[focusIndex];
 const points=focused?.points??average;
 const markerColor=focused?color(focusIndex):"#d8ad52";
 useEffect(()=>{setFocusId(null);setCursor(null);},[month,grouped]);
 useEffect(()=>{if(!focused && focusId!==null)setFocusId(null);},[focused,focusId]);
 const downloads=useMemo(()=>{
  const peaks=new Map(rows.map(row=>[row.id,row.points.reduce((n,p)=>Math.max(n,p.speed),0)]));
  return curves.map(row=>({
   id:row.id,name:row.fileName||taskMetadata.get(row.id)?.fileName||"Download "+row.id.slice(0,8),
   peak:peaks.get(row.id)??0
  }));
 },[curves,rows,taskMetadata]);
 const results=downloads.filter(row=>row.name.toLowerCase().includes(query.trim().toLowerCase()));
 const count=downloads.filter(row=>!excluded.has(row.id)).length;
 const current=cursor===null ? (focused?points[points.length-1]:undefined) : points[cursor];
 const markers=useMemo(()=>points.filter((p,i)=>!focused||grouped||i===0||i===points.length-1||
   p.segment!==points[i-1].segment||Math.floor(p.progress/5)!==Math.floor(points[i-1].progress/5)),[points,focused,grouped]);
 const max=useMemo(()=>visible.reduce((m,row)=>row.points.reduce((v,p)=>Math.max(v,p.speed),m),
   Math.max(1,...average.map(p=>p.speed))),[visible,average]);
 const x=(progress:number)=>72+progress/100*708;
 const y=(value:number)=>180-value/max*155;
 // Keep markers on the curve and never connect a pause or a missing band.
 const path=(samples:ProgressSpeedPoint[],binned=true)=>{
  let result="";
  samples.forEach((point,i)=>{
   const previous=samples[i-1];
   const px=x(point.progress),py=y(point.speed);
   if(!previous || (binned?point.progress-previous.progress>5:point.segment!==previous.segment)){
    result+="M"+px+","+py+"h0.01 ";
   }else{
    const mid=(x(previous.progress)+px)/2;
    result+="C"+mid+","+y(previous.speed)+" "+mid+","+py+" "+px+","+py+" ";
   }
  });
  return result;
 };
 const options=[...new Set([month,speedMonth(),...months])].sort().reverse();const selected=options.indexOf(month);

 return <article className="insight-speed speed-report">
  <header>
    <div><h3>Velocidade por progresso</h3><p>{included.length} de {curves.length} downloads com medições</p></div>
    <div className="speed-month-controls">
      <button aria-label="Mês anterior com registros" disabled={selected>=options.length-1} onClick={()=>setMonth(options[selected+1])}><ChevronLeft size={16}/></button>
      <select aria-label="Mês do gráfico de velocidade" value={month} onChange={e=>setMonth(e.target.value)}>{options.map(m=><option key={m} value={m}>{label(m)}</option>)}</select>
      <button aria-label="Mês seguinte com registros" disabled={selected<=0} onClick={()=>setMonth(options[selected-1])}><ChevronRight size={16}/></button>
    </div>
  </header>
  {loading?<p role="status">Carregando velocidades…</p>:error?<p role="alert">{error}</p>:curves.length?<>

  <div className="speed-tools">
    <div className="insight-switch" role="group" aria-label="Agrupar curvas">
      <button aria-pressed={grouped} onClick={()=>setGrouped(true)}>Por tipo</button>
      <button aria-pressed={!grouped} onClick={()=>setGrouped(false)}>Por download</button>
    </div>
    <button className="speed-filter" onClick={()=>{setExcluded(new Set(hidden));setQuery("");picker.current?.showModal();picker.current?.querySelector("input")?.focus();}}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M3 7h8m4 0h6M3 17h3m4 0h11"/><circle cx="13" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg>
      Selecionar downloads
    </button>
  </div>
  <div className="speed-key" role="group" aria-label="Curva de velocidade em destaque">
    <button type="button" aria-pressed={!focused} onClick={()=>{setFocusId(null);setCursor(null);}}>
      <i style={{background:"#d8ad52"}}/>Média da seleção
    </button>
    {visible.map((row,i)=><button type="button" data-tooltip={row.label} key={row.id}
      aria-pressed={focused===row} onClick={()=>{setFocusId(row.id);setCursor(null);}}>
      <i style={{background:color(i)}}/>{row.label}
    </button>)}
  </div>
  <svg viewBox="0 0 800 210" role="img" aria-label="Velocidade por progresso de 0 a 100 por cento, com média em dourado"
    onPointerMove={event=>{
      const matrix=event.currentTarget.getScreenCTM();
      if(!matrix||!points.length)return;
      const px=(event.clientX-matrix.e)/matrix.a;
      let nearest=0;
      for(let i=1;i<points.length;i++){
        if(Math.abs(x(points[i].progress)-px)<=Math.abs(x(points[nearest].progress)-px))nearest=i;
      }
      setCursor(nearest);
    }} onPointerLeave={()=>setCursor(null)}>
    {[0,.25,.5,.75,1].map(n=><g key={n}><line x1="72" x2="780" y1={y(n*max)} y2={y(n*max)} stroke="var(--line)" strokeDasharray={n?"4 5":"none"}/><text x="64" textAnchor="end" y={y(n*max)+4} fill="var(--text-2)">{speed(n*max)}</text></g>)}
    {visible.map((row,i)=>row===focused?null:<g key={row.id} aria-label={row.label}>
      <path d={path(row.points,grouped)} fill="none" strokeLinecap="round" stroke={color(i)} strokeWidth="2" opacity={focused?.22:visible.length>12?.38:.85}/>
    </g>)}
    <path d={path(average)} strokeLinecap="round" fill="none" stroke="#d8ad52" strokeWidth="2.8" opacity={focused?.55:1}/>
    {focused&&<path d={path(points,grouped)} aria-label={focused.label} fill="none" stroke={markerColor} strokeWidth="2.8" strokeLinecap="round"/>}
    {markers.map((p,i)=><circle key={i} cx={x(p.progress)} cy={y(p.speed)} r="3" fill={markerColor} stroke="var(--surface)"/>)}
    {current&&<g pointerEvents="none"><line x1={x(current.progress)} x2={x(current.progress)} y1="20" y2="180" stroke={markerColor} strokeDasharray="3 5"/>
      <circle cx={x(current.progress)} cy={y(current.speed)} r="5" fill={markerColor} stroke="var(--surface)"/>
      <g transform={`translate(${Math.max(72,Math.min(614,x(current.progress)-83))},${current.speed>max*.5?136:25})`}>
        <rect width="166" height="32" rx="7" fill="var(--panel)" stroke="var(--line)"/>
        <text x="83" y="21" textAnchor="middle" fill="var(--text)">{current.progress}% · {speed(current.speed)}</text>
      </g></g>}
    {[0,25,50,75,100].map(percent=><text key={percent} x={x(percent)} y="202" textAnchor="middle" fill="var(--text-2)">{percent}%</text>)}
  </svg>
  <p className="speed-chart-note">Média a cada 5% de progresso, com peso igual por download. Trechos entre amostras e a velocidade no fim podem ser estimados.</p>
  <dialog className="speed-picker" ref={picker} aria-label="Selecionar downloads" onClick={e=>{if(e.target===e.currentTarget)picker.current?.close();}}>
   <div>
    <header><h3>Selecionar downloads</h3><button aria-label="Fechar" onClick={()=>picker.current?.close()}>×</button></header>
    <p>As curvas e a média usam apenas os downloads selecionados.</p>
    <input type="search" aria-label="Buscar downloads" placeholder="Buscar por nome ou extensão" value={query} onChange={e=>setQuery(e.target.value)}/>
    <div className="speed-bulk"><span>{count} de {downloads.length} selecionados</span>
     <button onClick={()=>setExcluded(prev=>{const next=new Set(prev);results.forEach(r=>next.delete(r.id));return next;})}>{query?"Marcar resultados":"Marcar todos"}</button>
     <button onClick={()=>setExcluded(prev=>new Set([...prev,...results.map(r=>r.id)]))}>Desmarcar</button>
    </div>
    <div className="speed-files">{!results.length&&<p>Nenhum download encontrado.</p>}
     {results.map(row=><label key={row.id}>
       <input type="checkbox" checked={!excluded.has(row.id)} onChange={()=>setExcluded(prev=>{
        const next=new Set(prev);if(next.has(row.id))next.delete(row.id);else next.add(row.id);return next;
       })}/>
       <span title={row.name}>{row.name}</span><small>Pico {speed(row.peak)}</small>
     </label>)}
    </div>
    <footer><button onClick={()=>picker.current?.close()}>Cancelar</button>
     <button disabled={!count} onClick={()=>{setHidden([...excluded]);picker.current?.close();}}>Aplicar seleção</button></footer>
   </div>
  </dialog>
  </>:<div className="speed-chart-empty"><strong>Sem medições de progresso neste mês.</strong><p>Escolha outro mês ou aguarde um download com tamanho conhecido.</p></div>}
 </article>;
}
