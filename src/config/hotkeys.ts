export type HotkeyAction =
  | "toggle_settings"
  | "open_device_qr"
  | "scan_device_qr"
  | "toggle_editor"
  | "toggle_editor_quick"
  | "close_modal"
  | "new_message"
  | "create_chat"
  | "create_folder"
  | "search"
  | "toggle_search"
  | "toggle_search_quick"
  | "network_search"
  | "chat_attachments";

export const CREATE_NAVIGATION_NODE = "snapi:create-navigation-node";

export interface HotkeyBinding {
  action: HotkeyAction;
  key: string;
  ctrl?: boolean;
  shift?: boolean;
  alt?: boolean;
  meta?: boolean;
  label: string;
}

export const DEVICE_QR_HOTKEYS = [
  { action: "open_device_qr", key: "q", alt: true, label: "Показать свой QR-код" },
  { action: "scan_device_qr", key: "q", alt: true, shift: true, label: "Открыть сканер QR-кодов" },
] as const satisfies readonly HotkeyBinding[];

export const DEFAULT_HOTKEYS: HotkeyBinding[] = [
  ...DEVICE_QR_HOTKEYS,
  { action: "create_chat", key: "n", ctrl: true, alt: true, label: "Создать чат" },
  { action: "create_folder", key: "f", ctrl: true, alt: true, label: "Создать папку" },
  { action: "toggle_settings", key: ",", ctrl: true, label: "Открыть настройки" },
  { action: "close_modal", key: "Escape", label: "Закрыть модальное окно" },
  { action: "toggle_search", key: "f", shift: true, label: "Глобальный поиск" },
  { action: "toggle_search_quick", key: "k", ctrl: true, label: "Глобальный поиск (дополнительное сочетание)" },
  { action: "network_search", key: "k", ctrl: true, shift: true, label: "Поиск по устройствам" },
  { action: "chat_attachments", key: "i", alt: true, label: "Панель вложений чата" },
  { action: "new_message", key: "n", ctrl: true, label: "Перейти к полю нового сообщения" },
];

export const EDITOR_HOTKEY = {
  action: "toggle_editor_quick", key: "e", ctrl: true, shift: true,
  label: "Редактор заметок (дополнительное сочетание)",
} as const satisfies HotkeyBinding;
