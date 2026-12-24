import {useMemo,useState} from "react";
import type {DownloadTask} from "../domain/download";
import {downloadInsights} from "../domain/downloadInsights";
import {Activity,Globe,Files,Inbox} from "./icons";
export function MetricsInsights({tasks,loading,error,formatBytes}:{tasks:DownloadTask[];loading:boolean;error:boolean;formatBytes:(n:number)=>string}){
 const [days,setDays]=useState(14),[unit,setUnit]=useState<'count'|'bytes'>('count'),[selected,setSelected]=useState<number|null>(null);
 const data=useMemo(()=>downloadInsights(tasks,days),[tasks,days]);
 const max=Math.max(1,...data.daily.map(d=>unit==='count'?d.count:d.bytes));
 const periodCount=data.daily.reduce((n,d)=>n+d.count,0),periodBytes=data.daily.reduce((n,d)=>n+d.bytes,0);
 const dateText=(date:Date)=>date.toLocaleDateString(undefined,{day:'2-digit',month:'2-digit'});
 const total=unit==="count"?periodCount:periodBytes;
 const format=(n:number)=>unit==="count"?n.toLocaleString():formatBytes(n);
 const peak=data.daily.reduce((best,d)=>d[unit]>best[unit]?d:best);
 const rank=(values:typeof data.types)=>{
   const rows=[...values].sort((a,b)=>b[unit]-a[unit]).slice(0,5);
   if(!total) return <p className="insight-empty">Sem dados neste período.</p>;
   return <div className="insight-rank">{rows.map(row=>{
     const amount=unit==="bytes"?row.bytes:row.count;
     if(!Number.isFinite(amount)||!Number.isFinite(total)) return null;
     const share=amount/total*100;
     return <div key={row.name}><span title={row.name}>{row.name}</span>
       <b>{format(amount)} · {share>0 && share<1?"<1":Math.round(share)}%</b>
       <i style={{width:share+"%"}}/></div>;
   })}</div>;
 };
 return <section className="metrics-history-insights" aria-label="Análise do histórico">
 {loading?<p role="status">Consultando histórico…</p>:error?<p role="alert">Não foi possível consultar o histórico.</p>:<>
 <article className="insight-activity"><header><div><Activity size={17}/><h3>Atividade recente</h3></div><div className="insight-switch" role="group" aria-label="Período do gráfico">{[7,14,30].map(n=><button key={n} aria-pressed={days===n} onClick={()=>{setDays(n);setSelected(null);}}>{n} dias</button>)}</div></header><div className="insight-activity-summary"><strong>{format(total)}<span>{unit==="count"?"concluídos":"baixados"}</span></strong>
 <b>{unit==="count"?formatBytes(periodBytes):periodCount+" downloads"}</b><div className="insight-switch" role="group" aria-label="Medida do gráfico"><button aria-pressed={unit==='count'} onClick={()=>setUnit('count')}>Downloads</button><button aria-pressed={unit==='bytes'} onClick={()=>setUnit('bytes')}>Volume</button></div></div>
 <div className="activity-plot">
 <div className="activity-scale" aria-hidden="true"><span>{format(max)}</span><span>0</span></div>
 <div className="insight-bars" role="group" aria-label="Downloads concluídos por dia">{data.daily.map((day,i)=>{const value=unit==='count'?day.count:day.bytes;const label=`${dateText(day.date)}: ${day.count} downloads, ${formatBytes(day.bytes)}`;return <button key={i} title={label} aria-label={label} aria-pressed={selected===i} onMouseEnter={()=>setSelected(i)} onFocus={()=>setSelected(i)} onClick={()=>setSelected(i)}><i style={{height:`${Math.max(value?3:0,value/max*100)}%`}}/></button>;})}</div></div><div className="insight-axis"><span>{dateText(data.daily[0].date)}</span><p aria-live="polite">{selected===null?(total?"Pico em "+dateText(peak.date)+" · "+format(peak[unit])+(unit==="count"?" downloads":""):"Sem atividade neste período"):`${dateText(data.daily[selected].date)} · ${data.daily[selected].count} concluídos · ${formatBytes(data.daily[selected].bytes)}`}</p><span>Hoje</span></div>
 </article>
 <div className="insight-breakdowns"><article><header><div><Files size={17}/><h3>Tipos mais baixados</h3></div><small>Últimos {days} dias · {unit==='count'?'downloads':'volume'}</small></header>{rank(data.types)}</article><article><header><div><Globe size={17}/><h3>Principais origens</h3></div><small>Últimos {days} dias · {unit==='count'?'downloads':'volume'}</small></header>{rank(data.hosts)}</article></div>

 <article className="insight-queue"><header><div><Inbox size={17}/><h3>Estado atual da biblioteca</h3></div><small>Todos os {tasks.length} registros salvos</small></header>
 <div>{[["Concluídos",data.completed],["Em andamento",data.active],["Na fila",data.queued],["Pausados",data.paused],["Falhos",data.failed],["Cancelados",data.cancelled]].map(([label,value])=><span key={label}><b>{value}</b>{label}</span>)}</div></article>
 </>}
 </section>;
}
