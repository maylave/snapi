import type { SettingDefinition } from "@/types/settings";
import UiHotkeyRecorder from "@/components/ui/UiHotkeyRecorder.vue";
import UiToggle from "@/components/ui/UiToggle.vue";
import { globalHotkeyRegistry } from "@/services/plugins/HotkeyRegistry";

export const hotkeysSettings: SettingDefinition[] = [
  {
    id: "global_hotkeys_enabled",
    label: "Горячие клавиши приложения",
    description: "Действуют, когда окно Snapi активно.",
    type: "toggle",
    component: UiToggle,
    defaultValue: true,
    category: "hotkeys",
    group: "Основные настройки",
  },
  ...[
    ["send_message", "Отправить сообщение", "Enter", "В поле сообщения"],
    ["insert_line_break", "Новая строка", "Shift + Enter", "В поле сообщения"],
    ["cancel_message", "Отменить редактирование или ответ", "Esc", "В поле сообщения"],
    ["show_sidebar", "Открыть список чатов", "→", "Когда фокус вне поля ввода и панель скрыта"],
    ["choose_suggestion", "Выбрать подсказку или язык кода", "↑ / ↓", "Когда открыт список подсказок"],
    ["accept_code_suggestion", "Подтвердить подсказку в редакторе кода", "Tab / Enter", "Когда открыт список языков в редакторе"],
    ["save_code", "Сохранить сниппет", "Ctrl + Enter", "В панели кода"],
    ["switch_view", "Переключить представление", "Shift + Tab", "В редакторе экранов"],
    ["navigate_history", "Перемещаться по истории", "↑ / ↓", "В панели истории"],
  ].map(([id, label, shortcut, description]): SettingDefinition => ({
    id: "shortcut_" + id,
    label: label ?? "",
    description,
    shortcut,
    type: "hotkey-recorder",
    defaultValue: "",
    category: "hotkeys",
    group: "В чате и редакторах",
  })),
];

export function hotkeySettings(): SettingDefinition[] {
  return globalHotkeyRegistry.getAll().map(({ action, label, key, ctrl, shift, alt, meta }) => ({
    id: "hk_" + action,
    label,
    type: "hotkey-recorder",
    component: UiHotkeyRecorder,
    defaultValue: { key, ctrl, shift, alt, meta },
    category: "hotkeys",
    group: "Управление интерфейсом",
  }));
}
