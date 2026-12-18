<!-- src/components/modals/settings/SettingsModal.vue -->
<script setup lang="ts">
import { Search, X } from "lucide-vue-next";
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useContentScrollLock } from "@/composables/useContentScrollLock";
import vSteppedScroll from "@/utils/steppedScroll";
import { useSettingsStore } from "@/stores/settings";
import { useAppStore } from "@/stores/appLayout";
import { useModalStore } from "@/stores/appModal";
import {extensions,enabled} from "@/services/plugins/catalog";
import {pluginState,commitPlugins} from "@/services/plugins/packs";
import SettingsGroup from "./SettingsGroup.vue";
import SettingsBlock from "./SettingsBlock.vue";
import UiInput from "@/components/ui/UiInput.vue";
import UiNumberInput from "@/components/ui/UiNumberInput.vue";
import UiToggle from "@/components/ui/UiToggle.vue";
const groups=computed(()=>extensions.value.filter(p=>enabled(p)&&p.settings?.length));
function setPreference(key:string,value:string|number|boolean){
  commitPlugins({preferences:{...pluginState.value.preferences,[key]:value}});
}
import SettingsSidebar from "./SettingsSidebar.vue";
import SettingsContent from "./SettingsContent.vue";
import { SETTINGS_MENU_ITEMS } from "@/config/settingsMenu";

const preferences = useSettingsStore();
const appStore = useAppStore();
const modalStore = useModalStore();
const isOpen = computed(() => appStore.isModalSettingsOpen);

const initialTab =
  (modalStore.payload as any)?.tab ?? SETTINGS_MENU_ITEMS[0]?.id ?? "";
const activeTab = ref(initialTab);
const query = ref("");
function onSearchEsc(event: KeyboardEvent) {
  if (!query.value) return;
  event.stopPropagation();
  query.value = "";
}
const scrollPane = ref<HTMLElement>();
const scrollLocked = useContentScrollLock(() => true, () => activeTab.value);

watch([activeTab, query], () => {
  if (scrollPane.value) scrollPane.value.scrollTop = 0;
}, { flush: "post" });

watch(
  () => modalStore.payload,
  (newPayload: any) => {
    if (newPayload?.pairing) query.value = "";
    if (newPayload?.tab) {
      activeTab.value = newPayload.tab;
    }
  }
);
</script>

<template>
  <Transition name="modal">
    <div
      class="settings-overlay fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div
        class="settings-sheet relative w-full max-w-7xl h-[75vh] rounded-[var(--radius-xl)] shadow-2xl overflow-hidden flex flex-col"
        style="
          background-color: color-mix(in srgb, var(--color-surface-container) var(--transparent-settings), transparent);
          box-shadow: var(--menu-shadow);
        "
      >
        <!-- Шапка -->
        <div class="settings-heading px-8 pt-6 pb-4 shrink-0">
          <h2
            class="text-xl font-semibold tracking-tight"
            style="color: var(--color-on-surface)"
          >
            Настройки
          </h2>
          <button class="mobile-close" aria-label="Закрыть настройки" @click="modalStore.close()">×</button>
        </div>

        <!-- Тело -->
        <div class="settings-body flex flex-1 overflow-hidden px-4 pb-4 gap-4">
          <aside
            class="w-64 rounded-[var(--radius-lg)] overflow-hidden shrink-0"
            style="background-color: color-mix(in srgb, var(--color-surface-container-low) var(--transparent-settings), transparent);"
          >
            <select class="mobile-category" v-model="activeTab" aria-label="Раздел настроек"><option v-for="item in SETTINGS_MENU_ITEMS" :key="item.id" :value="item.id">{{item.label}}</option></select>
            <SettingsSidebar class="desktop-categories"
              :active-tab="activeTab"
              @update:active-tab="activeTab = $event"
            />
          </aside>

          <div class="settings-main min-h-0 min-w-0 flex flex-1 flex-col">
            <div class="settings-search shrink-0">
              <!-- Поиск -->
              <div class="relative mx-auto w-full max-w-[45rem]">
                <Search
                  class="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-on-surface-variant"
                />
                <input
                  v-model="query"
                  type="search"
                  aria-label="Поиск по настройкам"
                  placeholder="Поиск по настройкам..."
                  class="w-full rounded-(--radius-lg) border border-(color:--glass-border) bg-white/5 py-2.5 pr-10 pl-10 text-sm text-on-surface outline-none transition-colors placeholder:text-on-surface-variant/60 focus:border-accent/50"
                  @keydown.esc="onSearchEsc"
                />
                <button
                  v-if="query"
                  type="button"
                  aria-label="Очистить поиск"
                  title="Очистить"
                  class="absolute top-1/2 right-2 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-on-surface-variant transition-colors hover:bg-white/5 hover:text-on-surface"
                  @click="query = ''"
                >
                  <X class="size-4" />
                </button>
              </div>
            </div>
            <main
              ref="scrollPane"
              v-stepped-scroll="preferences.values.stepped_scroll === true && !scrollLocked"
              class="settings-scroll min-h-0 min-w-0 flex-1 overflow-x-hidden custom-scrollbar"
              :class="scrollLocked ? 'overflow-y-hidden' : 'overflow-y-auto'"
              :aria-busy="scrollLocked"
            >
              <SettingsContent :active-tab="activeTab" v-model:query="query" />
              <div v-if="activeTab==='appearance' && groups.length && !query.trim()" class="px-6 pb-6">
                <SettingsGroup v-for="p in groups" :key="p.id" :title="p.name">
                  <SettingsBlock v-for="setting in p.settings" :key="setting.key" :label="setting.label">
                    <UiNumberInput v-if="setting.type==='number'" :min="0" :aria-label="setting.label"
                      :model-value="Number(pluginState.preferences?.[p.id+'/'+setting.key] ?? setting.default)"
                      @update:model-value="setPreference(p.id+'/'+setting.key,$event)" />
                    <UiInput v-else-if="setting.type==='text'" :aria-label="setting.label"
                      :model-value="String(pluginState.preferences?.[p.id+'/'+setting.key] ?? setting.default)"
                      @update:model-value="setPreference(p.id+'/'+setting.key,$event)" />
                    <UiToggle v-else role="switch" :aria-label="setting.label"
                      :aria-checked="Boolean(pluginState.preferences?.[p.id+'/'+setting.key] ?? setting.default)"
                      :model-value="Boolean(pluginState.preferences?.[p.id+'/'+setting.key] ?? setting.default)"
                      @update:model-value="setPreference(p.id+'/'+setting.key,$event)" />
                  </SettingsBlock>
                </SettingsGroup>
              </div>
            </main>
          </div>
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.settings-overlay { background: rgb(0 0 0 / 30%); }
.settings-search {
  padding: 1rem 1.5rem .85rem;
  background: var(--color-surface-container-high);
  border-bottom: 1px solid var(--menu-border);
}
.settings-search input::-webkit-search-cancel-button { display: none; }
.settings-scroll {
  background: var(--color-surface-container-high);
  isolation: isolate;
  scrollbar-gutter: stable;
  overscroll-behavior: none;
}
.mobile-category,.mobile-close{display:none}
@media(max-width:767px){
.settings-overlay{padding:0}.settings-sheet{height:var(--snapi-viewport-height, 100dvh);border-radius:0;padding-block:env(safe-area-inset-top) env(safe-area-inset-bottom);background:var(--color-surface-container)!important}
.settings-heading{display:flex;align-items:center;justify-content:space-between;padding:8px 16px}
.mobile-close{display:block;width:44px;height:44px;font-size:24px;color:var(--color-on-surface)}
.settings-body{flex-direction:column;padding:0 8px 76px;gap:8px}.settings-body aside{width:100%}
.desktop-categories{display:none}.mobile-category{display:block;width:100%;height:44px;border:1px solid var(--menu-border);border-radius:12px;padding:0 12px;background:var(--color-surface-container);color:var(--color-on-surface)}
.settings-search{padding:.65rem .75rem}.settings-body main{min-height:0}.settings-body main :deep(.p-6){padding:12px}
}

.modal-enter-active,
.modal-leave-active {
  transition: opacity 0.3s ease;
}
.modal-enter-from,
.modal-leave-to {
  opacity: 0;
}
.custom-scrollbar::-webkit-scrollbar {
  width: 6px;
}
.custom-scrollbar::-webkit-scrollbar-track {
  background: transparent;
}
.custom-scrollbar::-webkit-scrollbar-thumb {
  background: var(--color-outline-variant);
  border-radius: var(--radius-full);
}
</style>