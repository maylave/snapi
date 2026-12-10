<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { Copy, Pencil, X } from "lucide-vue-next";
import CodePreview from "@/components/modals/CodePreview.vue";
import UiButton from "@/components/ui/UiButton.vue";
import { useModalStore } from "@/stores/appModal";

const modal = useModalStore();
const payload = computed(() => modal.payload as {
  code?: string;
  language?: string;
  title?: string;
  onSaveText?: (text: string) => Promise<void>;
} | null);
const code = computed(() => payload.value?.code ?? "");
const language = computed(() => payload.value?.language ?? "");
const title = computed(() => payload.value?.title ?? "");
const status = ref("");
const editing = ref(false);
const saving = ref(false);
const savedError = ref("");
const draft = ref("");
const editor = ref<HTMLTextAreaElement>();

watch(payload, () => {
  editing.value = false;
  saving.value = false;
  draft.value = "";
  status.value = "";
  savedError.value = "";
});

async function startEditing() {
  draft.value = code.value;
  status.value = "";
  editing.value = true;
  await nextTick();
  editor.value?.focus();
}

async function save() {
  const item = payload.value;
  if (!item?.onSaveText || saving.value || draft.value === code.value) return;
  saving.value = true;
  savedError.value = "";
  try {
    await item.onSaveText(draft.value);
    if (payload.value === item) modal.close("code-modal");
  } catch (error) {
    if (payload.value === item) {
      savedError.value = error instanceof Error ? error.message : "Не удалось сохранить файл.";
    }
  } finally {
    if (payload.value === item) saving.value = false;
  }
}

function close() {
  if (!saving.value) modal.close("code-modal");
}
async function copyCode() {
  try {
    await navigator.clipboard.writeText(code.value);
    status.value = "Скопировано";
  } catch {
    status.value = "Выделите код и скопируйте вручную.";
  }
}
</script>

<template>
  <div class="code-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md"
    @click.self="close" @keydown.esc.stop="close">
    <section role="dialog" aria-modal="true" :aria-label="editing ? 'Редактирование кода' : 'Просмотр кода'"
      class="flex max-h-full w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-(--menu-border) bg-(--color-surface-container) text-on-surface">
      <header class="flex shrink-0 items-center gap-2 border-b border-(--menu-border) px-3 py-1">
        <h2 class="min-w-0 flex-1 truncate font-semibold">{{ title || language || "Код" }}</h2>
        <button v-if="payload?.onSaveText && !editing" type="button"
          class="grid size-11 shrink-0 place-items-center" aria-label="Редактировать" title="Редактировать"
          @click="startEditing"><Pencil :size="18" /></button>
        <button v-if="!editing" type="button" class="grid size-11 shrink-0 place-items-center" aria-label="Скопировать код" @click="copyCode"><Copy :size="18" /></button>
        <button type="button" class="grid size-11 shrink-0 place-items-center" aria-label="Закрыть" :disabled="saving" @click="close"><X :size="20" /></button>
      </header>
      <form v-if="editing" class="flex min-h-0 flex-col gap-3 p-3" @submit.prevent="save">
        <textarea
          ref="editor"
          v-model="draft"
          aria-label="Содержимое файла или кода"
          spellcheck="false"
          autocomplete="off"
          autocapitalize="off"
          :disabled="saving"
          class="code-editor rounded-lg border border-(--menu-border) bg-(--color-surface-container-lowest) p-3 font-mono text-sm"
        ></textarea>
        <p v-if="savedError" role="alert" class="text-sm text-error">{{ savedError }}</p>
        <div class="flex justify-end gap-2">
          <UiButton label="Отмена" :disabled="saving" @click="editing = false" />
          <UiButton :label="saving ? 'Сохраняем…' : 'Сохранить'" :disabled="saving || draft === code" @click="save" />
        </div>
      </form>
      <div v-else class="min-h-0 overflow-auto"><CodePreview :code="code" :language="language" /></div>
      <p v-if="status" role="status" class="shrink-0 px-3 py-2 text-sm">{{ status }}</p>
    </section>
  </div>
</template>

<style scoped>
.code-editor {
  width: 100%;
  min-height: 7rem;
  height: min(45dvh, 26rem);
  resize: vertical;
}

.code-overlay {
  padding: max(16px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right))
    max(16px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left));
}
</style>
