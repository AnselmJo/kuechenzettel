# Übergabe an Bring!

## Die neun Schritte

| | Schritt | Wo | Datei |
|---|---|---|---|
| 1 | Zutaten der gewählten Tage sammeln, auf Portionen umrechnen | Handy | demand.ts `sourcesFromPlan` |
| 2 | Gleiche Zutaten finden (Karotten = Möhren, Sahne = Rahm) | Handy | names.ts, catalog.ts |
| 3 | Mengen addieren, Einheiten umrechnen | Handy | units.ts |
| 4 | Vorräte abziehen (auch Stück gegen Kilo), Grundzutaten weglassen | Handy | demand.ts `buildDemand`, stock.ts `convert` |
| 5 | Schon Gesendetes erkennen | Handy | demand.ts, Datensatz `sent` |
| 6 | Durchgehen, Abgewähltes merken (`decide` in demand.ts) | Handy | Check.tsx |
| 7 | Liste frisch lesen, nur neue und geänderte Einträge bestimmen | Server | reconcile.ts |
| 8 | Alles in einer Anfrage senden, danach verbuchen | Server | household.ts `send` |

Schritt 1 bis 5 laufen ständig im Hintergrund. Deshalb steht die Zahl schon auf dem Knopf, und nach dem Durchgehen löst der Tipp nur noch 7 und 8 aus: einmal lesen, einmal schreiben.

## Regeln

- Untertitel: Menge, Zusatz, ganz hinten das Gericht: `400 ml · Lasagne, Curry`. Wird es länger als 60 Zeichen, fallen erst die Gerichte weg.
- **Steht der Artikel schon mit gleicher Einheit da, wird addiert**, auch wenn ihn jemand anderes eingetragen hat: `1` und `1` wird `2`, `500 g` und `1 kg` wird `1,5 kg` (Wunsch vom 30.12.2026). Eine Zahl wird nur größer, „Zurück“ stellt den alten Text wieder her.
- Verschiedene Sorten stehen auf einer Kachel: `2 + 1 rot`.
- Nicht addierbares bleibt getrennt: `200 g + 1 Dose`. Es wird nichts geschätzt.
- Anderer Text bleibt wörtlich stehen und wird ergänzt: `zum Schlagen + 400 ml`. Würde das länger als 191 Zeichen, bekommt unsere Menge eine eigene Kachel.
- Steht ein Artikel mehrfach da, wird nur unsere Kachel geändert.
- Kommt ein Gericht dazu, wird die eigene Kachel erhöht. Ist sie schon gekauft, kommt nur die Differenz.
- Fällt ein Gericht weg, wird die eigene Kachel kleiner oder verschwindet. Schon Gekauftes bleibt unberührt.
- Markierungen gehen nach den Artikeln raus. Nimmt Bring! nur sie nicht an, gilt die Übergabe als gesendet und die App sagt es dazu.
- Von Hand (abhaken, Menge, Markierung, verschieben, leeren): `changeLists` in household.ts. Liest erst frisch, ändert nur, was noch dasteht, und merkt sich den Rückweg. Klappt beim Verschieben die zweite Hälfte nicht, wird die erste zurückgenommen.
- Eingetippte oder eingefügte Listen werden nie wegen Vorrat oder Grundzutat gefiltert.
- Mehrfach gesendete Knopfdrücke (gleiche sendId) zählen einmal. Senden zwei Handys gleichzeitig, gewinnt eins, das andere rechnet neu.

## Bring!-Eigenheiten

- **Das Antwortformat hängt von der gemeldeten App ab** (Kopfzeile `X-BRING-CLIENT`). Mit `android` stehen die Artikel unter `items` mit `itemId` und `uuid`, mit `webApp` flach mit `name` und ohne Kennung. Wir melden `android` wie bring-api und lesen zur Sicherheit beide. Kommt etwas Drittes, bricht die App laut ab, statt doppelt zu senden.
- Artikel heißen intern schweizerisch: Sahne ist `Rahm`. Nur der interne Name bringt das Symbol. Die Liste lädt der Server täglich, ein Grundstock liegt bei.
- Zugang gilt sieben Tage und wird still verlängert. In derselben Sekunde verlängert, kann der neue Schlüssel dem alten gleichen, das ist kein Fehler.
- Eine neue Kennung ergibt eine neue Kachel, auch wenn der Artikel schon dasteht. Die eigene Kennung bleibt erhalten.
- Ein Untertitel fasst 191 Zeichen, mehr fällt ohne Meldung weg (`SPEC_MAX` in spec.ts).
- **Markierungen** (aus dem Quelltext von bring-api gelernt, am echten Konto bestätigt am 30.12.2026): gelesen unter `attributes` mit `type: PURCHASE_CONDITIONS` und `content: {urgent, discounted, convenient}`, geschrieben mit eigener Änderung `ATTRIBUTE_UPDATE`. Der Artikel muss dafür schon auf der Liste stehen.
- Ohne `itemId` antwortet Bring! mit 400, auch beim Löschen.
- Bring! antwortet auf Schreiben ohne Einzelbestätigung. Wir verbuchen bei Erfolgsmeldung. Meldet der Vorabtest fehlende Artikel, zusätzlich nachlesen (`missingAfterSend`).

## Bestätigt mit echtem Konto (29.12.2026)

Anmelden 0,5 s, Listen lesen 0,12 s, Mitglieder, Profilbild, Artikelkatalog (366 Artikel), Cookidoo direkt und über Brings Leser mit je 22 Zutaten.
Eigene Einträge erkennen, ändern, abhaken und entfernen, Sonderzeichen, letzte Änderungen der Liste lesen.
Senden: 10 Artikel 0,2 s, 50 Artikel 0,7 s, 100 Artikel 1,4 s, 200 Artikel 2,7 s in zwei Anfragen.

## Gemessen

Gegen die Attrappe auf einem Entwicklungsrechner.

| Was | Ergebnis |
|---|---|
| 100 Zeilen erkennen, zusammenfassen, abgleichen | rund 4 ms |
| Tipp bis erledigt, 20 Artikel, Bring! antwortet in 100 ms | 243 ms |
| Tipp bis erledigt, 100 Artikel, Bring! antwortet in 100 ms | 249 ms |
| 100 Artikel einzeln, 80 ms je Anfrage | 8,2 s |
| Änderung bis zum zweiten Handy, ohne Netzlaufzeit | 6 ms |
| App öffnen, Prozessor viermal langsamer, 4G | erster Besuch 0,9 s, erneut 0,5 s |
| Blatt öffnen, ebenso gebremst | unter 0,1 s |

Gegen die Attrappe hängt die Dauer fast nur an der Antwortzeit. Das echte Bring! braucht dagegen je Artikel rund 14 ms, siehe oben. Eine Woche mit 20 Artikeln bleibt unter einer Sekunde.

## Ziele für echte Handys

- Zahl auf dem Knopf nach einer Änderung: sofort, unter 50 ms
- Tipp bis Meldung im Mobilfunk: meist unter 1 s, nie ohne Anzeige
- Start der App bis zur Woche: unter 1 s, aus dem Speicher

## Noch offen

- Zugriff von Cloudflare aus (Aufgabe 2.2).
- Markierungen am echten Konto: `npm run vorabtest` prüft sie jetzt mit.
