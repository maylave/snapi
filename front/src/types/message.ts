// types/message.ts
import type { Component } from 'vue'

export type FileKind = 'image' | 'svg' | 'document' | 'video' | 'audio' | 'other'

export type MessageBlockType =
  | 'text'
  | 'code'
  | 'file'
  | 'image'
  | 'quote'
  | 'audio'
  | 'link'
  | 'note'
  | 'list'
  | 'todo'

interface BaseBlock {
  id: string
}

export interface TextBlock extends BaseBlock {
  type: 'text'
  content: string
}

export interface AudioBlock extends BaseBlock {
  type: 'audio'
  fileUrl: string
  fileName?: string
  fileSize?: string
  duration?: number
}

export interface CodeBlock extends BaseBlock {
  type: 'code'
  fileName: string
  fileSize?: string
  fileUrl?: string
  textContent: string
  language?: string
  fileColors?: string[]
}

export interface FileBlock extends BaseBlock {
  type: 'file'
  fileName: string
  fileSize?: string
  fileUrl?: string
  fileKind: FileKind
}

export interface ImageBlock {
  id: string
  type: 'image'
  fileName?: string
  fileSize?: string
  fileUrl: string
}

export interface QuoteBlock extends BaseBlock {
  type: 'quote'
  content: string
}

export interface LinkBlock extends BaseBlock {
  type: 'link'
  url: string
  title?: string
}

export interface NoteBlock extends BaseBlock {
  type: 'note'
  content: string
}

// ✅ ДОБАВЛЕНЫ ИНТЕРФЕЙСЫ
export interface ListBlock extends BaseBlock {
  type: 'list'
  content: string
}

export interface TodoBlock extends BaseBlock {
  type: 'todo'
  content: string
}

export type MessageBlock =
  | TextBlock
  | CodeBlock
  | FileBlock
  | ImageBlock
  | QuoteBlock
  | LinkBlock
  | AudioBlock
  | NoteBlock
  | ListBlock // ✅ ДОБАВЛЕНО
  | TodoBlock // ✅ ДОБАВЛЕНО

export interface Message {
  id: number
  timestamp: Date
  text?: string
  fileName?: string
  fileType?: FileKind
  fileSize?: string
  fileUrl?: string
  textContent?: string
  blocks?: MessageBlock[]
  senderId?: string
  chatId?: string
  labels?: string[]
}

export type TagType = 'important' | 'favorite' | 'todo' | 'idea' | 'reminder'

export interface TagRule {
  type: TagType
  keywords: string[]
  label: string
  icon: Component
  priority: number
  bubbleClass: string
  badgeClass: string
}

export interface TagMatch extends TagRule {
  raw: string
}

export interface ChatBackground {
  id: string
  name: string
  type: 'solid' | 'gradient' | 'pattern' | 'image'
  value: string
  preview?: string
}

export interface Chat {
  id: string
  title: string
  lastMessage?: string
  avatar?: string
}
