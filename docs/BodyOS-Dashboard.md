# BodyOS – Gesundheits-Cockpit

Stand 23.11.2026. Zusätzlich als Reiter `bodyos` in `dashboard-willkommen`. Dashboard `dashboard-bodyos` (Seitenleiste „Themen“, nach Energie), eine Panel-View `heute`
mit `custom:bodyos-card` (`www/bodyos-card.js`, in HA `/config/www/bodyos-card.js`, Ressource `/local/bodyos-card.js?v=12`).
Bei Änderungen Datei per Samba kopieren und `?v=` hochzählen. Sichtbar nur für Marcel (view `visible`); Custom Sidebar blendet den Eintrag für Sarah aus.

## Aufbau (eine lange Seite, Reiter oben = Sprungmarken, bleiben beim Scrollen stehen)
1. Readiness: Oura Readiness/Schlaf/Aktivität als Ringe, Tagesurteil aus Readiness, HRV und Ruhepuls ggü. 7-Tage-Schnitt, Temperatur.
2. Vitalwerte: Ruhepuls (Garmin via Health Connect), HRV und Temperaturabweichung (Oura), Sparklines aus dem Verlauf.
3. Schlaf (Oura): Dauer, Phasen, tiefster Puls, SpO₂, 7 Nächte mit Ziellinie 7:30.
4. Aktivität: Schritte vs. 7.000 aus `sensor.garmin_connect_schritte`; Distanz, Stockwerke, Gesamt-kcal (Garmin/HC); aktive kcal aus Oura (HC liefert dort nur Einzelwerte). Nie addieren.
   Seit 04.12.2026 kommen die Schritte nicht mehr aus Health Connect: `sensor.sm_f741b_daily_steps` summiert Garmin, Samsung Health und den Handy-Zähler
   (04.12.: 23.390 statt 12.892 laut Garmin). Distanz/kcal/Stockwerke stammen in HC nur von Garmin und stimmen.
5. Trainingswoche: Ziel 2× Sport + 2× Yoga. Tippen = +1, lange drücken = −1. Tage mit Einheit aus dem Zählerverlauf.
6. Körper: `sensor.marcel_gewicht` (Waage S400 über bodymiscale, seit 28.12.2026 statt Health Connect), Fallback `input_number.marcel_gewicht`; Körperfett aus HC oder `input_number.marcel_koerperfett` (> 3); Magermasse aus HC oder berechnet.
7. Ernährung: Ziele 2.250 kcal / 170 g EW / 75 g F / 225 g KH. Ist-Werte folgen (MyFitnessPal noch nicht in HA).
8. Mealprep Mo–Fr: Zielwerte je Mahlzeit, optional Gerichte per Karten-Option `meals`; Knöpfe zu Tandoor (/mealplan, /shopping).

## Helfer und Automation
- `counter.bodyos_sport_woche`, `counter.bodyos_yoga_woche` (`helpers/counter.json`)
- `automation.bodyos_trainingszahler_wochenstart`: setzt beide montags 00:00 zurück.

## Garmin Connect (HACS, seit 23.11.2026)
Kopfzeile zeigt nur den Ring-Akku. Einen Akkustand der Fenix E liefert Garmin Connect nicht; der Uhr-Sync-Chip wurde am 23.11. auf Marcels Wunsch entfernt.

Seit v5: Vitalwerte zweite Reihe aus Garmin Connect (Body Battery mit Tages-Tief/Hoch, Trainingsbereitschaft, Stress Ø). Ernährung: Ist-kcal aus `sensor.garmin_connect_aufgenommene_kalorien` (MyFitnessPal → Garmin), Makros weiter offen. Trainingswoche zählt automatisch aus `sensor.garmin_connect_letzte_aktivitaten` (Attribut `last_activities`, letzte 10): Yoga = Yoga, Gehen zählt nicht, alles andere ab 10 min (`min_activity_min`) = Sport. Die Zähler-Helfer kommen für nicht erfasste Einheiten dazu.

## Offen
- MyFitnessPal-Ist-Werte, Tandoor-Speiseplan als HA-Sensor (dann `meals` automatisch).

## Verlaufs-Popup (seit 18.12.2026, v8)

Klick auf eine Kachel, einen Ring oder einen Wert öffnet nicht mehr den HA-Dialog, sondern ein eigenes Popup:
Punkte linear verbunden (HA zeichnet Sensoren als Treppe), Start mit 7 Tagen, umschaltbar auf 30/90 Tage
(älterer Teil aus der Langzeitstatistik, Tagesmittel bzw. Tagesmaximum bei Zählern wie Schritten).
Unten Aktuell/Min/Max/Ø, Antippen zeigt Wert und Zeit. „In HA öffnen“ führt zum normalen Dialog.
`input_*`-Entitäten (Waage-Platzhalter) öffnen weiter direkt den HA-Dialog.

## Gewichtsverlauf (seit 28.12.2026, v12)

- Y-Achse in ganzen kg. Fester Bereich über die Karten-Option `weight_range: [min, max]`, ohne Angabe aus den Werten; die Achse wächst mit, wenn Werte an den Rand kommen.
- Weiche Kurve (monoton kubisch): geht durch jeden Messwert, kein Überschwingen. Andere Verläufe bleiben linear.
- Der Recorder hält 10 Tage. Ältere Wiegungen kommen aus der stündlichen Langzeitstatistik, ein Punkt je Wertwechsel; nachgetragene Einzelwerte (Lücke > 12 h) zählen immer.
- Beim Gewicht gibt es zusätzlich die Zeiträume „1 J“ und „Alle“ (Raster in Monaten bzw. Jahren).
- `weight_range` ist persönlich und gehört nur in die Dashboard-Konfiguration in HA, nicht ins Repo (vor einem Export von `dashboards/` entfernen).
