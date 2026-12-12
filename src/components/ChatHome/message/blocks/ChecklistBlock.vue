<script setup lang="ts">
import { ref } from "vue";
import { api } from "@/api/client";
import type { ChecklistContent, ChecklistItem } from "@/types/message";

const props = defineProps<{ block: ChecklistContent; messageId?: string; chatId?: string }>();
const pending = ref(false);
const error = ref("");

async function toggle(item: ChecklistItem) {
  if (pending.value || !props.messageId || !props.chatId) return;
  pending.value = true;
  error.value = "";
  try {
    await api.request("message:check", { messageId: props.messageId, chatId: props.chatId,
      itemId: item.id, checked: !item.isChecked });
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : "Не удалось сохранить отметку";
  } finally {
    pending.value = false;
  }
}
</script>

<template>
  <div class="px-3.5 py-2.5 space-y-1.5">
    <strong v-if="block.title">{{ block.title }}</strong>
    <component :is="block.style === 'number' ? 'ol' : 'ul'"
      :class="{ 'list-decimal pl-5': block.style === 'number', 'list-disc pl-5': block.style === 'bullet' }">
      <li v-for="item in block.items" :key="item.id">
        <template v-if="block.style === 'number' || block.style === 'bullet'">{{ item.text }}</template>
        <label v-else class="flex items-baseline gap-2" @click.stop>
          <input type="checkbox" class="accent-(--color-primary)" :checked="item.isChecked"
            :disabled="pending || !messageId" @click.prevent="toggle(item)" />
          <span :class="{ 'line-through opacity-60': item.isChecked }">{{ item.text }}</span>
        </label>
      </li>
    </component>
    <p v-if="error" role="alert" class="text-xs">{{ error }}</p>
  </div>
</template>
