import type { MenuConfigFactory } from '@/types/contextMenu'
import type { Chat, Message } from '@/types/message'
import {
  ArrowRightCircle,
  Copy,
  FolderPlus,
  MessageSquarePlus,
  Pencil,
  Reply,
  Trash2,
} from 'lucide-vue-next'

export const messageMenuConfig: MenuConfigFactory<Message> = (message, actions) => [
  { label: 'Копировать', icon: Copy, onClick: () => actions.onCopy?.() },
  { label: 'Ответить', icon: Reply, onClick: () => actions.onReply?.(message.id) },
  { label: 'Удалить', icon: Trash2, onClick: () => actions.onDelete?.(message.id) },
]

export const chatMenuConfig: MenuConfigFactory<Chat> = (chat, actions) => [
  { label: 'Переименовать', icon: Pencil, onClick: () => actions.onRename?.(chat.id) },
  { label: 'Переместить в...', icon: ArrowRightCircle, onClick: () => actions.onMove?.(chat.id) },
  { label: 'Удалить чат', icon: Trash2, onClick: () => actions.onDelete?.(chat.id) },
]

export const folderMenuConfig: MenuConfigFactory<{ id: string | number }> = (folder, actions) => [
  { label: 'Переименовать', icon: Pencil, onClick: () => actions.onRename?.(folder.id) },
  {
    label: 'Новая подпапка',
    icon: FolderPlus,
    onClick: () => actions.onCreateSubfolder?.(folder.id),
  },
  {
    label: 'Новый чат здесь',
    icon: MessageSquarePlus,
    onClick: () => actions.onAddChat?.(folder.id),
  },
  { label: '', onClick: () => {} }, // ← без icon, будет undefined
  {
    label: 'Удалить папку',
    icon: Trash2,
    danger: true,
    onClick: () => actions.onDelete?.(folder.id),
  },
]

export const contextMenuConfigs = {
  message: messageMenuConfig,
  chat: chatMenuConfig,
  folder: folderMenuConfig,
} as const

export type MenuType = keyof typeof contextMenuConfigs
