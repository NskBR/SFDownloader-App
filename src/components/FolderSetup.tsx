import {useEffect,useRef,useState} from "react";
import {downloadDir} from "@tauri-apps/api/path";
import type {AppSettings} from "../domain/settings";
import {chooseDownloadFolder,createCategoryFolders} from "../services/folderService";
import {Folder,FolderOpen,FolderPlus,Folders,FileText,Image,ArrowRight,ArrowLeft,Check,Download,RotateCcw,ChevronRight} from "lucide-react";
import "../styles/folder-setup.css";

export const setupKey="sf-downloader.folder-setup.v1";

export function FolderSetup({settings,onSave,onClose}:{
  settings:AppSettings;onSave:(next:AppSettings)=>void;onClose:()=>void;
}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [step,setStep]=useState(0);
  const [root,setRoot]=useState(settings.rootDownloadFolder);
  const [sorted,setSorted]=useState(settings.autoOrganizeEnabled||settings.organizeFoldersOnDemand);
  const [all,setAll]=useState(settings.autoOrganizeEnabled);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const tr=(pt:string,en:string)=>settings.language==="en-US"?en:pt;
  useEffect(()=>{
    const el=dialog.current!;
    el.showModal();
    if(!settings.rootDownloadFolder)void downloadDir().then(path=>setRoot(old=>old||path)).catch(()=>{});
    return ()=>el.close();
  },[]);
  const close=()=>{localStorage.setItem(setupKey,"done");onClose();};
  async function choose(){
    setError("");
    try{const folder=await chooseDownloadFolder();if(folder)setRoot(folder);}
    catch{setError(tr("Não foi possível abrir o seletor de pastas.","Could not open the folder picker."));}
  }
  async function finish(){
    setBusy(true);setError("");
    try{
      if(sorted&&all)await createCategoryFolders(root,settings.customCategories.map(c=>c.name));
      onSave({...settings,rootDownloadFolder:root,autoOrganizeEnabled:sorted&&all,organizeFoldersOnDemand:sorted&&!all});
      close();
    }catch(e){setError(String(e));setBusy(false);}
  }
  const options=step===1?[
    [tr("Uma pasta","One folder"),tr("Salve tudo no destino escolhido.","Save everything in the selected folder.")],
    [tr("Separar por tipo","Group by type"),tr("Cada arquivo vai para a pasta da sua categoria.","Save each file in its category folder.")]
  ]:[
    [tr("Conforme baixar","As needed"),tr("Crie a pasta ao baixar o primeiro arquivo daquele tipo.","Create a folder on the first download of each type.")],
    [tr("Criar todas agora","Create all now"),tr("Ao concluir, crie as pastas padrão e as categorias personalizadas.","Create standard and custom category folders when you finish.")]
  ];
  const grouped=step>0&&sorted;
  const [replay,setReplay]=useState(0);
  const folders=grouped&&step===2&&all?["Imagens","Documentos","Áudios","Compactados"]:["Imagens","Documentos"];
  const files=["Foto.png","Manual.pdf"];
  const icons=step===1?[Folder,Folders]:[FolderPlus,Folders];
  const final=step===2||(step===1&&!sorted);
  return <dialog className="folder-setup" ref={dialog} aria-labelledby="fs-title" onCancel={e=>{e.preventDefault();if(!busy)close();}}>
    <div className="fs-layout">
      <section>
        <header><div className="fs-steps" aria-hidden="true">{[0,1,2].map(n=><i key={n} data-active={n<=step}/>)}</div>
          <button type="button" disabled={busy} onClick={close}>{tr("Pular configuração","Skip setup")}</button>
        </header>
        <small>{settings.rootDownloadFolder?tr("Assistente de pastas","Folder setup"):tr("Boas-vindas ao SFDownloader","Welcome to SFDownloader")}</small>
        <h2 id="fs-title">{[tr("Onde salvar os downloads?","Where should downloads go?"),tr("Como organizar os arquivos?","How should files be organized?"),tr("Quando criar as pastas?","When should folders be created?")][step]}</h2>
        {!step?<><p>{tr("Escolha uma pasta principal. Você pode alterar o destino depois nas configurações.","Choose a main folder. You can change it later in Settings.")}</p>
          <button className="fs-path" onClick={choose}><FolderOpen size={23}/><span>{root||tr("Escolher pasta","Choose folder")}<small>{tr("Procurar pasta","Browse folders")}</small></span><ChevronRight size={17}/></button></>:
          options.map(([title,desc],i)=>{const Icon=icons[i];return <button className="fs-option" key={title} disabled={busy} aria-pressed={(step===1?sorted:all)===!!i} onClick={()=>{setError("");(step===1?setSorted:setAll)(!!i);}}>
            <Icon size={23}/><span><b>{title}</b><span>{desc}</span></span><Check size={16}/></button>})}
        {error&&<p role="alert">{error}</p>}
        <footer>{(step>0||settings.rootDownloadFolder)&&<button disabled={busy} onClick={()=>{if(!step)return close();setError("");setStep(step-1);}}>{step>0&&<ArrowLeft size={15}/>}{step?tr("Voltar","Back"):tr("Cancelar","Cancel")}</button>}
        <button className="fs-next" disabled={!root.trim()||busy} onClick={()=>final?void finish():setStep(step+1)}>{busy?"…":final?tr("Concluir","Finish"):tr("Continuar","Continue")}{final?<Check size={16}/>:<ArrowRight size={16}/>}</button></footer>
      </section>
      <aside>
        <header><small>{tr("Prévia","Preview")}</small>
          <button type="button" aria-label={tr("Repetir animação","Replay animation")} onClick={()=>setReplay(n=>n+1)}><RotateCcw size={15}/></button>
        </header>
        <div className="fs-scene" aria-hidden="true" key={[step,root,sorted,all,replay].join(":")}>
          <div className="fs-done"><Check size={17}/>{tr("2 arquivos salvos","2 files saved")}</div>
          {files.map((name,i)=>{
            const Icon=i?FileText:Image;
            return <div className="fs-transfer" key={name} style={{animationDelay:i*1.65+"s"}}>
              <Icon size={23}/><b>{name}<i/></b><Download size={16}/>
            </div>;
          })}
          <div className="fs-tree">
            <strong><FolderOpen size={19}/><span>{root.split(/[\\/]/).filter(Boolean).pop()||"Downloads"}</span></strong>
            {folders.map((name,i)=>{
              const Icon=i?FileText:Image;
              const arrival=i*1.65+1.38;
              return <div className="fs-slot" key={name}>
                {grouped&&<b style={{animationDelay:(step===2&&all?i*.08:arrival-.52)+"s"}}><Folder size={18}/>{name}</b>}
                {files[i]&&<span style={{animationDelay:arrival+"s"}}><Icon size={15}/>{files[i]}</span>}
              </div>;
            })}
          </div>
        </div>
      </aside>
    </div>
  </dialog>;
}
