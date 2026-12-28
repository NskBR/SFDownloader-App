import {useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {invoke} from "@tauri-apps/api/core";
import {ChevronRight,Eye,EyeOff,KeyRound,Pencil,Plus,Search,Trash2,X} from "lucide-react";
import "./ArchiveVaultManager.css";

type Entry={id:string;site:string};
type Props={english:boolean};

export function ArchiveVaultManager({english}:Props){
  const [open,setOpen]=useState(false);
  return <>
    <button className="cfg-card vault-launch" type="button" onClick={()=>setOpen(true)}>
      <KeyRound size={18}/><strong>{english?"Archive passwords":"Senhas de extração"}</strong><ChevronRight size={16}/>
    </button>
    {open&&createPortal(<Vault english={english} close={()=>setOpen(false)}/>,document.body)}
  </>;
}

function Vault({english,close}:Props & {close:()=>void}){
  const t=(pt:string,en:string)=>english?en:pt;
  const dialog=useRef<HTMLDialogElement>(null);
  const [entries,setEntries]=useState<Entry[]>([]);
  const [filter,setFilter]=useState("");
  const [editing,setEditing]=useState<Entry>();
  const [removing,setRemoving]=useState<Entry>();
  const [password,setPassword]=useState("");
  const [shown,setShown]=useState<{id:string;value:string}>();
  const [visible,setVisible]=useState(false);
  const [busy,setBusy]=useState(true);
  const [error,setError]=useState("");
  const generation=useRef(0);
  function mask(){generation.current++;setShown(undefined);setVisible(false);}
  function reset(){mask();setPassword("");setEditing(undefined);setRemoving(undefined);setError("");}
  async function load(action:string,params:Record<string,string>={}){
    setBusy(true);setError("");mask();
    try {
      const result=await invoke<Entry[]>("archive_vault",{action,...params});
      setEntries(result);reset();
      if(action==="upsert")setFilter("");
    } catch(e){
      setError(e==="duplicate"?t("Essa senha já está salva.","This password is already saved."):
        e==="full"?t("Cofre cheio. Remova uma senha para liberar espaço.","Vault full. Remove a password to free space."):
        t("Não foi possível acessar o cofre do Windows.","Could not access Windows Credential Manager."));
    } finally {setBusy(false);}
  }
  useEffect(()=>{
    const el=dialog.current!;
    el.showModal();void load("list");
    window.addEventListener("blur",mask);
    return ()=>{window.removeEventListener("blur",mask);el.close();};
  },[]);
  async function reveal(id:string){
    mask();setError("");
    if(shown?.id===id)return;
    const current=generation.current;
    try{
      const value=await invoke<string>("archive_vault",{action:"get",id});
      if(current===generation.current)setShown({id,value});
    }catch{setError(t("Não foi possível consultar a senha.","Could not retrieve password."));}
  }
  const matches=entries.filter(e=>e.site.toLowerCase().includes(filter.trim().toLowerCase()));
  const add=t("Adicionar senha","Add password");
  const edit=t("Editar senha","Edit password");
  const remove=t("Excluir senha","Delete password");
  const eye=(show:boolean)=>show?t("Ocultar senha","Hide password"):t("Mostrar senha","Show password");
  const cancel=<button type="button" disabled={busy} onClick={reset}>{t("Cancelar","Cancel")}</button>;
  return <dialog ref={dialog} className="vault-dialog" aria-labelledby="vault-heading"
    onCancel={e=>{e.preventDefault();if(editing||removing)reset();else close();}}>
    <header><KeyRound size={20}/><h2 id="vault-heading">{editing?(editing.id?edit:add):removing?remove:t("Senhas de extração","Archive passwords")}</h2>
      <button type="button" onClick={close} aria-label={t("Fechar","Close")}><X size={18}/></button>
    </header>
    {error&&<p role="alert">{error}</p>}
    {editing?<form onSubmit={e=>{
      e.preventDefault();
      if(!busy)void load("upsert",{...(editing.id?{id:editing.id}:{}),site:editing.site.trim(),...(password?{secret:password}:{})});
    }}>
      <label>{t("Site ou nome","Site or name")}<input autoFocus required maxLength={128} value={editing.site} placeholder="Ex. arquivos.example" onChange={e=>setEditing({...editing,site:e.target.value})}/></label>
      <label>{editing.id?t("Nova senha","New password"):t("Senha","Password")}
        <span className="vault-field"><input type={visible?"text":"password"} autoComplete="new-password" required={!editing.id}
          placeholder={editing.id?t("Deixe em branco para manter a atual","Leave blank to keep current"):undefined}
          value={password} onChange={e=>setPassword(e.target.value)}/>
          <button type="button" aria-label={eye(visible)} onClick={()=>setVisible(!visible)}>{visible?<EyeOff size={16}/>:<Eye size={16}/>}</button>
        </span>
      </label>
      <footer>{cancel}<button className="vault-primary" disabled={busy||!editing.site.trim()||(!password.trim()&&(!editing.id||!!password))}>{t("Salvar","Save")}</button></footer>
    </form>:removing?<>
      <p>{t("Excluir a senha salva de","Delete the saved password for")} <strong>{removing.site}</strong>?</p>
      <footer>{cancel}<button className="vault-delete" disabled={busy} onClick={()=>load("remove",{id:removing.id})}>{t("Excluir","Delete")}</button></footer>
    </>:<>
      <div className="vault-tools">
        <label className="vault-field"><Search size={15}/><input aria-label={t("Buscar","Search")} placeholder={t("Buscar por site ou nome","Search by site or name")} value={filter} onChange={e=>{mask();setFilter(e.target.value);}}/></label>
        <button className="vault-primary" disabled={busy} onClick={()=>{reset();setEditing({id:"",site:""});}}><Plus size={16}/>{add}</button>
      </div>
      <ul>{matches.map(entry=>{
        const show=shown?.id===entry.id;
        return <li key={entry.id}><div><strong>{entry.site}</strong><span>{show?shown.value:"••••••••"}</span></div>
          <button aria-label={eye(show)} onClick={()=>reveal(entry.id)}>{show?<EyeOff size={16}/>:<Eye size={16}/>}</button>
          <button aria-label={edit} onClick={()=>{reset();setEditing(entry);}}><Pencil size={15}/></button>
          <button aria-label={remove} onClick={()=>{reset();setRemoving(entry);}}><Trash2 size={15}/></button>
        </li>;
      })}</ul>
      {!matches.length&&!busy&&!error&&<p>{entries.length?t("Nenhum resultado.","No results."):t("Nenhuma senha salva.","No saved passwords.")}</p>}
      <small>{t("As senhas ficam no cofre do Windows deste usuário e não entram no backup de preferências.","Passwords stay in this user's Windows vault and are excluded from preference backups.")}</small>
    </>}
  </dialog>;
}
