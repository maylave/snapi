<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useRouter } from "vue-router";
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

async function loadProfiles() {
  error.value = "";
  busy.value = true;
  try {
    const state = await readProfiles();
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
    error.value = reason instanceof Error ? reason.message : "Не удалось загрузить профили.";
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

onMounted(loadProfiles);
</script>

<template>
  <main class="relative min-h-dvh bg-background text-on-surface">
    <SplashScreen v-if="userName" :user-name="userName" @finished="router.replace({ name: 'home' })" />
    <SetupWizard v-else-if="ready && creating" @complete="enter({ name: $event.userName })" />
    <div v-else class="grid min-h-dvh place-items-center p-4">
      <section class="grid w-full max-w-sm gap-4 rounded-(--menu-radius) border border-(--menu-border) bg-(--color-surface-container) p-6">
        <h1 class="text-xl font-semibold">Профили Snapi</h1>
        <p v-if="busy" role="status" class="text-on-surface-variant">
          {{ ready ? "Открываем профиль…" : "Загружаем профили…" }}
        </p>
        <div v-else-if="ready" class="grid gap-2">
          <UiButton v-for="profile in profiles" :key="profile.id" :label="profile.name" @click="enter({ id: profile.id })" />
          <UiButton label="Создать профиль" variant="ghost" @click="creating = true" />
        </div>
        <UiButton v-else label="Повторить" @click="loadProfiles" />
      </section>
    </div>
    <div v-if="ready && creating && profiles.length && !busy" class="fixed left-4 top-4 z-50">
      <UiButton label="К списку профилей" variant="ghost" @click="creating = false" />
    </div>
    <div v-if="error" role="alert" class="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-lg rounded-xl bg-error-container p-3 text-on-error-container">
      {{ error }}
    </div>
  </main>
</template>
