// Durchgehender Test: die gebaute App in zwei echten Browsern gegen den echten Server und die Bring!-Attrappe.
//   npm run test:app      braucht ein installiertes Google Chrome
//   BILDER=ordner npm run test:app      legt unterwegs Bildschirmfotos ab
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, type Page } from 'playwright-core'
import { startFakeBring } from './bring-attrappe.ts'

const PORT = 8798, BASE = `http://localhost:${PORT}`, CODE = 'haus-code-im-test'
const fake = await startFakeBring(), state = mkdtempSync(join(tmpdir(), 'kz-app-'))
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/proxy/i.test(k)))
const wrangler = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--inspector-port', String(PORT + 1000), '--ip', '127.0.0.1', '--persist-to', state, '--var', `BRING_URL:${fake.url}`, '--var', 'SECRET:nur-fuer-tests-0123456789-0123456789', '--var', `HAUSCODE:${CODE}`, '--log-level', 'warn', '--show-interactive-dev-session=false'], { env: { ...env, WRANGLER_SEND_METRICS: 'false', CI: '1' }, stdio: ['ignore', 'pipe', 'pipe'], detached: true })
let output = ''
wrangler.stdout.on('data', (d) => (output += d)); wrangler.stderr.on('data', (d) => (output += d))
const browser = await chromium.launch({ channel: 'chrome' })
const stop = async () => { await browser.close(); try { process.kill(-wrangler.pid!, 'SIGTERM') } catch { /* schon aus */ } await fake.close(); rmSync(state, { recursive: true, force: true }) }

const errors: string[] = []
const phone = async (name: string) => {
  const context = await browser.newContext({ viewport: { width: 360, height: 760 }, hasTouch: true, isMobile: true, locale: 'de-DE' }), page = await context.newPage()
  page.setDefaultTimeout(6000)
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`))
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|WebSocket connection|profilepictures/.test(m.text())) errors.push(`${name}: ${m.text()}`) })
  return page
}
let passed = 0
const pages: Page[] = []
const step = async (name: string, work: () => Promise<void>) => {
  try { await work(); passed++; console.log(`  ✓ ${name}`) } catch (error) {
    console.error(`  ✗ ${name}\n`, error, '\n', errors.join('\n'), output.slice(-1500))
    for (const [i, p] of pages.entries()) await p.screenshot({ path: join(process.env.BILDER ?? tmpdir(), `fehler-${i + 1}.png`) }).catch(() => {})
    await stop(); process.exit(1)
  }
}
const photo = async (p: Page, name: string) => { if (process.env.BILDER) { await p.waitForTimeout(300); await p.screenshot({ path: join(process.env.BILDER, `${name}.png`) }) } }
const until = async (test: () => boolean | Promise<boolean>, what: string) => { const t = Date.now(); while (!(await test())) { if (Date.now() - t > 6000) throw new Error(`Warten vergeblich: ${what}`); await new Promise((r) => setTimeout(r, 20)) } }
const onList = (id = 'liste-1') => fake.lists.get(id)!.purchase.map((i) => `${i.itemId}: ${i.specification}`).sort()

for (let i = 0; ; i++) { try { await fetch(`http://127.0.0.1:${PORT}/api/ich`); break } catch { if (i > 150) { console.error(output); await stop(); process.exit(1) } await new Promise((r) => setTimeout(r, 200)) } }
console.log('\nApp-Test\n')
const [a, b] = [await phone('Handy 1'), await phone('Handy 2')]
pages.push(a, b)
const tab = (p: Page, name: string) => p.getByRole('navigation').getByRole('button', { name }).click()
const button = (p: Page, name: string | RegExp) => p.getByRole('button', { name, ...(typeof name === 'string' && { exact: true }) }).last()
const signIn = async (p: Page, email: string, password = 'geheim') => { await p.getByLabel('E-Mail bei Bring!').fill(email); await p.getByLabel('Passwort bei Bring!').fill(password) }
const dish = (p: Page, name: string) => p.getByRole('main').getByRole('button', { name, exact: true })

await step('Anmelden: falscher Hauscode und falsches Passwort werden erklärt', async () => {
  await a.goto(BASE); await a.getByText('Woche planen').waitFor(); await photo(a, 'vorstellung'); await button(a, 'Los geht’s').click(); await photo(a, 'anmelden')
  await a.getByLabel('Hauscode').fill('geraten'); await signIn(a, 'test@example.org'); await button(a, 'Anmelden').click()
  await a.getByRole('alert').filter({ hasText: 'Hauscode' }).waitFor()
  await a.getByLabel('Hauscode').fill(CODE); await signIn(a, 'test@example.org', 'falsch'); await button(a, 'Anmelden').click()
  await a.getByRole('alert').filter({ hasText: 'Passwort' }).waitFor()
})
await step('Haushalt anlegen, danach steht der Cursor auf heute', async () => {
  await signIn(a, 'test@example.org'); await button(a, 'Anmelden').click()
  await a.getByLabel('Name').fill('Unser Haus'); await button(a, 'vegetarisch').click(); await photo(a, 'haushalt'); await button(a, 'Los geht’s').click()
  await a.getByPlaceholder('Name oder Link').waitFor()
  assert.equal(await a.evaluate(() => document.activeElement?.getAttribute('placeholder')), 'Name oder Link')
})
await step('Planen: Eingabetaste springt zum nächsten Tag, nach dem Neuladen ist alles da', async () => {
  for (const name of ['Linsensuppe', 'Nudelauflauf']) { await a.keyboard.type(name); await a.keyboard.press('Enter') }
  await a.keyboard.press('Escape'); await dish(a, 'Nudelauflauf').waitFor()
  await until(() => a.evaluate(() => localStorage.getItem('ausstehend') === null), 'vom Server bestätigt')
  await a.reload(); await dish(a, 'Linsensuppe').waitFor(); await dish(a, 'Nudelauflauf').waitFor()
})
await step('Zweites Handy kommt per Einladung dazu, das Geheimnis verschwindet aus der Adresse', async () => {
  await button(a, 'Einstellungen').click(); await button(a, 'Einladen').click()
  const link = (await a.getByText(`${BASE}/einladung#`).innerText()).trim()
  await photo(a, 'einladen'); await button(a, 'Schließen').click(); await button(a, 'Schließen').click()
  await b.goto(link); await b.getByText('Einladung zu „Unser Haus“').waitFor(); assert.equal(b.url(), `${BASE}/`)
  await photo(b, 'einladung'); await button(b, 'Mit Bring! mitmachen').click(); await signIn(b, 'zwei@example.org'); await button(b, 'Anmelden').click()
  await dish(b, 'Linsensuppe').waitFor()
})
await step('Name antippen und ändern, erscheint sofort auf dem anderen Handy', async () => {
  await dish(b, 'Linsensuppe').click(); await b.getByLabel('Name, antippen zum Ändern').fill('Linsensuppe mit Brot'); await b.keyboard.press('Enter')
  await dish(a, 'Linsensuppe mit Brot').waitFor(); await b.getByLabel('Wer kocht?').first().click(); await b.getByRole('button', { name: 'Alex' }).last().click()
  await button(b, 'Gekocht').click(); await button(b, 'Schließen').click()
  await a.getByRole('img', { name: 'Alex' }).waitFor()
})
await step('Weit nach rechts wischen löscht, „Zurück“ holt es wieder', async () => {
  const swipe = async (far: number) => { const box = (await dish(a, 'Nudelauflauf').boundingBox())!, y = box.y + box.height / 2; await a.mouse.move(box.x + 20, y); await a.mouse.down(); await a.mouse.move(box.x + 80, y, { steps: 4 }); await a.mouse.move(box.x + far, y, { steps: 4 }); await photo(a, `wischen-${far}`); await a.mouse.up(); await a.waitForTimeout(250) }
  await swipe(90); assert.equal(await dish(a, 'Nudelauflauf').count(), 1) // zu kurz: bleibt, und öffnet auch nichts
  assert.equal(await a.locator('dialog[open]').count(), 0)
  await swipe(230); await dish(b, 'Nudelauflauf').waitFor({ state: 'detached' })
  await button(a, 'Zurück').click(); await dish(b, 'Nudelauflauf').waitFor()
})
await step('Liste schreiben: Mengen werden mit Bring! zusammengezählt, Markierung geht mit', async () => {
  fake.lists.get('liste-1')!.purchase.push({ uuid: 'f1', itemId: 'Tomatenmark', specification: '1' })
  await tab(a, 'Einkauf'); await a.getByRole('button', { name: /^Tomatenmark, 1, abhaken/ }).waitFor()
  await button(a, 'Ganze Liste schreiben').click(); await a.getByLabel('Text oder Link einfügen').fill('1 Tomatenmark\n2 l Milch'); await a.getByText('zusammen 2').waitFor()
  await button(a, 'Dringend').click(); await photo(a, 'liste-schreiben'); await button(a, '2 an Bring!').click()
  await until(() => onList().join() === 'Milch: 2 l,Tomatenmark: 2', 'Liste in Bring!')
  await until(() => fake.lists.get('liste-1')!.purchase.every((i) => i.attributes?.[0]?.content.urgent === true), 'Markierung in Bring!')
  await a.getByRole('button', { name: /^Tomatenmark, 2, Dringend/ }).waitFor(); await photo(a, 'einkauf')
  await button(a, 'Zurück').click(); await until(() => onList().join() === 'Tomatenmark: 1', 'zurückgenommen')
})
await step('Abhaken und Verschieben kommen auf dem anderen Handy an', async () => {
  await tab(b, 'Einkauf'); await b.getByRole('button', { name: /^Tomatenmark, 1, abhaken/ }).waitFor()
  await a.getByRole('button', { name: /^Tomatenmark, 1, abhaken/ }).click(); await until(() => !onList().length, 'abgehakt')
  await b.getByText('Zuhause ist leer').waitFor()
  await button(a, 'Zurück').click(); await until(() => onList().join() === 'Tomatenmark: 1', 'wieder da')
  await b.getByRole('button', { name: /^Tomatenmark, 1, abhaken/ }).click({ button: 'right' }); await button(b, 'Drogerie').click(); await button(b, 'Fertig').click()
  await until(() => onList('liste-2').join() === 'Tomatenmark: 1' && !onList().length, 'verschoben')
})
await step('Artikel umbenennen: neuer Name in Bring!, „Zurück“ holt den alten', async () => {
  await b.getByRole('tab', { name: 'Drogerie' }).click(); await b.getByRole('button', { name: /^Tomatenmark, 1, abhaken/ }).click({ button: 'right' })
  await b.getByLabel('Name', { exact: true }).fill('Passata'); await photo(b, 'umbenennen'); await button(b, 'Fertig').click()
  await until(() => onList('liste-2').join() === 'Passata: 1', 'umbenannt'); await b.getByRole('button', { name: /^Passata, 1, abhaken/ }).waitFor()
  await button(b, 'Zurück').click(); await until(() => onList('liste-2').join() === 'Tomatenmark: 1', 'alter Name')
})
await step('Aus Cookidoo geteilt: kommt mit dem richtigen Namen auf den nächsten freien Tag. Führt eine fremde Seite im Browser dorthin, wird erst gefragt', async () => {
  const link = 'https://cookidoo.de/recipes/recipe/de-DE/r1', sentence = 'Schau dir dieses köstliche Rezept an, das ich auf Cookidoo gefunden habe: ', share = `/teilen?title=${encodeURIComponent('Frei erfunden')}&text=${encodeURIComponent(`${sentence}\n\nLinsencurry ${link}`)}`, phone = a.context()
  await phone.route('**/api/rezept**', (r) => r.fulfill({ json: { title: 'Linsencurry', source: 'cookidoo', url: link, ingredients: [] } }))
  await phone.route('https://fremd.example.org/', (r) => r.fulfill({ contentType: 'text/html', body: `<a href="${BASE}${share}">weiter</a>` }))
  const clean = async (p: Page) => { for (const text of ['Frei erfunden', 'Schau dir dieses']) assert.equal(await p.getByText(text).filter({ visible: true }).and(p.locator(':not(textarea)')).count(), 0, text) }
  await a.goto(BASE + share); await dish(a, 'Linsencurry').waitFor(); await a.getByText(/^Rezept am /).waitFor(); await photo(a, 'geteilt'); await clean(a)
  await button(a, 'Zurück').click(); await dish(a, 'Linsencurry').waitFor({ state: 'detached' })
  for (const text of ['Omas Kuchen https://example.org/kuchen', 'https://cookidoo.boese.example/x', 'https://cookidoo.de/created-recipes/public/recipes/de-DE/1', 'https://a:b:c/ kaputt']) { await a.goto(`${BASE}/teilen?text=${encodeURIComponent(text)}`); await a.getByRole('dialog', { name: 'Einfügen' }).waitFor(); await button(a, 'Schließen').click() }
  await a.goto('https://fremd.example.org/'); await a.getByText('weiter').click(); const sheet = a.getByRole('dialog', { name: 'Einfügen' }); await sheet.getByText('Linsencurry', { exact: true }).waitFor(); await photo(a, 'geteilt-fragen'); await clean(a)
  assert.equal(await dish(a, 'Linsencurry').count(), 0); await button(a, 'Schließen').click()
  // Android meldet beim Teilen dasselbe wie eine fremde Seite. In der abgelegten App wird trotzdem gleich geplant
  const app = await phone.newPage(); await app.addInitScript(() => { const real = matchMedia; window.matchMedia = (q) => (q.includes('standalone') ? { ...real(q), matches: true } as MediaQueryList : real(q)) })
  await app.goto('https://fremd.example.org/'); const [live] = await Promise.all([app.waitForEvent('websocket'), app.getByText('weiter').click()]); await dish(app, 'Linsencurry').waitFor(); await clean(app)
  // Was früher mit dem Satz davor gespeichert wurde, berichtigt sich beim nächsten Start von selbst
  await app.evaluate(([url, title]) => new Promise<void>((ok, no) => {
    const ws = new WebSocket(url!.replace(/since=\d+/, 'since=0')); setTimeout(() => no(new Error('keine Antwort')), 5000)
    ws.onmessage = (e) => {
      const m = JSON.parse(String(e.data)) as { t: string; records: { type: string; id: string; data: Record<string, unknown> | null }[] }
      if (m.t === 'ok') { ws.close(); ok() }
      if (m.t !== 'state') return
      const recipe = m.records.find((r) => r.type === 'recipe' && r.data?.title === 'Linsencurry' && r.data.url)!
      ws.send(JSON.stringify({ t: 'do', change: { opId: 'alter-name', label: 'alt', records: [recipe, ...m.records.filter((r) => r.type === 'plan' && r.data?.recipeId === recipe.id)].map(({ type, id }) => ({ type, id, patch: { title } })) } }))
    }
  }), [live.url(), `${sentence}Linsencurry`])
  await dish(app, `${sentence}Linsencurry`).waitFor(); await app.goto(BASE); await dish(app, 'Linsencurry').waitFor(); await clean(app)
  await dish(app, 'Linsencurry').click(); await button(app, 'Aus der Woche löschen').click(); await dish(a, 'Linsencurry').waitFor({ state: 'detached' }); await app.close(); await phone.unroute('**/api/rezept**')
})
await step('Löschen im Gericht-Blatt ist ein eigener Knopf', async () => {
  await dish(a, 'Nudelauflauf').click(); await photo(a, 'gericht'); await button(a, 'Aus der Woche löschen').click(); await dish(a, 'Nudelauflauf').waitFor({ state: 'detached' })
  await button(a, 'Zurück').click(); await dish(a, 'Nudelauflauf').waitFor()
})
await step('Funkloch: Änderungen warten auf dem Handy und kommen genau einmal an', async () => {
  await tab(a, 'Woche'); await tab(b, 'Woche'); await b.context().setOffline(true)
  await b.getByRole('button', { name: /frei. Gericht/ }).first().click(); await b.keyboard.type('Ofenkartoffeln'); await b.keyboard.press('Enter'); await b.keyboard.press('Escape'); await dish(b, 'Ofenkartoffeln').waitFor()
  assert.equal(await dish(a, 'Ofenkartoffeln').count(), 0)
  await b.context().setOffline(false); await b.evaluate(() => dispatchEvent(new Event('online'))); await dish(a, 'Ofenkartoffeln').waitFor()
  await until(() => b.evaluate(() => localStorage.getItem('ausstehend') === null), 'bestätigt'); assert.equal(await dish(a, 'Ofenkartoffeln').count(), 1)
})
await step('Link: erst die Adresse, dann von selbst Titel und Zutaten der Seite', async () => {
  await a.route('**/api/rezept**', async (r) => { await new Promise((ok) => setTimeout(ok, 300)); await r.fulfill({ json: { title: 'Omas Kartoffelgratin', source: 'web', url: 'https://example.org/gratin', servings: 4, ingredients: [{ name: 'Kartoffeln', amount: { dimension: 'mass', value: 1000, unit: 'g' } }, { name: 'Zwiebeln', amount: { dimension: 'count', value: 2, unit: '' } }] } }) })
  await a.getByRole('button', { name: /frei. Gericht/ }).first().click(); await a.keyboard.type('https://example.org/gratin'); await a.keyboard.press('Enter'); await a.keyboard.press('Escape')
  await dish(a, 'Omas Kartoffelgratin').waitFor(); await dish(b, 'Omas Kartoffelgratin').waitFor()
  await button(b, '2 an Bring!').waitFor(); await photo(b, 'woche')
})
await step('Vor dem Senden durchgehen: abwählen gilt auf beiden Handys, bleibt nach dem Schließen und lässt sich zurücknehmen', async () => {
  const sheet = b.getByRole('dialog', { name: 'Was wird gebraucht?' }), onions = sheet.getByRole('checkbox', { name: /Zwiebeln/ })
  await button(b, '2 an Bring!').click(); await onions.uncheck(); await sheet.getByRole('button', { name: '1 an Bring!' }).waitFor(); await photo(b, 'durchgehen'); assert.equal(onList().length, 0)
  await button(a, '1 an Bring!').waitFor()
  await button(b, 'Schließen').click(); await button(b, '1 an Bring!').click(); assert.equal(await onions.isChecked(), false)
  await onions.check(); await button(a, '2 an Bring!').waitFor(); await onions.uncheck(); await button(a, '1 an Bring!').waitFor(); await button(b, 'Schließen').click()
})
await step('Bring! will neu verbunden werden: Blatt geht auf, danach geht es von selbst weiter', async () => {
  fake.killRefresh()
  await button(b, '1 an Bring!').click(); await b.getByRole('dialog', { name: 'Was wird gebraucht?' }).getByRole('button', { name: '1 an Bring!' }).click(); await b.getByRole('dialog', { name: 'Mit Bring! verbinden' }).waitFor(); await photo(b, 'neu-verbinden')
  await signIn(b, 'zwei@example.org'); await button(b, 'Verbinden').click()
  await until(() => onList().join().startsWith('Kartoffeln'), 'nach dem Verbinden gesendet'); assert.equal(onList().length, 1) // die abgewählten Zwiebeln nicht
  await b.getByRole('dialog', { name: 'Was wird gebraucht?' }).waitFor({ state: 'detached' }); await b.getByRole('button', { name: /an Bring!$/ }).waitFor({ state: 'detached' })
})
await step('Ideen gelten für den Haushalt: merken, wegnehmen, nie wieder vorschlagen', async () => {
  await a.getByRole('button', { name: 'Bearbeiten' }).click(); await a.getByLabel('Neue Idee, Name oder Link').fill('Käsespätzle'); await a.keyboard.press('Enter')
  await b.getByRole('button', { name: 'Käsespätzle', exact: true }).waitFor()
  const first = (await a.getByRole('button', { name: /nicht mehr vorschlagen$/ }).first().getAttribute('aria-label'))!; await a.getByRole('button', { name: first }).click()
  await a.getByRole('button', { name: first }).waitFor({ state: 'detached' }); await photo(a, 'ideen'); await button(a, 'Käsespätzle entfernen').click()
  await b.getByRole('button', { name: 'Käsespätzle', exact: true }).waitFor({ state: 'detached' }); await button(a, 'Schließen').click()
})
await step('Entfernt: das Handy verliert den Zugang, seine Daten sind weg', async () => {
  await button(a, 'Einstellungen').click(); await button(a, 'Kim').click(); await button(a, 'Kim entfernen').click(); await button(a, 'Entfernen').click()
  await b.getByText('Du hast keinen Zugang mehr zu diesem Haushalt.').waitFor(); await photo(b, 'entfernt')
  assert.deepEqual(await b.evaluate(() => [localStorage.getItem('haushalt'), localStorage.getItem('ausstehend')]), [null, null])
})
await step('Abmelden führt zur Anmeldung, nichts ging schief', async () => {
  await a.getByRole('button', { name: 'Abmelden', exact: true }).click(); await a.getByLabel('Hauscode').waitFor()
  assert.deepEqual(errors, [])
})
console.log(`\n${passed} Prüfungen insgesamt.`)
await stop()
process.exit(0)
