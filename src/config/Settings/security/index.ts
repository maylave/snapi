import type { SettingDefinition } from "@/types/settings";
import AttachmentStorageSettings from "@/components/modals/settings/AttachmentStorageSettings.vue";
import UiToggle from "@/components/ui/UiToggle.vue";
import AppLockSettings from "@/components/modals/settings/AppLockSettings.vue";
import ProfileSessionSettings from "@/components/modals/settings/ProfileSessionSettings.vue";
import { useAppLockStore } from "@/stores/appLock";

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
  category: "security",
  group: "Локальное хранение",
  dependsOn: setting.id === "retention_enabled" ? undefined : { settingId: "retention_enabled", value: true },
}));

export const securitySettings: SettingDefinition[] = [
  {
    id: "security_pin",
    label: "PIN-код",
    description: "Защищает вход в Snapi на этом устройстве.",
    type: "toggle",
    defaultValue: false,
    category: "security",
    group: "Блокировка приложения",
    statusComponent: AppLockSettings,
    statusProps: { control: "pin" },
  },
  {
    id: "security_idle_lock",
    label: "Автоблокировка",
    description: "Блокирует Snapi через выбранное время бездействия.",
    type: "select",
    defaultValue: 5,
    category: "security",
    group: "Блокировка приложения",
    statusComponent: AppLockSettings,
    statusProps: { control: "idle" },
    visible: () => useAppLockStore().enabled,
  },
  {
    id: "security_pin_protection",
    label: "Лимит попыток PIN",
    description: "Временно блокирует ввод после неверных попыток. По умолчанию 5 попыток и ожидание 30 секунд.",
    type: "toggle",
    defaultValue: true,
    category: "security",
    group: "Блокировка приложения",
    statusComponent: AppLockSettings,
    statusProps: { control: "protection" },
    visible: () => useAppLockStore().enabled,
  },
  {
    id: "security_biometrics",
    label: "Биометрия",
    description: "Использует системную проверку устройства. PIN остаётся доступен для входа.",
    type: "toggle",
    defaultValue: false,
    category: "security",
    group: "Блокировка приложения",
    statusComponent: AppLockSettings,
    statusProps: { control: "biometrics" },
    visible: () => useAppLockStore().enabled,
  },
  {
    id: "security_sign_out",
    label: "Выход из профиля",
    description: "Snapi вернётся к экрану настройки профиля. Чаты и файлы сохранятся на устройстве.",
    type: "toggle",
    defaultValue: false,
    category: "security",
    group: "Профиль",
    statusComponent: ProfileSessionSettings,
  },
  ...retentionSettings,
  {
    id: "attachment_folder",
    label: "Папка для входящих вложений",
    description: "Дополнительная копия новых сохранённых файлов и изображений. Пустое поле отключает копирование в отдельную папку.",
    type: "toggle", defaultValue: false, category: "security", group: "Локальное хранение",
    statusComponent: AttachmentStorageSettings, statusProps: { control: "folder" },
  },
  {
    id: "attachment_failures",
    label: "Неудачные передачи",
    description: "Последние причины отказа или прерывания передачи на этом устройстве.",
    type: "toggle", defaultValue: false, category: "security", group: "Локальное хранение",
    statusComponent: AttachmentStorageSettings, statusProps: { control: "history" },
  },
];
