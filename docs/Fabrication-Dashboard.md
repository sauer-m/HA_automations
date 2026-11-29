# Fabrication-Dashboard (3D-Drucker, Laser)

Stand: 18.11.2026 · Dashboard `dashboard-fabrication` · Spiegel in `sauer-m/HA_automations` (`dashboards/lovelace.dashboard_fabrication.json`, `www/`)

## Statusanzeige mit Leuchtrand
Auf der Übersicht und auf den Detailseiten von Prusa XL und A1 Mini leuchtet die Statuskachel je nach Zustand:

| Begriff | Farbe | Wann |
|---|---|---|
| running | gelb `#fdd835` | printing, busy, paused, prepare, running, pause, slicing, init |
| idle | grün `#43a047` | idle, ready, finished, finish, stopped, failed |
| off | grau `#9e9e9e` | unavailable, unknown, offline; beim Prusa XL zusätzlich, sobald `switch.prusa_xl_keller` nicht `on` ist |
| error | rot `#e53935` | error, attention |
| aktuell noch nicht eingebunden | grau | H2C (keine Entität, Platzhalter `sensor.h2c_noch_nicht_eingebunden`) |

- Text und Rand nutzen dieselbe Regel. Beim Prusa XL steht deshalb in Text und Rand gleichzeitig off, sobald die Steckdose aus ist. Vorher lief beides kurz auseinander, weil der Drucker sich erst etwa 30 s nach dem Ausschalten abmeldet.
- Während eines Drucks ist die Statuskachel ausgeblendet; dann leuchtet die Fortschritt-Kachel.
- Umsetzung: eigene Karte `custom:status-glow-card` (Inline-Ressource, Quelle `Smarthome\dashboards\status-glow-card.js`). Sie ist unsichtbar und gibt der **vorherigen sichtbaren Karte** einen `box-shadow`. Optionen: `entity`, `power`, `skip` (Kartentypen überspringen, z. B. `picture-entity`), `running`/`error`/`off` (eigene Zustandslisten), `colors`.
- Die Karte steht deshalb direkt **hinter der Fortschritt-Kachel**. Wer Karten umsortiert, muss sie mitziehen.
- Abhängig von Frontend-Interna (Wrapper `div.card` mit Klasse `hidden` in `hui-grid-section`). Nach HA-Updates prüfen; bricht es, fehlt nur der Rand.

## Gleich hohe Drucker-Kacheln
Statuskachel `rows: 2`, Köpfe-/Slot-Liste `rows: 3`. Der Prusa listet immer alle 5 Köpfe (freie als „leer“), der H2C hat einen Platzhalter „Details folgen“. Gemessen 18.11.: alle drei Spalten 902 px. Neue Zeilen in den Listen (z. B. die 24 H2C-Slots) passen nicht in die feste Höhe und müssten zusammengefasst werden.

## Einschalter Prusa XL (mit Drucksperre)
- Kachel „Drucker-Strom“ auf der Prusa-XL-Seite unter „Steuerung“. Antippen fragt nach und ruft `script.drucker_steckdose_schalten` auf (`aktion: umschalten`). Halten, Doppeltippen und das Detailfenster sind abgeschaltet, damit niemand die Sperre umgeht.
- Das Skript verweigert das Ausschalten (Fehlermeldung im UI), wenn
  - der Status auf printing, busy, paused, prepare, running, pause, slicing, init oder attention steht, oder
  - der Leistungssensor mehr als `max_watt` (60 W) meldet. Das greift auch, wenn PrusaLink gerade nicht erreichbar ist.
- Felder: `steckdose`, `status`, `leistung` (optional), `max_watt`, `aktion` (an/aus/umschalten). Für A1 Mini und H2C dieselbe Kachel mit deren Entitäten anlegen, sobald sie eine schaltbare Steckdose haben. Auf der A1-Mini-Seite steht dafür ein Platzhalter.
- Ungetestet im Echtbetrieb: Der Testaufruf wurde am 18.11. von der Berechtigungsprüfung blockiert; geprüft sind nur die Templates.
- Unabhängig davon schaltet `automation.prusa_xl_steckdose_nach_druckende_aus` die Steckdose 30 Min. nach Druckende unter 30 W ab.

## Stromverbrauch (seit 17.11.2026)
Ansicht Drucker, Abschnitt „Druckkosten“: `statistics-graph` „Stromverbrauch pro Tag (30 Tage)“ aus `sensor.prusa_xl_keller_energie` (change/Tag, Balken), darunter ein Hinweis. A1 Mini und H2C aufnehmen, sobald sie Messsteckdosen haben. Gleiches Diagramm wie auf `dashboard-haushalt`.

## Laser
Eigenes Symbol (Strahl mit Funkenfächer), selbst als Vektor gezeichnet:
- Bild in der Laser-Kachel: `/config/www/fabrication/laser.svg`
- Icon `fab:laser` für Reiter und Überschrift: Inline-Ressource `fab-icons.js` (Quelle `Smarthome\dashboards\fab-icons.js`). Weitere eigene Icons dort in `ICONS` ergänzen.
- `fab-icons.js` definiert zusätzlich ein Minimal-`iron-icon`. Grund: Reiter-Icons werden gezeichnet, bevor eigene Icon-Sets geladen sind; `ha-icon` fällt dann dauerhaft auf `iron-icon` zurück, das HA nicht mehr mitbringt. Bricht das nach einem Update, fehlt nur das Reiter-Icon.

## Noch offen
- H2C ist seit 29.11.2026 eingebunden: `ha-bambulab`, Eintrag `31B8BP611801347`, IP `192.168.1.172` (feste IP), LAN- und Developer-Modus, 119 Entitäten mit Präfix `*.buro_h2c_31b8bp611801347_*` (Bereich Büro). 2× AMS 2 Pro (`ams_1_slot_1…4`, `ams_2_slot_1…4`), zwei externe Spulen (`externalspool_…`, `externalspool2_…`), Düsenrack; AMS HT folgt. Parallel verbunden: Bambuddy (PrintHub).
- H2C im Dashboard (29.11.2026, Backup vorher unter `backups\dashboard-fabrication-2026-11-29\`): Übersichtsspalte wie A1 Mini mit Status-Glow auf `sensor.buro_h2c_…_druckstatus`. Slot-Liste dort kompakt, eine Zeile je AMS plus extern, damit die Spalte gleich hoch bleibt (rows 3). Unteransicht `/dashboard-fabrication/h2c`: Düse links/rechts, Bett, Kammer, Lüfter, Düsenrack (6 Hotends), beide AMS-Grafiken, volle Slot-Liste mit FilaMan-Abgleich über Lagerort `H2C - AMS 1 Slot 1` … `H2C - Extern 1/2`, Steuerung (Pause, Fortsetzen, Abbrechen, Licht, Geschwindigkeit). Kein „Platte abräumen“ (A1-spezifisch).
- H2C im Package `packages/fabrication.yaml` (29.11.2026, Backup unter `backups\fabrication-package-2026-11-29\`): Trigger start/ende/slot wie beim A1 Mini, Quelle `H2C` (typ bambu), 10 Slots. Neue Variable `slotmap` ordnet je Bambu-Drucker Slot-Entität → Lagerortname zu (ersetzt `a1_aktiv`); neuer Bambu-Drucker = Trigger-Trio + `quellen` + `slotmap`. Gebucht wird auf die FilaMan-Spule am Lagerort `H2C - <Slot>` des zuletzt aktiven Slots, Mehrfarbdrucke über beide AMS komplett auf diese Spule.
- Offen H2C: FilaMan-Lagerorte `H2C - AMS 1 Slot 1` … `H2C - Extern 2` anlegen und Spulen zuordnen, sonst kein Filamentpreis. Der Druck, der beim Einbinden lief (Track Switch Kit), meldete Gewicht 0 und keine Startzeit, er landet ohne Gramm und Dauer in der Historie. Erster vollständiger Test mit dem nächsten Druck.
- A1-Mini-Kamera defekt (29.11.2026): Drucker meldet am Display „Camera offline“, auch nach Neustart. HA: „Chamber image connection rejected by the printer“, Bambuddy: Timeouts auf Port 6000. Netz, Zugangscode und die gemeinsame Nutzung durch HA und Bambuddy als Ursache ausgeschlossen (Test mit abgeschalteter HA-Kamera). Kamerabild in Dashboard und Pushes bleibt bis zur Reparatur leer.
- HMS `0500_0500_0001_0031` (Slicer-Version inkompatibel, blinkt ~2 s) löst keinen Push aus.
- Benachrichtigungen (`automation.fabrication_druckerbenachrichtigungen`) seit 29.11. auch für den H2C: Fertig/Abbruch über die Druckhistorie, Warnung bei `pause`, HMS-Fehler und Druckfehler (Trigger-ID `h2c_problem`), Kamerabild und Tipp öffnet `/dashboard-fabrication/h2c`. Noch nicht mit echtem Ereignis getestet. AMS HT kommt Anfang Dezember, dann Slot-Liste erweitern. Kamera blieb im Test schwarz (beim A1 Mini gleichzeitig auch), beobachten.
- Zugangscode ändert sich bei jedem Umschalten von LAN- oder Developer-Modus. Dann HA-Eintrag über *Konfigurieren* → `lan` neu setzen (am 29.11. beim A1 Mini nötig).
- Schaltbare Messsteckdosen für A1 Mini und H2C, dann Einschalter wie beim Prusa XL.
