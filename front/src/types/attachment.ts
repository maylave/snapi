export interface FileAttachment {
  id: string
  kind: 'file'
  file: File
  previewUrl: string | null
}

export interface AudioAttachment {
  id: string
  kind: 'audio'
  file: File
  duration?: number // в секундах, если известна
}

export interface ColorAttachment {
  id: string
  kind: 'color'
  value: string // hex/rgb
  label?: string
}

export type Attachment = FileAttachment | AudioAttachment | ColorAttachment

export function formatSize(bytes: number) {
  return bytes < 1024 * 1024
    ? `${(bytes / 1024).toFixed(1)} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function extensionOf(name: string) {
  const parts = name.split('.')
  return parts.length > 1 ? parts.pop()!.toUpperCase() : 'FILE'
}

export function formatDuration(seconds?: number) {
  if (!seconds || !Number.isFinite(seconds)) return '--:--'
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}
