<script setup lang="ts">
import {computed, defineAsyncComponent, ref, watch} from "vue";
import {useNodeStore} from "@/stores/node";
import {pluginState} from "@/services/plugins/packs";
import VisualModeMenu from "./VisualModeMenu.vue";
import ChatView from "./ChatView.vue";
import {activeLayout,layouts,views,extensions,enabled} from "@/services/plugins/catalog";
const emit=defineEmits<{modeSelected:[];conversation:[value:boolean]}>();
const PackView = defineAsyncComponent(()=>import("./PackView.vue"));
const store = useNodeStore();
const chat = computed(()=>store.nodes.find(n=>n.id === store.activeChatId && n.type === "chat"));
const dismissed=ref(false);
watch([()=>store.chatSelection,pluginState],()=>{dismissed.value=false},{flush:"sync"});
const pack = computed(()=>dismissed.value ? undefined : pluginState.value.packs.find(p=>p.enabled && chat.value && p.id === pluginState.value.views[chat.value.id]));
const modes=computed(()=>extensions.value.filter(p=>p.view && enabled(p)));
const editorConversation=ref(true);
const modeOverride=ref<string>();
watch(()=>store.chatSelection,()=>{modeOverride.value=undefined},{flush:"sync"});
const visual=computed(()=>modes.value.find(p=>p.id===modeOverride.value));
watch([visual,pack,activeLayout,editorConversation],([view,selectedPack,layout,isConversation])=>{
  emit("conversation",!view && !selectedPack && (!layout || isConversation));
},{immediate:true});
function switchMode(id:string){
  modeOverride.value=id;
  dismissed.value=!id;
}
function openChat(id:string){
  void store.selectChat(id);
  switchMode("");
}
</script>
<template>
  <main class="relative h-full min-h-0 w-full" :class="{ 'has-view-menu': modes.length }">
    <VisualModeMenu :modes="modes" :selected="visual?.id" @select="id => {switchMode(id); emit('modeSelected')}"/>
    <component v-if="visual" :is="views[visual.id]" @open-chat="openChat"/>
    <PackView v-else-if="chat && pack" :key="chat.id + ':' + pack.id" :chat="chat" :pack="pack" @close="dismissed=true"/>
    <component v-else-if="activeLayout" :is="layouts[activeLayout.id]" @conversation="editorConversation=$event"/>
    <ChatView v-else/>
  </main>
</template>

<style scoped>
@media (min-width: 768px) {
  .has-view-menu :deep(.chat-room-header) { padding-inline-end: 60px; }
}
</style>
