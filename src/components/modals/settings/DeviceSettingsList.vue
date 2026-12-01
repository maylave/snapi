<script setup lang="ts">
import {computed,onMounted,onUnmounted,ref} from "vue";
import {ArrowLeftRight, CircleCheck, CircleDot, CircleOff, ShieldAlert, Smartphone} from "lucide-vue-next";
import {openUrl} from "@tauri-apps/plugin-opener";
import {api} from "@/api/client";
import type {ApiActions,DeviceInfo} from "@/api/protocol";
import UiButton from "@/components/ui/UiButton.vue";
import UiInput from "@/components/ui/UiInput.vue";
import UiNumberInput from "@/components/ui/UiNumberInput.vue";

const platform=navigator.userAgent;
const updateAddress=ref(localStorage.getItem("snapi.androidUpdateAddress") ?? "");
const updateError=ref("");
async function openUpdatePage(){
  updateError.value="";
  try {
    const url=new URL(updateAddress.value.trim());
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new Error();
    localStorage.setItem("snapi.androidUpdateAddress",url.href);
    await openUrl(url.href);
  } catch { updateError.value="Введите полный адрес страницы обновления и проверьте, что она открывается в браузере."; }
}
const props=defineProps<{diagnostics?:boolean}>();
const devices=ref<DeviceInfo[]>([]);
const nearby=ref<ApiActions["device:nearby"]["res"]>([]);
const info=ref<ApiActions["device:diagnostics"]["res"]>();
const error=ref("");
const logs=ref<ApiActions["device:logs"]["res"]>([]);
const logStatus=ref("");
const logText=computed(()=>[...logs.value].reverse().map(entry =>
  [entry.at,entry.event,entry.detail].filter(Boolean).join(" · ")).join("\n"));
async function loadLogs(){
  try { logs.value=await api.request("device:logs"); logStatus.value=""; }
  catch { logStatus.value="Журнал недоступен. Проверьте подключение и версию сервера."; }
}
async function testNotification(){
  try {
    const result=await api.request("notification:test");
    logStatus.value=result.success ? "Запрос отправлен в Windows." : "Уведомления отключены.";
  } catch { logStatus.value="Не удалось отправить тестовое уведомление."; }
}
async function copyLogs(){
  try { await navigator.clipboard.writeText(logText.value); logStatus.value="Журнал скопирован."; }
  catch { logStatus.value="Выделите и скопируйте текст журнала вручную."; }
}
const connecting=ref(false);
const ip=ref("");
const port=ref(0);
const portField=ref<HTMLElement>();
function selectDevice(address:unknown){
  ip.value=typeof address==="string" ? address.replace(/^::ffff:/,"") : "";
  port.value=0;
  portField.value?.querySelector("input")?.focus();
}
const visibleDevices=computed(()=>{
  const seen=new Map(nearby.value.map(device=>[device.deviceId,device]));
  return [
    ...devices.value.map(device=>({...seen.get(device.deviceId),...device})),
    ...nearby.value.filter(device=>!devices.value.some(known=>known.deviceId===device.deviceId))
      .map(device=>({...device,status:"discovered"})),
  ];
});
let refreshId=0;
let timer:ReturnType<typeof setInterval>;
async function refresh(){
  const revision=++refreshId;
  const [saved,found,diagnostics]=await Promise.allSettled([
    api.request("device:list"),api.request("device:nearby"),
    props.diagnostics ? api.request("device:diagnostics") : Promise.resolve(undefined),
  ]);
  if(revision!==refreshId)return;
  if(saved.status==="fulfilled")devices.value=saved.value;
  if(found.status==="fulfilled")nearby.value=found.value;
  if(diagnostics.status==="fulfilled")info.value=diagnostics.value;
}
async function search(){
  error.value="";
  try{await api.request("device:discover");await refresh()}
  catch(e){
    const details=e instanceof Error ? e.message : String(e);
    error.value=api.status.value==="open"
      ? "Сервер подключён, но поиск не запустился. "+details
      : "Нет соединения с локальным сервером Snapi.";
  }
}
async function approve(deviceId:string){
  error.value="";
  try{await api.request("device:approve",{deviceId});await refresh()}
  catch{error.value="Не удалось разрешить подключение"}
}
async function connect(address:string,peerPort:number){
  if(connecting.value)return;
  error.value="";
  connecting.value=true;
  try{await api.request("device:connect",{ip:address.trim(),port:peerPort});await refresh()}
  catch{error.value="Не удалось подключиться. Проверьте IP, P2P-порт и доступ к локальной сети."}
  finally{connecting.value=false}
}
const unsubscribe=[
  api.on("device:online",refresh),
  api.on("device:permission-request",refresh),
  api.on("device:status-changed",refresh),
];
onMounted(()=>{void search();if(props.diagnostics)void loadLogs();timer=setInterval(refresh,3000)});
onUnmounted(()=>{refreshId++;clearInterval(timer);unsubscribe.forEach(stop=>stop())});
</script>

<template>
  <div class="w-full min-w-0 space-y-3 text-sm text-on-surface">
    <section v-if="diagnostics" class="rounded-xl border border-(--menu-border) bg-(--color-surface-container) p-4 space-y-3">
      <h3 class="font-semibold">Локальная сеть</h3>
      <p>Сервер Snapi · {{ api.status.value === "open" ? "подключён" : "нет соединения" }}</p>
      <p>P2P-порт · {{ info?.peerPort ?? "недоступен" }}</p>
      <p class="break-words">IP этого устройства · {{ info?.addresses.join(", ") || "недоступен" }}</p>
      <form class="flex flex-wrap items-center gap-2" @submit.prevent="connect(ip,port)">
        <UiInput v-model="ip" aria-label="IP второго устройства" placeholder="IP второго устройства" />
        <span ref="portField"><UiNumberInput v-model="port" :min="0" :max="65535" aria-label="P2P-порт" /></span>
        <UiButton label="Подключить" :disabled="connecting || !ip.trim() || port<1" @click="connect(ip,port)" />
      </form>
      <p v-if="ip && port < 1" class="text-(--menu-text-muted)">Введите P2P-порт второго устройства из раздела «Для разработчиков».</p>
    </section>
    <section v-if="diagnostics" class="space-y-3 rounded-xl border border-(--menu-border) bg-(--color-surface-container) p-4">
      <h3 class="font-semibold">Журнал диагностики</h3>
      <div class="flex flex-wrap gap-2">
        <UiButton label="Обновить журнал" @click="loadLogs" />
        <UiButton label="Скопировать" :disabled="!logs.length" @click="copyLogs" />
        <UiButton v-if="/Windows/i.test(platform)" label="Тест уведомления Windows" @click="testNotification" />
      </div>
      <p v-if="logStatus" role="status">{{ logStatus }}</p>
      <pre v-if="logText" class="max-h-64 overflow-auto whitespace-pre-wrap break-all text-xs">{{ logText }}</pre>
      <p v-else class="text-(--menu-text-muted)">Событий пока нет.</p>
    </section>
    <section v-if="diagnostics && /Android/i.test(platform)" class="space-y-3 rounded-xl border border-(--menu-border) bg-(--color-surface-container) p-4">
      <h3 class="font-semibold">Обновление Android</h3>
      <p>Запустите раздачу APK на ПК командой <code>npm run serve:android</code> и вставьте показанный адрес Wi-Fi.</p>
      <form class="flex flex-wrap gap-2" @submit.prevent="openUpdatePage">
        <UiInput v-model="updateAddress" aria-label="Адрес обновления" placeholder="http://192.168.1.10:4174" />
        <UiButton label="Открыть страницу обновления" @click="openUpdatePage" :disabled="!updateAddress.trim()" />
      </form>
      <p v-if="updateError" role="alert">{{ updateError }}</p>
    </section>
    <UiButton label="Обновить список" @click="search" />
    <p v-if="error" role="alert" class="text-(--color-error)">{{ error }}</p>
    <p v-if="!visibleDevices.length" role="status" class="text-(--menu-text-muted)">Устройства Snapi пока не найдены</p>
    <ul v-else class="space-y-2">
      <li v-for="device in visibleDevices" :key="device.deviceId" class="space-y-3 rounded-xl border border-(--menu-border) bg-(--color-surface-container) p-4">
        <div class="flex items-center gap-3"><Smartphone :size="20" class="shrink-0 text-accent"/><span class="break-all font-medium">{{ device.hostname || device.deviceId }}</span></div>
        <div class="break-all text-(--menu-text-muted)">{{ device.ip || device.ipAddress }}<span v-if="device.port">:{{ device.port }}</span></div>
        <p class="flex items-center gap-2" aria-live="polite">
          <template v-if="device.status==='blocked'"><ShieldAlert :size="16"/> Заблокировано</template>
          <template v-else-if="device.status==='pending'"><ShieldAlert :size="16"/> Ожидает разрешения</template>
          <template v-else-if="device.connected && device.transferring"><ArrowLeftRight :size="16" class="text-accent motion-safe:animate-pulse"/> Обмен данными</template>
          <template v-else-if="device.connected"><CircleCheck :size="16" class="text-accent"/> Подключено</template>
          <template v-else-if="device.status==='discovered'"><CircleDot :size="16" class="text-accent"/> Найдено в сети</template>
          <template v-else><CircleOff :size="16" class="text-(--menu-text-muted)"/> Доверенное · без соединения</template>
        </p>
        <UiButton v-if="device.status==='pending'" label="Разрешить" @click="approve(device.deviceId)" />
        <UiButton v-if="device.ip && device.port && !device.connected && device.status!=='blocked'"
          label="Подключить" :disabled="connecting" @click="connect(device.ip,device.port)" />
        <UiButton v-else-if="diagnostics && device.status==='trusted' && !device.connected && (device.ip || device.ipAddress)"
          label="Подключить по IP" @click="selectDevice(device.ip || device.ipAddress)" />
      </li>
    </ul>
  </div>
</template>