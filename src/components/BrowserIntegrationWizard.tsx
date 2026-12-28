import { visibleInterval } from "../services/visibleInterval";
import {BrowserSendHistory} from "./BrowserSendHistory";
import {BrowserConnectionsList} from "./BrowserConnectionsList";
import type {BrowserInstance} from "../services/downloadService";
import {readBrowserConnections} from "../services/extensionVersionCheck";
import {ExtensionDragDemo} from "./ExtensionDragDemo";
import {useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {invoke} from "@tauri-apps/api/core";
import {Chrome,Flame,ArrowLeft,ArrowRight,X,Check,Copy,Puzzle,Info} from "./icons";
import * as service from "../services/downloadService";
import "../styles/integration-wizard.css";

export function BrowserIntegrationWizard({onClose}:{onClose:()=>void}) {
  const [browser,setBrowser]=useState<"chromium"|"firefox">("chromium");
  const [step,setStep]=useState(0);
  const [folder,setFolder]=useState("");
  const [xpi,setXpi]=useState("");
  const [xpiState,setXpiState]=useState<"loading"|"ready"|"pending"|"error">("loading");
  const [packageError,setPackageError]=useState("");
  const [error,setError]=useState("");
  const [copied,setCopied]=useState(false);
  const [instances,setInstances]=useState<BrowserInstance[]>([]);
  const [refreshing,setRefreshing]=useState(false);
  const [toggling,setToggling]=useState(false);
  const toggleLock=useRef(false);
  const dialog=useRef<HTMLElement>(null);
  const title=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{
    const previous=document.activeElement as HTMLElement|null;
    dialog.current?.focus();
    const key=(event:KeyboardEvent)=>{
      if(event.key==="Escape")onClose();
      if(event.key!=="Tab")return;
      const controls=[...dialog.current!.querySelectorAll<HTMLElement>('button:not(:disabled),[tabindex="0"]')];
      const first=controls[0],last=controls[controls.length-1];
      if(event.shiftKey && (document.activeElement===first || document.activeElement===dialog.current)){event.preventDefault();last?.focus();}
      else if(!event.shiftKey && document.activeElement===last){event.preventDefault();first?.focus();}
    };
    document.addEventListener('keydown',key);
    return()=>{document.removeEventListener('keydown',key);previous?.focus();};
  },[onClose]);
  useEffect(()=>{title.current?.focus();},[step]);
  useEffect(()=>{
    let active=true;setError('');setPackageError('');setFolder('');setXpi('');setXpiState('loading');
    if(step!==1)return()=>{active=false;};
    if(browser==='chromium')void invoke<string>('get_extension_dir',{browser}).then(value=>{if(active)setFolder(value);}).catch(e=>{if(active)setError(String(e));});
    else void invoke<string>('get_firefox_xpi_path').then(value=>{if(active){setXpi(value);setXpiState('ready');}}).catch(e=>{if(active){const message=String(e);setPackageError(message);setXpiState(/aguarda o XPI assinado/i.test(message)?'pending':'error');}});
    return()=>{active=false;};
  },[browser,step]);
  const showConnections=(status:service.BrowserBridgeDiagnostics)=>{setInstances(status.instances??[]);};
  useEffect(()=>{
    let active=true,revision=0;
    const refresh=async()=>{const current=++revision;try{const snapshot=await readBrowserConnections();if(active&&current===revision)showConnections(snapshot);}catch{/* Retain the last report during transient failures. */}};
    const stop=visibleInterval(refresh,2000);
    return()=>{active=false;stop();};
  },[]);
  const refreshConnections=async()=>{if(refreshing)return;setRefreshing(true);setError('');try{showConnections(await readBrowserConnections(true));}catch(e){setError(String(e));}finally{setRefreshing(false);}};
  const toggleConnections=async(peers:BrowserInstance[],enabled:boolean)=>{
    if(toggleLock.current)return;toggleLock.current=true;setToggling(true);setError('');
    try{for(const peer of peers)await invoke('set_browser_instance_enabled',{id:peer.id,enabled});showConnections(await readBrowserConnections());}
    catch(e){setError(String(e));}finally{toggleLock.current=false;setToggling(false);}
  };
  const [updates,setUpdates]=useState<Record<string,{message:string;busy:boolean;version:string|null;until:number}>>({});
  const openInstanceInstall=async(peer:BrowserInstance)=>{
    if (!peer.version || peer.legacy) {
      setBrowser(peer.browserName==='Firefox'?'firefox':'chromium');setStep(1);setError('');return;
    }
    const report=(message:string,busy=false)=>setUpdates(prev=>({...prev,[peer.id]:{message,busy,version:peer.version,until:Date.now()+90000}}));
    report("Preparando atualização…",true);
    try {
      const mode=await invoke<string>("request_browser_update",{id:peer.id});
      if(mode==="manual")report("Arquivos prontos. Abra a extensão no navegador e clique em Atualizar extensão.");
      else if(mode==="confirm")report("Confirme a instalação no Firefox.",true);
      else report("Aguardando a nova versão no navegador…",true);
      await refreshConnections();
    } catch(e){report(String(e));}
  };
  const run=(action:()=>Promise<unknown>)=>{setError('');void action().catch(e=>setError(String(e)));};
  const copy=()=>run(async()=>{await navigator.clipboard.writeText('chrome://extensions');setCopied(true);});
  const headings=['Escolha seu navegador',browser==='chromium'?'Adicione a extensão':'Instale no Firefox','Histórico'];
  return createPortal(<div className="integration-wizard-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
    <section ref={dialog} className="integration-wizard" role="dialog" aria-modal="true" aria-labelledby="integration-wizard-title" tabIndex={-1}>
      <aside className="integration-steps">
        <Puzzle size={32}/>
        <strong>Integração com o navegador</strong>
        {step===2 ? <span>Histórico local</span> : <>
        <div className="integration-wizard-progress"><span>Etapa {step+1} de 2</span><progress max={2} value={step+1} aria-label="Progresso da instalação"/></div>
        {["Navegador","Instalação"].map((name,i)=><div key={name} aria-current={step===i?"step":undefined}>
          <span>{step>i?<Check size={14}/>:i+1}</span>{name}
        </div>)}
        </>}
      </aside>
      <header><h2 id="integration-wizard-title" ref={title} tabIndex={-1}>{headings[step]}</h2>
        {step===1 && browser==='firefox' && xpiState!=='ready' && (
          <button type="button" className="xpi-info" aria-label="Informações sobre o pacote do Firefox"
            data-tooltip={xpiState==='pending'
              ? 'O pacote do Firefox aguarda assinatura da Mozilla. Para evitar instalar uma versão antiga, o arraste e a instalação serão liberados quando o SFDownloader incluir o novo XPI assinado.'
              : xpiState==='loading' ? 'Preparando o XPI assinado do Firefox…' : 'Não foi possível preparar o pacote do Firefox. '+packageError}>
            <Info size={18}/>
          </button>
        )}
        <button type="button" onClick={onClose} aria-label="Fechar"><X size={18}/></button></header>
      <div className="integration-wizard-body">
      {step===2 && <BrowserSendHistory/>}
      {step===0 && <><BrowserConnectionsList updates={updates} toggling={toggling} onToggle={peer=>void toggleConnections([peer],!!peer.disabled)} onToggleAll={enabled=>void toggleConnections(instances,enabled)} instances={instances} onInstall={openInstanceInstall} onRefresh={()=>void refreshConnections()} refreshing={refreshing}/><p>Selecione o navegador para instalar a extensão.</p><div className="integration-wizard-browsers">{(['chromium','firefox'] as const).map(value=><button type="button" key={value} aria-pressed={browser===value} onClick={()=>setBrowser(value)}>{value==='chromium'?<Chrome size={28}/>:<Flame size={28}/>}<strong>{value==='chromium'?'Chrome e derivados':'Firefox'}</strong><small>{value==='chromium'?'Chrome, Edge, Brave e outros':'Instalação com XPI assinado'}</small></button>)}</div></>}
      {step===1 && (browser==='chromium'?<><p>Cole o endereço abaixo no navegador e ative o <strong>Modo do desenvolvedor</strong>. Depois arraste a extensão para essa página.</p><button type="button" className="integration-wizard-address" aria-label="Copiar endereço" onClick={copy} title="Copiar endereço"><code>chrome://extensions</code>{copied?<Check size={17}/>:<Copy size={17}/>}</button></>:<p>Arraste o arquivo XPI para uma janela do Firefox e confirme “Adicionar”.</p>)}
      {step===1 && <button type="button" className="integration-wizard-drag"
        disabled={!(browser==='firefox'?xpi:folder)}
        onMouseDown={e=>{
          const path=browser==='firefox'?xpi:folder;
          if(e.button!==0 || !path)return;
          e.preventDefault();
          run(()=>invoke('start_drag_folder',{path}));
        }}>
        <ExtensionDragDemo firefox={browser==='firefox'}/>
        <strong>{browser==='firefox'?'Arrastar XPI para o Firefox':'Arrastar extensão para o navegador'}</strong>
      </button>}

      {error && <p className="integration-wizard-error" role="alert">{error}</p>}</div>
      <footer><div>{step===0 ? <button type="button" onClick={()=>setStep(2)}>Histórico</button> : <button type="button" onClick={()=>{setStep(0);setError('');void refreshConnections();}}><ArrowLeft size={16}/>Voltar às conexões</button>}</div>
        {step===1 && browser==='firefox' && xpi && <button type="button" onClick={()=>run(()=>service.openFile(xpi))}><Flame size={16}/>Instalar no Firefox</button>}
        <button type="button" className="integration-wizard-next" onClick={()=>step!==0?onClose():setStep(1)}>{step!==0?'Concluir':'Continuar'}{step!==0?<Check size={16}/>:<ArrowRight size={16}/>}</button></footer>
    </section>
  </div>,document.body);
}
