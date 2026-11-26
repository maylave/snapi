import { runScript } from './scriptPackage'
import { ref } from 'vue'
import { coreApi } from './api'

export interface PluginPackage {
  apiVersion: 1 | 2
  code?: string
  id: string
  name: string
  version: string
  author: string
  desc: string
  shortcut: { key: string; text: string }
}

type State = 'available' | 'active' | 'disabled'
interface Entry extends PluginPackage {
  state: State
}

const storageKey = 'snapi.plugin-catalog.v1'
export const catalog = ref<Entry[]>([])

export function parsePackage(value: unknown): PluginPackage {
  if (!value || typeof value !== 'object') throw new Error('Ожидается JSON-объект')
  const data = value as Partial<PluginPackage>
  if (data.apiVersion !== 1 && data.apiVersion !== 2) throw new Error('Поддерживаются apiVersion 1 и 2')
  if (typeof data.id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(data.id)) {
    throw new Error('Для id используйте строчные латинские буквы, цифры и дефис')
  }
  if (typeof data.name !== 'string' || !data.name.trim() || typeof data.version !== 'string' || !data.version.trim()) {
    throw new Error('Укажите название и версию')
  }
  const command = data.shortcut
  if (typeof command?.key !== 'string' || !/^[a-z]$/i.test(command.key) || (data.apiVersion === 1 && (typeof command.text !== 'string' || !command.text.trim()))) {
    throw new Error('В shortcut укажите букву key и текст text для вставки')
  }
  if (data.apiVersion === 2 && (typeof data.code !== 'string' || !data.code.trim())) throw new Error('Отсутствует модуль плагина')
  return {
    apiVersion: data.apiVersion, code: data.apiVersion === 2 ? data.code : undefined, id: data.id, name: data.name.trim(), version: data.version,
    author: typeof data.author === 'string' ? data.author : '',
    desc: typeof data.desc === 'string' ? data.desc : '',
    shortcut: { key: command.key.toLowerCase(), text: command.text ?? '' }
  }
}

function applyCatalog(entries: Entry[]) {
  for (const plugin of catalog.value) coreApi.hotkeys.unregister('package.' + plugin.id)
  catalog.value = entries
  for (const plugin of entries) {
    if (plugin.state !== 'active') continue
    coreApi.hotkeys.register({
      action: 'package.' + plugin.id, label: plugin.name, key: plugin.shortcut.key, alt: true,
      callback: async () => {
        try {
          const text = plugin.code ? await runScript(plugin.code) : plugin.shortcut.text
          if (catalog.value.includes(plugin) && plugin.state === 'active') coreApi.input.insertText(text)
        } catch (error) {
          console.error(plugin.name, error)
        }
      }
    })
  }
}

export function restoreCatalog() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '[]')
    const entries: Entry[] = []
    for (const item of saved) {
      if (['available', 'disabled', 'active'].includes(item?.state)) {
        entries.push({ ...parsePackage(item), state: item.state })
      }
    }
    applyCatalog(entries)
  } catch (error) {
    console.warn('Ошибка чтения каталога Snapi', error)
  }
}

function saveCatalog(entries: Entry[]) {
  localStorage.setItem(storageKey, JSON.stringify(entries))
  applyCatalog(entries)
}

export function importPackage(value: unknown) {
  const plugin = parsePackage(value)
  const entries = catalog.value.filter(item => item.id !== plugin.id)
  saveCatalog([...entries, { ...plugin, state: 'available' }])
}

export function setPluginState(id: string, state: State) {
  saveCatalog(catalog.value.map(item => item.id === id ? { ...item, state } : item))
}
