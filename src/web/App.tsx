import { lazy, Suspense, useEffect, useState } from 'react'
import { shown } from './bereiche.ts'
import { Dish } from './Dish.tsx'
import type { Go, Placing, Tab } from './go.ts'
import { Connect } from './Start.tsx'
import { store as shared, today, useStore } from './store.ts'
import { Icon, IconButton, ToastHost, useToast } from './ui.tsx'

// Was nicht zum ersten Bild gehört, kommt direkt danach. Beim Antippen ist es dann schon da
const sheets = () => import('./sheets.ts')
const Settings = lazy(async () => ({ default: (await sheets()).Settings })), Lists = lazy(async () => ({ default: (await sheets()).Lists })), Season = lazy(async () => ({ default: (await sheets()).Season }))
const History = lazy(async () => ({ default: (await sheets()).History })), Paste = lazy(async () => ({ default: (await sheets()).Paste })), Ideas = lazy(async () => ({ default: (await sheets()).Ideas }))

// Aus anderen Apps geteilt (Android: Teilen-Menü, iPhone: Kurzbefehl): /teilen?text=…
const sharedText = () => {
  if (location.pathname !== '/teilen') return undefined
  const p = new URLSearchParams(location.search), body = `${p.get('text') ?? ''}\n${p.get('url') ?? ''}`.trim()
  const text = /https?:/.test(body) && p.get('title') && !body.includes(p.get('title')!) ? `${p.get('title')}\n${body}` : body // der Titel ist nur bei Links nützlich
  history.replaceState(null, '', '/')
  return text || undefined
}

// Meldungen ohne eigenen Tipp: der Server hat etwas abgelehnt, oder warum man hier gelandet ist
function Voice({ notice }: { notice: string }) {
  const toast = useToast()
  useEffect(() => { shared.say = (text) => toast({ text, tone: 'bad' }); if (notice) toast({ text: notice }); return () => { shared.say = () => {} } }, [toast, notice])
  return null
}

// fresh: gerade eingerichtet, dann steht der Cursor auf heute
export function App({ fresh = false, notice = '' }: { fresh?: boolean; notice?: string }) {
  const store = useStore(), areas = shown(store.settings), { theme, size } = store.settings
  const [tab, setTab] = useState<Tab>(() => (shared.settings.start === 'einkauf' ? 'shopping' : 'week')), [dish, setDish] = useState<{ entry?: string; recipe?: string }>(), [pasting, setPasting] = useState<{ text: string; from?: Tab; list?: string | undefined } | undefined>(() => { const text = sharedText(); return text ? { text } : undefined }), [open, setOpen] = useState<Parameters<Go['open']>[0]>(), [placing, setPlacing] = useState<Placing>(), [typing, setTyping] = useState<string | undefined>(fresh ? today() : undefined), [preview, setPreview] = useState<number>()
  useEffect(() => { Object.assign(document.documentElement.dataset, { theme, size }) }, [theme, size])
  useEffect(() => { void shared.loadLists(); sheets().catch(console.error) }, [])
  const page = areas.find((a) => a.id === tab) ?? areas[0]!, Page = page.page
  const go: Go = {
    tab: (t, days) => { setTab(t); setPreview(days); setOpen(undefined); setPlacing(undefined); setTyping(undefined); scrollTo(0, 0) }, dish: setDish, paste: (text = '', list) => setPasting({ text, from: page.id, list }), open: setOpen, placing, preview, typing, type: setTyping,
    place: (what) => { setPlacing(what); setTyping(undefined); setDish(undefined); if (what) { setTab('week'); setOpen(undefined); scrollTo(0, 0) } },
  }
  const button = ({ id, name, icon }: (typeof areas)[number]) => (
    <button key={id} className={`grid h-full content-center justify-items-center gap-0.5 text-[min(.78rem,16px)] font-semibold ${page.id === id ? 'text-blue' : 'text-mute'}`} aria-current={page.id === id ? 'page' : undefined} onClick={() => go.tab(id)}><span className={`grid h-8 w-15 place-items-center rounded-full ${page.id === id ? 'bg-soft' : ''}`}><Icon name={icon} size={26} fill={page.id === id} /></span>{name}</button>
  )
  const half = Math.ceil(Math.min(areas.length, 4) / 2)
  return (
    <ToastHost>
      <div className="app">
        {store.offline && <p className="m-0 bg-warn px-4 py-2 text-center text-sm font-semibold text-bg" role="status">Keine Verbindung. Änderungen gehen später raus.</p>}
        <header className="flex min-h-16 items-center justify-between pt-2 pr-2 pl-4"><h1 className="m-0 text-2xl leading-none font-extrabold tracking-tight">{page.name}</h1><IconButton name="gear-six" label="Einstellungen" className="text-mute" onClick={() => setOpen('settings')} /></header>
        <Page go={go} />
      </div>
      <nav className="fix bottom-0 z-20 border-t border-line bg-card pb-[env(safe-area-inset-bottom)]" aria-label="Bereiche">
        <div className="grid h-[76px] auto-cols-fr grid-flow-col items-center">
          {areas.slice(0, half).map(button)}
          <button className="grid size-14 place-items-center justify-self-center rounded-full bg-plate text-white shadow-md" aria-label="Einfügen" onClick={() => go.paste()}><Icon name="plus" size={30} /></button>
          {areas.slice(half, 4).map(button)}
        </div>
      </nav>
      <Suspense>
      {open === 'settings' && <Settings go={go} onClose={() => setOpen(undefined)} />}
      {open === 'history' && <History onClose={() => setOpen(undefined)} />}
      {open === 'lists' && <Lists onClose={() => setOpen(undefined)} />}
      {open === 'ideas' && <Ideas go={go} onClose={() => setOpen(undefined)} />}
      {open === 'season' && <Season go={go} onClose={() => setOpen(undefined)} />}
      {dish && <Dish key={dish.entry ?? dish.recipe} of={dish} go={go} onClose={() => setDish(undefined)} />}
      {pasting && <Paste {...pasting} go={go} onClose={() => setPasting(undefined)} />}
      </Suspense>
      {store.asking && <Connect />}
      <Voice notice={notice} />
    </ToastHost>
  )
}
