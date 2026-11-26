// @snapi {"id":"today-js","name":"Сегодня","version":"1.0.0","desc":"Alt+D вставляет текущую дату","shortcut":{"key":"d"}}
export default function today() {
  return new Date().toLocaleDateString('ru-RU')
}
