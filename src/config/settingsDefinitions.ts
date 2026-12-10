// import UiToggle from "@/components/ui/UiToggle.vue";
import type { SettingDefinition, SettingRange } from "@/types/settings";

import { appearanceSettings } from "./Settings/appearance/index";
import { dictionarySettings } from "./Settings/dictionary";
import { hotkeysSettings } from "./Settings/hotkeys";
import { notificationsSettings } from "./Settings/notifications";
import { networkSettings } from "./Settings/basic";
import { deviceSettings } from "./Settings/device";
import { securitySettings } from "./Settings/security";
export const restoreLastChat: SettingDefinition = {
  "id": "restore_last_chat",
  "label": "Открывать последний чат при запуске",
  "description": "Если выключено, Snapi откроет экран нового чата.",
  "type": "toggle",
  "category": "device",
  "group": "Запуск приложения",
  "defaultValue": true
};

export const SETTINGS_DEFINITIONS: SettingDefinition[] = [
  /* Snapi AI temporarily disabled.
  { id: "ai_enabled", category: "ai", label: "Включить Snapi AI", description: "Быстрый ввод по Ctrl+Shift+Space.", type: "toggle", component: UiToggle, defaultValue: false },
  { id: "ai_learning", category: "ai", label: "Учиться на новых сообщениях", description: "Сохранять локально признаки слов для подбора чата.", type: "toggle", component: UiToggle, defaultValue: false, dependsOn: { settingId: "ai_enabled", value: true } },
  { id: "ai_quick_open", category: "ai", label: "Быстрый ввод", type: "toggle", defaultValue: false,
    dependsOn: { settingId: "ai_enabled", value: true },
    actions: [{ label: "Открыть быстрый ввод", onClick: () => { window.dispatchEvent(new Event("snapi-quick")); } }] },
  */
  ...appearanceSettings,
  ...dictionarySettings,
  ...hotkeysSettings,
  ...notificationsSettings,
  ...deviceSettings,
  ...securitySettings,
  restoreLastChat,
  ...networkSettings,
];
