// Baut den klickbaren Entwurf als eine einzige HTML-Datei: npm run demo
import { readFileSync, writeFileSync, rmSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  mode: 'entwurf',
  resolve: { alias: [{ find: /^\.\/pdf\.ts$/, replacement: fileURLToPath(new URL('./src/web/pdf-entwurf.ts', import.meta.url)) }] }, // das Lesegerät für PDFs wäre doppelt so groß wie der ganze Entwurf
  plugins: [react(), tailwind(), {
    name: 'eine-datei',
    closeBundle() {
      const files = readdirSync('dist-demo/assets')
      const read = (end: string) => readFileSync(`dist-demo/assets/${files.find((f) => f.endsWith(end))}`, 'utf8')
      const html = `<!DOCTYPE html>
<html lang="de"><head><meta charset="utf-8"><title>Küchenzettel Entwurf</title>
<meta name="claude:search" content="Klickbarer Entwurf der App Küchenzettel, eines Wochenplaners mit Einkaufsliste. Man plant Gerichte je Tag, fügt Listen, Rezepte oder Wochenpläne als Text ein und schickt zusammengefasste Zutaten an eine nachgestellte Bring!-Liste. Ruhige Listen in Weiß und Grün, für das Handy gebaut.">
<meta name="viewport" content="width=device-width, initial-scale=1, interactive-widget=resizes-content">
<style>${read('.css')}</style></head><body><div id="root"></div>
<script type="module">${read('.js').replaceAll('</script', '<\\/script')}</script></body></html>`
      writeFileSync('docs/entwurf.html', html)
      rmSync('dist-demo', { recursive: true })
    },
  }],
  build: { outDir: 'dist-demo', target: 'es2022', modulePreload: false, assetsInlineLimit: 10_000_000, chunkSizeWarningLimit: 1000, rolldownOptions: { output: { codeSplitting: false } } },
})
