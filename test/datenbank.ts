// Verhält sich wie ctx.storage.sql bei Cloudflare, nur im Speicher
import { DatabaseSync } from 'node:sqlite'

export const memory = () => {
  const db = new DatabaseSync(':memory:')
  return { exec: (text: string, ...values: (string | number | null)[]) => { if (/^\s*-- /.test(text)) { db.exec(text); return { toArray: () => [], one: () => undefined } } const rows = db.prepare(text).all(...values); return { toArray: () => rows, one: () => rows[0], [Symbol.iterator]: () => rows[Symbol.iterator]() } } }
}
