import {watchEffect} from "vue";
import {pluginState} from "./packs";

export function applyPluginThemes(){
  const sheet=document.createElement("style");
  document.head.append(sheet);
  watchEffect(()=>{
    const state=pluginState.value;
    const pack=state.packs.find(p=>p.enabled && p.theme);
    const t=pack?.theme;
    if(!t || !pack){sheet.textContent="";return}
    const colors={
      "--color-background":t.background,"--color-surface":t.background,"--color-surface-container-lowest":t.background,
      "--color-surface-container-low":t.surface,"--color-surface-container":t.surface,"--color-surface-container-high":t.raised,
      "--color-surface-container-highest":t.raised,"--color-on-background":t.text,"--color-on-surface":t.text,
      "--color-on-surface-variant":t.muted,"--color-primary":t.accent,"--color-accent":t.accent,
      "--sidebar-bg":t.surface,"--menu-bg":t.surface,"--menu-hover":t.raised,"--menu-border":t.raised,"--menu-text-muted":t.muted
    };
    const declarations=Object.entries(colors).map(([key,color])=>key+":"+color+" !important").join(";");
    const glow=state.preferences?.[pack.id+"/glow"] ?? true;
    sheet.textContent=":root{"+declarations+"}"+(glow?
      ".sidebar{background-image:radial-gradient(ellipse at 8% 0%,"+t.accent+"36,transparent 49%),radial-gradient(ellipse at 92% 83%,"+t.glow+"28,transparent 55%) !important}":"");
  });
}
