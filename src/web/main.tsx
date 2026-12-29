import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { loadPictures } from './food.tsx'
import { store } from './store.ts'
import './styles.css'

// Entwurf: läuft komplett auf dem Gerät. Aufgabe 2.4 nimmt hier den Server
store.backend = (await import('./demo.ts')).fillDemo(store)
void loadPictures().catch(console.error)
createRoot(document.getElementById('root')!).render(<App />)
