// Was ein Haushalt speichern darf. Eine Stelle für Handy und Server.
// Neuer Bereich oder neues Feld: hier eintragen, dann fließt es durch Abgleich, Verlauf, Rückgängig und Sicherung.
// Alles andere weist der Server ab, damit nie Fremdes oder Riesiges in den Daten landet.
import { COURSES } from './course.ts'
import { MARKS } from './marks.ts'
import { eachField, HOUSEHOLD_SETTINGS, valid } from './settings.ts'

type Check = (v: unknown) => boolean
const text = (max: number): Check => (v) => typeof v === 'string' && v.length <= max
const number = (min: number, max: number): Check => (v) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max
const flag: Check = (v) => typeof v === 'boolean'
const oneOf = (...options: string[]): Check => (v) => typeof v === 'string' && options.includes(v)
const listOf = (max: number, check: Check): Check => (v) => Array.isArray(v) && v.length <= max && v.every(check)
const shape = (fields: Record<string, Check>, needed: string[] = []): Check => (v) => typeof v === 'object' && v !== null && !Array.isArray(v) && needed.every((k) => k in v) && Object.entries(v).every(([k, x]) => x === undefined || (Object.hasOwn(fields, k) && fields[k]!(x)))
const day: Check = (v) => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v)
const id: Check = (v) => typeof v === 'string' && /^[\w-]{1,64}$/.test(v)
const own: Check = (v) => id(v) && !(v as string).startsWith('undo-') // „undo-“ vergibt nur der Server, sonst ließe sich etwas aus dem Verlauf verstecken
// Nur echte Webadressen: "javascript:" und Ähnliches käme sonst als Link in die App
export const isWebLink = (v: unknown): v is string => { if (typeof v !== 'string' || v.length > 2000) return false; try { return /^https?:$/.test(new URL(v).protocol) } catch { return false } }
const image: Check = (v) => (isWebLink(v) && v.startsWith('https:')) || (typeof v === 'string' && /^\/api\/bild\/[\w-]{8,64}$/.test(v))

const amount = shape({ value: number(0, 1e7), unit: text(20), dimension: oneOf('mass', 'volume', 'count', 'other'), spoon: flag }, ['value', 'unit', 'dimension'])
const ingredient = shape({ name: text(120), amount, note: text(200), prep: text(200), staple: flag, raw: text(400) }, ['name'])
const course = oneOf(...COURSES.map((c) => c.id))

export const MODEL: Record<string, Record<string, Check>> = {
  // Ein Gericht an einem Tag. Pflicht ist nur der Titel, date leer = Idee
  plan: { date: day, title: text(120), course, recipeId: id, servings: number(1, 99), cook: id, cooked: flag, shop: flag, note: text(500), by: id },
  // Ein Rezept darf auch nur aus Titel und Link bestehen
  recipe: { title: text(200), source: oneOf('own', 'cookidoo', 'web', 'ai'), url: isWebLink, imageUrl: image, servings: number(1, 99), minutes: number(1, 6000), difficulty: oneOf('einfach', 'mittel', 'schwer'), tags: listOf(20, text(40)), course, ingredients: listOf(150, ingredient), steps: listOf(100, text(3000)), notes: text(5000), rating: number(1, 5), favorite: flag, blocked: flag, lastCooked: day, by: id },
  pantry: { name: text(120), state: oneOf('have', 'low', 'out'), always: flag, amount, minimum: amount, expires: day, by: id },
  setting: Object.fromEntries(Object.entries(HOUSEHOLD_SETTINGS).map(([key, s]) => [key, (v: unknown) => valid(s, v)])),
}
export const MAX_RECORDS = 500 // je Änderung
export const MAX_FIELDS = 1500 // je Datensatz, nur die Einstellungen haben Felder nach Bedarf

// Gibt den Grund zurück, wenn etwas nicht passt
export function problemWith(records: unknown): string | undefined {
  if (!Array.isArray(records) || !records.length || records.length > MAX_RECORDS) return 'Umfang'
  for (const r of records as { type?: unknown; id?: unknown; patch?: unknown }[]) {
    const fields = typeof r?.type === 'string' && Object.hasOwn(MODEL, r.type) ? MODEL[r.type] : undefined
    if (!fields) return 'Bereich'
    if (!id(r.id)) return 'Kennung'
    if (r.patch === null) continue
    if (typeof r.patch !== 'object' || Array.isArray(r.patch)) return 'Aufbau'
    for (const [key, v] of Object.entries(r.patch as object)) {
      const check = Object.hasOwn(fields, key) ? fields[key] : r.type === 'setting' ? eachField(HOUSEHOLD_SETTINGS, key) : undefined
      if (!check || (v !== null && !check(v))) return `${r.type as string}.${key.slice(0, 40)}`
    }
  }
  return undefined
}

// ── Übergabe an Bring! ──────────────────────────────────────────────────────
const marks = listOf(3, oneOf(...MARKS.map((m) => m.id)))
const words = listOf(60, text(200)), amounts = listOf(20, shape({ value: number(-1e7, 1e7), unit: text(20), dimension: oneOf('mass', 'volume', 'count', 'other'), spoon: flag }, ['value', 'unit', 'dimension']))
const need = shape({
  itemId: text(120), name: text(120), known: flag, state: text(20), checked: flag, marks, hint: text(200), notes: words, dishes: words,
  parts: listOf(100, shape({ source: text(80), dish: text(200), variant: text(80), amounts }, ['source', 'variant', 'amounts'])), total: listOf(20, shape({ variant: text(80), amounts }, ['variant', 'amounts'])), delta: listOf(20, shape({ variant: text(80), amounts }, ['variant', 'amounts'])),
}, ['itemId', 'name', 'state', 'checked', 'notes', 'dishes', 'parts', 'total', 'delta'])
export const validNeeds = listOf(500, need)
const job = shape({ sendId: own, listUuid: id, needs: validNeeds, removed: listOf(500, text(80)), ledger: number(0, Number.MAX_SAFE_INTEGER), showDishes: flag }, ['sendId', 'listUuid', 'needs', 'removed', 'ledger', 'showDishes'])
export const validJob = (v: unknown): boolean => job(v)
const listJob = shape({ opId: own, label: text(200), items: listOf(500, text(200)), parts: listOf(10, shape({ listUuid: id, changes: listOf(500, shape({ itemId: text(200), spec: text(191), uuid: id, operation: oneOf('TO_PURCHASE', 'TO_RECENTLY', 'REMOVE', 'ATTRIBUTE_UPDATE'), marks, was: text(200) }, ['itemId', 'spec', 'operation'])) }, ['listUuid', 'changes'])) }, ['opId', 'label', 'items', 'parts'])
export const validListJob = (v: unknown): boolean => listJob(v)
export const validId = id
