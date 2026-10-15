// src/config/settingsMenu.ts
import { Palette, Keyboard, Shield, Info } from "lucide-vue-next";
import type { SettingsMenuItem } from "@/types/settings";

export const SETTINGS_MENU_ITEMS: SettingsMenuItem[] = [
  { id: "appearance", label: "Внешний вид", icon: Palette },
  { id: "hotkeys", label: "Горячие клавиши", icon: Keyboard },
  { id: "privacy", label: "Конфиденциальность", icon: Shield },
  { id: "about", label: "О приложении", icon: Info },
];
