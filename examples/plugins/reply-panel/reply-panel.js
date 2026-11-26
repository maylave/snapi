// @snapi {"id":"reply-panel","name":"Быстрые ответы","version":"1.0.0","author":"Snapi","desc":"Панель с готовыми ответами в меню «＋». Alt+R открывает панель.","shortcut":{"key":"r"},"buttons":["Поздороваться","Подтвердить","Перенести встречу"]}
export default function reply(button) {
  if (button === 'Поздороваться') return 'Здравствуйте! Спасибо, что написали.'
  if (button === 'Подтвердить') return 'Подтверждаю, всё в силе.'
  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 1)
  return 'Предлагаю перенести встречу на ' + tomorrow.toLocaleDateString('ru-RU') + '.'
}
