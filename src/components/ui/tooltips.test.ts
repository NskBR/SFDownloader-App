import {expect,it,vi} from "vitest";
import {installTooltips} from "./tooltips";

it("keeps hover text readable during background updates until the pointer leaves",()=>{
  vi.useFakeTimers();
  const dispose=installTooltips();
  const info=document.createElement("button");
  const list=document.createElement("div");
  info.dataset.tooltip="O pacote do Firefox aguarda assinatura";
  document.body.append(info,list);
  try {
    info.dispatchEvent(new MouseEvent("pointerover",{bubbles:true}));
    vi.advanceTimersByTime(500);
    list.dispatchEvent(new FocusEvent("focusout",{bubbles:true}));
    list.dispatchEvent(new Event("scroll"));
    vi.advanceTimersByTime(15000);
    expect(document.querySelector("[role=tooltip]")?.textContent).toBe(info.dataset.tooltip);
    info.dispatchEvent(new MouseEvent("pointerout",{bubbles:true}));
    expect(document.querySelector("[role=tooltip]")).toBeNull();
  } finally {
    dispose();
    info.remove();
    list.remove();
    vi.useRealTimers();
  }
});
