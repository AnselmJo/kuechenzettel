// Durchgehender Test: die gebaute App in zwei echten Browsern gegen den echten Server und die Bring!-Attrappe.
// Die Teile hängen nicht voneinander ab und laufen gleichzeitig.
//   npm run test:app      braucht ein installiertes Google Chrome
//   BILDER=ordner npm run test:app      legt unterwegs Bildschirmfotos ab
//   node scripts/app/extras.ts      nur ein Teil
import { spawn } from 'node:child_process'

const run = (part: string) => new Promise<number>((done) => {
  const child = spawn(process.execPath, [`scripts/app/${part}.ts`], { stdio: ['ignore', 'pipe', 'pipe'] })
  let output = ''
  child.stdout.on('data', (d) => (output += d)); child.stderr.on('data', (d) => (output += d))
  child.on('close', (code) => { console.log(`\nApp-Test: ${part}\n\n${output}`); done(code ?? 1) })
})
const codes = await Promise.all(['ablauf', 'extras', 'teilen', 'doppelt'].map(run))
process.exit(codes.some(Boolean) ? 1 : 0)
