// src/config/settingsMenu.ts
import {
  Palette,
  Keyboard,
  Info,
  Sparkles,
  Shield,
  Bell,
  Network,
  Plug,
  Smartphone,
  Terminal,
  HardDrive,
} from "lucide-vue-next";
import type { SettingsMenuItem } from "@/types/settings";

export const SETTINGS_MENU_ITEMS: SettingsMenuItem[] = [
  { id: "appearance", label: "Внешний вид", icon: Palette },
  { id: "device", label: "Устройство", icon: Smartphone },
  { id: "storage", label: "Хранилище", icon: HardDrive },
  { id: "security", label: "Безопасность", icon: Shield },
  { id: "notifications", label: "Уведомления", icon: Bell },
  { id: "network", label: "Порт и сервер", icon: Network },
  { id: "mcp", label: "MCP", icon: Plug },
  { id: "hotkeys", label: "Горячие клавиши", icon: Keyboard },
  // { id: "ai", label: "Snapi AI", icon: Sparkles },
  { id: "dictionary", label: "Подсказки и словарь", icon: Sparkles },
  { id: "developer", label: "Для разработчиков", icon: Terminal },
  { id: "about", label: "О приложении", icon: Info },
];
