<script setup lang="ts">
import { watch } from "vue";
import { RouterView, useRoute } from "vue-router";
import AppLockScreen from "@/components/ui/AppLockScreen.vue";
import { useAppLockStore } from "@/stores/appLock";
import { useModalStore } from "@/stores/appModal";
import { useIdleLock } from "@/composables/useIdleLock";
import { useDesktopTray } from "@/composables/useDesktopTray";
import { useGlobalHotkeys } from "@/composables/useGlobalHotkeys";

const route = useRoute();
const lock = useAppLockStore();
const modal = useModalStore();

watch(() => lock.locked, (locked) => {
  if (locked) modal.close();
});

useIdleLock();
useDesktopTray();
useGlobalHotkeys();
</script>

<template>
  <AppLockScreen v-if="lock.locked && route.name !== 'notification' && route.name !== 'installer'" />
  <RouterView v-else />
</template>
