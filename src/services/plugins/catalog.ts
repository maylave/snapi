import type {ThemePalette} from "./themePalette";
import {computed,defineAsyncComponent,type Component} from "vue";
import {pluginState,commitPlugins,type Pack,type PackSetting,type PackNotification} from "./packs";
export interface Extension {notifications?:PackNotification[];theme?:ThemePalette;id:string;name:string;description?:string;source?:string;dependencies?:string[];view?:()=>Promise<{default:Component}>;layout?:()=>Promise<{default:Component}>;modal?:{id:string;load:()=>Promise<{default:Component}>;action:string;key:string};settings?:PackSetting[]}
const modules=import.meta.glob<{default:Extension}>("../../../packages/*/plugin.ts",{eager:true});
export const catalog=Object.values(modules).map(m=>m.default);
export const extensions=computed<Extension[]>(()=>{
 const installed=pluginState.value.packs.map(p=>({...catalog.find(c=>c.id===p.capability),...p}));
 const legacy=catalog.filter(p=>!installed.some(i=>i.id===p.id) && enabled(p));
 return [...installed,...legacy];
});
export function enabled(p:Extension){return pluginState.value.flags?.[p.id] ?? (p.layout ? pluginState.value.editor : pluginState.value.packs.find(v=>v.id===p.id)?.enabled ?? false)}
export const activeLayout=computed(()=>catalog.find(p=>p.layout && enabled(p)));
export const views=Object.fromEntries(catalog.filter(p=>p.view).map(p=>[p.id,defineAsyncComponent(p.view!)]));
export const layouts=Object.fromEntries(catalog.filter(p=>p.layout).map(p=>[p.id,defineAsyncComponent(p.layout!)]));
export function change(id:string,on:boolean, incoming:Pack[]=[]){
 for(const p of incoming){
   const adapter=catalog.find(c=>c.id===p.id);
   if(p.capability ? !adapter || p.capability!==adapter.id : !!adapter)throw Error("Несовместимый компонент: "+p.id);
 }
 const all=[...extensions.value.filter(p=>!incoming.some(i=>i.id===p.id)),...incoming];
 const flags={...pluginState.value.flags}, packs=new Map(pluginState.value.packs.map(p=>[p.id,p]));
 const visiting=new Set<string>();
 function resolve(key:string){
  if(visiting.has(key))throw Error("Циклическая зависимость: "+key);
  const p=all.find(p=>p.id===key);if(!p)throw Error("Отсутствует зависимость: "+key);
  visiting.add(key);for(const dep of p.dependencies??[])resolve(dep);visiting.delete(key);
  if(p.theme){for(const [other,item] of packs){if(other!==key && item.theme){flags[other]=false;packs.set(other,{...item,enabled:false})}}}
  flags[key]=true;if(p.source || p.theme || incoming.some(i=>i.id===key))packs.set(key,{...p,apiVersion:1,source:p.source??"",enabled:true});
 }
 if(on)resolve(id);else{
  const dependent=all.find(p=>enabled(p)&&p.dependencies?.includes(id));if(dependent)throw Error("Сначала выключите «"+dependent.name+"»");
  flags[id]=false;const p=packs.get(id);if(p)packs.set(id,{...p,enabled:false});
 }
 commitPlugins({flags,packs:[...packs.values()],editor:catalog.some(p=>p.layout&&(flags[p.id]??enabled(p)))});
}
