import { useEffect, useState } from 'react'
import { oldGo, ToastHost as AltHost } from './alt.tsx'
import { shown } from './bereiche.ts'
import { Dish } from './Dish.tsx'
import type { Go, Placing, Tab } from './go.ts'
import { History } from './History.tsx'
import { Household } from './Household.tsx'
import { ImportSheet } from './ImportSheet.tsx'
import { Lists } from './Lists.tsx'
import { Season } from './Season.tsx'
import { store as shared, useStore } from './store.ts'
import { Icon, IconButton, ToastHost } from './ui.tsx'

// Aus anderen Apps geteilt (Android: Teilen-Menü, iPhone: Kurzbefehl): /teilen?text=…
const sharedText = () => {
  if (location.pathname !== '/teilen') return undefined
  const p = new URLSearchParams(location.search), body = `${p.get('text') ?? ''}\n${p.get('url') ?? ''}`.trim()
  const text = /https?:/.test(body) && p.get('title') && !body.includes(p.get('title')!) ? `${p.get('title')}\n${body}` : body // der Titel ist nur bei Links nützlich
  history.replaceState(null, '', '/')
  return text || undefined
}

export function App() {
  const store = useStore(), areas = shown(store.settings), { theme } = store.settings
  const [tab, setTab] = useState<Tab>(() => (shared.settings.start === 'einkauf' ? 'shopping' : 'week')), [dish, setDish] = useState<{ entry?: string; recipe?: string }>(), [pasting, setPasting] = useState<string | undefined>(sharedText), [open, setOpen] = useState<Parameters<Go['open']>[0]>(), [placing, setPlacing] = useState<Placing>(), [typing, setTyping] = useState<string>(), [preview, setPreview] = useState<number>()
  useEffect(() => { document.documentElement.dataset.theme = theme }, [theme])
  useEffect(() => { void shared.loadLists() }, [])
  const page = areas.find((a) => a.id === tab) ?? areas[0]!, Page = page.page
  const go: Go = {
    tab: (t, days) => { setTab(t); setPreview(days); setOpen(undefined); setPlacing(undefined); setTyping(undefined); scrollTo(0, 0) }, dish: setDish, paste: (text = '') => setPasting(text), open: setOpen, placing, preview, typing, type: setTyping,
    place: (what) => { setPlacing(what); setTyping(undefined); setDish(undefined); if (what) { setTab('week'); setOpen(undefined); scrollTo(0, 0) } },
  }
  const button = ({ id, name, icon }: (typeof areas)[number]) => (
    <button key={id} className={`grid h-15 content-center justify-items-center gap-0.5 text-xs font-semibold ${page.id === id ? 'text-blue' : 'text-mute'}`} aria-current={page.id === id ? 'page' : undefined} onClick={() => go.tab(id)}><Icon name={icon} size={26} fill={page.id === id} />{name}</button>
  )
  const half = Math.ceil(Math.min(areas.length, 4) / 2)
  return (
    <ToastHost><AltHost>
      <div className="app">
        <header className="flex min-h-15 items-center justify-between pt-2 pr-2 pl-4"><h1 className="m-0 text-[28px] leading-none font-extrabold">{page.name}</h1><IconButton name="gear-six" label="Einstellungen" className="text-mute" onClick={() => setOpen('settings')} /></header>
        <Page go={go} />
      </div>
      <nav className="fix bottom-0 z-20 border-t border-line bg-bg pb-[env(safe-area-inset-bottom)]" aria-label="Bereiche">
        <div className="grid h-[68px] auto-cols-fr grid-flow-col items-center">
          {areas.slice(0, half).map(button)}
          <button className="grid size-13 place-items-center justify-self-center rounded-full bg-plate text-white" aria-label="Einfügen" onClick={() => go.paste()}><Icon name="plus" size={26} /></button>
          {areas.slice(half, 4).map(button)}
        </div>
      </nav>
      {open === 'settings' && <Household go={oldGo(go)} onClose={() => setOpen(undefined)} />}
      {open === 'history' && <History onClose={() => setOpen(undefined)} />}
      {open === 'lists' && <Lists onClose={() => setOpen(undefined)} />}
      {open === 'season' && <Season go={go} onClose={() => setOpen(undefined)} />}
      {dish && <Dish key={dish.entry ?? dish.recipe} of={dish} go={go} onClose={() => setDish(undefined)} />}
      {pasting !== undefined && <ImportSheet initial={pasting} from={page.id} onClose={() => setPasting(undefined)} go={oldGo(go)} />}
    </AltHost></ToastHost>
  )
}
