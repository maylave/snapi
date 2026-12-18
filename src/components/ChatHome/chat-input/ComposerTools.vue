<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import { BookmarkPlus, CalendarDays, Clock, ListChecks, Trash2, WandSparkles } from "lucide-vue-next";
import { useInputStore } from "@/stores/input";
import { profileStorageKey } from "@/utils/profileSession";

const props = defineProps<{ editor: HTMLTextAreaElement | null }>();
const input = useInputStore();
const root = ref<HTMLElement>();
const open = ref(false);
const key = profileStorageKey("snapi.composer.templates");
const error = ref("");
const templates = ref<string[]>([]);
try {
  const values = JSON.parse(localStorage.getItem(key) || "[]");
  if (Array.isArray(values)) templates.value = values.filter(value => typeof value === "string");
} catch {
  error.value = "Не удалось прочитать шаблоны";
}
const words = computed(() => input.text.match(/\S+/gu)?.length ?? 0);
const characters = computed(() => Array.from(input.text).length);
const draft = computed(() => input.text.trim());

function save(values: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(values));
    templates.value = values;
    error.value = "";
  } catch {
    error.value = "Не удалось сохранить шаблоны на устройстве";
  }
}

function insert(value: string, checklist = false) {
  const editor = props.editor;
  if (!editor) return;
  let start = editor.selectionStart;
  let end = editor.selectionEnd;
  if (checklist) {
    const text = editor.value;
    start = text.slice(0, start).lastIndexOf("\n") + 1;
    const next = text.indexOf("\n", end > start && text[end - 1] === "\n" ? end - 1 : end);
    end = next < 0 ? text.length : next;
    const lines = text.slice(start, end).split("\n");
    const marked = lines.every(line => /^\s*- \[[ xX]\] /.test(line));
    value = lines.map(line => {
      if (marked) return line.replace(/^(\s*)- \[[ xX]\] /, "$1");
      if (/^\s*- \[[ xX]\] /.test(line)) return line;
      return line.replace(/^(\s*)(?:[-*] )?/, "$1- [ ] ");
    }).join("\n");
  }
  editor.focus();
  editor.setRangeText(value, start, end, "end");
  editor.dispatchEvent(new Event("input", { bubbles: true }));
  open.value = false;
}

function outside(event: Event) {
  if (!root.value?.contains(event.target as Node)) open.value = false;
}
onMounted(() => document.addEventListener("pointerdown", outside));
onUnmounted(() => document.removeEventListener("pointerdown", outside));
</script>

<template>
  <div ref="root" class="tools" @keydown.esc.stop="open = false" @mousedown.prevent>
    <button type="button" class="toggle" title="Инструменты текста" aria-label="Инструменты текста"
      :aria-expanded="open" @click="open = !open"><WandSparkles :size="18" /></button>
    <Transition>
      <section v-if="open" class="sheet" aria-label="Инструменты текста">
        <small>Слов {{ words }} · Символов {{ characters }}</small>
        <div class="actions">
          <button type="button" @click="insert(new Date().toLocaleDateString('ru-RU'))"><CalendarDays />Дата</button>
          <button type="button" @click="insert(new Date().toLocaleTimeString('ru-RU', {hour:'2-digit', minute:'2-digit'}))"><Clock />Время</button>
          <button type="button" @click="insert('', true)"><ListChecks />Чек-лист</button>
        </div>
        <button type="button" :disabled="!draft || templates.includes(draft)" @click="save([draft, ...templates])">
          <BookmarkPlus />Сохранить текст как шаблон
        </button>
        <div v-for="item in templates" :key="item" class="row">
          <button type="button" :title="item" @click="insert(item)"><span>{{ item }}</span></button>
          <button type="button" aria-label="Удалить шаблон" @click="save(templates.filter(t => t !== item))"><Trash2 /></button>
        </div>
        <small v-if="error" role="alert">{{ error }}</small>
      </section>
    </Transition>
  </div>
</template>

<style scoped>
.tools { flex: none; margin-bottom: 2px; }
.sheet { position:absolute; bottom:calc(100% + 10px); left:0; width:min(340px,100%); max-height:40dvh; overflow:auto;
  padding:12px; border:1px solid var(--menu-border); border-radius:20px; background:var(--menu-bg,var(--color-surface-container));
  color:var(--color-on-surface); box-shadow:0 12px 32px #0003; font-size:13px; backdrop-filter:blur(24px); }
button { display:flex; align-items:center; gap:7px; padding:8px; min-height:40px; border-radius:12px; cursor:pointer; }
.toggle { min-height:36px; width:32px; justify-content:center; color:var(--color-on-surface-variant); }
button:hover, button[aria-expanded=true] { background:color-mix(in srgb,currentColor 10%,transparent); }
button:disabled, small { opacity:.6; }
small { display:block; padding:4px 8px; }
.actions,.row { display:flex; flex-wrap:wrap; border-bottom:1px solid var(--menu-border); }
.row { flex-wrap:nowrap; }
.row button:first-child { flex:1; min-width:0; }
span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
svg { width:16px; height:16px; flex:none; }
.v-enter-active,.v-leave-active { transition:opacity .15s,transform .15s; }
.v-enter-from,.v-leave-to { opacity:0; transform:translateY(5px); }
</style>
