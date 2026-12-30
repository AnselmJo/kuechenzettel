# Küchenzettel

Gemeinsame Essens- und Einkaufszentrale für den Haushalt: Woche planen, Zutaten zusammenführen, Vorräte abziehen und mit einem Tipp an Bring! geben.

Kostenlos, quelloffen, ohne Werbung und ohne eingebaute KI. Jeder Haushalt betreibt seine eigene Kopie im Gratis-Tarif von Cloudflare.

> **Stand:** Die App läuft vollständig gegen ein nachgebautes Bring!, mit Anmelden, Einladen, Senden und mehreren Handys. Die Anmeldung bei Cloudflare mit echtem Konto klappt, jetzt läuft die Erprobung im Alltag. Was noch fehlt, steht in [docs/aufgaben.md](docs/aufgaben.md).

Nicht verbunden mit Bring! Labs AG oder Vorwerk. Der direkte Weg zu Bring! nutzt eine Schnittstelle, die nicht offiziell zugesagt ist. Siehe [docs/sicherheit.md](docs/sicherheit.md).

## Einrichten

Voraussetzung: Node 22.18 oder neuer und ein kostenloses Cloudflare-Konto mit Zwei-Faktor-Anmeldung. Zahlungsdaten sind nicht nötig.

```bash
npm install
npx wrangler login
npm run deploy
```

Jetzt die beiden Geheimnisse, eins nach dem anderen. Der Wert erscheint nicht im Fenster, sondern liegt danach in der Zwischenablage. **Erst im Passwortspeicher ablegen, dann den nächsten Befehl starten.** Nie ins Projekt, nie in einen Chat.

```bash
openssl rand -base64 48 | tr -d '\n' | tee >(pbcopy) | npx wrangler secret put SECRET
```

```bash
openssl rand -base64 18 | tr -d '\n' | tee >(pbcopy) | npx wrangler secret put HAUSCODE
```

Ohne Mac: `tee /dev/stderr` statt `tee >(pbcopy)`, dann steht der Wert einmal im Fenster.

- `SECRET` verschlüsselt die Bring!-Zugänge. Wird es geändert, müssen sich alle neu anmelden.
- `HAUSCODE` ist der Türcode. Wer ihn oder eine Einladung hat, darf sich anmelden, alle anderen kommen nicht einmal bis zu Bring!.

Bis beide gesetzt sind, lehnt der Server alles ab.

## Entwickeln

```bash
cp .dev.vars.example .dev.vars
npm run bring-attrappe   # Fenster 1: nachgebautes Bring!, test@example.org / geheim
npm run server           # Fenster 2: Worker auf Port 8787
npm run dev              # Fenster 3: Oberfläche
```

Der Hauscode dafür steht in `.dev.vars`. Ohne Fenster 1 und 2 zeigt die Oberfläche Beispieldaten.

Nur ansehen, auch am Handy im selben WLAN: `npm run dev -- --host` und die Adresse hinter „Network“ am Handy öffnen.

Zum Entwickeln Chrome benutzen, Safari nimmt auf localhost keine abgesicherten Cookies an.

Tests: `npm test`, `npm run test:server`, `npm run test:app` (braucht installiertes Chrome), `npm run tempo`.

## Mehr

[Plan](docs/plan.md) · [Aufgaben](docs/aufgaben.md) · [Funktionen](docs/funktionen.md) · [Oberfläche](docs/oberflaeche.md) · [Erweitern](docs/erweitern.md) · [Übergabe an Bring!](docs/bring-transfer.md) · [Architektur](docs/architektur.md) · [Formate](docs/formate.md) · [Sicherheit](docs/sicherheit.md)

Lizenz: AGPL-3.0-or-later. Hinweise zu verwendeten Quellen: [NOTICE.md](NOTICE.md).
