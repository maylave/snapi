import { ref } from 'vue'

export type DraggedItem =
  | { type: 'chat'; id: string; sourceFolderId: string | null }
  | { type: 'folder'; id: string }

const draggedItem = ref<DraggedItem | null>(null)

export function useDragDrop() {
  const onDragStart = (e: DragEvent, item: DraggedItem) => {
    draggedItem.value = item
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move'
      e.dataTransfer.setData('text/plain', item.id)
    }
  }

  const onDragOver = (e: DragEvent) => {
    e.preventDefault()
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'move'
    }
  }

  const onDragEnd = () => {
    draggedItem.value = null
  }

  return {
    draggedItem,
    onDragStart,
    onDragOver,
    onDragEnd,
  }
}
