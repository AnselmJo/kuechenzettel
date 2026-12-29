# Architektur

```
Handy (React)                      Cloudflare Worker
  Kern: erkennen, rechnen   HTTPS    worker.ts: Anmeldung, Wege
  Speicher, Warteschlange  ───────►  ├─ Haushalt (Durable Object, SQLite)
                           WebSocket │    Daten, Verlauf, Live, Senden
                           ◄───────► └─ Person (Durable Object, SQLite)
                                          Bring!-Zugang verschlüsselt, Geräte
                                          Bremse (nur Speicher)
                                              │
                                              ▼  Bring!
```

## Eine Idee für vier Funktionen

Alles im Haushalt ist ein Datensatz `type/id` mit Feldern. Jede Änderung ist eine Liste geänderter Felder und bekommt vom Haushalt eine laufende Nummer.
Daraus ergeben sich ohne weiteren Code: Live-Abgleich (Änderung verteilen), Nachladen nach Funkloch (alles ab Nummer x), Verlauf (wer, wann, was) und Rückgängig (alte Felder wieder setzen, spätere Änderungen anderer bleiben).

## Datensätze

| type | id | Felder |
|---|---|---|
| plan | zufällig | **title**, date (leer = Idee), course (leer = Hauptgericht), recipeId, servings, cook, cooked, shop (false = nicht einkaufen), note, by |
| recipe | zufällig | title, source (own, cookidoo, web, ai), url, imageUrl, servings, minutes, difficulty, tags, ingredients, steps, course, notes, rating, favorite, blocked, lastCooked, by |
| pantry | zufällig | name, state (have, low, out), always, amount, minimum, expires |
| setting | app | alles aus HOUSEHOLD_SETTINGS in settings.ts. Einstellungen dieses Handys liegen nur auf dem Gerät |
| sent | Kennung der Bring!-Liste | rows (was für welches Gericht gesendet wurde), written (was auf der Kachel steht). Nur der Server schreibt |

Zutat: `name, amount {value, unit, dimension}, note, prep, staple`. Mengen immer in g, ml oder Stück.
Erlaubte Felder: src/core/model.ts, der Server lehnt alles andere ab. Tabellen: src/server/schema.ts.

## Haushalt und Personen

- Schlüssel des Haushalts ist die Kennung der gemeinsamen Bring!-Liste. Wer dort Mitglied ist, wird beim Anmelden gefunden.
- Gäste kommen per Einladungslink und brauchen kein Bring!-Konto.
- Profilbilder liegen bei Bring!. Gespeichert wird nur die Adresse, Gäste zeigen ihren Anfangsbuchstaben.
- Rollen: Besitzer (alles, dazu Mitglieder entfernen) und Mitglied (alles andere).

## Wege

Alles außer GET verlangt die eigene Herkunft. `h` ist der Schlüssel des Haushalts und wird bei jedem Aufruf gegen Mitgliedschaft und Rolle geprüft.

| Weg | Wer | Zweck |
|---|---|---|
| POST /api/anmelden | mit Hauscode, Einladung oder schon angemeldet | Bring!-Zugang prüfen, Listen und Haushalte finden, mit Einladung gleich beitreten |
| POST /api/gast, /api/einladung/ansehen | mit Einladung | beitreten ohne Bring! |
| GET /api/ich, POST /api/abmelden `{all}`, /api/bring/trennen, /api/konto/loeschen | angemeldet | Konto |
| POST /api/haushalt | angemeldet und Hauscode | gründen |
| POST /api/beitreten | angemeldet | über Bring!-Liste oder Einladung |
| POST /api/einladung, GET /api/protokoll, /api/sicherung | Mitglied | |
| POST /api/mitglied/entfernen | Besitzer, sich selbst jeder | |
| POST /api/einladung/widerrufen, /api/sicherung, /api/haushalt/loeschen | Besitzer | |
| GET /live?since=&h= (WebSocket) | Mitglied | Zustand, Änderungen, Rückgängig. Nachrichten in src/core/sync.ts |
| GET /api/artikel, /api/rezept?url= | angemeldet | Artikelkatalog, Rezept aus Link |
| GET /api/bring/listen, /liste?id=, /verlauf?id= | mit Bring!-Zugang | lesen |
| POST /api/bring/senden, /zuruecknehmen | Mitglied mit Bring!-Zugang | Übergabe |
| POST /api/bring/aendern, /aendern/zurueck | Mitglied mit Bring!-Zugang | von Hand: abhaken, Menge, Markierung, verschieben, leeren |
| POST /api/bring/offiziell | Mitglied | Übergabe ohne Bring!-Zugang |
| GET, PUT /api/bild/:id | Mitglied | Rezeptbilder |
| GET /t/:haushalt/:token | jeder mit der Adresse | Seite für den offiziellen Import, eine Stunde gültig |

## Auf dem Handy

`store.ts` hält zwei Dinge: den bestätigten Stand und die Warteschlange eigener Änderungen. Angezeigt wird beides zusammen, deshalb reagiert alles sofort. Die Warteschlange liegt auf dem Gerät und überlebt einen Neustart. Jede Änderung hat eine `opId`, der Server nimmt sie genau einmal an und antwortet mit `ok` oder `error`. Bei `error` wird nur diese eine zurückgerollt und gemeldet.

Genaue Ein- und Ausgaben: src/server/worker.ts, Beispiele: scripts/server-test.ts.
