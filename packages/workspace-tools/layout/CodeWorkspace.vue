<script setup lang="ts">
import {pluginState} from "@/services/plugins/packs";
import { onMounted, onUnmounted, ref, watch, computed } from "vue";
import { listTemplates, readTemplate, saveTemplate } from "../templates";
import UiDropdown from "@/components/ui/UiDropdown.vue";
import type { AppNode } from "@/types/chat";
import { workspaceNavigation } from "@/components/ChatHome/layout/workspaceNavigation";
import { useNodeStore } from "@/stores/node";

const props = defineProps<{ chat: AppNode }>();
const emit = defineEmits<{ messages: []; saved: [] }>();
const store = useNodeStore();
const workspace = props.chat.metaDate.chat?.workspace;
const saved = ref(workspace?.source ?? "");
const hasLayout = !!workspace?.blocks?.length;
const stage = ref<"start" | "code" | "preview" | "view">(saved.value || hasLayout ? "view" : "start");
const fullscreen = ref(stage.value === "start");
const draft = ref(saved.value);
const frame = ref<HTMLIFrameElement>();
const file = ref<HTMLInputElement>();
const documentText = ref("");
const error = ref("");
const busy = ref(false);
const templateName = ref("");
const templates = ref<string[]>([]);
const selectedTemplate = ref("");
const templateError = ref("");
const templateOptions = computed(() => [
  { value: "", label: "Готовые шаблоны" },
  ...templates.value.map(name => ({ value: name, label: name })),
]);

async function refreshTemplates() {
  try { templates.value = await listTemplates(); }
  catch (e) { templateError.value = String(e); }
}

async function openTemplate(name: string) {
  if (!name) return;
  try {
    const code = await readTemplate(name);
    edit();
    draft.value = code;
    templateError.value = "";
  } catch (e) { templateError.value = String(e); }
  finally { selectedTemplate.value = ""; }
}
const starter = [
  "type SnapiUI = {",
  "  button(label: string, onClick?: () => void): HTMLButtonElement;",
  "  input(label: string, placeholder?: string): HTMLInputElement;",
  "  card(title: string, ...children: Node[]): HTMLElement;",
  "  stack(...children: Node[]): HTMLDivElement;",
  "};",
  "",
  "export default function render(root: HTMLElement, chat: { label: string }, ui: SnapiUI) {",
  '  const input = ui.input("Идея", "Запишите идею");',
  '  const output = document.createElement("p");',
  '  const button = ui.button("Добавить", () => {',
  '    output.textContent = input.value;',
  '    input.value = "";',
  "  });",
  "  root.style.padding = '24px';",
  "  root.append(ui.card(chat.label, ui.stack(input, button, output)));",
  "}",
].join("\n");

function edit() {
  draft.value = saved.value || starter;
  templateName.value = props.chat.label.replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 80) || "Интерфейс";
  error.value = "";
  fullscreen.value = true;
  stage.value = "code";
}
async function compile() {
  const { compileWorkspace } = await import("@/types/compileWorkspace");
  const theme = getComputedStyle(document.documentElement);
  documentText.value = compileWorkspace(draft.value, props.chat.label, {
    background: theme.getPropertyValue("--color-surface-container"),
    foreground: theme.getPropertyValue("--color-on-surface"),
    accent: theme.getPropertyValue("--color-accent"),
  });
}
async function preview() {
  previewData = JSON.parse(JSON.stringify(props.chat.metaDate.chat?.workspace?.data ?? {}));
  previewChanges = {};
  error.value = "";
  try { await compile(); stage.value = "preview"; }
  catch (e) { error.value = String(e); }
}
async function load(event: Event) {
  const input = event.target as HTMLInputElement;
  const selected = input.files?.[0];
  input.value = "";
  if (!selected) return;
  try { const source = await selected.text(); edit(); draft.value = source; }
  catch (e) { error.value = String(e); }
}
async function save() {
  if (busy.value || error.value) return;
  templateError.value = "";
  busy.value = true;
  try {
    await storageQueue;
    const name = templateName.value.trim();
    await saveTemplate(name, draft.value);
    const meta = props.chat.metaDate;
    const workspace = meta.chat?.workspace;
    await store.updateNode(props.chat.id, {
      metaDate: {
        ...meta,
        chat: {
          avatarUrl: "",
          ...meta.chat,
          chatType: "constructor",
          workspace: {
            ...workspace,
            source: draft.value,
            data: { ...workspace?.data, ...previewChanges },
          },
        },
      },
    });
    saved.value = draft.value;
    fullscreen.value = false;
    stage.value = "view";
    void refreshTemplates();
    emit("saved");
  } catch (e) { templateError.value = String(e); }
  finally { busy.value = false; }
}
async function exitEditor() {
  fullscreen.value = false;
  error.value = "";
  if (!saved.value && !hasLayout) { emit("messages"); return; }
  draft.value = saved.value;
  if (saved.value) await compile();
  stage.value = "view";
}
let storageQueue = Promise.resolve();
let previewData: Record<string, unknown> = {};
let previewChanges: Record<string, unknown> = {};

watch(() => props.chat.metaDate.chat?.workspace?.data, (data, previous) => {
  if (stage.value !== "view") return;
  for (const key of new Set([...Object.keys(previous ?? {}), ...Object.keys(data ?? {})])) {
    const value = data?.[key];
    if (JSON.stringify(value) !== JSON.stringify(previous?.[key])) {
      frame.value?.contentWindow?.postMessage({type: "snapi-storage-change", key, value: value === undefined ? undefined : JSON.parse(JSON.stringify(value))}, "*");
    }
  }
});

function receive(e: MessageEvent) {
  if (e.source !== frame.value?.contentWindow) return;
  const request = e.data;
  if (request?.type === "snapi-storage") {
    const requester = frame.value?.contentWindow;
    const preview = stage.value === "preview";
    storageQueue = storageQueue.then(async () => {
      if (requester !== frame.value?.contentWindow) return;
      const { id, action, key, value } = request;
      const reply = (fields: object) => requester?.postMessage({type: "snapi-storage-result", id, ...fields}, "*");
      try {
        if (typeof key !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(key)) throw Error("Недопустимый ключ");
        const meta = props.chat.metaDate;
        const chat = meta.chat;
        const workspace = chat?.workspace;
        const data = preview ? previewData : workspace?.data ?? {};
        if (action === "get") {
          reply({value: Object.hasOwn(data, key) ? JSON.parse(JSON.stringify(data[key])) : undefined});
          return;
        }
        if (action !== "set") throw Error("Неизвестная операция");
        const serialized = JSON.stringify(value);
        if (serialized === undefined) throw Error("Ожидается значение JSON");
        const next = {...data, [key]: JSON.parse(serialized)};
        if (preview) {
          previewData = next;
          previewChanges = { ...previewChanges, [key]: next[key] };
        }
        else await store.updateNode(props.chat.id, {metaDate: {...meta, chat: {avatarUrl: "", ...chat, workspace: {...workspace, data: next}}}});
        reply({});
      } catch (error) { reply({error: String(error)}); }
    });
    return;
  }
  if (frame.value && e.source === frame.value.contentWindow && typeof e.data?.workspaceError === "string") error.value = e.data.workspaceError;
}
watch(workspaceNavigation, (request) => {
  if (request?.chatId === props.chat.id && request.action === "code") {
    edit();
    workspaceNavigation.value = undefined;
  }
}, { immediate: true });
onMounted(async () => {
  window.addEventListener("message", receive);
  void refreshTemplates();
  if (saved.value && stage.value === "view") try { await compile(); } catch (e) { error.value = String(e); }
});
onUnmounted(() => window.removeEventListener("message", receive));
</script>
<template>
  <Teleport to="body" :disabled="!fullscreen">
    <section class="workspace-screen" :class="{ expanded: fullscreen, glass: pluginState.preferences?.['snapi.editor/glass'] ?? true }">
      <header>
        <strong>{{ chat.label }}</strong>
        <span v-if="stage === 'code'">Код интерфейса</span>
        <span v-if="stage === 'preview'">Предпросмотр</span>
        <nav>
          <button v-if="stage === 'code'" class="primary" @click="preview">Предпросмотр</button>
          <template v-if="stage === 'preview'">
            <button @click="stage = 'code'; error = ''">К коду</button>
            <button class="primary" :disabled="busy || !!error" @click="save">Сохранить</button>
          </template>
          <button v-if="fullscreen" aria-label="Закрыть редактор" :disabled="busy" @click="exitEditor">×</button>
        </nav>
      </header>
      <p v-if="error" role="alert">{{ error }}</p>
      <p v-if="templateError" role="alert">{{ templateError }}</p>
      <div v-if="stage === 'start'" class="choices">
        <h1>Интерфейс чата</h1>
        <button class="primary" @click="edit">Написать код</button>
        <button @click="file?.click()">Загрузить готовый .ts</button>
        <UiDropdown v-if="templates.length" v-model="selectedTemplate" :options="templateOptions" title="Готовые шаблоны" @update:model-value="openTemplate" />
      </div>
      <template v-else-if="stage === 'code'">
        <div class="template-controls">
          <UiDropdown v-if="templates.length" v-model="selectedTemplate" :options="templateOptions" title="Готовые шаблоны" @update:model-value="openTemplate" />
          <label>Имя шаблона <input v-model="templateName" maxlength="80" /></label>
        </div>
        <textarea v-model="draft" aria-label="Исходный код TypeScript" spellcheck="false" />
      </template>
      <iframe v-else-if="documentText" :key="stage" ref="frame" sandbox="allow-scripts" title="Интерфейс чата" :srcdoc="documentText" />
      <div v-else class="overflow-auto"><slot /></div>
      <input ref="file" type="file" accept=".ts" hidden @change="load" />
      <button v-if="stage === 'code'" class="self-start" @click="file?.click()">Загрузить .ts</button>
    </section>
  </Teleport>
</template>
<style scoped>
.workspace-screen{display:flex;flex-direction:column;width:100%;height:100%;min-height:0;background:var(--color-surface-container);color:var(--color-on-surface)}
.workspace-screen.glass{background:linear-gradient(125deg,color-mix(in srgb,var(--color-accent) 11%,transparent),transparent 45%),color-mix(in srgb,var(--color-surface-container) 72%,transparent);backdrop-filter:blur(28px) saturate(1.3);border:1px solid var(--menu-border);box-shadow:inset 0 1px 0 color-mix(in srgb,var(--color-on-surface) 18%,transparent)}.glass textarea{background:color-mix(in srgb,var(--color-background) 60%,transparent)}.expanded{position:fixed;inset:0;z-index:9999}
header,nav{display:flex;align-items:center;gap:.75rem}header{padding:1rem;border-bottom:1px solid var(--menu-border);flex-wrap:wrap}nav{margin-left:auto}header span{color:var(--menu-text-muted)}
button{padding:.5rem .8rem;border-radius:.65rem;background:var(--menu-hover);cursor:pointer}button:hover{background:var(--dropdown-trigger-bg-hover, var(--menu-hover))}.primary{background:var(--color-accent)}.primary:hover{background:var(--color-accent-hover)}
.choices{margin:auto;display:flex;flex-wrap:wrap;justify-content:center;gap:.75rem}.choices h1{width:100%;text-align:center;font-size:1.5rem;margin-bottom:.5rem}
textarea,iframe{width:100%;flex:1;min-height:0;border:0}textarea{padding:1rem;font:14px/1.6 monospace;background:var(--color-background);color:inherit;resize:none}p{padding:.5rem 1rem;color:var(--color-error, #ffaaaa)}
.template-controls{display:flex;align-items:center;gap:1rem;padding:.75rem 1rem;flex-wrap:wrap}.template-controls input{padding:.4rem .6rem;border:1px solid var(--menu-border);border-radius:.5rem;background:var(--color-background)}
</style>
