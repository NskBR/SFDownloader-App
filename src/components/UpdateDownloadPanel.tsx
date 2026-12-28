import {useTranslation} from "../i18n";
import {UpdateDownloadStats} from "./UpdateDownloadStats";

export function UpdateDownloadPanel({percentage,downloaded,total,speed,preview=false,onCancel}:{percentage:number|null;downloaded:number;total:number|null;speed:number;preview?:boolean;onCancel:()=>void}) {
 const pt = useTranslation().language === "pt-BR";
 return <section className="update-dialog update-transfer-dialog" role="dialog" aria-modal="true" aria-labelledby="update-transfer-title">
   <header className="update-transfer-heading">
     <h2 id="update-transfer-title">{pt ? "Baixando atualização" : "Downloading update"}</h2>
     {preview && <span>{pt ? "Prévia" : "Preview"}</span>}
   </header>
   <UpdateDownloadStats downloaded={downloaded} total={total} speed={speed} percentage={percentage}/>
   <button type="button" onClick={onCancel}>
     {preview ? (pt ? "Fechar prévia" : "Close preview") : (pt ? "Cancelar download" : "Cancel download")}
   </button>
 </section>;
}
