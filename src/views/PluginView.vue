<script setup lang="ts">
import {ref} from "vue";
import {pluginState,commitPlugins,installPack} from "@/services/plugins/packs";
const status=ref("");
function act(fn:()=>void){try{fn();status.value=""}catch(e){status.value=String(e)}}
async function importFile(e:Event){
  const input=e.target as HTMLInputElement;
  const file=input.files?.[0]; input.value="";
  if(!file)return;
  try{installPack(JSON.parse(await file.text()));status.value="Пакет установлен"}catch(e){status.value=String(e)}
}
async function dictionary(){
  try{
    const res=await fetch(import.meta.env.BASE_URL+"packs/dictionary.json");
    if(!res.ok)throw Error("Не удалось прочитать пакет");
    installPack(await res.json());status.value="Словарь установлен";
  }catch(e){status.value=String(e)}
}
function toggle(id:string){
  commitPlugins({packs:pluginState.value.packs.map(p=>p.id===id?{...p,enabled:!p.enabled}:p)});
}
</script>
<template><main class="library"><RouterLink to="/home">← К чатам</RouterLink>
<h1>Плагины</h1>
<p>Чтобы открыть установленный пакет, нажмите правой кнопкой на чат и выберите его название.</p>
<label>Установить пакет из файла <input type="file" accept=".json" @change="importFile"></label>
<h2>Готовые пакеты</h2>
<section><span>Конструктор, граф и холст</span><button @click="act(()=>commitPlugins({editor:!pluginState.editor}))">{{pluginState.editor?'Отключить':'Включить'}}</button></section>
<section v-if="!pluginState.packs.some(p=>p.id==='snapi.dictionary')"><span>Словарь</span><button @click="dictionary">Установить</button></section>
<section v-for="p in pluginState.packs" :key="p.id"><span>{{p.name}}</span><button @click="act(()=>toggle(p.id))">{{p.enabled?'Отключить':'Включить'}}</button><button @click="act(()=>commitPlugins({packs:pluginState.packs.filter(item=>item.id!==p.id)}))">Удалить пакет</button></section>
<p role="status">{{status}}</p></main></template>
<style scoped>
.library{height:100vh;overflow:auto;padding:clamp(1rem,6vw,5rem);background:var(--color-surface-container);color:var(--color-on-surface)}
h1{font-size:2rem;margin:1.5rem 0}h2{font-size:1.3rem;margin:2rem 0 .75rem}label{display:grid;gap:.75rem;margin-top:2rem}section{display:flex;align-items:center;gap:.75rem;padding:1rem 0;border-bottom:1px solid var(--menu-border)}section span{flex:1}button{padding:.5rem 1rem;border-radius:.6rem;background:var(--menu-hover)}a{color:var(--color-accent)}
</style>