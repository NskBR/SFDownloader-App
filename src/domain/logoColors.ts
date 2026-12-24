export const layers = {
  cup: ["Xícara", "#068aff"], handle: ["Alça", "#5261ff"], coffee: ["Café", "#163a88"],
  plate: ["Pires", "#8136ff"], bolt: ["Raio", "#ffffff"], boltOutline: ["Contorno do raio", "#1552bf"],
  s: ["Letra S", "#02adfd"], f: ["Letra F", "#5551fb"], flash: ["Raio", "#9a1efc"],
} as const;
export type Layer = keyof typeof layers;
export type LogoColors = Partial<Record<Layer, string>> & { outlineWidth?: number };
export const groups: Record<"crema" | "original", Layer[]> = {
  crema: ["cup", "handle", "coffee", "plate", "bolt", "boltOutline"],
  original: ["s", "f", "flash"],
};

export function outlineWidth(colors:LogoColors, light:boolean) {
  return colors.outlineWidth ?? (light || colors.boltOutline ? 2.5 : 0);
}

export function normalizeLogoColors(input: unknown): LogoColors {
  const colors: LogoColors = {};
  if (input && typeof input === "object") {
    const width = (input as LogoColors).outlineWidth;
    if (typeof width === "number" && Number.isFinite(width))
      colors.outlineWidth = Math.max(0, Math.min(4, width));
    for (const id of Object.keys(layers) as Layer[]) {
      const color = (input as LogoColors)[id];
      if (typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color)) colors[id] = color;
    }
  }
  return colors;
}
function readAccent(raw: string) {
  const rgb = raw.match(/^rgba?\(\s*(\d+)[, ]+\s*(\d+)[, ]+\s*(\d+)/);
  if (rgb) return "#" + rgb.slice(1).map(n=>Number(n).toString(16).padStart(2,"0")).join("");
  if (/^#[\da-f]{3}$/i.test(raw)) return raw.replace(/[\da-f]/gi, c=>c+c);
  return /^#[\da-f]{6}$/i.test(raw) ? raw : undefined;
}

function tone(hex:string, amount:number) {
  return hex.replace(/[\da-f]{2}/gi, pair =>
    Math.round(parseInt(pair,16)*(1-Math.abs(amount))+Math.max(0,amount)*255).toString(16).padStart(2,"0"));
}

function luminance(hex:string) {
  const [r,g,b] = hex.slice(1).match(/../g)!.map(pair=>{
    const v = parseInt(pair,16)/255;
    return v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4;
  });
  return .2126*r+.7152*g+.0722*b;
}

export function logoContrast(a:string,b:string) {
  const x=luminance(a), y=luminance(b);
  return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
}

export function logoSurface(style:CSSStyleDeclaration) {
  for (const key of ["--surface","--panel","--bg"]) {
    const value=readAccent(style.getPropertyValue(key).trim());
    if (value) return value;
  }
}

export function visibleLogoTone(color:string, background:string, minimum=3) {
  if (logoContrast(color,background)>=minimum) return color;
  const direction=luminance(background)>.179 ? -1 : 1;
  for (let i=1;i<=40;i++) {
    const adjusted=tone(color,direction*i/40);
    if (logoContrast(adjusted,background)>=minimum) return adjusted;
  }
  return color;
}

export function themeLogoColors(style: CSSStyleDeclaration, light: boolean, source:"theme"|"accent"="accent"): LogoColors {
  const token = (name:string) => readAccent(style.getPropertyValue(name).trim());
  const primary = token("--logo-"+source+"-primary") ?? (source==="accent"?token("--ember-solid"):undefined) ?? "#068aff";
  const secondary = token("--logo-"+source+"-secondary") ?? primary;
  const background=logoSurface(style) ?? (light ? "#f5f6fa" : "#20252b");
  const visible=(color:string)=>visibleLogoTone(color,background);
  const cup=visible(primary);
  const dark=luminance(background)<.179;
  const ink=tone(primary,-.78);
  return {
    cup, handle:visible(tone(primary,-.22)), coffee:ink,
    plate:visible(tone(secondary,-.22)), bolt:"#ffffff",
    boltOutline: !dark || logoContrast(cup,"#ffffff")<3 ? ink : undefined,
    s:visible(tone(primary,dark ? .2 : -.22)), f:cup, flash:visible(tone(secondary,dark ? .16 : -.35)),
  };
}
