<script setup lang="ts">
import { RouterView } from "vue-router";
import SettingsModal from "@/components/modals/settings/SettingsModal.vue";
import { useGlobalHotkeys } from "@/composables/useGlobalHotkeys";

useGlobalHotkeys();
</script>

<template>
  <RouterView />
  <SettingsModal />
</template>
