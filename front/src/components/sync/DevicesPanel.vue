<!-- src/components/sync/DevicesPanel.vue -->
<script setup lang="ts">
import { useSyncDevices } from '@/composables/sidebar/sync/useSyncDevices'

const {
  devices,
  loading,
  syncing,
  allowSend,
  blockSend,
  allowReceive,
  blockReceive,
  syncWithDevice,
  syncAll,
} = useSyncDevices()

function statusLabel(status: string) {
  if (status === 'allowed') return 'Разрешено'
  if (status === 'blocked') return 'Запрещено'
  return 'Ожидание'
}
</script>

<template>
  <div class="devices-panel">
    <div class="devices-panel__header">
      <h2>Устройства в сети</h2>
      <button :disabled="syncing === 'all'" @click="syncAll">
        {{ syncing === 'all' ? 'Синхронизация…' : 'Синхронизировать всё' }}
      </button>
    </div>

    <p v-if="loading">Загрузка…</p>
    <p v-else-if="!devices.length">Устройства не найдены. Проверь, что оба ПК в одной сети.</p>

    <ul v-else class="devices-panel__list">
      <li v-for="device in devices" :key="device.id" class="device-card">
        <div class="device-card__info">
          <strong>{{ device.name }}</strong>
          <span class="device-card__meta">{{ device.type }} · {{ device.ipAddress }}</span>
        </div>

        <div class="device-card__row">
          <span>Отправка нам (мы получаем):</span>
          <span :class="`status status--${device.receiveStatus}`">
            {{ statusLabel(device.receiveStatus) }}
          </span>
          <button @click="allowReceive(device.id)">Разрешить</button>
          <button @click="blockReceive(device.id)">Запретить</button>
        </div>

        <div class="device-card__row">
          <span>Отдача этому устройству (оно у нас берёт):</span>
          <span :class="`status status--${device.sendStatus}`">
            {{ statusLabel(device.sendStatus) }}
          </span>
          <button @click="allowSend(device.id)">Разрешить</button>
          <button @click="blockSend(device.id)">Запретить</button>
        </div>

        <button
          class="device-card__sync"
          :disabled="syncing === device.id || device.receiveStatus !== 'allowed'"
          @click="syncWithDevice(device.id)"
        >
          {{ syncing === device.id ? 'Синхронизация…' : 'Синхронизировать сейчас' }}
        </button>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.devices-panel__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.devices-panel__list {
  list-style: none;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.device-card {
  border: 1px solid var(--border-color, #333);
  border-radius: 8px;
  padding: 12px 16px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.device-card__info {
  display: flex;
  flex-direction: column;
}

.device-card__meta {
  font-size: 12px;
  opacity: 0.6;
}

.device-card__row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
}

.status--allowed {
  color: #4caf50;
}
.status--blocked {
  color: #f44336;
}
.status--pending {
  color: #ffb300;
}
</style>