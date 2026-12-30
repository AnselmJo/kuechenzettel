// Als App ablegen. Nur Chrome und (auf Samsung-Handys) Samsung Internet legen auf Android eine echte App an.
// Alle anderen erzeugen eine Verknüpfung: gleiches Bild, aber sie fehlt im Teilen-Menü. Quelle: web.dev/learn/pwa/installation
interface Offer extends Event { prompt: () => Promise<{ outcome: string }> }
let offer: Offer | undefined
const watchers = new Set<() => void>()
const set = (o?: Offer) => { offer = o; watchers.forEach((w) => w()) }

// Das Angebot des Browsers kommt früh und nur einmal, deshalb gleich beim Start merken
export const watchInstall = () => { addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); set(e as Offer) }); addEventListener('appinstalled', () => set()) }
export const onOffer = (work: () => void) => { watchers.add(work); return () => { watchers.delete(work) } }
export const offered = () => Boolean(offer)
export async function install(): Promise<boolean> { const { outcome } = await offer!.prompt(); set(); return outcome === 'accepted' }

// Noch im Browser auf einem Handy? Dann lohnt sich der Hinweis, aber nur einmal
const SEEN = 'ablegen-gesehen'
export const inBrowser = () => /Android|iPhone|iPad/.test(navigator.userAgent) && !matchMedia('(display-mode: standalone)').matches
export const hintOpen = () => { try { return inBrowser() && !localStorage.getItem(SEEN) } catch { return false } }
export const hintSeen = () => { try { localStorage.setItem(SEEN, '1') } catch { /* dann eben beim nächsten Mal wieder */ } }

type Brands = { userAgentData?: { brands: { brand: string }[] } }
export const realApp = (nav: { userAgent: string } & Brands = navigator as Navigator & Brands) => /SamsungBrowser/.test(nav.userAgent) || Boolean(nav.userAgentData?.brands.some((b) => b.brand === 'Google Chrome'))
