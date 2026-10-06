<script lang="ts" setup>
import { useChatBackgroundStore } from '@/stores/chatBackground'
import { usePinStore } from '@/stores/pinStore'
import { ref } from 'vue'

// Импортируем нашу новую архитектуру
import MenuBackground from './modul/MenuBackground.vue'; // Вынесите по аналогии
import MenuGraphics from './modul/MenuGraphics.vue'; // Вынесите по аналогии
import MenuNotifications from './modul/MenuNotifications.vue'; // Вынесите по аналогии
import MenuPin from './modul/MenuPin.vue'
import SettingsItem from './modul/SettingsItem.vue'

const pinStore = usePinStore()
const bgStore = useChatBackgroundStore()

// Состояния меню
const isPinMenuOpen = ref(false)
const isNotMenuOpen = ref(false)
const isGrafMenuOpen = ref(false)

const isNotifEnabled = ref(true)

const closeAllMenus = () => {
  if (bgStore.isMenuOpen) bgStore.toggleMenu()
  isPinMenuOpen.value = false
  isNotMenuOpen.value = false
  isGrafMenuOpen.value = false
}

// Обработчики кликов
const onSettingsClick = (action: 'bg' | 'pin' | 'not' | 'graf') => {
  const states = {
    bg: bgStore.isMenuOpen,
    pin: isPinMenuOpen.value,
    not: isNotMenuOpen.value,
    graf: isGrafMenuOpen.value
  }
  
  const wasOpen = states[action]
  closeAllMenus()

  if (!wasOpen) {
    if (action === 'bg') bgStore.toggleMenu()
    if (action === 'graf') isGrafMenuOpen.value = true
    if (action === 'not') {
      isNotifEnabled.value = true
      isNotMenuOpen.value = true
    }
    if (action === 'pin') {
      if (pinStore.isPassword) isPinMenuOpen.value = true
      else pinStore.startSetPin()
    }
  }
}

const onPinToggle = () => {
  if (pinStore.isPassword) {
    pinStore.setPin(null)
    isPinMenuOpen.value = false
  } else {
    pinStore.startSetPin()
  }
}

const onNotifToggle = (val: boolean) => {
  isNotifEnabled.value = val
  if (!val) isNotMenuOpen.value = false
}
</script>

<template>
  <div class="space-y-1 w-full">
    
    <!-- Модуль: Фон -->
    <SettingsItem
      icon="palette"
      title="Фон чата"
      :is-expanded="bgStore.isMenuOpen"
      :right-text="bgStore.currentBackground?.name || 'Средний'"
      @click="onSettingsClick('bg')"
    >
      <MenuBackground />
    </SettingsItem>

    <!-- Модуль: Уведомления -->
    <SettingsItem
      icon="bell"
      title="Уведомления"
      has-toggle
      :toggle-value="isNotifEnabled"
      :is-expanded="isNotMenuOpen && isNotifEnabled"
      @update:toggle="onNotifToggle"
      @click="onSettingsClick('not')"
    >
      <MenuNotifications />
    </SettingsItem>

    <!-- Модуль: Пин-код -->
    <SettingsItem
      icon="password"
      title="Пин-код"
      has-toggle
      :toggle-value="pinStore.isPassword"
      :is-expanded="isPinMenuOpen && pinStore.isPassword"
      @update:toggle="onPinToggle"
      @click="onSettingsClick('pin')"
    >
      <MenuPin />
    </SettingsItem>

    <!-- Модуль: Графика -->
    <SettingsItem
      icon="graf"
      title="Графика"
      :is-expanded="isGrafMenuOpen"
      right-text=""
      @click="onSettingsClick('graf')"
    >
      <MenuGraphics />
    </SettingsItem>

  </div>
</template>