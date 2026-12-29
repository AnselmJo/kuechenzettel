// Tabellen eines Haushalts. Jeder Haushalt hat seine eigene kleine SQLite.
export const HOUSEHOLD_SCHEMA = `
-- - alle Daten des Haushalts: je Gericht, Rezept, Vorrat, Einstellung eine Zeile
-- - type: plan, recipe, pantry, setting, sent
create table if not exists records (
type text not null
, id text not null
, data text not null
, version integer not null
, deleted integer not null default 0
, primary key (type, id)
);
create index if not exists records_version on records (version);

-- - Änderungsprotokoll, zugleich Grundlage für Rückgängig und Abgleich
create table if not exists changes (
seq integer primary key autoincrement
, op_id text not null unique
, at integer not null
, person_id text not null
, person_name text not null
, label text not null
, items text not null default '[]' -- Namen der betroffenen Dinge, für die Bilder im Verlauf
, records text not null -- [{type, id, before, after}]
, undone_by integer
);

-- - Mitglieder des Haushalts, role: owner oder member
create table if not exists members (
person_id text primary key
, name text not null
, photo text
, role text not null
, via text not null -- bring oder link
, joined_at integer not null
);

-- - Einladungslinks, gespeichert wird nur der Fingerabdruck
create table if not exists invites (
hash text primary key
, created_by text not null
, created_at integer not null
, expires_at integer not null
, uses_left integer not null
);

-- - Entfernte kommen nur mit einer neueren Einladung zurück
create table if not exists removed (
person_id text primary key
, at integer not null
);

-- - Rezeptbilder, vorher im Handy verkleinert
create table if not exists images (
id text primary key
, mime text not null
, bytes blob not null
);

-- - kurzlebige Seiten für den offiziellen Bring!-Import
create table if not exists pages (
token text primary key
, html text not null
, expires_at integer not null
);

-- - Name, Schlüssel und Schalter des Haushalts
create table if not exists meta (
key text primary key
, value text not null
);
`

export const PERSON_SCHEMA = `
-- - Angaben zur Person, Bring!-Zugang verschlüsselt
create table if not exists meta (
key text primary key
, value text not null
);

-- - angemeldete Geräte, nur Fingerabdruck
create table if not exists sessions (
hash text primary key
, created_at integer not null
, seen_at integer not null
);

-- - Haushalte, in denen die Person Mitglied ist
create table if not exists households (
key text primary key
, name text not null
);
`
