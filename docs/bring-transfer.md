# Übergabe an Bring!

## Die neun Schritte

| | Schritt | Wo | Datei |
|---|---|---|---|
| 1 | Zutaten der gewählten Tage sammeln, auf Portionen umrechnen | Handy | demand.ts `sourcesFromPlan` |
| 2 | Gleiche Zutaten finden (Karotten = Möhren, Sahne = Rahm) | Handy | names.ts, catalog.ts |
| 3 | Mengen addieren, Einheiten umrechnen | Handy | units.ts |
| 4 | Vorräte abziehen (auch Stück gegen Kilo), Grundzutaten weglassen | Handy | demand.ts `buildDemand`, stock.ts `convert` |
| 5 | Schon Gesendetes erkennen | Handy | demand.ts, Datensatz `sent` |
| 6 | Vorschau | Handy | Shopping.tsx |
| 7 | Einzelnes abwählen | Handy | Shopping.tsx |
| 8 | Liste frisch lesen, nur neue und geänderte Einträge bestimmen | Server | reconcile.ts |
| 9 | Alles in einer Anfrage senden, danach verbuchen | Server | household.ts `send` |

Schritt 1 bis 5 laufen ständig im Hintergrund. Deshalb steht die Zahl schon auf dem Knopf, und der Tipp löst nur noch 8 und 9 aus: einmal lesen, einmal schreiben.

## Regeln

- Untertitel: Menge, Zusatz, ganz hinten das Gericht: `400 ml · Lasagne, Curry`. Wird es länger als 60 Zeichen, fallen erst die Gerichte weg.
- Verschiedene Sorten stehen auf einer Kachel: `2 + 1 rot`.
- Nicht addierbares bleibt getrennt: `200 g + 1 Dose`. Es wird nichts geschätzt.
- Text anderer bleibt stehen und wird ergänzt: `zum Schlagen + 400 ml`.
- Kommt ein Gericht dazu, wird die eigene Kachel erhöht. Ist sie schon gekauft, kommt nur die Differenz.
- Fällt ein Gericht weg, wird die eigene Kachel kleiner oder verschwindet. Schon Gekauftes bleibt unberührt.
- Eingetippte oder eingefügte Listen werden nie wegen Vorrat oder Grundzutat gefiltert.
- Mehrfach gesendete Knopfdrücke (gleiche sendId) zählen einmal. Senden zwei Handys gleichzeitig, gewinnt eins, das andere rechnet neu.

## Bring!-Eigenheiten

- **Das Antwortformat hängt von der gemeldeten App ab** (Kopfzeile `X-BRING-CLIENT`). Mit `android` stehen die Artikel unter `items` mit `itemId` und `uuid`, mit `webApp` flach mit `name` und ohne Kennung. Wir melden `android` wie bring-api und lesen zur Sicherheit beide. Kommt etwas Drittes, bricht die App laut ab, statt doppelt zu senden.
- Artikel heißen intern schweizerisch: Sahne ist `Rahm`. Nur der interne Name bringt das Symbol. Die Liste lädt der Server täglich, ein Grundstock liegt bei.
- Zugang gilt sieben Tage und wird still verlängert. In derselben Sekunde verlängert, kann der neue Schlüssel dem alten gleichen, das ist kein Fehler.
- Ohne `itemId` antwortet Bring! mit 400, auch beim Löschen.
- Bring! antwortet auf Schreiben ohne Einzelbestätigung. Wir verbuchen bei Erfolgsmeldung. Meldet der Vorabtest fehlende Artikel, zusätzlich nachlesen (`missingAfterSend`).

## Bestätigt mit echtem Konto (29.12.2026)

Anmelden 0,5 s, Listen lesen 0,12 s, Mitglieder, Profilbild, Artikelkatalog (366 Artikel), Cookidoo direkt und über Brings Leser mit je 22 Zutaten.
Geschrieben wurde auch, nur nicht wiedererkannt (Format, siehe oben). Mit dem alten Fehler liefert die angepasste Attrappe genau das Protokoll des echten Laufs.

## Gemessen

Gegen die Attrappe auf einem Entwicklungsrechner.

| Was | Ergebnis |
|---|---|
| 100 Zeilen erkennen, zusammenfassen, abgleichen | rund 4 ms |
| Tipp bis erledigt, 20 Artikel, Bring! antwortet in 100 ms | 243 ms |
| Tipp bis erledigt, 100 Artikel, Bring! antwortet in 100 ms | 249 ms |
| 100 Artikel einzeln, 80 ms je Anfrage | 8,2 s |
| Änderung bis zum zweiten Handy, ohne Netzlaufzeit | 6 ms |

Die Dauer hängt also fast nur an Bring! und kaum an der Zahl der Artikel.

## Ziele für echte Handys

- Zahl auf dem Knopf nach einer Änderung: sofort, unter 50 ms
- Tipp bis Meldung im Mobilfunk: meist unter 1 s, nie ohne Anzeige
- Start der App bis zur Woche: unter 1 s, aus dem Speicher

## Offen bis zum zweiten Vorabtest

Eigene Einträge erkennen, ändern und entfernen, Verhalten bei doppelten Artikeln, längster Untertitel, größte Menge je Anfrage. Später: Zugriff von Cloudflare aus.
