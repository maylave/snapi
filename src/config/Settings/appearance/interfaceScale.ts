import type { SettingDefinition } from "@/types/settings";
import UiSlider from "@/components/ui/UiSlider.vue";
import UiToggle from "@/components/ui/UiToggle.vue";
import { interfaceScaleRange } from "@/utils/interfaceScale";

export const interfaceScaleSettings: SettingDefinition[] = [
  {
    id: "ui_scale_auto",
    label: "Автомасштаб интерфейса",
    description: "Подбирает размер элементов под разрешение экрана.",
    type: "toggle",
    component: UiToggle,
    defaultValue: true,
    category: "appearance",
    group: "Масштаб интерфейса",
  },
  {
    id: "ui_scale",
    label: "Масштаб интерфейса",
    description: "Меняет размер текста, панелей и кнопок во всём приложении.",
    type: "slider",
    component: UiSlider,
    defaultValue: 100,
    range: interfaceScaleRange,
    category: "appearance",
    group: "Масштаб интерфейса",
    dependsOn: { settingId: "ui_scale_auto", value: false },
  },
];
