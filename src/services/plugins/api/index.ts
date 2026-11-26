// src/services/plugins/api/index.ts
import { modalAPI } from "./modal";
import { inputAPI } from "./input";
import { hotkeysAPI } from "./hotkeys";
import {} from "./code";
// import { chatAPI } from './chat'

export const coreApi = {
  modal: modalAPI,
  input: inputAPI,
  hotkeys: hotkeysAPI, // 🌟 Изменили с hotkeysAPI на hotkeys
};

export type SnapiCoreAPI = typeof coreApi;
