# Sicherheit und Datenschutz

Absolut dicht ist nichts. Hier steht, wovor die App schützt, wie, und was bleibt.

## Was geschützt wird

1. Bring!-Passwort und Bring!-Zugang
2. Daten des Haushalts
3. Der Server selbst, damit ihn Fremde nicht benutzen

## Wie

| Gefahr | Schutz | Geprüft |
|---|---|---|
| Fremde probieren über den Server Bring!-Passwörter durch | Tür: ohne Hauscode, Einladung oder bestehende Anmeldung wird Bring! nicht gefragt und keine Datenbank geweckt. Dahinter Bremse je Anschluss und insgesamt | server-test |
| Fremde raten den Hauscode | mindestens 12 Zeichen, nach der README 24 zufällige. Nach zehn falschen Versuchen je Anschluss zehn Minuten Pause, auch für den richtigen | https.test |
| Jemand liest im selben Netz mit | nur https: Die Seite leitet um, alle Wege dahinter lehnen ab, bevor etwas gelesen wird. Danach merkt sich der Browser https für ein Jahr | https.test |
| Passwort gelangt in falsche Hände | wird einmal an Bring! weitergereicht, nie gespeichert, nie geloggt | Code, Sicherung im server-test |
| Datenbank wird ausgelesen | Bring!-Zugang liegt verschlüsselt (AES-GCM), gebunden an die Person. Sitzungen und Einladungen nur als Fingerabdruck | sicherheit.test |
| Sitzung wird gestohlen | Cookie nur über HTTPS, für Skripte unsichtbar, nur für diese Adresse, nie von fremden Seiten aus. Läuft nach 180 Tagen ohne Nutzung ab, höchstens 20 Geräte | server-test |
| Fremde Webseite löst etwas aus | jede Änderung und die Live-Verbindung verlangen die eigene Herkunft | server-test |
| Link im Netz setzt etwas in die Woche (`/teilen`) | nur was aus dem Teilen-Menü oder einem Kurzbefehl kommt, wird gleich eingeplant. Kommt man von einer anderen Seite, fragt die App erst | server-test, app-test |
| Eingeschleuste Skripte | strenge Inhaltsregel (`public/_headers`), Links nur http und https, Bilder am Inhalt erkannt | server-test, gerichte.test |
| Handy verloren | „überall abmelden“ trennt alle Geräte sofort | server-test |
| Entferntes Mitglied kommt zurück | Entfernen macht alle Einladungen ungültig und sperrt auch den Weg über die Bring!-Liste, bis der Besitzer neu einlädt | server-test |
| Einladung landet bei Fremden | gilt 3 Tage und für 5 Beitritte, lässt sich zurückziehen | server-test |
| Unsinnige oder riesige Daten | alles wird gegen `model.ts` geprüft, unbekannte Felder abgelehnt, Größen begrenzt | gerichte.test, server-test |
| Handy ändert fremde Listen | jeder Aufruf an Bring! läuft mit dem Zugang der Person, nur Listen, auf denen sie selbst Mitglied ist, und nur Artikel, die gerade noch dastehen | server-test |
| Server ruft interne Adressen ab | Rezept-Links nur zu öffentlichen Seiten, jede Weiterleitung einzeln geprüft, Größe begrenzt | sicherheit.test |
| Fremde Bausteine mit Schadcode | wenige Pakete, feste Fassungen, Installationsskripte aus (`.npmrc`), Prüfung bei jedem Hochladen, GitHub-Bausteine auf genaue Fassung festgelegt | pruefen.yml |
| Alte Fassungen bleiben erreichbar | Vorschau-Adressen bei Cloudflare aus, keine Protokolle | wrangler.jsonc |

## Rechte

- **Besitzer:** alles, dazu Mitglieder entfernen, Einladungen zurückziehen, Sicherung einspielen, Haushalt löschen
- **Mitglied und Gast:** alles im Haushalt lesen und ändern, einladen, selbst austreten
- Jeder nutzt nur den eigenen Bring!-Zugang. Andere im Haushalt sehen ihn nie

## Was du tun musst

- Zwei-Faktor-Anmeldung bei **Cloudflare und GitHub** einschalten. Wer dein Cloudflare-Konto hat, hat alles
- `SECRET` und `HAUSCODE` zufällig erzeugen (README) und nur im Passwortspeicher aufheben. Nie ins Projekt, nie in einen Chat
- Bei GitHub „Secret scanning“ und „Push protection“ einschalten
- Verdacht auf Missbrauch: Bring!-Passwort ändern, `SECRET` neu setzen. Das meldet alle ab und macht gespeicherte Zugänge unlesbar

## Durchsicht vom 30.12.2026

Der ganze Server und die App, einmal beim Schreiben und einmal unabhängig gelesen. Gefunden und geschlossen:

1. Die App ließ sich auch ohne https öffnen und nahm dort Anmeldungen an
2. Falsche Hauscodes wurden nicht gezählt
3. Eine Übergabe konnte sich mit einer Kennung, die nur der Server vergibt, aus dem Verlauf heraushalten
4. Wurde Bring! getrennt, während gerade ein neuer Schlüssel kam, wurde der noch gespeichert
5. Nach „Konto löschen“ scheiterte die nächste Anmeldung

## Was bleibt

- Cloudflare betreibt den Server und könnte technisch zugreifen
- Wer ein entsperrtes Handy in der Hand hat, sieht den Haushalt
- Mitglieder vertrauen einander: Jedes darf alles ändern. Dafür gibt es Verlauf, Rückgängig und Sicherung
- Fremde Rezeptbilder werden von ihrer Seite geladen, die dabei die Internetadresse sieht
- Viele sinnlose Anfragen könnten das Gratis-Kontingent eines Tages aufbrauchen. Dann geht die App bis zum nächsten Tag nicht, Kosten entstehen keine

## Vor jeder Veröffentlichung

`npm run build && npm test && npm run test:server && npm run test:app && npm audit`, dazu in Claude Code `/security-review` auf die Änderungen.

## Schnittstelle von Bring!

Der direkte Weg ist nicht offiziell zugesagt. Er kann sich ohne Ankündigung ändern und ist womöglich nach den Nutzungsbedingungen nicht erlaubt. Das entscheidet jeder Betreiber für sich. Der offizielle Import ist dokumentiert, braucht aber eine Bestätigung in Bring! und eine öffentlich lesbare Seite. Sie enthält nur Artikel, hat eine unratbare Adresse und läuft nach einer Stunde ab.

## Datenschutz

Für den eigenen Haushalt gedacht. Ein öffentlicher Dienst nähme fremde Passwörter entgegen und fiele unter die DSGVO mit allen Pflichten. Davon rate ich ab.
Konto und Haushalt lassen sich vollständig löschen. Von Cookidoo werden nur Titel, Link, Portionen, Zeit und Zutaten gespeichert, gekocht wird in Cookidoo. Von anderen Seiten zusätzlich die Zubereitung, nur für den eigenen Haushalt. Bilder werden verlinkt, nicht kopiert.
