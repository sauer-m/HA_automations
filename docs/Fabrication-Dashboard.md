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
- Felder: `steckdose`, `status`, `leistung` (optional), `max_watt`, `aktion` (an/aus/umschalten). Seit 08.12.2026 hat jede Detailseite (A1 Mini, H2C) dieselbe Kachel: A1 mit `max_watt` 30, H2C mit 60 plus `trocknung: [binary_sensor.h2c_ams_trocknet]` und `zubehoer` (AMS 2, AMS 3, AMS HT schalten mit). Werte wie in `werkstatt-hud.js` und der Auto-Aus-Automation.
- Ungetestet im Echtbetrieb: Der Testaufruf wurde am 18.11. von der Berechtigungsprüfung blockiert; geprüft sind nur die Templates.
- Unabhängig davon schaltet `automation.prusa_xl_steckdose_nach_druckende_aus` die Steckdose 30 Min. nach Druckende unter 30 W ab.
- Seit 05.12.2026 auch per Taster: IKEA TRADFRI shortcut button „Schalter Prusa XL“ (E1812, Z2M). `automation.prusa_xl_per_tradfri_taster_mit_drucksperre` reagiert auf MQTT `zigbee2mqtt/Schalter Prusa XL/action` = `on` und ruft das Skript mit denselben Werten wie die Kachel. Gesperrt = keine Rückmeldung am Taster. Repo 33bb52c, Obsidian `CORTEX\Smarthome\Prusa-Taster.md`.

## Stromverbrauch (seit 17.11.2026)
Ansicht Drucker, Abschnitt „Druckkosten“: `statistics-graph` „Stromverbrauch pro Tag“ (change/Tag, Balken), darunter ein Hinweis. Seit 05.12. mit A1 Mini und H2C, seit 08.12. mit den drei Trocknerbündeln (siehe unten).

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
- ~~Schaltbare Messsteckdosen für A1 Mini und H2C, dann Einschalter wie beim Prusa XL.~~ Erledigt 05.–08.12.2026.

## Fehleranzeige und Steuerung (08.12.2026)
- Detailseiten A1 Mini und H2C: Markdown-Karte direkt hinter der Status-Glow-Karte, sichtbar wenn `binary_sensor.<präfix>_druckfehler` oder `_hms_fehler` an ist. Zeigt den Druckfehler (Text, Code, seit wann) und alle HMS-Meldungen aus den Attributen `N-Error`, `N-Severity`, `N-Wiki` (`Count` = Anzahl). Schweregrad: fatal/serious rot, common gelb.
- Pause, Fortsetzen, Abbrechen und Geschwindigkeit bleiben immer sichtbar (Marcels Wunsch). Bietet ha-bambulab den Knopf nicht an (`unavailable`), steht an seiner Stelle ein gesperrter Zwilling: Kachel „<Name> · gesperrt“, `color: disabled`, alle Aktionen `none`. Echte Knöpfe ohne Zustandszeile (`hide_state`). Vorher zeigten sie gelbe „!“-Plaketten, die wie Druckerfehler aussahen.
- Alle vier Kostenlisten zeigen über der Tabelle den laufenden Druck aus `sensor.druck_historie` → `laufend` (nur wenn der Drucker wirklich aktiv/pausiert ist). Grund: ein Druck kommt erst bei finish/failed in die Liste, Marcel suchte am 08.12. einen pausierten H2C-Druck.
- Phantomeintrag: Beim Einschalten springt der H2C-Status `offline → failed`, das buchte am 06.12. 21:00 einen leeren „abgebrochenen“ Druck. Ende-Trigger A1/H2C haben jetzt `not_from: [unavailable, unknown, offline]`; der Eintrag wurde per Import-Event (`loeschen`) entfernt.
- Backup-Notiz: `backups\dashboard-fabrication-2026-12-08-vorher.md`, Repo cfce88f; Stand vor Schätzung/Trockner: `backups\lovelace.dashboard_fabrication-2026-12-08-vor-schaetzung.json`.

## Schätzpreis für Filament (08.12.2026)
- Hat der Slot keine FilaMan-Spule mit Preis (Bambu) bzw. meldet der Prusa 0 € bei Gramm > 0, rechnet `sensor.druck_historie` das Filament mit `input_number.filament_schatzpreis_pro_spule` (15 € pro 1-kg-Spule, also 0,015 €/g). Eintrag bekommt `fil_geschaetzt: true`, Gesamt = Strom + Filament.
- Dashboard markiert Schätzwerte mit „≈“: Filament- und Gesamtspalte, Kopfsumme, Summe je Drucker, „Seit Beginn“, „Letzter Druck“ in den Druckerspalten; Fußnote unter der Tabelle.
- Import-Event `fabrication_druck_import` kann jetzt zusätzlich: `neu_schaetzen: true` (alte Einträge ohne Filamentpreis nachrechnen), `loeschen: [<ende>, …]` (Einträge entfernen), `e0: {Drucker: kWh}` (Startzählerstand für einen laufenden Druck nachtragen). Am 08.12. einmal ausgeführt: 26 A1-Drucke geschätzt, Summe seit Beginn 27,31 → 30,00 €.
- H2C-Drucke melden 0 g, daher dort weder Filament noch Schätzung. Ursache (08.12. geklärt): Bambu Studio legt H2C-Aufträge im internen Speicher ab (`/data/Metadata/plate_1.gcode`), den weder ha-bambulab noch Bambuddy per FTP lesen können. Abhilfe: Druck auf den externen Speicher schicken (Bambuddy als virtueller Drucker, Bambu Studio „Senden“ → Extern, oder OrcaSlicer). Dann liefert ha-bambulab das Gewicht ohne Änderung am Package. Strom erst ab Drucken mit Start nach dem 05.12.

## Trockner im Stromverbrauch (08.12.2026)
- `packages/drucker_strom.yaml`: drei Summensensoren `sensor.trockner_prusa_xl_energie` (Sunlu), `sensor.trockner_a1_mini_energie` (AMS-Heizung + Elegoo H1 HT), `sensor.trockner_h2c_energie` (AMS 2 Pro 01/02 + AMS HT). Trigger-Templates, zählen nur Zuwächse der Quellen (Zählerreset = neuer Startwert), Attribut `kwh_perioden` mit Jahr/Monat/Tag (Tage 40 Tage).
- Die AMS-1-Trocknung läuft über den H2C selbst und steckt in dessen Zähler, nicht im Trocknerbündel.
- Kostenkarten: Zeile „Trockner“ unter der Kopfsumme (Übersicht mit Aufteilung XL/A1/H2C, Detailseiten nur das eigene Bündel), kWh aus `kwh_perioden` × `input_number.energy_costs_electricity`, ausdrücklich nicht in den Druckkosten.
- Diagramm „Stromverbrauch pro Tag“ hat drei weitere Reihen (Trockner XL/A1/H2C). Daten erst ab 08.12.2026.

## Laptop-Dock 2 an der A1-Leiste (08.12.2026)
- Dose 4 der Steckerleiste A1 mini (192.168.1.72, `switch:3`) versorgt die zweite Laptop-Dockingstation. HA-Gerät „Laptop-Dock 2“, Entitäten `sensor.buro_laptop_dock_2_leistung` / `_energie` (vorher `*_steckerleiste_a1_mini_dose_4_*`).
- Gehört nicht zum 3D-Druck: weder in den Druckkosten (die nutzen nur `sensor.buro_bambu_lab_a1_mini_energie`) noch im Trocknerbündel A1 (Dose 2+3). Eigener Punkt in den HA-Energie-Einstellungen (Netzquelle + Einzelgerät „Laptop-Dock 2“), in `sensor.energie_leistung_erfasst` / `sensor.energie_erfasst_gesamt` und in der Energie-Übersicht unter „Medien & Büro“.
- Darf nie aus. Vier Sperren:
  1. Shelly `initial_state: on` (nach Stromausfall immer an).
  2. Taste 4 dauerhaft `detached`; `packages/drucker_steckerleisten.yaml` setzt sie über `immer_gesperrt` auch nach Druckende nicht zurück.
  3. HA-Schalter `switch.buro_laptop_dock_2` deaktiviert (keine Szene, kein Bereichsbefehl, kein Dashboard kann sie schalten).
  4. Shelly-Skript „dock-immer-an“ (Skript-ID 1 auf .72, Quelle `ha/shelly/dock-immer-an.js`) schaltet die Dose sofort wieder ein, auch nach 2 s Halten einer Taste (schaltet laut Shelly alle vier Dosen aus), App oder Cloud. Ausnahme: Schutzabschaltung (Überlast/Übertemperatur) bleibt aus.
- Bewusst ausschalten: erst das Skript in der Shelly-Weboberfläche (http://192.168.1.72 → Scripts) stoppen.

## Drucker einschalten per Sprache und Leistentaste (11.12.2026)
Vorgabe Marcel: Drucker sollen sich per Sprache und per Taste an den Leisten einschalten lassen, aber nie ausschalten.
- **Sprache (Alexa und HA-Assist):** drei Template-Schalter-Helfer `switch.prusa_xl_einschalten` („Prusa“), `switch.h2c_einschalten` („H2C“), `switch.a1_mini_einschalten` („A1 mini“). Ein = `script.drucker_steckdose_schalten` mit `aktion: an` (H2C samt AMS 2, AMS 3, AMS HT). Aus = `stop`, tut nichts. Der Zustand spiegelt die echte Steckdose. Label `alexa` (Matter Hub), für Assist freigegeben. Die echten Drucker-Steckdosen sind weder für Alexa noch für Assist freigegeben (`switch.prusa_xl_keller` war bis 11.12. für Assist frei).
- Alexa und Assist antworten auf „aus“ trotzdem mit „OK“ bzw. „ausgeschaltet“, der Drucker bleibt an.
- **Tasten der Steckerleisten H2C (.227) und A1 mini (.72):** eine Taste je Dose, keine gemeinsame. Shelly-Skript „drucker-nur-ein“ (Quelle `ha/shelly/drucker-nur-ein.js`, ID 1 auf .227, ID 2 auf .72) läuft auf der Leiste, auch ohne HA: Drucker aus → Taste 1 `momentary`, Drucker an → Taste 1 `detached`. An der H2C-Leiste nimmt Taste 1 die drei AMS-Dosen mit.
- 2 s Halten einer Taste schaltet laut Shelly alle vier Dosen aus. Test durch Marcel am 11.12. (H2C im Leerlauf, Taste 1 gehalten): Es gehen nur Dosen aus, deren Taste `momentary` ist (drei AMS, Quelle `long_push`). Die gesperrte Dose 1 (`detached`) blieb ohne Unterbrechung an. Beim Druck sind alle vier Tasten gesperrt, dann sollte Halten nichts schalten (abgeleitet, nicht beim Druck getestet). Reserve im Skript: Geht der Drucker doch durch eine Taste aus, schaltet es ihn sofort wieder ein.
- Tasten 2–4 wie bisher: beim Druck gesperrt, sonst frei (`packages/drucker_steckerleisten.yaml`); Laptop-Dock 2 immer gesperrt. Das Package gibt Taste 1 nicht mehr frei.
- Unverändert: Ausschalten über Dashboard, Auto-Aus nach 30 min und TRADFRI-Taster des Prusa, jeweils mit Drucksperre. Die Plug-S-Tasten in der Werkstatt (Gen1) lassen sich nicht sperren.
- Getestet 11.12.: Alexa-Textbefehle H2C ein/aus und Prusa ein/aus, A1 mini ein; Assist Prusa aus; Tastenmodus beim Ein-/Ausschalten des H2C über HA. Echter Tastendruck an der H2C-Leiste (13:49): H2C an, AMS 0,3 s später an; Halten siehe oben. An der A1-Leiste nicht eigens gedrückt.
- Sicherung: `backups/drucker-einschalten-2026-12-11/`.

## Auto-Aus Prusa XL und Trockner-Hinweise (09.12.2026)
- Fehler: Die UI-Automation `automation.prusa_xl_steckdose_nach_druckende_aus` löste nur aus, wenn die Prusa-Leistung unter 30 W *fiel*. Nach Abschalten und erneutem Einschalten zieht der Prusa im Leerlauf ~14 W, überschreitet 30 W also nie, und der Auslöser feuerte nicht mehr (09.12. ab 11:43 an, blieb an).
- Jetzt wie H2C/A1: `binary_sensor.prusa_xl_abschaltbereit` (Steckdose an, `sensor.prusa_xl` idle/finished/stopped/ready, unter 30 W) und ein dritter Auslöser `prusa` in `automation.drucker_nach_30_min_leerlauf_ausschalten_h2c_a1_mini` (Package `drucker_strom.yaml`). Schaltet über `script.drucker_steckdose_schalten` (Drucksperre, `max_watt` 30) und hört auf `input_boolean.drucker_auto_aus`. Die alte UI-Automation ist deaktiviert, nicht gelöscht (Sicherung `backups/automation-prusa_xl_steckdose_nach_druckende_aus-2026-12-09.yaml`).
- Drucker-Strom-Karte (`werkstatt-hud.js` v=8): Feld `extras` (Liste) statt `extra`. Prusa: Sunlu. A1 mini: AMS Heater und Elegoo H1 (`binary_sensor.ams_heater_trocknet`, `binary_sensor.elegoo_h1_ht_trocknet`: über 8 W, 20 min Nachlauf; Schwelle geschätzt, beide liefen seit Einbau der Leiste noch nie). H2C: Sperrtext nennt das trocknende AMS („AMS 2 + AMS HT trocknen“).
- Sunlu FilaDryer S4 (Werkstatt-Leiste, hängt nicht am Prusa): läuft laut Marcel dauerhaft und hält das Filament bei ~25 % rF, heizt also alle 14–30 min für ~4,5 min mit ~215 W. Der Prusa darf trotzdem aus; der Hinweis sperrt nichts.
- Störung: `binary_sensor.sunlu_trockner_storung` (device_class problem) = `binary_sensor.sunlu_trockner_lauft` aus, also 40 min kein Heizimpuls. Die Karte zeigt am Prusa-Knopf normal „Sunlu S4 · hält trocken“ bzw. „heizt … W“, bei Störung rot „⚠ Sunlu S4 · Störung · seit HH:MM“ (Zeit des letzten Heizimpulses), bei ausgefallener Leistungsmessung „keine Messung“.
- Push bei Störung (seit 09.12.2026): `automation.sunlu_s4_push_bei_storung` (Package `drucker_strom.yaml`) meldet auf Marcels Samsung „⚠️ Sunlu S4: Störung“ mit der Uhrzeit des letzten Heizimpulses bzw. dem Hinweis, dass die Werkstatt-Leiste keine Messwerte liefert. Nur bei Wechsel aus → an, ein HA-Neustart löst also keinen Push aus. Heizt der S4 wieder, nimmt HA die Meldung vom Handy zurück (`clear_notification`, Tag `sunlu_s4_storung`). Tippen öffnet die Prusa-XL-Seite.
- „AMS Heater“ an der A1-Leiste ist ein Sunlu AMS Heater (Anzeige „Sunlu AMS Heater“).

## H2C-Drucke über Bambuddy (08.12.2026)
- Damit H2C-Drucke Gewicht und Kosten bekommen, gehen sie über den virtuellen Drucker „Printhub H2C“ (Bambuddy, IP 192.168.1.13). Bambuddy archiviert die 3MF mit Gramm und schickt sie über den externen Speicher an den H2C; dann füllt ha-bambulab `gewicht_des_drucks` selbst.
- Geprüft 10.12.2026: Der Druck vom 08.12. 19:15 über den virtuellen Drucker steht mit 72 g, 1,08 € Filament (≈) und 1,92 € gesamt in der Historie. Direkt gestartete Drucke und Display-Reprints (09. und 10.12.) haben weiter 0 g. Den Verbrauch in FilaMan bucht seit 10.12. das Plugin, siehe „Slot-Namen aus FilaMan“.
- Bambu Studio: Drucker 192.168.1.13 hinzufügen (Zugangscode = LAN-Code des echten H2C) und Aufträge an „Printhub H2C“ schicken. Bambuddy startet sie erst nach „Druckplatte frei“.
- Voraussetzung: die Bambuddy-CA (`backups/bambuddy-vp-ca.crt`) hängt an `C:\Program Files\Bambu Studio\resources\cert\printer.cer`. Jedes Bambu-Studio-Update setzt die Datei zurück, dann melden beide virtuellen Drucker „Connect … failed code=-1“.
- Einschalten vor dem Versand kann Bambuddy selbst (Smart Plug, Typ Home Assistant), ist aber noch nicht eingerichtet.
- Details: PrintHub ADR-0005, NetOps-Changelog 08.12.2026.

## Slot-Namen aus FilaMan (10.12.2026)
- Das Bambuddy-Plugin in FilaMan benennt Slots fest als `H2C - AMS B3` (Buchstabe = Slot, Zahl = AMS, also AMS 3 Slot 2), AMS HT als `H2C - AMS A129`, externe Spulen als `… - ext. Slot 1`. Alle 20 Bambu-Lagerorte in FilaMan heißen seitdem so und sind mit dem Plugin verknüpft (Identifier `bambuddy_<Drucker>_<AMS>_<Slot>`).
- `packages/fabrication.yaml` übersetzt sie in der Variable `ort` zurück in `H2C - AMS 3 Slot 2`, `A1 Mini - Slot 2`, `A1 Mini - Extern`. `slotmap`, Dashboard und Automationen bleiben dadurch unverändert. Alte Namen funktionieren weiter.
- Nicht verwechseln: Bambu selbst nennt AMS 2 Slot 1 „B1“, in FilaMan ist `AMS B1` = AMS 1 Slot 2.
- Verbrauch von A1 Mini und H2C bucht jetzt das Plugin aus den Bambuddy-Daten. HA bucht dort nicht mehr (`bucht_plugin: true` in `quellen`), sonst würde jeder Druck doppelt abgezogen. Den Prusa XL bucht weiter FilaBridge.
- Regal „Büro“ zählt über `standort_alias` zum Standort „Wohnung“.
- Automation „Fabrication: FilaMan-Spule ans AMS (A1 Mini)“ war seit 10.12.2026 ausgeschaltet und ist seit 18.12. gelöscht (Ersatz siehe unten). Sie kannte nur Generic-IDs und hätte genauere Profile zurückgestellt.
- Stand vorher: `backups\fabrication-package-2026-12-10\`, FilaMan `/app/data/backups/filaman-vor-slotnamen-20261210.db`.

## Druckbett-Freigabe, Bambuddy-Link, Auto-Aus grün (14.12.2026)

- Package `packages/druckbett.yaml` (Quelle `Smarthome/ha/druckbett.yaml`): `input_boolean.druckbett_frei_{prusa_xl,a1_mini,h2c}`, Automation `druckbett_nach_druckende_belegt` (Druck endet → Schalter aus; nur aus aktiven Zuständen, damit offline → failed nichts auslöst), `script.druckbett_freigeben` (Feld `drucker`).
- Das Skript setzt den Schalter an und meldet A1 mini (Bambuddy-ID 1) und H2C (ID 2) per `rest_command.bambuddy_druckbett_freigeben` an Bambuddy (`POST /api/v1/printers/<id>/clear-plate`, Header `X-API-Key`). Bambuddy hat `require_plate_clear` an; ohne Freigabe startet die Warteschlange keinen nächsten Druck. 400 von Bambuddy (wartet gar nicht) ist kein Fehler. 401/403 → Skript bricht mit „Bambuddy-Schlüssel fehlt“ ab, der HA-Schalter ist dann trotzdem gesetzt.
- API-Schlüssel: `secrets.yaml` → `bambuddy_api_key`, Stand 14.12. Platzhalter `BITTE_EINTRAGEN`. Marcel legt ihn in Bambuddy an (Einstellungen → API Keys, Recht „Drucker steuern“, nur A1 Mini + H2C).
- Prusa XL: nicht in Bambuddy, PrusaLink hat keine Freigabe-Funktion. Dort nur der HA-Schalter.
- Startzustand nach dem Anlegen: alle drei „belegt“ (aus). Erste Freigabe macht Marcel.
- Dashboard: Knopf „Druckbett freigeben“ unter jedem Strom-Knopf (`custom:drucker-power-card`), auf den Detailseiten `custom:druckbett-card` (`drucker: prusa_xl|a1_mini|h2c`, optional `kamera`) direkt unter „Drucker-Strom“. Beide fragen nach („Ist das Druckbett … wirklich frei?“, Freigeben/Abbrechen). Auf der Detailseite zusätzlich „Kamerastream ansehen“: öffnet das Kamera-Fenster, die Abfrage bleibt dahinter offen. Knopfzustände: gelb gestreift = freigeben, grün = frei, grau = Druck läuft.
- Auto-Aus-Chip oben ist grün, wenn an (`--g: #3ddc84`, neu im HUD-CSS).
- Links-Bereich der Übersicht: Kachel „Bambuddy“ → http://192.168.1.10:8040.
- Ressource `/local/werkstatt-hud.js?v=10`. Backups: `backups/dashboard-fabrication-2026-12-14-vorher.json`, `ha/werkstatt-hud.js.bak-20261214`.
- Mockup für die neue Statusfarbe (frei grün, Druck gelb präsenter): `Smarthome/drucker-status-mockup.html`, wartet auf Marcels Wahl.

## Statusfarben nach Mockup Variante B (14.12.2026)

- Marcel hat Variante B gewählt: Druck = gelb mit dickerem Rand (3 px, stärkeres Leuchten) und Fortschrittsring oben rechts im Bild, ohne Warnband und Lichtscan.
- **Frei = grün** (#3ddc84): kein Druck, kein Fehler und Druckbett freigegeben, **auch wenn der Drucker aus ist** (Marcel: grün heißt „kann verwendet werden“). Ausgeschaltet: grüner Rand etwas schwächer, Bild leicht entsättigt, Text „frei · aus“.
- Bett belegt = Stahlgrau (#a9b8c4), Text „Bett belegt“ bzw. „off · Bett belegt“. Fehler = rot, aus mit belegtem Bett = grau wie bisher.
- `status-glow-card` v4 (Inline-Ressource, Quelle `dashboards/status-glow-card.js`): neue Felder `bett` (input_boolean) und `progress` (Ring). Gesetzt auf Übersicht und Detailseiten. Statustext-Markdowns nutzen dieselbe Regel, damit Text und Rand nie widersprechen.
- Strom-Knöpfe (`werkstatt-hud.js?v=11`): frei = grün (auch „Einschalten“), Druck = gelb „DRUCKT“ mit pulsierender LED, an mit belegtem Bett = Stahlgrau. Rot bleibt für Sperren durch AMS-Trocknung oder Heizen.
- Mockup: `Smarthome/drucker-status-mockup.html`. Backups: `dashboards/status-glow-card.js.bak-20261214`.

## Statusfarben, 2. Runde (14.12.2026)

- Strom-Knöpfe zeigen nur noch den Schaltzustand: **aus = grau** (gedimmt, dünner Rand, keine Streifen), **an = hell/weiß** (Rand, LED leuchtet), **Druck = gelb „DRUCKT“**, Sperre durch Trocknung/Heizen = rot. `werkstatt-hud.js?v=12`.
- **Bett belegt:** gelb, wenn der Drucker aus ist; **rot, wenn er an ist** (Marcels Vorgabe). Gilt für den Bett-Knopf und den Rand der Druckerspalte (`status-glow-card` v5, Farben `belegt_aus`/`belegt_an`). Frei bleibt grün, auch ausgeschaltet.
- Kamera-Link „Kamerastream ansehen“ jetzt auch in der Abfrage auf der Hauptseite (dort ist das Streambild oft nicht aktiv).
- Bambuddy-API-Key ist hinterlegt (Marcel, 14.12.). Test 14.12. 07:49: `clear-plate` für den H2C → 200 „Plate cleared“. Bambuddy wartete beim H2C also noch auf eine Freigabe; die ist damit aufgehoben. Warteschlange war leer, H2C aus. Den HA-Schalter `druckbett_frei_h2c` habe ich wieder auf belegt gesetzt.

## Druckerspalten im HUD-Stil, aus = grau, Abräumen (14.12.2026)

- `status-glow-card` v6 liegt jetzt als Datei `/config/www/status-glow-card.js` (Ressource `/local/status-glow-card.js?v=6`, vorher inline). Neues Feld `frame: true` (auf allen sechs Glow-Karten): abgeschrägte Ecken, Innenrand in Statusfarbe, Eckwinkel oben links/unten rechts im Bild (Overlay, weil das Bild einen Innenrand verdeckt) und die erste fette Zeile der Statuskarte als Statuszeile mit LED in Großbuchstaben. So sieht es aus wie im Mockup.
- **Ausgeschaltet = komplett grau** (Marcel): Rand blass, Bild entsättigt, Text „aus“. Druck-, Bett- und Fehlerstatus erst, wenn der Drucker an ist. Den Bettstatus zeigt beim ausgeschalteten Drucker nur der Bett-Knopf oben. Glow-Karten haben jetzt `power` (Steckdose) für alle drei Drucker.
- Statustexte: aus / druckt / Fehler / frei / Bett belegt.
- **Übersicht: Kamera statt Druckerbild, sobald der Drucker an ist** (bisher erst beim Druck). Bei A1/H2C zusätzlich nur, wenn die Kamera-Entität nicht unavailable/unknown ist, sonst bleibt das Bild.
- **A1 mini:** Die Abfrage „Druckbett freigeben“ hat den Link „Platte automatisch abräumen“, wenn der A1 an ist und nicht druckt (finish/idle/failed). Er führt zu einem eigenen Bestätigungsschritt (Zurück/Abräumen, bei Bett ≥ 30 °C rot mit Warnung „Trotzdem abräumen“) und startet `script.a1_mini_druckplatte_abraeumen`. Abräumen gibt das Bett nicht frei; danach per Kamera prüfen und freigeben. Prusa/H2C haben keine Abräum-Funktion.
- `werkstatt-hud.js?v=13`. Backups: `dashboards/status-glow-card.js.bak-20261214b`.

## Abräumen mit Einschalten und Livebild (14.12.2026)

- Die Druckbett-Abfrage ist jetzt ein eigenes Element `<werkstatt-bett-dialog>` am `<body>` (bleibt offen, wenn die Karten neu zeichnen; Livebild läuft ruhig weiter). Gilt für Strom-Karte und Detailseiten.
- **A1 mini, „Platte automatisch abräumen“ auch bei ausgeschaltetem Drucker** (Link-Zusatz „schaltet ein“). Schritte:
  1. Sicherheitsabfrage „Drucker einschalten“ (Zurück/Einschalten). Einschalten läuft über `script.drucker_steckdose_schalten` wie der Strom-Knopf. Hinweis: Auto-Aus schaltet ihn ohne Druck 30 min später wieder ab.
  2. „Fährt hoch“ mit Zeit und Status; weiter, sobald Steckdose an, Status finish/idle/failed und Kamera nicht unavailable. Nach 4 min Abbruch mit Hinweis.
  3. „Platte abräumen“ mit Livebild (MJPEG `/api/camera_proxy_stream/<kamera>?token=…`), bei Bett ≥ 30 °C rot „Trotzdem abräumen“.
  4. „Räumt ab“: Livebild, Laufzeit, Status; endet das Skript, grün „Abräumen fertig · Platte im Livebild prüfen“. Abschluss mit **„Bett ist frei · freigeben“** (ruft `script.druckbett_freigeben`), **„Nochmal abräumen“** oder **„Schließen“** (Bett bleibt belegt). In diesem Schritt schließt ein Klick daneben oder Esc den Dialog nicht.
- Geprüft im Edge nur durch Setzen der Schritte, ohne Einschalten oder Abräumen. Ein echter Durchlauf steht aus.
- `werkstatt-hud.js?v=15`, Backup `ha/werkstatt-hud.js.bak-20261214b`.

## AMS-Slots aus FilaMan nachsetzen (18.12.2026)
- Problem: Das Plugin schreibt Profil-ID und Farbe nur im Moment der Zuweisung in den Slot. Ist der Drucker dann aus (Auto-Aus nach 30 min), geht das verloren und wird nicht wiederholt. Bambu Studio zeigt beim Abgleich dann Generic, und gleiche Slots (z. B. zweimal `GFG99`, PETG, `#161616`) verwechselt es beim Senden.
- `automation.fabrication_ams_slots_aus_filaman_nachsetzen_a1_mini_h2c` (UI-Automation, id `fabrication_ams_slots_aus_filaman`) vergleicht jeden Slot mit der FilaMan-Spule an diesem Ort: Profil-ID (neues Feld `slicer_id` in `sensor.filaman_spulen`, aus dem Spool-Extra `bambu_slicer_filament`) und Farbe. Bei Abweichung `bambu_lab.set_filament` mit Materialtyp und Temperaturbereich aus der Materialtabelle, plus Logbuch-Eintrag „AMS-Slots aus FilaMan“.
- Auslöser: Drucker 2 min online, Änderung in FilaMan, Slotwechsel (30 s Ruhe wegen AMS-Aussetzern), Druckende (1 min).
- Schreibt nur, wenn der Drucker online ist und `druckstatus` idle/finish/failed meldet. Nie bei Bambu-Spulen mit RFID, nie bei leeren Slots, nie bei Slots ohne FilaMan-Spule. Ohne Profil-ID in FilaMan: Generic-ID je Material.
- FilaMan ist führend: Wer in Bambu Studio einen Slot mit FilaMan-Spule von Hand umstellt, bekommt ihn zurückgesetzt.
- Nicht abgedeckt: H2C-Außenspulen (Zuordnung `ext. Slot 1/2` ↔ `externalspool`/`externalspool2` ungeprüft).
- Geprüft 18.12.2026 am A1 mini: Slot 4 absichtlich auf `GFG99` gestellt, Drucker aus und wieder an, Automation hat `P45cd2e7` nachgesetzt.

## Druckerwartung nur in HA (20.12.2026)

HA (Maintenance Supporter) führt die Wartung von H2C und A1 mini. Die 12 Bambuddy-Wartungsaufgaben (Standardwerte in Druckstunden, keine Bambu-Vorgaben) sind in Bambuddy deaktiviert (`printer_maintenance.enabled = 0`, geprüft per DB). Backup der HA-Einträge vorher: `backups/maintenance-h2c-a1mini-2026-12-20-vorher.json`.

Druckstunden kommen aus `sensor.*_gesamtnutzung` (ha-bambulab, `unavailable` solange der Drucker aus ist). Zähler im Delta-Modus, Kombination „was zuerst kommt“ mit dem Zeitintervall.

| Objekt | Aufgabe | Intervall |
|---|---|---|
| H2C | PTFE-Schläuche prüfen (neu) | 3 Monate oder 500 h, Basis 0 h |
| H2C | Luftfilter wechseln | 60 Tage oder 1440 h (Wiki), Basis 0 h |
| H2C | Schienen und Rack ölen | monatlich, jetzt mit Schritt „Druckplatte waschen“ |
| AMS 2 Pro (A1 mini) | Schläuche, Trichter und Hub prüfen | 3 Monate oder 500 h, Basis 874,84 h (Stand 29.11.), inkl. PTFE-Schlauch zum Extruder |

Bewusst nicht übernommen: Riemenspannung (Bambu-Wiki: nur prüfen, wenn der Drucker es meldet; HMS-Fehler zeigt die Fehlerkarte), Druckplatte alle 25 h und Schienen ölen alle 50 h (Bambuddy-Standard, Bambu sagt monatlich). 500 h für PTFE stammt aus Bambuddy, Bambu nennt für den H2C keinen Stundenwert. Das Bambu-Wiki blockt automatische Abrufe (HTTP 402), Quelle sind die Objektnotizen vom 29.11.

Neue Aufgaben erscheinen ohne Kartenänderung in der haushalt-card (sucht `binary_sensor.*_uberfallig`) und in `todo.maintenance`.

## Bambuddy schaltet Drucker ein, Sperre bei belegtem Bett (20.12.2026)

- Bambuddy (PrintHub) schaltet A1 mini und H2C selbst ein, wenn ein Auftrag wartet und der Drucker aus ist: Steckdosen in Bambuddy auf `switch.a1_mini_einschalten` und `switch.h2c_einschalten` (nur Einschalten, H2C samt AMS 2, AMS 3, AMS HT), Auto-An ja, Auto-Aus nein. Auto-Aus bleibt bei HA. HA-Zugang in Bambuddy: `http://192.168.1.165:8123` mit eigenem Langzeit-Token (Marcel). Test 20.12. 13:18: H2C nach ~50 s mit Bambuddy verbunden.
- Problem ohne Sperre: Wartet ein Auftrag und das Bett ist nicht freigegeben, schaltet Bambuddy ein, HA nach 30 min Leerlauf aus, Bambuddy wieder ein.
- Lösung in `packages/druckbett.yaml`: `rest_command.bambuddy_druckerstatus` (GET `/api/v1/printers/<id>/status`, gleicher Schlüssel `bambuddy_api_key`) und ein Template mit Auslöser alle 30 s, beim Start und nach Template-Reload → `binary_sensor.druckbett_wartet_a1_mini` / `_h2c` (`awaiting_plate_clear` aus Bambuddy). Nicht erreichbar → „nicht verfügbar“.
- In Bambuddy sind beide Sensoren als Sperre eingetragen (Drucker → HA-Sensoren, Name „Druckbett nicht freigegeben“, sperrt bei `on`, „Druck sperren“ an). Bambuddy prüft Sperren vor dem Einschalten: kein Einschalten, kein Start, Auftrag zeigt „Waiting on Druckbett nicht freigegeben“. Ist der Sensor nicht verfügbar, ignoriert Bambuddy die Sperre.
- Automation `druckbett_freigabe_aus_bambuddy` („Druckbett-Freigabe aus Bambuddy übernehmen“): Sensor `on` → `off` (Freigabe direkt in Bambuddy) → `input_boolean.druckbett_frei_<drucker>` an.
- Nach einer Freigabe startet Bambuddy nach höchstens ~45 s (HA fragt alle 30 s, Bambuddy liest HA alle 15 s).
- Stand beim Einrichten: HA meldete A1 mini und H2C „belegt“, Bambuddy beide frei. Kein Abgleich in diese Richtung, Freigabe über den Dashboard-Knopf.
- Sicherung: `packages/druckbett.yaml.bak-20261220`. Repo `HA_automations`: `config/packages/druckbett.yaml`.

## Druckkosten-Karte mit Blättern (21.12.2026)
- `custom:druckkosten-card` (`/local/druckkosten-card.js?v=3`, Repo `www/druckkosten-card.js`) ersetzt auf Übersicht, Prusa XL, A1 Mini und H2C die Zeitraum-Kachel und die Markdown-Liste. Optionen: `drucker` (nur dieser Drucker), `anzahl` (Zeilen vor „Alle anzeigen“).
- Tag/Monat/Jahr mit Pfeilen zurück und vor, „Aktuell“ springt zurück. Die Auswahl gilt nur im jeweiligen Browser. `input_select.fabrication_zeitraum` wird im Dashboard nicht mehr benutzt, ist aber noch da.
- `sensor.druck_historie` hält weiter nur 50 Drucke und 40 Tageswerte, alles Ältere holt die Karte aus dem Druckarchiv.
- Preise: In FilaMan haben nur Kingroon PETG (6 €/kg) und Elegoo PLA Matte Weiß (16,12 €/kg) einen Preis, alles andere wird mit dem Schätzpreis gerechnet (≈).
- Stand vorher: `backups\lovelace.dashboard_fabrication-2026-12-21-vor-druckkosten-card.json`.

## Druckarchiv (21.12.2026)
- `/config/druckarchiv/archiv.json` enthält alle Drucke, Periodensummen und Trocknerwerte dauerhaft (rund 330 Byte je Druck, etwa 0,6 MB im Jahr, im HA-Backup). Geschrieben und gelesen von `druckarchiv.py` im selben Ordner über `shell_command.druckarchiv_sync` / `druckarchiv_lesen` (`packages/druckarchiv.yaml`).
- `automation.fabrication_druckarchiv_fortschreiben` läuft bei jeder Änderung des Attributs `drucke` und beim HA-Start. Im Zeitraum der 50 Sensor-Drucke ist der Sensor maßgeblich (Korrekturen und Löschungen kommen mit), alles davor bleibt unverändert. Korrekturen an älteren Drucken: direkt in `archiv.json`.
- Einmalig nachgetragen: 187 von 226 Drucken im Detail. Teils mit vollen Kosten aus HA und alten Abzügen der Liste, der Rest aus Bambuddy (`print_log_entries`) und FilaBridge (`/api/print-history`), Feld `quelle`, in der Karte mit †. Stromkosten dazu aus den Energiezählern (ab 11.12.) und der Statistik von `sensor.prusa_xl_druck_stromkosten`; Filamentkosten so, dass sie zu den HA-Tagessummen passen. Unbekannt = „–“.
- 39 Drucke gibt es nur als Summe (35 im November, 4 am 01./02.12.), meist A1 mini vor Bambuddy (ab 24.11.).
- Bekannte Abweichung: 16.11. Prusa, HA-Summe 1,41 € Filament (234,5 g), FilaBridge hat nur 2 × 78 g gebucht (0,94 €).
- Zurückbauen: `packages/druckarchiv.yaml` löschen, Automationen und Shell-Befehle neu laden. Die Karte zeigt dann nur die letzten 50 Drucke.
