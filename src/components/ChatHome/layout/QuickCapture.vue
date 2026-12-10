<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, watch } from "vue";
import { useModalStore } from "@/stores/appModal";
import { useMessagesStore } from "@/stores/messages";
import { useNodeStore } from "@/stores/node";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { readChatMemory } from "@/services/chatMemory";
import { useSettingsStore } from "@/stores/settings";
import { useAppLockStore } from "@/stores/appLock";
import { routeChat } from "@/services/chatRouting";

const nodeStore = useNodeStore();
const messagesStore = useMessagesStore();
const sending = ref(false);
type Submission = { text: string; attachments: []; chatId: string };
const settings = useSettingsStore();
const lock = useAppLockStore();
const quick = ref<HTMLDialogElement>();
const quickText = ref("");
watch(() => Boolean(settings.values.ai_enabled) && !lock.locked, enabled => {
  if (isTauri()) void invoke("quick_shortcut", { enabled }).catch(console.warn);
}, { immediate: true });
function openQuick() {
  if (settings.values.ai_enabled && !lock.locked && !quick.value?.open) {
    useModalStore().close();
    quick.value?.showModal();
  }
}
function shortcut(e: KeyboardEvent) {
  if (e.ctrlKey && e.shiftKey && e.code === "Space" && settings.values.ai_enabled) {
    e.preventDefault();
    openQuick();
  }
}
onMounted(() => { window.addEventListener("keydown", shortcut, true); window.addEventListener("snapi-quick", openQuick); });
onBeforeUnmount(() => { window.removeEventListener("keydown", shortcut, true); window.removeEventListener("snapi-quick", openQuick); });
watch(() => lock.locked || !settings.values.ai_enabled, disabled => { if (disabled) quick.value?.close(); });
const routePending = ref<{ draft: Submission; plan: ReturnType<typeof routeChat> }>();
const creatingChat = ref(false);
const routeError = ref("");
function prepareQuick() {
  const draft: Submission = {text: quickText.value, attachments: [], chatId: nodeStore.activeChatId};
  if (!draft.text.trim()) {
    return;
  }
  routeError.value = "";
  routePending.value = {
    draft,
    plan: routeChat(draft.text, draft.attachments.map(item => item.title), nodeStore.nodes, readChatMemory()),
  };
}

async function confirmRoute(create: boolean, selectedChatId?: string) {
  const pending = routePending.value;
  if (!pending || creatingChat.value || sending.value) return;
  let id = create ? undefined : selectedChatId ?? pending.plan.target?.id ?? pending.draft.chatId;
  if (create) {
    creatingChat.value = true;
    try {
      const current = nodeStore.nodes.find(node => node.id === pending.draft.chatId);
      const chat = await nodeStore.createNode({
        type: "chat", label: pending.plan.title, parentId: current?.parentId, requireServer: true,
      });
      id = chat?.id;
    } catch {
      id = undefined;
    } finally {
      creatingChat.value = false;
    }
  }
  if (!id || !nodeStore.nodes.some(node => node.type === "chat" && node.id === id)) {
    routeError.value = "Чат недоступен. Выберите создание нового чата или вернитесь к сообщению.";
    return;
  }
  routePending.value = undefined;
  sending.value = true;
  try {
    await messagesStore.sendFromChatInput(pending.draft, id);
    quickText.value = "";
    quick.value?.close();
  } catch {
    routePending.value = { ...pending, plan: { ...pending.plan, target: { id, path: nodeStore.nodes.find(node => node.id === id)?.label ?? id, score: 0 }, alternatives: [] } };
    routeError.value = "Не удалось отправить. Попробуйте ещё раз.";
  } finally {
    sending.value = false;
  }
}

</script>
<template>
        <dialog ref="quick" class="quick-window" @close="routePending = undefined">
          <form @submit.prevent="prepareQuick">
            <label for="quick-message">Быстрое сообщение</label>
            <textarea id="quick-message" v-model="quickText" autofocus placeholder="Введите сообщение" @input="routePending = undefined"></textarea>
            <button type="submit" :disabled="!quickText.trim() || creatingChat || sending">Подобрать чат</button>
            <button type="button" :disabled="creatingChat || sending" @click="quick?.close()">Закрыть</button>
          </form>
        <div v-if="routePending" class="my-2 rounded-lg bg-(--menu-bg) p-2 text-sm text-on-surface">
          <p v-if="routePending.plan.target">Предложенный чат: {{ routePending.plan.target.path }}</p>
          <p v-else-if="routePending.plan.alternatives.length">Подходят несколько чатов. Выберите один.</p>
          <p v-else>Подходящий чат не определён</p>
          <p v-if="routeError" role="alert">{{ routeError }}</p>
          <div class="mt-1 flex flex-wrap gap-3">
            <button v-for="candidate in routePending.plan.alternatives" :key="candidate.id"
              type="button" class="underline" :disabled="creatingChat || sending"
              @click="confirmRoute(false, candidate.id)">
              {{ candidate.path }}
            </button>
            <button v-if="routePending.plan.target || (routePending.draft.chatId && !routePending.plan.alternatives.length)" type="button" class="underline"
              :disabled="creatingChat || sending" @click="confirmRoute(false)">
              {{ routePending.plan.target ? 'Отправить в предложенный чат' : 'Отправить в текущий чат' }}
            </button>
            <button type="button" class="underline" :disabled="creatingChat || sending" @click="confirmRoute(true)">
              Создать «{{ routePending.plan.title }}» и отправить
            </button>
            <button type="button" class="underline" :disabled="creatingChat || sending" @click="routePending = undefined">Отменить отправку</button>
          </div>
        </div>
        </dialog>
</template>
<style scoped>
.quick-window{margin:auto;width:min(480px,92vw);padding:20px;border-radius:18px;background:var(--menu-bg,#203045);color:var(--color-on-surface,white)}
.quick-window::backdrop{background:#0007}
.quick-window textarea{display:block;width:100%;margin:12px 0;padding:10px;border:1px solid currentColor;border-radius:8px}
.quick-window button{margin-right:12px;text-decoration:underline}

</style>
