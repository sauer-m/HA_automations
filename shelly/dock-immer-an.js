// Shelly Power Strip 4 Gen4 "Steckerleiste A1 mini" (192.168.1.72), Skript "dock-immer-an"
// Dose 4 (switch:3) = Laptop-Dock 2, darf nie aus sein (Marcel, 08.12.2026).
// Schaltet die Dose sofort wieder ein, egal wer sie ausgeschaltet hat:
// 2 s Halten einer beliebigen Taste (schaltet alle vier Dosen aus), Shelly-App/Cloud, Web-UI, Home Assistant.
// Ausnahme: Schutzabschaltung (Überlast, Übertemperatur, Überspannung) bleibt aus.
// Bewusst ausschalten: dieses Skript vorher stoppen (Web-UI .72 -> Scripts).

let DOSE = 3;

function einschalten() {
  Shelly.call("Switch.GetStatus", { id: DOSE }, function (st) {
    if (!st || st.output) return;
    if (st.errors && st.errors.length > 0) {
      print("Dock aus wegen Schutzabschaltung, kein Wiedereinschalten:", JSON.stringify(st.errors));
      return;
    }
    Shelly.call("Switch.Set", { id: DOSE, on: true });
    print("Dock war aus, wieder eingeschaltet");
  });
}

Shelly.addStatusHandler(function (ev) {
  if (ev.component === "switch:" + DOSE && ev.delta && ev.delta.output === false) {
    einschalten();
  }
});

einschalten();
