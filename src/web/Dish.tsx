// Ein Gericht, ein Blatt: aus Woche, Ideen, Rezepten und Einkauf dasselbe. Öffnet sofort alles.
import { useRef, useState, type ReactNode } from 'react'
import { COURSES, courseName } from '../core/course.ts'
import { unsuitable, type Diet } from '../core/diet.ts'
import { exportRecipe } from '../core/export.ts'
import { isCookidoo, normalizeUrl, parseRecipe } from '../core/import.ts'
import { isWebLink } from '../core/model.ts'
import { nameKey } from '../core/names.ts'
import { consumption } from '../core/pantry.ts'
import { recipeRecord } from '../core/plan.ts'
import { seasonal } from '../core/season.ts'
import type { Recipe } from '../core/types.ts'
import { formatAmount, scaleAmount } from '../core/units.ts'
import { longDay, shortDate, thisMonth } from './dates.ts'
import type { Go } from './go.ts'
import type { SymbolName } from './symbols.ts'
import { fillLinks, loading } from './links.ts'
import { needsForItems, useSend } from './shop.ts'
import { newId, today, useStore } from './store.ts'
import { Avatar, copy, Icon, Sheet, Stepper, useToast } from './ui.tsx'

type Open = 'menu' | 'cook' | 'course' | 'link' | 'ingredients'
const SOURCE: Record<Recipe['source'], string> = { own: 'eigenes Rezept', cookidoo: 'aus Cookidoo', web: 'aus dem Netz', ai: 'von der KI' }

export function Dish({ of, go, onClose }: { of: { entry?: string; recipe?: string }; go: Go; onClose: () => void }) {
  const store = useStore(), toast = useToast(), send = useSend(), s = store.settings
  const e = store.plan.find((x) => x.id === of.entry), r = store.recipeMap.get(e?.recipeId ?? of.recipe ?? '')
  const [own, setOwn] = useState(r?.servings ?? s.servings), [open, setOpen] = useState<Open>()
  if (!e && !r) return null
  const title = e?.title ?? r!.title, servings = e ? e.servings ?? r?.servings ?? s.servings : own, factor = r?.servings ? servings / r.servings : 1
  const list = r?.ingredients ?? [], bare = !r?.url && !list.length && !r?.steps?.length
  const wrong = unsuitable(list.map((i) => i.name), s.diet as Diet), season = s.season && r ? seasonal(list, thisMonth()) : []
  const facts = [r?.minutes && `${r.minutes} Min.`, r?.difficulty, season.length > 0 && `hat Saison: ${season.slice(0, 2).join(', ')}`].filter(Boolean).join(' · ')
  const flip = (what: Open) => setOpen(open === what ? undefined : what)

  const setEntry = (label: string, patch: Record<string, unknown>) => store.do(label, [{ type: 'plan', id: e!.id, patch }])
  const setRecipe = (label: string, patch: Record<string, unknown>) => store.do(label, [{ type: 'recipe', id: r!.id, patch }])
  // Kommt zu einem bloßen Namen etwas dazu, entsteht daraus ein Rezept
  const extend = (label: string, more: Partial<Recipe>) => {
    const id = newId()
    const seq = r ? setRecipe(label, JSON.parse(JSON.stringify(more)) as Record<string, unknown>) : store.do(label, [recipeRecord({ title, source: 'own', ingredients: [], ...(e?.course && { course: e.course }), ...more }, id, store.backend.me.id), { type: 'plan', id: e!.id, patch: { recipeId: id, servings } }])
    if (more.url) fillLinks([{ type: 'recipe', id: r?.id ?? id, patch: { url: more.url } }])
    setOpen(undefined); toast({ text: label, undo: () => store.undo(seq) })
  }
  const both = (label: string, patch: Record<string, unknown>) => { const seq = store.do(label, [...(e ? [{ type: 'plan', id: e.id, patch }] : []), ...(r ? [{ type: 'recipe', id: r.id, patch }] : [])]); toast({ text: label, undo: () => store.undo(seq) }) }
  const cooked = () => {
    if (e!.cooked) return void setEntry(`${title} doch nicht gekocht`, { cooked: null })
    const use = r && s.pantry ? consumption(r, factor, store.pantry, store.catalog) : []
    const seq = store.do(`${title} gekocht`, [{ type: 'plan', id: e!.id, patch: { cooked: true } }, ...(r ? [{ type: 'recipe', id: r.id, patch: { lastCooked: today() } }] : []), ...use.map((u) => ({ type: 'pantry', id: u.id, patch: u.patch as Record<string, unknown> }))])
    toast({ text: use.length ? `Gekocht. Vorrat angepasst: ${use.map((u) => u.name).join(', ')}` : 'Gekocht', undo: () => store.undo(seq) })
  }
  const shop = () => { onClose(); void send(needsForItems(list.map((i) => ({ ...i, ...(i.amount && { amount: scaleAmount(i.amount, factor) }) })), `import:${newId()}`, title).map((n) => ({ ...n, checked: !s.staples.some((x) => nameKey(x) === nameKey(n.name)) }))) }
  const remove = () => {
    const seq = e ? store.do(`${title} entfernt`, [{ type: 'plan', id: e.id, patch: null }]) : store.do(`${title} gelöscht`, [{ type: 'recipe', id: r!.id, patch: null }])
    onClose(); toast({ text: e ? `${title} entfernt` : `${title} gelöscht`, undo: () => store.undo(seq) })
  }
  const say = (text: string) => { setOpen(undefined); toast({ text }) }
  const item = (label: string, onClick: () => void) => <button className="row !min-h-12" onClick={onClick}>{label}</button>
  const tool = (icon: SymbolName, label: string, onClick: () => void, look = 'text-blue') => <button className={`btn min-w-13 flex-1 !px-0 ${look}`} aria-label={label} title={label} onClick={onClick}><Icon name={icon} size={28} /></button>

  const menu = open === 'menu' && <div className="pb-2">
    {e && list.length > 0 && item(e.shop === false ? 'Wieder einkaufen' : 'Nicht einkaufen', () => { setEntry(e.shop === false ? 'Wird eingekauft' : 'Wird nicht eingekauft', { shop: e.shop === false ? null : false }); say(e.shop === false ? 'Zutaten zählen wieder mit' : 'Zutaten werden nicht eingekauft') })}
    {e?.date && item(`Noch ein Gericht am ${longDay(e.date)}`, () => { const { date } = e; onClose(); go.tab('week'); go.type(date!) })}
    {item(`Gang: ${courseName(e?.course ?? r?.course) || 'Hauptgericht'}`, () => setOpen('course'))}
    {r && item('Duplizieren', () => { const seq = store.do(`${r.title} dupliziert`, [recipeRecord({ ...r, title: `${r.title} (Kopie)`, source: 'own' }, newId(), store.backend.me.id)]); setOpen(undefined); toast({ text: 'Kopie liegt bei den Rezepten', undo: () => store.undo(seq) }) })}
    {r && item('Als Text kopieren', async () => say((await copy(exportRecipe(r))) ? 'Kopiert' : 'Kopieren hat nicht geklappt'))}
    {r && item(r.blocked ? 'Wieder vorschlagen' : 'Nicht mehr vorschlagen', () => { setRecipe('Vorschlag geändert', { blocked: r.blocked ? null : true }); say(r.blocked ? 'Wird wieder vorgeschlagen' : 'Wird nicht mehr vorgeschlagen') })}
  </div>
  const more = <><button className="btn min-w-13 flex-1 !px-0 text-bad" aria-label={e ? 'Aus der Woche löschen' : 'Rezept löschen'} title="Löschen" onClick={remove}><Icon name="trash" size={26} /></button><button className="btn min-w-13 flex-1 !px-0" aria-label="Mehr" aria-expanded={open === 'menu'} onClick={() => flip('menu')}><Icon name="dots-three" size={26} /></button></>
  const heart = r && <button className={`icon -my-2.5 -mr-2.5 ml-auto ${r.favorite ? 'text-blue' : 'text-mute/60'}`} aria-label="Favorit" aria-pressed={Boolean(r.favorite)} onClick={() => setRecipe(r.favorite ? `${r.title} kein Favorit mehr` : `${r.title} ist Favorit`, { favorite: r.favorite ? null : true })}><Icon name="heart" size={22} fill={Boolean(r.favorite)} /></button>
  const cook = e?.date && store.members.length > 1 && <button className="icon -my-1 !size-12" aria-label={e.cook ? `${store.member(e.cook)?.name ?? 'Jemand'} kocht. Ändern` : 'Wer kocht?'} onClick={() => setOpen('cook')}>{e.cook ? <Avatar who={store.member(e.cook)} size={42} /> : <span className="grid size-10.5 place-items-center rounded-full border-2 border-dashed border-mute text-mute"><Icon name="user-plus" size={22} /></span>}</button>
  const footer = <>{menu}<div className="flex items-center gap-2">{e?.date ? <>
    <button className={`btn min-w-13 flex-1 !px-0 ${e.cooked ? 'btn-go' : 'text-blue'}`} aria-label="Gekocht" title="Gekocht" aria-pressed={Boolean(e.cooked)} onClick={cooked}><Icon name="check" size={28} /></button>
    {tool('calendar-move', 'Verschieben', () => go.place({ title, ids: [e.id] }))}
  </> : <>
    <button className="btn btn-go min-w-0 flex-[2.2]" onClick={() => go.place({ title, ...(e ? { ids: [e.id] } : { recipeId: r!.id, servings: own }) })}>Einplanen</button>
    {!e && list.length > 0 && tool('shopping-cart-simple', 'Zutaten an Bring!', shop)}
  </>}{more}</div></>

  return (
    <Sheet tall label={title} onClose={onClose} footer={footer}
      title={<Title key={title} title={title} onSave={(name) => both(`${name} umbenannt`, { title: name })} />} actions={cook}>
      {r?.imageUrl && <Photo key={r.imageUrl} src={r.imageUrl} />}
      {(r || (e?.course && e.course !== 'main')) && <div className="-mt-1 flex items-center gap-2 pb-3 text-sm text-mute"><span>{[e?.course && e.course !== 'main' && courseName(e.course), facts].filter(Boolean).join(' · ')}</span>{heart}</div>}
      {wrong.length > 0 && <p className="m-0 pb-3 font-semibold text-warn">Nicht {s.diet}: {wrong.join(', ')}</p>}
      {open === 'course' && <div className="flex flex-wrap gap-2 pb-4" role="group" aria-label="Gang">{COURSES.map((c) => <button key={c.id} className="chip" aria-pressed={(e?.course ?? r?.course ?? 'main') === c.id} onClick={() => { both(`${title}: ${c.name}`, { course: c.id }); setOpen(undefined) }}>{c.name}</button>)}</div>}
      {open === 'cook' && <Sheet label="Wer kocht?" onClose={() => setOpen(undefined)}><div className="card px-4">{[...store.members, undefined].map((m) => <button key={m?.id ?? 'niemand'} className="row !min-h-16" aria-pressed={e?.cook === m?.id} onClick={() => { setEntry(m ? `${m.name} kocht ${title}` : `Niemand kocht ${title}`, { cook: m?.id ?? null }); setOpen(undefined) }}>{m ? <Avatar who={m} size={42} /> : <span className="grid size-10.5 place-items-center rounded-full bg-soft"><Icon name="x" size={22} /></span>}<span className="flex-1 font-semibold">{m?.name ?? 'Niemand'}</span>{e?.cook === m?.id && <Icon name="check" size={24} className="text-blue" />}</button>)}</div></Sheet>}
      {r?.url && <a className="btn btn-go w-full" href={r.url} target="_blank" rel="noreferrer">{isCookidoo(r.url) ? 'In Cookidoo öffnen' : 'Rezept öffnen'}<Icon name="arrow-up-right" size={24} /></a>}
      {r && loading.has(r.id) && <p className="wait m-0 pt-3 text-mute" role="status">Rezept wird gelesen …</p>}

      {list.length > 0 && <>
        <div className="flex items-center justify-between pt-4"><h2 className="m-0 text-lg font-bold">Zutaten</h2><Stepper label="Portionen" value={servings} onChange={(n) => (e ? setEntry('Portionen geändert', { servings: n }) : setOwn(n))} /></div>
        {e?.shop === false && <p className="m-0 pb-1 text-sm text-mute">Werden nicht eingekauft</p>}
        <ul className="card m-0 mt-2 list-none px-4 py-1">{list.map((i, k) => <li key={k} className="grid grid-cols-[5rem_1fr] gap-3 border-t border-line py-2 leading-snug first:border-t-0"><span className="text-mute tabular-nums">{i.amount ? formatAmount(scaleAmount(i.amount, factor)) : ''}</span><span>{i.name}{(i.note || i.prep) && <span className="text-sm text-mute">, {[i.note, i.prep].filter(Boolean).join(', ')}</span>}</span></li>)}</ul>
      </>}
      {r?.steps && r.steps.length > 0 && <><h2 className="m-0 pt-5 pb-1 text-lg font-bold">Zubereitung</h2><ol className="m-0 grid gap-2.5 pl-6">{r.steps.map((x, k) => <li key={k} className="list-decimal pl-1 leading-normal marker:text-mute">{x}</li>)}</ol></>}

      {open === 'link' && <LinkForm onSave={(url) => extend('Link hinzugefügt', { url, source: isCookidoo(url) ? 'cookidoo' : 'web' })} />}
      {open === 'ingredients' && <IngredientsForm onSave={(got) => extend('Zutaten hinzugefügt', got)} title={title} servings={servings} />}
      {!list.length && open !== 'link' && open !== 'ingredients' && <div className="grid justify-items-start pt-1">{bare && <button className="link" onClick={() => setOpen('link')}>Link hinzufügen</button>}<button className="link" onClick={() => setOpen('ingredients')}>Zutaten hinzufügen</button></div>}

      {!bare && <div className="mt-5 border-t border-line pt-1">
        {e && r?.notes && <p className="m-0 pt-3 whitespace-pre-wrap">{r.notes}</p>}
        <Note key={e?.id ?? r!.id} value={(e ? e.note : r!.notes) ?? ''} label={e ? 'Notiz für diesen Tag' : 'Notiz'} onSave={(text) => (e ? setEntry('Notiz geändert', { note: text || null }) : setRecipe('Notiz geändert', { notes: text || null }))} />
        {r && <><div className="row"><span className="flex-1">Bewertung</span><span className="-mr-2.5 flex" role="group" aria-label="Bewertung">{[1, 2, 3, 4, 5].map((n) => <button key={n} className={`grid size-11 place-items-center ${n <= (r.rating ?? 0) ? 'text-blue' : 'text-line'}`} aria-label={`${n} von 5`} aria-pressed={n === r.rating} onClick={() => setRecipe('Bewertung geändert', { rating: n === r.rating ? null : n })}><Icon name="star" size={22} fill /></button>)}</span></div>
          <p className="m-0 border-t border-line pt-3 text-sm text-mute">{[SOURCE[r.source], r.lastCooked && `zuletzt gekocht am ${shortDate(r.lastCooked)}`].filter(Boolean).join(' · ')}</p></>}
      </div>}
    </Sheet>
  )
}

const Form = ({ onSubmit, children }: { onSubmit: () => void; children: ReactNode }) => <form className="grid gap-2 pt-2 pb-3" onSubmit={(e) => { e.preventDefault(); onSubmit() }}>{children}<button className="btn btn-go">Fertig</button></form>

// Der Name ist ein Feld: antippen und ändern. Lange Namen brechen um
function Title({ title, onSave }: { title: string; onSave: (title: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const done = () => { const t = ref.current!.value.replace(/\s+/g, ' ').trim(); if (!t) ref.current!.value = title; else if (t !== title) onSave(t) }
  return <textarea ref={ref} rows={1} maxLength={120} aria-label="Name, antippen zum Ändern" enterKeyHint="done" defaultValue={title} className="field-sizing-content block w-full resize-none rounded-xl border-0 bg-transparent p-0 text-xl leading-tight font-bold underline decoration-line decoration-dotted decoration-2 underline-offset-4 outline-none focus:bg-card focus:px-2 focus:py-1 focus:no-underline" onBlur={done} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } if (e.key === 'Escape') { e.preventDefault(); e.currentTarget.value = title; e.currentTarget.blur() } }} />
}
function Photo({ src }: { src: string }) { const [gone, setGone] = useState(false); return gone ? null : <img src={src} alt="" referrerPolicy="no-referrer" onError={() => setGone(true)} className="mb-3 block h-44 w-full rounded-[20px] object-cover" /> }
function LinkForm({ onSave }: { onSave: (url: string) => void }) {
  const [text, setText] = useState(''), [bad, setBad] = useState(false)
  const save = () => { const url = normalizeUrl(/https?:\/\/\S+/.exec(text)?.[0] ?? (/^[\w-]+(\.[\w-]+)+\//.test(text.trim()) ? `https://${text.trim()}` : '')); if (isWebLink(url)) onSave(url); else setBad(true) }
  return <Form onSubmit={save}><input className="field" inputMode="url" autoFocus aria-label="Link" placeholder="Link einfügen" value={text} onChange={(e) => { setText(e.target.value); setBad(false) }} />{bad && <p className="m-0 text-sm text-bad" role="alert">Das ist kein Link. Er beginnt mit https://</p>}</Form>
}
// Ein Feld für alles: Zutaten je Zeile, dahinter darf die Zubereitung stehen
function IngredientsForm({ title, servings, onSave }: { title: string; servings: number; onSave: (got: Partial<Recipe>) => void }) {
  const [text, setText] = useState(''), got = parseRecipe(`Rezept: ${title}\nPortionen: ${servings}\nZutaten:\n${text}`)
  return <Form onSubmit={() => { if (got?.ingredients.length) onSave({ ingredients: recipeRecord(got, 'x', 'x').patch!.ingredients as Recipe['ingredients'], servings: got.servings ?? servings, ...(got.steps && { steps: got.steps }) }) }}><textarea className="field" rows={6} autoFocus aria-label="Zutaten" placeholder={'250 g Linsen\n1 Dose Kokosmilch'} value={text} onChange={(e) => setText(e.target.value)} />{text.trim() && <p className="m-0 text-sm text-mute">{got?.ingredients.length ?? 0} {got?.ingredients.length === 1 ? 'Zutat' : 'Zutaten'} für {servings} Portionen erkannt</p>}</Form>
}
function Note({ value, label, onSave }: { value: string; label: string; onSave: (text: string) => void }) {
  return <textarea className="field-sizing-content block min-h-12 w-full resize-none border-0 bg-transparent p-0 py-3 outline-none placeholder:text-mute" aria-label={label} placeholder={`${label} …`} defaultValue={value} onBlur={(e) => { const t = e.target.value.trim(); if (t !== value) onSave(t) }} />
}
