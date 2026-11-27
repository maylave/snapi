<script setup lang="ts">
import {computed, defineAsyncComponent} from "vue";
import {useNodeStore} from "@/stores/node";
import {chooseView,pluginState} from "@/services/plugins/packs";
import ChatView from "./ChatView.vue";
import {activeLayout,layouts,views,extensions,enabled} from "@/services/plugins/catalog";
const PackView = defineAsyncComponent(()=>import("./PackView.vue"));
const store = useNodeStore();
const chat = computed(()=>store.nodes.find(n=>n.id === store.activeChatId && n.type === "chat"));
const pack = computed(()=>pluginState.value.packs.find(p=>p.enabled && chat.value && p.id === pluginState.value.views[chat.value.id]));
const visual=computed(()=>extensions.value.find(p=>p.view && enabled(p) && chat.value && pluginState.value.views[chat.value.id]===p.id));
function openChat(id:string){chooseView(id,"");void store.selectChat(id)}
</script>
<template>
  <main class="relative h-full min-h-0 w-full">
    <component v-if="visual" :is="views[visual.id]" @open-chat="openChat"/>
    <PackView v-else-if="chat && pack" :key="chat.id + ':' + pack.id" :chat="chat" :pack="pack"/>
    <component v-else-if="activeLayout" :is="layouts[activeLayout.id]"/>
    <ChatView v-else/>
  </main>
</template>
