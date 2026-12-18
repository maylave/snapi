<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { Check, Copy, KeyRound, RefreshCw } from "lucide-vue-next";
import { api } from "@/api/client";
import type { McpStatus } from "@/api/protocol";
import UiToggle from "@/components/ui/UiToggle.vue";
import ConfirmAction from "@/components/ui/ConfirmAction.vue";
import SettingsGroup from "./SettingsGroup.vue";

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
  <div class="mcp text-sm text-on-surface">
    <template v-if="state">
      <SettingsGroup title="Локальный сервер MCP">
        <div class="panel flex items-center justify-between gap-4">
          <div>
            <div class="flex items-center gap-2 font-medium">
              <span class="size-2 rounded-full" :class="state.enabled ? 'bg-emerald-500' : 'bg-current opacity-40'" />
              {{ state.enabled ? "Сервер включён" : "Сервер выключен" }}
            </div>
            <p class="mt-1 text-xs text-on-surface-variant">
              Клиенты на этом устройстве смогут переключать профили, отправлять файлы, читать, создавать, изменять и удалять папки, чаты и заметки во всех профилях.
            </p>
          </div>
          <UiToggle role="switch" aria-label="Включить MCP" :aria-checked="state.enabled"
            :disabled="busy" :model-value="state.enabled" @update:model-value="update" />
        </div>
      </SettingsGroup>

      <SettingsGroup title="Подключение">
        <div class="panel grid gap-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="font-medium">Адрес сервера</span>
            <span class="text-xs text-on-surface-variant">Streamable HTTP</span>
          </div>
          <div class="flex items-center gap-2">
            <code class="min-w-0 flex-1 select-text break-all text-xs">{{ state.url }}</code>
            <button type="button" class="action" :disabled="busy" @click="copy('url', state.url)">
              <component :is="copied === 'url' ? Check : Copy" :size="14" />
              {{ copied === 'url' ? "Скопировано" : "Копировать URL" }}
            </button>
          </div>
        </div>
        <div class="panel grid gap-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="font-medium">Токен доступа</span>
            <button type="button" class="action" :disabled="busy"
              @click="state.hasToken ? confirm = true : rotateToken(true)">
              <component :is="state.hasToken ? RefreshCw : KeyRound" :size="14" />
              {{ state.hasToken ? "Заменить токен" : "Создать токен" }}
            </button>
          </div>
          <template v-if="token">
            <p class="text-xs text-on-surface-variant">
              Сохраните токен сейчас. После закрытия раздела получить его повторно нельзя.
            </p>
            <div class="flex flex-wrap gap-2">
              <button type="button" class="action primary" :disabled="busy" @click="copy('config', config)">
                <component :is="copied === 'config' ? Check : Copy" :size="14" />
                {{ copied === 'config' ? "Скопировано" : "Копировать JSON с токеном" }}
              </button>
              <button type="button" class="action" :disabled="busy" @click="copy('token', token)">
                <component :is="copied === 'token' ? Check : Copy" :size="14" />
                {{ copied === 'token' ? "Скопировано" : "Копировать токен" }}
              </button>
            </div>
            <details>
              <summary class="cursor-pointer text-xs">Показать JSON и токен</summary>
              <pre class="mt-2 select-text whitespace-pre-wrap break-all text-xs">{{ config }}</pre>
            </details>
          </template>
          <p v-else class="text-xs text-on-surface-variant">
            {{ state.hasToken ? "Токен уже настроен. Если вы его потеряли, создайте новый." :
              "При первом включении Snapi создаст токен. Его также можно создать заранее." }}
          </p>
          <p class="text-xs text-on-surface-variant">Для ручной настройки передайте токен в заголовке <code>Authorization</code> после слова <code>Bearer</code> и пробела.</p>
        </div>
      </SettingsGroup>
      <ConfirmAction :open="confirm" title="Заменить токен MCP?"
        message="Старый токен сразу перестанет работать. Обновите его во всех подключённых клиентах."
        confirm-label="Заменить" cancel-label="Отмена" highlight="cancel" @decision="rotateToken" />
    </template>
    <p v-else-if="!error" role="status">Подключение к серверу Snapi…</p>
    <p v-if="error" role="alert" class="text-error">{{ error }}</p>
    <button v-if="error && !state" type="button" class="action mt-2" @click="load">Повторить</button>
  </div>
</template>

<style scoped>
.panel {
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-default);
  background: var(--color-surface-container-lowest);
  padding: 16px;
  line-height: 1.5;
}
.action {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 10px;
  border: 1px solid var(--menu-border);
  border-radius: 8px;
  font-size: 12px;
  cursor: pointer;
}
.action:hover { border-color: var(--color-accent); }
.primary { background: var(--color-accent); color: white; }
button:disabled { opacity: .55; cursor: wait; }
</style>
