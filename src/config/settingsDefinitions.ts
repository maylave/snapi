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
  ...appearanceSettings,
  ...dictionarySettings,
  ...hotkeysSettings,
  ...notificationsSettings,
  ...deviceSettings,
  ...securitySettings,
  restoreLastChat,
  ...networkSettings,
];
