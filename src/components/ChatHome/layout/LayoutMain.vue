<script setup lang="ts">
import {computed, defineAsyncComponent} from "vue";
import {useNodeStore} from "@/stores/node";
import {pluginState} from "@/services/plugins/packs";
import ChatView from "./ChatView.vue";
const Tools = defineAsyncComponent(()=>import("../../../../packages/workspace-tools/layout/LayoutMain.vue"));
const PackView = defineAsyncComponent(()=>import("./PackView.vue"));
const store = useNodeStore();
const chat = computed(()=>store.nodes.find(n=>n.id === store.activeChatId && n.type === "chat"));
const pack = computed(()=>pluginState.value.packs.find(p=>p.enabled && chat.value && p.id === pluginState.value.views[chat.value.id]));
</script>
<template>
  <main class="relative h-full min-h-0 w-full">
    <PackView v-if="chat && pack" :key="chat.id + ':' + pack.id" :chat="chat" :pack="pack"/>
    <Tools v-else-if="pluginState.editor"/>
    <ChatView v-else/>
  </main>
</template>
