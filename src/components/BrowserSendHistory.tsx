import { visibleInterval } from "../services/visibleInterval";
import {BrowserLogo} from "./BrowserLogo";
import {invoke} from "@tauri-apps/api/core";
import {useEffect, useState} from "react";
import "./BrowserSendHistory.css";

type Send = { peer:string; browser:string; name:string; source:string; sent:number; total:number };
const date = (s:number) => new Date(s*1000).toLocaleString([], {dateStyle:"short", timeStyle:"short"});

export function BrowserSendHistory() {
  const [rows,setRows] = useState<Send[]>();
  const [selected,select] = useState("");
  const [failed,setFailed] = useState(false);
  useEffect(()=>{
    let active=true;
    async function refresh(){
      try {
        const data=await invoke<Send[]>("browser_send_history");
        if(active){setRows(data);setFailed(false);}
      } catch {if(active)setFailed(true);}
    }
    const stop=visibleInterval(refresh,10000);
    return ()=>{active=false;stop();};
  },[]);
  if(failed)return <p role="alert">Não foi possível ler os envios. Tentando novamente…</p>;
  if(!rows)return <p role="status">Consultando envios…</p>;
  if(!rows.length)return <p>Nenhum envio registrado. Os próximos envios das extensões 0.4.6 ou superiores aparecerão aqui.</p>;
  const peers=new Map<string,Send>();
  for(const row of rows) if(!peers.has(row.peer)) peers.set(row.peer,row);
  const current=peers.get(selected) ?? rows[0];
  const total=[...peers.values()].reduce((sum,item)=>sum+item.total,0);
  return <section className="send-history">
    <strong>{total} {total===1?"envio recebido":"envios recebidos"}</strong>
    <div className="send-peers">{[...peers.values()].map(item=>
      <button key={item.peer} type="button" aria-pressed={current.peer===item.peer} onClick={()=>select(item.peer)}>
        <BrowserLogo name={item.browser} size={20}/><span>{item.browser} · {item.peer.split(":").pop()?.slice(0,8)}<small>{date(item.sent)}</small></span>
        <b>{item.total}</b>
      </button>)}</div>
    <small>{current.total>100?"100 mais recentes":"Mais recentes"} · {current.browser}</small>
    <ol>{rows.filter(row=>row.peer===current.peer).map((row,i)=>
      <li key={i}><span><strong title={row.name}>{row.name}</strong><small>{row.source}</small></span>
        <time>{date(row.sent)}</time></li>)}</ol>
  </section>;
}
