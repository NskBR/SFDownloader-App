import "../../styles/tooltips.css";

// One delegated tooltip per webview, including controls mounted in dialog portals.
export function installTooltips() {
  const controller = new AbortController();
  const {signal} = controller;
  const tip = document.createElement("div");
  tip.className = "sf-tooltip";
  tip.id = "sf-control-tooltip";
  tip.setAttribute("role","tooltip");
  tip.setAttribute("popover","manual");
  let anchor:Element|null=null;
  let timeout=0;
  let label="";
  let viaFocus=false;
  const observer=new MutationObserver(()=>{
    const updated=anchor?.getAttribute("data-tooltip");
    if(updated && updated!==label && anchor?.classList.contains("titlebar-extension-button")){
      label=updated;
      if(tip.isConnected){tip.textContent=label;position();}
    }
    if (!anchor?.isConnected || (anchor.hasAttribute("data-tooltip") ? anchor.getAttribute("data-tooltip")!==label : anchor.getAttribute("title")!=="") || anchor.closest("dialog:not([open])")) hide();
  });

  function hide() {
    clearTimeout(timeout);
    observer.disconnect();
    tip.remove();
    if (!anchor) return;
    if (anchor.getAttribute("title")==="") anchor.setAttribute("title",label);
    const ids=anchor.getAttribute("aria-describedby")?.split(" ").filter(id=>id!==tip.id);
    if (ids?.length) anchor.setAttribute("aria-describedby",ids.join(" "));
    else anchor.removeAttribute("aria-describedby");
    anchor=null;
  }
  function show() {
    if(!anchor?.isConnected) return hide();
    const dialog=anchor.closest("dialog");
    if (dialog) {
      if (!dialog.open) return hide();
      observer.observe(dialog,{attributes:true,attributeFilter:["open"]});
    }
    tip.textContent=label;
    (dialog??document.body).append(tip);
    tip.showPopover?.();
    position();
    if(anchor.getAttribute("aria-label")!==label){
      anchor.setAttribute("aria-describedby",[anchor.getAttribute("aria-describedby"),tip.id].filter(Boolean).join(" "));
    }
    observer.observe(document.body,{childList:true,subtree:true});
  }
  function position() {
    if(!anchor)return;
    const rect=anchor.getBoundingClientRect();
    const {width,height}=tip.getBoundingClientRect();
    const left=Math.max(6,Math.min(innerWidth-width-6,rect.left+(rect.width-width)/2));
    const top=rect.top>=height+10?rect.top-height-8:rect.bottom+8;
    tip.style.left=left+"px";
    tip.style.top=Math.max(6,Math.min(innerHeight-height-6,top))+"px";
  }
  function enter(event:Event) {
    if(!(event.target instanceof Element)) return;
    const next=event.target.closest("[title],[data-tooltip]");
    if(next===anchor) return;
    hide();
    if(!next || next.closest(".torrent-tooltip-icon,[role=tooltip]")) return;
    if(next.hasAttribute("data-tooltip-overflow") && next.scrollWidth <= next.clientWidth && next.scrollHeight <= next.clientHeight) return;
    label=next.getAttribute("data-tooltip")??next.getAttribute("title")??"";
    if(!label.trim()) return;
    anchor=next;
    viaFocus=event.type==="focusin";
    if (!anchor.hasAttribute("data-tooltip")) anchor.setAttribute("title","");
    observer.observe(anchor,{attributes:true,attributeFilter:["title","data-tooltip"]});
    timeout=window.setTimeout(show,event.type==="focusin"?120:350);
  }
  function leave(event:MouseEvent|FocusEvent) {
    if(event.type==="focusout" && !viaFocus) return;
    if(event.type==="pointerout" && viaFocus) return;
    if(event.relatedTarget instanceof Node && anchor?.contains(event.relatedTarget)) return;
    hide();
  }
  document.addEventListener("pointerover",e=>{if(e.pointerType!=="touch")enter(e);},{signal});
  document.addEventListener("pointerout",leave,{signal});
  document.addEventListener("focusin",e=>{if(e.target instanceof Element && e.target.matches(":focus-visible"))enter(e);},{signal});
  document.addEventListener("focusout",leave,{signal});
  document.addEventListener("pointerdown",hide,{capture:true,signal});
  document.addEventListener("scroll",event=>{
    if(event.target instanceof Node && event.target.contains(anchor)) hide();
  },{capture:true,signal});
  document.addEventListener("keydown",e=>{if(e.key==="Escape")hide();},{signal});
  window.addEventListener("blur",hide,{signal});
  window.addEventListener("resize",hide,{signal});
  return ()=>{controller.abort();hide();};
}
