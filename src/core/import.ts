// Das eine Importfeld: erkennt selbst, ob Link, Liste, Rezept oder Wochenplan.
import { readCourse, type Course } from './course.ts'
import { nameIn, parseDishes, type Dish } from './dishes.ts'
import type { Ingredient, ParsedItem, Recipe } from './types.ts'
import { formatAmount, readAmount, readTrailingAmount } from './units.ts'
import { cleanName } from './names.ts'

export interface ImportList { target?: string; items: ParsedItem[] }
export interface ImportDay { date: string; title: string; course?: Course; url?: string; recipe?: Recipe }
export type ImportResult =
  | { kind: 'empty' }
  | { kind: 'links'; links: string[]; title?: string } // title: aus dem Text drum herum, nur falls die Seite keinen Namen hergibt
  | { kind: 'list'; lists: ImportList[] }
  | { kind: 'recipes'; recipes: Recipe[] }
  | { kind: 'dishes'; dishes: Dish[] } // nur Namen, höchstens mit Link
  | { kind: 'week'; days: ImportDay[]; extra?: Recipe[] } // extra: Rezepte ohne passenden Tag

const URL_RE = /https?:\/\/[^\s<>()\[\]"']+[^\s<>()\[\]"'.,;:!?]/g
const BULLET = /^\s*(?:(?:[-*•–—·▢☐☑✓✔□▪◦‣►➤→]|\[[ xX]?\])\s*)+|^\s*\d{1,2}[.)]\s+(?=\D)/
// „1. Schneiden“ und „Schritt 2: Kochen“ ohne die Zahl. „1.500 ml Wasser“ und „1.5 kg“ sind keine Schrittnummern
export const unnumbered = (s: string) => s.replace(/^(?:schritt\s*)?\d+[.):](?:\s+|(?=\p{L}))/iu, '')
const EMOJI = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu

const plain = (line: string) =>
  line.replace(EMOJI, '').replace(/\*\*|__|`/g, '').replace(/\u00a0|\u202f/g, ' ').replace(/[\u2044]/g, '/').trimEnd()

// ── Eine Zeile ──────────────────────────────────────────────────────────────

// Untertitel: Menge herauslösen, der Rest bleibt Text
function readSpec(spec: string): { amount?: ParsedItem['amount']; note?: string; prep?: string } {
  let amount: ParsedItem['amount']
  const rest: string[] = []
  for (const part of spec.split(/,(?!\d)|;|·|•/).map((p) => p.trim()).filter(Boolean)) {
    if (!amount) {
      const hit = readAmount(part)
      if (hit) { amount = hit.amount; if (hit.rest) rest.push(hit.rest); continue }
    }
    rest.push(part)
  }
  const cleaned = cleanName(`x, ${rest.join(', ')}`)
  return { amount, note: cleaned.note, prep: cleaned.prep }
}

export function parseLine(input: string): ParsedItem | undefined {
  const raw = plain(input).trim()
  let s = raw.replace(BULLET, '').trim().replace(/\s+/g, ' ')
  if (!s) return undefined
  let spec = ''
  const cells = s.split(/\s*[|\t]\s*/).filter((c) => c !== '')
  if (cells.length > 1) {
    // Spalten: Name | Untertitel, aber auch Menge | Einheit | Name
    const first = readAmount(cells[0]!)
    const glued = cells.length > 2 ? readAmount(`${cells[0]} ${cells[1]}`) : undefined
    if (glued && !glued.rest && !first?.rest) { s = cells[2]!; spec = [`${cells[0]} ${cells[1]}`, ...cells.slice(3)].join(', ') }
    else if (first && !first.rest) { s = cells[1]!; spec = [cells[0], ...cells.slice(2)].join(', ') }
    else { s = cells[0]!; spec = cells.slice(1).join(', ') }
  } else {
    const split = /^([^:()\d]{2,40}?)\s*(?::|\s[–—-])\s+(.+)$/.exec(s)
    if (split && !readAmount(s)) { s = split[1]!; spec = split[2]! }
  }

  let amount: ParsedItem['amount']
  const front = readAmount(s)
  if (front && front.rest) { amount = front.amount; s = front.rest }
  else if (!front) {
    const back = readTrailingAmount(s)
    if (back) { amount = back.amount; s = back.rest }
  }
  const c = cleanName(s)
  if (!amount) { const back = readTrailingAmount(c.name); if (back?.rest) { amount = back.amount; c.name = back.rest } } // "Eier 6 Bio"
  const notes = [c.note], preps = [c.prep]
  if (spec) {
    const extra = readSpec(spec)
    amount ??= extra.amount
    notes.push(extra.note)
    preps.push(extra.prep)
  }
  // "1 Dose Tomaten (400 g)": Packungsgröße merken
  let note = notes.filter(Boolean).join(', ') || undefined
  let prep = preps.filter(Boolean).join(', ') || undefined
  if (!amount && note) {
    // "Sahne, laktosefrei, 2 Becher"
    const parts = note.split(', ')
    const at = parts.findIndex((p) => readAmount(p)?.rest === '')
    if (at >= 0) { amount = readAmount(parts[at]!)!.amount; parts.splice(at, 1); note = parts.join(', ') || undefined }
  }
  if (!amount && prep) {
    // "Sahne (200 g)" ist eine Menge, "1 Zwiebel (60 g)" nicht
    const hit = readAmount(prep)
    if (hit && !hit.rest) { amount = hit.amount; prep = undefined }
  } else if (amount && prep && /^(Dose|Glas|Becher|Pck\.|Beutel|Flasche|Tüte|Netz)$/.test(amount.unit)) {
    const size = readAmount(prep.replace(/^à\s*/, ''))
    if (size && !size.rest && (size.amount.dimension === 'mass' || size.amount.dimension === 'volume')) {
      note = [`à ${formatAmount(size.amount)}`, note].filter(Boolean).join(', ')
      prep = undefined
    }
  }
  // "3 Knoblauchzehen" darf auf der Liste nicht zu "Knoblauch 3" werden, das wären drei Knollen
  if (/^knoblauchzehen?$/i.test(c.name)) { c.name = 'Knoblauch'; if (amount?.unit === '') amount = { ...amount, unit: 'Zehe', dimension: 'other' } }
  const item: ParsedItem = { raw, name: c.name, ...(amount && { amount }), ...(note && { note }), ...(prep && { prep }) }
  const why = doubt(item)
  return why ? { ...item, check: why } : item
}

function doubt(item: ParsedItem): string | undefined {
  const { name } = item
  if (!name) return 'Kein Name erkannt'
  if (!/\p{L}{2}/u.test(name)) return 'Kein Name erkannt'
  if (/[?]|\bod\.|\boder\b/i.test(item.raw)) return 'Mehrere Möglichkeiten'
  if (name.split(' ').length > 5 || name.length > 45) return 'Sieht nach einem Satz aus'
  if (/\d/.test(name) && !/type|\bu\d\b|\d\s?%/i.test(name)) return 'Zahl im Namen'
  return undefined
}

// ── Mehrere Artikel in einer Zeile ──────────────────────────────────────────

const looksLikeNote = (s: string) => {
  if (readAmount(s)?.rest === '') return true
  const c = cleanName(`x, ${s}`)
  if (!c.note) return true // reine Zubereitung
  if (/^(vom|von|für|aus|ohne|mit|zum|zur|nicht|kein|möglichst|am besten|gerne|am liebsten|falls|wenn|oder|und|nur|ca\.?|mind\.?|je|à)\s/i.test(s)) return true
  return /^(bio|tk|frisch|getrocknet|gemahlen|gerieben|geräuchert|ganz|stückig|passiert|natur|light|mager|fettarm|mild|scharf|süß|rot|gelb|grün|weiß|reif|gemischt|entsteint|ungesalzen|gesalzen|vegan|vegetarisch|\w+frei|(?:fest|mehlig)\s?kochend|type? ?\d+|\d+[.,]?\d*\s?%.*)$/i.test(s.trim())
}

export function splitItems(line: string): string[] {
  const s = plain(line).replace(BULLET, '').trim()
  if (/^salz (?:und|&|\+) (?:frisch gemahlener )?(?:schwarzer )?pfeffer\b/i.test(s)) return ['Salz', 'Pfeffer']
  if (/[|\t]/.test(s) || /^[^,;]{2,40}:\s/.test(s)) return [line]
  const parts = s.split(/;|,(?!\d)(?![^(]*\))|\s\+\s/).map((p) => p.trim()).filter(Boolean)
  if (parts.length < 2) return [line]
  // "Sahne, laktosefrei, 2 Becher" ist ein Artikel, "Milch, Eier, Brot" sind drei
  const out: string[] = []
  for (const part of parts) {
    if (out.length && looksLikeNote(part)) out[out.length - 1] += `, ${part}`
    else out.push(part)
  }
  // letzte Aufzählung mit "und": "Milch, Eier und Brot"
  const last = out[out.length - 1]!
  const and = /^(\S+(?: \S+){0,3}) und (\S+(?: \S+){0,3})$/i.exec(last)
  if (out.length > 1 && and) out.splice(-1, 1, and[1]!, and[2]!)
  // Lange Zusätze ("Butter, und etwas mehr zum Einfetten") nicht zerreißen
  return out.length > 1 && out.every((p) => p.split(' ').length <= 6) ? out : out.length > 1 ? [line] : out
}

// ── Liste ───────────────────────────────────────────────────────────────────

const CHATTER = /^(hier (ist|sind|kommt|findest)|gerne?[,!. ]|klar[,!. ]|natürlich|viel spaß|guten appetit|lass(t)? (es )?|möchtest du|soll ich|wenn du|das sind|insgesamt|hallo|hi[,! ]|liebe grüße|danke|bitte (noch )?(kaufen|mitbringen|besorgen)|kannst du|bringst du|einkaufsliste|zutaten(liste)?:?$|wir brauchen)/i

function csvHeader(line: string): string[] | undefined {
  const sep = line.includes(';') ? ';' : line.includes('\t') ? '\t' : line.includes('|') ? '|' : line.includes(',') ? ',' : ''
  if (!sep) return undefined
  const cells = line.split(sep).map((c) => c.replace(/["*]/g, '').trim().toLowerCase())
  return cells.some((c) => /^(artikel|name|zutat|produkt|item)$/.test(c)) ? [sep, ...cells] : undefined
}

export function parseList(text: string): ImportList[] {
  const lists: ImportList[] = [{ items: [] }]
  const lines = text.split(/\r?\n/)
  let header: string[] | undefined, column = ''
  for (const [index, source] of lines.entries()) {
    const line = plain(source).trim()
    if (!line || /^[-=_*|:\s]+$/.test(line)) continue
    const heading = /^#{1,6}\s*(.+?):?$/.exec(line)
    if (heading) {
      const name = heading[1]!.trim()
      if (/^(einkaufsliste|zutaten|liste)$/i.test(name)) continue
      lists.push({ target: name, items: [] })
      continue
    }
    if (!header && index < 6) {
      const found = csvHeader(line)
      if (found) { header = found; continue }
    }
    let current = lists[lists.length - 1]!
    if (header) {
      const [sep, ...names] = header
      const cells = line.split(sep!).map((c) => c.replace(/^"|"$/g, '').trim())
      const get = (re: RegExp) => { const i = names.findIndex((n) => re.test(n)); return i >= 0 ? cells[i] ?? '' : '' }
      const name = get(/^(artikel|name|zutat|produkt|item)$/), target = get(/^(liste|einkaufsliste|laden|geschäft|markt)$/)
      if (target && target !== column) { column = target; current = lists.find((l) => l.target === target) ?? lists[lists.push({ target, items: [] }) - 1]! }
      if (name) {
        const amount = [get(/^(menge|anzahl|amount)$/), get(/^(einheit|unit)$/)].filter(Boolean).join(' ')
        const item = parseLine([name, [amount, get(/^(notiz|zusatz|untertitel|details|bemerkung|spec)$/)].filter(Boolean).join(', ')].filter(Boolean).join(' | '))
        if (item) current.items.push({ ...item, raw: line })
        continue
      }
    }
    if (!BULLET.test(line) && (CHATTER.test(line) || /^[^\d|,;]{2,40}:$/.test(line))) continue // Zwischenüberschrift, Höflichkeiten
    for (const part of splitItems(line)) {
      const item = parseLine(part)
      if (item) current.items.push(item)
    }
  }
  return lists.filter((l) => l.items.length)
}

// ── Rezepte ─────────────────────────────────────────────────────────────────

const H = '^\\s*(?:#{1,6}\\s*)?'
const RECIPE_START = new RegExp(`${H}(?:rezept(?:name|titel)?|gericht|titel)\\s*:\\s*(.+)$`, 'i')
const INGREDIENTS = new RegExp(`${H}(?:die )?zutaten(?:liste)?\\b(?:\\s*(?:\\(|für)?\\s*(?:für\\s*)?(\\d+)\\s*(?:portionen|personen|pers\\.?|stück)\\)?)?\\s*:?\\s*$`, 'i')
const STEPS = new RegExp(`${H}(?:die )?(?:zubereitung(?:sschritte)?|anleitung|schritte|so geht'?s|arbeitsschritte)\\s*:?\\s*$`, 'i')
const FIELD = /^\s*(portionen|personen|für|zeit|dauer|zubereitungszeit|gesamtzeit|schwierigkeit(?:sgrad)?|kategorien?|tags|schlagwörter|link|quelle|url|notizen?|tipps?|bild|gang)\s*:\s*(.+)$/i

export const parseMinutes = (text: string): number | undefined => {
  const h = /(\d+(?:[.,]\d+)?)\s*(?:std|stunden?|h)\b/i.exec(text)
  const min = /(\d+)\s*(?:min|minuten?|m)\b/i.exec(text)
  const total = (h ? Number(h[1]!.replace(',', '.')) * 60 : 0) + (min ? Number(min[1]) : 0)
  return total || (/^\d+$/.test(text.trim()) ? Number(text) : undefined)
}

export function parseRecipe(text: string): Recipe | undefined {
  const recipe = readRecipe(text)
  return recipe.title && (recipe.ingredients.length || recipe.steps?.length) ? recipe : undefined
}

function readRecipe(text: string): Recipe {
  const recipe: Recipe = { title: '', source: 'own', ingredients: [] }
  const steps: string[] = []
  let part: 'head' | 'ingredients' | 'steps' = 'head'
  for (const source of text.split(/\r?\n/)) {
    const line = plain(source).trim()
    if (!line || /^[-=_*]{3,}$/.test(line)) continue
    const start = RECIPE_START.exec(line)
    if (start) { recipe.title = start[1]!.trim(); continue }
    const ing = INGREDIENTS.exec(line)
    if (ing) { part = 'ingredients'; if (ing[1]) recipe.servings = Number(ing[1]); continue }
    if (STEPS.test(line)) { part = 'steps'; continue }
    const field = FIELD.exec(line)
    if (field && (part === 'head' || /^(link|quelle|url|notiz|tipp|bild|kategorie|tags)/i.test(field[1]!))) { applyField(recipe, field[1]!.toLowerCase(), field[2]!.trim()); continue }
    if (part === 'head') {
      const facts = line.split(/\s*[|·•,]\s*/), count = facts.map((f) => /^(?:für\s+)?(\d+)\s*(?:portionen|personen)$/i.exec(f)?.[1]).find(Boolean), time = facts.find((f) => /^(?:(?:ca\.|etwa|zeit:?|dauer:?)\s*)*\d[\d\s,.]*(?:min|std|stunde|h\b)[\p{L}.\s\d]*$/iu.test(f)) // „Für 4 Personen | ca. 35 Minuten“
      if (count) recipe.servings = Number(count)
      if (time) recipe.minutes = parseMinutes(time)!
      if (count || time) continue
      if (!recipe.title && !CHATTER.test(line)) recipe.title = line.replace(/^#{1,6}\s*/, '').replace(/:$/, '').trim()
    } else if (part === 'ingredients') {
      if (/^#{1,6}\s|^[^\d|,;]{2,40}:$/.test(line)) continue // "Für die Sauce:"
      for (const p of splitItems(line)) { const item = parseLine(p); if (item) recipe.ingredients.push(item) }
    } else {
      const step = unnumbered(line.replace(BULLET, '')).trim()
      if (step && !CHATTER.test(step)) steps.push(step)
    }
  }
  if (steps.length) recipe.steps = steps
  return recipe
}

function applyField(recipe: Recipe, name: string, value: string) {
  if (/^(portionen|personen|für)/.test(name)) { const n = /\d+/.exec(value); if (n) recipe.servings = Number(n[0]) }
  else if (/zeit|dauer/.test(name)) recipe.minutes = parseMinutes(value)
  else if (/^schwierig/.test(name)) recipe.difficulty = /leicht|einfach|gering/i.test(value) ? 'einfach' : /schwer|aufwändig|hoch|fortgeschritten/i.test(value) ? 'schwer' : 'mittel'
  else if (/^(kategorie|tags|schlagw)/.test(name)) recipe.tags = value.split(/[,;#]/).map((t) => t.trim()).filter(Boolean)
  else if (/^(link|quelle|url)/.test(name)) { const url = value.match(URL_RE)?.[0]; if (url) recipe.url = url }
  else if (/^(notiz|tipp)/.test(name)) recipe.notes = [recipe.notes, value].filter(Boolean).join('\n')
  else if (name === 'gang') { const { course } = readCourse(`${value}: `); if (course) recipe.course = course }
  else if (name === 'bild') { const url = value.match(URL_RE)?.[0]; if (url) recipe.imageUrl = url }
}

export function parseRecipes(text: string): Recipe[] {
  const lines = text.split(/\r?\n/)
  const starts = lines.flatMap((l, i) => (RECIPE_START.test(plain(l)) ? [i] : []))
  const blocks = starts.length > 1
    ? starts.map((at, i) => lines.slice(at, starts[i + 1]).join('\n'))
    : splitByIngredients(lines)
  return blocks.map(parseRecipe).filter((r): r is Recipe => Boolean(r))
}

// Mehrere Rezepte ohne "Rezept:"-Zeile: jede Zutaten-Überschrift gehört zu
// einem neuen Rezept, der Titel steht in der Überschrift davor.
function splitByIngredients(lines: string[]): string[] {
  const at = lines.flatMap((l, i) => (INGREDIENTS.test(plain(l)) ? [i] : []))
  if (at.length < 2) return [lines.join('\n')]
  const cuts = at.map((i) => { let j = i - 1; while (j > 0 && !/^\s*#{1,6}\s|^\s*\*\*/.test(lines[j]!)) j--; return Math.max(j, 0) })
  return cuts.map((from, i) => lines.slice(from, cuts[i + 1]).join('\n'))
}

// ── Wochenplan ──────────────────────────────────────────────────────────────

const DAYS = ['montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag', 'sonntag']
// ohne Trennzeichen, z. B. diktiert: "29.12. Pizza", "Montag Pizza"
const DAY_LOOSE = new RegExp(`^[\\s#*•-]*(?:(${DAYS.join('|')}|sonnabend)[\\s,]*)?(?:(\\d{1,2})\\.\\s?(\\d{1,2})\\.(\\d{4})?)?\\s+(\\p{L}.*)$`, 'iu')
const DAY = new RegExp(`^[\\s|#*•-]*(?:(${DAYS.join('|')}|sonnabend|mo|di|mi|do|fr|sa|so)\\b\\.?)?[\\s,(]*(?:(?:den )?(\\d{1,2})\\.\\s?(\\d{1,2})\\.?(\\d{2,4})?|(\\d{4})-(\\d{2})-(\\d{2}))?[)\\s*|]*(?::|–|—|-|\\||$)\\s*(.*?)\\s*\\|?\\s*$`, 'i')

export const addDays = (iso: string, days: number) => {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}
export const weekdayOf = (iso: string) => (new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7
export const mondayOf = (iso: string) => addDays(iso, -weekdayOf(iso))

function readDay(line: string, start: string, after = start): { date: string; rest: string } | undefined {
  const text = plain(line).replace(/\s+/g, ' ').slice(0, 500), hit = DAY.exec(text), loose = hit ? null : DAY_LOOSE.exec(text)
  if (!hit && !(loose && (loose[1] || loose[2]))) return undefined
  const [, name, day, month, year, y, m, d, rest = ''] = hit ?? [loose![0], loose![1], loose![2], loose![3], loose![4], undefined, undefined, undefined, loose![5]]
  if (y) return { date: `${y}-${m}-${d}`, rest }
  if (day && month) {
    const base = Number(year ? (year.length === 2 ? `20${year}` : year) : start.slice(0, 4))
    const make = (yy: number) => `${yy}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
    // Jahreswechsel: "02.01." im Dezember meint das nächste Jahr
    return { date: !year && make(base) < addDays(start, -60) ? make(base + 1) : make(base), rest }
  }
  if (!name) return undefined
  const n = name.toLowerCase()
  const index = n === 'sonnabend' ? 5 : DAYS.findIndex((full) => full === n || (n.length === 2 && full.startsWith(n)))
  return index < 0 ? undefined : { date: addDays(after, (index - weekdayOf(after) + 7) % 7), rest }
}

// Wochentage ohne Datum laufen ab dem ersten genannten Tag weiter: Dienstags eingefügt
// meint "Montag bis Sonntag" die ganze nächste Woche, nicht einen Teil dieser.
export function parseWeek(text: string, start: string): { days: ImportDay[]; extra: Recipe[] } {
  const lines = text.split(/\r?\n/)
  // Erst die Tage, danach die Rezepte gesammelt: Rezepte über den Titel zuordnen
  const last = lines.findLastIndex((l) => readDay(l, start)), first = lines.findIndex((l) => INGREDIENTS.test(plain(l)))
  if (first > last && last >= 0) {
    const at = lines.findIndex((l, i) => i > last && RECIPE_START.test(plain(l)))
    const { days } = weekDays(lines.slice(0, at >= 0 ? at : last + 1), start)
    const extra = at >= 0 ? parseRecipes(lines.slice(at).join('\n')) : []
    if (extra.length && days.length > 1) {
      const key = (t: string) => t.toLowerCase().replace(/[^\p{L}\d]/gu, '')
      return { days: days.map((d) => { const i = extra.findIndex((r) => key(r.title) === key(d.title)); return i < 0 ? d : { ...d, recipe: { ...extra.splice(i, 1)[0]!, source: 'ai' as const } } }), extra }
    }
  }
  return weekDays(lines, start)
}

function weekDays(all: string[], start: string): { days: ImportDay[]; extra: Recipe[] } {
  const chunks: { date: string; lines: string[] }[] = []
  let after = start
  for (const line of all) {
    const day = readDay(line, start, after)
    if (day) { after = day.date > start ? day.date : start; chunks.push({ date: day.date, lines: day.rest ? [day.rest] : [] }) }
    else if (chunks.length && plain(line).trim()) chunks[chunks.length - 1]!.lines.push(line)
  }
  const days = chunks.flatMap(({ date, lines }): ImportDay[] => {
    const body = lines.join('\n')
    if (lines.some((l) => INGREDIENTS.test(plain(l)))) {
      return parseRecipes(body).map((recipe) => ({ date, title: recipe.title, ...(recipe.course && { course: recipe.course }), ...(recipe.url && { url: recipe.url }), recipe: { ...recipe, source: 'ai' as const } }))
    }
    return lines.filter((l) => !/^\s*#/.test(l) || lines.length === 1).slice(0, 6).flatMap((source) => {
      const { course, rest: line } = readCourse(plain(source).replace(BULLET, '').trim())
      const link = /\[([^\]]+)\]\((https?:[^)]+)\)/.exec(line)
      const url = link?.[2] ?? line.match(URL_RE)?.[0]
      const title = (link ? link[1]! : line.replace(URL_RE, '')).replace(BULLET, '')
        .replace(/^(?:rezept|gericht|mittag(?:essen)?|abend(?:essen|brot)?|frühstück)\s*:\s*/i, '').replace(/[|()\s–-]+$/g, '').replace(/^[|\s]+/, '').trim()
      if (!title && url) return [{ date, title: 'Rezept', url }]
      return title && title.length <= 80 && !CHATTER.test(title) ? [{ date, title, ...(course && { course }), ...(url && { url }) }] : []
    })
  })
  return { days, extra: [] }
}

// ── Links ───────────────────────────────────────────────────────────────────

// Cookidoo-Adressen auf eine einheitliche Form bringen
export function normalizeUrl(url: string): string {
  const cookidoo = /cookidoo\.[a-z.]+\/recipes\/recipe\/([a-z]{2}(?:-[a-z]{2})?)\/(r\d+)/i.exec(url)
  if (cookidoo) return `https://cookidoo.de/recipes/recipe/de-DE/${cookidoo[2]!.toLowerCase()}`
  try {
    const u = new URL(url)
    for (const key of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid|igsh|si$)/.test(key)) u.searchParams.delete(key)
    u.hash = u.hash.replace(/:~:.*$/, '') // die im Browser markierte Stelle
    return u.toString().replace(/[?#]+$/, '')
  } catch { return url }
}
// Genau die Adressen von Cookidoo, nicht was nur so anfängt. isCookidooRecipe: ein Rezept von dort, keine Sammlung und nichts selbst Angelegtes
export const isCookidooRecipe = (url?: string) => isCookidoo(url) && /^https?:\/\/[^/]+\/recipes\/recipe\/[\w-]+\/r\d+$/.test(normalizeUrl(url!))
export const isCookidoo = (url?: string) => Boolean(url && /^https?:\/\/(www\.)?cookidoo\.(international|com|thermomix\.com|[a-z]{2}|com?\.[a-z]{2})(?=[/?#]|$)/i.test(url))

// ── JSON ────────────────────────────────────────────────────────────────────

function parseJson(input: string): ImportList[] | undefined {
  if (!/^\s*[[{]/.test(input)) return undefined
  let data: unknown
  try { data = JSON.parse(input) } catch { return undefined }
  const pick = (o: Record<string, unknown>, re: RegExp) => { const k = Object.keys(o).find((key) => re.test(key)); const v = k && o[k]; return typeof v === 'string' || typeof v === 'number' ? String(v) : '' }
  const read = (node: unknown, target?: string, deep = 0): ImportList[] => {
    if (deep > 8) return []
    if (Array.isArray(node)) {
      const nested = node.flatMap((n) => (n && typeof n === 'object' && Object.values(n).some(Array.isArray) ? read(n, undefined, deep + 1) : []))
      if (nested.length) return nested
      const items = node.flatMap((n): ParsedItem[] => {
        const line = typeof n === 'string' ? n : n && typeof n === 'object'
          ? [pick(n as Record<string, unknown>, /^(name|artikel|item|zutat|title)$/i), [[pick(n as Record<string, unknown>, /^(menge|amount|quantity|anzahl)$/i), pick(n as Record<string, unknown>, /^(einheit|unit)$/i)].filter(Boolean).join(' '), pick(n as Record<string, unknown>, /^(spec|specification|notiz|note|details|untertitel)$/i)].filter(Boolean).join(', ')].filter(Boolean).join(' | ') : ''
        const item = parseLine(line)
        return item ? [item] : []
      })
      return items.length ? [{ ...(target && { target }), items }] : []
    }
    if (!node || typeof node !== 'object') return []
    const o = node as Record<string, unknown>
    const list = Object.entries(o).filter(([, v]) => Array.isArray(v))
    return list.flatMap(([key, v]) => read(v, pick(o, /^(name|liste|list|title)$/i) || (/^(items|artikel|zutaten|einkaufsliste|purchase)$/i.test(key) ? undefined : key), deep + 1))
  }
  const lists = read(data)
  return lists.length ? lists : undefined
}

// ── Alles zusammen ──────────────────────────────────────────────────────────

// from: von welcher Seite aus eingefügt wird. as: der Nutzer hat die Art selbst gewählt
export interface ImportOptions { today: string; from?: 'week' | 'recipes' | 'shopping' | 'pantry'; as?: 'list' | 'dishes' }
// WhatsApp stellt vor jede kopierte Nachricht Zeit und Namen: „[30.12.26, 18:02:11] Kim: Milch“ oder „30.12.26, 18:02 - Kim: Milch“
const SENDER = /^[\u200e\u200f ]{0,4}(?:\[\d{1,2}[./]\d{1,2}[./]\d{2,4},? \d{1,2}:\d{2}(?::\d{2})?\]|\d{1,2}[./]\d{1,2}[./]\d{2,4},? \d{1,2}:\d{2} -) [^:\n]{1,40}: [\u200e\u200f]*/gm
const NOTHING = /^(?:<Medien ausgeschlossen>|(?:Bild|Video|Audio|Sticker|GIF|Dokument) weggelassen|Diese Nachricht wurde gelöscht\.?)\s*$/gim
// „Kannst du noch Milch und Brot mitbringen?“
const PLEASE = /^(?:(?:kannst|könntest|magst|würdest) du(?: uns| mir)?|bringst? du|bring|wir brauchen|ich brauche|es fehl(?:t|en)|kauf(?:st du)?)\s+(?:(?:noch|bitte|auch|uns|mir)\s+)*(.+?)(?:\s+(?:mitbringen|mitnehmen|kaufen|besorgen|holen|mit))?\s*[?!.]*$/i

const MAX_TEXT = 50_000, MAX_LINE = 4000 // ein geteilter Text darf das Handy nicht lahmlegen
export function parseImport(text: string, options: ImportOptions): ImportResult {
  const tidy = text.slice(0, MAX_TEXT).replace(/\r\n?/g, '\n').replace(SENDER, '').replace(NOTHING, '').replace(/^```[a-z]*\s*$/gim, '').trim()
  const structured = options.as ? undefined : parseJson(tidy)
  if (structured) return { kind: 'list', lists: structured }
  const rows = tidy.split('\n').map((l) => l.replace(/ {2,}/g, ' ').slice(0, MAX_LINE)), cooking = !options.as && rows.some((l) => INGREDIENTS.test(plain(l)) || RECIPE_START.test(plain(l)))
  // In einem Rezept ist „Bring 2 l Wasser zum Kochen“ ein Schritt und keine Bitte
  const input = (cooking ? rows : rows.map((l) => (l.length < 300 ? PLEASE.exec(l.trim()) : null)?.[1]!.replace(/\s+und\s+/g, ', ') ?? l)).join('\n').trim()
  if (!input) return { kind: 'empty' }
  if (options.as === 'dishes') return { kind: 'dishes', dishes: parseDishes(input) }
  if (options.as === 'list') { const lists = parseList(input); return lists.length ? { kind: 'list', lists } : { kind: 'empty' } }
  const lines = input.split(/\r?\n/).map((l) => plain(l).trim()).filter(Boolean)
  const links = [...new Set((input.match(URL_RE) ?? []).filter((u) => URL.canParse(u)).map(normalizeUrl))]
  const hasIngredients = lines.some((l) => INGREDIENTS.test(l))
  const dayLines = lines.filter((l) => /^[\s|#*•-]*(?:(?:mon|diens|donners|frei|sams|sonn)tag|mittwoch|sonnabend|(?:mo|di|mi|do|fr|sa|so)\b[.:\s–-]|\d{1,2}\.\s?\d{1,2}\.|\d{4}-\d{2}-\d{2})/i.test(l))

  // Geteilter Link, oft mit etwas Text davor
  if (links.length && !hasIngredients && dayLines.length < 2) {
    const around = lines.map((l) => l.replace(URL_RE, '').trim()), other = (links.length === 1 ? [...new Set(around.map((l) => nameIn(l, links[0]!)))] : around).filter((l) => l.length > 2)
    if (links.length > 1 && other.length >= links.length) return { kind: 'dishes', dishes: parseDishes(input) } // je Link ein Name
    if (other.length <= Math.max(2, links.length)) return { kind: 'links', links, ...(other[0] && links.length === 1 && { title: other[0].replace(/[:–-]+$/, '').trim() }) }
  }
  if (dayLines.length >= 2) {
    const { days, extra } = parseWeek(input, options.today)
    if (days.length >= 2) return { kind: 'week', days, ...(extra.length && { extra }) }
  }
  if (hasIngredients) {
    const recipes = parseRecipes(input)
    const useful = recipes.filter((r) => r.steps?.length || recipes.length > 1 || r.servings || RECIPE_START.test(lines[0]!))
    if (useful.length) return { kind: 'recipes', recipes: useful }
  }
  // "Rezept: Tomatensuppe" ohne Zutaten ist ein Gericht, keine Zutat
  if (RECIPE_START.test(lines[0]!)) {
    const named = lines.filter((l) => RECIPE_START.test(l))
    if (named.length === lines.length) return { kind: 'dishes', dishes: parseDishes(input) }
    const recipes = splitAt(input, RECIPE_START).map((b) => readRecipe(b)).filter((r) => r.title)
    if (recipes.length && lines.every((l) => RECIPE_START.test(l) || FIELD.test(l) || STEPS.test(l) || recipes.some((r) => r.steps?.length))) return { kind: 'recipes', recipes }
  }
  const lists = parseList(input), items = lists.flatMap((l) => l.items)
  // Auf der Wochen- und Rezeptseite sind Namen ohne Menge Gerichte. Überall sonst nur, wenn alles nach Gericht klingt
  const bare = lists.length === 1 && !lists[0]!.target && items.every((i) => !i.amount)
  if (bare && (options.from === 'week' || options.from === 'recipes' || (!options.from && lines.every((l) => DISHY.test(l) && !/[,;|]/.test(l))))) return { kind: 'dishes', dishes: parseDishes(input) }
  return lists.length ? { kind: 'list', lists } : { kind: 'empty' }
}
const DISHY = /suppe|eintopf|auflauf|gratin|lasagne|risotto|curry|\bdal\b|gulasch|ragout|pfanne\b|quiche|bolognese|carbonara|pfannkuchen|kaiserschmarrn|knödel|spätzle|gnocchi|flammkuchen|burger|burritos?|tacos?|wraps?\b|bowl\b|shakshuka|ratatouille|ofengemüse|-pasta|-salat|kuchen\b/i

const splitAt = (text: string, start: RegExp): string[] => {
  const lines = text.split(/\r?\n/), at = lines.flatMap((l, i) => (start.test(plain(l)) ? [i] : []))
  return at.map((from, i) => lines.slice(from, at[i + 1]).join('\n'))
}

// Nur so lang, wie es gespeichert werden darf (model.ts). Eine einzige zu lange Zeile ließe sonst das ganze Rezept scheitern
export const toIngredient = ({ raw, check: _check, amount, note, prep, name, ...rest }: ParsedItem): Ingredient =>
  ({ name: name.slice(0, 120), ...(amount && amount.value <= 1e7 && amount.unit.length <= 20 && { amount }), ...(note && { note: note.slice(0, 200) }), ...(prep && { prep: prep.slice(0, 200) }), ...rest, ...(raw && { raw: raw.slice(0, 400) }) })
