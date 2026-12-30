// Nachrichten zwischen Handy und Server.
import type { HistoryRow } from './bundles.ts'

export interface RecordRow { type: string; id: string; version: number; data: Record<string, unknown> | null; deleted: boolean }

export interface Member { id: string; name: string; role: string; photo?: string }

// patch: nur die geänderten Felder. null als Feldwert löscht das Feld, null als patch den Datensatz.
export interface Change { opId: string; label: string; items?: string[]; records: { type: string; id: string; patch: Record<string, unknown> | null }[] }

export type ServerMessage =
  | { t: 'state'; version: number; name: string; members: Member[]; records: RecordRow[] }
  | { t: 'changed'; seq: number; opId: string; row: HistoryRow; records: RecordRow[]; lists: string[] } // lists: auf diesen Bring!-Listen hat sich etwas getan
  | { t: 'ok'; opId: string; seq: number } // angekommen. Kommt auch, wenn der Server sie schon kannte
  | { t: 'members'; members: Member[] }
  | { t: 'error'; message: string; opId?: string } // opId: diese Änderung verwerfen, nicht wiederholen
  | { t: 'gone' } // kein Zugang mehr: entfernt, abgemeldet oder Haushalt gelöscht. Lokale Daten löschen
  | { t: 'elsewhere' } // dieselbe Person hat zu viele Verbindungen offen, diese ruht

export type ClientMessage = { t: 'do'; change: Change } | { t: 'undo'; seq: number; opId?: string }
