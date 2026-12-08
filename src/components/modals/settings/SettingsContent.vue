<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import {
  RotateCcw,
  Search,
  X,
  Puzzle,
  ExternalLink,
  CheckCircle2
} from "lucide-vue-next";
import DeviceSettingsList from "./DeviceSettingsList.vue";
import SettingsBlock from "./SettingsBlock.vue";
import { hotkeySettings } from "@/config/Settings/hotkeys";
import PluginNotificationSettings from "./PluginNotificationSettings.vue";
import SettingsGroup from "./SettingsGroup.vue";
import DictionaryManager from "./DictionaryManager.vue";
import { SETTINGS_DEFINITIONS } from "@/config/settingsDefinitions";
import { useSettingsStore } from "@/stores/settings";
import { useModalStore } from "@/stores/appModal";
import type { SettingDefinition } from "@/types/settings";
import { APP_VERSION } from "@/version";

const props = defineProps<{ activeTab: string }>();

const modalStore = useModalStore();

const settings = useSettingsStore();




/* ---------- dependsOn ---------- */
const definitionById = new Map(SETTINGS_DEFINITIONS.map((d) => [d.id, d]));

const isVisible = (s: SettingDefinition) => {
  if (s.visible && !s.visible()) return false;
  if (!s.dependsOn) return true;
  const parent = definitionById.get(s.dependsOn.settingId);
  return !parent || settings.get(parent) === s.dependsOn.value;
};

const bindProps = (s: SettingDefinition) => ({
  ...s.range,
  options: s.options,
  placeholder: s.placeholder,
});

/* ---------- поиск ---------- */
const query = ref("");
watch(() => modalStore.payload, (payload) => {
  if ((payload as { pairing?: string } | null)?.pairing) query.value = "";
});
const normalizedQuery = computed(() => query.value.trim().toLowerCase());
const isSearching = computed(() => normalizedQuery.value.length > 0);

const matches = (s: SettingDefinition) =>
  [s.label, s.description, s.group].some((t) =>
    t?.toLowerCase().includes(normalizedQuery.value),
  );

const onSearchEsc = (e: KeyboardEvent) => {
  if (!query.value) return; // пусть Esc закрывает окно
  query.value = "";
  e.stopPropagation();
};

/* ---------- секции ---------- */
interface Section {
  title: string | null;
  items: SettingDefinition[];
}

const sections = computed<Section[]>(() => {
  const list = [...SETTINGS_DEFINITIONS, ...hotkeySettings()].filter(
    (s) =>
      (isSearching.value ? matches(s) : s.category === props.activeTab) &&
      isVisible(s),
  );

  const named = new Map<string, SettingDefinition[]>();
  const ungrouped: SettingDefinition[] = [];

  for (const s of list) {
    if (!s.group) {
      ungrouped.push(s);
      continue;
    }
    const bucket = named.get(s.group);
    if (bucket) bucket.push(s);
    else named.set(s.group, [s]);
  }

  const result: Section[] = [...named].map(([title, items]) => ({
    title,
    items,
  }));
  if (ungrouped.length) result.push({ title: null, items: ungrouped });
  return result;
});

const foundCount = computed(() =>
  sections.value.reduce((sum, s) => sum + s.items.length, 0),
);

/* ---------- сброс всего (с подтверждением) ---------- */
const confirmReset = ref(false);
let confirmTimer: ReturnType<typeof setTimeout> | undefined;

const onResetAll = () => {
  if (!confirmReset.value) {
    confirmReset.value = true;
    confirmTimer = setTimeout(() => (confirmReset.value = false), 3000);
    return;
  }
  clearTimeout(confirmTimer);
  confirmReset.value = false;
  settings.resetAll();
};

onBeforeUnmount(() => clearTimeout(confirmTimer));
</script>

<template>
  <div class="mx-auto min-h-full w-full max-w-3xl p-6">
    <!-- Поиск -->
    <div class="relative mb-6">
      <Search
        class="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-on-surface-variant"
      />
      <input
        v-model="query"
        type="text"
        placeholder="Поиск по настройкам..."
        class="w-full rounded-(--radius-lg) border border-(color:--glass-border) bg-white/5 py-2.5 pr-10 pl-10 text-sm text-on-surface outline-none transition-colors placeholder:text-on-surface-variant/60 focus:border-accent/50"
        @keydown.esc="onSearchEsc"
      />
      <button
        v-if="query"
        type="button"
        title="Очистить"
        class="absolute top-1/2 right-2 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-on-surface-variant transition-colors hover:bg-white/5 hover:text-on-surface"
        @click="query = ''"
      >
        <X class="size-4" />
      </button>
    </div>

    <p
      v-if="isSearching && foundCount > 0"
      class="mb-4 text-xs text-on-surface-variant"
    >
      Найдено: {{ foundCount }}
    </p>

    <DeviceSettingsList v-if="activeTab==='developer' && !isSearching" diagnostics />
    <!-- Секции и динамический рендеринг настроек -->
    <component
      :is="section.title ? SettingsGroup : 'div'"
      v-for="section in sections"
      :key="section.title ?? '__ungrouped'"
      v-bind="
        section.title
          ? { title: section.title }
          : {
              class:
                'mt-8 flex flex-col gap-3 border-t border-(color:--glass-border) pt-8',
            }
      "
    >
      <template v-for="setting in section.items" :key="setting.id">
      <DeviceSettingsList v-if="setting.id === 'device_peers_discovery'" />
      <SettingsBlock
        v-else
        :label="setting.label"
        :description="setting.description"
      >
        <div class="flex flex-col gap-2 w-full max-w-full">
          <kbd v-if="setting.shortcut" class="self-start rounded-md border border-(--menu-border) px-2 py-1 text-xs text-on-surface">{{ setting.shortcut }}</kbd>
          <!-- 1. Компонент статуса (например, для проверки соединения порта) -->
          <component 
            v-if="setting.statusComponent" 
            :is="setting.statusComponent"
            v-bind="setting.statusProps"
          />

          <!-- 2. Элементы управления (инпут и кнопки) -->
          <div v-if="setting.component || setting.actions?.length" class="flex flex-wrap items-center gap-2 mt-1">
            
            <button
              v-if="setting.component && settings.isModified(setting)"
              type="button"
              title="Сбросить"
              class="flex size-7 shrink-0 items-center justify-center rounded-md text-on-surface-variant transition-colors hover:bg-white/5 hover:text-on-surface"
              @click="settings.reset(setting)"
            >
              <RotateCcw class="size-3.5" />
            </button>

            <!-- Основной инпут (текст, число, слайдер и т.д.) -->
            <component
              v-if="setting.component"
              :is="setting.component"
              :model-value="settings.get(setting)"
              v-bind="bindProps(setting)"
              @update:model-value="settings.set(setting, $event)"
            />

            <!-- Кнопки действий из конфига (например, "Применить", "Автопоиск") -->
            <button
              v-for="(action, idx) in setting.actions"
              :key="idx"
              type="button"
              class="flex cursor-pointer items-center gap-2 rounded-(--radius-default) px-4 py-2 text-xs font-medium transition-all active:scale-95"
              :class="action.primary 
                ? 'bg-[var(--color-accent)] text-white hover:opacity-90' 
                : 'border border-white/10 bg-white/5 text-on-surface hover:bg-white/10'"
              @click="action.onClick(settings.get(setting), (v) => settings.set(setting, v))"
            >
              <component v-if="action.icon" :is="action.icon" class="size-3.5" />
              <span>{{ action.label }}</span>
            </button>
          </div>
        </div>
      </SettingsBlock>
      </template>
    </component>

    <PluginNotificationSettings v-if="activeTab === 'notifications' && !isSearching" />

    <!-- Пустое состояние -->
    <div
      v-if="sections.length === 0 && props.activeTab !== 'developer' && props.activeTab !== 'about' && props.activeTab !== 'dictionary' && props.activeTab !== 'plugins'"
      class="flex h-60 flex-col items-center justify-center opacity-40"
    >
      <p class="text-sm">
        {{
          isSearching
            ? `Ничего не найдено по запросу «${query.trim()}»`
            : "В этом разделе пока нет настроек"
        }}
      </p>
    </div>

    <!-- Раздел: Плагины и темы -->
    

    <!-- Менеджер словаря и частых слов -->
    <div v-if="!isSearching && props.activeTab === 'dictionary'" class="mt-8 border-t border-(color:--glass-border) pt-8">
      <DictionaryManager />
    </div>

    <!-- Блок «О приложении» -->
    <div
      v-if="!isSearching && props.activeTab === 'about'"
      class="mt-4 flex flex-col gap-4 rounded-(--radius-lg) border border-(color:--glass-border) bg-white/5 p-4"
    >
      <div class="flex flex-col gap-2 divide-y divide-white/5 text-xs text-on-surface-variant">
        <div class="flex items-center justify-between py-2">
          <span>Версия приложения</span>
          <span class="font-mono font-medium text-on-surface text-sm">v{{ APP_VERSION }}</span>
        </div>
      </div>
    </div>

    <!-- Сброс всех настроек -->
    <div class="mt-10 flex justify-end">
      <button
        type="button"
        class="rounded-(--radius-default) px-3 py-2 text-sm transition-colors"
        :class="
          confirmReset
            ? 'bg-error/15 text-error hover:bg-error/25'
            : 'text-on-surface-variant hover:bg-white/5 hover:text-on-surface'
        "
        @click="onResetAll"
      >
        {{
          confirmReset
            ? "Нажмите ещё раз для подтверждения"
            : "Сбросить все настройки"
        }}
      </button>
    </div>
  </div>
</template>
