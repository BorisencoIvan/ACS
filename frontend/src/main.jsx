import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if (import.meta.env.PROD && ['http:', 'https:'].includes(window.location.protocol) && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/offline-worker.js').catch((error) => {
    console.warn('Не удалось сохранить веб-интерфейс для работы офлайн.', error)
  })
}
