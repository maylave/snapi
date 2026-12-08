import {parsePalette,type ThemePalette} from "./themePalette";
import { shallowRef } from "vue";

export interface PackSetting {key:string;label:string;type?:"number"|"text"|"boolean";default:number|string|boolean}
export interface PackNotification { id: string; label: string }
export interface Pack { notifications?: PackNotification[]; storageScope?: "device" | "synced"; theme?:ThemePalette; capability?:string; fullscreen?:boolean; settings?:PackSetting[]; apiVersion: 1; id: string; name: string; sidebar?: string; keywords?: string[]; dependencies?: string[]; description?: string; source: string }
interface State { flags?: Record<string,boolean>; preferences?: Record<string,string|number|boolean>; packs: (Pack & {enabled: boolean})[]; editor: boolean; views: Record<string,string> }
const key = "snapi.plugin-library.v1";
export function parsePack(value: unknown): Pack {
  const p = value as Partial<Pack> | null;
  const theme=parsePalette(p?.theme);
  if (p?.apiVersion !== 1 || typeof p.id !== "string" || !/^[a-z][a-z0-9.-]{1,63}$/.test(p.id)
    || typeof p.name !== "string" || !p.name.trim() || !(typeof p.source === "string" && p.source.trim() || typeof p.capability==="string" && p.capability===p.id || theme))
    throw Error("Проверьте id, name, source и apiVersion пакета.");
  if(p.dependencies !== undefined && (!Array.isArray(p.dependencies)||!p.dependencies.every(d=>typeof d==="string"))) throw Error("Некорректные зависимости");
  if (p.sidebar !== undefined && typeof p.sidebar !== "string") throw Error("sidebar должен быть текстом");
  if (p.keywords !== undefined && (!Array.isArray(p.keywords) || !p.keywords.every(k=>typeof k==="string"))) throw Error("keywords должен быть списком слов");
  if(p.settings !== undefined && (!Array.isArray(p.settings) || !p.settings.every(s =>
    s && typeof s.key==="string" && /^[a-z][a-z0-9_-]*$/i.test(s.key) && typeof s.label==="string" &&
    (s.type==="number" ? typeof s.default==="number" && Number.isFinite(s.default) : s.type==="text" ? typeof s.default==="string" : (!s.type || s.type==="boolean") && typeof s.default==="boolean")
  ))) throw Error("Некорректные настройки пакета");
  const notifications = p.notifications;
  if (notifications !== undefined && (!Array.isArray(notifications) || notifications.length > 8 ||
      !notifications.every(item => item && typeof item.id === "string" && /^[a-z][a-z0-9_-]{0,31}$/.test(item.id) &&
        typeof item.label === "string" && item.label.trim() && item.label.length <= 60) ||
      new Set(notifications.map(item => item.id)).size !== notifications.length)) {
    throw Error("Проверьте типы уведомлений пакета.");
  }
  return {notifications,storageScope:p.storageScope==="device" || p.storageScope==="synced" ? p.storageScope : undefined,theme,capability:p.capability,fullscreen:p.fullscreen===true,settings:p.settings,sidebar:p.sidebar?.trim(), keywords:p.keywords, dependencies:p.dependencies, apiVersion: 1, id:p.id, name:p.name.trim(), description:typeof p.description === "string" ? p.description.trim() : "", source:p.source??""};
}
function read(): State {
  const raw = localStorage.getItem(key);
  if (!raw) return {editor:false, packs:[], views:{}};
  const data = JSON.parse(raw);
  return {flags:data.flags,preferences:data.preferences,editor:data.editor === true, views:data.views ?? {}, packs:data.packs.map((p: Pack & {enabled:boolean}) => ({...parsePack(p),enabled:p.enabled === true}))};
}
export const pluginState = shallowRef(read());
export function commitPlugins(patch: Partial<State>) {
  const next = {...pluginState.value,...patch};
  localStorage.setItem(key, JSON.stringify(next));
  pluginState.value = next;
}
export function installPack(raw: unknown) {
  const p = parsePack(raw);
  commitPlugins({packs:[...pluginState.value.packs.filter(item=>item.id !== p.id),{...p,enabled:true}]});
}
export function chooseView(chatId: string, id: string) {
  commitPlugins({views:{...pluginState.value.views,[chatId]:id}});
}
