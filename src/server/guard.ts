// Bremse gegen Raten, eine für alle Server-Instanzen.
import { DurableObject } from 'cloudflare:workers'
import type { Env } from './worker.ts'

export interface Limit { key: string; max: number; seconds: number }

// Cloudflare legt ein ruhiges Objekt nach Sekunden schlafen, deshalb stehen die Versuche in der Datenbank. Die Schlüssel sind Fingerabdrücke
export class Guard extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    ctx.storage.sql.exec('create table if not exists hits (key text primary key, times text not null, ends_at integer not null)')
    ctx.storage.sql.exec('delete from hits where ends_at < ?', Date.now())
  }
  private times({ key, seconds }: Limit): number[] { return (JSON.parse(this.ctx.storage.sql.exec<{ times: string }>('select times from hits where key = ?', key).toArray()[0]?.times ?? '[]') as number[]).filter((t) => Date.now() - t < seconds * 1000) }
  private count(limit: Limit) { this.ctx.storage.sql.exec('insert or replace into hits (key, times, ends_at) values (?, ?, ?)', limit.key, JSON.stringify([...this.times(limit), Date.now()]), Date.now() + limit.seconds * 1000) }
  // Erlaubt nur, wenn keine Grenze erreicht ist. Abgelehntes zählt nicht mit, sonst könnte einer alle aussperren
  allow(limits: Limit[]): boolean {
    if (limits.some((l) => this.times(l).length >= l.max)) return false
    limits.forEach((l) => this.count(l))
    return true
  }
  // Der Hauscode: nur Falsches zählt. In der Pause hilft auch der richtige nicht, sonst fände man ihn durch Weiterraten
  knock(limit: Limit, right: boolean): boolean {
    if (this.times(limit).length >= limit.max) return false
    if (!right) this.count(limit)
    return true
  }
}

// IPv6-Anschlüsse haben sehr viele Adressen, gezählt wird deshalb das Netz
export const network = (ip: string) => (ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip)
