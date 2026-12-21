#!/usr/bin/env python3
"""Druckarchiv: dauerhafte Liste aller Drucke neben sensor.druck_historie (hält nur 50).

Aufruf über packages/druckarchiv.yaml (shell_command):
  druckarchiv.py sync <base64-JSON {drucke, perioden, trockner}>
  druckarchiv.py lesen <JJJJ | JJJJ-MM | JJJJ-MM-TT>
Daten: archiv.json neben diesem Skript.
"""
import base64
import json
import os
import re
import sys
from datetime import datetime

DATEI = os.path.join(os.path.dirname(os.path.abspath(__file__)), "archiv.json")
FELDER = ("drucker", "name", "ende", "min", "status", "strom", "g", "filament",
          "fil_geschaetzt", "gesamt", "nachgetragen", "quelle")


def laden():
    if not os.path.exists(DATEI):
        return {"drucke": [], "perioden": [], "trockner": {}}
    with open(DATEI, encoding="utf-8") as f:
        return json.load(f)  # kaputte Datei: Abbruch statt Überschreiben


def speichern(a):
    tmp = DATEI + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(a, f, ensure_ascii=False, separators=(",", ":"))
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, DATEI)


def zeit(e):
    return datetime.fromisoformat(e["ende"])


def sync(a, neu):
    liste = neu.get("drucke") or []
    if not liste:
        return False
    # Im Zeitraum der Sensorliste ist der Sensor maßgeblich (auch für Korrekturen
    # und Löschungen), alles davor bleibt unangetastet.
    grenze = min(zeit(e) for e in liste)
    a["drucke"] = sorted([e for e in a["drucke"] if zeit(e) < grenze] + liste, key=zeit, reverse=True)
    p = {(r[0], r[1]): r for r in a["perioden"]}
    p.update({(r[0], r[1]): r for r in neu.get("perioden") or []})
    a["perioden"] = [p[k] for k in sorted(p, reverse=True)]
    for name, werte in (neu.get("trockner") or {}).items():
        a["trockner"].setdefault(name, {}).update(werte or {})
    return True


def lesen(a, key):
    tage = [r[0] for r in a["perioden"] if r[2] > 0]
    return {
        "key": key,
        "drucke": [{k: e[k] for k in FELDER if e.get(k) not in (None, False)}
                   for e in a["drucke"] if e["ende"].startswith(key)],
        "perioden": [r for r in a["perioden"] if r[0] == key],
        "trockner": {n: w[key] for n, w in a["trockner"].items() if key in w},
        "min": {str(n): min([t for t in tage if len(t) == n], default=None) for n in (4, 7, 10)},
        "anzahl": len(a["drucke"]),
    }


def main():
    if len(sys.argv) != 3:
        sys.exit("Aufruf: druckarchiv.py sync <base64> | lesen <zeitraum>")
    art, wert = sys.argv[1:]
    a = laden()
    if art == "sync":
        if sync(a, json.loads(base64.b64decode(wert))):
            speichern(a)
        print(json.dumps({"anzahl": len(a["drucke"])}))
    elif art == "lesen" and re.fullmatch(r"\d{4}(-\d\d){0,2}", wert):
        print(json.dumps(lesen(a, wert), ensure_ascii=False, separators=(",", ":")))
    else:
        sys.exit("ungültiger Aufruf")


if __name__ == "__main__":
    main()
