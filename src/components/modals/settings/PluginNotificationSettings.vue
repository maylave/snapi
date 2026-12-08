<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import { api } from "@/api/client";
import { enabled, extensions } from "@/services/plugins/catalog";
import { packNotificationType } from "@/services/plugins/notifications";
import UiToggle from "@/components/ui/UiToggle.vue";
import SettingsBlock from "./SettingsBlock.vue";
import SettingsGroup from "./SettingsGroup.vue";

const packs = computed(() => extensions.value.filter(item => enabled(item) && item.notifications?.length));
const preferences = ref<Record<string, boolean>>({});
const pending = ref("");
const error = ref("");
let unbind: (() => void) | undefined;
let unbindOpen: (() => void) | undefined;

async function update(type: string, value: boolean) {
  pending.value = type;
  error.value = "";
  try {
    await api.request("settings:notifications:update", { plugins: { [type]: value } });
  } catch {
    error.value = "Не удалось изменить настройку уведомлений.";
  } finally {
    pending.value = "";
  }
}

onMounted(() => {
  unbind = api.on("settings:notifications:changed", settings => {
    preferences.value = settings.plugins ?? {};
  });
  unbindOpen = api.onOpen(async () => {
    try {
      preferences.value = (await api.request("settings:notifications:get")).plugins ?? {};
    } catch {}
  });
});
onUnmounted(() => { unbind?.(); unbindOpen?.(); });
</script>

<template>
  <SettingsGroup v-if="packs.length" title="Уведомления плагинов">
    <template v-for="pack in packs" :key="pack.id">
      <SettingsBlock v-for="item in pack.notifications" :key="packNotificationType(pack.id, item.id)"
        :label="item.label" :description="pack.name">
        <UiToggle
          :aria-label="pack.name + ' · ' + item.label"
          :model-value="preferences[packNotificationType(pack.id, item.id)] !== false"
          :disabled="!!pending || api.status.value !== 'open'"
          @update:model-value="update(packNotificationType(pack.id, item.id), $event)"
        />
      </SettingsBlock>
    </template>
    <p v-if="error" role="alert" class="px-3 text-sm text-rose-400">{{ error }}</p>
  </SettingsGroup>
</template>
