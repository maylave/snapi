
import { h } from "vue";
import { Calculator } from "lucide-vue-next";
import { coreApi } from "@/services/plugins/api";
import type { Component } from "vue";

const TestPanel: Component = {
  setup() {
    return () =>
      h(
        "div",
        {
          class:
            "fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn",
        },
        [
      
          h(
            "div",
            {
              class:
                "bg-slate-900 p-6 rounded-2xl text-white shadow-xl border border-white/10 flex flex-col gap-4 min-w-[300px]",
            },
            [
              h(
                "div",
                {
                  class:
                    "flex items-center gap-2 text-sky-400 font-semibold text-base",
                },
                [
                  h(Calculator, { class: "w-5 h-5" }),
                  h("span", {}, "Тестовый плагин калькулятора"),
                ],
              ),
              h(
                "p",
                { class: "text-xs text-white/60" },
                "Этот плагин управляется через SDK (модалки и хоткеи Alt + C).",
              ),
              h(
                "button",
                {
                  class:
                    "px-4 py-2 bg-sky-500 rounded-xl text-xs font-medium hover:bg-sky-400 transition-colors",
                  onClick: () => coreApi.modal.closeModal("my-plugin-modal"),
                },
                "Закрыть",
              ),
            ],
          ),
        ],
      );
  },
};

export function activateCTestPlugin() {

  coreApi.modal.registerModal("my-plugin-modal", TestPanel);
  coreApi.modal.openModal("my-plugin-modal");

 
  coreApi.hotkeys.register({
    action: "toggle_calculator_plugin",
    label: "Открыть калькулятор плагина",
    key: "c",
    alt: true,
    callback: () => {
      coreApi.modal.toggleModal("my-plugin-modal");
    },
  });
}

export function deactivateCalculatorPlugin() {

  coreApi.modal.closeModal("my-plugin-modal");
  coreApi.modal.unregisterModal("my-plugin-modal");

  
  coreApi.hotkeys.unregister("toggle_calculator_plugin");
}
