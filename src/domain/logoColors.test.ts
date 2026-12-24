import {expect,it} from "vitest";
import {logoContrast,themeLogoColors} from "./logoColors";
import {logoUrl,rgbLogoUrl} from "./appLogo";

it.each(["#302e2c","#101012","#f2e9c8","#ffffff"])("keeps adaptive layers visible on %s",background=>{
  const style=document.createElement("div").style;
  style.setProperty("--surface",background);
  for (const accent of ["#d78ca2","#000000","#ffffff","#ffcc00","#111122","#00ddff"]) {
    style.setProperty("--ember-solid",accent);
    const palette=themeLogoColors(style,false);
    for (const key of ["cup","plate","handle","s","f","flash"] as const)
      expect(logoContrast(palette[key]!,background)).toBeGreaterThanOrEqual(3);
    expect(palette.bolt).toBe("#ffffff");
    if (logoContrast(palette.cup!,"#ffffff")<3) {
      for (const compact of [true,false])
        expect(decodeURIComponent(logoUrl("crema",palette,compact))).toContain('data-layer="boltOutline"');
    }
  }
});

it('isolates the selected logo accent from palette overrides',()=>{
  const style=document.createElement('div').style;
  style.setProperty('--surface','#17191d');
  style.setProperty('--logo-accent-primary','#ff8899');
  style.setProperty('--logo-accent-secondary','#ff8899');
  const solid=themeLogoColors(style,false);
  style.setProperty('--ember-solid','#00ff00');
  style.setProperty('--ember-stop-2','#ffff00');
  expect(themeLogoColors(style,false)).toEqual(solid);
  style.setProperty('--logo-accent-secondary','#55dddd');
  const gradient=themeLogoColors(style,false);
  expect(gradient.cup).toBe(solid.cup);
  expect(gradient.plate).not.toBe(solid.plate);
});

it('keeps red and black RGB stops on dark surfaces',()=>{
 const root=document.documentElement;
 const previous=root.style.getPropertyValue('--surface');
 root.style.setProperty('--surface','#111111');
 try {
  for(const brand of ['original','crema','light'] as const){
   for(const compact of [false,true]){
    const svg=decodeURIComponent(rgbLogoUrl(brand,{colors:['#ff0000','#000000'],duration:6,angle:90,reverse:false},true,compact));
    expect(svg).toContain('stop-color="#ff0000"');
    expect(svg).toContain('stop-color="#000000"');
   }
  }
 } finally {root.style.setProperty('--surface',previous);}
});
