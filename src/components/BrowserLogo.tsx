import {invoke} from "@tauri-apps/api/core";
import {useEffect, useState} from "react";
import {Globe} from "./icons";

type Icons = Record<string,string>;
let lookup: Promise<Icons> | undefined;

export function BrowserLogo({name,size=24}:{name:string;size?:number}) {
  const [icons,setIcons]=useState<Icons>({});
  useEffect(()=>{
    let active=true;
    lookup ??= invoke<Icons>("browser_icons").catch(()=>({}));
    void lookup.then(result=>{if(active)setIcons(result);});
    return ()=>{active=false;};
  },[]);
  const src=icons?.[name];
  return typeof src==="string" && src.startsWith("data:image/png;base64,")
    ? <img src={src} alt="" width={size} height={size} style={{flexShrink:0,objectFit:"contain"}}/>
    : <Globe size={size} aria-hidden="true"/>;
}
