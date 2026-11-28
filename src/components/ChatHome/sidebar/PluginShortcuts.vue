<script setup lang="ts">
import {computed} from "vue";
import {useNodeStore} from "@/stores/node";
import {chooseView,pluginState} from "@/services/plugins/packs";
const props=defineProps<{query:string}>();
const nodes=useNodeStore();
const current=computed(()=>nodes.nodes.find(n=>n.id===nodes.activeChatId && n.type==="chat"));
const matches=computed(()=>{
  const query=props.query.trim().toLocaleLowerCase();
  return pluginState.value.packs.filter(pack=>{
    if(!pack.enabled || pack.theme)return false;
    if(!query)return !!pack.sidebar;
    return [pack.name,pack.sidebar,...pack.keywords??[]].some(word=>word?.toLocaleLowerCase().includes(query));
  });
});
</script>
<template><nav v-if="current && matches.length" aria-label="Инструменты чата" class="px-4 pb-2 grid gap-1">
  <button v-for="pack in matches" :key="pack.id" class="rounded-lg px-3 py-2 text-left hover:bg-(--menu-hover)" :aria-pressed="pluginState.views[current.id]===pack.id" @click="chooseView(current.id,pack.id)">{{pack.sidebar || pack.name}}</button>
</nav></template>
