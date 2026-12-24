import {UpdateTransferMotion} from "./UpdateTransferMotion";
import {UpdateDownloadStats} from "./UpdateDownloadStats";

export function UpdateDownloadPanel({percentage,downloaded,total,speed,preview=false,onCancel}:{percentage:number|null;downloaded:number;total:number|null;speed:number;preview?:boolean;onCancel:()=>void}) {
 return <section className="update-dialog update-transfer-dialog" role="dialog" aria-modal="true" aria-labelledby="update-transfer-title">
  <header className="update-transfer-heading">
    <h2 id="update-transfer-title">Baixando atualização</h2>
    {preview && <span className="update-preview-label">Prévia</span>}
  </header>
  <UpdateTransferMotion percentage={percentage}/>
  <UpdateDownloadStats downloaded={downloaded} total={total} speed={speed} percentage={percentage}/>
  <footer className="update-transfer-footer">
    <button type="button" onClick={onCancel}>{preview?'Fechar prévia':'Cancelar download'}</button>
  </footer>
 </section>;
}
