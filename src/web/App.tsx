import { useState } from 'react'
import { History } from './History.tsx'
import { Household } from './Household.tsx'
import { ImportSheet } from './ImportSheet.tsx'
import { Pantry } from './Pantry.tsx'
import { Recipes, RecipeSheet } from './Recipes.tsx'
import { SeasonSheet } from './Season.tsx'
import { nextDays } from './shop.ts'
import { Shopping } from './Shopping.tsx'
import { useStore } from './store.ts'
import type { SymbolName } from './symbols.ts'
import { Avatar, Icon, ToastHost } from './ui.tsx'
import { Week } from './Week.tsx'

export type Tab = 'week' | 'recipes' | 'shopping' | 'pantry'
const TABS: [Tab, string, SymbolName][] = [['week', 'Woche', 'calendar-blank'], ['recipes', 'Rezepte', 'cooking-pot'], ['shopping', 'Einkauf', 'shopping-cart-simple'], ['pantry', 'Vorräte', 'package']]
export interface Go { tab: (t: Tab) => void; recipe: (id: string) => void; paste: (text?: string) => void; season: () => void; history: () => void; home: () => void }

// Aus anderen Apps geteilt (Android: Teilen-Menü, iPhone: Kurzbefehl): /teilen?text=…
const shared = () => {
  if (location.pathname !== '/teilen') return undefined
  const p = new URLSearchParams(location.search), body = `${p.get('text') ?? ''}\n${p.get('url') ?? ''}`.trim()
  const text = /https?:/.test(body) && p.get('title') && !body.includes(p.get('title')!) ? `${p.get('title')}\n${body}` : body // der Titel ist nur bei Links nützlich
  history.replaceState(null, '', '/')
  return text || undefined
}

export function App() {
  useStore()
  const [tab, setTab] = useState<Tab>('week'), [recipe, setRecipe] = useState<string>(), [pasting, setPasting] = useState<string | undefined>(shared), [open, setOpen] = useState<'season' | 'history' | 'home'>()
  const go: Go = { tab: (t) => { setTab(t); setOpen(undefined); scrollTo(0, 0) }, recipe: setRecipe, paste: (text = '') => setPasting(text), season: () => setOpen('season'), history: () => setOpen('history'), home: () => setOpen('home') }
  const waiting = nextDays().needs.filter((n) => n.checked).length
  const tabButton = ([id, label, icon]: (typeof TABS)[number]) => (
    <button key={id} className={`relative grid h-14 place-items-center ${tab === id ? 'text-blue' : 'text-mute'}`} aria-label={label} aria-current={tab === id ? 'page' : undefined} onClick={() => go.tab(id)}>
      <Icon name={icon} size={28} fill={tab === id} />{id === 'shopping' && waiting > 0 && <span className="absolute top-1.5 left-1/2 ml-1 min-w-5 rounded-full bg-go px-1 text-center text-xs font-bold text-white">{waiting}</span>}
    </button>
  )
  return (
    <ToastHost>
      <div className="app">
        {tab === 'week' && <Week go={go} />}
        {tab === 'recipes' && <Recipes go={go} />}
        {tab === 'shopping' && <Shopping go={go} />}
        {tab === 'pantry' && <Pantry go={go} />}
      </div>
      <nav className="fix bottom-0 z-20 border-t border-line bg-bg pb-[env(safe-area-inset-bottom)]" aria-label="Bereiche">
        <div className="grid h-[68px] grid-cols-5 items-center">
          {TABS.slice(0, 2).map(tabButton)}
          <button className="grid size-13 place-items-center justify-self-center rounded-full bg-plate text-white" aria-label="Einfügen" onClick={() => go.paste()}><Icon name="plus" size={26} /></button>
          {TABS.slice(2).map(tabButton)}
        </div>
      </nav>
      {open === 'home' && <Household go={go} onClose={() => setOpen(undefined)} />}
      {open === 'history' && <History onClose={() => setOpen(undefined)} />}
      {open === 'season' && <SeasonSheet go={go} onClose={() => setOpen(undefined)} />}
      {recipe && <RecipeSheet key={recipe} id={recipe} go={go} onClose={() => setRecipe(undefined)} />}
      {pasting !== undefined && <ImportSheet initial={pasting} from={tab} onClose={() => setPasting(undefined)} go={go} />}
    </ToastHost>
  )
}

// Immer gleich oben: links wir, rechts was sich getan hat, dazwischen das Eigene der Seite
export function Bar({ go, children }: { go: Go; children: React.ReactNode }) {
  const store = useStore()
  return (
    <header className="sticky top-0 z-10 flex h-[60px] items-center gap-2 bg-bg px-4">
      <button className="flex min-h-11 items-center" aria-label="Haushalt" onClick={go.home}>{store.members.slice(0, 3).map((m, i) => <span key={m.id} className={i ? '-ml-2.5' : ''}><Avatar who={m} size={32} ring /></span>)}</button>
      <div className="flex min-w-0 flex-1 items-center justify-center">{children}</div>
      <button className="icon relative -mr-2" aria-label={store.news ? `Verlauf, ${store.news} neu` : 'Verlauf'} onClick={go.history}><Icon name="clock-counter-clockwise" size={26} />{store.news > 0 && <span className="absolute top-2 right-2 size-3 rounded-full border-2 border-bg bg-go" />}</button>
    </header>
  )
}
