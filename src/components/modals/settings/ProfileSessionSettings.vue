<script setup lang="ts">
import { ref } from "vue";
import { switchProfile } from "@/utils/profileSession";
import { useModalStore } from "@/stores/appModal";

import ConfirmAction from "@/components/ui/ConfirmAction.vue";
import UiButton from "@/components/ui/UiButton.vue";


const modal = useModalStore();
const confirming = ref(false);
const busy = ref(false);
const error = ref("");

async function signOut(approved: boolean) {
  confirming.value = false;
  if (!approved || busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    await switchProfile({ id: null });
    modal.close("settings");
  } catch {
    error.value = "Не удалось выйти из профиля. Попробуйте ещё раз.";
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="flex flex-wrap items-center gap-2">
    <UiButton label="Выйти из профиля" :disabled="busy" @click="confirming = true" />
    <ConfirmAction :open="confirming" title="Выйти из профиля?"
      message="Чаты и файлы сохранятся на устройстве." confirm-label="Выйти" cancel-label="Отмена"
      highlight="cancel" @decision="signOut" />
    <p v-if="error" role="alert" class="text-sm text-on-surface">{{ error }}</p>
  </div>
</template>
