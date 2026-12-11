// Shelly Power Strip 4 Gen4, Skript "drucker-nur-ein" (Marcel, 11.12.2026)
// Dose 1 (switch:0) = Drucker: Die Taste darf ihn einschalten, nie ausschalten.
//   Drucker aus -> Taste 1 "momentary" (Druck schaltet ein)
//   Drucker an  -> Taste 1 "detached"  (Druck bewirkt nichts)
// Schaltet trotzdem eine Taste den Drucker aus (2 s Halten einer beliebigen Taste
// schaltet laut Shelly alle vier Dosen aus), geht er sofort wieder an.
// Home Assistant, App und Schutzabschaltung duerfen weiterhin ausschalten.
// Einschalten per Taste nimmt die Dosen aus ZUBEHOER mit, wie der Dashboard-Knopf.
//
// Steckerleiste H2C     192.168.1.227: ZUBEHOER = [1, 2, 3]  (AMS 2, AMS 3, AMS HT)
// Steckerleiste A1 mini 192.168.1.72:  ZUBEHOER = []         (Trockner bleiben manuell)

let DRUCKER = 0;
let ZUBEHOER = [/*ZUBEHOER*/];
let SCHLUESSEL = "switch:" + DRUCKER;
let zuletzt = null; // letzter bekannter Schaltzustand

function perTaste(quelle) {
  return typeof quelle === "string" && quelle.indexOf("push") >= 0;
}

function setzeTaste(modus) {
  let controls = {};
  controls[SCHLUESSEL] = { in_mode: modus };
  Shelly.call("POWERSTRIP_UI.SetConfig", { config: { controls: controls } }, function (res, code, msg) {
    if (code !== 0) print("Taste 1 ->", modus, "fehlgeschlagen:", msg);
    else print("Taste 1 ->", modus);
  });
}

// Schreibt nur bei Abweichung (schont den Flash-Speicher).
function abgleichen() {
  let st = Shelly.getComponentStatus(SCHLUESSEL);
  let cfg = Shelly.getComponentConfig("powerstrip_ui");
  if (!st || !cfg || !cfg.controls || !cfg.controls[SCHLUESSEL]) return;
  let soll = st.output ? "detached" : "momentary";
  if (cfg.controls[SCHLUESSEL].in_mode !== soll) setzeTaste(soll);
}

function zubehoerEin() {
  for (let i = 0; i < ZUBEHOER.length; i++) {
    Shelly.call("Switch.Set", { id: ZUBEHOER[i], on: true });
  }
}

Shelly.addStatusHandler(function (ev) {
  if (ev.component !== SCHLUESSEL || !ev.delta || typeof ev.delta.output === "undefined") return;
  if (ev.delta.output === zuletzt) return;
  zuletzt = ev.delta.output;
  let st = Shelly.getComponentStatus(SCHLUESSEL) || {};
  let quelle = ev.delta.source || st.source;
  let fehler = ev.delta.errors || st.errors;
  print("Drucker", ev.delta.output ? "an" : "aus", "durch", quelle);

  if (ev.delta.output) {
    setzeTaste("detached");
    if (perTaste(quelle)) zubehoerEin();
    return;
  }
  if (perTaste(quelle) && !(fehler && fehler.length > 0)) {
    Shelly.call("Switch.Set", { id: DRUCKER, on: true });
    print("Ausschalten per Taste verhindert, Drucker wieder an");
    return;
  }
  setzeTaste("momentary");
});

zuletzt = (Shelly.getComponentStatus(SCHLUESSEL) || {}).output;
abgleichen();
Timer.set(60000, true, abgleichen);
