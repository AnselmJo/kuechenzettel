// Zwei Handys für die App-Tests: die gebaute App in echten Browsern gegen den echten Server und die Bring!-Attrappe.
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, type BrowserContextOptions, type Page } from 'playwright-core'
import { startFakeBring } from '../bring-attrappe.ts'

export const CODE = 'haus-code-im-test'
export const tab = (p: Page, name: string) => p.getByRole('navigation').getByRole('button', { name }).click()
export const button = (p: Page, name: string | RegExp) => p.getByRole('button', { name, ...(typeof name === 'string' && { exact: true }) }).last()
export const signIn = async (p: Page, email: string, password = 'geheim') => { await p.getByLabel('E-Mail bei Bring!').fill(email); await p.getByLabel('Passwort bei Bring!').fill(password) }
export const dish = (p: Page, name: string) => p.getByRole('main').getByRole('button', { name, exact: true })

export async function start(port: number) {
  const PORT = Number(process.env.PORT ?? port) // PORT=8831 node scripts/app/ablauf.ts: mehrere gleichzeitig, um Wackler zu finden
  const BASE = `http://localhost:${PORT}`
  const fake = await startFakeBring(), state = mkdtempSync(join(tmpdir(), 'kz-app-'))
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/proxy/i.test(k)))
  const wrangler = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--inspector-port', String(PORT + 1000), '--ip', '127.0.0.1', '--persist-to', state, '--var', `BRING_URL:${fake.url}`, '--var', 'SECRET:nur-fuer-tests-0123456789-0123456789', '--var', `HAUSCODE:${CODE}`, '--log-level', 'warn', '--show-interactive-dev-session=false'], { env: { ...env, WRANGLER_SEND_METRICS: 'false', CI: '1' }, stdio: ['ignore', 'pipe', 'pipe'], detached: true })
  let output = ''
  wrangler.stdout.on('data', (d) => (output += d)); wrangler.stderr.on('data', (d) => (output += d))
  const browser = await chromium.launch({ channel: 'chrome' })
  const stop = async () => { await browser.close(); try { process.kill(-wrangler.pid!, 'SIGTERM') } catch { /* schon aus */ } await fake.close(); rmSync(state, { recursive: true, force: true }) }

  const errors: string[] = []
  const phone = async (name: string, more: BrowserContextOptions = {}) => {
    const context = await browser.newContext({ viewport: { width: 360, height: 760 }, hasTouch: true, isMobile: true, locale: 'de-DE', ...more }), page = await context.newPage()
    page.setDefaultTimeout(6000)
    page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`))
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|WebSocket connection|profilepictures/.test(m.text())) errors.push(`${name}: ${m.text()}`) })
    pages.push(page)
    return page
  }
  let passed = 0
  const pages: Page[] = []
  const step = async (what: string, work: () => Promise<void>) => {
    try { await work(); passed++; console.log(`  ✓ ${what}`) } catch (error) {
      console.error(`  ✗ ${what}\n`, error, '\n', errors.join('\n'), output.slice(-1500))
      for (const [i, p] of pages.entries()) await p.screenshot({ path: join(process.env.BILDER ?? tmpdir(), `fehler-${PORT}-${i + 1}.png`) }).catch(() => {})
      await stop(); process.exit(1)
    }
  }
  const photo = async (p: Page, name: string) => { if (process.env.BILDER) { await p.waitForTimeout(300); await p.screenshot({ path: join(process.env.BILDER, `${name}.png`) }) } }
  const until = async (test: () => boolean | Promise<boolean>, what: string) => { const t = Date.now(); while (!(await test())) { if (Date.now() - t > 6000) throw new Error(`Warten vergeblich: ${what}`); await new Promise((r) => setTimeout(r, 20)) } }
  const onList = (id = 'liste-1') => fake.lists.get(id)!.purchase.map((i) => `${i.itemId}: ${i.specification}`).sort()

  for (let i = 0; ; i++) { try { await fetch(`http://127.0.0.1:${PORT}/api/ich`); break } catch { if (i > 150) { console.error(output); await stop(); process.exit(1) } await new Promise((r) => setTimeout(r, 200)) } }
  const end = async () => { console.log(`\n${passed} Prüfungen.\n`); await stop(); process.exit(0) }
  return { BASE, fake, phone, step, photo, until, onList, errors, end }
}
