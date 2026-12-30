import { lazy, Suspense, useEffect, useState } from 'react'
import { isCookidooRecipe, parseImport } from '../core/import.ts'
import { freeDay, linkTitle, planDish } from '../core/plan.ts'
import { shown } from './bereiche.ts'
import { Dish } from './Dish.tsx'
import type { Checking, Go, Placing, Tab } from './go.ts'
import { longDay } from './dates.ts'
import { fillLinks } from './links.ts'
import { Connect } from './Start.tsx'
import { newId, store as shared, today, useStore } from './store.ts'
import { Icon, IconButton, ToastHost, useToast } from './ui.tsx'

// Was nicht zum ersten Bild gehört, kommt direkt danach. Beim Antippen ist es dann schon da
// Blätter laden nach dem Start. Sind sie da, öffnen sie sofort: Über ein gewöhnliches lazy hielte React das erste Mal rund 0,8 s zurück
type Sheets = typeof import('./sheets.ts')
let loaded: Sheets | undefined
const sheets = async () => (loaded ??= await import('./sheets.ts'))
const preload = (tries = 5) => { sheets().catch(() => { if (tries > 1) setTimeout(preload, 3000, tries - 1) }) } // ein kurzes Funkloch beim Start
const late = <K extends keyof Sheets>(name: K) => lazy(() => (loaded ? { then: (done: (m: { default: Sheets[K] }) => void) => done({ default: loaded![name] }) } as unknown as Promise<{ default: Sheets[K] }> : sheets().then((m) => ({ default: m[name] }))))
const Settings = late('Settings'), Lists = late('Lists'), Season = late('Season'), History = late('History'), Paste = late('Paste'), Ideas = late('Ideas'), Phone = late('Phone'), Check = late('Check'), Edit = late('Edit'), Bought = late('Bought')

// Aus anderen Apps geteilt (Android: Teilen-Menü, iPhone: Kurzbefehl): /teilen?text=…
// Ein einzelnes Rezept von Cookidoo kommt gleich auf den nächsten freien Tag, den Namen holt die App dort. Alles andere zeigt erst das Einfügen-Blatt:
// Eine fremde Adresse kann unbemerkt hierher weiterleiten und soll weder eigene Links noch Texte in die Woche setzen.
// ask: Der Aufruf kam nicht direkt vom Handy (worker.ts). Android meldet das auch beim Teilen, deshalb zählt es nur im Browser, nicht in der abgelegten App
const sharedText = () => {
  if (location.pathname !== '/teilen') return undefined
  const p = new URLSearchParams(location.search), body = `${p.get('text') ?? ''}\n${p.get('url') ?? ''}`.trim()
  const text = /https?:/.test(body) && p.get('title') && !body.includes(p.get('title')!) ? `${p.get('title')}\n${body}` : body // der Titel ist nur bei Links nützlich
  history.replaceState(null, '', '/')
  return text ? { text, ask: p.has('fragen') && !matchMedia('(display-mode: standalone)').matches } : undefined
}
function planShared(text: string): { date: string; said: string; seq: number } | undefined {
  const got = parseImport(text, { today: today() })
  if (got.kind !== 'links' || got.links.length !== 1 || !isCookidooRecipe(got.links[0])) return undefined
  const url = got.links[0]!, date = freeDay(shared.plan, today())
  const { title: name, records } = planDish({ title: '', url }, date, [], { recipes: shared.recipes, servings: shared.settings.servings, by: shared.backend.me.id, newId })
  const seq = shared.do(`${name} geplant`, records)
  fillLinks(records)
  return { date, said: `${name === linkTitle(url) ? 'Rezept' : name} am ${longDay(date)}`, seq }
}

// Meldungen ohne eigenen Tipp: der Server hat etwas abgelehnt, oder warum man hier gelandet ist
function Voice({ notice, planned }: { notice: string; planned: ReturnType<typeof planShared> }) {
  const toast = useToast()
  useEffect(() => { if (planned) toast({ text: planned.said, undo: () => shared.undo(planned.seq) }) }, [toast, planned])
  useEffect(() => { shared.say = (text, tone) => toast({ text, ...(tone && { tone }) }); if (notice) toast({ text: notice }); return () => { shared.say = () => {} } }, [toast, notice])
  return null
}

// fresh: gerade eingerichtet, dann steht der Cursor auf heute
export function App({ fresh = false, notice = '' }: { fresh?: boolean; notice?: string }) {
  const store = useStore(), areas = shown(store.settings), { theme, size } = store.settings
  const [from] = useState(sharedText), [planned] = useState(() => (from && !from.ask ? planShared(from.text) : undefined))
  const [tab, setTab] = useState<Tab>(() => (shared.settings.start === 'einkauf' && !planned ? 'shopping' : 'week')), [dish, setDish] = useState<{ entry?: string; recipe?: string }>(), [pasting, setPasting] = useState<{ text: string; from?: Tab; list?: string | undefined } | undefined>(from && !planned ? { text: from.text } : undefined), [open, setOpen] = useState<Parameters<Go['open']>[0]>(), [placing, setPlacing] = useState<Placing>(), [typing, setTyping] = useState<string | undefined>(fresh ? today() : undefined), [checking, setChecking] = useState<Checking>(), [editing, setEditing] = useState<string>()
  useEffect(() => { Object.assign(document.documentElement.dataset, { theme, size }) }, [theme, size])
  useEffect(() => { void shared.loadLists(); preload() }, [])
  const page = areas.find((a) => a.id === tab) ?? areas[0]!, Page = page.page
  const go: Go = {
    check: setChecking, edit: setEditing, tab: (t) => { setTab(t); setOpen(undefined); setPlacing(undefined); setTyping(undefined); scrollTo(0, 0) }, dish: setDish, paste: (text = '', list) => setPasting({ text, from: page.id, list }), open: setOpen, day: planned?.date, placing, typing, type: setTyping,
    place: (what) => { setPlacing(what); setTyping(undefined); setDish(undefined); if (what) { setTab('week'); setOpen(undefined); scrollTo(0, 0) } },
  }
  const button = ({ id, name, icon }: (typeof areas)[number]) => (
    <button key={id} className={`grid h-full content-center justify-items-center gap-0.5 text-[min(.83rem,16px)] font-semibold ${page.id === id ? 'text-blue' : 'text-mute'}`} aria-current={page.id === id ? 'page' : undefined} onClick={() => go.tab(id)}><span className={`grid h-7 w-14 place-items-center rounded-full ${page.id === id ? 'bg-soft' : ''}`}><Icon name={icon} size={23} fill={page.id === id} /></span>{name}</button>
  )
  const half = Math.ceil(Math.min(areas.length, 4) / 2)
  return (
    <ToastHost>
      <div className="app">
        {store.offline && <p className="m-0 bg-warn px-4 py-1 text-center text-sm font-semibold text-bg" role="status">Keine Verbindung. Änderungen gehen später raus.</p>}
        <header className="flex min-h-13 items-center justify-between pt-1 pr-2 pl-4"><h1 className="m-0 text-2xl leading-none font-extrabold tracking-tight">{page.name}</h1><IconButton name="gear-six" label="Einstellungen" className="text-mute" onClick={() => setOpen('settings')} /></header>
        <Page go={go} />
      </div>
      <nav className="fix bottom-0 z-20 border-t border-line bg-card pb-[env(safe-area-inset-bottom)]" aria-label="Bereiche">
        <div className="grid h-16 auto-cols-fr grid-flow-col items-center">
          {areas.slice(0, half).map(button)}
          <button className="grid size-12 place-items-center justify-self-center rounded-full bg-plate text-white shadow-md" aria-label="Einfügen" onClick={() => go.paste()}><Icon name="plus" size={26} /></button>
          {areas.slice(half, 4).map(button)}
        </div>
      </nav>
      <Suspense>
      {open === 'settings' && <Settings go={go} onClose={() => setOpen(undefined)} />}
      {open === 'history' && <History onClose={() => setOpen(undefined)} />}
      {open === 'lists' && <Lists onClose={() => setOpen(undefined)} />}
      {open === 'ideas' && <Ideas go={go} onClose={() => setOpen(undefined)} />}
      {open === 'bought' && <Bought onClose={() => setOpen(undefined)} />}
      {open === 'phone' && <Phone onClose={() => setOpen(undefined)} />}
      {open === 'season' && <Season go={go} onClose={() => setOpen(undefined)} />}
      {dish && <Dish key={dish.entry ?? dish.recipe} of={dish} go={go} onClose={() => setDish(undefined)} />}
      {pasting && <Paste {...pasting} go={go} onClose={() => setPasting(undefined)} />}
      {editing && <Edit key={editing} id={editing} onClose={() => setEditing(undefined)} />}
      {checking && <Check what={checking} onClose={() => setChecking(undefined)} />}
      </Suspense>
      {store.asking && <Connect />}
      <Voice notice={notice} planned={planned} />
    </ToastHost>
  )
}
