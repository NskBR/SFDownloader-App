import {useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {X,Check} from "../icons";
import {useDialogDismissGuard} from "../ui/useDialogDismissGuard";
type Style="default"|"classic98";
export function ClassicPreview(){return <div className="classic98-preview" aria-hidden="true"><div className="classic98-preview-title"><span>SFDownloader</span><i>_</i><i>□</i><i>×</i></div><div className="classic98-preview-toolbar"><span>Downloads</span><span>Configurações</span></div><div className="classic98-preview-body"><div className="classic98-preview-nav"><span>Todos</span><span>Vídeos</span><span>Músicas</span></div><div className="classic98-preview-content"><b>Meus downloads</b><div>Arquivo.zip</div><div className="classic98-preview-progress"/><span className="classic98-preview-button">Pausar</span></div></div><div className="classic98-preview-status">Pronto</div></div>;}
function SpecialThemeDialog({value,onPreview,onApply,onCancel,onClose}:{value:Style;onPreview:(value:Style)=>void;onApply:(value:Style)=>void;onCancel:()=>void;onClose:()=>void}){
 const ref=useRef<HTMLDialogElement>(null),applied=useRef(false);
 const [choice,setChoice]=useState<Style>("classic98");
 const preview=useRef(onPreview),cancel=useRef(onCancel);preview.current=onPreview;cancel.current=onCancel;
 useEffect(()=>{ref.current?.showModal();},[]);
 useEffect(()=>{preview.current(choice);},[choice]);
 useEffect(()=>()=>{if(!applied.current)cancel.current();},[]);
 const warning=useDialogDismissGuard(ref,choice!==value,onClose);
 return createPortal(<dialog ref={ref} className="special-theme-dialog" aria-labelledby="special-theme-title" onCancel={e=>{e.preventDefault();onClose();}}><header><div><h2 id="special-theme-title">Clássico 98</h2><p>Uma interface inteira com a personalidade dos desktops clássicos.</p></div><button type="button" aria-label="Fechar" onClick={onClose}><X size={18}/></button></header><section><ClassicPreview/><div className="special-theme-choices" role="group" aria-label="Estilo da interface"><button type="button" aria-pressed={choice==="default"} onClick={()=>setChoice("default")}>Minha aparência anterior</button><button type="button" aria-pressed={choice==="classic98"} onClick={()=>setChoice("classic98")}>Clássico 98 {choice==="classic98"&&<Check size={15}/>}</button></div><p>Barra azul, botões em relevo, campos brancos, abas e barras de progresso segmentadas. Sua configuração de cores, fonte e temas permanece guardada para quando sair deste estilo.</p><small>A prévia já está aplicada ao aplicativo ao fundo.</small>{warning}</section><footer><button type="button" onClick={onClose}>Cancelar</button><button type="button" onClick={()=>{applied.current=true;onApply(choice);onClose();}}>Aplicar tema</button></footer></dialog>,document.body);
}
export function SpecialThemesCard({value="default",onPreview,onApply,onCancel}:{value?:Style;onPreview:(value:Style)=>void;onApply:(value:Style)=>void;onCancel:()=>void}){
 const [open,setOpen]=useState(false);
 return <><div className="cfg-theme-tile-wrapper"><button type="button" className={`cfg-theme-tile ${value==="classic98"?"is-selected":""}`} aria-label="Clássico 98" onClick={()=>setOpen(true)}>
 {value==="classic98"&&<div className="cfg-theme-check-badge"><Check size={12} strokeWidth={3}/></div>}
 <div className="cfg-theme-preview cfg-classic98-thumbnail" aria-hidden="true"><div className="classic98-thumb-title"><span>SF</span><i>×</i></div><div className="classic98-thumb-body"><aside/><main><i/><i/><b/></main></div></div>
 <div className="cfg-theme-info"><span className="cfg-theme-name">Clássico 98</span>{value==="classic98"&&<span className="cfg-theme-status">Atual</span>}</div>
 </button></div>{open&&<SpecialThemeDialog value={value} onPreview={onPreview} onApply={onApply} onCancel={onCancel} onClose={()=>setOpen(false)}/>}</>;
}
