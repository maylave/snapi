<script setup lang="ts">
import { computed, ref } from "vue";
import { api } from "@/api/client";
import { useModalStore } from "@/stores/appModal";
import { useNodeStore } from "@/stores/node";
import type { Message } from "@/types/message";

const modal = useModalStore();
const nodes = useNodeStore();
const message = computed(() => modal.payload as Message | null);
const destination = ref("");
const sending = ref(false);
const error = ref("");
const chats = computed(() => nodes.nodes.filter(node =>
  node.type === "chat" && node.id !== message.value?.chatId,
));

async function forward() {
  const source = message.value;
  if (!source?.content.length || !chats.value.some(chat => chat.id === destination.value) || sending.value) return;
  sending.value = true;
  error.value = "";
  try {
    await api.request("message:send", { chatId: destination.value, content: { blocks: source.content } });
    if (message.value === source) modal.close("forward-message");
  } catch {
    error.value = "Не удалось переслать сообщение.";
  } finally {
    sending.value = false;
  }
}
</script>

<template>
  <div class="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-md"
    @click.self="modal.close('forward-message')">
    <form role="dialog" aria-modal="true" aria-labelledby="forward-title"
      class="grid w-full max-w-sm gap-4 rounded-2xl border border-(--menu-border) bg-(--color-surface-container) p-5 text-on-surface"
      @submit.prevent="forward">
      <h2 id="forward-title" class="font-semibold">Переслать сообщение</h2>
      <label v-if="chats.length" class="grid gap-2">
        Чат назначения
        <select v-model="destination" class="rounded-lg border border-(--menu-border) bg-(--color-surface-container) p-2" :disabled="sending">
          <option value="" disabled>Выберите чат</option>
          <option v-for="chat in chats" :key="chat.id" :value="chat.id">{{ chat.label }}</option>
        </select>
      </label>
      <p v-else>Сначала создайте чат, куда хотите переслать сообщение.</p>
      <p v-if="error" role="alert">{{ error }}</p>
      <div class="flex justify-end gap-2">
        <button type="button" class="rounded-lg px-3 py-2" @click="modal.close('forward-message')">Отмена</button>
        <button type="submit" class="rounded-lg border border-(--menu-border) px-3 py-2 disabled:opacity-50"
          :disabled="!destination || sending">{{ sending ? "Отправляем…" : "Переслать" }}</button>
      </div>
    </form>
  </div>
</template>
