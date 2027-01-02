# Etikettendruck: Phomemo M221 über phomymo

Stand: 02.01.2027

## Was es ist

[phomymo](https://github.com/transcriptionstream/phomymo) ist ein Etiketten-Designer im Browser. Er druckt per Web Bluetooth direkt auf den Phomemo M221 (Etiketten 40×30 mm), ohne Phomemo-App. Es gibt keine HA-Integration für den M221; gedruckt wird aus dem Browser.

- Adresse: **https://lables.sauerstofff.de** (Schreibweise „lables“ ist so angelegt)
- Läuft auf: Edge/Chrome am PC, Chrome auf Android. Nicht auf iPhone (kein Web Bluetooth).
- Entwürfe und Vorlagen speichert der Browser lokal, pro Gerät.

## Aufbau

| Teil | Wo |
|---|---|
| Container `phomymo` (nginx:alpine, Port 8098) | Unraid, Compose-Projekt `/boot/config/plugins/compose.manager/projects/phomymo` → [`unraid/phomymo/compose.yaml`](../unraid/phomymo/compose.yaml) |
| Web-App (Git-Klon, Branch `lokal`) | `/mnt/user/appdata/phomymo/repo`, ausgeliefert wird `src/web` |
| nginx-Override | `/mnt/user/appdata/phomymo/nginx/default.conf` → [`unraid/phomymo/nginx-default.conf`](../unraid/phomymo/nginx-default.conf) |
| DNS | netcup: CNAME `lables` → MyFRITZ-Adresse |
| HTTPS | Nginx Proxy Manager, Proxy Host `lables.sauerstofff.de` → `192.168.1.10:8098`, Let's Encrypt |

Web Bluetooth braucht HTTPS. Über `http://192.168.1.10:8098` lädt die Seite, verbindet aber nicht mit dem Drucker.

## Lokale Anpassungen

1. **M221 als Standardmodell.** Der nginx-Override spritzt in `index.html` ein kleines Skript, das im Browser `phomymo_print_settings.printerModel = "m221"` setzt, wenn noch nichts oder „auto“ gespeichert ist.
2. **Bluetooth-Fix (Branch `lokal`, Commit „lokal: BLE-Schreibzugriffe serialisieren…“).** Patch: [`unraid/phomymo/lokal-ble-fix.patch`](../unraid/phomymo/lokal-ble-fix.patch).
   - Fehlerbild vorher: Fortschritt läuft schnell auf 100 %, es kommt nichts; oder der Druck dauert sehr lange und bricht nach wenigen Zeilen ab.
   - Ursache: 500 ms nach dem Verbinden fragt phomymo Akku/Papier/Firmware/Seriennummer ab. Klickt man direkt „Print“ (verbindet automatisch), laufen Abfrage und Druck gleichzeitig. Abfrage-Bytes landen im Bilddatenstrom, und bei „GATT operation already in progress“ schaltet phomymo dauerhaft auf das langsame `writeValue` um. Vgl. Upstream-Issue #51.
   - Fix: alle Schreibzugriffe laufen nacheinander; während eines Drucks gibt es keine Statusabfragen; „busy“ wird kurz abgewartet statt auf den langsamen Modus zu wechseln. Cache-Versionen `?v=…l1` erzwingen das Neuladen.
   - Am 05.12.2026 am Drucker bestätigt: druckt zuverlässig, auch direkt nach dem Verbinden.
   - Upstream: Marcel hat Ursache und Fix am 05.12.2026 als Kommentar in Issue #51 gepostet (PR angeboten). Übernimmt Upstream den Fix, kann der Branch `lokal` beim nächsten Update entfallen (nur noch der nginx-Override bleibt).

3. **Druckversatz X/Y (Branch `lokal`, seit 02.01.2027).** Patch: [`unraid/phomymo/lokal-druckversatz.patch`](../unraid/phomymo/lokal-druckversatz.patch).
   - Einstellbar unter Print Settings → „Print Offset (px)“: +X = rechts, +Y = unten, 8 px = 1 mm, −80 bis 80. Gespeichert pro Browser.
   - Standard X 0 / Y +11, weil mittig platzierte Objekte sonst 11 px zu hoch gedruckt wurden. „Reset“ setzt auf diesen Standard.
   - Wirkt nur auf die Druckdaten, nicht auf Entwurf und Vorschau. Der „Print Density Test“ ist nicht betroffen.
   - Was über den Etikettenrand hinausgeschoben wird, wird abgeschnitten.

4. **Seriendruck (Branch `lokal`, seit 02.01.2027).** Patch: [`unraid/phomymo/lokal-seriendruck.patch`](../unraid/phomymo/lokal-seriendruck.patch), eigenes Modul `src/web/series.js`.
   - Knopf „Series“ (am Handy im Menü „Print Image Series“): mehrere Bilder oder PDFs (nur Seite 1) laden, je Bild ein Etikett in der aktuellen Größe, sortiert nach Dateiname.
   - Einstellbar: einpassen/füllen, Rand (Standard 1,5 mm, damit der Druckversatz nichts abschneidet), Kopien pro Bild. Dichte, Vorschub und Versatz kommen aus den Print Settings.
   - Abbruch wirkt nach dem laufenden Etikett. Nach Abbruch oder Fehler bleiben die restlichen Bilder stehen („Print remaining“).
   - Mit simuliertem Bluetooth-Drucker getestet (Reihenfolge, Vollständigkeit, Abbruch, Fehler, Fortsetzen).

## Update

```bash
ssh root@192.168.1.10
cd /mnt/user/appdata/phomymo/repo
git fetch origin && git rebase origin/master   # Branch lokal bleibt oben
```

Konflikte entstehen meist nur an den `?v=`-Zeilen in `app.js`/`index.html`: neue Upstream-Nummer übernehmen und wieder `l1`/`l2` anhängen. Danach Seite neu laden (Strg+F5). Container muss nicht neu starten.

## Falls ein Druck hängt

Drucker aus- und einschalten, Seite neu laden, neu verbinden. Ein abgebrochener Druck lässt den Drucker auf restliche Bilddaten warten; der nächste Auftrag landet dann darin.
