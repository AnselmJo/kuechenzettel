// Vom Wochenplan zur Einkaufsliste: sammeln, zusammenfassen, Vorräte abziehen.
import { addDays } from './import.ts'
import { convert } from './stock.ts'
import type { Amount, Ingredient, PantryItem, PlanEntry, Recipe } from './types.ts'
import type { Catalog } from '../bring/catalog.ts'
import type { Mark } from './marks.ts'
import { nameKey } from './names.ts'
import { formatAmount, sameKind, scaleAmount, subtractAmounts, sumAmounts } from './units.ts'

// Was für ein Gericht schon an Bring! ging. Schlüssel: Gericht + Artikel + Variante.
export interface SentRow { source: string; itemId: string; variant: string; amounts: Amount[] }

export interface NeedPart { source: string; dish?: string; variant: string; amounts: Amount[]; note?: string }

export type NeedState = 'new' | 'more' | 'less' | 'home' | 'sent' | 'pantry' | 'staple' // home: beim Durchgehen abgewählt, haben wir noch

export interface Need {
  itemId: string
  name: string
  known: boolean
  parts: NeedPart[] // gesamter Bedarf je Gericht
  total: { variant: string; amounts: Amount[] }[] // nach Abzug der Vorräte
  delta: { variant: string; amounts: Amount[] }[] // davon noch nicht gesendet
  notes: string[]
  dishes: string[]
  state: NeedState
  checked: boolean
  marks?: Mark[] // so in Bring! markieren
  hint?: string
}

export interface NeedSource { id: string; dish?: string; date?: string; factor?: number; ingredients: Ingredient[] }
// Was beim Durchgehen abgewählt wurde: Artikel und bis zu welchem Tag das gilt. Eine Liste für die ganze Planung, nicht je Gericht
export type Have = Record<string, string>
// Es zählen nur Tage, die eine Planung erreichen kann. Alles andere wäre für immer abgewählt
const lasting = (day: string, today: string) => /^\d{4}-\d\d-\d\d$/.test(day) && day >= today && day <= addDays(today, 60)
export const stillHave = (have: Have, today: string): Have => Object.fromEntries(Object.entries(have).filter(([, day]) => lasting(day, today)))
// „Pastinakenchip“ und „Pastinakenchips“ sind dasselbe
export const haveUntil = (have: Have, itemId: string): string | undefined => { const key = nameKey(itemId); return Object.entries(have).filter(([k]) => nameKey(k) === key).map(([, day]) => day).sort().at(-1) }

export function sourcesFromPlan(entries: PlanEntry[], recipes: Map<string, Recipe>, from: string, to: string): NeedSource[] {
  return entries.flatMap((e) => {
    const recipe = e.recipeId ? recipes.get(e.recipeId) : undefined
    if (!recipe || !e.date || e.date < from || e.date > to || e.cooked || e.shop === false) return []
    const factor = e.servings && recipe.servings ? e.servings / recipe.servings : 1
    return [{ id: e.id, dish: e.title || recipe.title, date: e.date, factor, ingredients: recipe.ingredients }]
  })
}

// Bei Flüssigkeiten schreibt Cookidoo Gramm. Eingekauft wird in Millilitern.
const LIQUID = /^(milch|wasser|sahne|rahm|buttermilch|hafermilch|mandelmilch|soja ?milch|soya milch|kokosmilch|brühe|gemüsebrühe|bouillon|rotwein|weisswein|weißwein|orangensaft|apfelsaft|saft|öl|olivenöl|kaffeerahm|kochsahne)$/i
const toLiquid = (name: string, a: Amount): Amount => (a.dimension === 'mass' && LIQUID.test(name) ? { value: a.value, unit: 'ml', dimension: 'volume' } : a)

export interface DemandInput {
  sources: NeedSource[]
  catalog: Catalog
  pantry?: PantryItem[]
  staples?: string[]
  sent?: SentRow[] // was schon an diese Liste ging
  have?: Have
  removed?: Iterable<string> // Gerichte, die gesendet und danach aus dem Plan genommen wurden
}

export function buildDemand({ sources, catalog, pantry = [], staples = [], sent: allSent = [], removed = [], have = {} }: DemandInput): Need[] {
  // Nur was zum gewählten Zeitraum gehört. Andere Tage bleiben unberührt.
  const gone = new Set(removed)
  const active = new Set(sources.map((s) => s.id)), dates = new Map(sources.map((s) => [s.id, s.date]))
  const until = new Map(Object.entries(have).sort(([, a], [, b]) => (a < b ? -1 : 1)).map(([item, day]) => [nameKey(item), day]))
  const sent = allSent.filter((r) => active.has(r.source) || gone.has(r.source))
  const stapleKeys = new Set(staples.flatMap((s) => [nameKey(s), nameKey(catalog.find(s).name)]))
  const needs = new Map<string, Need>()

  for (const source of sources) {
    for (const ing of source.ingredients) {
      if (!ing.name) continue
      const hit = catalog.find(ing.name)
      const key = nameKey(hit.itemId)
      let need = needs.get(key)
      if (!need) {
        need = { itemId: hit.itemId, name: hit.name, known: hit.known, parts: [], total: [], delta: [], notes: [], dishes: [], state: 'new', checked: true }
        needs.set(key, need)
      }
      const amount = ing.amount && toLiquid(hit.name, scaleAmount(ing.amount, source.factor ?? 1))
      const variant = hit.variant ?? ''
      const part = need.parts.find((p) => p.source === source.id && p.variant === variant)
      if (part) { if (amount) part.amounts = sumAmounts([...part.amounts, amount]) }
      else need.parts.push({ source: source.id, ...(source.dish && { dish: source.dish }), variant, amounts: amount ? [amount] : [] })
      if (ing.note && !need.notes.includes(ing.note)) need.notes.push(ing.note)
      if (source.dish && !need.dishes.includes(source.dish)) need.dishes.push(source.dish)
      if (ing.staple || stapleKeys.has(nameKey(ing.name)) || stapleKeys.has(nameKey(hit.name))) { need.state = 'staple'; need.checked = false; need.hint = 'Grundzutat' }
    }
  }

  // Schon Gesendetes, dessen Gericht nicht mehr geplant ist, ergibt "weniger"
  for (const row of sent) {
    if (needs.has(nameKey(row.itemId))) continue
    needs.set(nameKey(row.itemId), { itemId: row.itemId, name: catalog.label(row.itemId), known: true, parts: [], total: [], delta: [], notes: [], dishes: [], state: 'less', checked: true })
  }

  const weigh = (need: Need): void => {
    need.total = []; need.delta = []
    const rows = sent.filter((r) => nameKey(r.itemId) === nameKey(need.itemId))
    const variants = [...new Set([...need.parts, ...rows].map((p) => p.variant))]
    const stock = pantry.find((p) => nameKey(catalog.find(p.name).itemId) === nameKey(need.itemId))
    const wanted = need.parts.flatMap((p) => p.amounts)[0], has = stock?.amount && stock.amount.value > 0 ? toLiquid(need.name, stock.amount) : undefined
    const usable = has && (wanted ? convert(need.name, has, wanted) ?? has : has)
    let left = usable ? [usable] : []
    let covered = false
    for (const variant of variants) {
      const parts = need.parts.filter((p) => p.variant === variant)
      const gross = sumAmounts(parts.flatMap((p) => p.amounts))
      const mine = rows.filter((r) => r.variant === variant)
      const already = sumAmounts(mine.flatMap((r) => r.amounts))
      // Vorräte nur vom noch Offenen abziehen, sonst zählt Gekauftes doppelt
      let net = gross
      if (left.length && need.state !== 'staple') {
        const open = subtractAmounts(gross, already).filter((a) => a.value > 0)
        const used = open.flatMap((a) => { const s = left.find((l) => sameKind(l, a)); return s ? [{ ...a, value: Math.min(a.value, s.value) }] : [] })
        if (used.length) { net = subtractAmounts(gross, used); left = subtractAmounts(left, used); covered = true }
      }
      if (net.length || parts.some((p) => !p.amounts.length)) need.total.push({ variant, amounts: net })
      const delta = subtractAmounts(net, already)
      const unsentWithoutAmount = parts.some((p) => !p.amounts.length && !mine.some((r) => r.source === p.source))
      if (delta.length || unsentWithoutAmount) need.delta.push({ variant, amounts: delta })
    }
    if (need.state === 'staple') { if (!need.delta.length && rows.length) { need.state = 'sent'; need.hint = 'Schon gesendet' } return }
    const values = need.delta.flatMap((d) => d.amounts.map((a) => a.value))
    if (!need.delta.length) {
      need.checked = false
      const all = rows.length > 0
      need.state = all ? 'sent' : 'pantry'
      need.hint = all ? 'Schon gesendet' : stock?.amount ? `${formatAmount(stock.amount)} im Vorrat` : 'Im Vorrat'
    } else if (values.length && values.every((n) => n < 0)) {
      need.state = 'less'
      need.hint = 'Weniger gebraucht'
    } else if (stock?.always) {
      need.state = 'pantry'
      need.checked = false
      need.hint = 'Immer da'
    } else if (rows.length) {
      need.state = 'more'
      need.hint = 'Nur der Rest'
    } else if (stock && stock.state === 'have' && !stock.amount) {
      need.state = 'pantry'
      need.checked = false
      need.hint = 'Laut Vorrat da'
    } else if (covered) need.hint = `${formatAmount(stock!.amount!)} schon da`
  }
  for (const need of needs.values()) {
    const all = need.parts, day = until.get(nameKey(need.itemId)), had = (p: NeedPart) => (dates.get(p.source) ?? '9') <= day!
    weigh(need)
    if (!day || !need.checked) continue
    if (need.state === 'less') { need.state = 'sent'; need.checked = false; continue } // soll stehen bleiben
    if (!all.some(had)) continue
    // Abgewähltes gilt als versorgt: es zählt nur, was davon schon gesendet war. Bleibt nichts übrig, steht es mit voller Menge als „haben wir“ da
    const row = (p: NeedPart) => sent.find((r) => r.source === p.source && r.variant === p.variant && nameKey(r.itemId) === nameKey(need.itemId))
    need.parts = all.flatMap((p) => { const r = had(p) ? row(p) : undefined; return !had(p) ? [p] : r ? [{ ...p, amounts: r.amounts }] : [] })
    const dishes = need.dishes
    need.dishes = dishes.filter((d) => need.parts.some((p) => p.dish === d))
    weigh(need)
    if (need.checked && (need.state as NeedState) !== 'less') continue
    need.parts = all; need.dishes = dishes; need.checked = true; delete need.hint
    weigh(need)
    need.state = 'home'; need.checked = false; need.hint = 'Haben wir'
  }
  const rank: Record<NeedState, number> = { new: 0, more: 0, less: 1, home: 2, pantry: 3, staple: 4, sent: 5 }
  return [...needs.values()].sort((a, b) => rank[a.state] - rank[b.state] || a.name.localeCompare(b.name, 'de'))
}

// Merkt sich, was beim Durchgehen abgewählt wurde, bis zum letzten Tag der Planung. Wieder angehakt heißt: doch kaufen.
// Heraus kommt nur, was sich ändert, null heißt vergessen
export function decide(have: Have, needs: Need[], to: string, today: string): Record<string, string | null> {
  const out: Record<string, string | null> = {}, now = stillHave(have, today)
  for (const item of Object.keys(have)) if (!Object.hasOwn(now, item)) out[item] = null
  for (const { itemId, state, checked } of needs) {
    const key = nameKey(itemId), known = Object.keys(now).filter((k) => nameKey(k) === key), before = haveUntil(now, itemId) ?? ''
    if (checked ? state === 'home' || state === 'sent' : itemId.length <= 80 && (state === 'new' || state === 'more' || state === 'less')) {
      for (const k of known) out[k] = null
      if (!checked && now[itemId] === (to > before ? to : before)) delete out[itemId]
      else if (!checked) out[itemId] = to > before ? to : before
    }
  }
  return out
}

// Buchhaltung nach dem Senden: diese Gerichte sind jetzt versorgt.
// Eingetipptes gehört zu keinem Gericht und wird nie nachgerechnet, sonst wüchse das Buch mit jedem Artikel
export function bookSent(before: SentRow[], done: Need[], removed: Iterable<string> = []): SentRow[] {
  const gone = new Set(removed)
  const items = new Set(done.map((n) => nameKey(n.itemId)))
  const sources = new Set(done.flatMap((n) => n.parts.map((p) => p.source)))
  const keep = before.filter((r) => !(items.has(nameKey(r.itemId)) && (gone.has(r.source) || sources.has(r.source))))
  return [...keep, ...done.flatMap((n) => n.parts.filter((p) => !p.source.startsWith('import:')).map(({ source, variant, amounts }) => ({ source, itemId: n.itemId, variant, amounts })))]
}
