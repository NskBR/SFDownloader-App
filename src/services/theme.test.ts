import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import {defaultSettings,type AppSettings} from '../domain/settings';
import {applyThemeSettings} from './theme';
vi.mock('./testThemes',()=>({applyTestTheme:vi.fn(async () => {})}));
vi.mock('./localThemes',()=>({resolveLocalTheme:vi.fn()}));
vi.mock('../domain/appFonts',()=>({applyFontSettings:vi.fn()}));
const frames=new Map<number,FrameRequestCallback>();let sequence=0;
beforeEach(()=>{
  frames.clear();document.documentElement.removeAttribute('style');
  vi.stubGlobal('matchMedia',()=>({matches:false}));
  vi.stubGlobal('requestAnimationFrame',(cb:FrameRequestCallback)=>{frames.set(++sequence,cb);return sequence;});
  vi.stubGlobal('cancelAnimationFrame',(id:number)=>frames.delete(id));
});
afterEach(()=>{applyThemeSettings(defaultSettings);vi.unstubAllGlobals();});
const tick=()=>{const pending=[...frames.values()];frames.clear();pending.forEach(cb=>cb(1000));};
const rgbSettings=(accentColor:AppSettings['accentColor']):AppSettings=>({...defaultSettings,accentColor,interfaceGradient:{...defaultSettings.interfaceGradient,enabled:true,rgb:true,stops:[{color:'#161125',position:0},{color:'#080e16',position:100}]}});
it('animates the RGB background without changing a solid accent',()=>{
  applyThemeSettings(rgbSettings('red'));
  const root=document.documentElement;
  const previous=root.style.getPropertyValue('--rgb-bg');tick();
  expect(root.style.getPropertyValue('--rgb-bg')).not.toBe(previous);
  expect(root.style.getPropertyValue('--ember-solid')).toBe('#ef4444');
  expect(root.dataset.accent).toBe('red');
});
it('allows RGB accent independently of the background and restores a solid accent immediately',()=>{
  applyThemeSettings({...defaultSettings,accentColor:'gradient_flow'});tick();
  expect(document.documentElement.style.getPropertyValue('--bg-fill')).toBe('#161A1E');
  expect(document.documentElement.style.getPropertyValue('--ember-solid')).toMatch(/^#/);
  applyThemeSettings(rgbSettings('blue'));tick();
  expect(document.documentElement.style.getPropertyValue('--ember-solid')).toBe('#3b82f6');
});

it('switches light presets back to dark without changing the selected accent',()=>{
 const settings={...defaultSettings,accentColor:'red' as const,interfaceGradient:{...defaultSettings.interfaceGradient,enabled:true,stops:[{color:'#f2f5fa',position:0},{color:'#e4eaf3',position:100}]}};
 applyThemeSettings(settings);expect(document.documentElement.dataset.theme).toBe('light');expect(document.documentElement.style.getPropertyValue('--gradient-overlay')).toBe('transparent');expect(document.documentElement.style.getPropertyValue('--ember-solid')).toBe('#ef4444');
 applyThemeSettings(defaultSettings);expect(document.documentElement.dataset.theme).toBe('midnight');
});
it('applies layout and icon preferences independently from the palette',()=>{
 const listener=vi.fn();window.addEventListener('sf-icon-style',listener);
 applyThemeSettings({...defaultSettings,navigationPosition:'bottom',navigationLabels:false,iconStyle:'classic'});
 expect(document.documentElement.dataset.navigationPosition).toBe('bottom');expect(document.documentElement.dataset.navigationLabels).toBe('false');expect(document.documentElement.dataset.iconStyle).toBe('classic');expect(listener).toHaveBeenCalled();window.removeEventListener('sf-icon-style',listener);
});

it('adapts custom white backgrounds and restores the previous palette on cancel',()=>{
 const white={...defaultSettings,interfaceGradient:{...defaultSettings.interfaceGradient,rgb:false,enabled:true,stops:[{color:'#ffffff',position:0},{color:'#fafafa',position:100}]}};
 applyThemeSettings(white);expect(document.documentElement.dataset.theme).toBe('light');expect(document.documentElement.style.getPropertyValue('--surface')).toBe('#f5f5f5');
 applyThemeSettings(defaultSettings);expect(document.documentElement.dataset.theme).toBe('midnight');expect(document.documentElement.style.getPropertyValue('--surface')).toBe('');
});

it('previews classic skin without overwriting the saved modern appearance',()=>{
 const saved={...defaultSettings,accentColor:'red' as const,windowControlsStyle:'apple' as const,iconStyle:'filled' as const};
 applyThemeSettings({...saved,interfaceStyle:'classic98'});
 expect(document.documentElement.dataset.interfaceStyle).toBe('classic98');
 expect(document.documentElement.dataset.theme).toBe('light');
 expect(document.documentElement.dataset.windowControls).toBe('default');
 applyThemeSettings(saved);
 expect(document.documentElement.dataset.interfaceStyle).toBe('default');
 expect(document.documentElement.style.getPropertyValue('--ember-solid')).toBe('#ef4444');
 expect(saved.windowControlsStyle).toBe('apple');
});

it('previews a selected logo, restores automatic mode and adapts Crema to light backgrounds', () => {
  const root = document.documentElement;
  applyThemeSettings({...defaultSettings, appLogo:'rose'});
  expect(root.dataset.brand).toBe('rose');
  applyThemeSettings({...defaultSettings, interfaceStyle:'classic98', appLogo:'original'});
  expect(root.dataset.brand).toBe('original');
  applyThemeSettings({...defaultSettings, interfaceStyle:'classic98', appLogo:'auto'});
  expect(root.dataset.brand).toBe('classic98');
  applyThemeSettings({...defaultSettings, interfaceStyle:'classic98', appLogo:'crema'});
  expect(root.dataset.brand).toBe('light');
  applyThemeSettings(defaultSettings);
  expect(root.dataset.brand).toBe('original');
});
it("uses the accent only for editable logos and restores the chosen layer",()=>{
  const settings = {...defaultSettings,appLogo:"crema" as const,logoColors:{cup:"#abcdef"},logoAdaptive:true};
  const url=()=>decodeURIComponent(document.documentElement.dataset.brandUrl!);
  applyThemeSettings({...settings,accentColor:"red"});
  const red=url();
  expect(red).not.toContain("#abcdef");
  applyThemeSettings({...settings,accentColor:"blue"});
  expect(url()).not.toBe(red);
  applyThemeSettings({...settings,logoAdaptive:false});
  expect(url()).toContain("#abcdef");
  applyThemeSettings({...settings,appLogo:"rose"});
  const rose=url();
  applyThemeSettings({...settings,appLogo:"rose",accentColor:"red"});
  expect(url()).toBe(rose);
});
it("uses one continuous RGB gradient across the original mark",()=>{
 const settings={...defaultSettings,appLogo:"original" as const,logoAdaptive:true,accentColor:"gradient_flow" as const,accentRgbConfig:{colors:["#112233","#445566"],duration:12,reverse:false,angle:90}};
 applyThemeSettings(settings);
 const svg=decodeURIComponent(document.documentElement.dataset.brandUrl!);
 expect(svg).toContain('fill="url(#sf-spectrum)"');
 expect(svg).toContain('spreadMethod="repeat"');
 expect(svg).toContain('type="translate"');
 expect(svg).toContain('offset="1" stop-color="#112233"');
 applyThemeSettings({...settings,sidebarAnimation:false});
 expect(decodeURIComponent(document.documentElement.dataset.brandUrl!)).not.toContain("<animate");
});

it('keeps compact RGB controls steady while wide gradients move',()=>{
  applyThemeSettings({...defaultSettings,accentColor:'gradient_flow',accentRgbConfig:{colors:['#000000','#ff9999'],duration:6,angle:90,reverse:false}});
  const style=document.documentElement.style;
  const gradient=style.getPropertyValue('--rgb-strip');
  expect(style.getPropertyValue('--ember-solid')).toBe('#ff9999');
  tick();
  expect(style.getPropertyValue('--rgb-strip')).not.toBe(gradient);
  expect(style.getPropertyValue('--ember-solid')).toBe('#ff9999');
});

it('keeps the outline independent of scrollbar, motion, logo and window buttons',()=>{
  const root=document.documentElement;
  for(const effect of ['solid','neon','rgb'] as const){
    const windowBorder={...defaultSettings.windowBorder!,enabled:true,effect,width:4,shape:'cut' as const};
    for(const scrollbarStyle of ['glow','hidden','thin','accent','rounded','default'] as const){
      applyThemeSettings({...defaultSettings,windowBorder,scrollbarStyle,
        sidebarAnimation:scrollbarStyle!=='hidden',appLogo:'rose',windowControlsStyle:'apple'});
      expect(root.dataset.scrollbarStyle).toBe(scrollbarStyle);
      expect(root.dataset.windowBorder).toBe(effect);
      expect(root.dataset.windowShape).toBe('cut');
      expect(root.style.getPropertyValue('--custom-border-width')).toBe('4px');
    }
  }
});

it("keeps the theme logo independent of manual accent changes",()=>{
  const settings:AppSettings={...defaultSettings,appLogo:"crema",logoAdaptive:true,logoColorSource:"theme",accentColor:"red"};
  const url=()=>document.documentElement.dataset.brandUrl;
  applyThemeSettings(settings);
  const original=url();
  applyThemeSettings({...settings,accentColor:"green"});
  expect(url()).toBe(original);
  applyThemeSettings({...settings,logoColorSource:"accent"});
  expect(url()).not.toBe(original);
});

it("uses the suggested theme color and restores the manual accent",()=>{
  const settings:AppSettings={...defaultSettings,accentColor:"red",automaticAccent:true,
    interfaceGradient:{...defaultSettings.interfaceGradient,enabled:true,stops:[{color:"#f6f1ff",position:0},{color:"#ded2f9",position:100}]}};
  const accent=()=>document.documentElement.style.getPropertyValue("--ember-solid");
  applyThemeSettings(settings);
  expect(accent()).toBe("#7440b4");
  applyThemeSettings({...settings,interfaceGradient:{...settings.interfaceGradient,enabled:false}});
  expect(accent()).toBe("#3b82f6");
  applyThemeSettings({...settings,automaticAccent:false});
  expect(accent()).toBe("#ef4444");
});
