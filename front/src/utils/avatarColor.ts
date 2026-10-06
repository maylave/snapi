export function getAvatarColor(title: string): string {
  if (!title) return 'from-slate-400 to-slate-500' // Фолбэк для пустых строк

  // Заранее прописываем полные названия классов, чтобы Tailwind их увидел
  const gradients = [
    'from-violet-500/50 to-fuchsia-500/50',
    'from-cyan-400/50 to-blue-500/50',
    'from-emerald-400/50 to-teal-500/50',
    'from-rose-400/50 to-red-500/50',
    'from-amber-400/50 to-orange-500/50',
    'from-sky-400/50 to-indigo-500/50',
    'from-fuchsia-500/50 to-pink-500/50',
  ]

  // Считаем простой хэш от строки, чтобы для одного и того же имени
  // всегда выдавался один и тот же цвет
  let hash = 0
  for (let i = 0; i < title.length; i++) {
    hash = title.charCodeAt(i) + ((hash << 5) - hash)
  }

  // Берем по модулю длины массива (чтобы не выйти за пределы)
  const index = Math.abs(hash) % gradients.length

  return gradients[index] || 'from-slate-400 to-slate-500' // Фолбэк на случай, если что-то пошло не так
}

export default getAvatarColor
