# Küchenzettel: Plan

Stand 29.12.2026. „Küchenzettel“ hieß früher der Wochenplan fürs Essen, der in der Küche hing. Kurz, deutsch, sagt was es ist.
Bei der Namenssuche fand sich keine App gleichen Namens, eine Markenprüfung ist das nicht.

## In einem Satz

Woche in einem Zug eintippen, Cookidoo mit einem Tipp öffnen, und wenn Zutaten da sind, stehen sie mit einem Tipp auf der Bring!-Liste.

## Was es ist und was nicht

- Bring! bleibt die Liste im Laden. Der Küchenzettel ist alles davor: Plan, Rezepte, Vorräte, Zusammenführen.
- Offen (AGPL-3.0), jeder Haushalt kann es selbst kostenlos betreiben.
- Keine eingebaute KI. Anweisung kopieren, in irgendeine KI einfügen, Antwort zurückkopieren.
- Kein eigener Einkaufsmodus, keine Nährwerte, keine Preise. Das können andere besser oder es braucht niemand.

## Entscheidungen zur Technik

| Vorschlag | Entscheidung | Grund |
|---|---|---|
| React und TypeScript | ja | bewährt, ein Kern für Handy und Server |
| Tailwind CSS | ja | kein eigenes CSS-System nötig |
| Cloudflare Pages/Workers | **nur Workers** | Cloudflare empfiehlt für Neues Workers mit statischen Dateien. Ein Projekt statt zwei |
| D1 | **entfällt** | ein Durable Object je Haushalt hat eine eigene SQLite. Zwei Datenbanken müsste man abgleichen |
| Durable Objects | ja, mit SQLite | Datenbank und Live-Verbindung in einem, gratis nutzbar |
| R2 für Bilder | **entfällt** | verlangt Zahlungsdaten. Eigene Bilder werden im Handy auf höchstens 300 KB verkleinert und liegen im Haushalt, fremde werden nur verlinkt |
| Eigene Anmeldung | **entfällt** | Anmeldung mit Bring!, Gäste per Link. Kein eigenes Passwort, kein Zurücksetzen, keine Mails |
| Haushalt verbindet Bring! separat | **vereinfacht** | jeder meldet sich mit seinen Bring!-Daten an. Wer auf der gemeinsamen Liste ist, findet den Haushalt von selbst |
| Senden ohne Bestätigung | ja | inoffizieller Weg, dafür mit „Zurück“ |
| Offizielle Schnittstelle dazu | ja, als Ersatz | für Gäste ohne Bring!-Anmeldung und falls der inoffizielle Weg ausfällt. Braucht dort eine Bestätigung |

Dadurch bleiben: ein Projekt, ein Befehl zum Veröffentlichen, vier Laufzeit-Pakete (React, React DOM, zwei Schriften).

## Kostenlos für immer: was das heißt

- Grenzen des Gratis-Tarifs: 100.000 Anfragen am Tag, 5 GB Speicher. Ein Haushalt braucht davon einen Bruchteil.
- Ohne hinterlegte Zahlungsdaten kann keine Rechnung entstehen. Über der Grenze kommen Fehlermeldungen, am nächsten Tag geht es weiter.
- Garantieren kann das niemand: Cloudflare könnte den Tarif ändern. Deshalb gibt es die Sicherung als Datei und Plan B, denselben Server auf einem Raspberry Pi (Aufgabe 5.4, noch nicht erprobt).
- Damit es für dich kostenlos bleibt, betreibt jeder Haushalt seine eigene Kopie. Ein öffentlicher Dienst würde fremde Bring!-Passwörter entgegennehmen und deine Grenzen teilen. Siehe sicherheit.md.

## Das Modell in drei Sätzen

1. **Ein Gericht ist ein Name an einem Tag.** Link, Zutaten, Portionen, Gang, Koch und Notiz sind Zusätze.
2. **Ein Rezept ist, was man wiederverwenden will.** Es entsteht von selbst, sobald ein Link oder Zutaten dazukommen. Bloße Namen werden beim Tippen trotzdem wieder vorgeschlagen.
3. **Eine Liste ist eine Bring!-Liste.** Es gibt beliebig viele, eine ist die Hauptliste, Artikel können fest zu einer gehören.

Alles andere (Verlauf, Rückgängig, Live-Abgleich, Offline, Sicherung) ergibt sich aus einem gemeinsamen Speicher für beliebige Datensätze. Deshalb kommen neue Bereiche dazu, ohne dass der Server sich ändert (erweitern.md).

## Aufbau der App

Vier Bereiche unten: **Woche, Rezepte, Einkauf, Vorrat**, in der Mitte das **Plus** zum Einfügen von Listen, Rezepten, Wochenplänen und Links. Oben rechts überall das Zahnrad.
Ruhige Textlisten in Grün, Antippen öffnet sofort alles. Genau beschrieben in oberflaeche.md.

## Stand

| Teil | Stand |
|---|---|
| Kern: erkennen, zusammenführen, Vorräte, Listen, Ernährung, Einstellungen | fertig, über 280 Tests |
| Bring!-Anbindung | mit echtem Konto bestätigt (29.12.2026), Attrappe verhält sich gleich |
| Server: Haushalt, Live-Abgleich, Senden, Einladung, Sicherung, Rechte, Löschen | fertig, 40 Prüfungen in echter Worker-Umgebung, fast die Hälfte davon Angriffe. Läuft bei Cloudflare |
| Oberfläche | nach oberflaeche.md gebaut, mit dem Server verbunden, durchgehend mit zwei Browsern getestet, im Alltag mit echtem Konto in Gebrauch |
| Rezept bearbeiten, PDF und Foto, nach dem Einkauf in den Vorrat, Verlauf aus Bring! | fertig (30.12.2026) |
| Offline | offen, vom Nutzer zurückgestellt, siehe aufgaben.md |

## Größte Risiken

1. **Bring! ändert oder sperrt die inoffizielle Schnittstelle.** Sie ist nicht zugesagt und womöglich nach den Nutzungsbedingungen nicht erlaubt. Abfederung: offizieller Import als Ersatz, Export als Text, alles an einer Stelle (src/bring/client.ts).
2. **Bring! verhält sich anders als die Attrappe.** Ist zweimal aufgefallen und behoben. Der Vorabtest lässt sich jederzeit wiederholen.
3. **Bring! blockt Anfragen von Cloudflare.** Klärt Aufgabe 2.2. Ausweg: Plan B mit eigenem Anschluss.
4. **Cookidoo sperrt das Auslesen vom Server.** Vom Mac aus klappt es. Sonst bleiben Titel und Link, Zutaten kommen als Text oder über Brings eigenen Leser.
