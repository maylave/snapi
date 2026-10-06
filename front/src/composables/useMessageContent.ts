import { computed, type Ref } from 'vue'
import { HEX_COLOR_REGEX, useMessageColors } from './useMessageColors'
import { TAG_REGEX, useMessageTags } from './useMessageTags'

// ✅ Чистая функция для поиска цветов в ЛЮБОЙ строке
export function extractColorsFromText(text: string): string[] {
  if (!text) return []
  const matches = text.match(/#[0-9A-Fa-f]{6}\b/g)
  return matches ? [...new Set(matches.map((c) => c.toLowerCase()))] : []
}

export function useMessageContent(text: Ref<string | undefined>) {
  const { detectedTags, priorityTag } = useMessageTags(text)
  const { detectedColors } = useMessageColors(text)

  const cleanText = computed(() => {
    if (!text.value) return ''
    let result = text.value
    result = result.replace(new RegExp(TAG_REGEX.source, TAG_REGEX.flags), '')
    result = result.replace(new RegExp(HEX_COLOR_REGEX.source, HEX_COLOR_REGEX.flags), '')
    return result.replace(/\s+/g, ' ').trim()
  })

  return { detectedTags, priorityTag, detectedColors, cleanText }
}

// ✅ Для файлов — та же логика, но через чистую функцию
export function useFileContent(content: Ref<string | undefined>) {
  const { detectedTags, priorityTag } = useMessageTags(content)
  const { detectedColors } = useMessageColors(content)

  const cleanContent = computed(() => {
    if (!content.value) return ''
    let result = content.value
    result = result.replace(new RegExp(TAG_REGEX.source, TAG_REGEX.flags), '')
    result = result.replace(new RegExp(HEX_COLOR_REGEX.source, HEX_COLOR_REGEX.flags), '')
    return result.replace(/\s+/g, ' ').trim()
  })

  return { detectedTags, priorityTag, detectedColors, cleanContent }
}
