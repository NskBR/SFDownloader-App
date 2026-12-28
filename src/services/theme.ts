import {invoke} from "@tauri-apps/api/core";
import {applySavedWindowBorder} from "../domain/windowBorder";
import {backgroundIsLight} from "../domain/backgroundPalette";
import {resolveLocalTheme} from "./localThemes";
import { createGameTheme } from "../domain/testThemePresets";
import { applyTestTheme } from "./testThemes";
import { defaultTestTheme } from "../domain/settings";
import type { AppSettings, GradientConfig, GradientStop } from "../domain/settings";
import { applyFontSettings } from "../domain/appFonts";
import {normalizeRgbConfig,rgbFrame,type RgbConfig} from "../domain/rgbTheme";

import { suggestedAccent, settingsThemePresets, selectedSettingsThemeId } from "../domain/settingsThemes";
import { themeLogoColors, logoContrast, logoSurface, visibleLogoTone } from "../domain/logoColors";
import { brandAssets, resolveBrand, logoUrl, logoPixels, rgbLogoUrl } from "../domain/appLogo";

let nativeBrand: string | undefined;
let brandTimer: number | undefined;
function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function hexToHsl(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const full =
    clean.length === 3
      ? clean.split("").map((c) => c + c).join("")
      : clean.padEnd(6, "0").slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const light = (max + min) / 2;
  let hue = 0;
  let sat = 0;
  const delta = max - min;
  if (delta !== 0) {
    sat = light > 0.5 ? delta / (2 - max - min) : delta / (max + min);
    switch (max) {
      case r: hue = ((g - b) / delta) % 6; break;
      case g: hue = (b - r) / delta + 2; break;
      default: hue = (r - g) / delta + 4; break;
    }
    hue *= 60;
    if (hue < 0) hue += 360;
  }
  return [hue, sat, light];
}

function hslToHex(h: number, s: number, l: number): string {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0; let g = 0; let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const toHex = (v: number) =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function applyIntensity(color: string, intensity: number): string {
  const [h, s, l] = hexToHsl(color);
  const factor = 0.45 + (clamp(intensity, 0, 100) / 100) * 0.85;
  return hslToHex(h, clamp(s * factor, 0, 1), l);
}

export function buildGradient(config: GradientConfig): string {
  if (!config || !config.stops || config.stops.length === 0) {
    return "var(--bg)";
  }
  if (config.stops.length === 1) {
    return config.stops[0].color || "#12151b";
  }
  const stopsStr = config.stops
    .map((stop) => `${stop.color || "#12151b"} ${Math.round(stop.position ?? 0)}%`)
    .join(", ");
  const angle = config.angle ?? 135;
  return config.type === "radial"
    ? `radial-gradient(circle at 40% 30%, ${stopsStr})`
    : `linear-gradient(${angle}deg, ${stopsStr})`;
}

const accentColors: Record<string, { base: string; solid: string; stop1: string; stop2: string; strong: string; soft: string }> = {
  lime:{base:'#a3e635',solid:'#a3e635',stop1:'#a3e635',stop2:'#bef264',strong:'#bef264',soft:'rgba(163,230,53,.16)'},
  teal:{base:'#2dd4bf',solid:'#2dd4bf',stop1:'#2dd4bf',stop2:'#5eead4',strong:'#5eead4',soft:'rgba(45,212,191,.16)'},
  indigo:{base:'#6366f1',solid:'#6366f1',stop1:'#6366f1',stop2:'#a5b4fc',strong:'#a5b4fc',soft:'rgba(99,102,241,.16)'},
  lavender:{base:'#c084fc',solid:'#c084fc',stop1:'#c084fc',stop2:'#d8b4fe',strong:'#d8b4fe',soft:'rgba(192,132,252,.16)'},
  rose:{base:'#fb7185',solid:'#fb7185',stop1:'#fb7185',stop2:'#fda4af',strong:'#fda4af',soft:'rgba(251,113,133,.16)'},
  silver:{base:'#cbd5e1',solid:'#cbd5e1',stop1:'#cbd5e1',stop2:'#e2e8f0',strong:'#e2e8f0',soft:'rgba(203,213,225,.16)'},
  // Cores Sólidas Únicas
  cyan:    { base: "#06b6d4", solid: "#06b6d4", stop1: "#06b6d4", stop2: "#22d3ee", strong: "#22d3ee", soft: "rgba(6, 182, 212, 0.16)" },
  emerald: { base: "#10b981", solid: "#10b981", stop1: "#10b981", stop2: "#34d399", strong: "#34d399", soft: "rgba(16, 185, 129, 0.16)" },
  amber:   { base: "#f59e0b", solid: "#f59e0b", stop1: "#f59e0b", stop2: "#fbbf24", strong: "#fbbf24", soft: "rgba(245, 158, 11, 0.16)" },
  red:     { base: "#ef4444", solid: "#ef4444", stop1: "#ef4444", stop2: "#f87171", strong: "#f87171", soft: "rgba(239, 68, 68, 0.16)" },
  blue:    { base: "#3b82f6", solid: "#3b82f6", stop1: "#3b82f6", stop2: "#60a5fa", strong: "#60a5fa", soft: "rgba(59, 130, 246, 0.16)" },
  violet:  { base: "#8b5cf6", solid: "#8b5cf6", stop1: "#8b5cf6", stop2: "#a78bfa", strong: "#a78bfa", soft: "rgba(139, 92, 246, 0.16)" },
  pink:    { base: "#ec4899", solid: "#ec4899", stop1: "#ec4899", stop2: "#f472b6", strong: "#f472b6", soft: "rgba(236, 72, 153, 0.16)" },
  coral:   { base: "#f97316", solid: "#f97316", stop1: "#f97316", stop2: "#fb923c", strong: "#fb923c", soft: "rgba(249, 115, 22, 0.16)" },

  // Gradientes de Destaque Futuristas
  gradient_sunset:    { base: "linear-gradient(135deg, #ff4500, #ff8c00)", solid: "#ff4500", stop1: "#ff4500", stop2: "#ff8c00", strong: "linear-gradient(135deg, #ff5722, #ffa000)", soft: "rgba(255, 69, 0, 0.18)" },
  gradient_cyberpunk: { base: "linear-gradient(135deg, #ec4899, #8b5cf6)", solid: "#ec4899", stop1: "#ec4899", stop2: "#8b5cf6", strong: "linear-gradient(135deg, #f472b6, #a78bfa)", soft: "rgba(236, 72, 153, 0.18)" },
  gradient_ocean:     { base: "linear-gradient(135deg, #06b6d4, #3b82f6)", solid: "#06b6d4", stop1: "#06b6d4", stop2: "#3b82f6", strong: "linear-gradient(135deg, #22d3ee, #60a5fa)", soft: "rgba(6, 182, 212, 0.18)" },
  gradient_aurora:    { base: "linear-gradient(135deg, #10b981, #06b6d4)", solid: "#10b981", stop1: "#10b981", stop2: "#06b6d4", strong: "linear-gradient(135deg, #34d399, #22d3ee)", soft: "rgba(16, 185, 129, 0.18)" },
  gradient_flow:      { base: "linear-gradient(135deg, #00f2fe, #7928ca, #ff007a, #00f2fe)", solid: "#7928ca", stop1: "#00f2fe", stop2: "#ff007a", strong: "linear-gradient(135deg, #00f2fe, #9333ea, #ff007a)", soft: "rgba(121, 40, 202, 0.25)" },

  // Compatibilidade legada
  ember:   { base: "#06b6d4", solid: "#06b6d4", stop1: "#06b6d4", stop2: "#22d3ee", strong: "#22d3ee", soft: "rgba(6, 182, 212, 0.16)" },
  green:   { base: "#10b981", solid: "#10b981", stop1: "#10b981", stop2: "#34d399", strong: "#34d399", soft: "rgba(16, 185, 129, 0.16)" },
};

let cosmicAnimationId: number | null = null;
let detachVisibility: (() => void) | undefined;

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function lerpColor(c1: [number, number, number], c2: [number, number, number], t: number): [number, number, number] {
  return [
    Math.round(c1[0] + (c2[0] - c1[0]) * t),
    Math.round(c1[1] + (c2[1] - c1[1]) * t),
    Math.round(c1[2] + (c2[2] - c1[2]) * t),
  ];
}

function startCosmicFlow(root: HTMLElement, config:RgbConfig, animate:boolean, animateAccent:boolean, animateBackground:boolean, accentConfig:RgbConfig) {
  root.dataset.rgbMotion = String(animate);

  stopCosmicFlow();
  let lastUpdate = 0;

  const frame = (time: number) => {
    if (time - lastUpdate > 16) {
      lastUpdate = time;
      if(animateBackground) root.style.setProperty("--rgb-bg",rgbFrame(config,time).background);
      if(animateAccent) {
        const {gradient,wash}=rgbFrame(accentConfig,time);
        root.style.setProperty("--rgb-strip",gradient);
        root.style.setProperty("--rgb-wash",wash);
      }
    }
    if (animate && !document.hidden) cosmicAnimationId = requestAnimationFrame(frame);
  };

  frame(20);
  if (animate) {
    const sync = () => {
      if (cosmicAnimationId !== null) cancelAnimationFrame(cosmicAnimationId);
      cosmicAnimationId = document.hidden ? null : requestAnimationFrame(frame);
    };
    document.addEventListener("visibilitychange", sync);
    detachVisibility = () => document.removeEventListener("visibilitychange", sync);
  }
}

function stopCosmicFlow() {
  detachVisibility?.();
  detachVisibility = undefined;
  if (cosmicAnimationId !== null) {
    cancelAnimationFrame(cosmicAnimationId);
    cosmicAnimationId = null;
  }
}

let localThemeRevision=0;
function saveSplashPalette(): void {
  const root = document.documentElement;
  if (!root.classList.contains("window-type-main")) return;
  const style = getComputedStyle(root);
  const token = (name: string) => style.getPropertyValue(name).trim();
  const themed = root.dataset.testTheme === "true";
  const palette = {
    background: themed ? token("--game-surface") || token("--surface") : token("--bg-fill"),
    surface: themed ? token("--game-raised") || token("--surface") : token("--surface"),
    text: token("--text"),
    accent: token("--ember-solid"),
    motion: root.dataset.interfaceMotion !== "false",
  };
  try { localStorage.setItem("sfd-startup-palette", JSON.stringify(palette)); } catch { /* Storage can be unavailable. */ }
}

// Only App's committed settings effect persists shortcuts. Preview calls stay local.
let savedIcon = "";
let iconQueue = Promise.resolve();
function syncSavedIcon(url: string) {
  if (savedIcon === url || import.meta.env.DEV) return;
  savedIcon = url;
  iconQueue = iconQueue.then(async () => {
    if (savedIcon !== url) return;
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    const sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256];
    const frames = new Uint8Array(sizes.reduce((total, n) => total + n * n * 4, 0));
    let offset = 0;
    for (const n of sizes) {
      canvas.width = canvas.height = n;
      ctx.drawImage(image, 0, 0, n, n);
      frames.set(ctx.getImageData(0, 0, n, n).data, offset);
      offset += n * n * 4;
    }
    if (savedIcon === url) await invoke("sync_saved_brand", frames);
  }).catch(error => {
    if (savedIcon === url) savedIcon = "";
    console.warn("Shortcut icon sync failed", error);
  });
}

export function applyThemeSettings(settings: AppSettings, persistIcon = false): void {
  const classic=settings.interfaceStyle==="classic98";
  document.documentElement.dataset.interfaceStyle=classic?"classic98":"default";
  applySavedWindowBorder(settings.windowBorder);
  const generation=++localThemeRevision;
  let customPalette: {accent:string;strong:string}|undefined;
  const applyBootTheme = (...args: Parameters<typeof applyTestTheme>) =>
    applyTestTheme(...args).then(() => {
      if (generation === localThemeRevision) {
        customPalette=args[0].appearance?.palette;
        if(settings.automaticAccent && !classic && !standardTypography && customPalette){
          const {accent:primary,strong}=customPalette;
          for(const name of ["--ember","--ember-solid","--ember-stop-1","--logo-accent-primary","--st-downloading"])
            root.style.setProperty(name,primary);
          for(const name of ["--ember-strong","--ember-stop-2","--logo-accent-secondary"])
            root.style.setProperty(name,strong);
          root.style.setProperty("--ember-soft",primary+"29");
        }
        syncControlTint();
        syncLogo();
        saveSplashPalette();
      }
    });
  if(classic){void applyBootTheme(defaultTestTheme,false);}
  else if(settings.localThemeId){void resolveLocalTheme(settings.localThemeId).then(theme=>{if(generation===localThemeRevision)void applyBootTheme(theme,settings.sidebarAnimation!==false);}).catch(error=>{console.error(error);if(generation===localThemeRevision)void applyBootTheme(defaultTestTheme,false);});}
  else void applyBootTheme(settings.gameTheme && settings.gameTheme !== "none" ? createGameTheme(settings.gameTheme,settings.themeWallpapers?.[settings.gameTheme]) : settings.testTheme ?? defaultTestTheme, settings.sidebarAnimation !== false);
  const standardTypography = !classic && !settings.localThemeId &&
    settings.gameTheme === "none" && !settings.testTheme.enabled;
  document.documentElement.dataset.standardTypography = String(standardTypography);
  applyFontSettings(classic ? "tahoma" : standardTypography && settings.fontFamily === "default" ? "segoe" : settings.fontFamily);
  const root = document.documentElement;
  root.dataset.interfaceMotion=String(settings.sidebarAnimation!==false);
  const controls=classic?"default":settings.windowControlsStyle??"default";
  if(root.dataset.windowControls!==controls){root.dataset.windowControls=controls;window.dispatchEvent(new Event('sf-window-controls'));}
  root.dataset.scrollbarStyle=settings.scrollbarStyle??"default";
  root.dataset.navigationPosition=settings.navigationPosition ?? "left";
  root.dataset.navigationLabels=String(settings.navigationLabels!==false);
  const fileStyle = settings.fileIconStyle && settings.fileIconStyle !== "auto"
    ? settings.fileIconStyle : classic ? "pixel" : "selo";
  if (document.documentElement.dataset.fileIconStyle !== fileStyle) {
    document.documentElement.dataset.fileIconStyle = fileStyle;
    window.dispatchEvent(new Event("sf-file-icon-style"));
  }
  const icons=classic?"retro98":settings.iconStyle??"filled";
  if(root.dataset.iconStyle!==icons){root.dataset.iconStyle=icons;window.dispatchEvent(new Event("sf-icon-style"));}
  root.dataset.appColor = settings.appColor;
  root.dataset.appcolor = settings.appColor;
  for (const token of ["--panel", "--surface", "--surface-2"]) root.style.removeProperty(token);
  const lightPreset=!settings.localThemeId && settings.gameTheme==='none' && !settings.testTheme.enabled && settings.interfaceGradient.enabled && settings.interfaceGradient.rgb!==true && backgroundIsLight(settings.interfaceGradient);
  const warmPalette = !classic && !settings.localThemeId && settings.gameTheme === "none" &&
    !settings.testTheme.enabled && settings.interfaceGradient.enabled && !settings.interfaceGradient.rgb &&
    settings.interfaceGradient.stops.length === 2 && settings.interfaceGradient.stops.every(
      stop => stop.color.toLowerCase() === settings.interfaceGradient.stops[0].color.toLowerCase()
    ) ? settings.interfaceGradient.stops[0].color.toLowerCase() : "";
  const paletteStops = settings.interfaceGradient.stops;
  const highContrast = settings.interfaceGradient.enabled && !settings.interfaceGradient.rgb &&
    paletteStops.length === 2 && paletteStops[0].color.toLowerCase() === "#0a0c10" && paletteStops[1].color.toLowerCase() === "#040507";
  root.dataset.flatSurfaces = String(!classic && !highContrast && !settings.localThemeId &&
    settings.gameTheme === "none" && !settings.testTheme.enabled);
  root.dataset.warmPalette = warmPalette === "#302e2c" ? "coal" : warmPalette === "#f2e9c8" ? "parchment" : "";
  root.dataset.theme=classic||lightPreset?'light':'midnight';
  const suggested=suggestedAccent(settings);
  const accent=suggested==="rgb"?"gradient_flow":suggested?"theme":settings.accentColor;
  const accentRgb=suggested==="rgb"?settings.rgbConfig:settings.accentRgbConfig;
  root.dataset.accent = accent;
  root.style.setProperty("--sf-weight-offset", String(settings.fontWeightOffset ?? 0));
  root.style.setProperty("--sf-font-scale", String((settings.fontScale ?? 100) / 100));
  root.style.setProperty("--ui-scale", `${settings.uiScale}`);

  const rgbTheme = settings.interfaceGradient.rgb !== false && !settings.localThemeId && settings.gameTheme === "none" && !settings.testTheme.enabled && settings.interfaceGradient.enabled && settings.interfaceGradient.stops[0]?.color.toLowerCase() === "#161125";
  // Accent and background are independent, including when only one uses RGB.
  const stops=suggested?.match(/#[a-f0-9]{6}/gi);
  const a = suggested && stops ? {
    base:suggested,solid:stops[0],stop1:stops[0],stop2:stops[stops.length-1],
    strong:suggested,soft:stops[0]+"29",
  } : accentColors[accent] ?? accentColors.ember;
  // Theme CSS can override individual UI tokens. Keep both logo stops from one selection.
  root.style.setProperty("--logo-accent-primary", a.stop1);
  root.style.setProperty("--logo-accent-secondary", a.base.startsWith("linear-gradient") ? a.stop2 : a.stop1);
  root.style.setProperty("--ember", a.base);
  root.style.setProperty("--ember-solid", a.solid);
  root.style.setProperty("--ember-stop-1", a.stop1);
  root.style.setProperty("--ember-stop-2", a.stop2);
  root.style.setProperty("--ember-strong", a.strong);
  root.style.setProperty("--ember-soft", a.soft);
  root.style.setProperty("--st-downloading", a.solid);
  if (!classic && (accent === "gradient_flow" || rgbTheme)) {
    startCosmicFlow(root, normalizeRgbConfig(settings.rgbConfig), settings.sidebarAnimation !== false && !window.matchMedia("(prefers-reduced-motion: reduce)").matches, accent === "gradient_flow", rgbTheme, normalizeRgbConfig(accentRgb));
  } else {
    stopCosmicFlow();
    root.dataset.rgbMotion = "false";
  }

  root.style.setProperty("--st-completed", "#00b884");
  root.style.setProperty("--st-failed", "#ef4444");
  root.style.setProperty("--st-cancelled", "#ef4444");
  root.style.setProperty("--st-paused", "#f59e0b");

  if (settings.interfaceGradient && settings.interfaceGradient.enabled) {
    if (!settings.localThemeId && (!settings.gameTheme || settings.gameTheme === "none") && !settings.testTheme?.enabled && settings.interfaceGradient.stops.length) {
      const [hue, saturation] = hexToHsl(settings.interfaceGradient.stops[0].color);
      root.style.setProperty("--panel", hslToHex(hue, saturation * .5, lightPreset ? .98 : .08));
      root.style.setProperty("--surface", hslToHex(hue, saturation * .4, lightPreset ? .96 : .11));
      root.style.setProperty("--surface-2", hslToHex(hue, saturation * .35, lightPreset ? .92 : .15));
    }
    root.dataset.gradient = "true";
    const gradStr = buildGradient(settings.interfaceGradient);
    root.style.setProperty("--bg-fill", gradStr);
    if(rgbTheme) root.style.setProperty("--bg-fill", "var(--rgb-bg)");
    const intensity = clamp(settings.interfaceGradient.intensity ?? 80, 0, 100) / 100;
    const overlayDarkness = (0.7 - intensity * 0.55).toFixed(2);
    root.style.setProperty("--gradient-overlay",lightPreset?"transparent":`rgba(0, 0, 0, ${overlayDarkness})`);
  } else {
    root.dataset.gradient = "false";
    root.style.setProperty("--bg-fill", settings.appColor === "slate" ? "#161A1E" : "var(--bg)");
    root.style.setProperty("--gradient-overlay", "transparent");
  }

  function syncControlTint() {
    if (classic || accent !== "gradient_flow") return;
    const {colors}=normalizeRgbConfig(accentRgb);
    const background=logoSurface(getComputedStyle(root)) ?? (lightPreset ? "#f5f6fa" : "#20252b");
    // Prefer an actual palette stop. Adjust only if the entire palette lacks contrast.
    const best=colors.reduce((a,b)=>logoContrast(a,background)>=logoContrast(b,background)?a:b);
    const tint=colors.find(c=>logoContrast(c,background)>=4.5) ?? visibleLogoTone(best,background,4.5);
    for (const token of ["--rgb-control-tint","--ember","--ember-solid","--ember-strong","--ember-stop-1","--ember-stop-2","--st-downloading"])
      root.style.setProperty(token,tint,"important");
    root.style.setProperty("--ember-soft",tint+"30","important");
  }
  syncControlTint();

  function syncLogo() {
    const gradient=settings.interfaceGradient;
    const preset=settingsThemePresets.find(item=>item.id===selectedSettingsThemeId(gradient));
    const stops=preset?.accent.match(/#[a-f0-9]{6}/gi) ?? gradient.stops.map(stop=>stop.color);
    const palette=classic?["#000080","#1084d0"]:standardTypography?stops:
      customPalette?[customPalette.accent,customPalette.strong]:[logoSurface(getComputedStyle(root))??"#3b82f6"];
    root.style.setProperty("--logo-theme-primary",palette[0]??"#3b82f6");
    root.style.setProperty("--logo-theme-secondary",palette[palette.length-1]??"#3b82f6");
    root.dataset.logoThemeRgb=String(rgbTheme && !classic);
    const brand = resolveBrand(settings.appLogo, classic, lightPreset);
    root.dataset.brand = brand;
    const colors = settings.logoAdaptive && (brand === "crema" || brand === "light" || brand === "original")
      ? themeLogoColors(getComputedStyle(root), lightPreset || classic,settings.logoColorSource) : settings.logoColors;
    const fromTheme=settings.logoColorSource==="theme";
    const rgb = settings.logoAdaptive && (fromTheme?rgbTheme:accent==="gradient_flow") && !classic;
    const renderLogo = (compact=false) => rgb
      ? rgbLogoUrl(brand, fromTheme?settings.rgbConfig:accentRgb, root.dataset.rgbMotion==="true", compact)
      : logoUrl(brand, colors, compact);
    const url = renderLogo();
    if (persistIcon) syncSavedIcon(renderLogo(true));
    root.dataset.brandUrl = url;
    root.style.setProperty("--app-logo", `url("${url}")`);
    if (nativeBrand !== url) {
      nativeBrand = url;
      window.clearTimeout(brandTimer);
      const sync = async () => {
        try {
          const pixels = url === brandAssets[brand] ? null : await logoPixels(renderLogo(true));
          if (nativeBrand === url) await invoke("set_interface_brand", { brand, pixels });
        } catch {
          if (nativeBrand === url) nativeBrand = undefined;
        }
      };
      if (url === brandAssets[brand]) void sync();
      else brandTimer = window.setTimeout(sync, 90);
    }
  }
  syncLogo();
}
