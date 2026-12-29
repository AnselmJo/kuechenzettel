# Aufgaben

Der Reihe nach. „Fertig, wenn“ ist die Abnahme. Danach abhaken und committen.

## Phase 0: Bring! bestätigen

- [x] **0.1 Erster Vorabtest** (29.12.2026): Anmelden, Listen, Mitglieder, Profilbild, Artikelkatalog und Cookidoo funktionieren mit echtem Konto. Eigene Einträge wurden nicht wiedererkannt, weil Bring! je nach gemeldeter App ein anderes Format schickt. Behoben, die Attrappe verhält sich jetzt genauso (bring-transfer.md).
- [x] **0.2 Zweiter Vorabtest** (29.12.2026): alles ✓. Eigene Kennung bleibt erhalten, 200 Artikel gehen in zwei Anfragen, `BATCH` bleibt bei 100. Zwei Beobachtungen führten zu Fehlern im Abgleich, beide behoben und mit Test:
  - Derselbe Artikel kann zweimal auf der Liste stehen. Bisher zählte nur die erste Kachel, die eigene wurde dann übersehen
  - Bring! behält 191 Zeichen je Untertitel. Längere kürzen wir selbst, und an langen fremden Text wird nichts mehr angehängt, das abgeschnitten würde
  - Sieben Artikel im Grundstock ergänzt

## Phase 1: Oberfläche vereinfachen (noch mit Beispieldaten)

Vorgabe ist oberflaeche.md. Nach jeder Aufgabe Bildschirmfotos in 360 px, hell und dunkel, ansehen und mit der Vorgabe vergleichen.

- [x] **1.1 Rahmen:** `bereiche.ts` als Liste, Leiste unten mit Namen, Titel und Zahnrad oben. Personen und Uhr raus.
- [x] **1.2 Woche als Liste:** direkt in der Zeile tippen, Vorschläge, Eingabetaste springt weiter, Link einfügen.
  Fertig, wenn man sieben Gerichte in einem Zug eintippt, ohne die Tastatur zu verlassen.
- [x] **1.3 Gericht-Blatt:** ein Baustein für alle Seiten, öffnet sofort das ganze Rezept. Nur Name, nur Link und volles Rezept sehen alle ordentlich aus.
- [x] **1.4 Rezepte als Liste** mit Suche, drei Filtern, Saison.
- [x] **1.5 Einkauf:** Reiter für Listen, „Neu aus der Woche“ zugeklappt, Verlauf nur hier. Senden verteilt über `splitByList`, „Zurück“ nimmt alle Teile zurück.
- [x] **1.6 Listen verwalten.**
- [x] **1.7 Vorrat als Liste** mit kleinen Symbolen, immer mit Wort daneben, abschaltbar.
- [x] **1.8 Einstellungen** aus `settings.ts` erzeugt, dazu Wir, Konto, Daten.
- [x] **1.9 Einfügen:** zeigt, was erkannt wurde, ein Tipp ändert die Art. „Rezept: Tomatensuppe“ wird ein Gericht.
- [x] **1.10 Aufräumen:** Teller, Ringe, ungenutzte Bilder und Symbole entfernen.
  Fertig, wenn die App unter 350 KB JavaScript liegt und `npm run build` keine Warnung zeigt.
  Gemessen: 347 KB beim Start, davon 220 KB React. Fünf seltene Blätter (23 KB) kommen direkt danach, Beispieldaten (17 KB) fallen mit 2.4 weg.

## Phase 2: Echt verbinden

- [ ] **2.1 GitHub:** erst privat anlegen, Prüf-Ablauf grün, prüfen dass keine Zugangsdaten im Verlauf sind, dann öffentlich.
- [ ] **2.2 Cloudflare** (Nutzer): Konto ohne Zahlungsdaten, Zwei-Faktor an, veröffentlichen, `SECRET` und `HAUSCODE` setzen (README).
  Fertig, wenn die Anmeldung von dort klappt. Blockt Bring! Anfragen von Cloudflare, ist Plan B dran (Aufgabe 5.4).
- [ ] **2.3 Anmelden und Haushalt:** Hauscode oder Einladung, Bring!, Liste, Ernährung. Einladungsseite `/einladung#…`. Das Geheimnis nach dem Lesen aus der Adresse entfernen.
- [ ] **2.4 live.ts:** `Backend` aus store.ts gegen den Server, `/live` verbinden, bei Abbruch mit `since` neu verbinden. Bei `gone` lokale Daten löschen und zur Anmeldung.
  Fertig, wenn zwei Browser dieselbe Woche sehen und Änderungen sofort erscheinen.
- [ ] **2.5 Warteschlange:** `push` hält Änderungen mit opId, bis der Server sie bestätigt. `error` mit opId: verwerfen, zurückrollen, melden. Nicht endlos wiederholen.
  Fertig, wenn Änderungen aus dem Funkloch genau einmal ankommen.
- [ ] **2.6 Senden:** anbinden, Artikelkatalog laden. Antwort 412 (anderes Handy war schneller): Stand holen, neu rechnen, einmal von selbst wiederholen. 409: Blatt „Bring! neu verbinden“, danach geht es ohne neue Eingabe weiter.
- [ ] **2.7 Abhaken, Liste leeren, Verschieben zwischen Listen** auf der echten Liste. Dafür fehlt im Server ein Weg, der wie `send` arbeitet: nacheinander, mit Rückweg, nur bekannte Kennungen.
- [ ] **2.8 Link im Hintergrund:** Titel und Zutaten nachladen. Klappt es nicht, bleibt still der Link.
- [ ] **2.9 Durchgehender Test** im Browser gegen `wrangler dev` und Attrappe: anmelden, planen, senden, zurück, zweites Handy. Als `npm run test:app`.

Halt: ab hier eine Woche im Alltag benutzen, dann weiter.

## Phase 3: Überall und offline

- [ ] **3.1 Offline:** Stand in IndexedDB, Oberfläche per Service Worker. Beim Abmelden und bei `gone` alles löschen.
  Fertig, wenn die App im Flugmodus startet, die Woche zeigt und Änderungen später ankommen.
- [ ] **3.2 Installieren:** Hinweis mit zwei Schritten, nur einmal.
- [ ] **3.3 Teilen:** Android über das Teilen-Menü (Ziel `/teilen` ist fertig). iPhone über einen Kurzbefehl. Mit Cookidoo, ChatGPT, WhatsApp und Browser prüfen.
- [ ] **3.4 PDF und Foto:** PDF-Text im Handy lesen (pdf.js erst bei Bedarf). Foto mit fertiger Anweisung an die KI-App teilen.

## Phase 4: Komplett

- [ ] **4.1 Rezept bearbeiten:** ein Textfeld für Zutaten, Schlagwörter, Zeit, Gang, Foto (höchstens 300 KB).
- [ ] **4.2 Nach dem Einkauf:** „5 gekauft, in den Vorrat?“ (`bought` in pantry.ts).
- [ ] **4.3 Verlauf aus Bring!** mit dem eigenen mischen, eigene Übergaben nicht doppelt.
- [ ] **4.4 Gäste senden** über den offiziellen Import. Mengen wie „1,5 kg“ mit Brings echtem Leser prüfen.
- [ ] **4.5 Ernährungshinweis** bei neuen Rezepten.

## Phase 5: Härten und veröffentlichen

- [ ] **5.1 Sicherheit:** `/security-review`, Liste in sicherheit.md einzeln am echten Server nachprüfen.
- [ ] **5.2 Bedienbarkeit:** Vorlesefunktion, große Schrift, Kontraste. Tempo auf dem Handy gegen die Ziele in bring-transfer.md.
- [ ] **5.3 Anleitung für andere:** README mit Bildern, von jemandem ohne Vorwissen nachbauen lassen.
- [ ] **5.4 Plan B:** denselben Server auf dem Raspberry Pi starten, Sicherung einspielen.
- [ ] **5.5 Saisondaten** gegen den Kalender des Bundeszentrums für Ernährung prüfen.
