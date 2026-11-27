<script setup lang="ts">
import { computed, ref } from "vue";
import { useNodeStore } from "@/stores/node";
import type { AppNode } from "@/types/chat";
import { createChatTable, type ChatTable, type WorkspaceBlock } from "@/types/chatWorkspace";
import ChatTableEditor from "@/components/ChatHome/layout/ChatTableEditor.vue";

import { getWorkspaceBlock, workspaceBlockOptions } from "@/services/plugins/api/chatTypes";
import ChatInput from "@/components/ChatHome/chat-input/ChatInput.vue";
import RoomHistory from "@/components/ChatHome/chat-room/RoomHistory.vue";
import { useMessagesStore } from "@/stores/messages";
import type { ChatAttachment } from "@/config/chatInput";
const cryptoId = () => crypto.randomUUID();
const messages = useMessagesStore();
const message = ref("");
async function send(payload: { text: string; attachments?: ChatAttachment[] }) {
  if (messages.editingMessage) await messages.saveEditedMessage(messages.editingMessage.id, { text: payload.text, attachments: payload.attachments ?? [] });
  else await messages.sendFromChatInput({text: payload.text, attachments: payload.attachments ?? []}, props.chat.id);
  message.value = "";
}
const emit = defineEmits<{saved: []}>();
const props = defineProps<{ chat: AppNode; kind: "table" | "constructor" }>();
const nodeStore = useNodeStore();
const initial = props.chat.metaDate.chat?.workspace ?? {};
const table = ref<ChatTable>(
  initial.table ? JSON.parse(JSON.stringify(initial.table)) : createChatTable(),
);
const blocks = ref<WorkspaceBlock[]>(JSON.parse(JSON.stringify(initial.blocks ?? (props.chat.metaDate.chat?.chatType === "table" ? [{ id: crypto.randomUUID(), title: "Таблица", kind: "table", table: table.value }] : props.chat.metaDate.chat?.chatType === "constructor" ? [] : [{ id: crypto.randomUUID(), title: "Переписка", kind: "messages" }]))));
const draft = computed(() => props.kind === "table" ? table.value : blocks.value);
const saved = ref(JSON.stringify(draft.value));
const dirty = computed(() => JSON.stringify(draft.value) !== saved.value);
const busy = ref(false);
const status = ref("");
const failed = ref(false);

const arranging = ref(props.chat.metaDate.chat?.chatType !== "constructor" || !blocks.value.length);
const blockLabels = { messages: "Переписка", code: "Код", palette: "Палитра", note: "Заметка", checklist: "Чек-лист", table: "Таблица" } as const;

function addBlock(kind: keyof typeof blockLabels) {
  const block = { id: crypto.randomUUID(), title: blockLabels[kind] };
  switch (kind) {
    case "messages": if (!blocks.value.some(item => item.kind === kind)) blocks.value.push({...block, kind}); break;
    case "palette": blocks.value.push({...block, kind, colors: []}); break;
    case "code":
    case "note": blocks.value.push({ ...block, kind, text: "" }); break;
    case "checklist": blocks.value.push({ ...block, kind, items: [] }); break;
    case "table": blocks.value.push({ ...block, kind, table: createChatTable() }); break;
  }
}

function addChecklistItem(block: Extract<WorkspaceBlock, { kind: "checklist" }>) {
  block.items.push({ id: crypto.randomUUID(), text: "", done: false });
}

function moveBlock(index: number, direction: -1 | 1) {
  const target = index + direction;
  if (target < 0 || target >= blocks.value.length) return;
  const [block] = blocks.value.splice(index, 1);
  if (block) blocks.value.splice(target, 0, block);
}

const source = ref<string | null>(null);
const sourceError = ref("");
const fileInput = ref<HTMLInputElement | null>(null);
const formatSource = () => "export default " + JSON.stringify(blocks.value, null, 2) + " as const;\n";

async function applySource() {
  if (source.value === null) return true;
  try {
    const { parseLayout } = await import("@/types/layoutSource");
    blocks.value = parseLayout(source.value);
    source.value = null;
    sourceError.value = "";
    return true;
  } catch (error) {
    sourceError.value = error instanceof Error ? error.message : "Ошибка в раскладке";
    return false;
  }
}

async function loadSource(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  try { source.value = await file.text(); sourceError.value = ""; }
  catch { sourceError.value = "Не удалось прочитать файл"; }
}

function downloadSource() {
  const link = document.createElement("a");
  const url = URL.createObjectURL(new Blob([source.value ?? formatSource()], {type: "text/plain;charset=utf-8"}));
  link.href = url;
  link.download = "snapi-layout.ts";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function save() {
  if (busy.value || !(await applySource())) return;
  const snapshot = JSON.stringify(draft.value);
  if (snapshot === saved.value && props.chat.metaDate.chat?.chatType === props.kind) { arranging.value = false; return; }
  busy.value = true;
  failed.value = false;
  status.value = "";
  const metadata = props.chat.metaDate;
  const chat = metadata.chat;
  const workspace = { ...chat?.workspace };
  if (props.kind === "table") workspace.table = JSON.parse(snapshot);
  else workspace.blocks = JSON.parse(snapshot);
  try {
    await nodeStore.updateNode(props.chat.id, {
      metaDate: { ...metadata, chat: { avatarUrl: "", ...chat, chatType: props.kind, workspace } },
    });
    saved.value = snapshot;
    status.value = "Сохранено";
    arranging.value = false;
    emit("saved");
  } catch {
    failed.value = true;
    status.value = "Не удалось сохранить изменения";
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2 class="text-lg font-semibold">{{ kind === "table" ? "Таблица" : "Конструктор" }}</h2>
      <div class="flex items-center gap-3">
        <button v-if="kind === 'constructor' && !arranging" class="rounded-lg px-3 py-1.5 text-sm hover:bg-(--menu-hover)" @click="arranging = true">Настроить экран</button>
        <span role="status" class="text-sm" :class="failed ? 'text-red-400' : 'text-outline'">
          {{ status && (failed || !dirty) ? status : "" }}
        </span>
        <button type="button" :disabled="busy || (!dirty && !arranging)" class="rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50" @click="save">
          {{ busy ? "Сохранение…" : "Сохранить" }}
        </button>
      </div>
    </div>

    <ChatTableEditor v-if="kind === 'table'" :table="table" :disabled="busy" />
    <fieldset v-else :disabled="busy" class="min-w-0 space-y-3 disabled:opacity-60">
      <div v-if="arranging" class="space-y-2">
        <div class="flex flex-wrap gap-3 text-sm">
          <button v-if="source === null" @click="source = formatSource(); sourceError = ''">Редактор TypeScript</button>
          <button v-else @click="applySource">Применить код</button>
          <button v-if="source !== null" @click="source = null; sourceError = ''">Отмена</button>
          <button @click="downloadSource">Скачать .ts</button>
          <button @click="fileInput?.click()">Загрузить .ts</button>
          <input ref="fileInput" type="file" accept=".ts" hidden @change="loadSource" />
        </div>
        <textarea v-if="source !== null" v-model="source" aria-label="Код раскладки TypeScript" spellcheck="false" class="min-h-64 w-full rounded-lg bg-black/30 p-3 font-mono text-sm" />
        <p v-if="sourceError" role="alert" class="text-red-400">{{ sourceError }}</p>
      </div>
      <div v-if="arranging && source === null" class="flex flex-wrap gap-2">
        <button v-for="(label, blockKind) in blockLabels" :key="blockKind" type="button" class="rounded-lg bg-(--menu-hover) px-3 py-1.5 text-sm hover:brightness-125" @click="addBlock(blockKind)">
          + {{ label }}
        </button>
        <button v-for="plugin in workspaceBlockOptions" :key="plugin.id" type="button" class="rounded-lg bg-(--menu-hover) px-3 py-1.5 text-sm" @click="blocks.push({id: cryptoId(), title: plugin.label, kind: 'plugin', pluginType: plugin.id, data: null})">+ {{ plugin.label }}</button>
      </div>

      <div v-if="source === null" class="grid grid-cols-1 gap-3 md:grid-cols-2">
      <section v-for="(block, index) in blocks" :key="block.id" :class="!block.half && 'md:col-span-2'" class="min-w-0 space-y-3 rounded-xl border border-(--menu-border) p-3">
        <div v-if="arranging" class="flex items-center gap-2">
          <button class="rounded px-2 text-xs" @click="block.half = !block.half">{{ block.half ? "½ ширины" : "Вся ширина" }}</button>
          <input v-model="block.title" aria-label="Название блока" class="min-w-0 flex-1 rounded-lg bg-(--menu-hover) px-3 py-2 text-sm focus-visible:outline-accent" />
          <button type="button" :disabled="index === 0" aria-label="Переместить блок вверх" class="rounded px-2 py-1 hover:bg-(--menu-hover) disabled:opacity-30" @click="moveBlock(index, -1)">↑</button>
          <button type="button" :disabled="index === blocks.length - 1" aria-label="Переместить блок вниз" class="rounded px-2 py-1 hover:bg-(--menu-hover) disabled:opacity-30" @click="moveBlock(index, 1)">↓</button>
          <button type="button" aria-label="Удалить блок" class="rounded px-2 py-1 hover:bg-(--menu-hover)" @click="blocks.splice(index, 1)">×</button>
        </div>
        <h3 v-else class="font-medium">{{ block.title }}</h3>
        <div v-if="block.kind === 'messages'" class="space-y-2">
          <div class="max-h-[55vh] overflow-auto"><RoomHistory /></div>
          <ChatInput v-model="message" @send="send" />
        </div>
        <textarea v-else-if="block.kind === 'code'" v-model="block.text" spellcheck="false" aria-label="Код" class="min-h-64 w-full rounded-lg bg-black/30 p-3 font-mono text-sm" />
        <div v-else-if="block.kind === 'palette'" class="space-y-2">
          <div v-for="(color, i) in block.colors" :key="i" class="flex items-center gap-2">
            <input type="color" v-model="color.value" aria-label="Цвет" /><input v-model="color.name" aria-label="Название цвета" placeholder="Название" class="min-w-0 flex-1 bg-transparent"/><code>{{ color.value }}</code><button aria-label="Удалить цвет" @click="block.colors.splice(i, 1)">×</button>
          </div>
          <button @click="block.colors.push({value:'#4ea8ff',name:''})">+ Цвет</button>
        </div>
        <textarea v-else-if="block.kind === 'note'" v-model="block.text" aria-label="Текст заметки" rows="3" class="w-full rounded-lg bg-(--menu-hover) px-3 py-2 text-sm focus-visible:outline-accent" />
        <div v-else-if="block.kind === 'checklist'" class="space-y-2">
          <div v-for="(item, itemIndex) in block.items" :key="item.id" class="flex items-center gap-2">
            <input v-model="item.done" type="checkbox" :aria-label="`Отметить пункт ${itemIndex + 1}`" class="accent-accent" />
            <input v-model="item.text" :aria-label="`Текст пункта ${itemIndex + 1}`" class="min-w-0 flex-1 rounded bg-(--menu-hover) px-2 py-1 text-sm focus-visible:outline-accent" />
            <button type="button" :aria-label="`Удалить пункт ${itemIndex + 1}`" class="rounded px-2 py-1 hover:bg-(--menu-hover)" @click="block.items.splice(itemIndex, 1)">×</button>
          </div>
          <button type="button" class="rounded-lg bg-(--menu-hover) px-3 py-1.5 text-sm hover:brightness-125" @click="addChecklistItem(block)">Добавить пункт</button>
        </div>
        <template v-else-if="block.kind === 'plugin'">
          <component v-if="getWorkspaceBlock(block.pluginType)" :is="getWorkspaceBlock(block.pluginType)?.component" :chat-id="chat.id" :block-id="block.id" v-model="block.data" />
          <span v-else>Блок плагина недоступен</span>
        </template>
        <ChatTableEditor v-else :table="block.table" :disabled="busy" />
      </section>
      </div>
    </fieldset>
  </div>
</template>
