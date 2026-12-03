<script setup lang="ts">
import { computed, ref } from "vue";
import { Copy, X } from "lucide-vue-next";
import CodePreview from "@/components/modals/CodePreview.vue";
import { useModalStore } from "@/stores/appModal";

const modal = useModalStore();
const payload = computed(() => modal.payload as { code?: string; language?: string; title?: string } | null);
const code = computed(() => payload.value?.code ?? "");
const language = computed(() => payload.value?.language ?? "");
const title = computed(() => payload.value?.title ?? "");
const status = ref("");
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
    @click.self="modal.close()" @keydown.esc.stop="modal.close()">
    <section role="dialog" aria-modal="true" aria-label="Просмотр кода"
      class="flex max-h-full w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-(--menu-border) bg-(--color-surface-container) text-on-surface">
      <header class="flex shrink-0 items-center gap-2 border-b border-(--menu-border) px-3 py-1">
        <h2 class="min-w-0 flex-1 truncate font-semibold">{{ title || language || "Код" }}</h2>
        <button type="button" class="grid size-11 shrink-0 place-items-center" aria-label="Скопировать код" @click="copyCode"><Copy :size="18" /></button>
        <button type="button" class="grid size-11 shrink-0 place-items-center" aria-label="Закрыть" @click="modal.close()"><X :size="20" /></button>
      </header>
      <div class="min-h-0 overflow-auto"><CodePreview :code="code" :language="language" /></div>
      <p v-if="status" role="status" class="shrink-0 px-3 py-2 text-sm">{{ status }}</p>
    </section>
  </div>
</template>

<style scoped>
.code-overlay {
  padding: max(16px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right))
    max(16px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left));
}
</style>
