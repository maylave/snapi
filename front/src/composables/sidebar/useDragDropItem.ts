import { onLongPress } from '@vueuse/core'
import { ref, type Ref } from 'vue'

interface UseLongPressReturn {
  elementRef: Ref<HTMLElement | null>
  isPressed: Ref<boolean>
  handlers: {
    onPointerdown: () => void
    onPointerup: () => void
    onPointerleave: () => void
    onPointercancel: () => void
  }
}

export function useLongPress(
  callback: (e: PointerEvent | MouseEvent | TouchEvent) => void,
  delay = 500,
): UseLongPressReturn {
  const elementRef = ref<HTMLElement | null>(null)
  const isPressed = ref(false)

  onLongPress(
    elementRef,
    (e) => {
      isPressed.value = false
      callback(e)
    },
    {
      delay,
      // Убрали modifiers: { prevent: true, stop: true }, чтобы не блокировать Drag & Drop
    },
  )

  const startPress = () => {
    isPressed.value = true
  }
  const endPress = () => {
    isPressed.value = false
  }

  return {
    elementRef,
    isPressed,
    handlers: {
      onPointerdown: startPress,
      onPointerup: endPress,
      onPointerleave: endPress,
      onPointercancel: endPress,
    },
  }
}
