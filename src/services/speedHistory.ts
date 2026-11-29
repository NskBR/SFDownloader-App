import type {DownloadProgress} from "../domain/download";
export interface SpeedSample {time:number;speed:number;progress?:number}
export interface SpeedSeries {id:string;points:SpeedSample[];fileName?:string;downloadType?:string}
interface StoredSeries extends SpeedSeries {key:string;month:string}
let queued=new Map<string,StoredSeries>();
const lastSample=new Map<string,number>();
let database:Promise<IDBDatabase>|null=null;
let writing:Promise<void>|null=null;
export const speedMonth=(time=Date.now())=>{const d=new Date(time);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;};
function db(){return database??=new Promise<IDBDatabase>((resolve,reject)=>{
 if(typeof indexedDB==='undefined'){reject(new Error('Armazenamento mensal indisponível.'));return;}
 const request=indexedDB.open('sf-downloader-speed-monthly',1);
 request.onupgradeneeded=()=>{const store=request.result.createObjectStore('series',{keyPath:'key'});store.createIndex('month','month');};
 request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
}).catch(error=>{database=null;throw error;});}
function requestValue<T>(request:IDBRequest<T>){return new Promise<T>((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});}
export function recordSpeed(progress:DownloadProgress,now=Date.now(),metadata?:{fileName:string;downloadType?:string}){
 if(progress.status!=='downloading'||!Number.isFinite(progress.speed)||progress.speed<0)return;
 const time=Math.floor(now/2000)*2000;
 if(lastSample.get(progress.id)===time)return;lastSample.set(progress.id,time);
 const month=speedMonth(now),key=`${month}:${progress.id}`;
 let row=queued.get(key);if(!row){row={key,month,id:progress.id,points:[]};queued.set(key,row);}
 if(metadata){row.fileName=metadata.fileName;row.downloadType=metadata.downloadType;}
 const percent=progress.total!==null&&progress.total>0&&Number.isFinite(progress.downloaded)?Math.max(0,Math.min(100,progress.downloaded/progress.total*100)):undefined;
 row.points.push({time,speed:progress.speed,...(percent===undefined?{}:{progress:percent})});
}
/** Only unsaved points stay in memory. IndexedDB keeps every month's series without a curve cap. */
export function readSpeedHistory(){return [...queued.values()];}
export function flushSpeedHistory():Promise<void>{
 if(writing)return writing;
 if(!queued.size)return Promise.resolve();
 writing=(async()=>{
  const connection=await db();const batch=queued;queued=new Map();
  try{await new Promise<void>((resolve,reject)=>{
   const transaction=connection.transaction('series','readwrite'),store=transaction.objectStore('series');
   for(const row of batch.values()){
    const request=store.get(row.key);
    request.onsuccess=()=>{const old=request.result as StoredSeries|undefined;const points=new Map<number,SpeedSample>();for(const p of [...(old?.points??[]),...row.points])points.set(p.time,p);store.put({...old,...row,points:[...points.values()].sort((a,b)=>a.time-b.time)});};
   }
   transaction.oncomplete=()=>resolve();transaction.onerror=()=>reject(transaction.error);transaction.onabort=()=>reject(transaction.error);
  });}catch(error){for(const [key,row] of batch){const newer=queued.get(key);queued.set(key,{...row,points:[...row.points,...(newer?.points??[])]});}throw error;}
 })().finally(()=>{writing=null;});return writing;
}
export async function listSpeedMonths(){await flushSpeedHistory();const connection=await db();const keys=await requestValue(connection.transaction('series').objectStore('series').index('month').getAllKeys());return [...new Set(keys.map(key=>String(key).slice(0,7)))].sort().reverse();}
export async function readSpeedMonth(month:string):Promise<SpeedSeries[]>{
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))throw new Error('Mês inválido.');
 await flushSpeedHistory();const connection=await db();return requestValue<StoredSeries[]>(connection.transaction('series').objectStore('series').index('month').getAll(month));
}
export async function clearSpeedHistory(){
 queued.clear();lastSample.clear();try{await writing;}catch{}queued.clear();
 if(typeof indexedDB!=='undefined'){const connection=await db();await new Promise<void>((resolve,reject)=>{const t=connection.transaction('series','readwrite');t.objectStore('series').clear();t.oncomplete=()=>resolve();t.onerror=()=>reject(t.error);});}
 try{localStorage.removeItem('sf-downloader.speed-history.v1');}catch{}
}
export function averageSpeedSamples(rows:SpeedSeries[]):SpeedSample[]{
 const times=new Map<number,{sum:number;count:number}>();
 for(const row of rows)for(const p of row.points){const value=times.get(p.time)??{sum:0,count:0};value.sum+=p.speed;value.count++;times.set(p.time,value);}
 return [...times].sort(([a],[b])=>a-b).map(([time,v])=>({time,speed:v.sum/v.count}));
}

export interface ProgressSpeedPoint {progress:number;speed:number;segment:number}
/** Consolidate at half-percent intervals, preserving pauses and restarted transfers. */
export function comparisonSpeedSamples(points:SpeedSample[]):ProgressSpeedPoint[]{
 const result:ProgressSpeedPoint[]=[];let segment=0,last:SpeedSample|undefined;
 let bucket=-1,sum=0,count=0;
 const flush=()=>{if(count)result.push({progress:bucket/2,speed:sum/count,segment});count=0;sum=0;};
 for(const point of points){
  if(point.progress===undefined||!Number.isFinite(point.progress)||point.progress<0||point.progress>100)continue;
  const next=Math.round(point.progress*2);
  if(last&&(point.time-last.time>6000||point.progress<(last.progress??0))){flush();segment++;bucket=-1;}
  if(next!==bucket){flush();bucket=next;}sum+=point.speed;count++;last=point;
 }
 flush();return result;
}
/** Each download gets equal weight at the same measured percentage. */
export function averageProgressSpeeds(rows:ProgressSpeedPoint[][]):ProgressSpeedPoint[]{
 const totals=new Map<number,{sum:number;count:number}>();
 for(const points of rows){
  const perDownload=new Map<number,{sum:number;count:number}>();
  for(const p of points){const v=perDownload.get(p.progress)??{sum:0,count:0};v.sum+=p.speed;v.count++;perDownload.set(p.progress,v);}
  for(const [progress,v] of perDownload){const total=totals.get(progress)??{sum:0,count:0};total.sum+=v.sum/v.count;total.count++;totals.set(progress,total);}
 }
 return [...totals].sort(([a],[b])=>a-b).map(([progress,v])=>({progress,speed:v.sum/v.count,segment:0}));
}

export interface DisplaySpeedSeries {id:string;label:string;count:number;points:ProgressSpeedPoint[]}
export function groupSpeedSeries(rows:SpeedSeries[],tasks:Map<string,{fileName:string;downloadType?:string}>,grouped:boolean):DisplaySpeedSeries[]{
 const groups=new Map<string,{label:string;rows:ProgressSpeedPoint[][];count:number}>();
 for(const row of rows){
  const points=comparisonSpeedSamples(row.points);if(!points.length)continue;
  const task=tasks.get(row.id),name=row.fileName??task?.fileName;
  const type=(row.downloadType??task?.downloadType)==='torrent'?'TORRENT':name?(name.match(/\.([a-z0-9]{1,12})$/i)?.[1]?.toUpperCase()??'Sem extensão'):'Sem identificação';
  const key=grouped?`type:${type}`:row.id;
  const group=groups.get(key)??{label:grouped?type:name??`Download ${row.id.slice(0,8)}`,rows:[],count:0};
  group.rows.push(points);group.count++;groups.set(key,group);
 }
 return [...groups].sort(([a],[b])=>grouped?a.localeCompare(b):0).map(([id,group])=>{
  const points=grouped?averageProgressSpeeds(group.rows):group.rows[0];
  if(grouped){let segment=0;points.forEach((point,index)=>{if(index&&point.progress-points[index-1].progress>.5)segment++;point.segment=segment;});}
  return {id,label:grouped?`${group.label} (${group.count})`:group.label,count:group.count,points};
 });
}
