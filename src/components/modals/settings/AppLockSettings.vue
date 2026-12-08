<script setup lang="ts">
import { onMounted, ref } from "vue";
import { lockDelays, pinAttemptLimits, pinRetryDelays, useAppLockStore } from "@/stores/appLock";
import UiButton from "@/components/ui/UiButton.vue";
import UiSelect from "@/components/ui/UiSelect.vue";
import UiToggle from "@/components/ui/UiToggle.vue";
import PinSetupDialog from "./PinSetupDialog.vue";

const props = defineProps<{ control: "pin" | "idle" | "biometrics" | "protection" }>();
const lock = useAppLockStore();
const dialog = ref<"change" | "remove">();
const error = ref("");
const notice = ref("");
const canUseBiometrics = ref(false);
const timeoutOptions = lockDelays.map(value => ({
  value,
  label: value ? value + " мин." : "Выключена",
}));

const attemptOptions = pinAttemptLimits.map(value => ({ value, label: value + (value === 3 ? " попытки" : " попыток") }));
const retryOptions = pinRetryDelays.map(value => ({ value, label: value + " сек." }));

onMounted(async () => {
  if (props.control === "biometrics") canUseBiometrics.value = await lock.biometricAvailable();
});

function onPinSaved(message: string) {
  dialog.value = undefined;
  notice.value = message;
}

async function changeBiometric() {
  error.value = "";
  try {
    await lock.setBiometric(!lock.biometric);
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : "Не удалось сохранить настройку.";
  }
}
</script>

<template>
  <div class="flex flex-wrap items-center gap-2">
    <template v-if="control === 'pin'">
      <UiButton :label="lock.enabled ? 'Изменить PIN' : 'Настроить PIN'" :disabled="lock.busy" @click="dialog = 'change'" />
      <UiButton v-if="lock.enabled" label="Отключить PIN" :disabled="lock.busy" @click="dialog = 'remove'" />
      <PinSetupDialog v-if="dialog" :remove="dialog === 'remove'" @close="dialog = undefined" @saved="onPinSaved" />
    </template>
    <template v-else-if="control === 'idle'">
      <UiSelect :model-value="lock.timeout" :options="timeoutOptions" aria-label="Время автоблокировки"
        @update:model-value="lock.setTimeoutMinutes(Number($event))" />
      <UiButton label="Заблокировать сейчас" @click="lock.lock()" />
    </template>
    <template v-else-if="control === 'protection'">
      <UiToggle :model-value="lock.protection.enabled" :disabled="lock.busy"
        role="switch" aria-label="Лимит попыток PIN" :aria-checked="lock.protection.enabled"
        @update:model-value="lock.setProtection({ enabled: $event })" />
      <template v-if="lock.protection.enabled">
        <UiSelect :model-value="lock.protection.limit" :options="attemptOptions" aria-label="Число попыток PIN"
          @update:model-value="lock.setProtection({ limit: Number($event) })" />
        <UiSelect :model-value="lock.protection.delay" :options="retryOptions" aria-label="Длительность блокировки PIN"
          @update:model-value="lock.setProtection({ delay: Number($event) })" />
      </template>
    </template>
    <template v-else>
      <UiButton v-if="canUseBiometrics || lock.biometric"
        :label="lock.biometric ? 'Отключить биометрию' : 'Включить биометрию'"
        :disabled="lock.busy" @click="changeBiometric" />
      <p v-else class="text-sm text-on-surface-variant">Системная проверка недоступна.</p>
    </template>
    <p v-if="error" role="alert" class="text-sm text-on-surface">{{ error }}</p>
    <p v-if="notice" role="status" class="text-sm text-on-surface">{{ notice }}</p>
  </div>
</template>
