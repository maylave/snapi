// src/services/plugins/ComponentRegistry.ts
import { reactive, shallowRef, type Component } from "vue";

export interface RegistryItem {
  id: string; // Добавлено поле id для соответствия
  component: Component;
  options?: Record<string, any>;
}

class ComponentRegistry {
  // Структура: { zone: { id: RegistryItem } }
  private registry = reactive<Record<string, Record<string, RegistryItem>>>({});

  register(
    zone: string,
    // Мы ожидаем объект, похожий на RegistryEntry из inputAPI
    entry: { id: string; component: Component; options?: Record<string, any> },
  ) {
    if (!this.registry[zone]) {
      this.registry[zone] = {};
    }

    // Создаем RegistryItem и сохраняем
    const item: RegistryItem = {
      id: entry.id,
      component: shallowRef(entry.component).value,
      options: entry.options,
    };

    this.registry[zone][entry.id] = item;
    console.log(`[Registry] В зону '${zone}' добавлен: '${entry.id}'`);
  }

  unregister(zone: string, id: string) {
    if (this.registry[zone] && this.registry[zone][id]) {
      delete this.registry[zone][id];
      console.log(`[Registry] Из зоны '${zone}' удален: '${id}'`);
    }
  }

  get(zone: string, id: string): RegistryItem | undefined {
    return this.registry[zone]?.[id];
  }

  // 🌟 НОВЫЙ МЕТОД getAll 🌟
  getAll(zone: string): RegistryItem[] {
    const zoneItems = this.registry[zone];
    if (!zoneItems) return [];
    return Object.values(zoneItems);
  }
}

export const pluginRegistry = new ComponentRegistry();
