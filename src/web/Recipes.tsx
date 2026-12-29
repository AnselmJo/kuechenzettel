import { useState } from 'react'
import { guessCourse } from '../core/course.ts'
import { exportRecipe } from '../core/export.ts'
import { addDays, isCookidoo, weekdayOf } from '../core/import.ts'
import { nameKey } from '../core/names.ts'
import { seasonal } from '../core/season.ts'
import type { Recipe } from '../core/types.ts'
import { formatAmount, scaleAmount } from '../core/units.ts'
import { Bar, type Go } from './alt.tsx'
import { Pic, Plate, tint } from './food.tsx'
import { SeasonStrip, thisMonth } from './Season.tsx'
import { needsForItems, useSend } from './shop.ts'
import { newId, today, useStore } from './store.ts'
import type { SymbolName } from './symbols.ts'
import { copy, Empty, Icon, IconButton, Sheet, Stepper, useToast } from './alt.tsx'
import { CookidooLink, dayLabel } from './Week.tsx'

type Stored = Recipe & { id: string }
const FILTER: Record<string, SymbolName> = { Favoriten: 'heart', Saison: 'leaf', schnell: 'lightning', vegetarisch: 'carrot', vegan: 'plant', Kinder: 'baby', günstig: 'piggy-bank' }
const LEVEL = { einfach: 1, mittel: 2, schwer: 3 }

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
      {isCookidoo(r.url) && <CookidooLink url={r.url!} className="absolute top-24 right-0.5" />}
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

export function RecipeSheet({ id, go, onClose }: { id: string; go: Go; onClose: () => void }) {
  const store = useStore(), toast = useToast(), send = useSend(), r = store.recipeMap.get(id)
  const [servings, setServings] = useState(r?.servings ?? store.settings.servings), [open, setOpen] = useState<'plan' | 'more' | 'steps' | 'note'>()
  if (!r) return null
  const factor = r.servings ? servings / r.servings : 1, season = seasonal(r.ingredients, thisMonth()), flip = (x: typeof open) => setOpen(open === x ? undefined : x)
  const set = (label: string, patch: Record<string, unknown>) => store.do(label, [{ type: 'recipe', id, patch }])
  const days = Array.from({ length: 14 }, (_, i) => addDays(today(), i))
  const shop = () => { onClose(); void send(needsForItems(r.ingredients.map((i) => ({ ...i, ...(i.amount && { amount: scaleAmount(i.amount, factor) }) })), `import:${newId()}`, r.title).map((n) => ({ ...n, checked: !store.settings.staples.some((s) => nameKey(s) === nameKey(n.name)) }))) }
  return (
    <Sheet label={r.title} bare onClose={onClose} actions={<><IconButton name="heart" label="Favorit" soft fill={Boolean(r.favorite)} pressed={Boolean(r.favorite)} className={r.favorite ? 'text-blue' : ''} onClick={() => set('Favorit', { favorite: !r.favorite })} /><IconButton name="dots-three" label="Mehr" soft pressed={open === 'more'} onClick={() => flip('more')} /></>}
      footer={<div className="flex gap-2"><button className="btn btn-blue flex-1" onClick={() => flip('plan')}><Icon name="calendar-plus" fill />Planen</button><button className="btn btn-go flex-1" onClick={shop}><Icon name="basket" fill />Bring!</button></div>}>
      <div className="relative grid place-items-center pt-16 pb-7" style={{ background: tint(r.title) }}><Plate title={r.title} recipe={r} size={196} />{isCookidoo(r.url) && <CookidooLink url={r.url!} className="absolute right-4 bottom-3" />}</div>
      <div className="px-5 pt-4">
        {open === 'more' && <div className="mb-4 flex justify-around rounded-full bg-soft py-1">
          <IconButton name="copy" label="Duplizieren" onClick={() => { store.do(`${r.title} dupliziert`, [{ type: 'recipe', id: newId(), patch: { ...r, id: null, title: `${r.title} (Kopie)`, source: 'own', url: null } }]); toast({ icon: 'copy', text: 'Kopie angelegt' }); setOpen(undefined) }} />
          <IconButton name="clipboard-text" label="Als Text kopieren" onClick={async () => toast({ icon: 'clipboard-text', text: (await copy(exportRecipe(r))) ? 'Kopiert' : 'Kopieren blockiert' })} />
          {r.url && !isCookidoo(r.url) && <a className="icon" href={r.url} target="_blank" rel="noreferrer" aria-label="Webseite öffnen"><Icon name="arrow-square-out" /></a>}
          <IconButton name="prohibit" label="Nicht mehr vorschlagen" pressed={Boolean(r.blocked)} className={r.blocked ? 'text-bad' : ''} onClick={() => set('Vorschlag geändert', { blocked: !r.blocked })} />
          <IconButton name="trash" label="Löschen" className="text-bad" onClick={() => { const seq = store.do(`${r.title} gelöscht`, [{ type: 'recipe', id, patch: null }]); toast({ icon: 'trash', text: r.title, undo: () => store.undo(seq) }); onClose() }} />
        </div>}
        {open === 'plan' && <div className="mb-4 grid grid-cols-4 gap-2">{days.slice(0, 8).map((d) => { const there = store.plan.filter((e) => e.date === d), main = there.find((e) => (e.course ?? 'main') === 'main') ?? there[0]; return <button key={d} className="flex flex-col items-center gap-1.5 rounded-[18px] bg-soft py-2.5" aria-label={`${dayLabel(d)}, ${there.length ? there.map((e) => e.title).join(', ') : 'frei'}`} onClick={() => { const seq = store.do(`${r.title} geplant`, [{ type: 'plan', id: newId(), patch: { title: r.title, recipeId: id, servings, date: d, course: r.course ?? guessCourse(r.title, r.tags, there.map((e) => e.course)), by: store.backend.me.id } }]); toast({ icon: 'calendar-blank', text: dayLabel(d), undo: () => store.undo(seq) }); setOpen(undefined) }}><b className="text-sm">{['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'][weekdayOf(d)]} {Number(d.slice(8))}.</b>{main ? <Plate title={main.title} recipe={main.recipeId ? store.recipeMap.get(main.recipeId) : undefined} size={40} /> : <span className="grid size-10 place-items-center text-blue"><Icon name="plus" /></span>}</button> })}</div>}
        <h2 className="m-0 text-[25px] leading-tight font-extrabold text-balance">{r.title}</h2>
        <div className="mt-2.5 flex items-center gap-4 text-mute">
          {r.minutes && <span className="flex items-center gap-1.5"><Icon name="timer" size={20} />{r.minutes} Min.</span>}
          {r.difficulty && <span className="flex items-end gap-0.5" role="img" aria-label={r.difficulty}>{[1, 2, 3].map((n) => <span key={n} className="w-1.5 rounded-sm" style={{ height: 6 + n * 4, background: n <= LEVEL[r.difficulty!] ? 'currentColor' : 'var(--line)' }} />)}</span>}
          {season.length > 0 && <button className="flex min-h-11 items-center gap-1.5 text-good" onClick={go.season}><Icon name="leaf" size={20} fill />{season[0]}</button>}
        </div>
        <div className="-ml-2 flex" role="group" aria-label="Bewertung">{[1, 2, 3, 4, 5].map((n) => <button key={n} className={`grid h-11 w-9 place-items-center ${n <= (r.rating ?? 0) ? 'text-warn' : 'text-line'}`} aria-label={`${n} von 5`} aria-pressed={n === r.rating} onClick={() => set('Bewertung geändert', { rating: n === r.rating ? null : n })}><Icon name="star" size={24} fill /></button>)}</div>
        <div className="mt-3 mb-3 flex items-center justify-between"><Icon name="basket" size={26} className="text-mute" /><Stepper label="Portionen" icon="users" value={servings} onChange={setServings} /></div>
        {r.ingredients.length ? <div className="tiles">{r.ingredients.map((i, k) => <div key={k} className="tile"><Pic name={i.name} size={44} /><span className="name clamp">{i.name}</span><span className="amount">{i.amount ? formatAmount(scaleAmount(i.amount, factor)) : ''}</span></div>)}</div> : <Empty icon="clipboard-text" text="Zutaten kopieren und über das Plus einfügen." />}
        {r.steps && <><button className="mt-4 flex min-h-13 w-full items-center gap-3 border-t border-line font-bold" aria-expanded={open === 'steps'} onClick={() => flip('steps')}><Icon name="list-checks" className="text-mute" /><span className="flex-1">Zubereitung</span><Icon name="caret-down" size={18} /></button>{open === 'steps' && <ol className="m-0 grid gap-2.5 pb-4 pl-6">{r.steps.map((s, k) => <li key={k} className="list-decimal pl-1 leading-normal">{s}</li>)}</ol>}</>}
        <button className="flex min-h-13 w-full items-center gap-3 border-t border-line font-bold" aria-expanded={open === 'note'} onClick={() => flip('note')}><Icon name="note-pencil" className="text-mute" /><span className="flex-1 truncate font-normal">{r.notes ?? <b>Notiz</b>}</span><Icon name="caret-down" size={18} /></button>
        {open === 'note' && <textarea id="notiz" aria-label="Notiz" className="field min-h-20 !rounded-2xl" defaultValue={r.notes ?? ''} onBlur={(e) => { if (e.target.value !== (r.notes ?? '')) set('Notiz geändert', { notes: e.target.value || null }) }} />}
      </div>
    </Sheet>
  )
}
