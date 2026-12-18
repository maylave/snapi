<script setup lang="ts">
import { onBeforeUnmount, ref } from "vue";
import { ExternalLink } from "lucide-vue-next";
import { isTauri } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import UiButton from "@/components/ui/UiButton.vue";
import { APP_VERSION } from "@/version";
import { projectLinks } from "@/config/snapiLinks";
import { checkUpdate } from "@/utils/checkUpdate";

const checking = ref(false);
const result = ref<Awaited<ReturnType<typeof checkUpdate>>>();
const updateError = ref("");
const linkError = ref("");
let request: AbortController | undefined;

onBeforeUnmount(() => request?.abort());

async function check() {
  if (checking.value) return;
  checking.value = true;
  updateError.value = "";
  result.value = undefined;
  const controller = new AbortController();
  request = controller;
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    result.value = await checkUpdate(APP_VERSION, controller.signal);
  } catch (reason) {
    updateError.value = controller.signal.aborted
      ? "GitHub не ответил вовремя. Попробуйте ещё раз."
      : reason instanceof TypeError
        ? "Не удалось подключиться к GitHub. Проверьте интернет-соединение."
        : reason instanceof Error ? reason.message : "Не удалось проверить обновления.";
  } finally {
    clearTimeout(timeout);
    checking.value = false;
    request = undefined;
  }
}

async function follow(event: MouseEvent, url: string) {
  if (!isTauri()) return;
  event.preventDefault();
  linkError.value = "";
  try {
    await openUrl(url);
  } catch {
    linkError.value = "Не удалось открыть ссылку в браузере.";
  }
}
</script>

<template>
  <section class="mt-4 flex flex-col gap-4 rounded-(--radius-lg) border border-(color:--glass-border) bg-white/5 p-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <p class="text-xs text-on-surface-variant">Версия приложения</p>
        <p class="font-mono text-sm font-medium text-on-surface">v{{ APP_VERSION }}</p>
      </div>
      <UiButton :disabled="checking" :label="checking ? 'Проверяем…' : 'Проверить обновления'" @click="check" />
    </div>

    <div v-if="result || updateError" role="status" class="space-y-2 text-sm text-on-surface-variant">
      <p v-if="updateError">{{ updateError }}</p>
      <template v-else-if="result">
        <p>{{ result.newer ? 'Доступна версия ' + result.version : 'Новых версий нет' }}</p>
        <a v-if="result.newer" class="about-link" :href="result.url" target="_blank" rel="noopener noreferrer"
          @click="follow($event, result.url)">Открыть страницу загрузки <ExternalLink :size="14" aria-hidden="true" /></a>
      </template>
    </div>

    <nav aria-label="Ссылки Snapi" class="flex flex-wrap gap-2 border-t border-(color:--glass-border) pt-3">
      <a v-for="link in projectLinks" :key="link.url" class="about-link" :href="link.url" target="_blank"
        rel="noopener noreferrer" @click="follow($event, link.url)">
        {{ link.label }} <ExternalLink :size="13" aria-hidden="true" />
      </a>
    </nav>
    <p v-if="linkError" role="status" class="text-sm text-on-surface-variant">{{ linkError }}</p>
  </section>
</template>

<style scoped>
.about-link {
  display: inline-flex;
  align-items: center;
  gap: .4rem;
  padding: .4rem .65rem;
  border-radius: var(--radius-default);
  color: var(--color-on-surface);
  background: var(--menu-hover);
  font-size: .8125rem;
}

.about-link:hover { text-decoration: underline; }
.about-link:focus-visible { outline: 2px solid var(--color-accent); }
</style>
