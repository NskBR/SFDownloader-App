import {defaultWindowBorder} from "./windowBorder";
import type { AppFont } from "./appFonts";
import {defaultRgbConfig} from "./rgbTheme";

export type SpeedUnit = "Mbps" | "MB/s";
export type AppTheme = "system" | "midnight" | "graphite" | "light";
export type AppLanguage = "pt-BR" | "en-US";
export type AccentColor =
  | "cyan"
  | "lime" | "teal" | "indigo" | "lavender" | "rose" | "silver"
  | "emerald"
  | "amber"
  | "red"
  | "blue"
  | "violet"
  | "pink"
  | "coral"
  | "gradient_sunset"
  | "gradient_cyberpunk"
  | "gradient_ocean"
  | "gradient_aurora"
  | "gradient_flow"
  | "ember"
  | "green";
export type AppColor = "slate" | "graphite" | "obsidian" | "mint" | "ocean" | "rose";

export interface GradientStop {
  color: string;
  position: number;
}

export interface GradientConfig {
  rgb?: boolean;
  enabled: boolean;
  type: "linear" | "radial";
  angle: number;
  intensity: number;
  stops: GradientStop[];
}

export interface CustomCategory {
  id: string;
  name: string;
  extensions: string[];
}

export const gameThemeIds = ["cyberpunk", "cs2", "star-citizen", "god-of-war-ragnarok", "valorant", "league-of-legends", "overwatch", "among-us", "gta-6", "gta-san-andreas", "the-last-of-us-2", "red-dead-redemption-2", "minecraft", "saitama", "naruto"] as const;
export type GameTheme = "none" | typeof gameThemeIds[number] | `catalog:${string}`;
export type ThemeVisualPreset = typeof gameThemeIds[number] | "naruto-baryon" | "hinata" | "botanical" | "local";
export interface ThemeAppearance {
  palette?:{surface:string;raised:string;accent:string;strong:string};
  geometry?:{window:string;cardRadius:string;navigationRadius:string};
  font?:string;
}

export interface TestThemeSettings {
  appearance?:ThemeAppearance;
  preset: "custom" | ThemeVisualPreset;
  enabled: boolean;
  imageId: string | null;
  css: string;
  darkness: number;
  panelOpacity: number;
  position: "center" | "left" | "right";
}

export const defaultTestTheme: TestThemeSettings = {
  preset: "custom", enabled: false, imageId: null, css: "", darkness: 50, panelOpacity: 85, position: "center",
};

export interface AppSettings {
  interfaceStyle?: "default" | "classic98";
  localThemeId?:string;
  themeWallpapers:Record<string,string>;
  rootDownloadFolder: string;
  autoOrganizeEnabled: boolean;
  organizeFoldersOnDemand: boolean;
  deleteArchiveAfterExtract: boolean;
  defaultSpeedValue: number;
  defaultSpeedUnit: SpeedUnit;
  maxConnectionsPerDownload: number;
  maxParallelDownloads: number;
  speedLimitDownloadMbps: number;
  theme: AppTheme;
  fontFamily: AppFont;
  fontScale: number;
  fontWeightOffset: number;
  testTheme: TestThemeSettings;
  gameTheme: GameTheme;
  cssThemesEnabled: boolean;
  defaultThemeInitialized: boolean;
  uiScale: number;
  startInTrayMode: boolean;
  launchOnStartup: boolean;
  language: AppLanguage;
  automaticAccent?: boolean;
  accentColor: AccentColor;
  appColor: AppColor;
  interfaceGradient: GradientConfig;
  rgbConfig?: import("./rgbTheme").RgbConfig;
  rgbProfiles?: import("./rgbTheme").RgbProfile[];
  accentRgbConfig?: import("./rgbTheme").RgbConfig;
  accentRgbProfiles?: import("./rgbTheme").RgbProfile[];
  customThemeProfiles?: import("./themeProfiles").ThemeProfile[];
  scrollbarStyle?:"default"|"thin"|"rounded"|"accent"|"glow"|"hidden";
  scrollInertia?:boolean;
  scrollInertiaStrength?:"soft"|"strong";
  sidebarAnimation: boolean;
  navigationPosition?: "left" | "right" | "top" | "bottom" | "titlebar";
  windowBorder?:import("./windowBorder").WindowBorder;
  navigationLabels?: boolean;
  iconStyle?: "filled" | "classic";
  logoAdaptive?: boolean;
  logoColorSource?: "theme" | "accent";
  logoColors?: import("./logoColors").LogoColors;
  fileIconStyle?: "auto" | "selo" | "objetos" | "pixel" | "linha" | "cristal" | "dobra" | "bloco" | "classic";
  appLogo?: "auto" | "crema" | "rose" | "original" | "classic98";
  windowControlsStyle?:"default"|"rounded"|"outlined"|"traffic"|"compact"|"minimal"|"xbox"|"playstation"|"nintendo"|"apple";
  customCategories: CustomCategory[];
  autoStartDownloads?: boolean;
  openFolderOnComplete?: boolean;
  completionSound?:string;
  completionSoundName?:string;
  playSoundOnComplete?: boolean;
  autoRenameDuplicates?: boolean;
  downloadPriority?: string;
  speedLimitText?: string;
  secondaryDownloadFolder?: string;
  secondaryFolderEnabled?: boolean;
}

export const defaultSettings: AppSettings = {
  interfaceStyle:"default",
  windowBorder:{...defaultWindowBorder},
  navigationPosition:"left", navigationLabels:true, iconStyle:"filled",
  accentRgbConfig: {...defaultRgbConfig,colors:[...defaultRgbConfig.colors]},
  accentRgbProfiles: [],
  customThemeProfiles: [],
  rgbConfig: {...defaultRgbConfig,colors:[...defaultRgbConfig.colors]},
  rgbProfiles: [],
  rootDownloadFolder: "",
  secondaryDownloadFolder: "",
  secondaryFolderEnabled: false,
  autoOrganizeEnabled: false,
  organizeFoldersOnDemand: false,
  deleteArchiveAfterExtract: false,
  defaultSpeedValue: 100,
  defaultSpeedUnit: "Mbps",
  maxConnectionsPerDownload: 8,
  maxParallelDownloads: 3,
  speedLimitDownloadMbps: 0,
  theme: "midnight",
  fontFamily: "default",
  fontScale: 100,
  fontWeightOffset: 0,
  testTheme: { ...defaultTestTheme },
  gameTheme: "none",
  themeWallpapers:{},
  cssThemesEnabled: false,
  defaultThemeInitialized: false,
  uiScale: 1.1,
  startInTrayMode: false,
  launchOnStartup: false,
  language: "pt-BR",
  automaticAccent: false,
  accentColor: "blue",
  appColor: "slate",
  interfaceGradient: {
    enabled: false,
    type: "linear",
    angle: 160,
    intensity: 40,
    stops: [
      { color: "#161A1E", position: 0 },
      { color: "#161A1E", position: 100 },
    ],
  },
  logoAdaptive: false,
  logoColorSource: "accent",
  logoColors: {},
  fileIconStyle: "auto",
  appLogo: "original",
  windowControlsStyle:"default",
  scrollbarStyle:"default",
  scrollInertia:false,
  scrollInertiaStrength:"soft",
  sidebarAnimation: true,
  customCategories: [
    { id: "cat-jogos", name: "Jogos", extensions: ["iso", "rom", "pkg"] },
    { id: "cat-series", name: "Séries", extensions: ["mkv", "mp4"] },
    { id: "cat-docs", name: "Documentos", extensions: ["pdf", "docx"] },
  ],
  autoStartDownloads: true,
  openFolderOnComplete: false,
  completionSound:"default",
  completionSoundName:"",
  playSoundOnComplete: true,
  autoRenameDuplicates: false,
  downloadPriority: "Alta",
  speedLimitText: "Sem limite",
};
