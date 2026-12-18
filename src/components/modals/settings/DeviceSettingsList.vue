<script setup lang="ts">
import {computed,onMounted,onUnmounted,ref,watch,watchEffect} from "vue";
import {ArrowLeftRight, CircleCheck, CircleDot, CircleOff, Network, ScrollText, ShieldAlert, Smartphone} from "lucide-vue-next";
import {invoke, isTauri} from "@tauri-apps/api/core";
import {openUrl} from "@tauri-apps/plugin-opener";
import {useNodeStore} from "@/stores/node";
import {useModalStore} from "@/stores/appModal";
import {SnapiQR} from "@/utils/snapiQr";
import {api} from "@/api/client";
import type {ApiActions,DeviceInfo} from "@/api/protocol";
import UiButton from "@/components/ui/UiButton.vue";
import ConfirmAction from "@/components/ui/ConfirmAction.vue";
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
const restartingBackend = ref(false);
const restartStatus = ref("");
let cancelRestartWait: (() => void) | undefined;

const desktopBackend = isTauri() && /Windows|Linux/i.test(platform) && !/Android/i.test(platform);
const controllingBackend = ref(false);

async function changeBackendState(start: boolean) {
  if (controllingBackend.value || restartingBackend.value) return;
  controllingBackend.value = true;
  restartStatus.value = start ? "Запускаем фоновый сервер…" : "Останавливаем сервер…";
  try {
    if (start) await invoke("start_local_backend");
    else await api.request("app:stop-backend");
    const deadline = Date.now() + 25000;
    while ((api.status.value === "open") !== start && Date.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    if ((api.status.value === "open") !== start) throw new Error("Сервер не сменил состояние вовремя.");
    restartStatus.value = start ? "Фоновый сервер подключён." : "Сервер остановлен. Открыта локальная история.";
    if (start) void refresh();
  } catch (error) {
    restartStatus.value = error instanceof Error ? error.message : String(error);
  } finally {
    controllingBackend.value = false;
  }
}

async function restartBackend() {
  if (restartingBackend.value) return;
  restartingBackend.value = true;
  restartStatus.value = "Перезапускаем бэкенд…";
  try {
    await api.request("app:restart-backend");
    await new Promise<void>((resolve, reject) => {
      const stop = api.onOpen(() => {
        cancelRestartWait?.();
        resolve();
      });
      const timeout = setTimeout(() => {
        cancelRestartWait?.();
        reject(new Error("Бэкенд не подключился за 25 секунд."));
      }, 25000);
      cancelRestartWait = () => {
        clearTimeout(timeout);
        stop();
        cancelRestartWait = undefined;
      };
    });
    restartStatus.value = "Бэкенд снова подключён.";
    void refresh();
  } catch (error) {
    restartStatus.value = error instanceof Error ? error.message : "Не удалось перезапустить бэкенд.";
  } finally {
    restartingBackend.value = false;
  }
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
const connectedEndpoint = ref("");
const ip=ref("");
const port=ref(0);
const portField=ref<HTMLElement>();
function selectDevice(address:unknown){
  ip.value=typeof address==="string" ? address.replace(/^::ffff:/,"") : "";
  port.value=0;
  portField.value?.querySelector("input")?.focus();
}
const forgetTarget = ref<{ deviceId: string; hostname?: string }>();
const forgetting = ref(false);
const forgetStatus = ref("");

async function forgetDevice(confirmed: boolean) {
  const target = forgetTarget.value;
  forgetTarget.value = undefined;
  if (!confirmed || !target || forgetting.value) return;
  forgetting.value = true;
  forgetStatus.value = "";
  error.value = "";
  try {
    await api.request("device:forget", { deviceId: target.deviceId });
    devices.value = devices.value.filter(device => device.deviceId !== target.deviceId);
    if (accessDevice.value === target.deviceId) accessDevice.value = "";
    forgetStatus.value = "Устройство забыто.";
    await refresh();
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : "Не удалось забыть устройство.";
  } finally {
    forgetting.value = false;
  }
}

type VisibleDevice = Pick<DeviceInfo, "deviceId" | "hostname" | "ip" | "port" | "access"> & {
  status: DeviceInfo["status"] | "discovered";
  connected?: boolean;
  transferring?: boolean;
  ipAddress?: string;
  username?: string;
};

const visibleDevices = computed<VisibleDevice[]>(() => {
  const seen=new Map(nearby.value.map(device=>[device.deviceId,device]));
  return [
    ...devices.value.map(device=>({...seen.get(device.deviceId),...device})),
    ...nearby.value.filter(device=>!devices.value.some(known=>known.deviceId===device.deviceId))
      .map(device=>({...device,status:"discovered" as const})),
  ];
});
const nodeStore = useNodeStore();
const shareableChats = computed(() => nodeStore.nodes.filter(node => node.type === "chat"));
const accessDevice = ref("");
const accessMode = ref<"none" | "chat" | "all">("none");
const accessChat = ref("");
const accessMinutes = ref(0);
const savingAccess = ref(false);
const accessStatus = ref("");

function editAccess(device: VisibleDevice) {
  accessDevice.value = device.deviceId;
  accessMode.value = device.access?.mode ?? "none";
  accessChat.value = device.access?.chatId ?? "";
  accessMinutes.value = 0;
  accessStatus.value = "";
}

async function saveAccess() {
  if (savingAccess.value) return;
  savingAccess.value = true;
  accessStatus.value = "";
  try {
    await api.request("device:access:set", {
      deviceId: accessDevice.value, mode: accessMode.value,
      chatId: accessChat.value.trim(), minutes: accessMinutes.value,
    });
    accessStatus.value = "Доступ обновлён.";
    await refresh();
  } catch (error) {
    accessStatus.value = error instanceof Error ? error.message : "Не удалось изменить доступ.";
  } finally {
    savingAccess.value = false;
  }
}

async function copyChatId() {
  try {
    await navigator.clipboard.writeText(accessChat.value.trim());
    accessStatus.value = "Код чата скопирован.";
  } catch {
    accessStatus.value = "Код можно выделить и скопировать из поля.";
  }
}

const loadingDevices = ref(true);
const searchingDevices = ref(false);
let refreshId=0;
let timer:ReturnType<typeof setInterval>;
async function refresh(){
  const revision=++refreshId;
  const [saved,found,diagnostics]=await Promise.allSettled([
    api.request("device:list"),api.request("device:nearby"),
    api.request("device:diagnostics"),
  ]);
  if(revision!==refreshId)return;
  if (saved.status === "fulfilled" && JSON.stringify(saved.value) !== JSON.stringify(devices.value)) devices.value = saved.value;
  if (found.status === "fulfilled" && JSON.stringify(found.value) !== JSON.stringify(nearby.value)) nearby.value = found.value;
  if (diagnostics.status === "fulfilled" && JSON.stringify(diagnostics.value) !== JSON.stringify(info.value)) info.value = diagnostics.value;
  loadingDevices.value = false;
}
async function search(){
  if (searchingDevices.value) return;
  searchingDevices.value = true;
  error.value="";
  try{await api.request("device:discover");await refresh()}
  catch(e){
    const details=e instanceof Error ? e.message : String(e);
    error.value=api.status.value==="open"
      ? "Сервер подключён, но поиск не запустился. "+details
      : "Нет соединения с локальным сервером Snapi.";
  } finally {
    searchingDevices.value = false;
    loadingDevices.value = false;
  }
}
const syncStatus = ref("");
const syncing = ref(false);
const hasTrustedConnection = computed(() => devices.value.some(device => device.connected && device.status === "trusted"));
async function syncNow() {
  if (syncing.value) return;
  syncing.value = true;
  error.value = "";
  syncStatus.value = "";
  try {
    await api.request("device:syncNow");
    syncStatus.value = "Запрос на синхронизацию отправлен.";
  } catch {
    error.value = "Не удалось запустить синхронизацию. Проверьте подключение устройств.";
  } finally {
    syncing.value = false;
  }
}
function chooseRelationship(device: VisibleDevice) {
  modal.open("peer-relationship", {
    deviceId: device.deviceId,
    name: device.hostname || "Устройство " + device.deviceId.slice(-6),
  });
}
async function approveForGroups(deviceId: string) {
  if (connecting.value) return;
  error.value = "";
  connecting.value = true;
  try {
    await api.request("device:approve", { deviceId });
    await refresh();
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : String(reason);
  } finally {
    connecting.value = false;
  }
}

async function connect(address:string,peerPort:number, pairing?: { deviceId?: string; addresses?: string[] }){
  if(connecting.value)return;
  error.value="";
  connecting.value=true;
  try{
    const target = address.trim();
    const isAddress = target.includes(":") || /^\d+(?:\.\d+){3}$/.test(target);
    connectedEndpoint.value = "";
    const {device, endpoint} = await api.request("device:connect", isAddress
      ? {ip: target, port: peerPort, ...pairing} : {name: target});
    connectedEndpoint.value = endpoint ?? "";
    await refresh();
    if (device?.status === "pending") chooseRelationship(device);
  }
  catch(reason){error.value=reason instanceof Error ? reason.message : "Не удалось подключиться."}
  finally{connecting.value=false}
}
const modal = useModalStore();
const username = ref("");
onMounted(async () => {
  if (props.diagnostics) return;
  try { username.value = (await api.request("app:me"))?.username ?? ""; } catch {}
});
async function copyUsername() {
  try { await navigator.clipboard.writeText("@" + username.value); copyStatus.value = "Имя скопировано"; }
  catch { copyStatus.value = "Выделите имя и скопируйте вручную"; }
}
const scanner = ref<HTMLDetailsElement>();
const qrDialog = ref<HTMLDialogElement>();
const copyStatus = ref("");

function openPairingDialog() {
  copyStatus.value = "";
  if (qrDialog.value && !qrDialog.value.open) qrDialog.value.showModal();
}

async function copyPairingCode() {
  try {
    await navigator.clipboard.writeText(pairingCode.value);
    copyStatus.value = "Код скопирован";
  } catch {
    copyStatus.value = "Выделите и скопируйте код вручную.";
  }
}
const qrCanvas = ref<HTMLCanvasElement>();
const chosenAddress = ref("");
const importedEndpoint = ref<{ ip: string; port: number; deviceId?: string; addresses?: string[] }>();
const pairingError = ref("");
const scanning = ref(false);
const qrAddress = computed(() => {
  const addresses = info.value?.addresses ?? [];
  if (addresses.includes(chosenAddress.value)) return chosenAddress.value;
  return addresses.find(address => /^192\.168\./.test(address)) ?? addresses[0];
});

const manualCode = ref("");
const pairingCode = computed(() => {
  if (!qrAddress.value || !info.value?.peerPort) return "";
  const address = qrAddress.value.split(".").reduce((value, part) => value * 256 + Number(part), 0);
  return [address.toString(36).padStart(7, "0"), info.value.peerPort.toString(36).padStart(4, "0")].join("-").toUpperCase();
});

function readManualCode() {
  importedEndpoint.value = undefined;
  pairingError.value = "";
  const code = manualCode.value.trim().replace(/[-\s]/g, "");
  const address = parseInt(code.slice(0, 7), 36);
  const port = parseInt(code.slice(7), 36);
  if (!/^[a-z0-9]{11}$/i.test(code) || address < 1 || address > 0xffffffff || port < 1 || port > 65535) {
    pairingError.value = "Введите код подключения из настроек второго устройства.";
    return;
  }
  const ip = [24, 16, 8, 0].map(shift => (address >>> shift) & 255).join(".");
  importedEndpoint.value = { ip, port };
}

const cameraPreview = ref<HTMLVideoElement>();
const cameraOpen = ref(false);
let cameraStream: MediaStream | undefined;
let cameraTimer: ReturnType<typeof setInterval> | undefined;
let cameraSession = 0;
function closeCamera() {
  cameraSession++;
  clearInterval(cameraTimer);
  cameraStream?.getTracks().forEach(track => track.stop());
  cameraStream = undefined;
  cameraOpen.value = false;
}

async function startCamera() {
  if (cameraOpen.value) return;
  cameraOpen.value = true;
  pairingError.value = "";
  importedEndpoint.value = undefined;
  const session = ++cameraSession;
  try {
    const { default: decode } = await import("jsqr");
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
    if (session !== cameraSession || !cameraPreview.value) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    cameraStream = stream;
    const video = cameraPreview.value;
    video.srcObject = stream;
    await video.play();
    if (session !== cameraSession) return;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error();
    cameraTimer = setInterval(() => {
      if (!video.videoWidth || video.readyState < 2) return;
      canvas.width = Math.min(960, video.videoWidth);
      canvas.height = Math.round(canvas.width * video.videoHeight / video.videoWidth);
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
      const result = decode(pixels.data, pixels.width, pixels.height);
      if (result && readEndpoint(result.data)) closeCamera();
    }, 250);
  } catch {
    if (session !== cameraSession) return;
    closeCamera();
    pairingError.value = "Камера недоступна. Загрузите фото QR-кода или введите код вручную.";
  }
}

watchEffect(() => {
  const address = qrAddress.value;
  const peerPort = info.value?.peerPort;
  if (!qrCanvas.value || !address || !peerPort) return;
  const id = info.value?.deviceId;
  const addresses = [...new Set([address, ...(info.value?.addresses ?? [])])].slice(0, 3);
  const payload = id ? `snapi:pair:${id}:${peerPort}:${addresses.join(",")}` : `snapi:connect:${address}:${peerPort}`;
  SnapiQR.create(payload, { canvas: qrCanvas.value, cellSize: 8 });
}, { flush: "post" });

const dropActive = ref(false);
function choosePairingImage(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (file) void readPairingImage(file);
}
function dropPairingImage(event: DragEvent) {
  dropActive.value = false;
  const file = event.dataTransfer?.files[0];
  if (file) void readPairingImage(file);
}
watch([() => modal.payload, qrDialog, scanner], ([payload]) => {
  if (props.diagnostics) return;
  const pairing = (payload as { pairing?: string } | null)?.pairing;
  if (pairing === "show") openPairingDialog();
  if (pairing === "scan" && scanner.value) {
    qrDialog.value?.close();
    scanner.value.open = true;
    scanner.value.scrollIntoView({ block: "nearest" });
    scanner.value.querySelector("summary")?.focus({ preventScroll: true });
  }
}, { immediate: true, flush: "post" });

async function readPairingImage(file: File) {
  if (scanning.value) return;
  scanning.value = true;
  pairingError.value = "";
  importedEndpoint.value = undefined;
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error();
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    const { default: decode } = await import("jsqr");
    const result = decode(pixels.data, pixels.width, pixels.height);
    if (!result || !readEndpoint(result.data)) {
      pairingError.value = "На изображении нет действительного QR-кода подключения Snapi.";
    }
  } catch {
    pairingError.value = "Не удалось прочитать изображение. Попробуйте другое фото QR-кода.";
  } finally {
    URL.revokeObjectURL(url);
    scanning.value = false;
  }
}
function readEndpoint(value: string) {
  const bundle = value.match(/^snapi:pair:([0-9a-f-]{36}):(\d{1,5}):([0-9.,]+)$/i);
  if (bundle) {
    const addresses = bundle[3]!.split(",");
    const port = Number(bundle[2]);
    if (port < 1 || port > 65535 || addresses.length > 3 || !addresses.every(ip =>
      /^\d{1,3}(?:\.\d{1,3}){3}$/.test(ip) && ip.split(".").every(part => Number(part) <= 255))) return false;
    importedEndpoint.value = { ip: addresses[0]!, port, deviceId: bundle[1]!, addresses };
    pairingError.value = "";
    return true;
  }
  const match = value.match(/^snapi:connect:((?:[0-9]{1,3}\.){3}[0-9]{1,3}):([0-9]{1,5})$/);
  const address = match?.[1];
  const peerPort = Number(match?.[2]);
  if (!address || address.split(".").some(part => Number(part) > 255) || peerPort < 1 || peerPort > 65535) {
    return false;
  }
  importedEndpoint.value = { ip: address, port: peerPort };
  pairingError.value = "";
  return true;
}
const unsubscribe=[
  api.on("device:online",refresh),
  api.on("device:permission-request",refresh),
  api.on("device:status-changed",refresh),
];
onMounted(()=>{void search();if(props.diagnostics)void loadLogs();timer=setInterval(refresh,3000)});
onUnmounted(()=>{cancelRestartWait?.();closeCamera();refreshId++;clearInterval(timer);unsubscribe.forEach(stop=>stop())});
</script>

<template>
  <div class="w-full min-w-0 space-y-3 text-sm text-on-surface" :class="{ 'developer-settings': diagnostics }">
    <section v-if="!diagnostics" class="space-y-3 rounded-xl border border-(--menu-border) bg-(--color-surface-container) p-4">
      <h3 class="font-semibold">Подключить устройство</h3>
      <div class="flex flex-wrap gap-2">
        <div v-if="username" class="flex flex-wrap items-center gap-2">
          <span class="text-sm">Моё имя в сети <strong class="text-accent">@{{ username }}</strong></span>
          <UiButton label="Копировать имя" @click="copyUsername" />
        </div>
        <UiButton label="Показать мой QR-код" @click="openPairingDialog" />
      </div>
      <details ref="scanner" class="space-y-2" @toggle="!($event.currentTarget as HTMLDetailsElement).open && closeCamera()">
        <summary class="cursor-pointer rounded-md py-2 font-medium">Сканировать QR-код</summary>
        <div class="flex flex-wrap gap-2">
        <UiButton :label="cameraOpen ? 'Закрыть камеру' : 'Сканировать камерой'" @click="cameraOpen ? closeCamera() : startCamera()" />
        <label class="cursor-pointer rounded-md border border-(--menu-border) px-3 py-1.5 focus-within:ring">
          Выбрать изображение
          <input type="file" accept="image/*" class="sr-only" :disabled="scanning" @change="choosePairingImage" />
        </label>
        <label v-if="/Android|iPhone|iPad/i.test(platform)" class="cursor-pointer rounded-md border border-(--menu-border) px-3 py-1.5 focus-within:ring">
          Сфотографировать QR-код
          <input type="file" accept="image/*" capture="environment" class="sr-only" :disabled="scanning" @change="choosePairingImage" />
        </label>
        </div>
      <div class="rounded-lg border border-dashed p-3 text-center transition-colors"
        :class="dropActive ? 'border-(--color-accent) bg-(--menu-hover)' : 'border-(--menu-border)'"
        @dragover.prevent="dropActive = $event.dataTransfer?.types.includes('Files') === true"
        @dragleave="dropActive = false" @drop.prevent.stop="dropPairingImage">
        Перетащите сюда изображение с QR-кодом
      </div>
      <video v-if="cameraOpen" ref="cameraPreview" autoplay muted playsinline class="max-h-64 w-full rounded-lg bg-black object-contain" />
      </details>
      <form class="flex flex-wrap gap-2" @submit.prevent="readManualCode">
        <UiInput v-model="manualCode" aria-label="Код подключения" placeholder="Код подключения" />
        <UiButton label="Проверить код" :disabled="!manualCode.trim()" @click="readManualCode" />
      </form>
      <dialog ref="qrDialog" aria-labelledby="pairing-title" class="pairing-dialog"
        @click.self="qrDialog?.close()" @keydown.esc.stop>
        <div class="space-y-4 p-4 sm:p-5">
          <header class="flex items-center justify-between gap-3">
            <h4 id="pairing-title" class="font-semibold">QR-код устройства</h4>
            <button type="button" class="grid size-11 shrink-0 place-items-center rounded-lg bg-(--menu-hover) text-xl" aria-label="Закрыть" @click="qrDialog?.close()">×</button>
          </header>
        <template v-if="qrAddress && info?.peerPort">
          <label v-if="info.addresses.length > 1" class="flex flex-wrap items-center gap-2">
            IP в сети
            <select :value="qrAddress" class="rounded-md bg-(--menu-bg) p-1" @change="chosenAddress = ($event.target as HTMLSelectElement).value">
              <option v-for="address in info.addresses" :key="address" :value="address">{{ address }}</option>
            </select>
          </label>
          <canvas ref="qrCanvas" role="img" aria-label="QR-код подключения к этому устройству" class="mx-auto block w-52 max-w-full rounded-lg [image-rendering:pixelated]" />
          <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-(--menu-bg) p-3">
            <span>Код для ввода <strong class="ml-1 select-all font-mono tracking-wider">{{ pairingCode }}</strong></span>
            <UiButton label="Копировать" @click="copyPairingCode" />
          </div>
          <p v-if="copyStatus" role="status">{{ copyStatus }}</p>
          <p>На втором устройстве откройте «Устройства» и отсканируйте QR или введите код.</p>
        </template>
        <p v-else role="status">QR-код появится, когда станут доступны IP и P2P-порт.</p>
        </div>
      </dialog>
      <p v-if="scanning" role="status">Читаем QR-код…</p>
      <p v-if="pairingError" role="alert">{{ pairingError }}</p>
      <div v-if="importedEndpoint" class="flex flex-wrap items-center gap-2">
        <span>{{ importedEndpoint.ip }}:{{ importedEndpoint.port }}</span>
        <UiButton label="Подключить" :disabled="connecting" @click="connect(importedEndpoint.ip, importedEndpoint.port, importedEndpoint)" />
      </div>
    </section>
    <section v-if="diagnostics" class="developer-card">
      <h3 class="developer-heading"><Network :size="17" aria-hidden="true" /> Локальная сеть</h3>
      <dl class="developer-details">
        <div>
          <dt>Сервер Snapi</dt>
          <dd class="developer-server" :class="{ 'is-connected': api.status.value === 'open' }">
            <span aria-hidden="true"></span>{{ api.status.value === "open" ? "Подключён" : "Нет соединения" }}
          </dd>
        </div>
        <div><dt>P2P-порт</dt><dd class="font-mono">{{ info?.peerPort ?? "Недоступен" }}</dd></div>
        <div v-if="info?.hostname"><dt>Имя в сети</dt><dd>{{ info.hostname }}</dd></div>
        <div class="developer-addresses">
          <dt>IP этого устройства</dt>
          <dd class="font-mono">{{ info?.addresses.join(", ") || "Недоступен" }}</dd>
        </div>
      </dl>
      <p v-if="connectedEndpoint" class="developer-status select-all break-all" role="status">{{ connectedEndpoint }}</p>
      <form class="developer-connect" @submit.prevent="connect(ip, port)">
        <label class="developer-field developer-host">
          <span>Имя или IP устройства</span>
          <UiInput v-model="ip" placeholder="192.168.1.10" />
        </label>
        <label ref="portField" class="developer-field">
          <span>P2P-порт</span>
          <UiNumberInput v-model="port" :min="0" :max="65535" />
        </label>
        <UiButton class="developer-primary" type="submit" label="Подключить" :disabled="connecting || !ip.trim()" />
      </form>
      <p v-if="ip && port < 1" class="text-xs text-on-surface-variant">Укажите P2P-порт из настроек второго устройства.</p>
    </section>
    <section v-if="diagnostics" class="developer-card">
      <h3 class="developer-heading"><ScrollText :size="17" aria-hidden="true" /> Журнал диагностики</h3>
      <div class="flex flex-wrap gap-2">
        <UiButton v-if="desktopBackend" label="Перезапустить бэкенд"
          :disabled="controllingBackend || restartingBackend || api.status.value !== 'open'" @click="restartBackend" />
        <UiButton v-if="desktopBackend && api.status.value === 'open'" label="Остановить сервер"
          :disabled="controllingBackend || restartingBackend" @click="changeBackendState(false)" />
        <UiButton v-else-if="desktopBackend" label="Запустить сервер в фоне"
          :disabled="controllingBackend || restartingBackend" @click="changeBackendState(true)" />
        <UiButton label="Обновить журнал" @click="loadLogs" />
        <UiButton label="Скопировать" :disabled="!logs.length" @click="copyLogs" />
        <UiButton v-if="/Windows/i.test(platform)" label="Тест уведомления Windows" @click="testNotification" />
      </div>
      <p v-if="restartStatus" role="status">{{ restartStatus }}</p>
      <p v-if="logStatus" role="status">{{ logStatus }}</p>
      <pre v-if="logText" class="developer-log" tabindex="0" aria-label="Журнал диагностики">{{ logText }}</pre>
      <p v-else class="text-(--menu-text-muted)">Событий пока нет.</p>
    </section>
    <section v-if="diagnostics && /Android/i.test(platform)" class="developer-card">
      <h3 class="developer-heading"><Smartphone :size="17" aria-hidden="true" /> Обновление Android</h3>
      <p>Запустите раздачу APK на ПК командой <code>npm run serve:android</code> и вставьте показанный адрес Wi-Fi.</p>
      <form class="flex flex-wrap gap-2" @submit.prevent="openUpdatePage">
        <UiInput v-model="updateAddress" aria-label="Адрес обновления" placeholder="http://192.168.1.10:4174" />
        <UiButton type="submit" label="Открыть страницу обновления" :disabled="!updateAddress.trim()" />
      </form>
      <p v-if="updateError" role="alert">{{ updateError }}</p>
    </section>
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h3 class="font-semibold">Устройства в сети</h3>
      <div class="flex flex-wrap gap-2">
        <UiButton :label="searchingDevices ? 'Ищем устройства…' : 'Обновить список'" :disabled="searchingDevices" @click="search" />
        <UiButton v-if="!diagnostics && hasTrustedConnection" label="Синхронизировать" :disabled="syncing" @click="syncNow" />
      </div>
    </div>
    <ConfirmAction :open="!!forgetTarget" title="Забыть устройство"
      :message="'Разорвать связь с устройством «' + (forgetTarget?.hostname || forgetTarget?.deviceId || '') + '»? Для нового подключения понадобится подтвердить доступ снова. История чатов останется на этом устройстве.'"
      confirm-label="Забыть" cancel-label="Отмена" highlight="cancel" @decision="forgetDevice" />
    <p v-if="forgetStatus" role="status">{{ forgetStatus }}</p>
    <p v-if="syncStatus" role="status">{{ syncStatus }}</p>
    <p v-if="error" role="alert" class="text-(--color-error)">{{ error }}</p>
    <div v-if="!visibleDevices.length && (loadingDevices || searchingDevices)" role="status" class="space-y-2">
      <span class="sr-only">Загружаем устройства</span>
      <div v-for="row in 2" :key="row" aria-hidden="true"
        class="flex items-center gap-3 rounded-xl border border-(--menu-border) bg-(--color-surface-container) p-4 motion-safe:animate-pulse">
        <div class="size-9 shrink-0 rounded-lg bg-(--color-surface-container-high)"></div>
        <div class="flex-1 space-y-2">
          <div class="h-3 w-1/2 rounded bg-(--color-surface-container-high)"></div>
          <div class="h-2 w-1/3 rounded bg-(--color-surface-container-high)"></div>
        </div>
      </div>
    </div>
    <p v-else-if="!visibleDevices.length" role="status" class="text-(--menu-text-muted)">Устройства Snapi пока не найдены</p>
    <ul v-else class="space-y-2">
      <li v-for="device in visibleDevices" :key="device.deviceId" class="space-y-3 rounded-xl border border-(--menu-border) bg-(--color-surface-container) p-4">
        <div class="flex items-center gap-3"><Smartphone :size="20" class="shrink-0 text-accent"/><span class="break-all font-medium">{{ device.hostname || (diagnostics ? device.deviceId : "Устройство " + device.deviceId.slice(-6).toUpperCase()) }}</span></div>
        <div v-if="diagnostics" class="break-all text-(--menu-text-muted)">{{ device.ip || device.ipAddress }}<span v-if="device.port">:{{ device.port }}</span></div>
        <p class="flex items-center gap-2" aria-live="polite">
          <template v-if="device.status==='blocked'"><ShieldAlert :size="16"/> Заблокировано</template>
          <template v-else-if="device.status==='pending'"><ShieldAlert :size="16"/> Ожидает разрешения</template>
          <template v-else-if="device.connected && device.transferring"><ArrowLeftRight :size="16" class="text-accent motion-safe:animate-pulse"/> Обмен данными</template>
          <template v-else-if="device.connected"><CircleCheck :size="16" class="text-accent"/> Подключено</template>
          <template v-else-if="device.status==='discovered'"><CircleDot :size="16" class="text-accent"/> Найдено в сети</template>
          <template v-else><CircleOff :size="16" class="text-(--menu-text-muted)"/> Доверенное · без соединения</template>
        </p>
        <div v-if="device.status === 'trusted' && !diagnostics" class="space-y-2 border-t border-(--menu-border) pt-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span>{{ device.access?.mode === "all" ? "Доступ ко всем чатам" : device.access?.mode === "chat" ? "Доступ к одному чату" : "Чаты закрыты" }}</span>
            <UiButton label="Настроить доступ" @click="editAccess(device)" />
          </div>
          <p v-if="device.access?.expiresAt" class="text-(--menu-text-muted)">До {{ new Date(device.access.expiresAt).toLocaleString() }}</p>
          <form v-if="accessDevice === device.deviceId" class="space-y-3" @submit.prevent="saveAccess">
            <label class="flex flex-wrap items-center gap-2">
              Чаты
              <select v-model="accessMode" class="rounded-md bg-(--menu-bg) p-2 text-on-surface">
                <option value="none">Не делиться</option>
                <option value="chat">Один чат</option>
                <option value="all">Все чаты</option>
              </select>
            </label>
            <div v-if="accessMode === 'chat'" class="space-y-2">
              <label class="flex flex-wrap gap-2">
                Мой чат
                <select :value="accessChat" @change="accessChat = ($event.target as HTMLSelectElement).value"
                  class="max-w-full rounded-md bg-(--menu-bg) p-2 text-on-surface">
                  <option value="">Выбрать чат</option>
                  <option v-for="chat in shareableChats" :key="chat.id" :value="chat.id">{{ chat.label }}</option>
                </select>
              </label>
              <div class="flex flex-wrap items-center gap-2">
                <UiInput v-model="accessChat" aria-label="Код общего чата" placeholder="Код общего чата" />
                <UiButton label="Копировать код" :disabled="!accessChat" @click="copyChatId" />
              </div>
              <p class="text-(--menu-text-muted)">На втором устройстве выберите «Один чат» и введите тот же код.</p>
            </div>
            <label v-if="accessMode !== 'none'" class="flex flex-wrap items-center gap-2">
              Срок
              <select v-model.number="accessMinutes" class="rounded-md bg-(--menu-bg) p-2 text-on-surface">
                <option :value="0">До отключения вручную</option>
                <option :value="15">15 минут</option>
                <option :value="60">1 час</option>
                <option :value="480">8 часов</option>
              </select>
            </label>
            <UiButton label="Сохранить доступ" :disabled="savingAccess || (accessMode === 'chat' && !accessChat.trim())" @click="saveAccess" />
            <p v-if="accessStatus" role="status">{{ accessStatus }}</p>
          </form>
        </div>
        <div v-if="device.status === 'pending'" class="flex flex-wrap gap-2">
          <UiButton label="Разрешить" @click="chooseRelationship(device)" />
          <UiButton label="Подтвердить для групп" :disabled="connecting" @click="approveForGroups(device.deviceId)" />
        </div>
        <UiButton v-if="device.status !== 'discovered'" label="Забыть устройство" :disabled="forgetting"
          @click="forgetTarget = device" />
        <UiButton v-if="device.ip && device.port && !device.connected && device.status!=='blocked'"
          label="Подключить" :disabled="connecting" @click="connect(device.ip,device.port)" />
        <UiButton v-else-if="diagnostics && device.status==='trusted' && !device.connected && (device.ip || device.ipAddress)"
          label="Подключить по IP" @click="selectDevice(device.ip || device.ipAddress)" />
      </li>
    </ul>
  </div>
</template>
<style scoped>
.developer-settings {
  --color-surface-container-lowest: var(--color-surface-container-high);
}
.developer-card {
  display: grid;
  gap: .85rem;
  padding: clamp(.85rem, 3vw, 1.15rem);
  border: 1px solid var(--menu-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface-container);
}
.developer-heading {
  display: flex;
  align-items: center;
  gap: .55rem;
  font-weight: 600;
}
.developer-heading svg { color: var(--color-accent); }
.developer-details {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr));
  gap: .65rem;
}
.developer-details > div {
  padding: .6rem .7rem;
  border-radius: var(--radius-default);
  background: var(--color-surface-container-high);
}
.developer-addresses { grid-column: 1 / -1; }
.developer-details dt, .developer-field > span {
  color: var(--color-on-surface-variant);
  font-size: .75rem;
}
.developer-details dd {
  margin: .2rem 0 0;
  overflow-wrap: anywhere;
  user-select: text;
}
.developer-server {
  display: flex;
  align-items: center;
  gap: .35rem;
}
.developer-server > span {
  width: .45rem;
  height: .45rem;
  border-radius: 50%;
  background: var(--color-on-surface-variant);
  flex-shrink: 0;
}
.developer-server.is-connected > span { background: var(--color-accent); }
.developer-connect {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  gap: .55rem;
}
.developer-field { display: grid; gap: .3rem; }
.developer-host { flex: 1 1 12rem; min-width: 0; }
.developer-host input { max-width: none; }
.developer-connect button { min-height: 2.4rem; }
.developer-primary {
  --color-surface-container-lowest: color-mix(in srgb, var(--color-accent) 20%, var(--color-surface-container-high));
}
.developer-settings :deep(button:disabled) { opacity: .55; cursor: default; }
.developer-settings :deep(button:focus-visible) {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}
.developer-settings :deep(input::placeholder) { color: var(--color-on-surface-variant); opacity: 1; }
.developer-status { font-size: .75rem; color: var(--color-on-surface-variant); }
.developer-log {
  max-height: 16rem;
  overflow: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  padding: .75rem;
  border: 1px solid var(--menu-border);
  border-radius: var(--radius-default);
  background: var(--color-surface-container-high);
  font-size: .75rem;
}

.pairing-dialog {
  position: fixed;
  inset: 0;
  margin: auto;
  width: min(25rem, calc(100vw - 32px));
  max-height: calc(var(--snapi-viewport-height, 100dvh) - max(24px, env(safe-area-inset-top)) - max(24px, env(safe-area-inset-bottom)));
  overflow: auto;
  color: var(--color-on-surface);
  background: var(--color-surface-container);
  border: 1px solid var(--menu-border);
  border-radius: 20px;
}
.pairing-dialog::backdrop {
  background: rgb(0 0 0 / 60%);
}
</style>
