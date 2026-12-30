// Nichts geht doppelt hinaus: Antwort verloren, eine von zwei Listen gestört, zwei Handys zugleich.
import assert from 'node:assert/strict'
import type { Page } from 'playwright-core'
import { button, CODE, signIn, start, tab } from './handys.ts'

const { BASE, fake, phone, step, photo, until, onList, errors, end } = await start(8809)
const a = await phone('Handy 1'), b = await phone('Handy 2')
const login = async (p: Page) => { await p.goto(BASE); await button(p, 'Los geht’s').click(); await p.getByLabel('Hauscode').fill(CODE); await signIn(p, 'test@example.org'); await button(p, 'Anmelden').click() }
const sheet = (p: Page) => p.getByRole('dialog', { name: 'Was wird gebraucht?' }), box = (p: Page, name: RegExp) => sheet(p).getByRole('checkbox', { name })
const send = (p: Page) => p.getByRole('dialog').last().getByRole('button', { name: /^\d+ an Bring!$/ })

await step('Ein Haushalt auf zwei Handys, ein Rezept', async () => {
  await login(a); await a.getByLabel('Name').fill('Unser Haus'); await button(a, 'Los geht’s').click(); await a.getByPlaceholder('Name oder Link').waitFor(); await a.keyboard.press('Escape')
  await login(b); await button(b, '„Unser Haus“ beitreten').click(); await b.getByRole('navigation').waitFor()
  await button(a, 'Einfügen').click(); await a.getByLabel('Text oder Link einfügen').fill('Rezept: Curry\nZutaten für 4 Portionen:\n500 g Möhren\n300 g Reis\n50 ml Olivenöl\n1 Dose Kokosmilch\nZubereitung:\nKochen'); await button(a, 'Zu den Rezepten').click()
})
await step('Eine von zwei Listen gestört: der zweite Versuch schickt nur, was fehlt', async () => {
  let broken = 1; await a.route('**/api/bring/senden*', (r) => ((r.request().postDataJSON() as { listUuid: string }).listUuid === 'liste-2' && broken-- > 0 ? r.abort() : r.fallback()))
  await tab(a, 'Einkauf'); await button(a, 'Ganze Liste schreiben').click(); await a.getByLabel('Text oder Link einfügen').fill('Milch 1 l\n# Drogerie\nSeife 2')
  await send(a).click(); await a.getByText(/Drogerie: /).first().waitFor(); await photo(a, 'gestoert'); await until(() => onList().join() === 'Milch: 1 l', 'erste Liste')
  assert.equal(await a.getByRole('checkbox', { name: 'Milch' }).isChecked(), false); assert.equal(await a.getByRole('checkbox', { name: 'Seife' }).isChecked(), true); await send(a).click()
  await until(() => onList('liste-2').join() === 'Seife: 2', 'zweite Liste'); assert.deepEqual(onList(), ['Milch: 1 l']); await a.unroute('**/api/bring/senden*')
})
await step('Antwort verloren: ein Rezept ohne Tag geht trotzdem nur einmal hinaus', async () => {
  let lost = 1; await a.route('**/api/bring/senden*', async (r) => { if (lost-- > 0) { await r.fetch(); await r.abort() } else await r.fallback() })
  await tab(a, 'Rezepte'); await a.getByRole('main').getByText('Curry').click(); await button(a, 'Zutaten an Bring!').click(); await box(a, /Reis/).uncheck()
  await send(a).click(); await until(() => onList().some((i) => i.startsWith('Möhren: 500 g')), 'gesendet'); await a.getByText(/erreichbar|nicht geklappt/).first().waitFor(); await send(a).click(); await sheet(a).waitFor({ state: 'detached' })
  assert.equal(onList().filter((i) => /Möhren: 500 g|Kokosmilch: 1 Dose/.test(i)).length, 2, onList().join()); await a.unroute('**/api/bring/senden*')
  fake.lists.get('liste-1')!.purchase = []
})
await step('Beide wählen gleichzeitig etwas anderes ab, beides bleibt', async () => {
  await tab(a, 'Woche'); await a.getByRole('button', { name: /frei. Gericht/ }).first().click(); await a.keyboard.type('Curry'); await a.keyboard.press('Enter'); await a.keyboard.press('Escape'); await b.getByRole('main').getByText('Curry').waitFor()
  for (const p of [a, b]) { await p.getByRole('main').getByRole('button', { name: /an Bring!$/ }).click(); await sheet(p).waitFor() }
  await Promise.all([box(a, /Möhren/).uncheck(), box(b, /Kokosmilch/).uncheck()])
  for (const p of [a, b]) for (const name of [/Möhren/, /Kokosmilch/]) await until(async () => !(await box(p, name).isChecked()), `${name.source} ab`)
})
await step('Beide haken dieselbe Grundzutat an und senden zugleich: sie steht einmal da', async () => {
  for (const p of [a, b]) await box(p, /Olivenöl/).check()
  await Promise.all([a, b].map((p) => send(p).click())); await until(() => onList().length === 2, 'gesendet'); await a.waitForTimeout(600)
  assert.equal(onList().filter((i) => /^Olivenöl: 50 ml/.test(i) || /^Reis: 300 g/.test(i)).length, 2, onList().join())
  for (const p of [a, b]) if (await sheet(p).count()) await button(p, 'Schließen').click()
})
await step('Beide räumen den Einkauf ein: einmal im Vorrat', async () => {
  await tab(a, 'Vorrat'); await a.getByLabel('In den Vorrat').fill('Reis 100 g'); await a.keyboard.press('Enter'); await a.getByRole('button', { name: /^Reis, .*öffnen/ }).waitFor()
  const list = fake.lists.get('liste-1')!; list.recently = list.purchase; list.purchase = []
  for (const p of [a, b]) { await tab(p, 'Einkauf'); await p.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')) }); await button(p, /gekauft, in den Vorrat/).click() }
  const store = (p: Page) => p.getByRole('dialog', { name: 'In den Vorrat?' }); for (const p of [a, b]) assert.equal(await store(p).getByRole('checkbox', { name: /Reis/ }).isChecked(), true)
  await store(a).getByRole('button', { name: /in den Vorrat$/ }).click(); await store(b).getByText('Das hat gerade schon jemand erledigt.').waitFor(); await photo(b, 'schon-eingeraeumt'); await button(b, 'Fertig').click()
  await tab(b, 'Vorrat'); await b.getByRole('button', { name: /^Reis, 1,1 kg/ }).waitFor(); assert.equal(await b.getByRole('button', { name: /^Reis, .*öffnen/ }).count(), 1)
})
await step('Nichts ging schief', async () => { assert.deepEqual(errors.filter((e) => !/TypeError: Failed to fetch/.test(e)), []) })
await end()
