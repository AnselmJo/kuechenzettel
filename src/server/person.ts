// Eine Person: angemeldete Geräte und ihr Bring!-Zugang. Nur hier liegen die
// Bring!-Schlüssel, verschlüsselt. Das Passwort wird nie gespeichert.
import { DurableObject } from 'cloudflare:workers'
import { Bring, BringError, type BringActivity, type BringList, type BringMember, type BringSession, type BringState } from '../bring/client.ts'
import type { BringChange } from '../core/types.ts'
import { decrypt, encrypt, random, sha256 } from './crypto.ts'
import { PERSON_SCHEMA } from './schema.ts'
import type { Env } from './worker.ts'

// Fehler überleben den Weg zwischen Durable Objects nur als einfache Werte
export type Outcome<T> = { ok: true; value: T } | { ok: false; kind: string; message: string }

const IDLE = 180 * 86_400_000 // so lange unbenutzt, dann neu anmelden

export class Person extends DurableObject<Env> {
  private bring: Bring | undefined

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    ctx.storage.sql.exec(PERSON_SCHEMA)
  }

  private get(key: string) { return this.ctx.storage.sql.exec<{ value: string }>('select value from meta where key = ?', key).toArray()[0]?.value }
  private set(key: string, value: string) { this.ctx.storage.sql.exec('insert into meta (key, value) values (?, ?) on conflict (key) do update set value = excluded.value', key, value) }

  // Neues Gerät anmelden, gibt das Geheimnis fürs Cookie zurück
  async signIn(name: string, bring?: BringSession): Promise<string> {
    this.set('name', name)
    if (bring) await this.keep(bring)
    if (bring?.publicUuid) this.set('photo', new Bring({ baseUrl: this.env.BRING_URL }).photo(bring.publicUuid))
    const secret = random(), sql = this.ctx.storage.sql
    sql.exec('delete from sessions where seen_at < ?', Date.now() - IDLE)
    sql.exec('delete from sessions where hash in (select hash from sessions order by seen_at desc limit -1 offset 19)') // höchstens 20 Geräte
    sql.exec('insert into sessions (hash, created_at, seen_at) values (?, ?, ?)', await sha256(secret), Date.now(), Date.now())
    return secret
  }

  async check(secret: string): Promise<{ name: string; photo?: string; bring: boolean; households: { key: string; name: string }[] } | null> {
    const hash = await sha256(secret)
    const row = this.ctx.storage.sql.exec<{ seen_at: number }>('select seen_at from sessions where hash = ?', hash).toArray()[0]
    if (!row) return null
    if (Date.now() - row.seen_at > IDLE) { this.ctx.storage.sql.exec('delete from sessions where hash = ?', hash); return null }
    // höchstens einmal am Tag schreiben, das schont das Gratis-Kontingent
    if (Date.now() - row.seen_at > 86_400_000) this.ctx.storage.sql.exec('update sessions set seen_at = ? where hash = ?', Date.now(), hash)
    const photo = this.get('photo')
    return { name: this.get('name') ?? '', ...(photo && { photo }), bring: Boolean(this.get('bring')), households: this.ctx.storage.sql.exec<{ key: string; name: string }>('select key, name from households').toArray() }
  }

  async signOut(secret: string) { this.ctx.storage.sql.exec('delete from sessions where hash = ?', await sha256(secret)) }
  // Handy verloren: alle anderen Geräte abmelden
  async signOutOthers(secret: string) { this.ctx.storage.sql.exec('delete from sessions where hash <> ?', await sha256(secret)) }
  // Bring! trennen, ohne sich abzumelden
  forgetBring() { this.bring = undefined; this.ctx.storage.sql.exec("delete from meta where key = 'bring'") }
  async wipe() { this.bring = undefined; await this.ctx.storage.deleteAll(); this.ctx.storage.sql.exec(PERSON_SCHEMA) } // leere Tabellen, sonst scheitert die nächste Anmeldung
  addHousehold(key: string, name: string) { this.ctx.storage.sql.exec('insert into households (key, name) values (?, ?) on conflict (key) do update set name = excluded.name', key, name) }
  removeHousehold(key: string) { this.ctx.storage.sql.exec('delete from households where key = ?', key) }

  private async keep(session: BringSession, still = () => true) { const sealed = await encrypt(this.env.SECRET, session, this.ctx.id.toString()); if (still()) this.set('bring', sealed) }

  private async client(): Promise<Bring> {
    if (this.bring) return this.bring
    const stored = this.get('bring')
    if (!stored) throw new BringError('expired', 'Bitte zuerst mit Bring! verbinden.')
    // Kommt der neue Schlüssel erst an, wenn die Verbindung schon getrennt oder das Konto gelöscht ist, wird er nicht mehr gespeichert
    const bring: Bring = new Bring({ baseUrl: this.env.BRING_URL, onSession: async (s) => { if (this.bring === bring) await this.keep(s, () => this.bring === bring) } }, await decrypt<BringSession>(this.env.SECRET, stored, this.ctx.id.toString()))
    return (this.bring ??= bring)
  }

  private async run<T>(work: (bring: Bring) => Promise<T>): Promise<Outcome<T>> {
    try { return { ok: true, value: await work(await this.client()) } } catch (error) {
      if (!(error instanceof BringError)) { console.error('bring', (error as Error).name); return { ok: false, kind: 'busy', message: 'Das hat gerade nicht geklappt.' } }
      if (error.kind === 'expired') { this.bring = undefined; this.ctx.storage.sql.exec("delete from meta where key = 'bring'") }
      return { ok: false, kind: error.kind, message: error.message }
    }
  }

  async bringSignIn(session: BringSession) { this.bring = undefined; await this.keep(session) }
  bringLists(): Promise<Outcome<BringList[]>> { return this.run((b) => b.lists()) }
  bringMembers(list: string): Promise<Outcome<BringMember[]>> { return this.run((b) => b.members(list)) }
  bringActivity(list: string): Promise<Outcome<BringActivity[]>> { return this.run((b) => b.activity(list)) }
  bringRead(list: string): Promise<Outcome<BringState>> { return this.run((b) => b.read(list)) }
  bringSend(list: string, changes: BringChange[]): Promise<Outcome<number>> { return this.run((b) => b.send(list, changes)) }
}
