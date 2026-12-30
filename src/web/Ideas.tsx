// Ideen des Haushalts: hinzufügen, einplanen, wegnehmen. Darunter Vorschläge der App, jeder lässt sich für immer wegklicken.
import { useState } from 'react'
import type { Diet } from '../core/diet.ts'
import { readDish } from '../core/dishes.ts'
import { ideas as ideasFor, type Idea } from '../core/ideas.ts'
import { planDish, type NewDish } from '../core/plan.ts'
import { thisMonth } from './dates.ts'
import type { Go } from './go.ts'
import { fillLinks } from './links.ts'
import { newId, today, useStore } from './store.ts'
import { Heading, Icon, IconButton, Sheet, useToast } from './ui.tsx'

export function Ideas({ go, onClose }: { go: Go; onClose: () => void }) {
  const store = useStore(), toast = useToast(), s = store.settings, [text, setText] = useState(''), [page, setPage] = useState(0), [more, setMore] = useState(false)
  const mine = store.plan.filter((e) => !e.date), fresh = s.suggest ? ideasFor({ recipes: store.recipes, plan: store.plan, today: today(), diet: s.diet as Diet, month: thisMonth(), hidden: s.noIdeas, page, count: 5 }) : []
  const said = (label: string, seq: number) => toast({ text: label, undo: () => store.undo(seq) })
  const add = (dish: NewDish) => { const { title, records } = planDish(dish, null, [], { recipes: store.recipes, servings: s.servings, by: store.backend.me.id, newId }); said(`${title} gemerkt`, store.do(`${title} gemerkt`, records)); fillLinks(records) }
  const set = (label: string, patch: Record<string, unknown>) => said(label, store.do(label, [{ type: 'setting', id: 'app', patch }]))
  // Ein eigenes Rezept merkt es sich selbst, ein bekanntes Gericht steht in den Einstellungen des Haushalts
  const never = (i: Idea) => { const label = `${i.title} wird nicht mehr vorgeschlagen`; if (i.recipeId) said(label, store.do(label, [{ type: 'recipe', id: i.recipeId, patch: { blocked: true } }])); else set(label, { noIdeas: [...s.noIdeas, i.title].slice(-200) }) }
  const blocked = [...store.recipes.filter((r) => r.blocked).map((r) => ({ title: r.title, back: () => { const label = `${r.title} wird wieder vorgeschlagen`; said(label, store.do(label, [{ type: 'recipe', id: r.id, patch: { blocked: null } }])) } })), ...s.noIdeas.map((title) => ({ title, back: () => set(`${title} wird wieder vorgeschlagen`, { noIdeas: s.noIdeas.filter((x) => x !== title) }) }))]
  const dish = readDish(text)
  return (
    <Sheet tall label="Ideen" onClose={onClose}>
      <form className="relative" onSubmit={(e) => { e.preventDefault(); if (dish) add(dish); setText('') }}><Icon name="plus" size={22} className="absolute inset-y-0 left-4 my-auto text-blue" /><input className="field !pl-11" aria-label="Neue Idee, Name oder Link" placeholder="Name oder Link" autoComplete="off" enterKeyHint="done" value={text} onChange={(e) => setText(e.target.value)} />{dish && <button className="icon absolute inset-y-0 right-1 my-auto text-blue" aria-label="Hinzufügen"><Icon name="check" size={24} /></button>}</form>
      {mine.length > 0 && <><Heading>Eure Ideen</Heading><ul className="card m-0 list-none px-4 py-0">{mine.map((e) => (
        <li key={e.id} className="row !gap-1">
          <button className="min-h-12 min-w-0 flex-1 py-1.5 leading-tight font-medium wrap-anywhere hyphens-auto" onClick={() => go.dish({ entry: e.id })}>{e.title}</button>
          <button className="link px-2" onClick={() => go.place({ title: e.title, ids: [e.id] })}>Einplanen</button>
          <IconButton name="trash" label={`${e.title} entfernen`} size={22} className="-mr-2 text-mute" onClick={() => said(`${e.title} entfernt`, store.do(`${e.title} entfernt`, [{ type: 'plan', id: e.id, patch: null }]))} />
        </li>))}</ul></>}
      {fresh.length > 0 && <><div className="flex items-end justify-between"><Heading>Vorschläge</Heading><button className="link -mb-1" onClick={() => setPage(page + 1)}>Andere zeigen</button></div><ul className="card m-0 list-none px-4 py-0">{fresh.map((i) => (
        <li key={i.title} className="row !gap-1">
          <button className="flex min-h-12 min-w-0 flex-1 items-center gap-3 py-1.5 leading-tight" aria-label={`${i.title} merken`} onClick={() => add({ title: i.title, ...(i.recipeId && { recipeId: i.recipeId }) })}><span className="grid size-9 shrink-0 place-items-center rounded-full bg-sun"><Icon name="plus" size={20} /></span><span className="min-w-0 font-medium">{i.title}{i.why && <span className="block text-sm font-normal text-mute">{i.why}</span>}</span></button>
          <IconButton name="x" label={`${i.title} nicht mehr vorschlagen`} size={20} className="-mr-2 text-mute" onClick={() => never(i)} />
        </li>))}</ul><p className="m-0 pt-2 text-sm text-mute">Plus merkt das Gericht, ✕ schlägt es nie wieder vor.</p></>}
      {blocked.length > 0 && <><button className="link mt-4" aria-expanded={more} onClick={() => setMore(!more)}>{blocked.length} nicht mehr vorgeschlagen<Icon name={more ? 'caret-down' : 'caret-right'} size={18} className="ml-1" /></button>{more && <ul className="card m-0 list-none px-4 py-0">{blocked.map((b) => <li key={b.title} className="row"><span className="min-w-0 flex-1">{b.title}</span><button className="link" onClick={b.back}>Wieder zeigen</button></li>)}</ul>}</>}
    </Sheet>
  )
}
