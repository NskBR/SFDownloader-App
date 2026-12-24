import {useState} from "react";
import {it,expect} from "vitest";
import {render, fireEvent} from "@testing-library/react";
import {LogoPicker} from "./LogoPicker";
import type {AppSettings} from "../../domain/settings";
import type {LogoColors} from "../../domain/logoColors";

function Editor() {
  const [colors,onColors] = useState<LogoColors>({});
  const [value,onChange] = useState<AppSettings["appLogo"]>("crema");
  const [adaptive,onAdaptive] = useState(false);
  const [source,onSource] = useState<"theme"|"accent">("accent");
  return <LogoPicker source={source} onSource={onSource} {...{colors,onColors,value,onChange,adaptive,onAdaptive}}/>;
}

it("keeps independent layers and restores the manual palette after adaptive mode",()=>{
  const view=render(<Editor/>);
  const click=(name:string)=>fireEvent.click(view.getByRole("button",{name}));
  fireEvent.click(view.container.querySelector("ellipse[rx='52'][data-layer=plate]")!);
  const restore = view.getByRole("button",{name:"Restaurar camada"}) as HTMLButtonElement;
  expect(restore.disabled).toBe(true);
  click("#ef4444");
  expect(restore.disabled).toBe(false);
  expect(view.container.querySelector("ellipse[rx='52'][data-layer=plate]")?.getAttribute("style")).toContain("#ef4444");
  fireEvent.click(view.getByRole("switch"));
  expect(view.getByRole("button",{name:"Cor de destaque"}).getAttribute("aria-pressed")).toBe("true");
  click("Paleta do tema");
  expect(view.getByRole("button",{name:"Paleta do tema"}).getAttribute("aria-pressed")).toBe("true");
  click("Cor de destaque");
  expect(view.queryByText("Restaurar camada")).toBeNull();
  click("Rosé");
  expect(view.queryByRole("switch")).toBeNull();
  click("SF original");
  fireEvent.click(view.getByRole("switch"));
  click("Letra F");
  click("#10b981");
  click("Crema");
  click("Pires");
  expect(view.getByText("#EF4444")).toBeTruthy();
  click("Restaurar camada");
  click("Voltar às partes");
  click("Contorno do raio");
  click("#10b981");
  const range=view.getByRole("slider",{name:"Espessura do contorno"});
  const stroke=()=>view.container.querySelector('[data-layer="boltOutline"]');
  fireEvent.change(range,{target:{value:"3"}});
  expect(stroke()?.getAttribute("stroke-width")).toBe("6");
  expect(stroke()?.getAttribute("stroke")).toBe("#10b981");
  fireEvent.change(range,{target:{value:"0"}});
  expect(stroke()).toBeNull();
  click("Restaurar camada");
  click("SF original");
  click("Letra F");
  expect(view.getByText("#10B981")).toBeTruthy();
});
