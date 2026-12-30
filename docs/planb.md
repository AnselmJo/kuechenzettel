# Plan B: derselbe Server zu Hause

Nur nötig, wenn Bring! keine Anfragen von Cloudflare mehr annimmt oder du Cloudflare nicht mehr nutzen willst. Es läuft derselbe Code, am Server ändert sich nichts. Cloudflares Werkzeug startet ihn lokal. Es ist für Entwickler gedacht, für einen Haushalt reicht es.

Geprüft am 30.12.2026 auf einem Mac mit echtem Caddy und https: anmelden, planen, Live-Verbindung, Sicherung einspielen, Bremse für den Hauscode. Noch nicht auf einem Raspberry Pi gelaufen, auch nicht im Container.

## Was du brauchst

- Raspberry Pi 4 oder neuer mit 64-Bit-System (Debian 12 oder neuer), Node.js 24
- eine Adresse mit gültigem https-Zertifikat, zum Beispiel über Caddy. Ohne https nimmt der Server nichts an
- soll es unterwegs gehen: Der Pi muss von außen erreichbar sein, oder die Handys sind per VPN im Heimnetz

## So geht es

1. In der alten App: Einstellungen, **Sicherung laden**
2. Auf dem Pi:

   ```bash
   git clone https://github.com/AnselmJo/kuechenzettel && cd kuechenzettel && npm ci
   ```

3. Datei `.dev.vars` anlegen, nur für dich lesbar (`chmod 600 .dev.vars`). Zwei Zeilen, `SECRET=…` und `HAUSCODE=…`, beide neu und zufällig erzeugt wie in der README. Sie bleibt auf dem Pi
4. Starten, mit deiner Adresse:

   ```bash
   ADRESSE=kueche.example.org npm run planb
   ```

5. In die Caddyfile:

   ```
   kueche.example.org {
     reverse_proxy 127.0.0.1:8787 {
       header_up CF-Connecting-IP {remote_host}
     }
   }
   ```

   Die Zeile mit `header_up` ist wichtig: Daran zählt der Server falsche Hauscodes. Ohne sie könnte jeder eine andere Herkunft behaupten. Der Server selbst hört nur auf den Pi, nie direkt aufs Netz
6. Neue Adresse öffnen, anmelden, Haushalt anlegen, Einstellungen, **Sicherung einspielen**
7. Alle anderen neu einladen und die App auf den Handys neu ablegen

Alle Daten liegen im Ordner `daten`. Den sichern, dann ist auch alles gesichert.

Damit der Server nach einem Stromausfall von selbst startet, legst du einen Dienst an (`systemd`) oder startest ihn in einem Container mit `node:24-bookworm-slim`. Im Container gehört `-- --ip 0.0.0.0` hinter den Befehl, und der Anschluss darf nur für Caddy erreichbar sein.

## Was nicht mitkommt

- Anmeldungen und Bring!-Zugänge: Jeder meldet sich einmal neu an
- selbst aufgenommene Rezeptfotos: Die Sicherung enthält nur Text
