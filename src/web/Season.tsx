// Saison in Deutschland: Monat wählen, sehen was frisch vom Feld kommt und was aus dem Lager.
import { useState } from 'react'
import { nameKey } from '../core/names.ts'
import { availability, comingSoon, fromStore, inSeason, type Season } from '../core/season.ts'
import type { Go } from './alt.tsx'
import { Pic, Plate } from './food.tsx'
import { needsForItems, useSend } from './shop.ts'
import { useStore } from './store.ts'
import { Icon, Sheet } from './alt.tsx'

export const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']
export const thisMonth = () => new Date().getMonth() + 1

const Grid = ({ list, onPick, dim = false }: { list: Season[]; onPick: (s: Season) => void; dim?: boolean }) => (
  <div className="grid grid-cols-4 gap-x-1 gap-y-3">{list.map((s) => <button key={s.name} className="flex min-w-0 flex-col items-center gap-1 text-center" onClick={() => onPick(s)}><span className={dim ? 'opacity-70' : ''}><Pic name={s.name} size={50} /></span><span className="w-full text-[13px] leading-tight font-medium hyphens-auto">{s.name}</span></button>)}</div>
)

export function SeasonSheet({ go, onClose }: { go: Go; onClose: () => void }) {
  const [month, setMonth] = useState(thisMonth()), [item, setItem] = useState<Season>()
  const next = month % 12, soon = comingSoon(month)
  const block = (title: string, icon: 'sun' | 'warehouse' | 'hourglass-medium', list: Season[], dim = false) => list.length > 0 && <section className="mt-6"><h3 className="mt-0 mb-3 flex items-center gap-2 text-base font-bold"><Icon name={icon} size={22} className={icon === 'sun' ? 'text-good' : 'text-warn'} fill />{title}</h3><Grid list={list} onPick={setItem} dim={dim} /></section>
  return (
    <Sheet label="Saison" title={<span className="font-sign text-[32px] font-normal text-blue">{MONTHS[month - 1]}</span>} onClose={onClose}>
      <div className="grid grid-cols-12" role="group" aria-label="Monat">{MONTHS.map((m, i) => <button key={m} aria-label={m} aria-pressed={month === i + 1} className={`grid h-11 place-items-center rounded-full font-bold ${month === i + 1 ? 'bg-plate text-white' : i + 1 === thisMonth() ? 'text-blue' : 'text-mute'}`} onClick={() => setMonth(i + 1)}>{m[0]}</button>)}</div>
      {block('Gemüse frisch vom Feld', 'sun', inSeason(month, 'veg'))}
      {block('Obst frisch geerntet', 'sun', inSeason(month, 'fruit'))}
      {block('Aus deutschem Lager', 'warehouse', fromStore(month), true)}
      {block(`Neu im ${MONTHS[next]}`, 'hourglass-medium', soon, true)}
      {item && <SeasonItem item={item} go={go} onClose={() => setItem(undefined)} close={onClose} />}
    </Sheet>
  )
}

function SeasonItem({ item, go, onClose, close }: { item: Season; go: Go; onClose: () => void; close: () => void }) {
  const store = useStore(), send = useSend(), now = thisMonth()
  const recipes = store.recipes.filter((r) => r.ingredients.some((i) => nameKey(i.name) === nameKey(item.name) || nameKey(i.name).includes(nameKey(item.name))))
  const COLOR = { fresh: 'var(--good)', stored: 'var(--warn)', none: 'var(--line)' }, SAY = { fresh: 'frisch', stored: 'Lager', none: 'keine Saison' }
  return (
    <Sheet label={item.name} title={item.name} onClose={onClose} footer={<button className="btn btn-go w-full" onClick={() => { void send(needsForItems([{ name: item.name }])); onClose() }}><Icon name="basket" fill />Bring!</button>}>
      <div className="grid place-items-center py-3"><Pic name={item.name} size={128} /></div>
      <div className="mt-4 grid grid-cols-12 gap-1">{MONTHS.map((m, i) => { const a = availability(item, i + 1); return <div key={m} aria-label={`${m}: ${SAY[a]}`} className="text-center"><div className="h-9 rounded-lg" style={{ background: COLOR[a] }} /><span className={`text-sm ${i + 1 === now ? 'font-extrabold text-blue' : 'text-mute'}`}>{m[0]}</span></div> })}</div>
      <p className="mt-3 mb-0 flex justify-center gap-5 text-sm text-mute"><span className="flex items-center gap-1.5"><Icon name="sun" size={18} fill className="text-good" />frisch</span>{item.stored.length > 0 && <span className="flex items-center gap-1.5"><Icon name="warehouse" size={18} fill className="text-warn" />Lager</span>}</p>
      {recipes.length > 0 && <div className="scroll-x mt-6">{recipes.map((r) => <button key={r.id} className="flex w-24 flex-col items-center gap-1 text-center" onClick={() => { onClose(); close(); go.recipe(r.id) }}><Plate title={r.title} recipe={r} size={80} /><span className="name clamp">{r.title}</span></button>)}</div>}
    </Sheet>
  )
}

// Kleiner Streifen für Woche und Rezepte
export function SeasonStrip({ go }: { go: Go }) {
  const month = thisMonth(), list = [...inSeason(month, 'fruit'), ...inSeason(month, 'veg')].filter((s) => s.fresh.length < 12).sort((a, b) => a.fresh.length - b.fresh.length) // das Besondere zuerst
  return (
    <button className="flex w-full items-center gap-3 rounded-[18px] px-4 py-3" style={{ background: 'var(--tint-b)' }} aria-label={`Saison im ${MONTHS[month - 1]}`} onClick={go.season}>
      <span className="font-sign text-[22px] leading-none">{MONTHS[month - 1]}</span>
      <span className="flex min-w-0 flex-1 justify-end gap-1.5 overflow-hidden">{list.slice(0, 5).map((s) => <Pic key={s.name} name={s.name} size={32} />)}</span><Icon name="caret-right" size={18} />
    </button>
  )
}
