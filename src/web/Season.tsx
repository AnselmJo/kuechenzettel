// Saison in Deutschland: Monat wählen, sehen was frisch vom Feld kommt und was aus dem Lager.
import { useState } from 'react'
import { nameKey } from '../core/names.ts'
import { availability, comingSoon, fromStore, inSeason, type Season as Item } from '../core/season.ts'
import { MONTHS, thisMonth } from './dates.ts'
import { Pic } from './food.tsx'
import type { Go } from './go.ts'
import { needsForItems, useSend } from './shop.ts'
import { useStore } from './store.ts'
import { Heading, Sheet } from './ui.tsx'

export function Season({ go, onClose }: { go: Go; onClose: () => void }) {
  const [month, setMonth] = useState(thisMonth()), [item, setItem] = useState<Item>()
  const block = (title: string, list: Item[]) => list.length > 0 && <section><Heading>{title}</Heading><ul className="m-0 grid list-none grid-cols-2 gap-x-3 p-0">{list.map((s) => <li key={s.name}><button className="row min-w-0 leading-tight" onClick={() => setItem(s)}><Pic name={s.name} size={28} /><span className="min-w-0 hyphens-auto">{s.name}</span></button></li>)}</ul></section>
  return (
    <Sheet tall label="Saison" title={`Saison im ${MONTHS[month - 1]}`} onClose={onClose}>
      <div className="-mx-2 grid grid-cols-12" role="group" aria-label="Monat">{MONTHS.map((m, i) => <button key={m} aria-label={m} aria-pressed={month === i + 1} className={`grid h-11 place-items-center rounded-full font-semibold ${month === i + 1 ? 'bg-plate text-white' : i + 1 === thisMonth() ? 'text-blue' : 'text-mute'}`} onClick={() => setMonth(i + 1)}>{m[0]}</button>)}</div>
      {block('Gemüse, frisch vom Feld', inSeason(month, 'veg'))}
      {block('Obst, frisch geerntet', inSeason(month, 'fruit'))}
      {block('Aus deutschem Lager', fromStore(month))}
      {block(`Neu im ${MONTHS[month % 12]}`, comingSoon(month))}
      {item && <Detail item={item} go={go} onClose={() => setItem(undefined)} />}
    </Sheet>
  )
}

const COLOR = { fresh: 'var(--plate)', stored: 'var(--warn)', none: 'var(--line)' }, SAY = { fresh: 'frisch', stored: 'aus dem Lager', none: 'keine Saison' }
function Detail({ item, go, onClose }: { item: Item; go: Go; onClose: () => void }) {
  const store = useStore(), send = useSend(), now = thisMonth(), key = nameKey(item.name)
  const recipes = store.recipes.filter((r) => r.ingredients.some((i) => nameKey(i.name).includes(key)))
  const legend = (what: 'fresh' | 'stored') => <span className="flex items-center gap-1.5"><span className="size-3 rounded-full" style={{ background: COLOR[what] }} />{SAY[what]}</span>
  return (
    <Sheet label={item.name} title={<span className="flex items-center gap-3"><Pic name={item.name} size={40} />{item.name}</span>} onClose={onClose} footer={<button className="btn btn-go w-full" onClick={() => { void send(needsForItems([{ name: item.name }])); onClose() }}>An Bring!</button>}>
      <div className="grid grid-cols-12 gap-1 pt-2">{MONTHS.map((m, i) => { const a = availability(item, i + 1); return <div key={m} role="img" aria-label={`${m}: ${SAY[a]}`} className="text-center"><div className="h-7 rounded-md" style={{ background: COLOR[a] }} /><span aria-hidden="true" className={`text-sm ${i + 1 === now ? 'font-extrabold text-blue' : 'text-mute'}`}>{m[0]}</span></div> })}</div>
      <p className="m-0 flex gap-5 pt-2 text-sm text-mute">{legend('fresh')}{item.stored.length > 0 && legend('stored')}</p>
      {recipes.length > 0 && <><Heading>Rezepte</Heading>{recipes.map((r) => <button key={r.id} className="row" onClick={() => { go.open(undefined); go.dish({ recipe: r.id }) }}>{r.title}</button>)}</>}
    </Sheet>
  )
}
