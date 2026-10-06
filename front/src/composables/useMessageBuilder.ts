// composables/useMessageBuilder.ts
import type {
  MessageBlock,
  TextBlock,
  CodeBlock,
  FileBlock,
  AudioBlock,
  ImageBlock, // ✅ Добавляем импорт типа
  FileKind,
} from '@/types/message'

export function resolveFileType(mimeType: string, fileName?: string): FileKind {
  // ✅ Улучшенная проверка: если mimeType пустой, пробуем угадать по имени файла
  if (!mimeType && fileName) {
    const ext = fileName.split('.').pop()?.toLowerCase()
    if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp'].includes(ext || '')) return 'image'
    if (['mp3', 'wav', 'ogg', 'm4a'].includes(ext || '')) return 'audio'
    if (['mp4', 'webm', 'mov'].includes(ext || '')) return 'video'
  }

  if (mimeType.startsWith('image/')) return 'image'
  if (mimeType.startsWith('video/')) return 'video'
  if (mimeType.startsWith('audio/')) return 'audio'
  if (mimeType.includes('pdf') || mimeType.includes('document') || mimeType.includes('word'))
    return 'document'

  return 'other'
}

export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B'
  return bytes < 1024 * 1024
    ? `${(bytes / 1024).toFixed(1)} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const isTextFileByName = (fileName: string) =>
  /\.(txt|md|json|csv|log|xml|html|css|js|ts|vue|cs)$/i.test(fileName)

interface PreparedFile {
  file: File
  fileType: FileKind
  fileSize: string
  fileUrl: string
  textContent?: string
}

export async function prepareFile(file: File): Promise<PreparedFile | null> {
  // ✅ Передаем имя файла для более точного определения типа
  const fileType = resolveFileType(file.type || '', file.name)
  const fileSize = formatFileSize(file.size)

  let fileUrl: string
  try {
    fileUrl = URL.createObjectURL(file)
  } catch (e) {
    console.error('prepareFile: не удалось создать object URL:', e)
    return null
  }

  const isText =
    fileType !== 'audio' &&
    fileType !== 'video' &&
    fileType !== 'image' && // ✅ Картинки точно не текстовые файлы
    (file.type.startsWith('text/') || isTextFileByName(file.name))

  let textContent: string | undefined
  if (isText && file.size < 1024 * 1024) {
    try {
      textContent = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result as string)
        reader.onerror = reject
        reader.readAsText(file, 'UTF-8')
      })
    } catch (e) {
      console.error('Ошибка чтения файла:', e)
    }
  }

  return { file, fileType, fileSize, fileUrl, textContent }
}

// ✅ ИСПРАВЛЕННАЯ ФУНКЦИЯ СБОРКИ БЛОКОВ
export function buildBlocksFromFiles(prepared: PreparedFile[], text?: string): MessageBlock[] {
  const blocks: MessageBlock[] = []

  if (text) {
    blocks.push({ id: crypto.randomUUID(), type: 'text', content: text } satisfies TextBlock)
  }

  for (const item of prepared) {
    const baseId = crypto.randomUUID()

    if (item.fileType === 'audio') {
      blocks.push({
        id: baseId,
        type: 'audio',
        fileUrl: item.fileUrl,
        fileName: item.file.name,
        fileSize: item.fileSize,
      } satisfies AudioBlock)
    }
    // ✅ ДОБАВЛЕНО: Явная ветка для изображений
    else if (item.fileType === 'image') {
      blocks.push({
        id: baseId,
        type: 'image', // Теперь тип будет 'image', а не 'file'
        fileName: item.file.name,
        fileUrl: item.fileUrl,

        fileSize: item.fileSize,
      } satisfies ImageBlock)
    } else if (item.textContent !== undefined) {
      blocks.push({
        id: baseId,
        type: 'code',
        fileName: item.file.name,
        fileSize: item.fileSize,
        fileUrl: item.fileUrl,
        textContent: item.textContent,
      } satisfies CodeBlock)
    } else {
      // Все остальные файлы (документы, архивы и т.д.)
      blocks.push({
        id: baseId,
        type: 'file',
        fileName: item.file.name,
        fileSize: item.fileSize,
        fileUrl: item.fileUrl,
        fileKind: item.fileType,
      } satisfies FileBlock)
    }
  }

  return blocks
}

export function collectBlobUrls(blocks?: any[], fileUrl?: string): string[] {
  const urls: string[] = []
  if (fileUrl?.startsWith('blob:')) urls.push(fileUrl)
  if (blocks) {
    for (const block of blocks) {
      if ('fileUrl' in block && block.fileUrl?.startsWith('blob:')) urls.push(block.fileUrl)
    }
  }
  return urls
}
