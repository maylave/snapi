<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";
import { useModalStore } from "@/stores/appModal";

import UiButton from "@/components/ui/UiButton.vue";

const router = useRouter();
const modal = useModalStore();
const confirming = ref(false);
const busy = ref(false);
const error = ref("");

async function signOut() {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    localStorage.removeItem("snapi_user_name");
    await router.replace({ name: "start" });
    if (router.currentRoute.value.name !== "start") {
      error.value = "Не удалось открыть стартовый экран. Попробуйте ещё раз.";
      return;
    }
    modal.close("settings");
    window.location.reload();
  } catch {
    error.value = "Не удалось выйти из профиля. Попробуйте ещё раз.";
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="flex flex-wrap items-center gap-2">
    <UiButton v-if="!confirming" label="Выйти из профиля" @click="confirming = true" />
    <template v-else>
      <UiButton label="Подтвердить выход" :disabled="busy" @click="signOut" />
      <UiButton label="Отмена" :disabled="busy" @click="confirming = false" />
    </template>
    <p v-if="error" role="alert" class="text-sm text-on-surface">{{ error }}</p>
  </div>
</template>
