// Beispieldaten und eine nachgestellte Bring!-Liste für den klickbaren Entwurf.
import { bookSent } from '../core/demand.ts'
import { addDays, parseRecipe, toIngredient } from '../core/import.ts'
import { problemWith } from '../core/model.ts'
import { applyChanges, moveBooks, planChange } from '../core/lists.ts'
import { reconcile } from '../core/reconcile.ts'
import { stateOf } from '../core/stock.ts'
import type { BringChange, BringItem, Recipe } from '../core/types.ts'
import { makeAmount } from '../core/units.ts'
import { FACES } from './demo-faces.ts'
import { newId, today, type Backend, type Store } from './store.ts'

const R = (id: string, source: Recipe['source'], text: string, more: Partial<Recipe> = {}): [string, Recipe] => {
  const r = parseRecipe(`Rezept: ${text}`)!
  return [id, { ...r, source, ingredients: r.ingredients.map((i) => toIngredient({ ...i, raw: '' })), ...more }]
}
const cookidoo = (n: string) => ({ url: `https://cookidoo.de/recipes/recipe/de-DE/${n}` })

const recipes: [string, Recipe][] = [
  R('lasagne', 'cookidoo', 'Linsen-Lasagne\nPortionen: 6\nZeit: 105 Min\nSchwierigkeit: mittel\nKategorien: Kinder\nZutaten:\nParmesan in Stücken | 130 g\nMöhren in Stücken (2 cm) | 200 g\nKnoblauchzehe | 1\nZwiebel (ca. 60 g), halbiert | 1\nOlivenöl | 50 g\nRote Linsen | 250 g\nstückige Tomaten (400 g) | 1 Dose\nSalz | 2 TL\nTomatenmark | 100 g\nMilch | 650 g\nButter | 50 g\nMehl | 60 g\nLasagneplatten | 250 g', { ...cookidoo('r403192'), rating: 5, lastCooked: '2026-12-06', favorite: true }),
  R('dal', 'ai', 'Linsen-Dal mit Spinat\nPortionen: 4\nZeit: 30 Min\nSchwierigkeit: einfach\nKategorien: vegan, schnell, günstig\nZutaten:\nRote Linsen | 250 g\nKokosmilch | 1 Dose\nZwiebeln | 2\nKnoblauchzehen | 2\nIngwer | 20 g\nSpinat | 200 g\nCurrypulver | 2 TL\nReis | 300 g\nZubereitung:\n1. Zwiebeln, Knoblauch und Ingwer anbraten.\n2. Linsen, Kokosmilch und 400 ml Wasser zugeben, 15 Minuten köcheln.\n3. Spinat unterheben und mit Reis servieren.', { rating: 4 }),
  R('ofen', 'web', 'Ofengemüse mit Feta\nPortionen: 4\nZeit: 45 Min\nSchwierigkeit: einfach\nKategorien: vegetarisch, günstig\nZutaten:\nKartoffeln, festkochend | 600 g\nKürbis | 1\nrote Zwiebeln | 2\nFeta | 200 g\nOlivenöl | 4 EL\nRosmarin | 2 Zweige\nZubereitung:\n1. Gemüse schneiden und mit Öl mischen.\n2. 35 Minuten bei 200 Grad backen, Feta zum Schluss darüber.', { url: 'https://example.org/ofengemuese' }),
  R('carbonara', 'own', 'Carbonara\nPortionen: 2\nZeit: 20 Min\nSchwierigkeit: einfach\nKategorien: schnell, Kinder\nZutaten:\nSpaghetti | 250 g\nRäuchertofu | 100 g\nEier | 3\nParmesan | 60 g\nPfeffer\nZubereitung:\n1. Nudeln kochen, Räuchertofu anbraten.\n2. Eier und Parmesan verrühren, alles vom Herd unterheben.', { rating: 5, favorite: true, notes: 'Mit etwas Nudelwasser wird sie cremiger.' }),
  R('gruenkohl', 'cookidoo', 'Grünkohl-Eintopf\nPortionen: 4\nZeit: 50 Min\nSchwierigkeit: einfach\nKategorien: günstig\nZutaten:\nGrünkohl | 500 g\nKartoffeln | 400 g\nZwiebeln | 1\nMöhren | 200 g\nGemüsebrühe | 800 g\nSenf | 1 EL', cookidoo('r100001')),
  R('pfann', 'own', 'Pfannkuchen\nPortionen: 4\nZeit: 25 Min\nSchwierigkeit: einfach\nKategorien: Kinder, schnell, vegetarisch\nZutaten:\nMehl | 250 g\nMilch | 500 ml\nEier | 3\nApfelmus | 1 Glas'),
  R('suppe', 'cookidoo', 'Kürbissuppe\nPortionen: 4\nZeit: 35 Min\nSchwierigkeit: einfach\nKategorien: vegan, schnell\nZutaten:\nKürbis | 1\nMöhren | 200 g\nIngwer | 20 g\nKokosmilch | 1 Dose\nGemüsebrühe | 500 g', { ...cookidoo('r100002'), course: 'starter' }),
  R('kuchen', 'own', 'Apfelkuchen\nPortionen: 8\nZeit: 70 Min\nSchwierigkeit: mittel\nKategorien: vegetarisch\nZutaten:\nÄpfel | 4\nMehl | 250 g\nButter | 150 g\nZucker | 120 g\nEier | 3\nZimt | 1 TL', { course: 'dessert', favorite: true }),
  R('feldsalat', 'ai', 'Feldsalat mit Walnüssen\nPortionen: 4\nZeit: 10 Min\nSchwierigkeit: einfach\nKategorien: vegan, schnell\nZutaten:\nFeldsalat | 150 g\nWalnüsse | 50 g\nÄpfel | 1\nEssig | 2 EL\nOlivenöl | 3 EL', { course: 'side' }),
  R('wirsing', 'cookidoo', 'Wirsing-Pasta\nPortionen: 4\nZeit: 30 Min\nSchwierigkeit: einfach\nKategorien: schnell\nZutaten:\nWirsing | 400 g\nNudeln | 400 g\nRäuchertofu | 120 g\nSahne | 200 g\nMuskat', cookidoo('r100003')),
  ['kuerbiscurry', { title: 'Kürbis-Curry', source: 'cookidoo', ingredients: [], ...cookidoo('r100004') }], // nur ein Link
  ['quiche', { title: 'Quiche', source: 'own', ingredients: [] }], // nur ein Name
  R('lachs', 'web', 'Rosenkohl-Gratin\nPortionen: 2\nZeit: 30 Min\nSchwierigkeit: einfach\nKategorien: schnell\nZutaten:\nGouda | 150 g\nRosenkohl | 400 g\nZitrone | 1\nKartoffeln | 400 g', { url: 'https://example.org/lachs' }),
]

export function fillDemo(store: Store): Backend {
  const day = (n: number) => addDays(today(), n)
  const row = (type: string, id: string, data: object) => ({ type, id, version: 0, data: data as Record<string, unknown>, deleted: false }), start: ReturnType<typeof row>[] = []
  const put = (type: string, id: string, data: object) => { start.push(row(type, id, data)) }
  for (const [id, r] of recipes) put('recipe', id, r)
  const plan = (id: string, n: number | null, title: string, more: object = {}) => put('plan', id, { date: n === null ? null : day(n), title, ...more })
  plan('p1', -1, 'Carbonara', { recipeId: 'carbonara', servings: 4, cook: 'a', cooked: true })
  plan('p2', 0, 'Linsen-Dal mit Spinat', { recipeId: 'dal', servings: 4, cook: 'k' })
  plan('p3', 1, 'Linsen-Lasagne', { recipeId: 'lasagne', servings: 6, cook: 'a' })
  plan('p3b', 1, 'Feldsalat mit Walnüssen', { recipeId: 'feldsalat', servings: 4, course: 'side' })
  plan('p4', 2, 'Kürbissuppe', { recipeId: 'suppe', servings: 4, course: 'starter' })
  plan('p5', 2, 'Ofengemüse mit Feta', { recipeId: 'ofen', servings: 4, cook: 'k' })
  plan('p6', 2, 'Apfelkuchen', { recipeId: 'kuchen', servings: 8, course: 'dessert' })
  plan('p7', 3, 'Reste')
  plan('p8', 5, 'Essen bei Freunden')
  plan('p9', 6, 'Grünkohl-Eintopf', { recipeId: 'gruenkohl', servings: 4, cook: 'a' })
  plan('i1', null, 'Wirsing-Pasta', { recipeId: 'wirsing', servings: 4 })
  plan('i3', null, 'Kürbis-Curry', { recipeId: 'kuerbiscurry' })
  plan('i2', null, 'Pfannkuchen', { recipeId: 'pfann', servings: 4 })
  const stock: [string, number, string, object?][] = [
    ['Reis', 750, 'g', { minimum: makeAmount(500, 'g') }], ['Parmesan', 80, 'g', { expires: day(3) }], ['Milch', 500, 'ml', { minimum: makeAmount(2, 'l') }], ['Butter', 250, 'g'], ['Eier', 6, '', { minimum: makeAmount(6) }],
    ['Tomatenmark', 1, 'Tube'], ['Currypulver', 1, 'Pck.', { always: true }], ['Kokosmilch', 0, 'Dose', { minimum: makeAmount(2, 'Dose') }], ['Haferflocken', 250, 'g', { minimum: makeAmount(500, 'g') }], ['Spaghetti', 500, 'g'], ['Mehl', 1000, 'g'], ['Äpfel', 1000, 'g', { expires: day(5) }],
  ]
  stock.forEach(([name, n, unit, more], i) => { const amount = makeAmount(n, unit); put('pantry', `v${i}`, { name, ...(amount && { amount }), state: stateOf(amount, (more as { minimum?: never })?.minimum), ...more }) })
  put('setting', 'app', { name: 'Unser Zuhause', diet: 'vegetarisch', lists: ['liste-1', 'liste-2', 'liste-3'], main: 'liste-1', assign: { Zahnpasta: 'liste-2', Toilettenpapier: 'liste-2' } })
  store.receive(start, true)
  store.members = [{ id: 'a', name: 'Alex', role: 'owner', photo: FACES.alex }, { id: 'k', name: 'Kim', role: 'member', photo: FACES.kim }]
  const ago = (min: number) => Date.now() - min * 60_000
  store.history = [
    { seq: 6, at: ago(12), by: 'k', label: 'In Bring! hinzugefügt', area: 'bring', items: ['Sahne', 'Zwiebeln', 'Toilettenpapier'], undone: false, canUndo: false },
    { seq: 5, at: ago(95), by: 'k', label: 'Apfelkuchen geplant', area: 'plan', items: ['Apfelkuchen'], undone: false, canUndo: true, before: [{ type: 'plan', id: 'p6', data: null }] },
    { seq: 4, at: ago(97), by: 'k', label: 'Kürbissuppe geplant', area: 'plan', items: ['Kürbissuppe'], undone: false, canUndo: true, before: [{ type: 'plan', id: 'p4', data: null }] },
    { seq: 3, at: ago(99), by: 'k', label: 'Ofengemüse mit Feta geplant', area: 'plan', items: ['Ofengemüse mit Feta'], undone: false, canUndo: true, before: [{ type: 'plan', id: 'p5', data: null }] },
    { seq: 2, at: ago(1500), by: 'a', label: '9 Zutaten an Bring! gesendet', area: 'bring', items: ['Brot', 'Bananen', 'Käse', 'Joghurt', 'Kaffee', 'Paprika', 'Gurke', 'Räuchertofu', 'Zitronen'], undone: false, canUndo: false },
    { seq: 1, at: ago(1560), by: 'a', label: 'Vorräte ergänzt', area: 'pantry', items: ['Mehl', 'Spaghetti', 'Reis'], undone: false, canUndo: false },
  ]

  const bring = new Map<string, BringItem[]>([['liste-1', [{ uuid: 'b1', itemId: 'Rahm', specification: 'zum Schlagen' }, { uuid: 'b2', itemId: 'Zwiebeln', specification: '' }, { uuid: 'b3', itemId: 'Toilettenpapier', specification: '10er Pack' }]], ['liste-2', [{ uuid: 'b4', itemId: 'Zahnpasta', specification: 'sensitiv' }]]])
  const undo = new Map<string, { changes: BringChange[]; before: object | null }>()
  const apply = (id: string, changes: BringChange[]) => { bring.set(id, applyChanges(bring.get(id) ?? [], changes.map((c) => ({ ...c, uuid: c.uuid ?? newId() })))) }
  const wait = () => new Promise((r) => setTimeout(r, 260)) // etwa zwei Anfragen an Bring!

  return {
    me: { id: 'a', name: 'Alex' },
    // Im Entwurf gibt es keinen Server. Was er ablehnen würde, soll trotzdem sofort auffallen
    push(change) {
      const wrong = problemWith(JSON.parse(JSON.stringify(change.records))); if (wrong && change.records[0]?.type !== 'sent') console.error(`Der Server würde ablehnen: ${wrong}`, change)
      store.settle(change.opId)
    },
    async lists() { return [{ listUuid: 'liste-1', name: 'Zuhause' }, { listUuid: 'liste-2', name: 'Drogerie' }, { listUuid: 'liste-3', name: 'Baumarkt' }] },
    async readList(id) { return bring.get(id) ?? [] },
    async activity(id) { return id === 'liste-1' ? [{ type: 'removed', by: 'kim', at: ago(40), items: [{ itemId: 'Brot' }, { itemId: 'Bananen' }] }] : [] },
    async change({ label, items, parts, undoes }) {
      await wait()
      const { parts: work, back } = planChange(parts, (id) => bring.get(id) ?? [], undoes !== undefined)
      store.receive([...moveBooks(work, (id) => store.sent(id))].map(([id, book]) => row('sent', id, book)))
      for (const p of work) apply(p.listUuid, p.changes)
      return undoes ?? store.log({ label, area: 'list', items, back, canUndo: true })
    },
    async send(job) {
      await wait()
      const book = store.sent(job.listUuid)
      const plan = reconcile({ needs: job.needs, purchase: bring.get(job.listUuid) ?? [], written: book.written, showDishes: job.showDishes })
      apply(job.listUuid, plan.changes)
      const key = `sent/${job.listUuid}`, before = store.records.get(key)?.data ?? null
      undo.set(job.sendId, { changes: plan.undo, before })
      const done = job.needs.filter((n) => n.checked)
      for (const h of store.history) if (h.send?.list === job.listUuid) h.canUndo = false // wie der Server: nur die letzte Übergabe lässt sich zurücknehmen
      return { seq: store.do(`${done.length} an Bring! gesendet`, [{ type: 'sent', id: job.listUuid, patch: { rows: bookSent(book.rows, done, job.removed), written: plan.written } }], { items: done.map((n) => n.name), send: { list: job.listUuid, id: job.sendId } }) }
    },
    async undoSend(id, sendId) {
      const u = undo.get(sendId)
      if (!u) throw new Error('Das lässt sich nicht mehr zurücknehmen.')
      await wait(); apply(id, u.changes); undo.delete(sendId)
      store.receive([row('sent', id, u.before ?? { rows: [], written: [] })])
    },
    examples: EXAMPLES,
    async putImage(image) { return new Promise((done) => { const r = new FileReader(); r.onload = () => done(String(r.result)); r.readAsDataURL(image) }) },
    async readRecipe() { throw new Error('Im Entwurf lassen sich keine fremden Seiten öffnen.') },
  }
}

const EXAMPLES: Record<string, string> = {
  Gerichte: 'Tomatensuppe\nRezept: Kürbis-Curry\nNachspeise: Tiramisu',
  Liste: 'Hi, kannst du noch mitbringen:\nMilch 2x\nBrot oder Brötchen?\nEier 6 Bio\n200 ml Sahne (laktosefrei)\nSalz und Pfeffer\n# Drogerie\nKlopapier 10er Pack',
  Rezept: 'Rezept: Tomatensuppe\nPortionen: 4\nZeit: 25 Min.\nKategorien: schnell, vegetarisch\nZutaten:\n2 Dosen Tomaten, stückig\n1 Zwiebel, gehackt\n1 ½ EL Olivenöl\n100 ml Sahne\nSalz und Pfeffer\nZubereitung:\n1. Zwiebel anschwitzen.\n2. Tomaten zugeben, 15 Minuten köcheln, pürieren.',
  Woche: 'Samstag:\nVorspeise: Kürbissuppe\nHauptgericht: Raclette\nNachspeise: Tiramisu\nSonntag: Pizza\nMontag: [Linsen-Lasagne](https://cookidoo.de/recipes/recipe/de-DE/r403192)\nDienstag: Reste',
  Link: 'https://cookidoo.de/recipes/recipe/de-DE/r403192',
}
