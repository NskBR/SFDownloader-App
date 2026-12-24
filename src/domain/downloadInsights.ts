import type {DownloadTask} from "./download";
export function downloadInsights(tasks:DownloadTask[],days:number,now=new Date()) {
 const today=new Date(now.getFullYear(),now.getMonth(),now.getDate());
 const key=(d:Date)=>`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
 const daily=Array.from({length:days},(_,i)=>{const date=new Date(today);date.setDate(date.getDate()-days+1+i);return {date,count:0,bytes:0};});
 const index=new Map(daily.map(row=>[key(row.date),row]));
 type Row={name:string;count:number;bytes:number};
 const types=new Map<string,Row>(),hosts=new Map<string,Row>();
 const add=(map:Map<string,Row>,name:string,bytes:number)=>{
   const item=map.get(name)??{name,count:0,bytes:0};
   item.count++;item.bytes+=bytes;map.set(name,item);
 };
 let completed=0,active=0,paused=0,failed=0,cancelled=0,queued=0;
 for(const task of tasks){
  if(task.status==='completed'){
   completed++;const date=task.completedAt?new Date(task.completedAt):null;
   if(!date) continue;
   const row=index.get(key(date));
   if(!row) continue;
   const bytes=Number.isFinite(task.totalDownloaded)?Math.max(0,task.totalDownloaded):0;
   row.count++;
   row.bytes+=bytes;
   const ext=task.downloadType==="torrent"?"Torrent":(task.extension||task.fileName.match(/\.([^.]+)$/)?.[1]||"").replace(/^\./,"").toUpperCase()||"Sem extensão";
   add(types,ext,bytes);
   let host="Outras origens";
   try {
     const url=new URL(task.originalUrl);
     host=url.protocol==="magnet:"?"BitTorrent":url.hostname.replace(/^www\./,"")||host;
   } catch { /* Local files have no URL. */ }
   add(hosts,task.downloadType==="torrent"?"BitTorrent":host,bytes);
  }else if(task.status==='paused')paused++;else if(task.status==='failed')failed++;else if(task.status==='cancelled')cancelled++;else if(task.status==='pending')queued++;else active++;
 }
 const ranked=(map:Map<string,Row>)=>Array.from(map.values(),({name,count,bytes})=>({name,count,bytes})).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name));
 return {daily,types:ranked(types),hosts:ranked(hosts),completed,active,paused,failed,cancelled,queued};
}
