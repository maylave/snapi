<script setup lang="ts">
import { computed, ref } from "vue";
import { X } from "lucide-vue-next";
import { useModalStore } from "@/stores/appModal";
import { blockConfig } from "@/config/messageBlocks";
import { openChatLink } from "@/composables/useChatLinks";
import type { AttachmentPreview } from "@/components/ChatHome/right-sidebar/attachmentTypes";

const modal = useModalStore();
const item = computed(() => modal.payload as AttachmentPreview | null);
const renderer = computed(() => item.value ? (item.value.kind === "link" ? blockConfig.text : blockConfig[item.value.block.type]) : null);
const error = ref("");

async function sourceMessage() {
  const attachment = item.value;
  if (!attachment) return;
  try {
    await openChatLink({ chatId: attachment.chatId, messageId: attachment.messageId });
    modal.close("attachment-preview");
  } catch (reason) { error.value = reason instanceof Error ? reason.message : String(reason); }
}
</script>

<template>
  <section v-if="item" aria-labelledby="attachment-title"
    class="grid max-h-[85dvh] w-[min(42rem,calc(100vw-2rem))] gap-3 overflow-auto rounded-(--menu-radius) border border-(--menu-border) bg-(--color-surface-container) p-4 text-on-surface shadow-(--menu-shadow)">
    <header class="flex items-center justify-between gap-3">
      <h2 id="attachment-title" class="min-w-0 wrap-anywhere text-sm font-semibold">{{ item.label }}</h2>
      <button type="button" aria-label="Закрыть вложение" class="rounded-lg p-2 hover:bg-(--menu-hover)" @click="modal.close('attachment-preview')">
        <X class="size-4" />
      </button>
    </header>
    <a v-if="item.kind === 'link' && item.url && /^https?:\/\//i.test(item.url)"
      :href="item.url" target="_blank" rel="noopener noreferrer" class="wrap-anywhere text-accent underline">{{ item.url }}</a>
    <component v-else-if="renderer?.component" :is="renderer.component" :block="item.block"
      :message-id="item.messageId" :class="renderer.marginBottom" />
    <p v-else class="text-sm text-on-surface-variant">Предпросмотр недоступен.</p>
    <p v-if="error" role="status" class="text-sm text-on-surface-variant">{{ error }}</p>
    <button type="button" class="justify-self-start rounded-lg bg-(--menu-hover) px-3 py-1.5 text-xs" @click="sourceMessage">К исходному сообщению</button>
  </section>
</template>
