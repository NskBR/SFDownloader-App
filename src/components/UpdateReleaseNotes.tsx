import { useTranslation } from "../i18n";
import { releaseNotes } from "../services/releaseNotes";
import { ReleaseNotesBody } from "./ReleaseNotesBody";
import {DialogVisualRail} from "./DialogVisualRail";
import logo from "../assets/sf-logo.svg";
import {Download, X} from "./icons";
import {useEffect,useRef} from "react";
import {createPortal} from "react-dom";
import type {UpdateCheckResult} from "../services/downloadService";
interface Props {update:UpdateCheckResult;onCancel:()=>void;onConfirm:()=>void}
export function UpdateReleaseNotes({update,onCancel,onConfirm}:Props){
 const { language } = useTranslation();
 const pt = language === "pt-BR";
 const notes = releaseNotes(update.latest_version, language, update);
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const node=dialog.current;node?.showModal();return()=>{node?.close();};},[]);
 return createPortal(<dialog ref={dialog} className="update-notes-dialog sf-dialog-split" aria-labelledby="update-notes-title" onCancel={event=>{event.preventDefault();onCancel();}}>
<DialogVisualRail kind="update" english={!pt}/>
  <header><div className="update-notes-heading"><img src={logo} data-app-logo="true" alt="" draggable={false}/><div><h2 id="update-notes-title">{pt?"Atualização disponível":"Update available"} · v{update.latest_version}</h2><p>{pt?"Confira as novidades antes de atualizar.":"See what's new before updating."}</p></div><button type="button" className="update-notes-close" aria-label={pt?"Fechar":"Close"} onClick={onCancel}><X size={18}/></button></div></header>
  <section className="update-release-notes" aria-label={pt?"Notas da versão":"Release notes"}><ReleaseNotesBody text={notes || (pt?"Esta versão não possui notas de atualização.":"No release notes are available for this version.")}/></section>
  <footer><button type="button" onClick={onCancel}>{pt?"Agora não":"Not now"}</button><button type="button" className="update-notes-confirm" onClick={onConfirm} autoFocus><Download size={16}/>{pt?"Baixar e instalar":"Download and install"}</button></footer>
 </dialog>,document.body);
}
