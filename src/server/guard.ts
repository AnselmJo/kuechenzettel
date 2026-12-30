// Bremse gegen Raten. Tally zählt nur im Speicher dieser Instanz, Guard für alle gemeinsam und auch über den Schlaf hinweg.
import { DurableObject } from 'cloudflare:workers'
import type { Env } from './worker.ts'

export interface Limit { key: string; max: number; seconds: number }

export class Tally {
  private hits = new Map<string, number[]>()
  private recent({ key, seconds }: Limit) { return (this.hits.get(key) ?? []).filter((t) => Date.now() - t < seconds * 1000) }
  full(limit: Limit): boolean { return this.recent(limit).length >= limit.max }
  add(limit: Limit) {
    if (this.hits.size > 5000) for (const key of [...this.hits.keys()].slice(0, 2500)) this.hits.delete(key)
    const times = [...this.recent(limit), Date.now()]
    this.hits.delete(limit.key) // ans Ende rücken, damit beim Aufräumen das Älteste geht
    this.hits.set(limit.key, times)
  }
}

// Cloudflare legt ein ruhiges Objekt nach Sekunden schlafen, deshalb stehen die Versuche in der Datenbank. Die Schlüssel sind Fingerabdrücke
export class Guard extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    ctx.storage.sql.exec('create table if not exists hits (key text primary key, times text not null, ends_at integer not null)')
    ctx.storage.sql.exec('delete from hits where ends_at < ?', Date.now())
  }
  // Erlaubt nur, wenn keine Grenze erreicht ist. Abgelehntes zählt nicht mit, sonst könnte einer alle aussperren
  allow(limits: Limit[]): boolean {
    const { sql } = this.ctx.storage, now = Date.now()
    const seen = limits.map((l) => ({ ...l, times: (JSON.parse(sql.exec<{ times: string }>('select times from hits where key = ?', l.key).toArray()[0]?.times ?? '[]') as number[]).filter((t) => now - t < l.seconds * 1000) }))
    if (seen.some((s) => s.times.length >= s.max)) return false
    for (const { key, times, seconds } of seen) sql.exec('insert or replace into hits (key, times, ends_at) values (?, ?, ?)', key, JSON.stringify([...times, now]), now + seconds * 1000)
    return true
  }
}

// IPv6-Anschlüsse haben sehr viele Adressen, gezählt wird deshalb das Netz
export const network = (ip: string) => (ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip)
