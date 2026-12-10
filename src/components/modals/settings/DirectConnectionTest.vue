<script setup lang="ts">
import { onBeforeUnmount, ref } from "vue";
import UiButton from "@/components/ui/UiButton.vue";

const incoming = ref("");
const outgoing = ref("");
const status = ref("Ожидаем приглашение");
const error = ref("");
const busy = ref(false);
const connected = ref(false);
const received = ref(0);
let peer: RTCPeerConnection | undefined;
let channel: RTCDataChannel | undefined;

function reset() {
  const old = peer;
  peer = undefined;
  channel = undefined;
  old?.close();
  connected.value = false;
  received.value = 0;
  outgoing.value = "";
  error.value = "";
  status.value = "Ожидаем приглашение";
}

function attach(connection: RTCPeerConnection, data: RTCDataChannel) {
  if (data.label !== "snapi-direct-test") { data.close(); return; }
  channel = data;
  data.onopen = () => {
    if (peer !== connection) return;
    connected.value = true;
    status.value = "Прямой канал подключён";
  };
  data.onmessage = event => {
    if (peer === connection && event.data === "snapi-direct-test") received.value++;
  };
  data.onclose = () => {
    if (peer !== connection) return;
    connected.value = false;
    status.value = "Канал закрыт";
  };
}

function createPeer() {
  const connection = new RTCPeerConnection({ iceServers: [] });
  peer = connection;
  connection.ondatachannel = event => attach(connection, event.channel);
  connection.onconnectionstatechange = () => {
    if (peer !== connection) return;
    if (connection.connectionState === "failed" || connection.connectionState === "disconnected") {
      connected.value = false;
      status.value = "Прямой путь недоступен из этой сети";
    }
  };
  return connection;
}

function waitForCandidates(connection: RTCPeerConnection) {
  if (connection.iceGatheringState === "complete") return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    function finish(timedOut = false) {
      clearTimeout(timer);
      connection.removeEventListener("icegatheringstatechange", check);
      if (timedOut) reject(new Error("Не удалось собрать адреса для прямого подключения."));
      else resolve();
    }
    function check() { if (connection.iceGatheringState === "complete") finish(); }
    const timer = setTimeout(() => finish(true), 5000);
    connection.addEventListener("icegatheringstatechange", check);
  });
}

function read(type: "offer" | "answer"): RTCSessionDescriptionInit {
  try {
    if (incoming.value.length > 24000) throw new Error();
    const value = JSON.parse(incoming.value);
    if (value?.protocol === "snapi-direct/1" && value.type === type && typeof value.sdp === "string") {
      return { type, sdp: value.sdp };
    }
  } catch {}
  throw new Error(type === "offer" ? "Вставьте приглашение Snapi." : "Вставьте ответ Snapi.");
}

async function run(action: "offer" | "answer" | "apply") {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    if (action === "apply") {
      if (!peer || peer.signalingState !== "have-local-offer") throw new Error("Сначала создайте приглашение.");
      await peer.setRemoteDescription(read("answer"));
      if (!connected.value) status.value = "Проверяем прямое соединение…";
      return;
    }
    const offer = action === "answer" ? read("offer") : undefined;
    reset();
    const connection = createPeer();
    if (offer) await connection.setRemoteDescription(offer);
    else attach(connection, connection.createDataChannel("snapi-direct-test"));
    await connection.setLocalDescription(offer ? await connection.createAnswer() : await connection.createOffer());
    await waitForCandidates(connection);
    if (peer !== connection || !connection.localDescription) return;
    outgoing.value = JSON.stringify({ protocol: "snapi-direct/1", ...connection.localDescription.toJSON() });
    if (!connected.value) status.value = offer ? "Отправьте ответ создателю приглашения" : "Отправьте приглашение второму устройству";
  } catch (reason) {
    if (action !== "apply") reset();
    error.value = reason instanceof Error ? reason.message : String(reason);
  } finally { busy.value = false; }
}

async function copy() {
  try { await navigator.clipboard.writeText(outgoing.value); }
  catch { error.value = "Выделите текст и скопируйте его вручную."; }
}

function send() {
  if (channel?.readyState === "open") channel.send("snapi-direct-test");
}

onBeforeUnmount(reset);
</script>

<template>
  <details class="space-y-3 rounded-xl border border-(--menu-border) p-3">
    <summary class="cursor-pointer font-medium">Прямое соединение · эксперимент</summary>
    <p class="text-sm text-on-surface-variant">
      Создайте приглашение, передайте его другому устройству и вставьте полученный ответ.
      Передавайте приглашение и ответ через доверенный канал. Тест использует только прямое соединение.
    </p>
    <textarea v-model="incoming" maxlength="24000" aria-label="Приглашение или ответ"
      class="w-full rounded-lg border border-(--menu-border) bg-(--menu-bg) p-2 text-xs" rows="3" />
    <div class="flex flex-wrap gap-2">
      <UiButton label="Создать приглашение" :disabled="busy" @click="run('offer')" />
      <UiButton label="Создать ответ" :disabled="busy || !incoming.trim()" @click="run('answer')" />
      <UiButton label="Применить ответ" :disabled="busy || !incoming.trim()" @click="run('apply')" />
      <UiButton label="Сбросить" :disabled="busy" @click="reset" />
    </div>
    <template v-if="outgoing">
      <textarea :value="outgoing" readonly aria-label="Код для отправки"
        class="w-full rounded-lg border border-(--menu-border) bg-(--menu-bg) p-2 text-xs" rows="3" />
      <UiButton label="Копировать код" @click="copy" />
    </template>
    <p role="status" class="text-sm">{{ status }}</p>
    <p v-if="error" role="alert" class="text-sm text-error">{{ error }}</p>
    <UiButton v-if="connected" label="Отправить тест" @click="send" />
    <p v-if="received" role="status" class="text-sm">Получено тестовых сообщений: {{ received }}</p>
  </details>
</template>