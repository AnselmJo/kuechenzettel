// Was neben dem normalen Ablauf liegt: nach dem Einkauf, Verlauf aus Bring!, Hinweis zum Ablegen, Panne beim Laden.
import assert from 'node:assert/strict'
import type { Page } from 'playwright-core'
import { button, CODE, dish, signIn, start, tab } from './handys.ts'

const { BASE, fake, phone, step, photo, until, onList, errors, end } = await start(8803)
const a = await phone('Handy 1'), list = fake.lists.get('liste-1')!
const look = (p: Page) => p.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')) }) // als käme man zur App zurück

await step('Haushalt anlegen, ein Vorrat und zwei Artikel an Bring!', async () => {
  await a.goto(BASE); await button(a, 'Los geht’s').click(); await a.getByLabel('Hauscode').fill(CODE); await signIn(a, 'test@example.org'); await button(a, 'Anmelden').click()
  await a.getByLabel('Name').fill('Unser Haus'); await button(a, 'vegetarisch').click(); await button(a, 'Los geht’s').click(); await a.getByPlaceholder('Name oder Link').waitFor(); await a.keyboard.press('Escape')
  await tab(a, 'Vorrat'); await a.getByLabel('In den Vorrat').fill('Milch 500 ml'); await a.keyboard.press('Enter'); await a.getByRole('button', { name: /^Milch, .*öffnen/ }).waitFor()
  await a.evaluate(() => { const w = window as Window & { seen?: boolean }; new MutationObserver(() => { if (/gekauft, in den Vorrat/.test(document.body.innerText)) w.seen = true }).observe(document.body, { childList: true, subtree: true }) }) // blitzt es nach dem Senden auf?
  await tab(a, 'Einkauf'); await button(a, 'Ganze Liste schreiben').click(); await a.getByLabel('Text oder Link einfügen').fill('Milch 2 l\nSeife'); await button(a, '2 an Bring!').click()
  await until(() => onList().join() === 'Milch: 2 l,Seife: ', 'Liste in Bring!'); await a.getByRole('button', { name: /^Seife, abhaken/ }).waitFor()
})
await step('Nach dem Einkauf: gekauft wird gefragt, landet im Vorrat, „Zurück“ nimmt es zurück', async () => {
  assert.equal(await a.evaluate(() => (window as Window & { seen?: boolean }).seen ?? false), false)
  list.recently = list.purchase; list.purchase = []; await look(a); await button(a, '2 gekauft, in den Vorrat?').click()
  const sheet = a.getByRole('dialog', { name: 'In den Vorrat?' }), soap = sheet.getByRole('checkbox', { name: /Seife/ }); assert.equal(await sheet.getByRole('checkbox', { name: /Milch/ }).isChecked(), true); assert.equal(await soap.isChecked(), false)
  await photo(a, 'gekauft'); await sheet.getByRole('button', { name: '1 in den Vorrat' }).click(); await a.getByText(/gekauft, in den Vorrat/).waitFor({ state: 'detached' })
  await button(a, 'Zurück').click(); await button(a, '2 gekauft, in den Vorrat?').click(); await soap.check(); await sheet.getByRole('button', { name: '2 in den Vorrat' }).click()
  await tab(a, 'Vorrat'); await a.getByRole('button', { name: /^Milch, 2,5 l, öffnen|^Milch, 2½ l, öffnen/ }).waitFor(); await a.getByRole('button', { name: /^Seife, .*öffnen/ }).waitFor()
  await a.reload(); await tab(a, 'Einkauf'); await a.getByText('Zuhause ist leer').waitFor(); assert.equal(await a.getByText(/gekauft, in den Vorrat/).count(), 0) // einmal beantwortet
})
await step('Verlauf zeigt auch, was jemand direkt in Bring! gemacht hat, die eigene Übergabe nur einmal', async () => {
  const at = new Date().toISOString(), items = (...ids: string[]) => ids.map((itemId) => ({ itemId, specification: '' }))
  list.activity = [
    { type: 'LIST_ITEMS_ADDED', content: { uuid: '1', sessionDate: at, publicUserUuid: 'pub-1', items: items('Milch', 'Seife') } },
    { type: 'LIST_ITEMS_REMOVED', content: { uuid: '2', sessionDate: at, publicUserUuid: 'pub-2', items: items('Brot') } },
  ]
  await button(a, 'Verlauf').click(); const sheet = a.getByRole('dialog', { name: 'Verlauf' }); await sheet.getByText(/Jemand · in Bring! abgehakt/).waitFor(); await sheet.getByText('Brot', { exact: true }).waitFor()
  assert.equal(await sheet.getByText(/dazugeschrieben/).count(), 0); await photo(a, 'verlauf'); await button(a, 'Schließen').click()
})
await step('Hinweis zum Ablegen: im Handy-Browser einmal, danach nie wieder', async () => {
  const p = await phone('Android', { userAgent: 'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Mobile Safari/537.36' })
  await p.goto(BASE); await button(p, 'Los geht’s').click(); await p.getByLabel('Hauscode').fill(CODE); await signIn(p, 'test@example.org'); await button(p, 'Anmelden').click()
  await button(p, '„Unser Haus“ beitreten').click(); await p.getByRole('navigation').waitFor(); const hint = p.getByRole('button', { name: /als App ablegen/ }); assert.equal(await hint.count(), 0) // erst, wenn etwas geplant ist
  await p.getByRole('button', { name: /frei. Gericht/ }).first().click(); await p.keyboard.type('Linsensuppe'); await p.keyboard.press('Enter'); await p.keyboard.press('Escape'); await dish(p, 'Linsensuppe').waitFor()
  await hint.waitFor(); await photo(p, 'hinweis'); await button(p, 'Hinweis schließen').click(); await hint.waitFor({ state: 'detached' }); await p.reload(); await dish(p, 'Linsensuppe').waitFor(); assert.equal(await hint.count(), 0)
  await p.context().close()
})
await step('Lädt ein Blatt nicht, etwa nach einer neuen Fassung, bleibt die App nicht leer, sondern bietet Neuladen an', async () => {
  assert.deepEqual(errors, []); await a.route('**/assets/sheets-*.js', (r) => r.fulfill({ status: 404, body: '' })); await a.reload(); await a.getByRole('navigation').waitFor(); await button(a, 'Einstellungen').click()
  await a.getByRole('heading', { name: 'Da hat etwas nicht geklappt' }).waitFor(); await photo(a, 'panne'); await a.unroute('**/assets/sheets-*.js'); await button(a, 'Neu laden').click()
  await a.getByRole('navigation').waitFor(); await button(a, 'Einstellungen').click(); await a.getByRole('dialog', { name: 'Einstellungen' }).waitFor(); for (const e of errors.splice(0)) assert.match(e, /dynamically imported module|sheets/)
})
await step('Nichts ging schief', async () => { assert.deepEqual(errors, []) })
await end()
