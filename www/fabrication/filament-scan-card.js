/*
 * filament-scan-card: Spule per QR-Code, NFC oder Auswahl einem FilaMan-Lagerort zuweisen.
 *
 * Liest die QR-/NFC-Codes von FilaBridge (".../api/nfc/assign?spool=30" und "...?location=H2C+-+AMS+B1"),
 * merkt sich Spule und Ort und ruft dann script.filament_zuweisen auf (FilaBridge setzt den Lagerort,
 * bei Bambu-Slots weist das Bambuddy-Plugin danach zu). Daten: sensor.filaman_spulen (spulen, orte).
 *
 * Kamera: BarcodeDetector + getUserMedia, braucht HTTPS (ha.sauerstofff.de) und Chrome auf Android.
 * NFC: Web NFC, nur Chrome auf Android. Installation: /config/www/fabrication/, Ressource als Modul.
 *
 *   type: custom:filament-scan-card
 *   entity: sensor.filaman_spulen          # optional
 *   script: script.filament_zuweisen       # optional
 */
const BUSY = ["running", "pause", "prepare", "slicing", "init"];
const DEFAULTS = {
  entity: "sensor.filaman_spulen",
  script: "script.filament_zuweisen",
  druckstatus: {
    "H2C": "sensor.buro_h2c_31b8bp611801347_druckstatus",
    "A1 Mini": "sensor.a1mini_0309da442500462_druckstatus",
  },
};

// "H2C - AMS B1" -> "H2C · AMS 1 Slot 2" (Plugin-Name: Buchstabe = Slot, Zahl = AMS)
function lesbar(name) {
  if (!name) return "";
  const [ort, ...rest] = name.split(" - ");
  const d = rest.join(" - ");
  let m = d.match(/^AMS ([A-D])(\d+)$/);
  if (m) {
    const nr = Number(m[2]);
    const slot = "ABCD".indexOf(m[1]) + 1;
    if (nr >= 128) return `${ort} · AMS HT`;
    return ort === "A1 Mini" ? `${ort} · Slot ${slot}` : `${ort} · AMS ${nr} Slot ${slot}`;
  }
  m = d.match(/^ext\. Slot (\d+)$/);
  if (m) return `${ort} · Extern ${m[1]}`;
  m = d.match(/^Toolhead (\d+)$/);
  if (m) return `${ort} · Kopf ${Number(m[1]) + 1}`;
  return d ? `${ort} · ${d}` : ort;
}

function parseCode(text) {
  const out = {};
  const s = String(text || "").trim();
  try {
    const u = new URL(s);
    if (u.searchParams.has("spool")) out.spule = Number(u.searchParams.get("spool"));
    if (u.searchParams.has("location")) out.ort = u.searchParams.get("location");
  } catch (e) {
    const sp = s.match(/spool=(\d+)/);
    const lo = s.match(/location=([^&]+)/);
    if (sp) out.spule = Number(sp[1]);
    if (lo) out.ort = decodeURIComponent(lo[1].replace(/\+/g, " "));
  }
  if (!out.spule) delete out.spule;
  if (!out.ort) delete out.ort;
  return out;
}

class FilamentScanCard extends HTMLElement {
  setConfig(config) {
    this._c = Object.assign({}, DEFAULTS, config || {});
    this._spule = null;
    this._ort = null;
    this._sig = "";
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._root) this._build();
    this._update();
  }

  getCardSize() { return 6; }
  getGridOptions() { return { columns: 12, min_columns: 6 }; }

  disconnectedCallback() { this._stopCam(); }

  _build() {
    this._root = this.attachShadow({ mode: "open" });
    this._root.innerHTML = `
      <style>
        ha-card { padding: 16px; }
        .felder { display: grid; grid-template-columns: 1fr; gap: 8px; }
        .feld { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 10px;
                border: 1px solid var(--divider-color); min-height: 44px; }
        .feld.voll { border-color: var(--success-color, #43a047); }
        .feld ha-icon { color: var(--secondary-text-color); flex: none; }
        .feld.voll ha-icon { color: var(--success-color, #43a047); }
        .wert { flex: 1; min-width: 0; }
        .titel { font-size: 12px; color: var(--secondary-text-color); }
        .text { font-size: 16px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .punkt { display: inline-block; width: 12px; height: 12px; border-radius: 50%; margin-right: 6px;
                 border: 1px solid var(--divider-color); vertical-align: -1px; }
        .x { background: none; border: none; color: var(--secondary-text-color); font-size: 20px; cursor: pointer; padding: 4px 8px; }
        .knoepfe { display: flex; gap: 8px; margin-top: 12px; flex-wrap: wrap; }
        button.k { flex: 1; min-width: 120px; padding: 12px; border-radius: 10px; border: none; cursor: pointer;
                   font-size: 15px; font-weight: 600; background: var(--secondary-background-color);
                   color: var(--primary-text-color); display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
        button.haupt { background: var(--primary-color); color: var(--text-primary-color, #fff); }
        button.k:disabled { opacity: .4; cursor: default; }
        video { width: 100%; max-height: 320px; object-fit: cover; border-radius: 10px; margin-top: 12px; background: #000; display: none; }
        video.an { display: block; }
        details { margin-top: 12px; }
        summary { cursor: pointer; color: var(--secondary-text-color); font-size: 14px; }
        select { width: 100%; margin-top: 8px; padding: 10px; border-radius: 8px; font-size: 15px;
                 background: var(--card-background-color); color: var(--primary-text-color); border: 1px solid var(--divider-color); }
        .hinweise { margin-top: 12px; display: grid; gap: 6px; }
        .h { padding: 8px 10px; border-radius: 8px; font-size: 14px; line-height: 1.35; }
        .h.warn { background: rgba(255, 152, 0, .15); }
        .h.fehler { background: rgba(244, 67, 54, .18); }
        .h.ok { background: rgba(76, 175, 80, .18); }
        .h.info { background: var(--secondary-background-color); }
        a { color: var(--primary-color); }
      </style>
      <ha-card>
        <div class="felder">
          <div class="feld" id="f-ort"><ha-icon icon="mdi:map-marker-outline"></ha-icon>
            <div class="wert"><div class="titel">Ort</div><div class="text" id="t-ort">noch nicht gescannt</div></div>
            <button class="x" id="x-ort" title="Ort leeren">×</button></div>
          <div class="feld" id="f-spule"><ha-icon icon="mdi:printer-3d-nozzle-outline"></ha-icon>
            <div class="wert"><div class="titel">Spule</div><div class="text" id="t-spule">noch nicht gescannt</div></div>
            <button class="x" id="x-spule" title="Spule leeren">×</button></div>
        </div>
        <div class="knoepfe">
          <button class="k" id="b-qr"><ha-icon icon="mdi:qrcode-scan"></ha-icon><span>QR scannen</span></button>
          <button class="k" id="b-nfc"><ha-icon icon="mdi:nfc-variant"></ha-icon><span>NFC lesen</span></button>
        </div>
        <video id="video" playsinline muted></video>
        <details id="auswahl"><summary>Ohne Scan auswählen</summary>
          <select id="s-ort"></select>
          <select id="s-spule"></select>
        </details>
        <div class="hinweise" id="hinweise"></div>
        <div class="knoepfe">
          <button class="k haupt" id="b-los"><ha-icon icon="mdi:tray-arrow-down"></ha-icon><span>Zuweisen</span></button>
        </div>
      </ha-card>`;
    const $ = (id) => this._root.getElementById(id);
    this._el = {
      fOrt: $("f-ort"), fSpule: $("f-spule"), tOrt: $("t-ort"), tSpule: $("t-spule"),
      bQr: $("b-qr"), bNfc: $("b-nfc"), bLos: $("b-los"), video: $("video"),
      sOrt: $("s-ort"), sSpule: $("s-spule"), hinweise: $("hinweise"),
    };
    $("x-ort").onclick = () => { this._ort = null; this._meldung = null; this._update(); };
    $("x-spule").onclick = () => { this._spule = null; this._meldung = null; this._update(); };
    this._el.bQr.onclick = () => (this._stream ? this._stopCam() : this._startCam());
    this._el.bNfc.onclick = () => this._startNfc();
    this._el.bLos.onclick = () => this._zuweisen();
    this._el.sOrt.onchange = (e) => { this._ort = e.target.value || null; this._meldung = null; this._update(); };
    this._el.sSpule.onchange = (e) => { this._spule = Number(e.target.value) || null; this._meldung = null; this._update(); };
    if (!("NDEFReader" in window)) this._el.bNfc.style.display = "none";
  }

  _daten() {
    const st = this._hass.states[this._c.entity];
    const a = (st && st.attributes) || {};
    return { spulen: a.spulen || [], orte: (a.orte || []).filter((o) => !(a.orte || []).some((p) => p.startsWith(o + " - "))) };
  }

  _drucker(ort) {
    const vorn = (ort || "").split(" - ")[0];
    const ent = this._c.druckstatus[vorn];
    if (!ent || !ort.includes(" - ")) return null;
    const s = this._hass.states[ent];
    return { name: vorn, status: s ? s.state : "unbekannt", druckt: s ? BUSY.includes(s.state) : false };
  }

  _optionen(spulen, orte) {
    const sig = JSON.stringify([spulen.map((s) => [s.id, s.ort_roh, s.rest_g]), orte]);
    if (sig === this._sig) return;
    this._sig = sig;
    const { sOrt, sSpule } = this._el;
    sOrt.innerHTML = "";
    sOrt.append(new Option("Ort wählen …", ""));
    const gruppen = {};
    for (const o of orte) (gruppen[o.split(" - ")[0]] ||= []).push(o);
    for (const [g, liste] of Object.entries(gruppen)) {
      const og = document.createElement("optgroup");
      og.label = g;
      for (const o of liste) {
        const kurz = o.split(" - ").slice(1).join(" - ");
        const text = lesbar(o);
        og.append(new Option(kurz && !text.endsWith(kurz) ? `${text}  (${kurz})` : text, o));
      }
      sOrt.append(og);
    }
    sSpule.innerHTML = "";
    sSpule.append(new Option("Spule wählen …", ""));
    for (const s of [...spulen].sort((a, b) => b.id - a.id)) {
      sSpule.append(new Option(`#${s.id} ${s.hersteller} ${s.name} · ${Math.round(s.rest_g)} g · ${s.ort_roh || "ohne Ort"}`, s.id));
    }
  }

  _update() {
    if (!this._el || !this._hass) return;
    const { spulen, orte } = this._daten();
    this._optionen(spulen, orte);
    const e = this._el;
    const sp = spulen.find((s) => s.id === this._spule);
    e.tOrt.textContent = this._ort ? `${lesbar(this._ort)}  (${this._ort})` : "noch nicht gescannt";
    e.fOrt.classList.toggle("voll", !!this._ort);
    if (this._spule) {
      e.tSpule.innerHTML = "";
      const p = document.createElement("span");
      p.className = "punkt";
      p.style.background = sp ? sp.farbe : "transparent";
      e.tSpule.append(p, document.createTextNode(sp ? `#${sp.id} ${sp.hersteller} ${sp.name} · ${Math.round(sp.rest_g)} g` : `#${this._spule} (nicht in FilaMan)`));
    } else {
      e.tSpule.textContent = "noch nicht gescannt";
    }
    e.fSpule.classList.toggle("voll", !!this._spule);
    e.sOrt.value = this._ort || "";
    e.sSpule.value = this._spule || "";
    e.bQr.querySelector("span").textContent = this._stream ? "Kamera aus" : "QR scannen";

    const h = [];
    const dr = this._drucker(this._ort);
    if (this._ort && orte.length && !orte.includes(this._ort)) h.push(["fehler", `„${this._ort}“ gibt es in FilaMan nicht.`]);
    if (dr && dr.druckt) h.push(["fehler", `${dr.name} druckt gerade (${dr.status}). Slot erst im Stillstand zuweisen.`]);
    else if (dr) h.push(["info", `Schreibt sofort in den ${dr.name} (Status: ${dr.status}). Danach in Bambu Studio das Filamentprofil im Slot prüfen.`]);
    if (this._ort) {
      const belegt = spulen.filter((s) => s.ort_roh === this._ort && s.id !== this._spule);
      for (const b of belegt) h.push(["warn", `Dort steht schon #${b.id} ${b.hersteller} ${b.name}. Diese Spule erst an ihren neuen Ort scannen.`]);
      if (dr) h.push(["info", "Steckte im Slot eine Spule, die nur in Bambuddy steht (Bambu-RFID), deren Slot-Zuordnung in Bambuddy vorher lösen."]);
    }
    if (sp && sp.ort_roh === this._ort && this._ort) h.push(["info", "Die Spule steht schon an diesem Ort."]);
    if (this._meldung) h.push(this._meldung);
    e.hinweise.innerHTML = "";
    for (const [art, text] of h) {
      const d = document.createElement("div");
      d.className = `h ${art}`;
      d.textContent = text;
      e.hinweise.append(d);
    }
    if (this._chromeLink) {
      const d = document.createElement("div");
      d.className = "h info";
      d.innerHTML = `Die Kamera geht hier nicht. <a href="${this._chromeLink}">Diese Seite in Chrome öffnen</a> oder den Code mit der Kamera-App scannen (öffnet FilaBridge direkt).`;
      e.hinweise.append(d);
    }
    e.bLos.disabled = !(this._spule && this._ort) || !!(dr && dr.druckt) || this._laeuft;
  }

  _code(text) {
    const c = parseCode(text);
    if (!c.spule && !c.ort) {
      this._meldung = ["warn", `Kein FilaBridge-Code: ${String(text).slice(0, 80)}`];
      this._update();
      return;
    }
    let neu = false;
    if (c.spule && c.spule !== this._spule) { this._spule = c.spule; neu = true; }
    if (c.ort && c.ort !== this._ort) { this._ort = c.ort; neu = true; }
    if (neu) {
      this._meldung = null;
      if (navigator.vibrate) navigator.vibrate(60);
    }
    if (this._spule && this._ort) this._stopCam();
    this._update();
  }

  async _startCam() {
    this._chromeLink = null;
    if (!("BarcodeDetector" in window)) {
      this._meldung = ["fehler", "Dieser Browser kann keine QR-Codes lesen."];
      this._setChromeLink();
      this._update();
      return;
    }
    try {
      this._det = new BarcodeDetector({ formats: ["qr_code"] });
      this._stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
    } catch (err) {
      this._stream = null;
      this._meldung = ["fehler", `Kamera nicht verfügbar: ${err.message || err}`];
      this._setChromeLink();
      this._update();
      return;
    }
    const v = this._el.video;
    v.srcObject = this._stream;
    v.classList.add("an");
    await v.play().catch(() => {});
    this._meldung = ["info", this._ort || this._spule ? "Jetzt den zweiten Code scannen." : "Ort-Code und Spulen-Code scannen, Reihenfolge egal."];
    this._update();
    const runde = async () => {
      if (!this._stream) return;
      try {
        if (v.readyState >= 2) {
          const codes = await this._det.detect(v);
          if (codes.length) this._code(codes[0].rawValue);
        }
      } catch (e) { /* nächster Versuch */ }
      if (this._stream) this._timer = setTimeout(runde, 250);
    };
    runde();
  }

  _stopCam() {
    clearTimeout(this._timer);
    if (this._stream) this._stream.getTracks().forEach((t) => t.stop());
    this._stream = null;
    if (this._el) {
      this._el.video.classList.remove("an");
      this._el.video.srcObject = null;
    }
  }

  _setChromeLink() {
    if (/Android/i.test(navigator.userAgent)) {
      this._chromeLink = `intent://${location.host}${location.pathname}#Intent;scheme=https;package=com.android.chrome;end`;
    }
  }

  async _startNfc() {
    try {
      this._nfc = this._nfc || new NDEFReader();
      await this._nfc.scan();
      this._nfc.onreading = (ev) => {
        for (const r of ev.message.records) {
          if (["url", "absolute-url", "text"].includes(r.recordType)) {
            this._code(new TextDecoder(r.encoding || "utf-8").decode(r.data));
          }
        }
      };
      this._meldung = ["info", "NFC bereit: Handy an den Tag halten."];
    } catch (err) {
      this._meldung = ["fehler", `NFC nicht verfügbar: ${err.message || err}`];
    }
    this._update();
  }

  async _zuweisen() {
    const [domain, service] = this._c.script.split(".");
    this._laeuft = true;
    this._meldung = ["info", "Weise zu …"];
    this._update();
    try {
      const res = await this._hass.callService(domain, service, { spule: this._spule, ort: this._ort }, undefined, false, true);
      const r = (res && res.response) || {};
      if (r.ok) {
        this._meldung = ["ok", `${r.meldung}. FilaMan ist aktualisiert${this._drucker(this._ort) ? ", das Plugin schreibt den Slot in ein paar Sekunden" : ""}.`];
        this._spule = null;
        this._ort = null;
      } else {
        this._meldung = ["fehler", r.meldung || "Zuweisung fehlgeschlagen."];
      }
    } catch (err) {
      this._meldung = ["fehler", `Fehler: ${err.message || err}`];
    }
    this._laeuft = false;
    this._update();
  }
}

customElements.define("filament-scan-card", FilamentScanCard);
window.customCards = window.customCards || [];
window.customCards.push({
  type: "filament-scan-card",
  name: "Filament: Spule zuweisen",
  description: "QR/NFC-Codes von FilaBridge scannen und eine FilaMan-Spule einem Lagerort zuweisen",
});
