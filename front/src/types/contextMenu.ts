import type { Component } from 'vue'

export interface MenuItem {
  label: string
  icon?: Component
  onClick: () => void
  danger?: boolean
}

export type MenuConfigFactory<T = any> = (
  target: T,
  actions: Record<string, (...args: any[]) => void>,
) => MenuItem[]
