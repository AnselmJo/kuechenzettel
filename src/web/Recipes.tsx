import { useState } from 'react'
import { isCookidoo } from '../core/import.ts'
import { seasonal } from '../core/season.ts'
import type { Recipe } from '../core/types.ts'
import { Bar, Empty, Icon, type Go } from './alt.tsx'
import { Plate, tint } from './food.tsx'
import { SeasonStrip, thisMonth } from './Season.tsx'
import { useStore } from './store.ts'
import type { SymbolName } from './symbols.ts'
import { LinkOut } from './ui.tsx'

type Stored = Recipe & { id: string }
const FILTER: Record<string, SymbolName> = { Favoriten: 'heart', Saison: 'leaf', schnell: 'lightning', vegetarisch: 'carrot', vegan: 'plant', Kinder: 'baby', günstig: 'piggy-bank' }

// Bild zuerst, Titel darunter, der Rest steckt in den Details
export function RecipeCard({ recipe: r, onClick }: { recipe: Stored; onClick: () => void }) {
  const store = useStore(), season = seasonal(r.ingredients, thisMonth()).length > 0
  return (
    <div className="relative">
      <button className="w-full" onClick={onClick}>
        <span className="grid h-36 place-items-center rounded-[22px]" style={{ background: tint(r.title) }}><Plate title={r.title} recipe={r} size={112} /></span>
        <span className="name clamp mt-2 px-1 !text-[15px]">{r.title}</span>
        <span className="mt-0.5 flex items-center gap-2 px-1 text-[13px] text-mute">{r.minutes && <span className="flex items-center gap-1"><Icon name="timer" size={15} />{r.minutes}</span>}{season && <Icon name="leaf" size={15} fill className="text-good" />}</span>
      </button>
      <button className="icon absolute top-0 right-0" aria-label="Favorit" aria-pressed={Boolean(r.favorite)} onClick={() => store.do(r.favorite ? 'Favorit entfernt' : 'Favorit', [{ type: 'recipe', id: r.id, patch: { favorite: !r.favorite } }])}><Icon name="heart" size={22} fill={Boolean(r.favorite)} className={r.favorite ? 'text-blue' : 'opacity-40'} /></button>
      {isCookidoo(r.url) && <LinkOut url={r.url!} title={r.title} />}
    </div>
  )
}

export function Recipes({ go }: { go: Go }) {
  const store = useStore(), [q, setQ] = useState(''), [filter, setFilter] = useState('')
  const fits = (r: Stored) => (!filter ? true : filter === 'Favoriten' ? Boolean(r.favorite) : filter === 'Saison' ? seasonal(r.ingredients, thisMonth()).length > 0 : Boolean(r.tags?.includes(filter)))
  const list = store.recipes.filter((r) => `${r.title} ${r.tags?.join(' ')} ${r.ingredients.map((i) => i.name).join(' ')}`.toLowerCase().includes(q.toLowerCase()) && fits(r)).sort((a, b) => a.title.localeCompare(b.title, 'de'))
  return (
    <>
      <Bar go={go}><label className="relative w-full"><Icon name="magnifying-glass" size={20} className="absolute top-3 left-3.5 text-mute" /><input id="suche" type="search" className="field !pl-10" aria-label="Rezepte suchen" value={q} onChange={(e) => setQ(e.target.value)} /></label></Bar>
      <main className="px-4 pb-28">
        <div className="scroll-x py-2">{Object.entries(FILTER).map(([name, icon]) => <button key={name} className={`flex w-16 flex-col items-center gap-1 text-xs font-medium ${filter === name ? 'text-blue' : 'text-mute'}`} aria-pressed={filter === name} onClick={() => setFilter(filter === name ? '' : name)}><span className={`grid size-13 place-items-center rounded-full ${filter === name ? 'bg-plate text-white' : 'bg-soft text-ink'}`}><Icon name={icon} size={24} fill={filter === name} /></span>{name}</button>)}</div>
        {!q && !filter && <div className="pt-2"><SeasonStrip go={go} /></div>}
        <div className="mt-4 grid grid-cols-2 gap-x-2.5 gap-y-5">{list.map((r) => <RecipeCard key={r.id} recipe={r} onClick={() => go.recipe(r.id)} />)}</div>
        {!list.length && <Empty icon="cooking-pot" text="Nichts gefunden. Über das Plus kannst du Rezepte einfügen." />}
      </main>
    </>
  )
}
