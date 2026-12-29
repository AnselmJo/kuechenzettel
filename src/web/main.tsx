import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { fillDemo } from './demo.ts'
import { store } from './store.ts'
import './styles.css'

// Entwurf: läuft komplett auf dem Gerät. Aufgabe 1.2 tauscht fillDemo gegen den Server.
store.backend = fillDemo(store)
createRoot(document.getElementById('root')!).render(<App />)
