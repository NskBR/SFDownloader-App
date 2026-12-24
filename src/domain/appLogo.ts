import { normalizeRgbConfig, rgbVector, type RgbConfig } from "./rgbTheme";
import cupSvg from "../assets/sf-logo.svg?raw";
import lightSvg from "../assets/sf-logo-light.svg?raw";
import compactSvg from "../assets/sf-logo-taskbar.svg?raw";
import compactLightSvg from "../assets/sf-logo-taskbar-light.svg?raw";
import originalSvg from "../assets/sf-logo-original.svg?raw";
import {outlineWidth, groups, normalizeLogoColors, type LogoColors, type Layer} from "./logoColors";

import crema from "../assets/sf-logo.svg";
import light from "../assets/sf-logo-light.svg";
import rose from "../assets/sf-logo-rose.svg";
import original from "../assets/sf-logo-original.svg";
import classic98 from "../assets/sf-logo-98.svg";
import type { AppSettings } from "./settings";

export const brandAssets = { crema, light, rose, original, classic98 };

export function resolveBrand(value: AppSettings["appLogo"], classic: boolean, isLight: boolean) {
  const selected = !value || value === "auto" ? (classic ? "classic98" : "crema") : value;
  return selected === "crema" && (classic || isLight) ? "light" : selected;
}
export type Brand = keyof typeof brandAssets;
export function logoSvg(brand: Brand, input: LogoColors, compact = false) {
  const svg = brand === "original" ? originalSvg : brand === "light"
    ? (compact ? compactLightSvg : lightSvg) : (compact ? compactSvg : cupSvg);
  const colors = normalizeLogoColors(input);
  // Only local SVG templates and validated hex values enter the inline preview.
  return svg.replace(/<(?:path|ellipse) [^>]*data-layer="([a-z]+)"[^>]*\/>/g, (tag, key: Layer) => {
    if (key === "bolt") {
      if (tag.includes('fill="none"')) return "";
      const width = outlineWidth(colors,brand==="light");
      const fill = colors.bolt ? tag.replace('fill="#fff"', 'fill="'+colors.bolt+'"') : tag;
      if (!width) return fill;
      const path = tag.match(/ d="[^"]+"/)?.[0];
      return '<path data-layer="boltOutline"'+path+' fill="none" stroke="'+(colors.boltOutline ?? "#1552bf")+
        '" stroke-width="'+(width*2)+'" stroke-linejoin="round"/>'+fill;
    }
    const color = colors[key];
    if (!color || tag.includes('fill="none"') || tag.includes('stroke="white"')) return tag;
    const prop = key === "handle" ? "stroke" : "fill";
    const shade = tag.includes('rx="49"') ? .4 : key === "plate" && !tag.includes('rx="52"') ? -.32 : 0;
    const paint = shade === 0 ? color : color.replace(/[a-f0-9]{2}/gi, pair =>
      Math.round(parseInt(pair,16) * (1-Math.abs(shade)) + Math.max(0,shade)*255).toString(16).padStart(2,"0"));
    return tag.replace("/>", ' style="' + prop + ':' + paint + '"/>');
  });
}

export function logoUrl(brand: Brand, colors: LogoColors = {}, compact = false) {
  if (brand === "rose" || brand === "classic98") return brandAssets[brand];
  const keys = groups[brand === "original" ? "original" : "crema"];
  if (!keys.some(key => colors[key]) && !(brand!=="original" && colors.outlineWidth!==undefined)) return brandAssets[brand];
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(logoSvg(brand, colors, compact));
}

export async function logoPixels(url: string) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 32;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  ctx.drawImage(image,0,0,32,32);
  return Array.from(ctx.getImageData(0,0,32,32).data);
}


// One coordinate system for the whole mark, including the junction between F and bolt.
export function rgbLogoUrl(brand: Brand, input: RgbConfig | undefined, animate: boolean, compact = false) {
  if (brand === "classic98" || brand === "rose") return brandAssets[brand];
  const config = normalizeRgbConfig(input);
  const original = brand === "original";
  const size = original ? 780 : 114;
  const delta = rgbVector(config.angle, size, size);
  const x = original ? 658 : 53, y = original ? 631 : 64;
  const moving = animate && !compact;
  const direction = config.reverse ? -1 : 1;
  // The RGB gradient uses the exact stops selected in the editor.
  const palette = config.colors;
  const colors = moving ? [...palette, palette[0]] : palette;
  const stops = colors.map((color,i) =>
    `<stop offset="${i/(colors.length-1)}" stop-color="${color}"/>`).join("");
  const motion = moving
    ? `<animateTransform attributeName="gradientTransform" type="translate" from="0 0" to="${direction*delta.x} ${direction*delta.y}" dur="${config.duration}s" calcMode="linear" repeatCount="indefinite"/>` : "";
  const gradient = `<linearGradient id="sf-spectrum" gradientUnits="userSpaceOnUse" spreadMethod="${moving?"repeat":"pad"}" x1="${x-delta.x/2}" y1="${y-delta.y/2}" x2="${x+delta.x/2}" y2="${y+delta.y/2}">${stops}${motion}</linearGradient>`;
  let svg = logoSvg(brand, brand==="crema" ? {boltOutline:"#17203b"} : {}, compact).replace("</defs>",gradient+"</defs>");
  if (original) {
    svg = svg.replace("url(#brand-gradient)", "url(#sf-spectrum)");
  } else {

    svg = svg.replace(/url\(#(handle|plate|glaze)\)/g,"url(#sf-spectrum)")
      .replace("#1552bf","#253969").replace("#6329df","#302964").replace("#5725c9","#312956")
      .replace("#65edff","#ddf5ff").replace("#163a88","#17203b");
  }
  return "data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg);
}
