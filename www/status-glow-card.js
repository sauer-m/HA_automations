// status-glow-card v5 – unsichtbare Karte, die der vorherigen sichtbaren Karte in der Section
// einen leuchtenden Rand je nach Gerätestatus gibt. Quelle: Smarthome\dashboards\status-glow-card.js
//
// type: custom:status-glow-card
// entity: sensor.prusa_xl              # Druckstatus
// power: switch.prusa_xl_keller         # optional: Steckdose aus => off
// skip: [picture-entity, picture]       # optional: diese Kartentypen beim Rückwärtssuchen überspringen
// running / error / off: [...]          # optional: eigene Zustandslisten
// colors: {off, idle, running, error}   # optional
// picture: true                        # optional: auch das vorherige Bild (picture/picture-elements) einfärben,
//                                       #   Rand wie die Karte, Bild je Status entsättigt (off grau+dunkel, idle leicht)
// v4 (14.12.2026, Mockup Variante B):
// bett: input_boolean.druckbett_frei_x   # optional: Bett frei und kein Druck/Fehler => frei (grün), auch wenn aus
//                                       #   idle mit belegtem Bett => belegt (Stahlgrau)
// progress: sensor.x_fortschritt         # optional: beim Druck Fortschrittsring oben rechts im Bild
// Druck: dickerer Rand (3 px) + stärkeres Leuchten.
// v5 (14.12.2026): Bett belegt = gelb, wenn der Drucker aus ist, rot, wenn er an ist (colors.belegt_aus/belegt_an).
const DEF_RUNNING = ['printing', 'busy', 'paused', 'prepare', 'running', 'pause', 'slicing', 'init'];
const DEF_ERROR = ['error', 'attention', 'failed'];
const DEF_OFF = ['unavailable', 'unknown', 'offline', 'off', ''];
const DEF_COLORS = { off: '#9e9e9e', idle: '#43a047', running: '#fdd835', error: '#e53935', frei: '#3ddc84', belegt_aus: '#ffd400', belegt_an: '#ff4d6d' };

class StatusGlowCard extends HTMLElement {
  setConfig(c) {
    if (!c || !c.entity) throw new Error('status-glow-card: entity fehlt');
    this._c = c;
    this._apply();
  }
  set hass(h) {
    this._h = h;
    this._apply();
    clearTimeout(this._tm);
    this._tm = setTimeout(() => this._apply(), 150); // nach Sichtbarkeitswechsel der Nachbarkarten
  }
  connectedCallback() {
    [0, 300, 1000].forEach((t) => setTimeout(() => this._apply(), t));
  }
  disconnectedCallback() { this._clear(); }
  getCardSize() { return 0; }
  getGridOptions() { return { columns: 'full', rows: 'auto', min_rows: 0 }; }

  _status() {
    const h = this._h, c = this._c;
    if (!h || !c) return null;
    const s = this._roh();
    this._aus = s === 'off';
    if (!c.bett || s === 'running' || s === 'error') return s;
    // gleiche Regel wie der Statustext im Dashboard: Bett frei => frei, auch ausgeschaltet
    const b = h.states[c.bett];
    if (b && b.state === 'on') return 'frei';
    return 'belegt';
  }
  _roh() {
    const h = this._h, c = this._c;
    if (c.power) {
      const p = h.states[c.power];
      if (!p || p.state !== 'on') return 'off';
    }
    const st = h.states[c.entity] ? h.states[c.entity].state : 'unavailable';
    if ((c.off || DEF_OFF).includes(st)) return 'off';
    if ((c.error || DEF_ERROR).includes(st)) return 'error';
    if ((c.running || DEF_RUNNING).includes(st)) return 'running';
    return 'idle';
  }

  _chain() {
    const chain = [];
    let n = this;
    for (let i = 0; i < 40 && n; i++) {
      n = n.parentElement || (n.getRootNode && n.getRootNode().host) || null;
      if (n) chain.push(n);
    }
    return chain;
  }

  _findTarget(wrap) {
    const skip = (this._c.skip || []).map((s) => 'HUI-' + s.toUpperCase() + '-CARD');
    let w = wrap.previousElementSibling;
    for (let i = 0; i < 30 && w; i++, w = w.previousElementSibling) {
      if (w.classList.contains('hidden') || w.style.display === 'none') continue;
      const hc = w.querySelector('hui-card');
      const card = hc && hc.firstElementChild;
      if (!card || hc.hidden || hc.style.display === 'none') continue;
      if (card.tagName === 'STATUS-GLOW-CARD' || skip.includes(card.tagName)) continue;
      return (card.shadowRoot && card.shadowRoot.querySelector('ha-card')) || card;
    }
    return null;
  }

  _findPicture(wrap) {
    const types = ['HUI-PICTURE-CARD', 'HUI-PICTURE-ELEMENTS-CARD', 'HUI-PICTURE-ENTITY-CARD'];
    let w = wrap.previousElementSibling;
    for (let i = 0; i < 30 && w; i++, w = w.previousElementSibling) {
      if (w.classList.contains('hidden') || w.style.display === 'none') continue;
      const hc = w.querySelector('hui-card');
      const card = hc && hc.firstElementChild;
      if (!card || hc.hidden || hc.style.display === 'none') continue;
      if (types.includes(card.tagName)) return (card.shadowRoot && card.shadowRoot.querySelector('ha-card')) || card;
    }
    return null;
  }

  _glow(t, s, col) {
    t.style.transition = 'box-shadow .6s ease';
    t.style.boxShadow = s === 'running'
      ? `0 0 0 3px ${col}, 0 0 26px 6px ${col}aa`
      : s === 'error' ? `0 0 0 2px ${col}, 0 0 18px 4px ${col}99`
      : s === 'frei' ? `0 0 0 2px ${col}${this._aus ? 'aa' : ''}, 0 0 14px 3px ${col}${this._aus ? '33' : '66'}`
      : `0 0 0 2px ${col}${s === 'off' ? '66' : 'cc'}, 0 0 12px 2px ${col}${s === 'off' ? '22' : '55'}`;
  }

  // Fortschrittsring (Variante B) oben rechts im Bild, nur beim Druck
  _ring(pic, s, col) {
    let r = pic.querySelector(':scope > .sg-ring');
    const v = this._c.progress && this._h.states[this._c.progress] ? parseFloat(this._h.states[this._c.progress].state) : NaN;
    if (s !== 'running' || !isFinite(v)) { if (r) r.remove(); return; }
    if (!r) {
      r = document.createElement('div'); r.className = 'sg-ring';
      Object.assign(r.style, { position: 'absolute', right: '10px', top: '10px', width: '64px', height: '64px', zIndex: 2, pointerEvents: 'none',
        background: 'rgba(17,19,21,.62)', borderRadius: '50%' });
      if (getComputedStyle(pic).position === 'static') pic.style.position = 'relative';
      pic.appendChild(r);
    }
    const p = Math.max(0, Math.min(100, v)), L = 2 * Math.PI * 26;
    r.innerHTML = `<svg viewBox="0 0 64 64" width="64" height="64"><circle cx="32" cy="32" r="26" fill="none" stroke="${col}33" stroke-width="6"/>
      <circle cx="32" cy="32" r="26" fill="none" stroke="${col}" stroke-width="6" stroke-dasharray="${(L * p / 100).toFixed(1)} ${L.toFixed(1)}" transform="rotate(-90 32 32)" style="filter:drop-shadow(0 0 4px ${col})"/>
      <text x="32" y="37" text-anchor="middle" font-size="14" font-family="'Share Tech Mono',monospace" fill="${col}">${Math.round(p)}%</text></svg>`;
  }

  _apply() {
    const s = this._status();
    if (!s) return;
    const chain = this._chain();
    const edit = chain.some((e) => /EDIT-MODE|CARD-OPTIONS|PREVIEW|DIALOG/.test(e.tagName));
    const hc = chain.find((e) => e.tagName === 'HUI-CARD');
    const wrap = hc && hc.parentElement;
    this.style.display = edit ? 'block' : 'none';
    if (edit) this.innerHTML = `<div style="padding:4px 8px;font-size:12px;opacity:.6">Status-Glow: ${s}</div>`;
    if (!hc || !wrap) return;
    if (!edit) { hc.style.display = 'none'; if (wrap.childElementCount === 1) wrap.style.display = 'none'; }
    const t = this._findTarget(wrap);
    const pic = this._c.picture ? this._findPicture(wrap) : null;
    if (t !== this._target || pic !== this._pic) this._clear();
    const col = Object.assign({}, DEF_COLORS, this._c.colors || {})[s === 'belegt' ? (this._aus ? 'belegt_aus' : 'belegt_an') : s];
    if (t) { this._target = t; this._glow(t, s, col); }
    if (pic) {
      this._pic = pic;
      this._glow(pic, s, col);
      this._ring(pic, s, col);
      const f = s === 'frei' ? (this._aus ? 'grayscale(.6) brightness(.75)' : 'none')
        : { off: 'grayscale(1) brightness(.55)', idle: 'grayscale(.7) brightness(.85)', belegt: this._aus ? 'grayscale(.6) brightness(.75)' : 'none', running: 'none', error: 'none' }[s];
      pic.querySelectorAll('img, hui-image').forEach((i) => { i.style.transition = 'filter .6s ease'; i.style.filter = f; });
    }
  }

  _clear() {
    if (this._target) { this._target.style.boxShadow = ''; this._target = null; }
    if (this._pic) {
      this._pic.style.boxShadow = '';
      this._pic.querySelectorAll('img, hui-image').forEach((i) => { i.style.filter = ''; });
      const r = this._pic.querySelector(':scope > .sg-ring'); if (r) r.remove();
      this._pic = null;
    }
  }
}
if (!customElements.get('status-glow-card')) customElements.define('status-glow-card', StatusGlowCard);
window.customCards = window.customCards || [];
window.customCards.push({ type: 'status-glow-card', name: 'Status-Glow', description: 'Leuchtender Rand um die vorherige Karte je nach Gerätestatus' });
