import {useDialogDismissGuard} from "../ui/useDialogDismissGuard";
import {Children,isValidElement,useEffect,useRef,useState,type ReactNode} from "react";
import {createPortal} from "react-dom";
import {X,SlidersHorizontal,Mouse,Shapes} from "../icons";
import "../../styles/personalization-panels.css";

interface Props {
  title:string;
  description:string;
  tabs?:string[];
  onClose:()=>void;
  onApply:()=>void;
  children:ReactNode;
  dirty?:boolean;
}

export function PersonalizationPanel({title,description,tabs,onClose,onApply,children,dirty=false}:Props){
  const ref=useRef<HTMLDialogElement>(null);
  const [active,setActive]=useState(0);
  useEffect(()=>{ref.current?.showModal();},[]);
  const warning=useDialogDismissGuard(ref,dirty,onClose);
  const Icon=title.includes("rolagem") ? Mouse : title==="Layout" ? Shapes : SlidersHorizontal;
  return createPortal(
    <dialog ref={ref} className="personalization-panel" aria-labelledby="personalization-panel-title"
      onCancel={event=>{event.preventDefault();onClose();}}>
      <header>
        <div className="sf-editor-heading">
          <span className="sf-editor-mark" aria-hidden="true"><Icon size={21}/></span>
          <div><h2 id="personalization-panel-title">{title}</h2><p>{description}</p></div>
        </div>
        <button type="button" aria-label="Fechar" onClick={onClose}><X size={18}/></button>
      </header>
      {tabs && <div role="tablist" aria-label={title} className="personalization-tabs">
        {tabs.map((name,index)=><button type="button" role="tab" key={name} id={'personal-tab-'+index}
          aria-selected={active===index} aria-controls="personal-section" tabIndex={active===index?0:-1}
          onClick={()=>setActive(index)} onKeyDown={event=>{
            const next = {ArrowLeft:(index+tabs.length-1)%tabs.length, ArrowRight:(index+1)%tabs.length, Home:0, End:tabs.length-1}[event.key];
            if(next===undefined)return;
            event.preventDefault();
            setActive(next);
            ref.current?.querySelector<HTMLButtonElement>('#personal-tab-'+next)?.focus();
          }}>{name}</button>)}
      </div>}
      <div className="personalization-panel-body" key={active} id="personal-section"
        role={tabs?'tabpanel':undefined} aria-labelledby={tabs?'personal-tab-'+active:undefined}>
        {tabs ? Children.toArray(children).filter(isValidElement)[active] : children}
      </div>
      {warning}
      <footer><span>Prévia ao vivo. Salve ao aplicar.</span>
        <div className="personalization-panel-actions">
          <button type="button" onClick={onClose}>Cancelar</button>
          <button type="button" onClick={onApply}>Aplicar</button>
        </div>
      </footer>
    </dialog>,document.body);
}
