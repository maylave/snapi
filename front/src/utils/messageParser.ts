// src/utils/messageParser.ts

// Типы блоков, которые могут быть сгенерированы из текста
export type CommandBlockType = 'text' | 'note' | 'list' | 'todo'

export interface ParsedMessage {
  type: CommandBlockType
  content: string
}

// Правила поиска команд. Добавляйте сюда новые фичи!
const COMMAND_RULES = [
  { type: 'note', pattern: /^(?:\/note|!заметка)\s+(.+)/is },
  { type: 'list', pattern: /^(?:\/list|!список)\s+(.+)/is },
  { type: 'todo', pattern: /^(?:\/todo|!задачи)\s+(.+)/is },
] as const

export function parseMessageCommand(rawText: string): ParsedMessage {
  const text = rawText.trim()
  if (!text) return { type: 'text', content: '' }

  for (const rule of COMMAND_RULES) {
    const match = text.match(rule.pattern)
    if (match) {
      return {
        type: rule.type as CommandBlockType,
        content: match[1].trim(),
      }
    }
  }

  // Если команд нет — это обычный текст
  return { type: 'text', content: text }
}
