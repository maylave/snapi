<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { api } from "@/api/client";
import SetupWizard from "@/components/StartSettings/SetupWizard.vue";
import SplashScreen from "@/components/StartSettings/SplashScreen.vue";
import UiButton from "@/components/ui/UiButton.vue";
import { profileKey, profileNameKey, readProfiles, switchProfile, verifyProfile } from "@/utils/profileSession";

const router = useRouter();
const profiles = ref<{ id: string; name: string }[]>([]);
const busy = ref(true);
const ready = ref(false);
const creating = ref(false);
const userName = ref("");
const error = ref("");
const restarting = ref(false);
const desktopBackend = isTauri() && /Windows|Linux/i.test(navigator.userAgent) && !/Android/i.test(navigator.userAgent);
const canRestart = desktopBackend && !import.meta.env.VITE_API_URL?.trim();

async function restartServer() {
  if (busy.value || restarting.value) return;
  restarting.value = true;
  error.value = "";
  try {
    const selfRestart = api.status.value === "open" && ready.value;
    if (api.status.value === "open") {
      try {
        await api.request(selfRestart ? "app:restart-backend" : "app:stop-backend");
      } catch (reason) {
        if (api.status.value === "open") {
          if (!unsupportedAction(reason, selfRestart ? "app:restart-backend" : "app:stop-backend")) throw reason;
          await recoverIncompatibleServer();
          await loadProfiles(25_000);
          return;
        }
      }
      const deadline = Date.now() + 8_000;
      while (api.status.value === "open" && Date.now() < deadline) {
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      if (api.status.value === "open") throw new Error("Сервер не остановился вовремя.");
    }
    if (!selfRestart) {
      await invoke("start_local_backend");
      await api.initPortAndConnect();
    }
    await loadProfiles(25_000);
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : String(reason);
  } finally {
    restarting.value = false;
  }
}

function unsupportedAction(reason: unknown, action: string) {
  return reason instanceof Error && reason.message.includes(action) &&
    /неизвестное действие|unknown action/i.test(reason.message);
}

async function recoverIncompatibleServer() {
  await invoke("start_local_backend", { incompatiblePort: api.currentPort.value });
  await api.initPortAndConnect(true);
}

async function loadProfiles(timeout?: number) {
  error.value = "";
  busy.value = true;
  try {
    if (canRestart && !restarting.value && api.status.value !== "open" && !ready.value) {
      await invoke("start_local_backend");
      await api.initPortAndConnect();
    }
    const state = await readProfiles(timeout).catch(async reason => {
      if (!canRestart || !unsupportedAction(reason, "profile:list")) throw reason;
      await recoverIncompatibleServer();
      return readProfiles(25_000);
    });
    profiles.value = state.profiles;
    const savedId = localStorage.getItem(profileKey);
    const active = profiles.value.find(profile => profile.id === state.activeId);
    if (active && (savedId === active.id ||
        (active.id === "legacy" && !savedId && localStorage.getItem(profileNameKey)))) {
      localStorage.setItem(profileKey, active.id);
      localStorage.setItem(profileNameKey, active.name);
      verifyProfile();
      userName.value = active.name;
    } else {
      localStorage.removeItem(profileKey);
      localStorage.removeItem(profileNameKey);
      creating.value = !profiles.value.length;
    }
    ready.value = true;
  } catch (reason) {
    ready.value = false;
    const message = reason instanceof Error ? reason.message : typeof reason === "string" ? reason : "";
    error.value = message.includes("profile:list")
      ? "Запущенный сервер не поддерживает профили. Перезапустите локальный сервер или обновите Snapi."
      : message || "Не удалось загрузить профили.";
  } finally {
    busy.value = false;
  }
}

async function enter(selection: { id: string } | { name: string }) {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    await switchProfile(selection);
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : "Не удалось открыть профиль.";
    busy.value = false;
  }
}

onMounted(() => void loadProfiles());
</script>

<template>
  <main class="relative min-h-dvh bg-background text-on-surface">
    <SplashScreen v-if="userName" :user-name="userName" @finished="router.replace({ name: 'home' })" />
    <SetupWizard v-else-if="ready && creating" @complete="enter({ name: $event.userName })" />
    <div v-else class="profile-screen">
      <section class="profile-card">
        <h1 class="text-xl font-semibold">Профили Snapi</h1>
        <p v-if="busy || restarting" role="status" class="text-on-surface-variant">
          {{ restarting ? "Перезапускаем локальный сервер…" : ready ? "Открываем профиль…" : "Загружаем профили…" }}
        </p>
        <div v-else-if="ready" class="grid gap-2">
          <UiButton v-for="profile in profiles" :key="profile.id" :label="profile.name" @click="enter({ id: profile.id })" />
          <UiButton label="Создать профиль" variant="ghost" @click="creating = true" />
        </div>
        <p v-if="error" role="alert" class="profile-error">{{ error }}</p>
        <div v-if="!busy && !restarting" class="profile-actions">
          <UiButton v-if="!ready" label="Повторить" @click="loadProfiles()" />
          <UiButton v-if="canRestart" label="Перезапустить сервер" @click="restartServer" />
        </div>
      </section>
    </div>
    <div v-if="ready && creating && profiles.length && !busy" class="fixed left-4 top-4 z-50">
      <UiButton label="К списку профилей" variant="ghost" @click="creating = false" />
    </div>
    <div v-if="error && ready && creating" role="alert" class="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-lg rounded-xl bg-error-container p-3 text-on-error-container">
      {{ error }}
    </div>
  </main>
</template>

<style scoped>
.profile-screen {
  display: grid;
  min-height: 100dvh;
  place-items: center;
  padding: 16px;
}

.profile-card {
  display: grid;
  width: min(100%, 420px);
  min-width: 0;
  gap: 16px;
  padding: clamp(16px, 5vw, 28px);
  border: 1px solid var(--menu-border);
  border-radius: var(--menu-radius, 16px);
  background: var(--color-surface-container);
}

.profile-error {
  overflow-wrap: anywhere;
  color: var(--color-error);
  font-size: 0.875rem;
}

.profile-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.profile-actions:empty {
  display: none;
}
</style>