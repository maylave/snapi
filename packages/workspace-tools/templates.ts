import { invoke, isTauri } from "@tauri-apps/api/core";

const prefix = "snapi.workspace-template.";
export async function listTemplates(): Promise<string[]> {
  if (isTauri()) return invoke<string[]>("list_workspace_templates");
  return Object.keys(localStorage).filter(key => key.startsWith(prefix))
    .map(key => key.slice(prefix.length)).sort();
}

export async function readTemplate(name: string): Promise<string> {
  if (isTauri()) return invoke<string>("workspace_template", {name});
  const source = localStorage.getItem(prefix + name);
  if (source === null) throw Error("Шаблон не найден");
  return source;
}

export async function saveTemplate(name: string, source: string) {
  if (!name.trim()) throw Error("Введите имя шаблона");
  if (isTauri()) await invoke("workspace_template", {name, source});
  else localStorage.setItem(prefix + name, source);
}
