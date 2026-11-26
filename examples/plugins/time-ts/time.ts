// @snapi {"id":"time-ts","name":"Текущее время","version":"1.0.0","desc":"Alt+T вставляет время","shortcut":{"key":"t"}}
export default function currentTime(): string {
  const now: Date = new Date()
  return now.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
}
