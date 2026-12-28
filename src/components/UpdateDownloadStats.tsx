import {Clock, Gauge} from "lucide-react";
import {UpdateTransferMotion} from "./UpdateTransferMotion";
import {useTranslation} from "../i18n";
export function updateBytes(value:number):string {
 const amount=Math.max(0,Number.isFinite(value)?value:0);
 if(amount<1024)return `${Math.round(amount)} B`;
 if(amount<1024**2)return `${(amount/1024).toFixed(1)} KB`;
 if(amount<1024**3)return `${(amount/1024**2).toFixed(1)} MB`;
 return `${(amount/1024**3).toFixed(2)} GB`;
}
export function updateTime(seconds:number):string {
 const total=Math.ceil(Math.max(0,seconds));
 if(total<60)return `${total}s`;
 if(total<3600)return `${Math.floor(total/60)}min ${total%60}s`;
 return `${Math.floor(total/3600)}h ${Math.floor(total%3600/60)}min`;
}
export function UpdateDownloadStats({downloaded,total,speed,percentage=null}:{downloaded:number;total:number|null;speed:number;percentage?:number|null}){
 const pt = useTranslation().language === "pt-BR";
 const known = total !== null && total > 0 && Number.isFinite(total);
 const measured = speed > 0 && Number.isFinite(speed);
 const remaining = known && measured ? Math.max(0,total-downloaded)/speed : null;
 const progress = percentage === null || !Number.isFinite(percentage) ? null : Math.min(100,Math.max(0,percentage));
 return <div className="update-readout">
   <div className="update-amount" role="progressbar" aria-label={pt ? "Download da atualização" : "Update download"} aria-valuenow={progress ?? undefined}>
     <UpdateTransferMotion percentage={progress}/>
     <div>
       <b>{progress === null ? "…" : Math.round(progress)+"%"}</b>
       <span>{updateBytes(downloaded)} / {known ? updateBytes(total) : "—"}</span>
     </div>
   </div>
   <div className="update-metric">
     <span><Gauge size={15}/>{pt ? "Velocidade média" : "Average speed"}</span>
     <strong>{measured ? updateBytes(speed)+"/s" : "—"}</strong>
   </div>
   <div className="update-metric">
     <span><Clock size={15}/>{pt ? "Tempo restante" : "Time left"}</span>
     <strong>{remaining === null ? "—" : updateTime(remaining)}</strong>
   </div>
 </div>;
}
