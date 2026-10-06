// stores/theme.ts
import { defineStore } from 'pinia'

export const useThemeStore = defineStore('theme', {
  state: () => ({
    mode: (localStorage.getItem('theme:mode') as 'light' | 'dark' | 'system') || 'system',
    font: (localStorage.getItem('theme:font') as string) || 'inter',
    glass: localStorage.getItem('theme:glass') !== 'off', // true по умолчанию
  }),
  actions: {
    setGlass(enabled: boolean) {
      this.glass = enabled
      localStorage.setItem('theme:glass', enabled ? 'on' : 'off')
      document.documentElement.classList.toggle('no-glass', !enabled)
    },
    apply() {
      document.documentElement.classList.toggle('no-glass', !this.glass)
      // + твоя текущая логика для dark/font
    },
  },
})
