<script setup lang="ts">
import {computed,onMounted,onUnmounted,ref,watch} from "vue";
import {compileWorkspace} from "@/types/compileWorkspace";
import {accessDeviceStorage} from "@/services/plugins/deviceStorage";
import {pluginState,type Pack} from "@/services/plugins/packs";
import type {AppNode} from "@/types/chat";
import { attachmentTypes, requestedAttachmentFilter, type AttachmentKind } from "../right-sidebar/attachmentTypes";
import { useAppStore } from "@/stores/appLayout";
import { useModalStore } from "@/stores/appModal";
import {useNodeStore} from "@/stores/node";
import {api} from "@/api/client";
import { enabled } from "@/services/plugins/catalog";
import { sendPackNotification } from "@/services/plugins/notifications";
const props=defineProps<{chat:AppNode; pack:Pack}>();
const emit=defineEmits<{close:[]}>();
const store=useNodeStore();
const app = useAppStore();
const modal = useModalStore();
const frame=ref<HTMLIFrameElement>();
const documentText=ref("");
const error=ref("");
const data=computed(()=>props.chat.metaDate.chat?.packData?.[props.pack.id] ?? {});
let queue=Promise.resolve();
let stopReconnect: (()=>void) | undefined;
const pendingKeys=new Set<string>();
const entryKey=(key:string)=>JSON.stringify([props.chat.id,props.pack.id,key]);
const pendingKey=(key:string)=>JSON.stringify([props.chat.id,props.pack.id,key,"pending"]);
async function publish(key:string,value:unknown){
  const meta=props.chat.metaDate;
  const chat=meta.chat;
  await store.updateNode(props.chat.id,{metaDate:{...meta,chat:{avatarUrl:"",...chat,packData:{...chat?.packData,[props.pack.id]:{...data.value,[key]:value}}}}});
}
async function flush(key:string){
  const item=await accessDeviceStorage(pendingKey(key)) as {value:unknown} | null | undefined;
  if(!item)return;
  pendingKeys.add(key);
  if(api.status.value!=="open")return;
  try {
    await publish(key,item.value);
    await accessDeviceStorage(pendingKey(key),{value:null});
    pendingKeys.delete(key);
  } catch {
    // Keep the pending value for the next connection or project opening.
  }
}
function receive(event:MessageEvent){
  const target=frame.value?.contentWindow;
  if (!target || event.source !== target) return;
  if (event.data?.type === "snapi-navigation") {
    const { id, action, value } = event.data;
    if (typeof id !== "string" || !enabled(props.pack)) return;
    let opened = false;
    if (action === "search" && (value === undefined || typeof value === "string")) {
      modal.open("global-search", { network: false, query: typeof value === "string" ? value.slice(0, 200) : "" });
      opened = true;
    } else if (action === "attachments" && (value === undefined || value === "all" ||
        attachmentTypes.some(([kind]) => kind === value))) {
      requestedAttachmentFilter.value = { kind: (value ?? "all") as AttachmentKind | "all" };
      app.setRightSidebar(true);
      opened = true;
    }
    target.postMessage({ type: "snapi-navigation-result", id, value: opened }, "*");
    if (opened && props.pack.fullscreen) emit("close");
    return;
  }
  if (event.data?.type === "snapi-notification") {
    const { id, key, value } = event.data;
    const respond = (result: { value?: boolean; error?: string }) =>
      target.postMessage({ type: "snapi-notification-result", id, ...result }, "*");
    if (typeof id !== "string" || !enabled(props.pack)) return;
    void sendPackNotification(props.pack, key, value).then(
      sent => respond({ value: sent }),
      error => respond({ error: String(error) }),
    );
    return;
  }
  if (event.data?.type !== "snapi-storage") return;
  const {id,action,key,value}=event.data;
  queue=queue.then(async()=>{
    try {
      if(typeof key!=="string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(key) || key==="__proto__") throw Error("Недопустимый ключ");
      if(props.pack.storageScope==="synced"){
        if(action==="get"){
          const cached=await accessDeviceStorage(entryKey(key));
          const pending=await accessDeviceStorage(pendingKey(key));
          const remote=Object.prototype.hasOwnProperty.call(data.value,key)?JSON.parse(JSON.stringify(data.value[key])):undefined;
          const migrationKey=JSON.stringify([props.chat.id,props.pack.id,key,"sync-initialized"]);
          if(!pending && cached!==undefined && !(await accessDeviceStorage(migrationKey))){
            await accessDeviceStorage(pendingKey(key),{value:{value:cached}});
            await accessDeviceStorage(migrationKey,{value:true});
            target.postMessage({type:"snapi-storage-result",id,value:cached},"*");
            await flush(key);
            return;
          }
          await accessDeviceStorage(migrationKey,{value:true});
          const result=pending ? (pending as {value:unknown}).value : remote === undefined ? cached : remote;
          if(!pending && remote!==undefined)await accessDeviceStorage(entryKey(key),{value:remote});
          target.postMessage({type:"snapi-storage-result",id,value:result},"*");
          if(pending)await flush(key);
          else if(remote===undefined && cached!==undefined){
            await accessDeviceStorage(pendingKey(key),{value:{value:cached}});
            await flush(key);
          }
          return;
        }
        if(action!=="set" || JSON.stringify(value)===undefined)throw Error("Ожидается запись JSON");
        await accessDeviceStorage(pendingKey(key),{value:{value}});
        await accessDeviceStorage(entryKey(key),{value});
        target.postMessage({type:"snapi-storage-result",id},"*");
        await flush(key);
        return;
      }
      if(props.pack.storageScope==="device"){
        const localKey=JSON.stringify([props.chat.id,props.pack.id,key]);
        if(action==="get"){
          let saved=await accessDeviceStorage(localKey);
          if(saved===undefined && Object.prototype.hasOwnProperty.call(data.value,key)){
            saved=JSON.parse(JSON.stringify(data.value[key]));
            await accessDeviceStorage(localKey,{value:saved});
          }
          target.postMessage({type:"snapi-storage-result",id,value:saved},"*");
          return;
        }
        if(action!=="set" || JSON.stringify(value)===undefined) throw Error("Ожидается запись JSON");
        await accessDeviceStorage(localKey,{value});
        target.postMessage({type:"snapi-storage-result",id},"*");
        return;
      }
      if(action==="get"){
        const result=Object.prototype.hasOwnProperty.call(data.value,key)?JSON.parse(JSON.stringify(data.value[key])):undefined;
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
  if(props.pack.storageScope==="device")return;
  for(const key of new Set([...Object.keys(next),...Object.keys(prev)])){
    if(JSON.stringify(next[key])===JSON.stringify(prev[key])) continue;
    const value=next[key]===undefined?undefined:JSON.parse(JSON.stringify(next[key]));
    const notify=()=>frame.value?.contentWindow?.postMessage({type:"snapi-storage-change",key,value},"*");
    if(props.pack.storageScope!=="synced"){notify();continue}
    if(value===undefined)continue;
    queue=queue.then(async()=>{
      if(await accessDeviceStorage(pendingKey(key)))return;
      if(JSON.stringify(data.value[key])!==JSON.stringify(value))return;
      await accessDeviceStorage(entryKey(key),{value});
      notify();
    }).catch(e=>{error.value=String(e)});

  }
});
onMounted(()=>{
  window.addEventListener("message",receive);
  stopReconnect=api.onOpen(()=>{queue=queue.then(async()=>{for(const key of pendingKeys)await flush(key)}).catch(e=>{error.value=String(e)})});
  const theme=getComputedStyle(document.documentElement);
  try { documentText.value=compileWorkspace(props.pack.source,props.chat.label,{background:theme.getPropertyValue("--color-surface-container"),foreground:theme.getPropertyValue("--color-on-surface"),accent:theme.getPropertyValue("--color-accent")},Object.fromEntries((props.pack.settings??[]).map(s=>[s.key,pluginState.value.preferences?.[props.pack.id+"/"+s.key]??s.default]))); }
  catch(e){error.value=String(e)}
});
onUnmounted(()=>{stopReconnect?.();window.removeEventListener("message",receive)});
</script>
<template><Teleport to="body" :disabled="!pack.fullscreen"><section :class="pack.fullscreen ? 'pack-fullscreen fixed inset-0 z-50 bg-background' : 'h-full'"><button v-if="pack.fullscreen" class="absolute right-3 top-3 rounded-lg bg-(--menu-bg) px-2 py-1 text-on-surface" aria-label="Вернуться в чат" title="Вернуться в чат" @click="emit('close')">✕</button><p v-if="error" role="alert">{{error}}</p><iframe v-else-if="documentText" ref="frame" class="h-full w-full border-0" sandbox="allow-scripts" :srcdoc="documentText" :title="pack.name"/></section></Teleport></template>
<style scoped>@media(max-width:767px){.pack-fullscreen{bottom:calc(72px + env(safe-area-inset-bottom))}}</style>