import hljs from 'highlight.js'

// Карта соответствия: Язык от highlight.js -> Расширение и MIME-тип
const languageMap: Record<string, { ext: string; mime: string }> = {
  xml: { ext: 'html', mime: 'text/html' }, // highlight.js называет HTML "xml"
  html: { ext: 'html', mime: 'text/html' },
  javascript: { ext: 'js', mime: 'application/javascript' },
  typescript: { ext: 'ts', mime: 'application/typescript' },
  python: { ext: 'py', mime: 'text/x-python' },
  css: { ext: 'css', mime: 'text/css' },
  php: { ext: 'php', mime: 'application/x-httpd-php' },
  cpp: { ext: 'cpp', mime: 'text/x-c++src' },
  c: { ext: 'c', mime: 'text/x-csrc' },
  bash: { ext: 'sh', mime: 'application/x-sh' },
  sql: { ext: 'sql', mime: 'application/sql' },
  json: { ext: 'json', mime: 'application/json' },
  java: { ext: 'java', mime: 'text/x-java' },
  csharp: { ext: 'cs', mime: 'text/x-csharp' },
  ruby: { ext: 'rb', mime: 'text/x-ruby' },
  go: { ext: 'go', mime: 'text/x-go' },
  rust: { ext: 'rs', mime: 'text/rust' },
}

export function useCodeConverter() {
  const detectFileType = (text: string): { ext: string; mime: string } | null => {
    const t = text.trim()
    if (!t) return null

    // 1. Специфичная проверка для Vue (так как highlight.js распознает его как xml/html)
    if (t.includes('<script') && t.includes('<template')) {
      return { ext: 'vue', mime: 'text/plain' }
    }

    // 2. Используем магию highlight.js для автоматического определения
    // highlightAuto вернет объект с полем .language, если уверен в результате
    const result = hljs.highlightAuto(t)

    // Проверяем, удалось ли определить язык и есть ли он в нашем словаре
    if (result.language && languageMap[result.language]) {
      // Дополнительная защита: конвертируем в код только если текста больше 2-3 слов
      // (чтобы случайное слово "SELECT" не превратилось в .sql файл)
      if (t.split(/\s+/).length > 3 || t.includes('\n')) {
        return languageMap[result.language]
      }
    }

    // 3. Фолбэк для длинного обычного текста (логов, статей)
    const isLongText = t.split('\n').length > 10 || t.length > 500
    if (isLongText) {
      return { ext: 'txt', mime: 'text/plain' }
    }

    // Это простое короткое сообщение, не конвертируем
    return null
  }

  const textToFile = (text: string): File | null => {
    const fileType = detectFileType(text)
    if (!fileType) return null

    const blob = new Blob([text], { type: fileType.mime })
    const fileName = `snippet_${Date.now()}.${fileType.ext}`

    return new File([blob], fileName, { type: fileType.mime })
  }

  return { textToFile }
}
