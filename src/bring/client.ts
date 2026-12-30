// Kleiner Client für die inoffizielle Bring!-Schnittstelle.
// Läuft unverändert in Cloudflare Workers, Node und Tests. Kein npm-Paket nötig.
// Aufbau der Endpunkte gelernt aus bring-api (MIT) und node-bring-api (MIT).
import { MARKS, type Mark } from '../core/marks.ts'
import type { BringChange, BringItem } from '../core/types.ts'

export interface BringSession {
  userUuid: string
  publicUuid: string
  name: string
  accessToken: string
  refreshToken: string
  expiresAt: number // ms
}
export interface BringList { listUuid: string; name: string; theme?: string }
export interface BringMember { publicUuid: string; name?: string; email?: string }
// Was jemand in Bring! selbst auf einmal geändert hat, von Bring! schon gebündelt
export interface BringActivity { type: 'added' | 'changed' | 'removed'; by: string; at: number; items: { itemId: string; specification: string }[] }
export interface BringState { purchase: BringItem[]; recently: BringItem[] }

// marks: die Artikel stehen, nur die Markierung hat nicht geklappt
export type BringErrorKind = 'marks' | 'login' | 'expired' | 'network' | 'busy' | 'rejected' | 'format'
export class BringError extends Error {
  kind: BringErrorKind
  status?: number
  constructor(kind: BringErrorKind, message: string, status?: number) {
    super(message)
    this.name = 'BringError'
    this.kind = kind
    if (status !== undefined) this.status = status
  }
}

const HEADERS = {
  'X-BRING-API-KEY': 'cof4Nc6D8saplXjE3h3HXqHH8m7VU2i1Gs0g85Sp', // öffentlicher Schlüssel der Bring!-Web-App
  // Bestimmt das Antwortformat: Nur so kommen itemId und uuid mit. Mit "webApp" heißt das Feld "name", ohne uuid.
  'X-BRING-CLIENT': 'android',
  'X-BRING-APPLICATION': 'bring',
  'X-BRING-COUNTRY': 'DE',
}

export interface BringOptions {
  baseUrl?: string
  fetch?: typeof fetch
  timeoutMs?: number
  onSession?: (session: BringSession) => void | Promise<void> // neue Tokens sichern
  now?: () => number
  wait?: (ms: number) => Promise<void>
}

const BATCH = 100 // Artikel je Anfrage

// Beide Formate lesen: itemId/uuid (App) und name ohne Kennung (Web)
type RawItem = { uuid?: string; itemId?: string; name?: string; specification?: string; attributes?: { type?: string; content?: Record<string, unknown> }[] }
const CONDITIONS = 'PURCHASE_CONDITIONS' // so heißen die Markierungen bei Bring!
const toItem = ({ uuid, itemId, name, specification, attributes }: RawItem): BringItem => {
  const id = itemId ?? name
  // Lieber laut scheitern als still nichts erkennen: sonst wird doppelt gesendet
  if (!id) throw new BringError('format', 'Bring! antwortet in einem unbekannten Format. Bitte die App aktualisieren.')
  const set = Array.isArray(attributes) ? attributes.find((a) => a?.type === CONDITIONS)?.content : undefined, marks = MARKS.map((m) => m.id).filter((m) => set?.[m] === true)
  return { itemId: id, specification: specification ?? '', ...(uuid && { uuid }), ...(marks.length && { marks }) }
}
// Kennungen landen in der Adresse, deshalb nur harmlose Zeichen
const safe = (id: string) => { if (!/^[\w-]{1,64}$/.test(id)) throw new BringError('rejected', 'Diese Liste gibt es nicht.'); return id }

export class Bring {
  session: BringSession | undefined
  private readonly base: string
  private readonly http: typeof fetch
  private readonly timeout: number
  private readonly options: BringOptions
  private refreshing: Promise<void> | undefined

  constructor(options: BringOptions = {}, session?: BringSession) {
    this.options = options
    this.base = (options.baseUrl ?? 'https://api.getbring.com/rest').replace(/\/$/, '')
    this.http = options.fetch ?? ((...args) => fetch(...args))
    this.timeout = options.timeoutMs ?? 8000
    this.session = session
  }

  private now() { return this.options.now?.() ?? Date.now() }

  async login(email: string, password: string): Promise<BringSession> {
    const res = await this.raw('/v2/bringauth', { method: 'POST', headers: HEADERS, body: new URLSearchParams({ email, password }) })
    if (res.status === 401 || res.status === 400 || res.status === 403) throw new BringError('login', 'E-Mail oder Passwort stimmt nicht.', res.status)
    if (!res.ok) throw new BringError('busy', 'Bring! antwortet gerade nicht.', res.status)
    const d = (await res.json()) as Record<string, string | number>
    if (![d.uuid, d.access_token, d.refresh_token].every((v) => typeof v === 'string' && v)) throw new BringError('format', 'Bring! antwortet in einem unbekannten Format. Bitte die App aktualisieren.')
    await this.keep({
      userUuid: String(d.uuid), publicUuid: String(d.publicUuid ?? ''), name: String(d.name ?? email.split('@')[0]),
      accessToken: String(d.access_token), refreshToken: String(d.refresh_token), expiresAt: this.now() + Number(d.expires_in) * 1000,
    })
    return this.session!
  }

  private async keep(session: BringSession) {
    this.session = session
    await this.options.onSession?.(session)
  }

  // Mehrere gleichzeitige Anfragen teilen sich eine Erneuerung
  private refresh(): Promise<void> {
    this.refreshing ??= (async () => {
      const s = this.session
      if (!s) throw new BringError('expired', 'Bitte neu mit Bring! verbinden.')
      const res = await this.raw('/v2/bringauth/token', { method: 'POST', headers: this.auth(), body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: s.refreshToken }) })
      if (res.status === 401 || res.status === 400) throw new BringError('expired', 'Bitte neu mit Bring! verbinden.', res.status)
      if (!res.ok) throw new BringError('busy', 'Bring! antwortet gerade nicht.', res.status)
      const d = (await res.json()) as Record<string, string | number>
      await this.keep({ ...s, accessToken: String(d.access_token), refreshToken: String(d.refresh_token ?? s.refreshToken), expiresAt: this.now() + Number(d.expires_in) * 1000 })
    })().finally(() => { this.refreshing = undefined })
    return this.refreshing
  }

  private auth(): Record<string, string> {
    const s = this.session!
    return { ...HEADERS, Authorization: `Bearer ${s.accessToken}`, 'X-BRING-USER-UUID': s.userUuid, 'X-BRING-PUBLIC-USER-UUID': s.publicUuid }
  }

  // POST trägt Passwort oder Schlüssel, das folgt keiner Weiterleitung
  private async raw(path: string, init: RequestInit): Promise<Response> {
    try {
      return await this.http(this.base + path, { ...init, ...(init.method === 'POST' && { redirect: 'manual' as const }), signal: AbortSignal.timeout(this.timeout) })
    } catch (cause) {
      throw new BringError('network', 'Bring! ist nicht erreichbar.', undefined)
    }
  }

  private async call(method: 'GET' | 'PUT', path: string, body?: unknown): Promise<Response> {
    if (!this.session) throw new BringError('expired', 'Bitte zuerst mit Bring! verbinden.')
    if (this.session.expiresAt - 60_000 < this.now()) await this.refresh()
    let renewed = false
    for (let attempt = 0; ; attempt++) {
      let res: Response | undefined
      let failure: BringError | undefined
      const used = this.session!.accessToken
      try {
        res = await this.raw(path, { method, headers: { ...this.auth(), ...(body !== undefined && { 'Content-Type': 'application/json; charset=UTF-8' }) }, ...(body !== undefined && { body: JSON.stringify(body) }) })
      } catch (error) { failure = error as BringError }
      if (res?.ok) return res
      if (res?.status === 401 && !renewed) {
        renewed = true
        // Eine andere Anfrage war vielleicht schneller, dann reicht der neue Token
        if (this.session!.accessToken === used) await this.refresh()
        continue
      }
      const temporary = failure || res!.status === 429 || res!.status >= 500
      if (temporary && attempt < 2) {
        await (this.options.wait ?? ((ms) => new Promise((r) => setTimeout(r, ms))))(250 * 3 ** attempt)
        continue
      }
      if (failure) throw failure
      if (res!.status === 401) throw new BringError('expired', 'Bitte neu mit Bring! verbinden.', 401)
      throw new BringError(temporary ? 'busy' : 'rejected', temporary ? 'Bring! antwortet gerade nicht.' : `Bring! hat abgelehnt (${res!.status}).`, res!.status)
    }
  }

  async lists(): Promise<BringList[]> {
    const res = await this.call('GET', `/bringusers/${this.session!.userUuid}/lists`)
    return ((await res.json()) as { lists?: BringList[] }).lists ?? []
  }

  async members(listUuid: string): Promise<BringMember[]> {
    const res = await this.call('GET', `/v2/bringlists/${safe(listUuid)}/users`)
    return ((await res.json()) as { users?: BringMember[] }).users ?? []
  }

  // Profilbild eines Mitglieds, öffentlich über die öffentliche Kennung
  photo(publicUuid: string): string { return `${this.base}/v2/bringusers/profilepictures/${publicUuid}` }

  async activity(listUuid: string): Promise<BringActivity[]> {
    const res = await this.call('GET', `/v2/bringlists/${safe(listUuid)}/activity`)
    const { timeline = [] } = (await res.json()) as { timeline?: { type: string; content: { sessionDate: string; publicUserUuid: string; items?: RawItem[]; purchase?: RawItem[]; recently?: RawItem[] } }[] }
    return timeline.map(({ type, content: c }) => ({
      type: type.endsWith('ADDED') ? 'added' : type.endsWith('REMOVED') ? 'removed' : 'changed', by: c.publicUserUuid, at: Date.parse(c.sessionDate),
      items: (c.items?.length ? c.items : [...(c.purchase ?? []), ...(c.recently ?? [])]).map(toItem).map(({ itemId, specification }) => ({ itemId, specification })),
    }))
  }

  async read(listUuid: string): Promise<BringState> {
    const res = await this.call('GET', `/v2/bringlists/${safe(listUuid)}`)
    type Raw = { purchase?: RawItem[]; recently?: RawItem[] }
    const d = (await res.json()) as { items?: Raw } & Raw, state = d.items ?? d
    if (!Array.isArray(state.purchase)) throw new BringError('format', 'Bring! antwortet in einem unbekannten Format. Bitte die App aktualisieren.')
    return { purchase: state.purchase.map(toItem), recently: (state.recently ?? []).map(toItem) }
  }

  // Alle Änderungen in einem Rutsch. Wiederholen ist gefahrlos: gleiche uuid,
  // gleicher Artikel, gleicher Untertitel ergibt denselben Zustand.
  // Markierungen kommen danach, dafür muss der Artikel schon dastehen.
  async send(listUuid: string, changes: BringChange[]): Promise<number> {
    const marks = changes.filter((c) => c.operation === 'ATTRIBUTE_UPDATE'), items = changes.filter((c) => c.operation !== 'ATTRIBUTE_UPDATE'), requests = await this.put(listUuid, items)
    try { return requests + (await this.put(listUuid, marks)) } catch (error) {
      if (!items.length) throw error
      throw new BringError('marks', 'Die Markierung hat Bring! nicht angenommen.', (error as BringError).status)
    }
  }
  private async put(listUuid: string, changes: BringChange[]): Promise<number> {
    let requests = 0
    for (let i = 0; i < changes.length; i += BATCH) {
      await this.call('PUT', `/v2/bringlists/${safe(listUuid)}/items`, {
        changes: changes.slice(i, i + BATCH).map((c) => (c.operation === 'ATTRIBUTE_UPDATE'
          ? { itemId: c.itemId, ...(c.uuid && { uuid: c.uuid }), operation: c.operation, timestamp: this.now() / 1000, attribute: { type: CONDITIONS, content: Object.fromEntries(MARKS.map(({ id }): [Mark, boolean] => [id, Boolean(c.marks?.includes(id))])) } }
          : { accuracy: '0.0', altitude: '0.0', latitude: '0.0', longitude: '0.0', itemId: c.itemId, spec: c.spec, ...(c.uuid && { uuid: c.uuid }), operation: c.operation })),
        sender: '',
      })
      requests++
    }
    return requests
  }
}

// Kontrolle nach dem Senden: Was fehlt auf der Liste oder sieht anders aus?
export function missingAfterSend(state: BringState, changes: BringChange[]): BringChange[] {
  return changes.filter((c) => {
    const hits = state.purchase.filter((i) => i.itemId === c.itemId)
    return c.operation === 'TO_PURCHASE' ? !hits.some((i) => i.specification === c.spec) : c.uuid ? hits.some((i) => i.uuid === c.uuid) : hits.length > 0
  })
}
