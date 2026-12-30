import { createRoot } from 'react-dom/client'
import { loadPictures } from './food.tsx'
import { watchInstall } from './install.ts'
import { watchKeyboard } from './keyboard.ts'
import { Mishap } from './Mishap.tsx'
import { Start } from './Start.tsx'
import { store } from './store.ts'
import './styles.css'

// Beim Ansehen im WLAN fehlt das HTTPS, und ohne gibt der Browser kein randomUUID her
crypto.randomUUID ??= () => '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0]! & (15 >> (Number(c) / 4)))).toString(16)) as ReturnType<Crypto['randomUUID']>

// Beispieldaten gibt es nur beim Entwickeln ohne Server und in docs/entwurf.html. Im echten Bau fehlt demo.ts ganz
const demo = import.meta.env.DEV || import.meta.env.MODE === 'entwurf' ? async () => { store.backend = (await import('./demo.ts')).fillDemo(store) } : undefined
watchKeyboard()
watchInstall()
void loadPictures().catch(console.error)
createRoot(document.getElementById('root')!).render(<Mishap><Start {...(demo && { demo })} /></Mishap>)
