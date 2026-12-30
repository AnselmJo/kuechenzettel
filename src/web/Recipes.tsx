// Rezepte als Liste: eine Zeile je Rezept, ein Tipp öffnet alles.
import { useState } from 'react'
import { browse, type Shelf } from '../core/dishes.ts'
import type { Go } from './go.ts'
import { today, useStore } from './store.ts'
import { Empty, Icon, LinkOut, Thumb } from './ui.tsx'

export function Recipes({ go }: { go: Go }) {
  const store = useStore(), [query, setQuery] = useState(''), [shelf, setShelf] = useState<Shelf>(), [byName, setByName] = useState(false)
  const list = browse(store.recipes, store.plan, today(), { query, shelf, byName })
  const chip = (id: Shelf, name: string) => <button className="chip" aria-pressed={shelf === id} onClick={() => setShelf(shelf === id ? undefined : id)}>{name}</button>
  return (
    <main className="px-4 pb-28">
      <label className="relative block"><Icon name="magnifying-glass" size={22} className="absolute inset-y-0 left-4 my-auto text-mute" /><input type="search" className="field !pl-11" aria-label="Rezepte suchen" placeholder="Suchen" enterKeyHint="search" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
      <div className="flex flex-wrap gap-2 pt-2.5">{chip('favorites', 'Favoriten')}{chip('quick', 'Schnell')}{store.settings.season && <button className="chip" onClick={() => go.open('season')}>Saison</button>}</div>
      {list.length > 1 && <button className="flex min-h-11 items-center text-sm text-mute" onClick={() => setByName(!byName)}>Sortiert:<span className="pl-1.5 font-semibold text-blue">{byName ? 'A bis Z' : 'lange nicht gegessen'}</span></button>}
      <ul className={`m-0 list-none px-3 py-0 ${list.length ? 'card' : ''} ${list.length > 1 ? '' : 'mt-3'}`}>{list.map((r) => (
        <li key={r.id} className="row !gap-1">
          <button className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-1.5 leading-tight" onClick={() => go.dish({ recipe: r.id })}>
            <span className="relative shrink-0"><Thumb title={r.title} src={r.imageUrl} size={44} />{r.favorite && <span className="absolute -right-1 -bottom-1 grid size-4.5 place-items-center rounded-full bg-card text-blue"><Icon name="heart" size={13} fill /><span className="sr-only">Favorit</span></span>}</span>
            <span className="min-w-0 flex-1"><span className="font-medium">{r.title}</span>{r.minutes && <span className="block pt-0.5 text-sm text-mute tabular-nums">{r.minutes} Min.</span>}</span>
          </button>
          {r.url && <LinkOut url={r.url} title={r.title} />}
        </li>
      ))}</ul>
      {!list.length && <Empty text={store.recipes.length ? 'Nichts gefunden' : 'Noch keine Rezepte. Über das Plus kannst du welche einfügen.'} />}
      <button className="link mt-3 gap-2" onClick={() => go.open('phone')}><Icon name="share" size={22} />Aus Cookidoo hierher teilen</button>
    </main>
  )
}
