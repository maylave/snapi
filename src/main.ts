import {applyPluginThemes} from "@/services/plugins/applyTheme";
import "./assets/main.css";
import "./assets/globals.css";
import { createApp } from "vue";
import { createPinia } from "pinia";
import { useThemeStore } from "@/stores/theme";
import { useMessagesStore } from "@/stores/messages";


import App from "./App.vue";
import router from "./router";

import { registerModals } from "@/config/registerModals";
// The app supplies its own chat and message context menus.
document.addEventListener("contextmenu", (event) => event.preventDefault(), { capture: true });

const app = createApp(App);

const pinia = createPinia();
app.use(pinia);
// 1. Инициализируем тему
useThemeStore();
applyPluginThemes();

// 3. Инициализируем слушатели сокета и запускаем подключение
const messagesStore = useMessagesStore();
messagesStore.init();


registerModals();
app.use(router);
app.mount("#app");
