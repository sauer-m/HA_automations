// druckkosten-card v2 (21.12.2026) – Druckkosten je Tag/Monat/Jahr mit Blättern und voller Liste.
// v2: ältere Drucke, Tage und Trocknerwerte aus dem Druckarchiv (packages/druckarchiv.yaml).
//
// type: custom:druckkosten-card
// drucker: A1 Mini      # optional: nur dieser Drucker
// anzahl: 15            # Zeilen, bevor "Alle anzeigen" kommt
//
// Quellen: sensor.druck_historie (perioden = Summen, drucke = letzte 50 im Detail, laufend),
// sensor.trockner_*_energie (kwh_perioden), input_number.energy_costs_electricity,
// shell_command.druckarchiv_lesen {key} für alles, was der Sensor nicht mehr hält.
// Zeitraum und Aufklappen gelten nur im jeweiligen Browser, nicht für alle Geräte.
const H = 'sensor.druck_historie';
const PREIS = 'input_number.energy_costs_electricity';
const SCHAETZ = 'input_number.filament_schatzpreis_pro_spule';
const TROCKNER = [['Prusa XL', 'XL', 'sensor.trockner_prusa_xl_energie'], ['A1 Mini', 'A1', 'sensor.trockner_a1_mini_energie'], ['H2C', 'H2C', 'sensor.trockner_h2c_energie']];
const STATUS = {
  'Prusa XL': ['sensor.prusa_xl', 'sensor.prusa_xl_fortschritt'],
  'A1 Mini': ['sensor.a1mini_0309da442500462_druckstatus', 'sensor.a1mini_0309da442500462_druckfortschritt'],
  H2C: ['sensor.buro_h2c_31b8bp611801347_druckstatus', 'sensor.buro_h2c_31b8bp611801347_druckfortschritt'],
};
const AKTIV = { running: 'läuft', printing: 'läuft', busy: 'läuft', pause: 'pausiert', paused: 'pausiert', prepare: 'bereitet vor', attention: 'Achtung' };
const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const TAGE = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const MODI = { Tag: 10, Monat: 7, Jahr: 4 };

const p2 = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const eur = (x) => `${(Number(x) || 0).toFixed(2).replace('.', ',')} €`;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sum = (l, i) => l.reduce((a, r) => a + (Number(r[i]) || 0), 0);
const wann = (s) => { const d = new Date(s); return `${p2(d.getDate())}.${p2(d.getMonth() + 1)}. ${p2(d.getHours())}:${p2(d.getMinutes())}`; };

class DruckkostenCard extends HTMLElement {
  setConfig(c) {
    this._c = { anzahl: 15, ...c };
    this._mode = 'Monat';
    this._d = null; // null = aktueller Zeitraum
    this._alle = false;
    this._sig = null;
    this._archiv = {}; // Zeitraum -> {stand, daten, fehler}
    if (!this.shadowRoot) {
      this.attachShadow({ mode: 'open' });
      this.shadowRoot.addEventListener('click', (e) => this._klick(e));
    }
    if (this._h) this._render();
  }
  getCardSize() { return 8; }
  getGridOptions() { return { columns: 'full', min_columns: 6 }; }
  set hass(h) {
    this._h = h;
    const ids = [H, PREIS, SCHAETZ, ...TROCKNER.map((t) => t[2]), ...Object.values(STATUS).flat()];
    // Tageswechsel gehört zur Signatur, damit "aktuell" um Mitternacht mitläuft
    const sig = [iso(new Date()), ...ids.map((i) => h.states[i])];
    if (this._sig && sig.every((x, i) => x === this._sig[i])) return;
    this._sig = sig;
    this._render();
  }
  _attr(id, a) { return this._h.states[id]?.attributes?.[a]; }
  _key(d) { return iso(d).slice(0, MODI[this._mode]); }
  _schritt(n) {
    const d = new Date(this._d || new Date());
    d.setHours(12, 0, 0, 0);
    if (this._mode === 'Tag') d.setDate(d.getDate() + n);
    else if (this._mode === 'Monat') { d.setDate(1); d.setMonth(d.getMonth() + n); }
    else { d.setMonth(0, 1); d.setFullYear(d.getFullYear() + n); }
    return d;
  }
  // Zeitraum aus dem Archiv holen; neu, sobald sich die Druckliste im Sensor ändert
  async _lade(key) {
    const stand = this._attr(H, 'drucke');
    const c = this._archiv[key];
    if (c && c.stand === stand) return;
    const neu = this._archiv[key] = { stand, daten: c?.daten, laden: true };
    // kurz warten: beim schnellen Durchblättern nur den Zeitraum laden, der stehen bleibt
    await new Promise((ok) => setTimeout(ok, 250));
    if (this._key(this._d || new Date()) !== key) { if (this._archiv[key] === neu) delete this._archiv[key]; return; }
    try {
      const a = await this._h.callService('shell_command', 'druckarchiv_lesen', { key }, undefined, false, true);
      if (a.response.returncode !== 0) throw new Error(a.response.stderr);
      neu.daten = JSON.parse(a.response.stdout);
    } catch (e) {
      neu.fehler = true;
      console.warn('druckkosten-card: Archiv nicht lesbar', e);
    }
    neu.laden = false;
    if (this._archiv[key] === neu && this._key(this._d || new Date()) === key) this._render();
  }
  // frühester Zeitraum mit Daten
  _min() {
    const n = MODI[this._mode];
    const a = Object.values(this._archiv).find((x) => x.daten)?.daten.min?.[n];
    if (a) return a;
    return (this._attr(H, 'perioden') || []).map((r) => String(r[0])).filter((k) => k.length === n).sort()[0] || this._key(new Date());
  }
  _klick(e) {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    const a = b.dataset.a;
    if (a === 'modus') { this._mode = b.dataset.m; this._d = null; this._alle = false; }
    else if (a === 'vor' || a === 'zurueck') {
      const d = this._schritt(a === 'vor' ? 1 : -1);
      this._d = this._key(d) >= this._key(new Date()) ? null : d;
      this._alle = false;
    } else if (a === 'heute') { this._d = null; this._alle = false; }
    else if (a === 'alle') this._alle = !this._alle;
    this._render();
  }
  _render() {
    const h = this._h;
    if (!h || !this._c) return;
    const nur = this._c.drucker;
    const jetzt = new Date();
    const d = this._d || jetzt;
    const key = this._key(d);
    const aktuell = key === this._key(jetzt);
    const titel = this._mode === 'Tag' ? `${aktuell ? 'Heute, ' : `${TAGE[d.getDay()]}, `}${p2(d.getDate())}.${p2(d.getMonth() + 1)}.${d.getFullYear()}`
      : this._mode === 'Monat' ? `${MONATE[d.getMonth()]} ${d.getFullYear()}` : `Jahr ${d.getFullYear()}`;
    const passt = (n) => !nur || n === nur;
    this._lade(key);
    const ar = this._archiv[key] || {};
    const imKey = (r) => String(r[0]) === key;
    const sensorRows = (this._attr(H, 'perioden') || []).filter(imKey);
    const rows = (sensorRows.length ? sensorRows : ar.daten?.perioden || []).filter((r) => passt(r[1]) && r[2] > 0);
    // Der Sensor ist für seine 50 Drucke maßgeblich, das Archiv für alles davor.
    const frisch = this._attr(H, 'drucke') || [];
    const grenze = Math.min(...frisch.map((e) => Date.parse(e.ende)));
    const liste = [...frisch.filter((e) => String(e.ende).startsWith(key)), ...(ar.daten?.drucke || []).filter((e) => Date.parse(e.ende) < grenze)]
      .filter((e) => passt(e.drucker));
    const anz = sum(rows, 2);
    const fehlen = Math.max(anz - liste.length, 0);
    const gesch = liste.filter((e) => e.fil_geschaetzt);
    // Sind ältere Drucke nur als Summe da, kann dort eine Schätzung drinstecken.
    const zc = (n) => (gesch.some((e) => !n || e.drucker === n)
      || (fehlen && rows.some((r) => (!n || r[1] === n) && r[5] > 0 && r[1] !== 'Prusa XL')) ? '≈' : '');

    const strompreis = Number(h.states[PREIS]?.state) || 0;
    const tr = TROCKNER.filter((t) => passt(t[0])).map((t) => [t[1], Number((this._attr(t[2], 'kwh_perioden') || {})[key] ?? ar.daten?.trockner?.[t[0]]) || 0]);
    const kwh = sum(tr, 1);

    let o = `<div class="nav"><div class="modi" role="group" aria-label="Zeitraum">${Object.keys(MODI).map((m) => `<button data-a="modus" data-m="${m}" aria-pressed="${m === this._mode}">${m}</button>`).join('')}</div>
      <div class="blatt"><button data-a="zurueck" aria-label="Zurück" ${key <= this._min() ? 'disabled' : ''}><ha-icon icon="mdi:chevron-left"></ha-icon></button>
      <span class="titel">${titel}</span>
      <button data-a="vor" aria-label="Weiter" ${aktuell ? 'disabled' : ''}><ha-icon icon="mdi:chevron-right"></ha-icon></button></div>
      ${aktuell ? '' : '<button data-a="heute" class="heute">Aktuell</button>'}</div>`;
    o += `<div class="summe">${zc()}${eur(sum(rows, 3))}</div>
      <div>${anz} ${anz === 1 ? 'Druck' : 'Drucke'} · Strom ${eur(sum(rows, 4))} · Filament ${zc()}${eur(sum(rows, 5))} · ${Math.round(sum(rows, 6))} g</div>
      <div><b>Trockner</b> ${eur(kwh * strompreis)} · ${kwh.toFixed(2).replace('.', ',')} kWh${nur ? '' : ` (${tr.map((t) => `${t[0]} ${eur(t[1] * strompreis)}`).join(' · ')})`} · zusätzlich, nicht in den Druckkosten</div>`;
    if (!nur && rows.length > 1) {
      o += `<ul>${[...rows].sort((a, b) => b[3] - a[3]).map((r) => `<li>${esc(r[1])}: ${r[2]} ${r[2] === 1 ? 'Druck' : 'Drucke'} · ${zc(r[1])}${eur(r[3])}</li>`).join('')}</ul>`;
    }
    if (!nur) {
      const su = this._attr(H, 'summe') || {};
      o += `<div class="klein">Seit Beginn: ${su.anzahl || 0} Drucke · ≈${eur(su.eur)}</div>`;
    }
    if (aktuell) {
      for (const l of this._attr(H, 'laufend') || []) {
        const q = STATUS[l.drucker];
        const st = q && h.states[q[0]]?.state;
        if (!l.start || !passt(l.drucker) || !AKTIV[st]) continue;
        const pr = h.states[q[1]]?.state;
        o += `<div class="klein">▶ <b>${AKTIV[st]}</b>${nur ? '' : ` · ${esc(l.drucker)}`}: ${esc(l.datei)} · seit ${wann(l.start)}${pr !== '' && !isNaN(pr) ? ` · ${esc(pr)} %` : ''} · erscheint nach Druckende in der Liste</div>`;
      }
    }
    if (liste.length) {
      const zeigen = this._alle ? liste : liste.slice(0, this._c.anzahl);
      o += `<div class="scroll"><table><thead><tr><th>Datum</th>${nur ? '' : '<th>Drucker</th>'}<th>Teil</th><th class="r">Dauer</th><th class="r">Gramm</th><th class="r">Strom</th><th class="r">Filament</th><th class="r">Gesamt</th></tr></thead><tbody>${zeigen.map((e) => {
        const s = e.fil_geschaetzt ? '≈' : '';
        const da = (x) => x !== null && x !== undefined;
        return `<tr><td class="n">${wann(e.ende)}</td>${nur ? '' : `<td class="n">${esc(e.drucker)}</td>`}<td class="teil">${esc(e.name)}${e.status === 'abgebrochen' ? ' ✕' : ''}${e.nachgetragen ? '*' : ''}${e.quelle ? ' †' : ''}</td>
          <td class="r">${da(e.min) ? `${Math.floor(e.min / 60)}:${p2(e.min % 60)}` : '–'}</td><td class="r">${da(e.g) ? `${Math.round(e.g)} g` : '–'}</td>
          <td class="r">${da(e.strom) ? eur(e.strom) : '–'}</td><td class="r">${da(e.filament) ? s + eur(e.filament) : '–'}</td><td class="r"><b>${da(e.gesamt) ? s + eur(e.gesamt) : '–'}</b></td></tr>`;
      }).join('')}</tbody></table></div>`;
      if (liste.length > this._c.anzahl) o += `<button data-a="alle" class="alle">${this._alle ? 'Weniger anzeigen' : `Alle ${liste.length} anzeigen`}</button>`;
    } else if (!anz) o += '<div class="leer">Keine Drucke in diesem Zeitraum.</div>';
    if (fehlen && ar.laden) o += '<div class="klein">Ältere Drucke werden geladen …</div>';
    else if (fehlen && ar.fehler) o += `<div class="klein">Druckarchiv nicht erreichbar, ${fehlen} ältere Drucke fehlen in der Liste.</div>`;
    else if (fehlen) o += `<div class="klein">${fehlen} ${fehlen === 1 ? 'Druck' : 'Drucke'} nur als Summe: aus der Zeit vor dem Archiv, Einzelheiten nicht mehr vorhanden.</div>`;
    if (liste.some((e) => e.quelle)) o += '<div class="klein">† nachgetragen aus Bambuddy oder FilaBridge, Kosten teils unbekannt (–)</div>';
    if (liste.some((e) => e.status === 'abgebrochen')) o += '<div class="klein">✕ abgebrochen</div>';
    if (liste.some((e) => e.nachgetragen)) o += '<div class="klein">* nachgetragen, Filament mit 6 €/kg geschätzt</div>';
    if (zc()) o += `<div class="klein">≈ enthält Schätzwerte: Filament mit ${Math.round(Number(h.states[SCHAETZ]?.state) || 15)} € pro 1-kg-Spule gerechnet, wenn die Spule in FilaMan keinen Preis hat oder keinem Slot zugeordnet ist</div>`;

    // Fokus der Pfeile über das Neuzeichnen retten
    const f = this.shadowRoot.activeElement?.dataset?.a;
    this.shadowRoot.innerHTML = `<style>
      ha-card{padding:16px;line-height:1.5;color:var(--primary-text-color)}
      .nav{display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px;margin-bottom:12px}
      button{font:inherit;color:inherit;background:none;border:1px solid var(--divider-color);border-radius:var(--ha-card-border-radius,8px);min-height:40px;padding:0 14px;cursor:pointer}
      button:hover:not(:disabled){background:var(--secondary-background-color)}
      button:focus-visible{outline:2px solid var(--accent-color);outline-offset:1px}
      button:disabled{opacity:.3;cursor:default}
      .modi{display:flex}.modi button+button{border-left:0}
      .modi button{border-radius:0}
      .modi button[aria-pressed=true]{background:var(--primary-color);color:var(--card-background-color,#111);font-weight:600}
      .blatt{display:flex;align-items:center;gap:6px}.blatt button{padding:0 8px;display:grid;place-items:center}
      .titel{min-width:140px;text-align:center;font-weight:600}
      .summe{font-size:1.5em;font-weight:700;margin-bottom:4px}
      ul{margin:8px 0;padding-left:24px}
      .klein{font-size:.85em;color:var(--secondary-text-color);margin-top:4px}
      .leer{margin-top:12px;font-style:italic}
      .scroll{overflow-x:auto;margin-top:12px}
      table{border-collapse:collapse}
      th,td{border:1px solid var(--divider-color);padding:4px 8px;text-align:left}
      .r{text-align:right;white-space:nowrap}.n{white-space:nowrap}.teil{min-width:130px;overflow-wrap:anywhere}
      .alle{margin-top:10px}
    </style><ha-card>${o}</ha-card>`;
    if (f) this.shadowRoot.querySelector(`button[data-a="${f}"]:not(:disabled)`)?.focus();
  }
}
if (!customElements.get('druckkosten-card')) customElements.define('druckkosten-card', DruckkostenCard);
