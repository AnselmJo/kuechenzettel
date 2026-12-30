// Was neben dem normalen Ablauf liegt: nach dem Einkauf, Verlauf aus Bring!, Teilen aus anderen Apps, Hinweis zum Ablegen.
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
await step('Aus anderen Apps geteilt: Antwort einer KI, Nachricht aus WhatsApp, Seite aus dem Browser', async () => {
  const share = async (fields: Record<string, string>) => { await a.goto(`${BASE}/teilen?${new URLSearchParams(fields)}`); await a.getByRole('dialog', { name: /Einfügen|Liste schreiben/ }).waitFor() }
  await share({ text: '**Linsen-Bolognese**\n\n**Portionen:** 4\n**Zeit:** 35 Min.\n\n### Zutaten\n- 250 g rote Linsen\n- 1 Dose Tomaten\n- 500 g Spaghetti\n\n### Zubereitung\n1. Linsen kochen.\n2. Mit Tomaten köcheln.' })
  await a.getByText('1 Rezept', { exact: true }).waitFor(); await a.getByText(/^Linsen-Bolognese/).last().waitFor(); await photo(a, 'geteilt-ki'); await button(a, 'Schließen').click()
  await share({ text: '[30.12.26, 18:02:11] Kim: Milch\n[30.12.26, 18:02:20] Kim: 6 Eier\n[30.12.26, 18:03:01] Kim: Brot' })
  await a.getByText('3 Artikel').waitFor(); await a.getByRole('checkbox', { name: 'Eier' }).waitFor(); await button(a, 'Schließen').click()
  await a.route('**/api/rezept**', (r) => r.fulfill({ json: { title: 'Kürbisrisotto', source: 'web', url: 'https://example.org/risotto', ingredients: [{ name: 'Speck' }] } }))
  await share({ title: 'Kürbisrisotto | Kochseite', url: 'https://example.org/risotto' }); await a.getByText(/^Kürbisrisotto/).last().waitFor(); await a.getByText('Nicht vegetarisch: Speck').waitFor(); await photo(a, 'geteilt-seite'); await button(a, 'Schließen').click(); await a.unroute('**/api/rezept**')
})
await step('PDF wird auf dem Handy gelesen, ein Foto geht mit der Frage an die KI', async () => {
  const paper = await a.context().newPage(); await paper.setContent('<h1>Omas Kartoffelsuppe</h1><div style="columns:2"><p><b>Zutaten für 4 Personen</b></p><p>1 kg Kartoffeln</p><p>2 Möhren</p><p>1 Zwiebel</p><p>1 l Gemüsebrühe</p><p style="break-before:column"><b>Zubereitung</b></p><p>Kartoffeln schälen.</p><p>Möhren schneiden.</p><p>Alles 25 Minuten kochen.</p><p>Abschmecken.</p></div>')
  const pdf = await paper.pdf(), photo2 = await paper.screenshot(); await paper.goto('about:blank'); const empty = await paper.pdf(); await paper.close()
  await a.evaluate(() => { const nav = navigator as Navigator & { sent?: string }; nav.canShare = () => true; nav.share = async (d) => { nav.sent = d!.files![0]!.name }; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t: string) => { (window as Window & { copied?: string }).copied = t } } }) })
  await tab(a, 'Rezepte'); await button(a, 'Einfügen').click(); const sheet = a.getByRole('dialog', { name: 'Einfügen' }), pick = sheet.getByLabel('PDF oder Foto wählen'); await photo(a, 'einfuegen')
  await pick.setInputFiles({ name: 'leer.pdf', mimeType: 'application/pdf', buffer: empty }); await sheet.getByText(/stehen nur Bilder/).waitFor()
  await pick.setInputFiles({ name: 'kaputt.pdf', mimeType: 'application/pdf', buffer: Buffer.from('kein pdf') }); await sheet.getByText(/lässt sich nicht lesen/).waitFor()
  await pick.setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: photo2 }); await photo(a, 'foto-ki'); await button(a, 'Foto an deine KI').click(); await sheet.getByText(/^Frage kopiert/).waitFor()
  assert.deepEqual(await a.evaluate(() => [(navigator as Navigator & { sent?: string }).sent, (window as Window & { copied?: string }).copied!.slice(0, 13)]), ['foto.png', 'Lies aus dem '])
  await button(a, 'Schließen').click(); await button(a, 'Einfügen').click(); await pick.setInputFiles({ name: 'suppe.pdf', mimeType: 'application/pdf', buffer: pdf })
  await sheet.getByText('1 Rezept', { exact: true }).waitFor(); await sheet.getByText(/^Omas Kartoffelsuppe/).last().waitFor(); await photo(a, 'pdf')
  await button(a, 'Zu den Rezepten').click(); await a.getByRole('main').getByText('Omas Kartoffelsuppe').click(); for (const text of ['Gemüsebrühe', 'Abschmecken.']) await a.getByText(text).first().waitFor(); await button(a, 'Schließen').click()
})
await step('Hinweis zum Ablegen: im Handy-Browser einmal, danach nie wieder', async () => {
  const p = await phone('Android', { userAgent: 'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Mobile Safari/537.36' })
  await p.goto(BASE); await button(p, 'Los geht’s').click(); await p.getByLabel('Hauscode').fill(CODE); await signIn(p, 'test@example.org'); await button(p, 'Anmelden').click()
  await button(p, '„Unser Haus“ beitreten').click(); await p.getByRole('navigation').waitFor(); const hint = p.getByRole('button', { name: /als App ablegen/ }); assert.equal(await hint.count(), 0) // erst, wenn etwas geplant ist
  await p.getByRole('button', { name: /frei. Gericht/ }).first().click(); await p.keyboard.type('Linsensuppe'); await p.keyboard.press('Enter'); await p.keyboard.press('Escape'); await dish(p, 'Linsensuppe').waitFor()
  await hint.waitFor(); await photo(p, 'hinweis'); await button(p, 'Hinweis schließen').click(); await hint.waitFor({ state: 'detached' }); await p.reload(); await dish(p, 'Linsensuppe').waitFor(); assert.equal(await hint.count(), 0)
  await p.context().close()
})
await step('Gast ohne Bring!: durchgehen, dann öffnet sich Bring! mit dem, was angehakt blieb', async () => {
  await tab(a, 'Woche'); await a.getByRole('button', { name: /frei. Gericht/ }).first().click(); await a.keyboard.type('Omas Kartoffelsuppe'); await a.keyboard.press('Enter'); await a.keyboard.press('Escape')
  await button(a, 'Einstellungen').click(); await button(a, 'Einladen').click(); const link = (await a.getByText(`${BASE}/einladung#`).innerText()).trim(); await button(a, 'Schließen').click(); await button(a, 'Schließen').click()
  const g = await phone('Gast'); let opened = ''; await g.route('https://api.getbring.com/**', (r) => { opened = r.request().url(); return r.fulfill({ contentType: 'text/html', body: 'Bring!' }) })
  await g.goto(link); await button(g, 'Ohne Bring!-Konto mitmachen').click(); await g.getByRole('textbox').first().fill('Oma'); await photo(g, 'gast'); await g.keyboard.press('Enter')
  await button(g, '4 an Bring!').click(); const sheet = g.getByRole('dialog', { name: 'Was wird gebraucht?' }); await sheet.getByRole('checkbox', { name: /Zwiebel/ }).uncheck(); await sheet.getByRole('button', { name: '3 an Bring!' }).click()
  await until(() => Boolean(opened), 'Bring! geöffnet'); const page = await (await fetch(new URL(opened).searchParams.get('url')!)).text(); assert.match(page, /1 kg Kartoffeln/); assert.doesNotMatch(page, /Zwiebel/)
  await g.context().close()
})
await step('Nichts ging schief', async () => { assert.deepEqual(errors, []) })
await end()
