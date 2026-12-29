// Rezepte als Liste: eine Zeile je Rezept, ein Tipp öffnet alles.
import { useState } from 'react'
import { browse, type Shelf } from '../core/dishes.ts'
import type { Go } from './go.ts'
import { today, useStore } from './store.ts'
import { Empty, Icon, LinkOut } from './ui.tsx'

export function Recipes({ go }: { go: Go }) {
  const store = useStore(), [query, setQuery] = useState(''), [shelf, setShelf] = useState<Shelf>(), [byName, setByName] = useState(false)
  const list = browse(store.recipes, store.plan, today(), { query, shelf, byName }), photos = store.recipes.some((r) => r.imageUrl)
  const chip = (id: Shelf, name: string) => <button className="chip" aria-pressed={shelf === id} onClick={() => setShelf(shelf === id ? undefined : id)}>{name}</button>
  return (
    <main className="px-4 pb-28">
      <label className="relative block"><Icon name="magnifying-glass" size={20} className="absolute top-3.5 left-3.5 text-mute" /><input type="search" className="field !pl-11" aria-label="Rezepte suchen" placeholder="Suchen" enterKeyHint="search" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
      <div className="flex gap-2 pt-3">{chip('favorites', 'Favoriten')}{chip('quick', 'Schnell')}{store.settings.season && <button className="chip" onClick={() => go.open('season')}>Saison</button>}</div>
      {list.length > 1 && <button className="flex min-h-11 items-center text-[15px] text-mute" onClick={() => setByName(!byName)}>Sortiert:<span className="pl-1.5 font-semibold text-blue">{byName ? 'A bis Z' : 'lange nicht gegessen'}</span></button>}
      <ul className={`m-0 list-none p-0 ${list.length > 1 ? '' : 'pt-3'}`}>{list.map((r) => (
        <li key={r.id} className="row !gap-1">
          <button className="flex min-h-13 min-w-0 flex-1 items-center gap-2 py-1.5 leading-tight" onClick={() => go.dish({ recipe: r.id })}>
            {photos && (r.imageUrl ? <img src={r.imageUrl} alt="" width={40} height={40} loading="lazy" referrerPolicy="no-referrer" className="mr-1 size-10 shrink-0 rounded-lg object-cover" /> : <span className="mr-1 size-10 shrink-0" />)}
            <span className="min-w-0 flex-1">{r.title}</span>
            {r.favorite && <><Icon name="heart" size={16} fill className="text-blue" /><span className="sr-only">Favorit</span></>}
            {r.minutes && <span className="text-sm whitespace-nowrap text-mute tabular-nums">{r.minutes} Min.</span>}
          </button>
          {r.url ? <LinkOut url={r.url} title={r.title} /> : <span className="-mr-2.5 w-11" />}
        </li>
      ))}</ul>
      {!list.length && <Empty text={store.recipes.length ? 'Nichts gefunden' : 'Noch keine Rezepte. Über das Plus kannst du welche einfügen.'} />}
    </main>
  )
}
