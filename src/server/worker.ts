// Einstieg: Tür, Anmeldung und Rechte prüfen, dann an Person oder Haushalt weiterreichen.
// Grundsatz: Nichts erreicht Bring! oder die Daten von jemandem, bevor geklärt ist, wer fragt. Nur die Bremse zählt schon vorher.
import { Bring, BringError } from '../bring/client.ts'
import { FALLBACK_ARTICLES } from '../bring/catalog-fallback.ts'
import { createCatalog } from '../bring/catalog.ts'
import { deeplink, importPage, itemsForOfficial } from '../bring/official.ts'
import type { Need } from '../core/demand.ts'
import { validId, validJob, validListJob, validNeeds } from '../core/model.ts'
import { reconcile } from '../core/reconcile.ts'
import { pageFromHtml, recipeFromBringParser, recipeFromHtml, type BringParsed } from '../core/schema-org.ts'
import { random, same, sha256, sign, unsign } from './crypto.ts'
import { Guard, network } from './guard.ts'
import { body, fetchPage, imageType, json, Problem, publicUrl, readLimited, SHIELD, unsafe } from './http.ts'
import { Household, TOO_MUCH } from './household.ts'
import { Person, type Outcome } from './person.ts'

export { Guard, Household, Person }

export interface Env {
  HOUSEHOLD: DurableObjectNamespace<Household>
  PERSON: DurableObjectNamespace<Person>
  GUARD: DurableObjectNamespace<Guard>
  ASSETS: Fetcher
  SECRET: string
  HAUSCODE?: string
  BRING_URL: string
}

// __Host-: gilt nur für genau diese Adresse. Strict: fremde Seiten können nichts in unserem Namen auslösen
const COOKIE = '__Host-kz'
const cookie = (value: string, seconds: number) => `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${seconds}`
const HALF_YEAR = 15_552_000

interface Me { key: string; secret: string; stub: DurableObjectStub<Person>; name: string; photo?: string; bring: boolean; households: { key: string; name: string }[] }

async function whoIs(request: Request, env: Env): Promise<Me | undefined> {
  const raw = /(?:^|;\s*)__Host-kz=([^;]+)/.exec(request.headers.get('cookie') ?? '')?.[1]
  const value = await unsign(env.SECRET, raw) // Unsigniertes erreicht nie eine Datenbank
  const at = value?.indexOf('~') ?? -1
  if (!value || at < 0) return undefined
  const [key, secret] = [value.slice(0, at), value.slice(at + 1)]
  const stub = env.PERSON.get(env.PERSON.idFromName(key))
  const found = await stub.check(secret)
  return found ? { key, secret, stub, ...found } : undefined
}
async function identify(request: Request, env: Env): Promise<Me> {
  const me = await whoIs(request, env)
  if (!me) throw new Problem(401, 'Bitte anmelden.', 'login')
  return me
}

const household = (env: Env, key: string) => env.HOUSEHOLD.get(env.HOUSEHOLD.idFromName(key))
const personId = async (key: string) => (await sha256(key)).slice(0, 16) // im Haushalt steht nie die echte Bring!-Kennung
const sessionId = async (me: Me) => (await sha256(me.secret)).slice(0, 32) // daran hängt jede Live-Verbindung, damit Abmelden auch sie trennt
// Eine alte Anmeldung öffnet die Tür nur, solange man noch irgendwo dazugehört
const belongs = async (env: Env, me: Me) => { const id = await personId(me.key); return (await Promise.all(me.households.map((h) => household(env, h.key).role(id)))).some(Boolean) }
const asMember = async (me: Me) => ({ id: await personId(me.key), name: me.name, ...(me.photo && { photo: me.photo }) })

async function member(request: Request, env: Env) {
  const me = await identify(request, env)
  const wanted = new URL(request.url).searchParams.get('h') ?? me.households[0]?.key
  const hit = me.households.find((h) => h.key === wanted)
  if (!hit) throw new Problem(403, 'Kein Zugang zu diesem Haushalt.', 'household')
  const home = household(env, hit.key), who = await asMember(me), role = await home.role(who.id)
  if (!role) { await me.stub.removeHousehold(hit.key); throw new Problem(403, 'Kein Zugang zu diesem Haushalt.', 'household') }
  return { me, home, key: hit.key, role, who }
}
async function owner(request: Request, env: Env) {
  const m = await member(request, env)
  if (m.role !== 'owner') throw new Problem(403, 'Das darf nur der Besitzer.', 'role')
  return m
}

const value = <T>(o: Outcome<T>): T => { if (o.ok) return o.value; throw new Problem(o.kind === 'expired' ? 409 : o.kind === 'stale' ? 412 : o.kind === 'gone' ? 410 : 502, o.message, o.kind) }
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

// Raten zwecklos machen: je Anschluss und insgesamt. Steht immer hinter der Tür:
// Wer weder Code noch Einladung hat, kann damit niemanden aussperren
const guard = (env: Env) => env.GUARD.get(env.GUARD.idFromName('tor'))
const origin = async (request: Request, env: Env) => (await sha256(`${env.SECRET}:${network(request.headers.get('cf-connecting-ip') ?? 'lokal')}`)).slice(0, 22) // gespeichert wird nie die Internetadresse selbst
async function brake(request: Request, env: Env, what: string) {
  const from = await origin(request, env)
  const ok = await guard(env).allow([{ key: `${what}:${from}`, max: 8, seconds: 60 }, { key: `${what}:${from}:tag`, max: 40, seconds: 86_400 }, { key: `${what}:alle`, max: 120, seconds: 3600 }])
  if (!ok) throw new Problem(429, 'Zu viele Versuche. Bitte später noch einmal.', 'slow')
}

// Der Hauscode. Zehn falsche Versuche je Anschluss, dann zehn Minuten Pause
async function door(request: Request, env: Env, code: unknown) {
  const right = Boolean(env.HAUSCODE) && (await same(str(code, 200), env.HAUSCODE!))
  if (!(await guard(env).knock({ key: `code:${await origin(request, env)}`, max: 10, seconds: 600 }, right))) throw new Problem(429, 'Zu viele Versuche. Bitte in zehn Minuten noch einmal.', 'slow')
  if (!right) throw new Problem(403, 'Der Hauscode stimmt nicht.', 'code')
}

async function readInvite(env: Env, invite: unknown, use = false) {
  const plain = await unsign(env.SECRET, str(invite, 500)), at = plain?.indexOf('~') ?? -1
  if (!plain || at < 0) throw new Problem(404, 'Diese Einladung ist ungültig.', 'invite')
  let key: string
  try { key = atob(plain.slice(0, at)) } catch { throw new Problem(404, 'Diese Einladung ist ungültig.', 'invite') }
  const home = household(env, key), createdAt = await home.invited(plain.slice(at + 1), use)
  if (createdAt === null) throw new Problem(404, 'Diese Einladung ist abgelaufen.', 'invite')
  return { key, home, createdAt, name: (await home.info())?.name ?? 'Haushalt' }
}
const enter = async (home: DurableObjectStub<Household>, who: { id: string; name: string; photo?: string }, via: 'bring' | 'link', invitedAt = 0) => {
  if (!(await home.join(who, via, 'member', invitedAt))) throw new Problem(403, 'Hier kommst du nur mit einer neuen Einladung hinein.', 'removed')
}

let articles: { at: number; data: Record<string, string> } | undefined
async function loadArticles(): Promise<Record<string, string>> {
  if (articles && Date.now() - articles.at < 86_400_000) return articles.data
  try {
    const res = await fetch('https://web.getbring.com/locale/articles.de-DE.json', { signal: AbortSignal.timeout(3000), cf: { cacheTtl: 86_400, cacheEverything: true } } as RequestInit)
    const bytes = res.ok ? await readLimited(res, 1_000_000) : undefined
    if (bytes) articles = { at: Date.now(), data: { ...FALLBACK_ARTICLES, ...Object.fromEntries(Object.entries(JSON.parse(new TextDecoder().decode(bytes)) as object).filter((e): e is [string, string] => typeof e[1] === 'string')) } }
  } catch { /* Grundstock reicht */ }
  return articles?.data ?? FALLBACK_ARTICLES
}

async function readRecipe(env: Env, link: string) {
  const url = publicUrl(link)
  if (!url) throw new Problem(400, 'Das ist kein Link zu einer Webseite.')
  let named: ReturnType<typeof pageFromHtml> // Seite ohne Zutaten: wenigstens ihr Titel und Bild
  try {
    const page = await fetchPage(url), hit = page && recipeFromHtml(page.html, url.href)
    if (hit?.ingredients.length) return hit
    named = page && (hit ?? pageFromHtml(page.html, url.href))
  } catch { /* zweiter Versuch unten */ }
  try {
    const res = await fetch(`${env.BRING_URL}/bringrecipes/parser?${new URLSearchParams({ url: url.href })}`, { signal: AbortSignal.timeout(6000) })
    const bytes = res.ok ? await readLimited(res, 1_000_000) : undefined
    const hit = bytes && recipeFromBringParser(JSON.parse(new TextDecoder().decode(bytes)) as BringParsed, url.href)
    if (hit) return hit
  } catch { /* dann eben nur der Link */ }
  if (named) return named
  throw new Problem(422, 'Auf dieser Seite habe ich kein Rezept gefunden. Name und Link genügen aber.', 'unreadable')
}

// Die App selbst. Unverschlüsselt gibt es nur den Umweg auf https
async function page(request: Request, env: Env, url: URL): Promise<Response> {
  const go = (to: string, status: number) => new Response(null, { status, headers: { ...SHIELD, location: to, 'cache-control': 'no-store' } })
  if (unsafe(url)) return go(`https://${url.host}${url.pathname}${url.search}`, 301)
  // Geteiltes plant die App sofort ein. Schickt eine fremde Seite jemanden hierher, fragt sie erst
  if (url.pathname === '/teilen' && url.search && !url.searchParams.has('fragen') && request.headers.get('sec-fetch-site') !== 'none') return go(`/teilen${url.search}&fragen=1`, 303)
  const file = await env.ASSETS.fetch(request)
  if (file.status !== 404) return file
  return ['/einladung', '/teilen'].includes(url.pathname) ? env.ASSETS.fetch(`${url.origin}/`) : new Response('Diese Seite gibt es nicht.', { status: 404, headers: { ...SHIELD, 'content-type': 'text/plain; charset=utf-8' } })
}

async function route(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url), path = url.pathname, at = `${request.method} ${path}`

  if (request.method === 'GET' && path.startsWith('/t/')) { // öffentliche Seite für den offiziellen Bring!-Import
    const [, , homeId = '', token = ''] = path.split('/')
    let page: string | null = null
    try { if (validId(token)) page = await env.HOUSEHOLD.get(env.HOUSEHOLD.idFromString(homeId)).getPage(token) } catch { /* unbekannt */ }
    return new Response(page ?? 'Diese Seite gibt es nicht mehr.', { status: page ? 200 : 404, headers: { ...SHIELD, 'content-type': `${page ? 'text/html' : 'text/plain'}; charset=utf-8`, 'x-robots-tag': 'noindex', 'cache-control': 'no-store', 'cross-origin-resource-policy': 'cross-origin' } })
  }

  if (path === '/live') {
    if (request.headers.get('upgrade') !== 'websocket') throw new Problem(426, 'WebSocket erwartet.')
    if (request.headers.get('origin') !== url.origin) throw new Problem(403, 'Falsche Herkunft.')
    const { home, who, me } = await member(request, env), session = await sessionId(me)
    const headers = new Headers(request.headers)
    headers.delete('cookie'); headers.set('x-person', who.id); headers.set('x-name', encodeURIComponent(who.name)); headers.set('x-session', session)
    const res = await home.fetch(new Request(request.url, { headers }))
    // Kam das Abmelden genau dazwischen, darf diese Verbindung nicht übrig bleiben
    if (!(await me.stub.check(me.secret))) { await home.kick(session); throw new Problem(401, 'Bitte anmelden.', 'login') }
    return res
  }

  // Alles, was etwas ändert, muss aus der App selbst kommen
  if (request.method !== 'GET' && request.headers.get('origin') !== url.origin) throw new Problem(403, 'Falsche Herkunft.')

  switch (at) {
    // ── Anmelden ────────────────────────────────────────────────────────────
    case 'POST /api/anmelden': {
      const { email, password, code, invite } = await body<{ email: string; password: string; code: string; invite: string }>(request)
      // Die Tür: Türcode, Einladung oder schon angemeldet. Sonst könnten Fremde hier Bring!-Passwörter durchprobieren
      const before = await whoIs(request, env), invitation = invite ? await readInvite(env, invite) : undefined
      if (!invitation && !(before && (await belongs(env, before)))) await door(request, env, code)
      await brake(request, env, 'anmelden')
      const bring = new Bring({ baseUrl: env.BRING_URL })
      const session = await bring.login(str(email, 200), typeof password === 'string' ? password.slice(0, 500) : '')
      const key = `bring:${session.userUuid}`, stub = env.PERSON.get(env.PERSON.idFromName(key))
      const again = before?.key === key // Verbindung zu Bring! erneuert, das Gerät bleibt angemeldet
      const [secret, lists] = await Promise.all([again ? stub.bringSignIn(session).then(() => before.secret) : stub.signIn(session.name, session), bring.lists()])
      let joined: string | undefined
      if (invitation) {
        const target = await readInvite(env, invite, true), me = await stub.check(secret)
        await enter(target.home, { id: await personId(key), name: session.name, ...(me?.photo && { photo: me.photo }) }, 'link', target.createdAt)
        await stub.addHousehold(target.key, target.name)
        joined = target.key
      }
      // Wer in Bring! auf der Liste ist, findet den Haushalt von selbst
      const found = (await Promise.all(lists.slice(0, 40).map(async (l) => { const k = `liste:${l.listUuid}`, info = await household(env, k).info(); return info && { key: k, name: info.name } }))).filter((h) => h !== null)
      return json({ name: session.name, lists, found, ...(joined && { household: joined }) }, 200, { 'set-cookie': cookie(await sign(env.SECRET, `${key}~${secret}`), HALF_YEAR) })
    }
    case 'POST /api/gast': { // Einladung ohne Bring!-Konto
      const { name, invite } = await body<{ name: string; invite: string }>(request)
      await readInvite(env, invite)
      await brake(request, env, 'gast')
      const target = await readInvite(env, invite, true)
      const key = `gast:${random(16)}`, stub = env.PERSON.get(env.PERSON.idFromName(key)), clean = str(name, 40) || 'Gast'
      const secret = await stub.signIn(clean)
      await enter(target.home, { id: await personId(key), name: clean }, 'link', target.createdAt)
      await stub.addHousehold(target.key, target.name)
      return json({ name: clean, household: target.key }, 200, { 'set-cookie': cookie(await sign(env.SECRET, `${key}~${secret}`), HALF_YEAR) })
    }
    case 'POST /api/einladung/ansehen': return json({ name: (await readInvite(env, (await body<{ invite: string }>(request)).invite)).name })
    case 'GET /api/ich': { const { key, name, photo, bring, households } = await identify(request, env); return json({ id: await personId(key), name, photo, bring, households }) }
    case 'POST /api/abmelden': {
      const me = await identify(request, env), { all } = await body<{ all: boolean }>(request)
      // Erst die Anmeldungen löschen, dann trennen: so kann sich dazwischen niemand neu verbinden
      if (all === true) await me.stub.signOutOthers(me.secret)
      await me.stub.signOut(me.secret)
      const whom = all === true ? await personId(me.key) : await sessionId(me)
      await Promise.all(me.households.map((h) => household(env, h.key).kick(whom)))
      return json({ ok: true }, 200, { 'set-cookie': cookie('', 0) })
    }
    case 'POST /api/bring/trennen': { await (await identify(request, env)).stub.forgetBring(); return json({ ok: true }) }
    case 'POST /api/konto/loeschen': { // alles über diese Person entfernen
      const me = await identify(request, env), id = await personId(me.key)
      for (const h of me.households) {
        const home = household(env, h.key)
        if (!(await home.removeMember(id, id)) && (await home.role(id))) throw new Problem(409, `Du bist der einzige Besitzer von „${h.name}“. Lösche zuerst den Haushalt.`, 'owner')
      }
      await me.stub.wipe()
      return json({ ok: true }, 200, { 'set-cookie': cookie('', 0) })
    }

    // ── Haushalt ────────────────────────────────────────────────────────────
    case 'POST /api/haushalt': {
      const me = await identify(request, env)
      await brake(request, env, 'haushalt')
      const { name, listUuid, code } = await body<{ name: string; listUuid: string; code: string }>(request)
      await door(request, env, code)
      if (listUuid && !value(await me.stub.bringLists()).some((l) => l.listUuid === listUuid)) throw new Problem(403, 'Diese Bring!-Liste gehört dir nicht.')
      const key = listUuid ? `liste:${listUuid}` : `frei:${random(16)}`, clean = str(name, 60) || 'Zuhause'
      if (!(await household(env, key).found(clean, listUuid ?? null, await asMember(me)))) throw new Problem(409, 'Für diese Liste gibt es schon einen Haushalt. Du kannst beitreten.', 'exists')
      await me.stub.addHousehold(key, clean)
      return json({ household: key })
    }
    case 'POST /api/beitreten': { // über die gemeinsame Bring!-Liste oder einen Einladungslink
      const me = await identify(request, env)
      const { household: wanted, invite } = await body<{ household: string; invite: string }>(request)
      if (invite) {
        const target = await readInvite(env, invite, true)
        await enter(target.home, await asMember(me), 'link', target.createdAt)
        await me.stub.addHousehold(target.key, target.name)
        return json({ household: target.key })
      }
      const key = str(wanted, 200), home = household(env, key)
      if (!key.startsWith('liste:') || !value(await me.stub.bringLists()).some((l) => `liste:${l.listUuid}` === key)) throw new Problem(403, 'Du bist nicht auf dieser Bring!-Liste.')
      const info = await home.info()
      if (!info) throw new Problem(404, 'Diesen Haushalt gibt es nicht.')
      await enter(home, await asMember(me), 'bring')
      await me.stub.addHousehold(key, info.name)
      return json({ household: key })
    }
    case 'POST /api/einladung': { const { home, key, who } = await member(request, env); return json({ url: `${url.origin}/einladung#${await sign(env.SECRET, `${btoa(key)}~${await home.invite(who.id)}`)}` }) }
    case 'POST /api/einladung/widerrufen': { await (await owner(request, env)).home.dropInvites(); return json({ ok: true }) }
    case 'POST /api/mitglied/entfernen': {
      const { home, who, me, key } = await member(request, env), id = str((await body<{ id: string }>(request)).id, 64)
      if (!(await home.removeMember(who.id, id))) throw new Problem(403, 'Das geht nicht.', 'role')
      if (id === who.id) await me.stub.removeHousehold(key)
      return json({ ok: true })
    }
    case 'POST /api/haushalt/loeschen': { const { home, who, me, key } = await owner(request, env); await home.wipe(who.id); await me.stub.removeHousehold(key); return json({ ok: true }) }
    case 'GET /api/protokoll': return json(await (await member(request, env)).home.history())
    case 'GET /api/sicherung': return json(await (await member(request, env)).home.backup(), 200, { 'content-disposition': `attachment; filename="kuechenzettel-${new Date().toISOString().slice(0, 10)}.json"` })
    case 'POST /api/sicherung': {
      const { home, who } = await owner(request, env)
      const file = await body<{ app: string; format: number; records: { type: string; id: string; data: Record<string, unknown> }[] }>(request, 10_000_000)
      if (file.app !== 'kuechenzettel' || file.format !== 1 || !Array.isArray(file.records)) throw new Problem(400, 'Das ist keine Sicherung vom Küchenzettel.')
      const wrong = await home.restore(who, file.records.map((r) => ({ type: r?.type, id: r?.id, data: r?.data })))
      if (wrong) throw new Problem(400, `Die Sicherung passt nicht (${wrong}).`)
      return json({ ok: true })
    }

    // ── Rezepte und Bring! ──────────────────────────────────────────────────
    case 'GET /api/artikel': { await identify(request, env); return json(await loadArticles(), 200, { 'cache-control': 'private, max-age=86400' }) }
    case 'GET /api/rezept': { await identify(request, env); return json(await readRecipe(env, url.searchParams.get('url') ?? '')) }
    case 'GET /api/bring/listen': return json(value(await (await identify(request, env)).stub.bringLists()))
    case 'GET /api/bring/liste': { const { me } = await member(request, env); return json(value(await me.stub.bringRead(url.searchParams.get('id') ?? ''))) }
    case 'GET /api/bring/verlauf': { const { me } = await member(request, env); return json(value(await me.stub.bringActivity(url.searchParams.get('id') ?? ''))) }
    case 'POST /api/bring/senden': {
      const { me, home, who } = await member(request, env)
      const job = await body(request, 1_500_000)
      if (!validJob(job)) throw new Problem(400, 'Anfrage nicht verstanden.')
      if (!me.bring) throw new Problem(409, 'Bitte zuerst mit Bring! verbinden.', 'expired')
      return json(value((await home.send(who, me.key, job as Parameters<Household['send']>[2])) as Outcome<unknown>))
    }
    case 'POST /api/bring/zuruecknehmen': {
      const { me, home, who } = await member(request, env)
      const { listUuid, sendId } = await body<{ listUuid: string; sendId: string }>(request)
      if (!validId(listUuid) || !validId(sendId)) throw new Problem(400, 'Anfrage nicht verstanden.')
      return json({ seq: value(await home.undoSend(who, me.key, listUuid!, sendId!)) })
    }
    case 'POST /api/bring/aendern': { // abhaken, Menge, Markierung, verschieben, leeren
      const { me, home, who } = await member(request, env)
      const job = await body(request, 1_000_000)
      if (!validListJob(job)) throw new Problem(400, 'Anfrage nicht verstanden.')
      if (!me.bring) throw new Problem(409, 'Bitte zuerst mit Bring! verbinden.', 'expired')
      return json(value((await home.changeLists(who, me.key, job as Parameters<Household['changeLists']>[2])) as Outcome<{ seq: number; note?: string }>))
    }
    case 'POST /api/bring/aendern/zurueck': {
      const { me, home, who } = await member(request, env), { seq } = await body<{ seq: number }>(request)
      if (!Number.isSafeInteger(seq)) throw new Problem(400, 'Anfrage nicht verstanden.')
      return json(value((await home.undoLists(who, me.key, seq!)) as Outcome<{ seq: number; note?: string }>))
    }
    case 'POST /api/bring/offiziell': { // Ersatzweg ohne Bring!-Anmeldung
      const { key, home, who } = await member(request, env)
      const { needs, title } = await body<{ needs: Need[]; title: string }>(request, 1_500_000)
      if (!validNeeds(needs)) throw new Problem(400, 'Anfrage nicht verstanden.')
      const catalog = createCatalog(await loadArticles())
      const { changes } = reconcile({ needs: needs!, purchase: [] })
      const token = await home.putPage(who, importPage(str(title, 80) || 'Einkauf', itemsForOfficial(changes, catalog.label), url.origin))
      if (!token) throw new Problem(429, TOO_MUCH, 'slow')
      return json({ url: deeplink(`${url.origin}/t/${env.HOUSEHOLD.idFromName(key).toString()}/${token}`) })
    }
  }

  if (path.startsWith('/api/bild/')) {
    const { home, who } = await member(request, env), id = path.slice(10)
    if (!/^[\w-]{8,64}$/.test(id)) throw new Problem(404, 'Nicht gefunden.')
    if (request.method === 'GET') { const img = await home.getImage(id); return img ? new Response(img.bytes, { headers: { ...SHIELD, 'content-type': img.mime, 'cache-control': 'private, max-age=31536000, immutable' } }) : new Response(null, { status: 404, headers: SHIELD }) }
    if (request.method === 'PUT') {
      const bytes = await readLimited(request, 300_000), mime = bytes && imageType(bytes)
      if (!bytes || !mime) throw new Problem(400, 'Bild zu groß oder falsches Format.')
      if (!(await home.putImage(who, id, mime, bytes.buffer))) throw new Problem(409, 'Zu viele Bilder.')
      return json({ url: `/api/bild/${id}` })
    }
  }
  throw new Problem(404, 'Nicht gefunden.')
}

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url)
    if (!/^\/(api\/|t\/|live$)/.test(url.pathname)) return page(request, env, url)
    if (unsafe(url)) return json({ message: 'Bitte die Adresse mit https:// öffnen.', kind: 'https' }, 403)
    if ((env.SECRET ?? '').length < 32) return json({ message: 'SECRET fehlt oder ist zu kurz (mindestens 32 Zeichen). Siehe README, Abschnitt Einrichten.' }, 500)
    if (env.HAUSCODE && env.HAUSCODE.length < 12) return json({ message: 'HAUSCODE ist zu kurz (mindestens 12 Zeichen). Siehe README, Abschnitt Einrichten.' }, 500)
    try { return await route(request, env) } catch (error) {
      if (error instanceof Problem) return json({ message: error.message, kind: error.kind }, error.status)
      if (error instanceof BringError) return json({ message: error.message, kind: error.kind }, error.kind === 'login' ? 401 : 502)
      console.error('unerwartet', (error as Error).name) // nie Inhalte oder Zugangsdaten
      return json({ message: 'Das hat gerade nicht geklappt.', kind: 'error' }, 500)
    }
  },
} satisfies ExportedHandler<Env>
