// Prüft die Annahmen über Bring! mit einem echten Konto, bevor weitergebaut wird.
//   1. In der Bring!-App eine Liste "Küchenzettel-Test" anlegen
//   2. npm run vorabtest
// Es wird ausschließlich diese Testliste verändert und am Ende geleert.
// E-Mail und Passwort werden nur für diesen Lauf benutzt und nirgends gespeichert.
import { writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { Bring, BringError, missingAfterSend } from '../src/bring/client.ts'
import { createCatalog } from '../src/bring/catalog.ts'
import { FALLBACK_ARTICLES } from '../src/bring/catalog-fallback.ts'
import { recipeFromBringParser, recipeFromHtml, type BringParsed } from '../src/core/schema-org.ts'
import type { BringChange } from '../src/core/types.ts'

const LIST = 'Küchenzettel-Test'
const baseUrl = process.env.BRING_URL ?? 'https://api.getbring.com/rest'
const lines: string[] = []
const say = (ok: boolean | null, name: string, detail = '') => { const l = `${ok === null ? '–' : ok ? '✓' : '✗'} ${name}${detail ? `: ${detail}` : ''}`; lines.push(l); console.log(l) }
const time = async <T,>(work: () => Promise<T>) => { const t = performance.now(); const value = await work(); return { value, ms: Math.round(performance.now() - t) } }

const ask = (question: string, hidden = false) => new Promise<string>((done) => {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true })
  if (hidden) (rl as unknown as { _writeToOutput: (s: string) => void })._writeToOutput = (s) => { if (s.includes(question)) process.stdout.write(s) }
  rl.question(question, (answer) => { rl.close(); if (hidden) process.stdout.write('\n'); done(answer.trim()) })
})

const email = process.env.BRING_MAIL ?? (await ask('Bring!-E-Mail: '))
const password = process.env.BRING_PASSWORD ?? (await ask('Bring!-Passwort (unsichtbar): ', true))
const bring = new Bring({ baseUrl })
const add = (itemId: string, spec = '', uuid = crypto.randomUUID()): BringChange => ({ itemId, spec, uuid, operation: 'TO_PURCHASE' })
let id = ''
// Für die Fehlersuche: welche Felder schickt Bring!, ohne Inhalte
const shape = async () => {
  try {
    const s = bring.session!, res = await fetch(`${baseUrl}/v2/bringlists/${id}`, { headers: { 'X-BRING-API-KEY': 'cof4Nc6D8saplXjE3h3HXqHH8m7VU2i1Gs0g85Sp', 'X-BRING-CLIENT': 'android', 'X-BRING-APPLICATION': 'bring', 'X-BRING-COUNTRY': 'DE', 'X-BRING-USER-UUID': s.userUuid, Authorization: `Bearer ${s.accessToken}` } })
    const keys = (v: unknown): string => (Array.isArray(v) ? `[${v.length ? keys(v[0]) : ''}]` : v && typeof v === 'object' ? `{${Object.entries(v).map(([k, x]) => (x && typeof x === 'object' ? `${k}: ${keys(x)}` : k)).join(', ')}}` : typeof v)
    return `${res.status} ${keys(await res.json())}`
  } catch (e) { return (e as Error).message }
}
const now = async () => (await bring.read(id)).purchase
const clear = async () => { const all = await now(); if (all.length) await bring.send(id, all.map((i) => ({ itemId: i.itemId, spec: i.specification, ...(i.uuid && { uuid: i.uuid }), operation: 'REMOVE' as const }))) }

try {
  const login = await time(() => bring.login(email, password))
  say(true, 'Anmelden', `${login.ms} ms, Zugang gilt ${Math.round((login.value.expiresAt - Date.now()) / 3_600_000)} Stunden`)
  bring.session = { ...bring.session!, expiresAt: 0 }
  await bring.lists() // erneuert vorher, sonst Abbruch. Der neue Schlüssel darf dem alten gleichen
  say(bring.session!.expiresAt > Date.now(), 'Zugang ohne Passwort erneuern', `gilt wieder ${Math.round((bring.session!.expiresAt - Date.now()) / 3_600_000)} Stunden`)
  const lists = await time(() => bring.lists())
  say(true, 'Listen laden', `${lists.value.length} Listen, ${lists.ms} ms`)
  const list = lists.value.find((l) => l.name === LIST)
  if (!list) { console.log(`\nBitte in der Bring!-App eine Liste mit dem Namen „${LIST}“ anlegen und noch einmal starten.`); process.exit(1) }
  id = list.listUuid
  // Reste eines abgebrochenen Laufs räumt der Test selbst weg, Unbekanntes nie
  const OURS = /^(Salz & Pfeffer|Testkäse #2|Rahm|Sahne|Milch|Brot|Langtext|Test [A-Z]\d+)$/
  const left = await now(), foreign = left.filter((i) => !OURS.test(i.itemId))
  if (foreign.length) { console.log(`\nAuf der Liste „${LIST}“ steht noch etwas, das nicht vom Test stammt: ${foreign.slice(0, 5).map((i) => i.itemId).join(', ')}. Bitte leeren, damit nichts Echtes gelöscht wird.`); id = ''; process.exit(1) }
  if (left.length) { await clear(); say(!(await now()).length, 'Reste vom letzten Lauf entfernt', `${left.length} Artikel`) }
  try { const m = await bring.members(id); say(m.length > 0, 'Mitglieder der Liste lesen', `${m.length} Person(en)`) } catch { say(false, 'Mitglieder der Liste lesen') }

  try { const res = await fetch(bring.photo(bring.session!.publicUuid), { signal: AbortSignal.timeout(8000) }); say(res.ok && /^image\//.test(res.headers.get('content-type') ?? ''), 'Profilbild laden', `${res.status} ${res.headers.get('content-type') ?? ''}`) } catch { say(false, 'Profilbild laden') }

  const check = async (name: string, changes: BringChange[]) => { await bring.send(id, changes); const missing = missingAfterSend(await bring.read(id), changes); say(!missing.length, name, missing.map((m) => `${m.itemId} (${m.spec})`).join(', ')); return !missing.length }
  await check('Sonderzeichen', [add('Salz & Pfeffer', '1+1 Pck. · 50 %'), add('Testkäse #2', 'a=b&c=d · ½ "light"')])
  await check('Artikel mit internem Namen (Sahne als Rahm)', [add('Rahm', '400 ml · Lasagne, Curry')])

  const milk = crypto.randomUUID()
  await bring.send(id, [add('Milch', '1 l', milk)]); await bring.send(id, [add('Milch', '2 l', milk)])
  let milks = (await now()).filter((i) => i.itemId === 'Milch')
  say(milks.length === 1 && milks[0]!.specification === '2 l', 'Untertitel ändern statt doppelt anlegen', `${milks.length} Eintrag, „${milks[0]?.specification}“`)
  say(milks[0]?.uuid === milk, 'Eigene Kennung bleibt erhalten', milks[0] && !milks[0].uuid ? 'Bring! liefert keine Kennung' : '')
  await bring.send(id, [add('Milch', '3 l')])
  milks = (await now()).filter((i) => i.itemId === 'Milch')
  say(null, 'Gleicher Artikel mit neuer Kennung', milks.length === 1 ? 'Bring! ersetzt den alten' : `Bring! legt ${milks.length} Kacheln an`)
  // Dringend, Angebot, Wenn's passt. Der Aufbau ist nur nachgelesen, hier zeigt sich, ob Bring! ihn annimmt
  const marked = async () => (await now()).find((i) => i.itemId === 'Brot')?.marks?.join(', ') ?? '', bread = crypto.randomUUID()
  try {
    await bring.send(id, [add('Brot', '1', bread), { itemId: 'Brot', spec: '', uuid: bread, operation: 'ATTRIBUTE_UPDATE', marks: ['urgent', 'discounted'] }])
    say((await marked()) === 'urgent, discounted', 'Markieren als dringend und Angebot', `gelesen: ${(await marked()) || 'nichts'}`)
    await bring.send(id, [add('Brot', '2', bread)])
    say(null, 'Markierung nach geänderter Menge', (await marked()) || 'weg')
    await bring.send(id, [{ itemId: 'Brot', spec: '', uuid: bread, operation: 'ATTRIBUTE_UPDATE', marks: [] }])
    say(!(await marked()), 'Markierung entfernen')
  } catch (e) { say(false, 'Markieren', e instanceof BringError ? `${e.message}${e.status ? ` (${e.status})` : ''}` : (e as Error).message); say(null, 'Aufbau der Antwort (nur Feldnamen)', await shape()) }
  const long = 'x'.repeat(200)
  await bring.send(id, [add('Langtext', long)])
  say(null, 'Längster Untertitel', `${(await now()).find((i) => i.itemId === 'Langtext')?.specification.length ?? 0} von 200 Zeichen gespeichert`)
  await bring.send(id, [{ ...add('Milch', '', milk), operation: 'TO_RECENTLY' }])
  say((await now()).filter((i) => i.itemId === 'Milch').length < Math.max(1, milks.length), 'Abhaken')
  try { const seen = await bring.activity(id); say(true, 'Letzte Änderungen der Liste lesen', `${seen.length} Einträge${seen[0] ? `, zuletzt ${seen[0].type} mit ${seen[0].items.length} Artikel(n)` : ''}`) } catch (e) { say(false, 'Letzte Änderungen der Liste lesen', (e as Error).message) }
  await clear()
  say(!(await now()).length, 'Liste leeren')

  for (const n of [10, 50, 100, 200]) {
    const batch = Array.from({ length: n }, (_, i) => add(`Test ${String.fromCharCode(65 + (i % 26))}${i}`, `${i + 1} Stück`))
    const sent = await time(() => bring.send(id, batch))
    const missing = missingAfterSend(await bring.read(id), batch).length
    say(!missing, `${n} Artikel auf einmal`, `${sent.ms} ms, ${sent.value} Anfrage(n)${missing ? `, ${missing} fehlen` : ''}`)
    await clear()
  }
} catch (error) {
  say(false, 'Abbruch', error instanceof BringError ? `${error.message} (${error.kind}${error.status ? `, ${error.status}` : ''})` : (error as Error).message)
  if (id) say(null, 'Aufbau der Antwort (nur Feldnamen)', await shape())
} finally {
  if (id) try { await clear() } catch { console.log('Aufräumen hat nicht geklappt, bitte die Testliste von Hand leeren.') }
}

try {
  const res = await fetch('https://web.getbring.com/locale/articles.de-DE.json', { signal: AbortSignal.timeout(8000) })
  const articles = (await res.json()) as Record<string, string>
  const fresh = Object.entries(articles).filter(([k, v]) => !FALLBACK_ARTICLES[k] && k !== v).map(([k, v]) => `${k} = ${v}`)
  say(createCatalog(articles).find('Sahne').itemId === 'Rahm', 'Artikelkatalog laden', `${Object.keys(articles).length} Artikel${fresh.length ? `, noch nicht im Grundstock: ${fresh.join('; ')}` : ''}`)
} catch { say(false, 'Artikelkatalog laden') }

const link = process.env.REZEPT ?? 'https://cookidoo.de/recipes/recipe/de-DE/r403192'
try {
  const res = await fetch(link, { headers: { 'accept-language': 'de', accept: 'text/html', 'user-agent': 'Mozilla/5.0 (compatible; Kuechenzettel; private Nutzung)' }, signal: AbortSignal.timeout(8000) })
  const r = recipeFromHtml(await res.text(), link)
  say(Boolean(r?.ingredients.length), 'Cookidoo-Seite direkt lesen', r ? `${r.title}, ${r.ingredients.length} Zutaten` : `Antwort ${res.status}, keine Rezeptdaten`)
} catch { say(false, 'Cookidoo-Seite direkt lesen') }
try {
  const res = await fetch(`https://api.getbring.com/rest/bringrecipes/parser?${new URLSearchParams({ url: link })}`, { signal: AbortSignal.timeout(8000) })
  const r = recipeFromBringParser((await res.json()) as BringParsed, link)
  say(Boolean(r?.ingredients.length), 'Cookidoo über Brings Leser', r ? `${r.title}, ${r.ingredients.length} Zutaten` : 'nichts erkannt')
} catch { say(false, 'Cookidoo über Brings Leser') }

writeFileSync('vorabtest-ergebnis.md', `# Vorabtest vom ${new Date().toLocaleString('de-DE')}\n\n${lines.map((l) => `- ${l}`).join('\n')}\n`)
console.log('\nGespeichert in vorabtest-ergebnis.md (ohne Zugangsdaten).')
process.exit(lines.some((l) => l.startsWith('✗')) ? 1 : 0)
