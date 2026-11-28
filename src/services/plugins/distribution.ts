import {ref} from "vue";
import {readPack} from "./importPack";
import {change,extensions} from "./catalog";
import type {Pack} from "./packs";

interface Listing {preview?:string[];id:string;name:string;description:string;url:string}
export const downloads=ref<Listing[]>([]);
export async function refreshCatalog(){
  const base=import.meta.env.BASE_URL+"packs/";
  const response=await fetch(base+"index.json",{cache:"no-cache"});
  if(!response.ok)throw Error("Не удалось открыть каталог ZIP");
  const list=await response.json() as Listing[];
  downloads.value=list.map(p=>({...p,url:base+p.url}));
}
export async function fetchPack(url:string){
  const response=await fetch(url,{cache:"no-cache"});
  if(!response.ok)throw Error("Архив недоступен");
  return readPack(new File([await response.blob()],"plugin.zip"));
}
export async function installWithDependencies(pack:Pack){
  const staged=new Map<string,Pack>();
  async function collect(item:Pack){
    if(staged.has(item.id))return;
    staged.set(item.id,item);
    for(const id of item.dependencies??[]){
      if(extensions.value.some(p=>p.id===id)||staged.has(id))continue;
      const listing=downloads.value.find(p=>p.id===id);
      if(!listing)throw Error("Сначала импортируйте зависимость "+id);
      const dependency=await fetchPack(listing.url);
      if(dependency.id!==id)throw Error("Идентификатор зависимости не совпадает");
      await collect(dependency);
    }
  }
  await collect(pack);
  change(pack.id,true,[...staged.values()]);
}
