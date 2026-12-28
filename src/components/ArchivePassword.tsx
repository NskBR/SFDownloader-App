import {useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {invoke} from "@tauri-apps/api/core";
import {Bookmark,Eye,EyeOff,LockKeyhole,Trash2} from "lucide-react";
import "./ArchivePassword.css";

type Saved={id:string;site:string};
type Props={enabled:boolean;value:string;onChange:(value:string)=>void;save:boolean;onSave:(save:boolean)=>void;placeholder:string;pt:boolean;plain?:boolean;onTogglePlain?:()=>void};

export function ArchivePassword({enabled,value,onChange,save,onSave,placeholder,pt,plain,onTogglePlain}:Props){
  const root=useRef<HTMLDivElement>(null);
  const menu=useRef<HTMLDivElement>(null);
  const [visible,setVisible]=useState(false);
  const [rows,setRows]=useState<Saved[]>([]);
  const [position,setPosition]=useState<DOMRect>();
  const [revealed,reveal]=useState<{id:string;value:string}>();
  const [failed,setFailed]=useState(false);
  const request=useRef(0);
  const close=()=>{request.current++;setPosition(undefined);reveal(undefined);setFailed(false);};
  useEffect(()=>{
    if(!enabled){close();setVisible(false);}
  },[enabled]);
  useEffect(()=>{
    if(!position)return;
    const outside=(e:Event)=>{
      if(!root.current?.contains(e.target as Node)&&!menu.current?.contains(e.target as Node))close();
    };
    const escape=(e:KeyboardEvent)=>{if(e.key==="Escape"){e.preventDefault();e.stopPropagation();close();}};
    document.addEventListener("pointerdown",outside,true);
    document.addEventListener("focusin",outside,true);
    document.addEventListener("keydown",escape,true);
    window.addEventListener("resize",close);
    return ()=>{
      document.removeEventListener("pointerdown",outside,true);
      document.removeEventListener("focusin",outside,true);
      document.removeEventListener("keydown",escape,true);
      window.removeEventListener("resize",close);
    };
  },[position]);
  const open=async()=>{
    if(!root.current||!enabled)return;
    const seq=++request.current;
    setPosition(root.current.getBoundingClientRect());
    try{
      const items=await invoke<Saved[]>("archive_vault",{action:"list"});
      if(seq===request.current)setRows(items);
    }catch{if(seq===request.current)setFailed(true);}
  };
  const choose=async(id:string,action:"select"|"reveal"|"remove")=>{
    const seq=++request.current;
    try{
      if(action==="remove"){
        const items=await invoke<Saved[]>("archive_vault",{action,id});
        if(seq===request.current){setRows(items);reveal(undefined);}
        return;
      }
      if(action==="reveal"&&revealed?.id===id){reveal(undefined);return;}
      const secret=await invoke<string>("archive_vault",{action:"get",id});
      if(seq!==request.current)return;
      if(action==="select"){setVisible(false);onChange(secret);onSave(false);close();}
      else reveal({id,value:secret});
    }catch{if(seq===request.current)setFailed(true);}
  };
  const label=pt?"Salvar senha":"Save password";
  const eye=pt?"Mostrar ou ocultar senha":"Show or hide password";
  const Icon=visible?EyeOff:Eye;
  return <div ref={root} className={"confirm-control-box box-password archive-field"+(enabled?"":" is-disabled")}>
    <LockKeyhole className="field-icon" size={16}/>
    <input className="confirm-input-text" autoComplete="off" type={visible?"text":"password"} value={value}
      disabled={!enabled} onFocus={open} onClick={open} onChange={e=>{close();onChange(e.target.value);}} aria-label={placeholder} placeholder={onTogglePlain && !value ? (pt ? "Senha" : "Password") : placeholder}/>
    {onTogglePlain && !value && <button type="button" className="archive-plain" disabled={!enabled}
      aria-pressed={plain} onClick={()=>{close();onTogglePlain();}}>
      {plain && "✓ "}{pt ? "Sem senha" : "No password"}
    </button>}
    <button type="button" className="confirm-btn-eye" disabled={!enabled} title={eye} aria-label={eye} onClick={()=>{close();setVisible(!visible);}}><Icon size={15}/></button>
    <button type="button" className="confirm-btn-eye" disabled={!enabled} title={label} aria-label={label} aria-pressed={save}
      onClick={()=>{close();onSave(!save);}}><Bookmark size={15} fill={save?"currentColor":"none"}/></button>
    {position && enabled && (rows.length>0||failed) && createPortal(
      <div ref={menu} className="archive-vault" style={{right:innerWidth-position.right,bottom:innerHeight-position.top+5,width:Math.max(position.width,238),maxHeight:position.top-12}}>
        <strong>{pt?"Senhas salvas":"Saved passwords"}</strong>
        {failed&&<div role="alert">{pt?"Não foi possível acessar o cofre.":"Could not access the vault."}</div>}
        {rows.map(row=><div key={row.id} className="archive-entry">
          <button type="button" onClick={()=>choose(row.id,"select")}><b>{row.site||"Arquivo"}</b><span>{revealed?.id===row.id?revealed.value:"••••••••"}</span></button>
          <button type="button" aria-label={eye} onClick={()=>choose(row.id,"reveal")}>{revealed?.id===row.id?<EyeOff size={15}/>:<Eye size={15}/>}</button>
          <button type="button" aria-label={pt?"Excluir senha":"Delete password"} onClick={()=>choose(row.id,"remove")}><Trash2 size={14}/></button>
        </div>)}
      </div>,document.body)}
  </div>
}
