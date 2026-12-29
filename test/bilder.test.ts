// Jedes Bild, das eine Regel in food.tsx nennt, liegt auch in bilder.svg, und keins umsonst
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const read = (name: string) => readFileSync(new URL(`../src/web/${name}`, import.meta.url), 'utf8')
it('Regeln und Bilder passen zusammen', () => {
  const named = [...read('food.tsx').matchAll(/', '([a-z-]+)'\]|: '([a-z-]+)'[,\s]/g)].map((m) => m[1] ?? m[2]!), drawn = [...read('bilder.svg').matchAll(/<symbol id="([^"]+)"/g)].map((m) => m[1]!)
  expect([...new Set(named)].sort()).toEqual([...drawn].sort())
})
