import { startApp } from './app.js'

startApp().catch(err => {
	console.error('[App] Критическая ошибка при старте:', err)
})
