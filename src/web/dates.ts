// Tage in Worten
import { weekdayOf } from '../core/import.ts'

export const SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
export const LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag']
export const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']
const MON = ['Jan', 'Feb', 'März', 'Apr', 'Mai', 'Juni', 'Juli', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']
export const thisMonth = () => new Date().getMonth() + 1
export const longDay = (iso: string) => LONG[weekdayOf(iso)]!
export const shortDay = (iso: string) => `${SHORT[weekdayOf(iso)]} ${Number(iso.slice(8))}`
export const shortDate = (iso: string) => `${Number(iso.slice(8))}. ${MON[Number(iso.slice(5, 7)) - 1]}`
export const dayLabel = (iso: string) => `${longDay(iso)}, ${Number(iso.slice(8))}.${Number(iso.slice(5, 7))}.`
export const ago = (at: number) => { const m = Math.round((Date.now() - at) / 60_000); return m < 1 ? 'gerade eben' : m < 60 ? `vor ${m} Min.` : m < 1440 ? `vor ${Math.round(m / 60)} Std.` : m < 2880 ? 'gestern' : `vor ${Math.round(m / 1440)} Tagen` }
export const daysUntil = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000)
