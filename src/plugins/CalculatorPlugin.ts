// src/plugins/CalculatorPlugin.ts
import { h, ref } from "vue";
import { Calculator } from "lucide-vue-next";
import { coreApi } from "@/services/plugins/api";
import type { Component } from "vue";

// 1. Создаем мини-компонент панели для ввода данных
const CalculatorPanel: Component = {
  emits: ["close", "confirm"],
  setup(_, { emit }) {
    const expression = ref("");

    const handleCalculate = () => {
      try {
        // Простой (но безопасный для демо) расчет выражения
        const result = eval(expression.value);
        emit("confirm", {
          title: `Расчет: ${expression.value}`,
          subtitle: `Результат: ${result}`,
          expression: expression.value,
          result: result,
        });
      } catch (e) {
        alert("Ошибка в выражении");
      }
    };

    return () =>
      h(
        "div",
        {
          class:
            "mb-2.5 p-3 panel-glass flex flex-col gap-2.5 text-white z-20 relative rounded-xl border border-white/10 bg-slate-900/90 backdrop-blur-xl",
        },
        [
          h("div", { class: "flex items-center justify-between" }, [
            h(
              "span",
              {
                class:
                  "text-xs font-semibold text-sky-400 flex items-center gap-1.5",
              },
              [h(Calculator, { class: "size-4" }), "Быстрый калькулятор"],
            ),
            h(
              "button",
              {
                type: "button",
                class: "text-white/50 hover:text-white text-xs",
                onClick: () => emit("close"),
              },
              "✕",
            ),
          ]),
          h("input", {
            type: "text",
            placeholder: "Введите выражение, например: 25 * 4",
            value: expression.value,
            onInput: (e: Event) => {
              expression.value = (e.target as HTMLInputElement).value;
            },
            class:
              "w-full bg-black/40 border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-sky-400",
          }),
          h("div", { class: "flex justify-end gap-2" }, [
            h(
              "button",
              {
                type: "button",
                class:
                  "px-3 py-1 rounded-lg bg-sky-500 hover:bg-sky-400 text-white text-xs font-medium transition-colors",
                onClick: handleCalculate,
              },
              "Прикрепить в чат",
            ),
          ]),
        ],
      );
  },
};

// 2. Функция активации плагина
export function activateCalculatorPlugin() {
  coreApi.input.registerInputFeature({
    id: "calculator",
    label: "Калькулятор",
    icon: Calculator,
    panelComponent: CalculatorPanel,
    // Форматируем данные, когда пользователь нажимает «Прикрепить в чат»
    formatAttachment: (payload) => ({
      kind: "calculator",
      title: payload.title,
      subtitle: payload.subtitle,
      meta: {
        expression: payload.expression,
        result: payload.result,
      },
    }),
  });
}

// 3. Функция деактивации (для удаления плагина при необходимости)
export function deactivateCalculatorPlugin() {
  coreApi.input.unregisterInputFeature("calculator");
}
