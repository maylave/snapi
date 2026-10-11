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
  id: string;
  label: string;
  description?: string;
  type: ControlType;
  icon?: string;

  // Значение по умолчанию
  defaultValue: string | number | boolean;

 
  category?: string;

  
  range?: SettingRange; 
  options?: SettingOption[]; 
  placeholder?: string; 


  dependsOn?: {
    settingId: string;
    value: string | number | boolean;
  };
}
