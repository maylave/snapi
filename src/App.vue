<script setup lang="ts">
import { watch } from "vue";
import { RouterView, useRoute } from "vue-router";
// import QuickCapture from "@/components/ChatHome/layout/QuickCapture.vue";
import AppLockScreen from "@/components/ui/AppLockScreen.vue";
import { useAppLockStore } from "@/stores/appLock";
import { useModalStore } from "@/stores/appModal";
import { useIdleLock } from "@/composables/useIdleLock";
import { useDesktopTray } from "@/composables/useDesktopTray";
import { useInterfaceScale } from "@/composables/useInterfaceScale";
import { useGlobalHotkeys } from "@/composables/useGlobalHotkeys";

const route = useRoute();
const lock = useAppLockStore();
const modal = useModalStore();

watch(() => lock.locked, (locked) => {
  if (locked) modal.close();
});

useIdleLock();
useDesktopTray();
useInterfaceScale();
useGlobalHotkeys();
</script>

<template>
  <AppLockScreen v-if="lock.locked && route.name !== 'notification' && route.name !== 'installer'" />
  <RouterView v-else />
  <!-- <QuickCapture v-if="route.name === 'home' || route.name === 'plugin'" /> -->
</template>
