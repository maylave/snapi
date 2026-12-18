<script setup lang="ts">
import { House, Images, Puzzle, Settings } from "lucide-vue-next";
import { useRoute, useRouter } from "vue-router";
import { desktopNavigation } from "@/config/Settings/appearance/Sidebar";
import { useSettingsStore } from "@/stores/settings";
import { useModalStore } from "@/stores/appModal";

const settings = useSettingsStore();
const modal = useModalStore();
const router = useRouter();
const route = useRoute();

async function openSettings() {
  if (route.name !== "home") await router.push({ name: "home" });
  if (router.currentRoute.value.name === "home") modal.open("settings");
}
</script>

<template>
  <nav v-if="settings.get(desktopNavigation)" class="desktop-navigation" aria-label="Разделы Snapi">
    <RouterLink :to="{ name: 'home' }" class="shortcut" aria-label="Главная" title="Главная"
      :aria-current="route.name === 'home' && modal.activeId !== 'settings' ? 'page' : null"
      @click="modal.close()">
      <House :size="19" aria-hidden="true" />
    </RouterLink>
    <RouterLink :to="{ name: 'gallery' }" class="shortcut" aria-label="Галерея" title="Галерея"
      :aria-current="route.name === 'gallery' ? 'page' : null" @click="modal.close()">
      <Images :size="19" aria-hidden="true" />
    </RouterLink>
    <RouterLink :to="{ name: 'plugin' }" class="shortcut" aria-label="Плагины" title="Плагины"
      :aria-current="route.name === 'plugin' ? 'page' : null" @click="modal.close()">
      <Puzzle :size="19" aria-hidden="true" />
    </RouterLink>
    <button type="button" class="shortcut" title="Настройки" aria-label="Настройки"
      :aria-pressed="route.name === 'home' && modal.activeId === 'settings'" @click="openSettings">
      <Settings :size="19" aria-hidden="true" />
    </button>
  </nav>
</template>

<style scoped>
.desktop-navigation {
  display: none;
}

@media (min-width: 768px) {
  .desktop-navigation {
    display: flex;
    flex: 0 0 54px;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding: 10px 0;
    background: var(--color-surface-container, var(--sidebar-bg));
    border-inline-end: 1px solid var(--menu-border);
    position: relative;
    z-index: 20;
  }
}

.shortcut {
  display: grid;
  place-items: center;
  inline-size: 38px;
  block-size: 38px;
  border-radius: 11px;
  color: var(--color-on-surface-variant);
}

.shortcut:hover,
.shortcut[aria-current="page"],
.shortcut[aria-pressed="true"] {
  background: var(--menu-hover);
  color: var(--color-on-surface);
}

.shortcut:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}
</style>
