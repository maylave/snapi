<!-- src/components/notification/NotificationContainer.vue -->
<script lang="ts" setup>
import { useNotifications } from '@/composables/useNotifications'
import { computed, ref, watch } from 'vue'
import Notification from './Notification.vue'

const { notifications, removeNotification } = useNotifications()

// Разворачиваем массив, чтобы новые были спереди
const reversedNotifications = computed(() => {
  return [...notifications.value].reverse()
})

// === СОСТОЯНИЯ ===
const isExpanded = ref(false) // Развернуто в список?
const isMinimized = ref(false) // Скрыто в колокольчик?
const isAutoMinimizeMode = ref(false) // Открыто наведением на колокольчик?

// === КОНСТАНТЫ И СКРОЛЛ ===
const NOTIFICATION_HEIGHT_WITH_GAP = 75 // Высота карточки + отступ
const MAX_VISIBLE = 4 // Максимум карточек в развернутом виде
const scrollOffset = ref(0)
let leaveTimer: ReturnType<typeof setTimeout> | null = null

const maxScroll = computed(() => {
  return Math.max(0, (reversedNotifications.value.length - MAX_VISIBLE) * NOTIFICATION_HEIGHT_WITH_GAP)
})

const handleScroll = (e: WheelEvent) => {
  if (!isExpanded.value || reversedNotifications.value.length <= MAX_VISIBLE) return
  scrollOffset.value += e.deltaY * 0.5 
  if (scrollOffset.value < 0) scrollOffset.value = 0
  if (scrollOffset.value > maxScroll.value) scrollOffset.value = maxScroll.value
}

// Сбрасываем скролл при сворачивании
watch(isExpanded, (newVal) => {
  if (!newVal) scrollOffset.value = 0
})

// === АВТО-УПРАВЛЕНИЕ ПРИ НОВЫХ СООБЩЕНИЯХ ===
watch(() => reversedNotifications.value.length, (newLen, oldLen) => {
  if (newLen > oldLen && isMinimized.value) {
    isMinimized.value = false // Достаем из колокольчика
    isAutoMinimizeMode.value = false
  }
  if (newLen === 0) {
    isMinimized.value = false
    isExpanded.value = false
    isAutoMinimizeMode.value = false
  }
})

// === ЛОГИКА НАВЕДЕНИЯ МЫШИ (HOVER) ===
const handleBellHover = () => {
  if (leaveTimer) clearTimeout(leaveTimer)
  isMinimized.value = false
  isExpanded.value = true
  isAutoMinimizeMode.value = true // Запоминаем, что открыли из колокольчика
}

const handleContainerEnter = () => {
  if (leaveTimer) clearTimeout(leaveTimer) // Отменяем закрытие, если мышь вернулась
  if (!isMinimized.value) isExpanded.value = true
}

const handleContainerLeave = () => {
  // Даем пользователю 300мс форы, чтобы случайно не закрыть стопку
  leaveTimer = setTimeout(() => {
    isExpanded.value = false 
    
    // Если открывали наведением на колокольчик, прячем обратно
    if (isAutoMinimizeMode.value) {
      setTimeout(() => {
        isMinimized.value = true
        isAutoMinimizeMode.value = false
      }, 300) // Ждем, пока стопка соберется, затем прячем
    }
  }, 300)
}

const manualMinimize = () => {
  if (leaveTimer) clearTimeout(leaveTimer)
  isExpanded.value = false
  // Ждем анимацию сборки стопки (300мс), потом прячем в колокольчик
  setTimeout(() => {
    isMinimized.value = true
    isAutoMinimizeMode.value = false
  }, 300)
}

// === РАСЧЕТ ПОЗИЦИЙ КАРТОЧЕК ===
const getStackStyles = (index: number) => {
  if (isExpanded.value) {
    // Развернуто (список)
    const currentOffset = (index * NOTIFICATION_HEIGHT_WITH_GAP) - scrollOffset.value 
    const isVisible = currentOffset > -40 && currentOffset < (MAX_VISIBLE * NOTIFICATION_HEIGHT_WITH_GAP)
    const opacity = currentOffset < -20 || currentOffset > (MAX_VISIBLE * NOTIFICATION_HEIGHT_WITH_GAP) ? 0 : 1

    return {
      transform: `translateY(-${Math.max(0, currentOffset)}px) scale(${isVisible ? 1 : 0.95})`,
      zIndex: 100 - index,
      opacity: opacity,
      pointerEvents: isVisible && opacity === 1 ? 'auto' : 'none', // Кликабельны только видимые
    }
  } else {
    // Свернуто (стопка)
    const isVisible = index < 3
    const yOffset = index * 14
    const scale = 1 - index * 0.05
    const zIndex = 40 - index
    
    return {
      transform: `translateY(-${yOffset}px) scale(${scale})`,
      zIndex,
      opacity: isVisible ? 1 - (index * 0.2) : 0, 
      pointerEvents: index === 0 ? 'auto' : 'none', // Кликабельна только верхняя
    }
  }
}
</script>

<template>
  <!-- КОНТЕЙНЕР: Строго pointer-events-none, чтобы клики проходили насквозь -->
  <div class="fixed bottom-6 right-6 w-80 flex flex-col justify-end items-end z-50 pointer-events-none">
    
    <!-- ========================================== -->
    <!-- КРУЖОК-КОЛОКОЛЬЧИК (Скрытый режим)         -->
    <!-- ========================================== -->
    <Transition name="bounce">
      <button 
        v-if="isMinimized && reversedNotifications.length > 0"
        @mouseenter="handleBellHover"
        @click="handleBellHover"
        class="w-11 h-11 liquid-glass  backdrop-blur-xl border rounded-full flex items-center justify-center text-[var(--color-accent)] hover:text-white shadow-xl shadow-black/50 transition-all z-20 pointer-events-auto"
      >
        <svg class="w-5 h-5 relative z-10" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
        </svg>
        <span class="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white shadow-md border-2 border-[#051424]  z-10">
          {{ reversedNotifications.length }}
        </span>
      </button>
    </Transition>

    <!-- ========================================== -->
    <!-- СТОПКА УВЕДОМЛЕНИЙ                         -->
    <!-- ========================================== -->
    <Transition name="fade-stack">
      <div 
        v-show="!isMinimized" 
        class="relative w-full flex flex-col justify-end pointer-events-none"
        @wheel.prevent="handleScroll"
      >
        
        <!-- Невидимая зона захвата (Catch-area) для мыши. Позволяет навести курсор между карточками без моргания -->
        <div 
          class="absolute inset-0 z-[-1] pointer-events-auto" 
          @mouseenter="handleContainerEnter"
          @mouseleave="handleContainerLeave"
          v-if="reversedNotifications.length > 0"
        ></div>

        <!-- КНОПКА СКРЫТИЯ -->
        <Transition name="fade">
          <div 
            v-if="reversedNotifications.length > 0 && isExpanded" 
            class="absolute -top-12 right-0 flex items-center justify-end w-full z-100 pointer-events-none"
          >
            <button 
              @click="manualMinimize"
              @mouseenter="handleContainerEnter"
              @mouseleave="handleContainerLeave"
              class="flex items-center gap-1.5 text-xs font-medium bg-[#051424]/90 hover:bg-[#122131] border border-white/10 text-white/70 hover:text-white px-3 py-1.5 rounded-full backdrop-blur-xl transition-all cursor-pointer shadow-xl pointer-events-auto group"
            >
              <span>Скрыть все</span>
              <svg class="w-3.5 h-3.5 group-hover:translate-y-0.5 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 14l-7 7m0 0l-7-7m7 7V3" />
              </svg>
            </button>
          </div>
        </Transition>

        <!-- КАРТОЧКИ УВЕДОМЛЕНИЙ -->
        <TransitionGroup 
          name="stack" 
          tag="div" 
          class="relative w-full flex justify-center"
          style="min-height: 60px;"
          @mouseenter="handleContainerEnter"
          @mouseleave="handleContainerLeave"
        >
          <div 
            v-for="(notif, index) in reversedNotifications" 
            :key="notif.id"
            class="absolute bottom-0 w-full transition-all duration-500 ease-[cubic-bezier(0.23,1,0.32,1)]"
            :style="getStackStyles(index)"
          >
            <Notification 
              :type="notif.type" 
              :title="notif.title" 
              :message="notif.message" 
              @close="removeNotification(notif.id)"
            />
          </div>
        </TransitionGroup>

      </div>
    </Transition>

  </div>
</template>

<style scoped>
/* Плавные переходы для карточек */
.stack-enter-active,
.stack-leave-active {
  transition: all 0.5s cubic-bezier(0.23, 1, 0.32, 1);
}
.stack-enter-from {
  opacity: 0 !important;
  transform: translateY(40px) scale(0.9) !important;
}
.stack-leave-to {
  opacity: 0 !important;
  transform: translateX(100px) scale(0.9) !important;
}

/* Появление кнопки "Скрыть все" */
.fade-enter-active,
.fade-leave-active {
  transition: all 0.3s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
  transform: translateY(10px);
}

/* Появление/Исчезновение всей стопки при переходе в колокольчик */
.fade-stack-enter-active,
.fade-stack-leave-active {
  transition: all 0.4s cubic-bezier(0.23, 1, 0.32, 1);
}
.fade-stack-enter-from,
.fade-stack-leave-to {
  opacity: 0;
  transform: translateY(20px) scale(0.9);
}

/* Пружинистый колокольчик */
.bounce-enter-active {
  animation: bounce-in 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275);
}
.bounce-leave-active {
  animation: bounce-in 0.2s reverse ease-in;
}
@keyframes bounce-in {
  0% { transform: scale(0); opacity: 0; }
  100% { transform: scale(1); opacity: 1; }
}
</style>