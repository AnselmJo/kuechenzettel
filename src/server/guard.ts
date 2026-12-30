// Bremse gegen Raten, für alle Server-Instanzen gemeinsam. Merkt sich nur im Speicher, schreibt nichts.
import { DurableObject } from 'cloudflare:workers'
import type { Env } from './worker.ts'

export interface Limit { key: string; max: number; seconds: number }

export class Tally {
  private hits = new Map<string, number[]>()

  full({ key, max, seconds }: Limit): boolean { return (this.hits.get(key) ?? []).filter((t) => Date.now() - t < seconds * 1000).length >= max }
  // Zählt den Versuch und sagt, ob er noch erlaubt ist
  allow(limits: Limit[]): boolean {
    const now = Date.now()
    if (this.hits.size > 5000) for (const key of [...this.hits.keys()].slice(0, 2500)) this.hits.delete(key)
    return limits.map(({ key, max, seconds }) => {
      const recent = (this.hits.get(key) ?? []).filter((t) => now - t < seconds * 1000)
      this.hits.delete(key) // ans Ende rücken, damit beim Aufräumen das Älteste geht
      this.hits.set(key, [...recent.slice(-max), now])
      return recent.length < max
    }).every(Boolean)
  }
}

export class Guard extends DurableObject<Env> {
  private tally = new Tally()
  allow(limits: Limit[]): boolean { return this.tally.allow(limits) }
}

// IPv6-Anschlüsse haben sehr viele Adressen, gezählt wird deshalb das Netz
export const network = (ip: string) => (ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip)
