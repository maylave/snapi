export const mcpSettings = [
  {
    id: "server",
    group: "Локальный сервер MCP",
    label: "Включить MCP",
    description: "Клиенты с токеном смогут переключать профили, отправлять файлы, читать, изменять и удалять папки, чаты и заметки во всех профилях."
  },
  {
    id: "url",
    group: "Подключение MCP",
    label: "Адрес сервера",
    description: "URL для подключения по Streamable HTTP"
  },
  {
    id: "token",
    group: "Подключение MCP",
    label: "Токен доступа",
    description: "Авторизация Bearer и конфигурация JSON"
  }
] as const

export type McpSetting = typeof mcpSettings[number]
