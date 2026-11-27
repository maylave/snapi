<script setup lang="ts">
import {computed,onMounted,onUnmounted,ref,watch} from "vue";
import {compileWorkspace} from "@/types/compileWorkspace";
import type {Pack} from "@/services/plugins/packs";
import type {AppNode} from "@/types/chat";
import {useNodeStore} from "@/stores/node";
const props=defineProps<{chat:AppNode; pack:Pack}>();
const store=useNodeStore();
const frame=ref<HTMLIFrameElement>();
const documentText=ref("");
const error=ref("");
const data=computed(()=>props.chat.metaDate.chat?.packData?.[props.pack.id] ?? {});
let queue=Promise.resolve();
function receive(event:MessageEvent){
  const target=frame.value?.contentWindow;
  if (!target || event.source!==target || event.data?.type!=="snapi-storage") return;
  const {id,action,key,value}=event.data;
  queue=queue.then(async()=>{
    try {
      if(typeof key!=="string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(key) || key==="__proto__") throw Error("Недопустимый ключ");
      if(action==="get"){
        const result=Object.hasOwn(data.value,key)?JSON.parse(JSON.stringify(data.value[key])):undefined;
        target.postMessage({type:"snapi-storage-result",id,value:result},"*");
        return;
      }
      if(action!=="set" || JSON.stringify(value)===undefined) throw Error("Ожидается запись JSON");
      const meta=props.chat.metaDate;
      const chat=meta.chat;
      await store.updateNode(props.chat.id,{metaDate:{...meta,chat:{avatarUrl:"",...chat,packData:{...chat?.packData,[props.pack.id]:{...data.value,[key]:value}}}}});
      target.postMessage({type:"snapi-storage-result",id},"*");
    } catch(e){target.postMessage({type:"snapi-storage-result",id,error:String(e)},"*")}
  });
}
watch(data,(next,prev)=>{
  for(const key of new Set([...Object.keys(next),...Object.keys(prev)])){
    if(JSON.stringify(next[key])===JSON.stringify(prev[key])) continue;
    frame.value?.contentWindow?.postMessage({type:"snapi-storage-change",key,value:next[key]===undefined?undefined:JSON.parse(JSON.stringify(next[key]))},"*");
  }
});
onMounted(()=>{
  window.addEventListener("message",receive);
  const theme=getComputedStyle(document.documentElement);
  try { documentText.value=compileWorkspace(props.pack.source,props.chat.label,{background:theme.getPropertyValue("--color-surface-container"),foreground:theme.getPropertyValue("--color-on-surface"),accent:theme.getPropertyValue("--color-accent")}); }
  catch(e){error.value=String(e)}
});
onUnmounted(()=>window.removeEventListener("message",receive));
</script>
<template><p v-if="error" role="alert">{{error}}</p><iframe v-else-if="documentText" ref="frame" class="h-full w-full border-0" sandbox="allow-scripts" :srcdoc="documentText" :title="pack.name"/></template>