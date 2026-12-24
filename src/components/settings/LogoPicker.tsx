import { useState } from "react";
import { ChevronLeft, ChevronRight } from "../icons";
import { rgbLogoUrl, logoSvg, logoUrl, resolveBrand } from "../../domain/appLogo";
import { outlineWidth, themeLogoColors, groups, layers, type Layer, type LogoColors } from "../../domain/logoColors";
import type { AppSettings } from "../../domain/settings";
import "../../styles/logo-editor.css";

type Choice = NonNullable<AppSettings["appLogo"]>;
type Props = {
  rgb?: boolean;
  rgbConfig?: AppSettings["accentRgbConfig"];
  adaptive?: boolean;
  source?: AppSettings["logoColorSource"];
  onSource: (source:"theme"|"accent")=>void;
  themeRgbConfig?: AppSettings["rgbConfig"];
  onAdaptive: (enabled:boolean) => void;
  value?: Choice;
  colors?: LogoColors;
  onChange: (id: Choice) => void;
  onColors: (colors: LogoColors) => void;
};

const swatches = ["#06b6d4","#3b82f6","#8b5cf6","#ec4899","#ef4444","#f59e0b","#10b981","#ffffff","#182135"];

export function LogoPicker({value = "auto", colors: saved = {}, rgb, rgbConfig, themeRgbConfig, source="accent", onSource, adaptive, onAdaptive, onChange, onColors}: Props) {
  const root = document.documentElement.dataset;
  const light = root.theme === "light";
  const colors = adaptive ? themeLogoColors(getComputedStyle(document.documentElement), light,source) : saved;
  const brand = resolveBrand(value, root.interfaceStyle === "classic98", light);
  const preview = (id:typeof brand) => adaptive && (source==="theme"?root.logoThemeRgb==="true":rgb)
    ? rgbLogoUrl(id, source==="theme"?themeRgbConfig:rgbConfig, root.rgbMotion === "true") : logoUrl(id,colors);
  const base = brand === "light" ? "crema" : brand;
  const [selected, select] = useState<Layer | null>(null);
  const ids = base === "crema" || base === "original" ? groups[base] : [];
  const active = selected && ids.includes(selected) ? selected : null;
  const color = (id: Layer) => colors[id] ?? layers[id][1];
  const reset = (keys: Layer[]) => {
    const next = {...colors};
    for (const key of keys) delete next[key];
    if (keys.includes("boltOutline")) delete next.outlineWidth;
    onColors(next);
  };
  const width = outlineWidth(colors,brand==="light");
  const modified = (id:Layer) => !!colors[id] || (id==="boltOutline" && colors.outlineWidth!==undefined);
  const paint = (hex: string) => {
    if (!active) return;
    const next = {...saved, [active]: hex};
    if (active==="boltOutline" && !width) next.outlineWidth=2.5;
    onColors(next);
  };
  return <section className="window-controls-picker logo-editor">
    <h3>Logo do aplicativo</h3>
    <p>Escolha a marca da interface, da barra de tarefas e da bandeja.</p>
    <div className="logo-choices">
      {(["original","crema"] as const).map(id =>
        <button key={id} type="button" aria-pressed={value === id} onClick={() => {
          onChange(id); select(null);
        }}>
          <img width="32" height="32" alt="" src={preview(resolveBrand(id,false,light))}/>
          {id === "original" ? "SF original" : "Crema"}
        </button>)}
    </div>
    <div className="logo-other">
      {(["auto","rose","classic98"] as const).map(id=>
        <button type="button" key={id} aria-pressed={value===id} onClick={()=>{select(null);onChange(id);}}>
          {id==="auto" ? "Automático" : id==="rose" ? "Rosé" : "Clássico 98"}
        </button>)}
    </div>
    {ids.length > 0 && <label className="navigation-label-option logo-adaptive">
      <span><strong>Adaptar ao tema</strong><small>Escolha de onde vêm as cores da logo.</small></span>
      <input className="navigation-label-switch" type="checkbox" role="switch" checked={!!adaptive} onChange={e=>onAdaptive(e.target.checked)}/>
    </label>}
    {ids.length > 0 && adaptive && <div className="logo-source" role="group" aria-label="Cores da logo">
      <button type="button" aria-pressed={source==="theme"} onClick={()=>onSource("theme")}>Paleta do tema</button>
      <button type="button" aria-pressed={source==="accent"} onClick={()=>onSource("accent")}>Cor de destaque</button>
    </div>}
    {ids.length > 0 && adaptive && <div className="logo-art"><img width="116" height="116" alt="Prévia da logo" src={preview(brand)}/></div>}
    {ids.length > 0 && !adaptive && <>
      <p>Clique na parte que deseja colorir.</p>
      <div className="logo-stage">
        <div className="logo-art" aria-hidden="true" onClick={event => {
          const id = (event.target as Element).closest("[data-layer]")?.getAttribute("data-layer") as Layer;
          if (ids.includes(id)) select(id);
        }} dangerouslySetInnerHTML={{__html:logoSvg(brand,colors)}}/>
        {!active ? <div className="logo-layers">
          {ids.map(id => <button type="button" key={id} onClick={()=>select(id)}>
            <i style={{background:color(id)}}/>{layers[id][0]}<ChevronRight size={15}/>
          </button>)}
        </div> : <div className="logo-paint">
          <button type="button" className="logo-back" onClick={()=>select(null)} aria-label="Voltar às partes">
            <ChevronLeft size={16}/>{layers[active][0]}
          </button>
          <div className="logo-swatches">
            {[...swatches,"#fb923c"].map(hex=><button key={hex} type="button" aria-label={hex} aria-pressed={colors[active]===hex}
              style={{background:hex}} onClick={()=>paint(hex)}/>)}
          </div>
          <label className="logo-custom">
            <i style={{background:color(active)}}/>{colors[active]?.toUpperCase() ?? "Outra cor"}
            <input type="color" aria-label="Cor personalizada" value={color(active)} onChange={e=>paint(e.target.value)}/>
          </label>
          {active==="boltOutline" && <label className="logo-width">
            <span>Espessura</span><output>{width ? width.toLocaleString("pt-BR")+" px" : "Sem contorno"}</output>
            <input type="range" aria-label="Espessura do contorno" min="0" max="4" step="0.5" value={width}
              onChange={event=>onColors({...saved,outlineWidth:event.currentTarget.valueAsNumber})}/>
          </label>}
        </div>}
      </div>
      <button type="button" className="logo-reset"
        disabled={active ? !modified(active) : !ids.some(modified)}
        onClick={()=>reset(active ? [active] : ids)}>
        {active ? "Restaurar camada" : "Restaurar cores da logo"}
      </button>
    </>}
  </section>;
}
