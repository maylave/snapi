import './assets/main.css'
import './assets/globals.css'
import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { useThemeStore } from '@/stores/theme'
import App from './App.vue'
import router from './router'

const app = createApp(App)

app.use(createPinia())
const theme = useThemeStore()
theme.resetTheme()
theme.setVar('--color-accent', '#f43f5e') // акцент везде
theme.setVars({
	'--menu-radius': '0.5rem',
	'--menu-width': '18rem',
	'--menu-bg': '#111827' // фон только у меню
})
theme.setVars({
	'--input-bg': 'rgba(30, 10, 60, 0.6)',
	'--input-radius': '2rem',
	'--input-blur': '20px',
	'--input-max-height': '240px'
})
// theme.setVars({ '--input-glow': '#ff4d8d', '--input-glow-2': '#4ea8ff' })
// theme.setVars({
// 	'--header-glass-bg-focus': 'rgba(90, 20, 81, 0.7)',
// 	'--header-search-width-open': '32rem',
// 	'--header-anim': '200ms',
// 	'--header-glass-bg': 'rgba(33, 234, 187, 0.6)'
// })
app.use(router)

app.mount('#app')
