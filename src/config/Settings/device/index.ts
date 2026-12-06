// src/Settings/device.ts
import type { SettingDefinition } from "@/types/settings";
import UiToggle from "@/components/ui/UiToggle.vue";
import UiInput from "@/components/ui/UiInput.vue";
import UiSelect from "@/components/ui/UiSelect.vue";
import UiSlider from "@/components/ui/UiSlider.vue";

// Замените на ваши реальные кастомные компоненты при необходимости:
// import DeviceListComponent from '@/components/settings/DeviceListComponent.vue'
// import ChatSyncPickerComponent from '@/components/settings/ChatSyncPickerComponent.vue'

export const localRetentionKeys = {
  retention_enabled: "enabled",
  retention_messages: "messages",
  retention_images: "images",
  retention_files: "files",
} as const;

const retentionSettings: SettingDefinition[] = [
  {
    id: "retention_enabled",
    label: "Сохранять входящие данные",
    description: "Сохранённое доступно, когда второе устройство отключено.",
  },
  { id: "retention_messages", label: "Сохранять сообщения" },
  { id: "retention_images", label: "Сохранять изображения" },
  { id: "retention_files", label: "Сохранять файлы, видео и аудио" },
].map<SettingDefinition>(setting => ({
  ...setting,
  type: "toggle",
  component: UiToggle,
  defaultValue: true,
  category: "device",
  group: "Локальное хранение",
  dependsOn: setting.id === "retention_enabled" ? undefined : { settingId: "retention_enabled", value: true },
}));

export const deviceSettings: SettingDefinition[] = [
  // --- 1. Тип и информация о текущем устройстве ---
  {
    id: "device_type",
    label: "Тип устройства",
    description: "Определяется автоматически по платформе и окружению",
    type: "select",
    component: UiSelect,
    defaultValue: "pc",
    category: "device",
    group: "Это устройство",
    options: [
      { value: "pc", label: "ПК / Рабочая станция" },
      { value: "laptop", label: "Ноутбук" },
      { value: "mobile", label: "Смартфон" },
      { value: "server", label: "Сервер / Узел" },
    ],
  },
  {
    id: "device_name",
    label: "Имя устройства в сети",
    description: "Отображается другим узлам при обнаружении в локальной сети",
    type: "input",
    defaultValue: "",
    category: "device",
    group: "Это устройство",
    component: UiInput,
    placeholder: "Например, Work-PC",
  },

  // --- 2. Другие устройства и синхронизация сообщений ---
  {
    id: "device_sync_all_messages",
    label: "Синхронизировать все сообщения",
    description:
      "Автоматически обмениваться историей и новыми сообщениями со связанными устройствами",
    type: "toggle",
    component: UiToggle,
    defaultValue: true,
    category: "device",
    group: "Другие устройства и синхронизация",
  },
  {
    id: "device_sync_chats",
    label: "Чаты для синхронизации",
    description:
      "Выберите конкретные чаты, которые нужно синхронизировать между устройствами",
    type: "select",
    // Если используете свой компонент выбора нескольких чатов, подключите его:
    // component: ChatSyncPickerComponent,
    defaultValue: [] as string[],
    category: "device",
    group: "Другие устройства и синхронизация",
    options: [
      { value: "hello", label: "Общий чат" },
      { value: "test-chat-1", label: "Тестовая комната" },
    ],
    dependsOn: { settingId: "device_sync_all_messages", value: false },
  },
  {
    id: "device_peers_discovery",
    label: "Поиск и подключение устройств",
    description:
      "Обнаруженные в локальной сети устройства и запрос соединения для синхронизации",
    type: "toggle",
    defaultValue: false,
    category: "device",
    group: "Другие устройства и синхронизация",

  },

  ...retentionSettings,

  // --- 3. Лимит размера передаваемых файлов ---
  {
    id: "file_transfer_limit_enabled",
    label: "Ограничивать размер передаваемых файлов",
    description:
      "Запрещает отправку и приём файлов, превышающих заданный лимит",
    type: "toggle",
    component: UiToggle,
    defaultValue: true,
    category: "device",
    group: "Передача файлов",
  },
  {
    id: "file_transfer_max_size_mb",
    label: "Максимальный размер файла (МБ)",
    description:
      "Файлы больше этого размера не будут отправлены или приняты по сети",
    type: "slider",
    component: UiSlider,
    defaultValue: 100,
    category: "device",
    group: "Передача файлов",
    range: {
      min: 1,
      max: 2048,
      step: 1,
      unit: "МБ",
    },
    dependsOn: { settingId: "file_transfer_limit_enabled", value: true },
  },
];
