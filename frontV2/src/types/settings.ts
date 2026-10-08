export type ControlType =
  | "slider"
  | "toggle"
  | "select"
  | "color-picker"
  | "input";
export interface SettingRange {
  min: number;
  max: number;
  step: number;
  unit?: string;
}
export interface SettingOption {
  value: string | number;
  label: string;
}

export interface SettingDefinition {
  label: string;
  description?: string;
  type: ControlType;
  icon?: string;
}
