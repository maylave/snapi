import { availableBackgrounds } from '@/config/chatBackgrounds'
import type { ChatBackground } from '@/types/message'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

// Простая обертка над IndexedDB для хранения больших файлов (Blobs)
const DB_NAME = 'chat_backgrounds_db'
const STORE_NAME = 'images'
const DB_VERSION = 1

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME)
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function saveImageToDB(id: string, file: File): Promise<void> {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).put(file, id)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

async function getImageFromDB(id: string): Promise<File | undefined> {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly')
    const req = tx.objectStore(STORE_NAME).get(id)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export const useChatBackgroundStore = defineStore('chatBackground', () => {
  const currentBackground = ref<ChatBackground>(
    availableBackgrounds[0] ?? {
      id: 'default',
      name: 'По умолчанию',
      type: 'solid',
      value: '#0f172a',
    },
  )

  const customBackgrounds = ref<ChatBackground[]>([])
  const isMenuOpen = ref(false)
  const isLoading = ref(false) // Флаг загрузки из БД

  const allBackgrounds = computed(() => [...availableBackgrounds, ...customBackgrounds.value])

  const isCurrent = (bg: ChatBackground) => currentBackground.value.id === bg.id

  const selectBackground = async (bg: ChatBackground) => {
    currentBackground.value = bg
    isMenuOpen.value = false

    // Сохраняем только ID текущего фона
    try {
      localStorage.setItem('chat-background-id', bg.id)
    } catch {
      /* ignore */
    }
  }

  // ✅ Принимает FILE, а не URL. Сохраняет оригинал в IndexedDB.
  const addCustomBackground = async (file: File, name?: string) => {
    const id = 'custom-' + Date.now()

    // Создаем временную ссылку для мгновенного отображения
    const tempUrl = URL.createObjectURL(file)

    const bg: ChatBackground = {
      id,
      name: name ?? file.name,
      type: 'image',
      value: tempUrl, // Пока используем Blob URL
      preview: `url(${tempUrl}) center/cover`,
    }

    customBackgrounds.value.push(bg)
    currentBackground.value = bg
    isMenuOpen.value = false

    // Асинхронно сохраняем оригинал файла в БД
    try {
      await saveImageToDB(id, file)
      // После сохранения обновляем метаданные в LS (если нужно)
      syncCustomBackgroundsMeta()
    } catch (e) {
      console.error('Ошибка сохранения фона:', e)
    }
  }

  const removeCustomBackground = async (id: string) => {
    // Освобождаем память от Blob URL
    const bgToRemove = customBackgrounds.value.find((b) => b.id === id)
    if (bgToRemove && bgToRemove.value.startsWith('blob:')) {
      URL.revokeObjectURL(bgToRemove.value)
    }

    customBackgrounds.value = customBackgrounds.value.filter((bg) => bg.id !== id)

    // Удаляем из БД
    try {
      const db = await openDB()
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).delete(id)
    } catch {}

    if (currentBackground.value.id === id) {
      currentBackground.value = availableBackgrounds[0]
    }
    syncCustomBackgroundsMeta()
  }

  const setBackgroundImage = (fileOrUrl: File | string, name?: string) => {
    if (typeof fileOrUrl === 'string') {
      // Если передали строку (например, из конфига), работаем как раньше
      addCustomBackgroundFromString(fileOrUrl, name)
    } else {
      // Если передали файл — сохраняем без потерь
      addCustomBackground(fileOrUrl, name)
    }
  }

  // Вспомогательный метод для строк (legacy)
  const addCustomBackgroundFromString = (url: string, name?: string) => {
    const bg: ChatBackground = {
      id: 'custom-str-' + Date.now(),
      name: name ?? 'Моё фото',
      type: 'image',
      value: url,
      preview: `url(${url}) center/cover`,
    }
    customBackgrounds.value.push(bg)
    currentBackground.value = bg
    isMenuOpen.value = false
  }

  const toggleMenu = () => {
    isMenuOpen.value = !isMenuOpen.value
  }
  const closeMenu = () => {
    isMenuOpen.value = false
  }

  const backgroundStyle = computed(() => {
    const bg = currentBackground.value
    if (bg.type === 'solid') return { backgroundColor: bg.value }
    if (bg.type === 'gradient') return { background: bg.value }

    if (bg.type === 'pattern') {
      return {
        background: `#051424`,
        backgroundImage: bg.value,
        backgroundSize: bg.id === 'pattern-dots' ? '20px 20px' : '40px 40px',
      }
    }

    if (bg.type === 'image') {
      return {
        backgroundImage: `url(${bg.value})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat',
        // ✅ Ключевые свойства для четкости
        imageRendering: '-webkit-optimize-contrast',
        willChange: 'transform',
      }
    }
    return {}
  })

  // Сохраняем в LS только список ID кастомных фонов (метаданные), но не сами картинки
  const syncCustomBackgroundsMeta = () => {
    try {
      const meta = customBackgrounds.value.map(({ id, name, type }) => ({ id, name, type }))
      localStorage.setItem('chat-custom-backgrounds-meta', JSON.stringify(meta))
      localStorage.setItem('chat-background-id', currentBackground.value.id)
    } catch (e) {
      console.warn('LocalStorage error:', e)
    }
  }

  const loadSaved = async () => {
    isLoading.value = true
    try {
      // 1. Загружаем метаданные
      const savedMeta = localStorage.getItem('chat-custom-backgrounds-meta')
      let metaList: Array<{ id: string; name: string; type: string }> = []
      if (savedMeta) metaList = JSON.parse(savedMeta)

      // 2. Восстанавливаем объекты фонов из IndexedDB
      for (const meta of metaList) {
        const file = await getImageFromDB(meta.id)
        if (file) {
          const url = URL.createObjectURL(file)
          customBackgrounds.value.push({
            id: meta.id,
            name: meta.name,
            type: 'image',
            value: url,
            preview: `url(${url}) center/cover`,
          })
        }
      }

      // 3. Выбираем сохраненный фон
      const savedBgId = localStorage.getItem('chat-background-id')
      if (savedBgId) {
        const found = allBackgrounds.value.find((bg) => bg.id === savedBgId)
        if (found) currentBackground.value = found
      }
    } catch (e) {
      console.error('Failed to load backgrounds:', e)
    } finally {
      isLoading.value = false
    }
  }

  return {
    currentBackground,
    customBackgrounds,
    isMenuOpen,
    allBackgrounds,
    backgroundStyle,
    isCurrent,
    selectBackground,
    addCustomBackground,
    removeCustomBackground,
    setBackgroundImage,
    toggleMenu,
    closeMenu,
    loadSaved,
    isLoading,
  }
})
