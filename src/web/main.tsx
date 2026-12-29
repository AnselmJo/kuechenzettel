import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { loadPictures } from './food.tsx'
import { store } from './store.ts'
import './styles.css'

// Beim Ansehen im WLAN fehlt das HTTPS, und ohne gibt der Browser kein randomUUID her
crypto.randomUUID ??= () => '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0]! & (15 >> (Number(c) / 4)))).toString(16)) as ReturnType<Crypto['randomUUID']>

// Entwurf: läuft komplett auf dem Gerät. Aufgabe 2.4 nimmt hier den Server
store.backend = (await import('./demo.ts')).fillDemo(store)
void loadPictures().catch(console.error)
createRoot(document.getElementById('root')!).render(<App />)
