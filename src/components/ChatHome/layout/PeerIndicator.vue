<script setup lang="ts">
import {computed,onMounted,onUnmounted,ref} from "vue";
import {ArrowLeftRight,Network} from "lucide-vue-next";
import {api} from "@/api/client";
import {useModalStore} from "@/stores/appModal";

const modal=useModalStore();
const count=ref(0);
const transferring=ref(false);
let timer: ReturnType<typeof setInterval>;
let pending=false;
async function refresh(){
  if(pending)return;
  if(api.status.value!=="open"){count.value=0;transferring.value=false;return}
  pending=true;
  try{
    const all=await api.request("device:list");
    const connected=all.filter(device=>device.status==="trusted" && device.connected===true);
    count.value=connected.length;
    transferring.value=connected.some(device=>device.transferring===true);
  } catch {
    count.value=0;
    transferring.value=false;
  } finally {pending=false}
}
onMounted(()=>{void refresh();timer=setInterval(refresh,2000)});
onUnmounted(()=>clearInterval(timer));
const label=computed(()=>transferring.value ? "Обмен данными. Подключено устройств: "+count.value : "Подключено устройств: "+count.value);
</script>

<template>
  <button type="button" class="peer-indicator" :aria-label="label" :title="label" @click="modal.open('settings',{tab:'device'})">
    <ArrowLeftRight v-if="transferring" :size="15" class="text-accent motion-safe:animate-pulse"/>
    <Network v-else :size="15" :class="count ? 'text-accent' : 'opacity-60'"/>
    <span>{{count}}</span>
  </button>
</template>

<style scoped>
.peer-indicator{display:inline-flex;align-items:center;justify-content:center;gap:7px;padding:5px 9px;min-width:42px;min-height:30px;border:1px solid var(--menu-border);border-radius:999px;background:var(--menu-bg);color:var(--color-on-surface);font-size:12px}
@media(max-width:767px){.peer-indicator{min-width:44px;min-height:44px}}
</style>
