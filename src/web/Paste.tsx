// Einfügen: ein Feld für alles. Darunter steht, was erkannt wurde, ein Tipp ändert es.
import { useEffect, useMemo, useRef, useState } from 'react'
import { prompts } from '../core/ai.ts'
import { courseName } from '../core/course.ts'
import type { Need } from '../core/demand.ts'
import { unsuitable, type Diet } from '../core/diet.ts'
import { exportPantry, exportWeek } from '../core/export.ts'
import { addDays, isCookidoo, parseImport, parseLine, toIngredient, type ImportOptions, type ImportResult } from '../core/import.ts'
import { visibleLists } from '../core/lists.ts'
import { flipMark, type Mark } from '../core/marks.ts'
import { nameKey } from '../core/names.ts'
import { addDishes, knownRecipe, linkTitle, weekDays, type NewDish } from '../core/plan.ts'
import { reconcile } from '../core/reconcile.ts'
import type { ParsedItem, Recipe } from '../core/types.ts'
import { formatAmount } from '../core/units.ts'
import { shortDate, shortDay } from './dates.ts'
import type { Go, Tab } from './go.ts'
import { fillLinks, readLink } from './links.ts'
import { needsForItems, useSend } from './shop.ts'
import { newId, today, useStore } from './store.ts'
import { copy, Heading, Icon, IconButton, LinkOut, MarkPicker, Sheet, useToast } from './ui.tsx'

const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`
const found = (r: ImportResult): string => {
  switch (r.kind) {
    case 'list': return `${r.lists.flatMap((l) => l.items).length} Artikel`
    case 'dishes': return many(r.dishes.length, 'Gericht', 'Gerichte')
    case 'links': return many(r.links.length, 'Link zu einem Rezept', 'Links zu Rezepten')
    case 'recipes': return many(r.recipes.length, 'Rezept', 'Rezepte')
    case 'week': return `Woche mit ${many(r.days.length, 'Gericht', 'Gerichten')}${r.extra ? ` und ${many(r.extra.length, 'Rezept', 'Rezepten')}` : ''}`
    case 'empty': return 'Nichts erkannt. Am besten je Zeile ein Artikel oder Gericht.'
  }
}

// from: die offene Seite. Fehlt sie, kommt der Text aus einer anderen App
const rowOf = (n: Need) => `${n.parts[0]?.source} ${n.itemId}`
export function Paste({ text: initial, from, list: opened, go, onClose }: { text: string; from?: Tab; list?: string | undefined; go: Go; onClose: () => void }) {
  const store = useStore(), toast = useToast(), send = useSend(), s = store.settings
  const [text, setText] = useState(initial), [as, setAs] = useState<ImportOptions['as']>(), [skip, setSkip] = useState<string[]>([]), [fixes, setFixes] = useState<Record<string, string>>({}), [weeks, setWeeks] = useState(0), [list, setList] = useState(opened), [marks, setMarks] = useState<Mark[]>([]), [pages, setPages] = useState<Record<string, Recipe | null>>({}), [busy, setBusy] = useState(false)
  const result = useMemo(() => parseImport(text, { today: today(), ...(from && { from }), ...(as && { as }) }), [text, from, as])
  const fill = (t: string) => { setText(t); if (!t) { setAs(undefined); setSkip([]); setFixes({}); setWeeks(0) } }
  const finish = (label: string, records: ReturnType<typeof addDishes>, tab: Tab) => {
    if (records.length) { const seq = store.do(label, records); fillLinks(records); toast({ text: label, undo: () => store.undo(seq) }) } else toast({ text: 'Das gibt es schon' })
    onClose(); go.tab(tab)
  }

  // ── Einkaufsliste ──
  const listOf = (name?: string) => store.lists.find((l) => l.name.toLowerCase() === name?.toLowerCase())
  const groups = result.kind !== 'list' ? [] : result.lists.map((l) => ({ to: listOf(l.target), name: l.target, rows: l.items.map((i) => { const key = `${i.raw}|${i.name}`, fix = fixes[key]; return { key, line: fix ?? i.raw, item: fix === undefined ? i : parseLine(fix), flip: skip.includes(key) } }).map((r) => ({ ...r, on: r.item?.check === 'Kein Name erkannt' ? r.flip : !r.flip })) }))
  const chosen = groups.flatMap((g) => g.rows).filter((r) => r.on && r.item).length, lists = visibleLists(store.lists, s.lists, s.hiddenLists, store.main), target = list ?? store.main
  const make = () => { const wish = new Map<Need, string>(), from = new Map<string, string[]>(), needs = groups.flatMap((g) => { const on = g.rows.flatMap((r) => (r.on && r.item ? [{ key: r.key, item: toIngredient(r.item) }] : [])), made = needsForItems(on.map((r) => r.item)).map((n) => ({ ...n, marks })); for (const n of made) from.set(rowOf(n), on.filter((r) => needsForItems([r.item])[0]?.itemId === n.itemId).map((r) => r.key)); if (g.to) for (const n of made) wish.set(n, g.to.listUuid); return made }); return { needs, wish, from } }
  // Was schon draufsteht, wird zusammengezählt. Das Ergebnis steht vorher da, gerechnet wie beim Senden
  const joined = new Map(groups.length ? groups.flatMap((g) => { const at = store.items.get(g.to?.listUuid ?? target) ?? []; return g.rows.flatMap((r) => { if (!r.item) return []; const [n] = needsForItems([toIngredient(r.item)]), there = n && at.find((i) => nameKey(i.itemId) === nameKey(n.itemId)); if (!there) return []; const after = reconcile({ needs: [{ ...n!, checked: true }], purchase: at, showDishes: s.showDishes }).changes.find((c) => c.operation === 'TO_PURCHASE')?.spec; return [[r.key, after && after !== there.specification ? `steht schon drauf, zusammen ${after}` : 'steht schon drauf'] as [string, string]] }) }) : [])
  // Geht nur ein Teil durch, verliert das Gesendete seinen Haken
  const shop = async () => { const { needs, wish, from } = make(); setBusy(true); if (await send(needs, { target, wish: (n) => wish.get(n), onSent: (done) => { const keys = done.flatMap((n) => from.get(rowOf(n)) ?? []); setSkip((s) => [...s.filter((k) => !keys.includes(k)), ...keys.filter((k) => !s.includes(k))]) } })) onClose(); setBusy(false) }

  // ── Gerichte ──
  const dishes: (NewDish & { date?: string })[] = result.kind === 'dishes' ? result.dishes : result.kind === 'links' ? result.links.map((url) => ({ title: '', url })) : result.kind === 'recipes' ? result.recipes.map((recipe) => ({ title: recipe.title, recipe, ...(recipe.url && { url: recipe.url }) }))
    : result.kind === 'week' ? result.days.map((d) => ({ ...d, date: addDays(d.date, weeks * 7) })) : []
  const to = result.kind === 'week' || (result.kind === 'dishes' ? from !== 'recipes' : result.kind === 'links' && from === 'week') ? 'week' : 'recipes', first = dishes[0]
  const urls = dishes.flatMap((d) => (d.url && !d.title && !d.recipe && !knownRecipe(d, store.recipes) ? [d.url] : [])).slice(0, 5), waits = urls.join(' ')
  useEffect(() => { let on = true; for (const url of waits.split(' ').filter(Boolean)) void readLink(url).then((page) => { if (on) setPages((p) => ({ ...p, [url]: page ?? null })) }); return () => { on = false } }, [waits])
  const name = (d: NewDish) => d.title || knownRecipe(d, store.recipes)?.title || (d.url ? pages[d.url]?.title || (pages[d.url] === null && result.kind === 'links' && result.title) || linkTitle(d.url) : '') // die Seite weiß es besser als der Text drum herum
  const only = result.kind === 'links' && to === 'recipes' && dishes.length === 1 ? knownRecipe(first!, store.recipes) : undefined // Bekanntes gleich öffnen
  const take = () => {
    if (only) { onClose(); return go.dish({ recipe: only.id }) }
    const context = { recipes: store.recipes, servings: s.servings, by: store.backend.me.id, newId }, records = addDishes(dishes.map((d) => ({ ...d, title: name(d) === (d.url && linkTitle(d.url)) ? d.title : name(d) })), to, store.plan, context)
    if (result.kind !== 'week') return finish(dishes.length === 1 ? `${name(first!)} ${to === 'week' ? 'gemerkt' : 'gespeichert'}` : `${dishes.length} ${to === 'week' ? 'Ideen gemerkt' : 'Rezepte gespeichert'}`, records, to)
    // extra: Rezepte aus demselben Text ohne passenden Tag
    finish(`${many(dishes.length, 'Gericht', 'Gerichte')} ab ${shortDate(first!.date!)}`, [...records, ...addDishes((result.extra ?? []).map((recipe) => ({ title: recipe.title, recipe })), 'recipes', [], context)], 'week')
  }

  const button = result.kind === 'list' ? <button className="btn btn-go w-full" disabled={busy || !chosen} onClick={() => void shop()}>{busy ? 'Wird gesendet …' : `${chosen} an Bring!`}</button>
    : first && <button className="btn btn-go w-full" onClick={take}>{only ? 'Öffnen' : result.kind === 'week' ? 'In die Woche' : to === 'week' ? 'Zu den Ideen' : 'Zu den Rezepten'}</button>
  const other = result.kind === 'list' ? 'dishes' : result.kind === 'dishes' ? 'list' : undefined
  return (
    <Sheet label={from === 'shopping' && (!text || result.kind === 'list') ? 'Liste schreiben' : 'Einfügen'} tall={!text.trim()} onClose={onClose} footer={button}>
      <textarea aria-label="Text oder Link einfügen" className="field block resize-none !py-3" rows={text ? 3 : 4} placeholder={from === 'shopping' ? '2 Tomatenmark\nMilch 1 l\nBrot' : 'Gerichte, Einkaufsliste, Rezept, Woche oder Link'} data-first={from === 'shopping' || undefined} value={text} onChange={(e) => fill(e.target.value)} />
      {text.trim() ? <p className="m-0 flex min-h-13 flex-wrap items-center gap-x-1.5" role="status"><b>{found(result)}</b>{other && <><span className="text-mute" aria-hidden="true">·</span><button className="link" onClick={() => setAs(other)}>doch {other === 'list' ? 'Einkaufsliste' : 'Gerichte'}?</button></>}</p> : <Empty from={from} fill={fill} go={go} />}

      {groups.length > 0 && <div className="grid gap-3 pb-3">
        {lists.length > 1 && !groups.every((g) => g.to) && <div className="scroll-x" role="group" aria-label="Auf welche Liste?">{lists.map((l) => <button key={l.listUuid} className="chip" aria-pressed={target === l.listUuid} onClick={() => setList(l.listUuid)}>{l.name}</button>)}</div>}
        <div><p className="m-0 pb-2 text-sm text-mute">Alle markieren als</p><MarkPicker marks={marks} label="Alle markieren" onFlip={(m) => setMarks(flipMark(marks, m))} /></div>
      </div>}
      {groups.map((g, k) => <section key={k}>{(g.to || g.name) && <h3 className="m-0 pt-4 pb-2 text-base font-bold">{g.to?.name ?? `${g.name}, kommt auf ${store.lists.find((l) => l.listUuid === (list ?? store.main))?.name ?? 'die Hauptliste'}`}</h3>}
        <div className="card px-4">{g.rows.map((r, i) => <Line key={i} line={r.line} item={r.item} on={r.on} note={(r.on ? joined.get(r.key) : joined.get(r.key)?.split(',')[0])} onToggle={() => setSkip(r.flip ? skip.filter((x) => x !== r.key) : [...skip, r.key])} onFix={(line) => setFixes({ ...fixes, [r.key]: line })} />)}</div></section>)}

      {result.kind === 'week' && <div className="flex items-center justify-between border-t border-line"><IconButton name="caret-left" label="Eine Woche früher" size={20} className="-ml-2.5" onClick={() => setWeeks(weeks - 1)} /><span className="tabular-nums">ab {shortDate(first!.date!)}</span><IconButton name="caret-right" label="Eine Woche später" size={20} className="-mr-2.5" onClick={() => setWeeks(weeks + 1)} /></div>}
      {dishes.length > 0 && <div className="card px-4">{dishes.map((d, k) => { const r = d.recipe, known = to === 'recipes' && knownRecipe(d, store.recipes), wrong = unsuitable((r ?? (d.url ? pages[d.url] : undefined))?.ingredients.map((i) => i.name) ?? [], s.diet as Diet), facts = r && [r.minutes && `${r.minutes} Min.`, r.servings && many(r.servings, 'Portion', 'Portionen'), r.ingredients.map((i) => [i.amount && formatAmount(i.amount), i.name].filter(Boolean).join(' ')).join(', ')].filter(Boolean).join(' · '); return (
        <div key={k} className="row">
          {d.date && <span className="w-14 shrink-0 self-start pt-3.5 text-mute tabular-nums">{d.date === dishes[k - 1]?.date ? '' : shortDay(d.date)}</span>}
          <span className="min-w-0 flex-1 py-2 leading-tight">{d.course && d.course !== 'main' && <span className="mr-1.5 text-sm text-mute">{courseName(d.course)}</span>}{d.url && urls.includes(d.url) && pages[d.url] === undefined ? <span className="wait text-mute">Name wird geladen …</span> : name(d)}
            {(facts || known || (d.url && !isCookidoo(d.url))) && <span className={`mt-0.5 text-sm text-mute ${result.kind === 'week' ? 'block truncate' : 'block'}`}>{facts || (known ? 'gibt es schon' : new URL(d.url!).hostname)}</span>}{wrong.length > 0 && <span className="block text-sm font-semibold text-warn">Nicht {s.diet}: {wrong.slice(0, 3).join(', ')}</span>}</span>
          {d.url && <LinkOut url={d.url} title={name(d)} />}
        </div>) })}</div>}
    </Sheet>
  )
}

// Eine erkannte Zeile. Antippen korrigiert sie, Leeres fällt weg
function Line({ line, item, on, note, onToggle, onFix }: { line: string; item: ParsedItem | undefined; on: boolean; note: string | undefined; onToggle: () => void; onFix: (line: string) => void }) {
  const [edit, setEdit] = useState(false)
  if (!item && !edit) return null
  const save = (text: string) => { setEdit(false); onFix(text.trim()) }
  if (edit || !item) return <form className="row py-1" onSubmit={(e) => { e.preventDefault(); save(e.currentTarget.querySelector('input')!.value) }}><input className="field" aria-label="Zeile ändern" autoFocus autoComplete="off" enterKeyHint="done" defaultValue={line} onBlur={(e) => save(e.target.value)} /></form>
  return (
    <div className="row">
      <input type="checkbox" className="check" aria-label={item.name} checked={on} onChange={onToggle} />
      <button className={`flex min-h-12 min-w-0 flex-1 items-center gap-3 ${on ? '' : 'text-mute'}`} aria-label={`${item.name} ändern`} onClick={() => setEdit(true)}>
        <span className="min-w-0 flex-1 py-1.5 leading-tight">{item.name}{item.check && <span className="block text-sm text-warn">{item.check}</span>}{note && <span className="block text-sm text-blue">{note}</span>}</span>
        <span className="max-w-[45%] text-right text-sm text-mute">{[item.amount && formatAmount(item.amount), item.note].filter(Boolean).join(', ')}</span>
      </button>
    </div>
  )
}

// Noch nichts eingefügt: Fragen für die KI, von der Woche aus auch der Weg hinaus
function Empty({ from, fill, go }: { from: Tab | undefined; fill: (text: string) => void; go: Go }) {
  const pick = useRef<HTMLInputElement>(null), [photo, setPhoto] = useState<File>(), [reading, setReading] = useState(false)
  const store = useStore(), toast = useToast(), { servings, weekStart } = store.settings, diet = store.settings.diet as Diet
  const days = weekDays(today(), 0, weekStart), week = store.plan.filter((e) => e.date && days.includes(e.date)).sort((a, b) => a.date!.localeCompare(b.date!)), stock = store.pantry.filter((p) => p.state !== 'out')
  const row = (label: string, text: string, said: string) => <button key={label} className="row" onClick={async () => toast({ text: (await copy(text)) ? said : 'Kopieren hat nicht geklappt' })}><span className="flex-1">{label}</span><Icon name="copy" size={20} className="text-blue" /></button>
  const ask = (label: string, prompt: string) => row(label, prompt, 'Kopiert. Jetzt in deine KI einfügen, die Antwort dann hier')
  const list = ask('Einkaufsliste aus Text oder Foto', prompts.list)
  const open = async (file: File) => {
    if (file.type.startsWith('image/')) return setPhoto(file)
    setReading(true)
    try { const text = await (await import('./pdf.ts')).readPdf(file); if (text) fill(text.slice(0, 50_000)); else toast({ text: 'In diesem PDF stehen nur Bilder. Mach ein Foto davon und schick es an deine KI', tone: 'bad' }) }
    catch (error) { console.warn('PDF', error); toast({ text: error instanceof Error && /echte App/.test(error.message) ? error.message : 'Dieses PDF lässt sich nicht lesen. Kopiere den Text daraus und füge ihn hier ein', tone: 'bad' }) }
    setReading(false)
  }
  // Erst kopieren, dann teilen: manche KI-Apps nehmen neben dem Foto keinen Text an
  const share = async (file: File) => {
    const copied = await copy(from === 'shopping' ? prompts.list : prompts.recipe), said = copied ? 'Frage kopiert. Füge sie bei deiner KI zum Foto ein' : 'Kopieren hat nicht geklappt'
    if (!navigator.canShare?.({ files: [file] })) return toast({ text: copied ? 'Frage kopiert. Öffne deine KI und häng das Foto dort an' : said })
    try { await navigator.share({ files: [file] }); toast({ text: said }) } catch (error) { if ((error as Error).name !== 'AbortError') toast({ text: 'Teilen hat nicht geklappt. Öffne deine KI und häng das Foto dort an', tone: 'bad' }) }
  }
  return <>
    {from === 'shopping' && <p className="m-0 pt-3 text-mute">Je Zeile ein Artikel, gern mit Menge. Was schon auf der Liste steht, wird zusammengezählt.</p>}
    {from !== 'shopping' && <button className="link gap-2 pt-1" onClick={() => go.open('phone')}><Icon name="share" size={22} />Aus Cookidoo hierher teilen</button>}
    <Heading>Aus PDF oder Foto</Heading>
    <input ref={pick} type="file" accept="application/pdf,image/*" className="hidden" aria-label="PDF oder Foto wählen" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void open(file) }} />
    {photo ? <div className="card p-4"><p className="m-0 pb-3">Texte auf Fotos liest deine KI. Schick ihr das Foto, füge die kopierte Frage dazu ein und hol die Antwort hierher.</p><button className="btn btn-go w-full" onClick={() => void share(photo)}><Icon name="share" size={22} />Foto an deine KI</button></div>
      : <button className="btn w-full" disabled={reading} onClick={() => pick.current?.click()}><Icon name="image" size={22} className="text-blue" />{reading ? 'Wird gelesen …' : 'PDF oder Foto wählen'}</button>}
    <Heading>Frage für deine KI kopieren</Heading>
    <div className="card px-4">{from === 'shopping' ? list : <>
      {ask('Woche, nur Namen', prompts.ideas('', 7, diet))}
      {ask('Woche mit Rezepten', prompts.week('', 7, servings, diet))}
      {ask('Rezept aus Text oder Foto', prompts.recipe)}
      {list}
      {store.settings.pantry && stock.length > 0 && ask('Kochen mit Vorräten', prompts.pantry(exportPantry(stock), servings, diet))}
    </>}</div>
    {from === 'week' && week.length > 0 && <><Heading>Weitergeben</Heading><div className="card px-4">{row('Diese Woche als Text kopieren', exportWeek(week.map((e) => { const url = e.recipeId && store.recipeMap.get(e.recipeId)?.url; return { date: e.date!, title: e.title, ...(e.course && { course: e.course }), ...(url && { url }) } })), 'Woche kopiert')}</div></>}
    {store.backend.examples && <><Heading>Im Entwurf ausprobieren</Heading><div className="flex flex-wrap gap-2 pt-1">{Object.entries(store.backend.examples).map(([name, t]) => <button key={name} className="chip" onClick={() => fill(t)}>{name}</button>)}</div></>}
  </>
}
