import { createApp } from 'vue'
import App from './App.vue'
import './style.css'
fetch(import.meta.env.BASE_URL + 'forge.json')
  .then((r) => {
    if (!r.ok) throw new Error('forge.json HTTP ' + r.status)
    return r.json()
  })
  .then((data) => createApp(App, { data }).mount('#app'))
  .catch((e) => {
    document.querySelector('#app')!.textContent = '加载失败 ' + e.message
  })
