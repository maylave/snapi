import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

export type PanelType = 'leftbar' | 'rightInfo'

interface PanelConfig {
  defaultWidth: number
  minWidth?: number
  maxWidth?: number
}

const PANEL_CONFIGS: Record<PanelType, PanelConfig> = {
  leftbar: { defaultWidth: 280 },
  rightInfo: { defaultWidth: 320 },
}

export const useLayoutStore = defineStore('layout', () => {
  const activePanel = ref<Exclude<PanelType, 'rightInfo'> | null>('leftbar')

  const rightInfoOpen = ref(false)

  const panelWidths = ref<Record<PanelType, number>>({
    leftbar: PANEL_CONFIGS.leftbar.defaultWidth,
    rightInfo: PANEL_CONFIGS.rightInfo.defaultWidth,
  })

  const isLeftbarCollapsed = computed(() => activePanel.value !== 'leftbar')

  const isRightInfoOpen = computed(() => rightInfoOpen.value)

  const isLeftbarVisible = computed(() => !isLeftbarCollapsed.value)

  const getPanelWidth = (panel: PanelType) => {
    let isOpen = false

    if (panel === 'rightInfo') isOpen = rightInfoOpen.value
    else isOpen = activePanel.value === panel

    return isOpen ? panelWidths.value[panel] : 0
  }

  const openPanel = (panel: PanelType) => {
    if (panel === 'rightInfo') {
      // При открытии правой ЗАКРЫВАЕМ левую
      activePanel.value = null
      rightInfoOpen.value = true
    } else {
      // При открытии левой ЗАКРЫВАЕМ правую
      rightInfoOpen.value = false
      activePanel.value = panel
    }
  }

  const closePanel = (panel?: PanelType) => {
    if (!panel) {
      activePanel.value = null
      rightInfoOpen.value = false
      return
    }

    if (panel === 'rightInfo') rightInfoOpen.value = false
    else if (activePanel.value === panel) activePanel.value = null
  }

  const togglePanel = (panel: PanelType) => {
    const isOpen = panel === 'rightInfo' ? rightInfoOpen.value : activePanel.value === panel

    isOpen ? closePanel(panel) : openPanel(panel)
  }

  const focusLeftbar = () => {
    rightInfoOpen.value = false
    activePanel.value = 'leftbar'
  }

  const toggleRightInfo = () => togglePanel('rightInfo')

  const handleLeftbarToggle = (collapsed: boolean) => {
    if (collapsed) {
      activePanel.value = null
    } else {
      rightInfoOpen.value = false
      activePanel.value = 'leftbar'
    }
  }

  const setPanelWidth = (panel: PanelType, width: number) => {
    const config = PANEL_CONFIGS[panel]
    panelWidths.value[panel] = Math.min(
      Math.max(width, config.minWidth ?? 0),
      config.maxWidth ?? Infinity,
    )
  }

  return {
    activePanel,
    rightInfoOpen,
    panelWidths,
    isLeftbarCollapsed,
    isRightInfoOpen,
    isLeftbarVisible,
    getPanelWidth,
    openPanel,
    closePanel,
    togglePanel,
    setPanelWidth,
    focusLeftbar,
    toggleRightInfo,
    handleLeftbarToggle,
  }
})
