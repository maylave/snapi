// src/types/settings.ts
import type { Component } from "vue";

export type ControlType =
  | "slider"
  | "toggle"
  | "select"
  | "color-picker"
  | "input"
  | "hotkey-recorder"; // <-- Добавлен новый тип для записи хоткеев

/** Значение горячей клавиши */
export interface HotkeyValue {
  key: string;
  ctrl?: boolean;
  shift?: boolean;
  alt?: boolean;
}

/** Объединенный тип для значений любых настроек */
export type SettingValue = string | number | boolean | HotkeyValue;

export interface SettingRange {
  min: number;
  max: number;
  step: number;
  unit?: string;
  /** Каждая N-я риска крупная (только для UiSteppedSlider) */
  majorEvery?: number;
  /** Подписи под крупными рисками (только для UiSteppedSlider) */
  showLabels?: boolean;
}

export interface SettingOption {
  value: string | number;
  label: string;
}

/** Привязка настройки к CSS-переменным темы */
export interface SettingCss {
  /** Имя переменной или список (одна настройка может менять несколько) */
  var: string | string[];
  /** Единица, которая дописывается к числу: "px", "s" */
  unit?: string;
  /** Множитель: слайдер 0–100 (%) → в CSS 0–1 при scale = 0.01 */
  scale?: number;
}

export interface SettingDefinition {
  id: string;
  label: string;
  description?: string;
  type: ControlType;
  icon?: string;
  defaultValue: SettingValue; // <-- Теперь поддерживает HotkeyValue
  category?: string; // Связь с SettingsMenuItem.id

  component?: Component;
  group?: string;
  range?: SettingRange;
  options?: SettingOption[];
  placeholder?: string;
  css?: SettingCss;
  dependsOn?: {
    settingId: string;
    value: SettingValue;
  };
}

export interface SettingsMenuItem {
  id: string;
  label: string;
  icon?: Component;
}
