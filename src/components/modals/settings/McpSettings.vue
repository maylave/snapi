<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { McpSetting } from "@/config/Settings/mcp";
import UiButton from "@/components/ui/UiButton.vue";
import SettingsBlock from "./SettingsBlock.vue";
import { api } from "@/api/client";
import type { McpStatus } from "@/api/protocol";
import UiToggle from "@/components/ui/UiToggle.vue";
import ConfirmAction from "@/components/ui/ConfirmAction.vue";
import SettingsGroup from "./SettingsGroup.vue";

const props = defineProps<{ items: readonly McpSetting[] }>();
const groups = computed(() => {
  const result = new Map<string, McpSetting[]>();
  for (const item of props.items) {
    const group = result.get(item.group) ?? [];
    group.push(item);
    result.set(item.group, group);
  }
  return result;
});
const state = ref<McpStatus>();
const token = ref("");
const busy = ref(false);
const confirm = ref(false);
const copied = ref("");
const error = ref("");
const config = computed(() => JSON.stringify({
  mcpServers: {
    snapi: {
      type: "http",
      url: state.value?.url,
      headers: { Authorization: "Bearer " + token.value },
    },
  },
}, null, 2));

async function load() {
  error.value = "";
  try {
    state.value = await api.request("mcp:status");
  } catch {
    error.value = "Не удалось получить настройки MCP.";
  }
}

watch(api.status, (status) => {
  state.value = undefined;
  token.value = "";
  copied.value = "";
  if (status === "open") void load();
}, { immediate: true });

async function update(enabled: boolean, rotate = false) {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  copied.value = "";
  try {
    const { token: secret, ...status } = await api.request("mcp:configure", { enabled, rotate });
    state.value = status;
    if (secret) token.value = secret;
  } catch {
    error.value = "Не удалось изменить настройки MCP. Проверьте подключение к серверу.";
  } finally {
    busy.value = false;
  }
}

function rotateToken(approved: boolean) {
  confirm.value = false;
  if (approved && state.value) void update(state.value.enabled, true);
}

async function copy(key: string, value: string) {
  error.value = "";
  try {
    await navigator.clipboard.writeText(value);
    copied.value = key;
    setTimeout(() => {
      if (copied.value === key) copied.value = "";
    }, 2200);
  } catch {
    error.value = "Буфер обмена недоступен. Выделите данные и скопируйте вручную.";
  }
}
</script>

<template>
  <div class="text-sm text-on-surface">
    <template v-if="state">
      <SettingsGroup v-for="[title, items] in groups" :key="title" :title="title">
        <template v-for="item in items" :key="item.id">
          <SettingsBlock :label="item.label" :description="item.description" wrap>
            <UiToggle v-if="item.id === 'server'" role="switch" :aria-label="item.label"
              :aria-checked="state.enabled" :disabled="busy" :model-value="state.enabled"
              @update:model-value="update" />
            <div v-else-if="item.id === 'url'" class="flex flex-wrap items-center gap-2">
              <code class="select-text break-all text-xs">{{ state.url }}</code>
              <UiButton :disabled="busy" :label="copied === 'url' ? 'Скопировано' : 'Копировать URL'"
                @click="copy('url', state.url)" />
            </div>
            <UiButton v-else :disabled="busy" :label="state.hasToken ? 'Заменить токен' : 'Создать токен'"
              @click="state.hasToken ? confirm = true : rotateToken(true)" />
          </SettingsBlock>
          <div v-if="item.id === 'token'" class="grid min-w-0 gap-3 px-4 text-xs text-on-surface-variant">
            <template v-if="token">
              <p>Сохраните токен сейчас. После закрытия раздела получить его повторно нельзя.</p>
              <div class="flex flex-wrap gap-2">
                <UiButton :disabled="busy" :label="copied === 'config' ? 'Скопировано' : 'Копировать JSON с токеном'"
                  @click="copy('config', config)" />
                <UiButton :disabled="busy" :label="copied === 'token' ? 'Скопировано' : 'Копировать токен'"
                  @click="copy('token', token)" />
              </div>
              <details class="min-w-0">
                <summary class="cursor-pointer">Показать JSON и токен</summary>
                <pre class="mt-2 select-text whitespace-pre-wrap break-all">{{ config }}</pre>
              </details>
            </template>
            <p v-else>{{ state.hasToken ? "Токен уже настроен. Если вы его потеряли, создайте новый." :
              "При первом включении Snapi создаст токен. Его также можно создать заранее." }}</p>
            <p>Для ручной настройки передайте токен в заголовке <code>Authorization</code> после слова <code>Bearer</code> и пробела.</p>
          </div>
        </template>
      </SettingsGroup>
      <ConfirmAction :open="confirm" title="Заменить токен MCP?"
        message="Старый токен сразу перестанет работать. Обновите его во всех подключённых клиентах."
        confirm-label="Заменить" cancel-label="Отмена" highlight="cancel" @decision="rotateToken" />
    </template>
    <p v-else-if="!error" role="status">Подключение к серверу Snapi…</p>
    <p v-if="error" role="alert" class="text-error">{{ error }}</p>
    <UiButton v-if="error && !state" class="mt-2" label="Повторить" @click="load" />
  </div>
</template>
