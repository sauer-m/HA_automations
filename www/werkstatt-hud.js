// werkstatt-hud: Cyberpunk-HUD-Karten für die Werkstatt (06.12.2026)
//   custom:drucker-power-card   Strom-Knöpfe der drei Drucker (Hazard-Stripes, Sperre bei Druck/Trocknung)
//   custom:ams-trocknung-card   Feuchte und Trocknung der vier AMS am H2C
// Schalten läuft über script.drucker_steckdose_schalten bzw. script.ams_trocknung_starten/_stoppen.
// 09.12.2026: Trockner-Hinweise je Drucker (extras: Sunlu am Prusa, AMS Heater + Elegoo H1 am A1),
//   H2C-Sperre nennt das trocknende AMS; Auto-Aus gilt jetzt auch für den Prusa XL.
//   Sunlu S4 läuft dauerhaft: 40 min ohne Heizen = roter Störungshinweis am Prusa-Knopf.
// 14.12.2026: Auto-Aus-Chip grün, wenn an. Knopf „Druckbett freigeben“ unter jedem Strom-Knopf
//   (input_boolean.druckbett_frei_<key>, script.druckbett_freigeben, Package druckbett.yaml).
//   custom:druckbett-card {drucker: prusa_xl|a1_mini|h2c} für die Detailseiten, Abfrage mit Kamera-Link.
// 14.12.2026 (Variante B, 2. Runde): Strom-Knopf zeigt nur den Schaltzustand: aus = grau (dunkel,
//   dünner Rand), an = hell/weiß (LED an), Druck = gelb „DRUCKT“, Sperre durch Trocknung/Heizen = rot.
//   Bett-Zustand zeigt der Bett-Knopf: frei grün, belegt gelb (Drucker aus) bzw. rot (Drucker an).
//   Die Abfrage hat auf Haupt- und Detailseite den Kamera-Link.
//   Abfrage ist seit 14.12. (4. Runde) ein eigenes Element <werkstatt-bett-dialog> am body, mit Schritten:
//   Abräumen auch bei ausgeschaltetem A1 (Sicherheitsabfrage, Einschalten, Warten bis bereit + Kamera da),
//   Abräumen mit Livebild (MJPEG camera_proxy_stream), Abschluss „Bett ist frei · freigeben“ / „Nochmal abräumen“.
//   A1 mini: in der Abfrage zusätzlich „Platte automatisch abräumen“ (script.a1_mini_druckplatte_abraeumen) als
//   eigener Bestätigungsschritt mit Warnung bei warmem Bett (≥ 30 °C). Abräumen gibt das Bett NICHT frei.
const AKTIV = ['printing', 'busy', 'paused', 'prepare', 'running', 'pause', 'slicing', 'init', 'attention'];
const ST_DE = { printing: 'druckt', running: 'druckt', prepare: 'bereitet vor', slicing: 'slict', pause: 'pausiert', paused: 'pausiert', busy: 'beschäftigt', attention: 'Achtung', init: 'startet', idle: 'bereit', finish: 'fertig', finished: 'fertig', failed: 'Fehler', stopped: 'gestoppt', ready: 'bereit', unavailable: 'offline', unknown: 'offline', offline: 'offline' };
const H2C = 'buro_h2c_31b8bp611801347';
const DRUCKER = [
  { key: 'prusa_xl', cam: 'camera.tapo_c200c_prusa_xl_hd_stream', name: 'Prusa XL', ort: 'Werkstatt', switch: 'switch.prusa_xl_keller', status: 'sensor.prusa_xl', power: 'sensor.prusa_xl_keller_leistung', max_watt: 60, progress: 'sensor.prusa_xl_fortschritt',
    // Sunlu FilaDryer S4 läuft dauerhaft (hält ~25 % rF); 40 min ohne Heizen = Störung. Keine Sperre.
    extras: [{ name: 'Sunlu S4', an: 'binary_sensor.sunlu_trockner_lauft', power: 'sensor.sunlu_trockner_leistung', text: 'hält trocken',
               stoerung: 'binary_sensor.sunlu_trockner_storung', nachlauf_min: 40, messung: 'sensor.werkstatt_peripherie_leistung' }] },
  { key: 'a1_mini', cam: 'camera.a1mini_0309da442500462_kamera', abraeumen: 'script.a1_mini_druckplatte_abraeumen', bett_temp: 'sensor.a1mini_0309da442500462_druckbetttemperatur', name: 'Bambu Lab A1 mini', ort: 'Büro', switch: 'switch.buro_bambu_lab_a1_mini', status: 'sensor.a1mini_0309da442500462_druckstatus', power: 'sensor.buro_bambu_lab_a1_mini_leistung', max_watt: 30, progress: 'sensor.a1mini_0309da442500462_druckfortschritt',
    extras: [{ name: 'Sunlu AMS Heater', an: 'binary_sensor.ams_heater_trocknet', power: 'sensor.buro_ams_heater_leistung', text: 'trocknet' },
             { name: 'Elegoo H1', an: 'binary_sensor.elegoo_h1_ht_trocknet', power: 'sensor.buro_elegoo_h1_ht_leistung', text: 'trocknet' }] },
  { key: 'h2c', cam: `camera.${H2C}_kamera`, name: 'Bambu Lab H2C', ort: 'Büro · 4 AMS', switch: 'switch.buro_bambu_lab_h2c', status: `sensor.${H2C}_druckstatus`, power: 'sensor.buro_bambu_lab_h2c_leistung', max_watt: 60,
    trocknung: ['binary_sensor.h2c_ams_trocknet'], zubehoer: ['switch.buro_ams_2_pro_01', 'switch.buro_ams_2_pro_02', 'switch.buro_ams_ht'], progress: `sensor.${H2C}_druckfortschritt`,
    trockner: [{ name: 'AMS 1', an: `binary_sensor.${H2C}_ams_1_trocknen` }, { name: 'AMS 2', an: `binary_sensor.${H2C}_ams_2_trocknen` },
               { name: 'AMS 3', an: 'binary_sensor.h2c_31b8bp611801347_ams_3_trocknen' }, { name: 'AMS HT', an: 'binary_sensor.h2c_31b8bp611801347_ams_128_trocknen' }] },
];
const AMS = [
  { key: '1', name: 'AMS 1', typ: 'AMS 2 Pro · Strom vom H2C', p: `${H2C}_ams_1` },
  { key: '2', name: 'AMS 2', typ: 'AMS 2 Pro', p: `${H2C}_ams_2` },
  { key: '3', name: 'AMS 3', typ: 'AMS 2 Pro', p: 'h2c_31b8bp611801347_ams_3' },
  { key: 'ht', name: 'AMS HT', typ: 'AMS HT', p: 'h2c_31b8bp611801347_ams_128', feucht: 'binary_sensor.ams_ht_zu_feucht' },
].map((a) => ({ ...a, hum: `sensor.${a.p}_luftfeuchtigkeit`, temp: `sensor.${a.p}_temperatur`, dry: `binary_sensor.${a.p}_trocknen`, rest: `sensor.${a.p}_verbleibende_trocknungszeit`, dtemp: `sensor.${a.p}_trocknungstemperatur`, feucht: a.feucht || `binary_sensor.ams_${a.key}_zu_feucht` }));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function fonts() {
  if (document.getElementById('hud-fonts')) return;
  const l = document.createElement('link');
  l.id = 'hud-fonts'; l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=Rajdhani:wght@500;600;700&family=Share+Tech+Mono&display=swap';
  document.head.appendChild(l);
}
fonts(); // früh laden: das Theme „Werkstatt HUD“ nutzt die Schriften auf allen Werkstatt-Ansichten

const HUD_CSS = `
:host{--g:#3ddc84;--g2:rgba(61,220,132,.14);--y:#ffd400;--y2:rgba(255,212,0,.16);--c:#a9b8c4;--c2:rgba(169,184,196,.14);--r:#ff4d6d;--bg:rgba(22,25,28,.92);--ink:#e6eaee;--dim:#8c979f;--fh:'Rajdhani',var(--ha-font-family-body,system-ui),sans-serif;--fm:'Share Tech Mono',ui-monospace,monospace;display:block}
*{box-sizing:border-box}
.hud{position:relative;padding:14px 16px 16px;background:var(--bg);color:var(--ink);font-family:var(--fh);clip-path:polygon(0 0,calc(100% - 18px) 0,100% 18px,100% 100%,18px 100%,0 calc(100% - 18px));border-radius:0}
.hud::before{content:'';position:absolute;inset:0;pointer-events:none;background:linear-gradient(var(--c),var(--c)) 0 0/34px 2px no-repeat,linear-gradient(var(--c),var(--c)) 0 0/2px 22px no-repeat,linear-gradient(var(--c),var(--c)) 100% 100%/34px 2px no-repeat,linear-gradient(var(--c),var(--c)) 100% 100%/2px 22px no-repeat,repeating-linear-gradient(0deg,rgba(255,255,255,.025) 0 1px,transparent 1px 3px);opacity:.9}
.hd{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
.tt{font-size:15px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:var(--c)}
.tt small{color:var(--dim);font-weight:500;letter-spacing:.12em;margin-left:8px}
.chip{appearance:none;border:1px solid var(--c);background:var(--c2);color:var(--c);font:600 12px/1 var(--fh);letter-spacing:.14em;text-transform:uppercase;padding:6px 10px;cursor:pointer;clip-path:polygon(6px 0,100% 0,100% calc(100% - 6px),calc(100% - 6px) 100%,0 100%,0 6px)}
.chip.off{border-color:var(--dim);color:var(--dim);background:transparent}
.chip.ok{border-color:var(--g);color:var(--g);background:var(--g2);text-shadow:0 0 8px rgba(61,220,132,.45)}
/* Druckbett-Knopf + Sicherheitsabfrage (Strom-Karte und druckbett-card) */
.bett{position:relative;appearance:none;border:0;width:100%;display:flex;align-items:center;gap:10px;padding:9px 14px;font:700 14px/1.1 var(--fh);letter-spacing:.16em;text-transform:uppercase;text-align:left;cursor:pointer;
  color:#111;background:repeating-linear-gradient(-45deg,var(--y) 0 12px,#e6bf00 12px 24px);clip-path:polygon(10px 0,100% 0,100% calc(100% - 10px),calc(100% - 10px) 100%,0 100%,0 10px)}
.bett svg{flex:none}.bett small{margin-left:auto;font:400 11px/1 var(--fm);letter-spacing:.06em;opacity:.8}
.bett.rot{color:#fff;background:repeating-linear-gradient(-45deg,var(--r) 0 12px,#d93a57 12px 24px)}
.bett.frei{cursor:default;color:var(--g);background:var(--g2);box-shadow:inset 0 0 0 1px var(--g)}
.bett.sperre{cursor:not-allowed;color:var(--dim);background:rgba(169,184,196,.06);box-shadow:inset 0 0 0 1px rgba(169,184,196,.3)}
.bett.busy{filter:saturate(.4);cursor:progress}
.dlg{position:fixed;inset:0;z-index:9;display:grid;place-items:center;background:rgba(0,0,0,.62);padding:16px}
.dlg .box{position:relative;width:min(420px,100%);padding:18px 20px 20px;background:#16191c;color:var(--ink);font-family:var(--fh);box-shadow:inset 0 0 0 2px var(--y),0 0 40px rgba(255,212,0,.18);clip-path:polygon(0 0,calc(100% - 18px) 0,100% 18px,100% 100%,18px 100%,0 calc(100% - 18px))}
.dlg h3{margin:0 0 6px;font-size:20px;letter-spacing:.14em;text-transform:uppercase;color:var(--y)}
.dlg p{margin:0 0 14px;font-size:15px;line-height:1.35;color:var(--ink)}
.dlg .cam{display:inline-flex;align-items:center;gap:6px;margin:0 0 16px;color:var(--c);font:600 14px/1 var(--fh);letter-spacing:.12em;text-transform:uppercase;text-decoration:underline;cursor:pointer;background:none;border:0;padding:0}
.dlg .bt{display:flex;gap:10px;justify-content:flex-end}
.dlg .bt button{appearance:none;border:1px solid var(--c);background:transparent;color:var(--c);font:700 14px/1 var(--fh);letter-spacing:.16em;text-transform:uppercase;padding:10px 14px;cursor:pointer;clip-path:polygon(8px 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%,0 8px)}
.dlg .bt .go{border-color:var(--g);background:var(--g);color:#0d1a12}
.dlg .bt .gelb{border-color:var(--y);background:var(--y);color:#111}
.dlg .bt .rot{border-color:var(--r);background:var(--r);color:#fff}
.dlg .box.warn{box-shadow:inset 0 0 0 2px var(--r),0 0 40px rgba(255,77,109,.2)}.dlg .box.warn h3{color:var(--r)}
.mono{font-family:var(--fm)}
`;

// Druckbett: Zustand, Knopf und Abfrage. card braucht _h, _s(), _bmsg, _bbusy, _render().
const BETT_IC = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17h18M5 17l2-6h10l2 6"/><path d="M9 7l2 2 4-4"/></svg>';
function bettInfo(card, d) {
  const e = `input_boolean.druckbett_frei_${d.key}`;
  const st = card._s(d.status), druckt = AKTIV.includes(st);
  return { e, frei: card._s(e) === 'on', druckt };
}
function bettBtn(card, d, i) {
  const b = bettInfo(card, d), busy = card._bbusy[i], msg = card._bmsg[i];
  if (busy) return `<button class="bett busy" data-b="${i}" aria-disabled="true">${BETT_IC}Gebe frei …</button>`;
  if (b.druckt) return `<button class="bett sperre" data-b="${i}" aria-disabled="true" title="Während des Drucks nicht freigebbar">${BETT_IC}Druckbett · Druck läuft</button>`;
  if (b.frei) return `<button class="bett frei" data-b="${i}" aria-disabled="true" title="Nach dem nächsten Druck wieder bestätigen">${BETT_IC}Druckbett frei${msg ? `<small>${esc(msg)}</small>` : ''}</button>`;
  const an = card._s(d.switch) === 'on';
  return `<button class="bett${an ? ' rot' : ''}" data-b="${i}" title="${esc(d.name)}: bestätigen, dass das Druckbett leer ist">${BETT_IC}Druckbett freigeben${msg ? `<small>${esc(msg)}</small>` : ''}</button>`;
}
// Abfrage als eigenes Element am <body>: überlebt das Neuzeichnen der Karten, das Livebild läuft ruhig weiter.
// Schritte: frage → (ein → hoch) → abr → laeuft. Abschluss im Schritt laeuft: „Bett ist frei · freigeben“,
// „Nochmal abräumen“ oder „Schließen“ (Bett bleibt belegt).
let DLG = null;
function bettBind(card, d, i) {
  card.shadowRoot.querySelectorAll(`.bett[data-b="${i}"]`).forEach((b) => b.addEventListener('click', () => {
    if (b.getAttribute('aria-disabled')) return;
    if (DLG) DLG.remove();
    DLG = document.createElement('werkstatt-bett-dialog');
    DLG.setup(card, d, i);
    document.body.appendChild(DLG);
  }));
}
async function bettFreigeben(card, d, i) {
  card._bbusy[i] = true; card._bmsg[i] = null; card._sig = null; card._render();
  try { await card._h.callService('script', 'druckbett_freigeben', { drucker: d.key }); }
  catch (e) { card._bmsg[i] = String((e && e.message) || e).replace(/^.*?:\s*/, '').slice(0, 70); }
  card._bbusy[i] = false; card._sig = null; card.hass = card._h;
}
const IC_CAM = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M3 7h12v10H3zM15 10l6-3v10l-6-3"/></svg>';
const IC_BESEN = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M14 4l6 6M4 20l9-9M11 13l-5 5M13 11l2 2"/></svg>';
const BEREIT = ['finish', 'idle', 'failed'];

class BettDialog extends HTMLElement {
  setup(card, d, i) { this._card = card; this._d = d; this._i = i; this._step = 'frage'; this._msg = null; this.attachShadow({ mode: 'open' }); }
  connectedCallback() {
    this.shadowRoot.innerHTML = `<style>${HUD_CSS}${this._css()}</style>
      <div class="dlg" id="dlg"><div class="box" id="box" role="dialog" aria-modal="true"><h3 id="t"></h3><div id="live"></div><div id="body"></div></div></div>`;
    this.shadowRoot.getElementById('dlg').addEventListener('click', (ev) => { if (ev.target.id === 'dlg' && this._step !== 'laeuft') this.remove(); });
    this._esc = (e) => { if (e.key === 'Escape' && this._step !== 'laeuft') this.remove(); };
    window.addEventListener('keydown', this._esc);
    this._tick = setInterval(() => this._update(), 1000);
    this._render();
  }
  disconnectedCallback() { clearInterval(this._tick); window.removeEventListener('keydown', this._esc); if (DLG === this) DLG = null; }
  get _h() { return this._card._h; }
  _s(e) { const x = e && this._h.states[e]; return x ? x.state : 'unavailable'; }
  _go(step, msg) { this._step = step; this._msg = msg || null; this._render(); }
  _info(t) { const e = this.shadowRoot.getElementById('info'); if (e) e.textContent = t; }
  _temp() { const t = this._d.bett_temp ? parseFloat(this._s(this._d.bett_temp)) : NaN; return isFinite(t) ? t : null; }
  // Livebild: MJPEG über HAs Kamera-Proxy, einmal angelegt und über die Schritte hinweg behalten.
  _live(an) {
    const box = this.shadowRoot.getElementById('live');
    if (!an) { box.innerHTML = ''; return; }
    if (box.firstChild) return;
    const st = this._h.states[this._d.cam], tok = st && st.attributes.access_token;
    if (!tok) { box.innerHTML = '<div class="nolive mono">Kamera noch nicht verfügbar</div>'; return; }
    box.innerHTML = `<img class="live" alt="Livebild ${esc(this._d.name)}" src="/api/camera_proxy_stream/${this._d.cam}?token=${tok}">`;
  }
  _update() {
    const d = this._d, st = this._s(d.status);
    const sek = Math.round((Date.now() - (this._t0 || Date.now())) / 1000), mmss = `${Math.floor(sek / 60)}:${String(sek % 60).padStart(2, '0')}`;
    if (this._step === 'hoch') {
      const an = this._s(d.switch) === 'on', cam = this._s(d.cam);
      if (an && BEREIT.includes(st) && !['unavailable', 'unknown'].includes(cam)) { this._go('abr'); return; }
      if (sek > 240) { this._go('frage', `${d.name} meldet sich nach 4 min nicht. Bitte am Drucker prüfen.`); return; }
      this._info(`Fährt hoch … ${mmss} · Status: ${ST_DE[st] || st}`);
    }
    if (this._step === 'laeuft') {
      const fertig = sek > 8 && this._s(d.abraeumen) === 'off';
      this._info(fertig ? `Abräumen fertig nach ${mmss} · Platte im Livebild prüfen` : `Räumt ab seit ${mmss} · Status: ${ST_DE[st] || st}`);
      const i = this.shadowRoot.getElementById('info'); if (i) i.style.color = fertig ? 'var(--g)' : '';
    }
  }
  _render() {
    const d = this._d, r = this.shadowRoot, s = this._step, card = this._card;
    const an = this._s(d.switch) === 'on', st = this._s(d.status), druckt = AKTIV.includes(st);
    const temp = this._temp(), warm = temp != null && temp >= 30;
    const box = r.getElementById('box'), body = r.getElementById('body');
    box.className = 'box' + (['abr', 'laeuft'].includes(s) ? ' breit' : '') + (s === 'abr' && warm ? ' warn' : '');
    const msg = this._msg ? `<p class="msg mono">${esc(this._msg)}</p>` : '';
    let t = '', html = '';
    if (s === 'frage') {
      t = 'Druckbett freigeben';
      const kannAbr = d.abraeumen && !druckt && (!an || BEREIT.includes(st));
      html = `<p>Ist das Druckbett von <b>${esc(d.name)}</b> wirklich frei? Teile, Reste und Fremdkörper entfernt? Danach darf der nächste Druck starten${d.key === 'prusa_xl' ? '' : ' (Bambuddy-Warteschlange)'}.</p>
        ${d.cam ? `<button class="lnk" id="cam">${IC_CAM}Kamerastream ansehen</button>` : ''}
        ${kannAbr ? `<button class="lnk" id="abrl">${IC_BESEN}Platte automatisch abräumen${!an ? ' · schaltet ein' : warm ? ` · Bett ${Math.round(temp)} °C` : ''}</button>` : ''}
        ${msg}<div class="bt"><button id="nein">Abbrechen</button><button class="go" id="ja">Freigeben</button></div>`;
    } else if (s === 'ein') {
      t = 'Drucker einschalten';
      html = `<p>Zum Abräumen muss der <b>${esc(d.name)}</b> eingeschaltet werden. Er fährt dann hoch (etwa 1–2 min); danach kommt die Abräum-Abfrage mit Livebild.</p>
        <p class="klein">Ohne Druck schaltet Auto-Aus ihn 30 min später wieder ab.</p>
        ${msg}<div class="bt"><button id="zur">Zurück</button><button class="gelb" id="einsch">Einschalten</button></div>`;
    } else if (s === 'hoch') {
      t = 'Fährt hoch';
      html = `<p class="info mono" id="info">Schalte ein …</p>${msg}<div class="bt"><button id="nein">Abbrechen</button></div>`;
    } else if (s === 'abr') {
      t = 'Platte abräumen';
      html = `<p>${warm ? `<b>Achtung: Das Bett hat noch ${Math.round(temp)} °C.</b> Teile haften evtl. noch fest, das Abräumen kann Platte, Schild oder Teile beschädigen. ` : ''}Der ${esc(d.name)} referenziert und schiebt alle Teile von der Platte. Nichts in den Bauraum greifen. Du kannst im Livebild zusehen.</p>
        ${msg}<div class="bt"><button id="zur">Zurück</button><button class="${warm ? 'rot' : 'gelb'}" id="abr">${warm ? 'Trotzdem abräumen' : 'Abräumen'}</button></div>`;
    } else if (s === 'laeuft') {
      t = 'Räumt ab';
      html = `<p class="info mono" id="info">Startet …</p>
        <p>Sieh im Livebild zu. Ist die Platte leer, gib das Bett direkt hier frei. Liegt noch etwas, räum noch einmal ab.</p>
        ${msg}<div class="bt"><button id="nein">Schließen</button><button class="gelbr" id="nochmal">Nochmal abräumen</button><button class="go" id="ja">Bett ist frei · freigeben</button></div>`;
    }
    r.getElementById('t').textContent = t;
    body.innerHTML = html;
    this._live(['abr', 'laeuft'].includes(s));
    const on = (id, f) => { const e = r.getElementById(id); if (e) e.addEventListener('click', f); };
    on('nein', () => this.remove());
    on('zur', () => this._go('frage'));
    on('cam', () => card.dispatchEvent(new CustomEvent('hass-more-info', { detail: { entityId: d.cam }, bubbles: true, composed: true })));
    on('abrl', () => this._go(this._s(d.switch) === 'on' ? 'abr' : 'ein'));
    on('ja', () => { this.remove(); bettFreigeben(card, d, this._i); });
    on('einsch', async () => {
      this._t0 = Date.now(); this._go('hoch');
      try { await this._h.callService('script', 'drucker_steckdose_schalten', { steckdose: d.switch, status: d.status, leistung: d.power, max_watt: d.max_watt || 60, aktion: 'an' }); }
      catch (e) { this._go('ein', String((e && e.message) || e).slice(0, 80)); }
    });
    const abr = async () => {
      this._t0 = Date.now(); this._go('laeuft');
      try { await this._h.callService('script', 'turn_on', { entity_id: d.abraeumen }); }
      catch (e) { this._go('laeuft', String((e && e.message) || e).slice(0, 80)); }
    };
    on('abr', abr); on('nochmal', abr);
    this._update();
  }
  _css() {
    return `:host{position:fixed;inset:0;z-index:1000}
.box.breit{width:min(620px,100%)}
#live:empty{display:none}
.live{display:block;width:100%;aspect-ratio:14/9;object-fit:cover;background:#000;margin:0 0 14px;clip-path:polygon(0 0,calc(100% - 12px) 0,100% 12px,100% 100%,12px 100%,0 calc(100% - 12px))}
.nolive{padding:30px;text-align:center;color:var(--dim);background:#0c0e10;margin:0 0 14px}
.lnk{display:flex;align-items:center;gap:6px;margin:0 0 12px;color:var(--c);font:600 14px/1 var(--fh);letter-spacing:.12em;text-transform:uppercase;text-decoration:underline;cursor:pointer;background:none;border:0;padding:0}
.info{color:var(--y);font-size:14px}
.klein{font-size:13px;color:var(--dim)}
.msg{color:var(--r);font-size:13px}
.dlg .bt{flex-wrap:wrap}
.dlg .bt .gelbr{border-color:var(--y);color:var(--y)}
`;
  }
}
customElements.define('werkstatt-bett-dialog', BettDialog);

class DruckerPowerCard extends HTMLElement {
  setConfig(c) {
    this._c = c || {}; this._arm = {}; this._busy = {}; this._msg = {}; this._bbusy = {}; this._bmsg = {};
    // altes Feld extra (ein Trockner) weiter erlaubt, intern immer extras-Liste
    this._d = ((c && c.drucker) || DRUCKER).map((d) => ({ ...d, extras: d.extras || (d.extra ? [d.extra] : []) }));
  }
  getCardSize() { return 3; }
  getGridOptions() { return { columns: 'full', rows: 'auto' }; }
  connectedCallback() { fonts(); }
  set hass(h) {
    this._h = h;
    if (!this.shadowRoot) { this.attachShadow({ mode: 'open' }); }
    const sig = this._d.map((d) => [d.switch, d.status, `input_boolean.druckbett_frei_${d.key}`, d.power, d.progress, ...(d.trocknung || []), ...(d.trockner || []).map((t) => t.an), ...d.extras.flatMap((x) => [x.an, x.power, x.stoerung, x.messung])].map((e) => (h.states[e] || {}).state).join('|')).join('#') + (h.states['input_boolean.drucker_auto_aus'] || {}).state;
    if (sig !== this._sig) { this._sig = sig; this._render(); }
  }
  _s(e) { const x = this._h.states[e]; return x ? x.state : 'unavailable'; }
  _n(e) { const v = parseFloat(this._s(e)); return isFinite(v) ? v : 0; }
  _info(d) {
    const on = this._s(d.switch) === 'on', st = this._s(d.status), w = this._n(d.power);
    const dry = (d.trocknung || []).some((e) => this._s(e) === 'on');
    const druckt = AKTIV.includes(st);
    let lock = null;
    if (on && druckt) { const p = this._n(d.progress); lock = `${ST_DE[st] || st}${p > 0 ? ' · ' + Math.round(p) + ' %' : ''}`; }
    else if (on && dry) {
      const wer = (d.trockner || []).filter((t) => this._s(t.an) === 'on').map((t) => t.name);
      lock = wer.length ? `${wer.join(' + ')} ${wer.length > 1 ? 'trocknen' : 'trocknet'}` : 'AMS trocknet';
    }
    else if (on && w > (d.max_watt || 60)) lock = `heizt · ${Math.round(w)} W`;
    return { on, st, w, lock, dry, druckt: on && druckt };
  }
  _render() {
    const h = this._h; if (!h || !this.shadowRoot) return;
    const auto = this._s('input_boolean.drucker_auto_aus') === 'on';
    const btn = (d, i) => {
      const x = this._info(d), arm = this._arm[i], busy = this._busy[i];
      const cls = busy ? 'busy' : !x.on ? 'off' : x.druckt ? 'lock run' : x.lock ? 'lock' : arm ? 'arm' : 'on';
      const big = busy ? 'SCHALTET …' : !x.on ? 'EINSCHALTEN' : x.druckt ? 'DRUCKT' : x.lock ? 'GESPERRT' : arm ? 'NOCHMAL TIPPEN' : 'AUSSCHALTEN';
      const sub = this._msg[i] || (!x.on ? 'aus · 0 W' : x.lock ? x.lock : `${ST_DE[x.st] || x.st} · ${Math.round(x.w)} W`);
      const ic = x.lock && x.on && !x.druckt ? '<path d="M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z"/>' : '<path d="M12 3v9M6.3 6.3a8 8 0 1 0 11.4 0"/>';
      return `<div class="col"><button class="pw ${cls}" data-i="${i}" ${x.lock && x.on ? 'aria-disabled="true"' : ''} title="${esc(d.name)}: ${x.on ? (x.lock ? 'Ausschalten gesperrt' : 'zweimal tippen zum Ausschalten') : 'Einschalten'}">
        <span class="stripes"></span><span class="scan"></span>
        <span class="row"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${ic}</svg>
          <span class="nm"><b>${esc(d.name)}</b><i>${esc(d.ort || '')}</i></span><span class="led"></span></span>
        <span class="big">${big}</span><span class="sub mono">${esc(sub)}${this._extra(d)}</span></button>${d.key ? bettBtn(this, d, i) : ''}</div>`;
    };
    this.shadowRoot.innerHTML = `<style>${HUD_CSS}${this._css()}</style>
<div class="hud"><div class="hd"><span class="tt">Drucker · Strom<small>Leerlauf kostet Geld</small></span>
  <button class="chip ${auto ? 'ok' : 'off'}" id="auto" title="30 min nach Druckende ohne Trocknung ausschalten (Prusa XL, A1 mini, H2C)">Auto-Aus 30 min · ${auto ? 'an' : 'aus'}</button></div>
  <div class="grid">${this._d.map(btn).join('')}</div></div>`;
    this._d.forEach((d, i) => d.key && bettBind(this, d, i));
    this.shadowRoot.getElementById('auto').addEventListener('click', () => h.callService('input_boolean', 'toggle', { entity_id: 'input_boolean.drucker_auto_aus' }));
    this.shadowRoot.querySelectorAll('.pw').forEach((b) => b.addEventListener('click', () => this._click(+b.dataset.i)));
  }
  // Trockner-Hinweise unter dem Knopf. Nur Anzeige, sperren nie das Ausschalten.
  // x.stoerung: Trockner, die immer laufen sollen (Sunlu S4) -> roter Hinweis, wenn zu lange kein Heizen.
  _extra(d) {
    return d.extras.map((x) => {
      if (x.messung && ['unavailable', 'unknown'].includes(this._s(x.messung))) {
        return `<span class="xtra err" title="${esc(x.name)}: Leistung der Steckerleiste nicht verfügbar">${esc(x.name)} · keine Messung</span>`;
      }
      if (x.stoerung && this._s(x.stoerung) === 'on') {
        const lc = (this._h.states[x.an] || {}).last_changed;
        const t = lc ? new Date(new Date(lc).getTime() - (x.nachlauf_min || 0) * 60000) : null;
        const p = (n) => String(n).padStart(2, '0');
        const seit = !t ? '' : (Date.now() - t > 20 * 3600000 ? `${p(t.getDate())}.${p(t.getMonth() + 1)}. ` : '') + `${p(t.getHours())}:${p(t.getMinutes())}`;
        return `<span class="xtra err" title="${esc(x.name)} soll dauerhaft laufen, heizt aber seit über ${x.nachlauf_min || 40} min nicht mehr${seit ? ' (letzter Heizimpuls ' + seit + ')' : ''}: Gerät, Stecker und Display prüfen">⚠ ${esc(x.name)} · Störung${seit ? ' · seit ' + seit : ''}</span>`;
      }
      if (this._s(x.an) !== 'on') return '';
      const w = this._n(x.power);
      // Dauertrockner zeigt beim Heizen nur „heizt … W“ (passt in eine Zeile), sonst seinen Text
      const txt = x.stoerung && w > 0 ? `heizt ${Math.round(w)} W` : `${x.text}${w > 0 ? ' · ' + Math.round(w) + ' W' : ''}`;
      return `<span class="xtra" title="${esc(x.name)}: erkannt an der Leistung der Steckdose">${esc(x.name)} · ${esc(txt)}</span>`;
    }).join('');
  }
  async _click(i) {
    const d = this._d[i], x = this._info(d);
    if (this._busy[i] || (x.on && x.lock)) return;
    if (x.on && !this._arm[i]) { this._arm[i] = true; this._render(); clearTimeout(this._t); this._t = setTimeout(() => { this._arm[i] = false; this._render(); }, 4000); return; }
    this._arm[i] = false; this._busy[i] = true; this._msg[i] = null; this._render();
    const data = { steckdose: d.switch, status: d.status, leistung: d.power, max_watt: d.max_watt || 60, aktion: x.on ? 'aus' : 'an' };
    if (d.trocknung) data.trocknung = d.trocknung;
    if (d.zubehoer) data.zubehoer = d.zubehoer;
    try { await this._h.callService('script', 'drucker_steckdose_schalten', data); }
    catch (e) { this._msg[i] = String((e && e.message) || e).replace(/^.*?:\s*/, '').slice(0, 60); }
    setTimeout(() => { this._busy[i] = false; this._sig = null; this.hass = this._h; }, 1500);
  }
  _css() {
    return `
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px}
.col{display:grid;gap:8px;align-content:start}
.pw{position:relative;overflow:hidden;appearance:none;border:0;text-align:left;cursor:pointer;color:var(--ink);font-family:var(--fh);padding:14px 16px 13px;min-height:132px;display:grid;align-content:space-between;gap:6px;
  background:rgba(255,212,0,.06);clip-path:polygon(0 0,calc(100% - 22px) 0,100% 22px,100% 100%,22px 100%,0 calc(100% - 22px));
  box-shadow:inset 0 0 0 2px var(--y),inset 0 0 26px rgba(255,212,0,.22);transition:transform .08s,filter .2s}
.pw:active{transform:scale(.985)}
.pw:focus-visible{outline:2px solid var(--c);outline-offset:2px}
.stripes{position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(-45deg,rgba(255,212,0,.22) 0 14px,transparent 14px 28px);-webkit-mask:linear-gradient(90deg,#000 0 38%,transparent 78%);mask:linear-gradient(90deg,#000 0 38%,transparent 78%)}
.scan{position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(0deg,rgba(255,255,255,.03) 0 1px,transparent 1px 3px)}
.row{position:relative;display:flex;align-items:center;gap:10px;color:var(--y)}
.nm{display:grid;line-height:1.1}.nm b{font-size:17px;font-weight:700;letter-spacing:.06em;color:var(--ink)}.nm i{font-style:normal;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--dim)}
.led{margin-left:auto;width:10px;height:10px;background:var(--y);box-shadow:0 0 10px var(--y);clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%)}
.big{position:relative;font-size:28px;font-weight:700;letter-spacing:.16em;color:var(--y);text-shadow:0 0 14px rgba(255,212,0,.55)}
.sub{position:relative;font-size:13px;color:var(--ink);opacity:.85;text-transform:uppercase;letter-spacing:.06em}
.pw.arm{background:rgba(255,212,0,.16);box-shadow:inset 0 0 0 3px var(--y),0 0 0 0 transparent,inset 0 0 40px rgba(255,212,0,.4)}
.pw.arm .stripes{background:repeating-linear-gradient(-45deg,rgba(255,212,0,.45) 0 14px,rgba(0,0,0,.35) 14px 28px);-webkit-mask:none;mask:none;animation:mv 1s linear infinite;background-size:40px 40px}
.pw.arm .big{color:#111;background:var(--y);padding:0 8px;justify-self:start;text-shadow:none}
@keyframes mv{to{background-position:40px 0}}
.pw.off{background:rgba(169,184,196,.05);box-shadow:inset 0 0 0 1px rgba(169,184,196,.55);}
.pw.off .stripes{background:repeating-linear-gradient(-45deg,rgba(169,184,196,.10) 0 14px,transparent 14px 28px)}
.pw.off .row,.pw.off .big{color:var(--c)}.pw.off .big{text-shadow:0 0 12px rgba(169,184,196,.45)}.pw.off .led{background:#323a40;box-shadow:none}
.pw.lock{cursor:not-allowed;background:rgba(255,77,109,.06);box-shadow:inset 0 0 0 2px rgba(255,77,109,.75),inset 0 0 22px rgba(255,77,109,.18)}
.pw.lock .stripes{background:repeating-linear-gradient(-45deg,rgba(255,77,109,.16) 0 14px,transparent 14px 28px)}
.pw.lock .row,.pw.lock .big{color:var(--r)}.pw.lock .big{text-shadow:0 0 12px rgba(255,77,109,.5)}.pw.lock .led{background:var(--r);box-shadow:0 0 10px var(--r);animation:bl 1.4s steps(2) infinite}
/* an = hell (Schaltzustand), aus = grau gedimmt; Druck = gelb (präsent) */
.pw.on{background:rgba(230,234,238,.07);box-shadow:inset 0 0 0 2px var(--ink),inset 0 0 26px rgba(230,234,238,.16)}
.pw.on .stripes{background:repeating-linear-gradient(-45deg,rgba(230,234,238,.12) 0 14px,transparent 14px 28px)}
.pw.on .row,.pw.on .big{color:var(--ink)}.pw.on .big{text-shadow:0 0 14px rgba(230,234,238,.45)}
.pw.on .led{background:var(--ink);box-shadow:0 0 10px var(--ink)}
.pw.off{background:rgba(0,0,0,.18);box-shadow:inset 0 0 0 1px rgba(140,151,159,.45)}
.pw.off .stripes{background:none}
.pw.off .row,.pw.off .big{color:var(--dim)}.pw.off .big{text-shadow:none;opacity:.85}.pw.off .nm b{color:var(--dim)}
.pw.lock.run{background:rgba(255,212,0,.09);box-shadow:inset 0 0 0 3px var(--y),inset 0 0 44px rgba(255,212,0,.32)}
.pw.lock.run .stripes{background:repeating-linear-gradient(-45deg,rgba(255,212,0,.26) 0 14px,transparent 14px 28px)}
.pw.lock.run .row,.pw.lock.run .big{color:var(--y)}.pw.lock.run .big{text-shadow:0 0 16px rgba(255,212,0,.6)}
.pw.lock.run .led{background:var(--y);box-shadow:0 0 12px var(--y);animation:pu 1.6s ease-in-out infinite}
@keyframes pu{50%{box-shadow:0 0 22px var(--y);transform:scale(1.25)}}
.xtra{display:inline-block;margin-left:8px;padding:1px 6px;font-size:11px;letter-spacing:.08em;color:#111;background:var(--y);clip-path:polygon(4px 0,100% 0,100% calc(100% - 4px),calc(100% - 4px) 100%,0 100%,0 4px)}
.xtra.err{background:var(--r);color:#fff;font-weight:700}
.pw.busy{filter:saturate(.4) brightness(.9);cursor:progress}
@keyframes bl{50%{opacity:.25}}
@media (prefers-reduced-motion:reduce){.pw.arm .stripes,.pw.lock .led,.pw.lock.run .led,.xtra{animation:none}}`;
  }
}

// Detailseiten: ein Knopf „Druckbett freigeben“, Abfrage mit Link zum Kamerastream.
class DruckbettCard extends HTMLElement {
  setConfig(c) {
    const d = DRUCKER.find((x) => x.key === (c && c.drucker));
    if (!d) throw new Error('drucker: prusa_xl, a1_mini oder h2c');
    this._d = { ...d, ...(c.kamera ? { cam: c.kamera } : {}) }; this._bbusy = {}; this._bmsg = {};
  }
  getCardSize() { return 1; }
  getGridOptions() { return { columns: 12, rows: 1 }; }
  connectedCallback() { fonts(); }
  set hass(h) {
    this._h = h;
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
    const sig = [this._d.status, this._d.switch, `input_boolean.druckbett_frei_${this._d.key}`].map((e) => (h.states[e] || {}).state).join('|');
    if (sig !== this._sig) { this._sig = sig; this._render(); }
  }
  _s(e) { const x = this._h.states[e]; return x ? x.state : 'unavailable'; }
  _render() {
    if (!this._h || !this.shadowRoot) return;
    this.shadowRoot.innerHTML = `<style>${HUD_CSS}.bett{height:100%;min-height:52px}</style>${bettBtn(this, this._d, 0)}`;
    bettBind(this, this._d, 0);
  }
}

class AmsTrocknungCard extends HTMLElement {
  setConfig(c) { this._c = c || {}; this._busy = {}; this._msg = {}; }
  getCardSize() { return 4; }
  getGridOptions() { return { columns: 'full', rows: 'auto' }; }
  connectedCallback() { fonts(); }
  set hass(h) {
    this._h = h;
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
    const ids = ['input_number.ams_trocknung_schwelle', 'input_boolean.ams_auto_trocknung', 'switch.buro_bambu_lab_h2c', ...AMS.flatMap((a) => [a.hum, a.temp, a.dry, a.rest, a.dtemp, a.feucht])];
    const sig = ids.map((e) => (h.states[e] || {}).state).join('|');
    if (sig !== this._sig) { this._sig = sig; this._render(); }
  }
  _s(e) { const x = this._h.states[e]; return x ? x.state : 'unavailable'; }
  _num(e) { const v = parseFloat(this._s(e)); return isFinite(v) ? v : null; }
  _rest(e) {
    const v = this._num(e); if (v == null || v <= 0) return null;
    const u = ((this._h.states[e] || {}).attributes || {}).unit_of_measurement || 'min';
    const m = u === 'h' ? v * 60 : u === 's' ? v / 60 : v;
    return `${Math.floor(m / 60)}:${String(Math.round(m % 60)).padStart(2, '0')} h`;
  }
  _render() {
    const h = this._h; if (!h || !this.shadowRoot) return;
    const S = this._num('input_number.ams_trocknung_schwelle') ?? 25;
    const auto = this._s('input_boolean.ams_auto_trocknung') === 'on';
    const h2cOn = this._s('switch.buro_bambu_lab_h2c') === 'on';
    const panel = (a) => {
      const hum = this._num(a.hum), t = this._num(a.temp), dry = this._s(a.dry) === 'on', wet = this._s(a.feucht) === 'on';
      const off = hum == null;
      const cls = dry ? 'dry' : off ? 'offl' : wet ? 'wet' : 'ok';
      const stat = dry ? `trocknet · ${this._num(a.dtemp) ?? '–'} °C · noch ${this._rest(a.rest) || '–'}` : off ? (h2cOn ? 'keine Daten' : 'H2C aus · keine Daten') : wet ? (auto ? 'zu feucht · trocknet nachts' : 'zu feucht') : 'trocken';
      const pct = off ? 0 : Math.min(100, hum / 50 * 100), mark = Math.min(100, S / 50 * 100);
      const b = this._busy[a.key];
      return `<div class="ams ${cls}">
        <div class="ah"><b>${a.name}</b><i>${a.typ}</i></div>
        <div class="hv"><span class="mono">${off ? '--' : Math.round(hum)}</span><small>% rF</small><em class="mono">${t != null ? t.toFixed(0) + ' °C' : ''}</em></div>
        <div class="bar"><span style="width:${pct.toFixed(0)}%"></span><u style="left:${mark.toFixed(0)}%" title="Schwelle ${S} %"></u></div>
        <div class="st mono">${esc(this._msg[a.key] || stat)}</div>
        <button class="act ${dry ? 'stop' : ''}" data-k="${a.key}" data-dry="${dry ? 1 : 0}" ${b ? 'disabled' : ''}>${b ? '…' : dry ? '■ STOPP' : '▲ TROCKNEN'}</button>
      </div>`;
    };
    this.shadowRoot.innerHTML = `<style>${HUD_CSS}${this._css()}</style>
<div class="hud"><div class="hd"><span class="tt">AMS · Trocknung<small>Schwelle ${S} % · Hysterese 5</small></span>
  <button class="chip ${auto ? '' : 'off'}" id="auto" title="21–7 Uhr: über der Schwelle automatisch trocknen">Nachts auto · ${auto ? 'an' : 'aus'}</button></div>
  <div class="grid">${AMS.map(panel).join('')}</div>
  <div class="ft mono">Trocknen geht nur mit eingeschaltetem H2C. Start schaltet ihn bei Bedarf ein; Auto-Aus folgt 30 min nach Trocknungsende.</div></div>`;
    this.shadowRoot.getElementById('auto').addEventListener('click', () => h.callService('input_boolean', 'toggle', { entity_id: 'input_boolean.ams_auto_trocknung' }));
    this.shadowRoot.querySelectorAll('.act').forEach((b) => b.addEventListener('click', () => this._act(b.dataset.k, b.dataset.dry === '1')));
  }
  async _act(k, dry) {
    this._busy[k] = true; this._msg[k] = dry ? 'stoppe …' : 'starte … (H2C fährt ggf. hoch)'; this._sig = null; this._render();
    try { await this._h.callService('script', dry ? 'ams_trocknung_stoppen' : 'ams_trocknung_starten', { ams: k }); this._msg[k] = null; }
    catch (e) { this._msg[k] = String((e && e.message) || e).slice(0, 60); }
    this._busy[k] = false; this._sig = null; this.hass = this._h;
  }
  _css() {
    return `
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px}
.ams{position:relative;padding:12px 14px;display:grid;gap:8px;background:rgba(169,184,196,.05);box-shadow:inset 0 0 0 1px rgba(169,184,196,.45);clip-path:polygon(0 0,calc(100% - 14px) 0,100% 14px,100% 100%,14px 100%,0 calc(100% - 14px))}
.ah{display:flex;justify-content:space-between;align-items:baseline;gap:6px}.ah b{font-size:17px;letter-spacing:.1em}.ah i{font-style:normal;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:var(--dim)}
.hv{display:flex;align-items:baseline;gap:6px}.hv span{font-size:38px;line-height:1;color:var(--c);text-shadow:0 0 12px rgba(169,184,196,.45)}.hv small{color:var(--dim);font-size:13px}.hv em{margin-left:auto;font-style:normal;color:var(--dim)}
.bar{position:relative;height:6px;background:rgba(255,255,255,.07)}.bar span{position:absolute;inset:0 auto 0 0;background:var(--c);box-shadow:0 0 8px var(--c)}.bar u{position:absolute;top:-4px;bottom:-4px;width:2px;background:var(--y)}
.st{font-size:12.5px;color:var(--ink);opacity:.85;text-transform:uppercase;min-height:18px}
.act{appearance:none;border:1px solid var(--c);background:var(--c2);color:var(--c);font:700 13px/1 var(--fh);letter-spacing:.18em;padding:9px 10px;cursor:pointer;clip-path:polygon(8px 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%,0 8px)}
.act:disabled{opacity:.5;cursor:progress}
.ams.wet{background:rgba(255,212,0,.06);box-shadow:inset 0 0 0 2px var(--y)}.ams.wet .hv span{color:var(--y);text-shadow:0 0 12px rgba(255,212,0,.5)}.ams.wet .bar span{background:var(--y);box-shadow:0 0 8px var(--y)}
.ams.wet .act{border-color:var(--y);color:#111;background:repeating-linear-gradient(-45deg,var(--y) 0 10px,#e6bf00 10px 20px)}
.ams.dry{box-shadow:inset 0 0 0 2px var(--y),inset 0 0 30px rgba(255,212,0,.2)}.ams.dry .hv span{color:var(--y)}
.ams.dry .act.stop{border-color:var(--r);color:var(--r);background:rgba(255,77,109,.1)}
.ams.offl{opacity:.6}
.ft{margin-top:12px;font-size:12px;color:var(--dim)}`;
  }
}

customElements.define('drucker-power-card', DruckerPowerCard);
customElements.define('ams-trocknung-card', AmsTrocknungCard);
customElements.define('druckbett-card', DruckbettCard);
window.customCards = window.customCards || [];
window.customCards.push(
  { type: 'drucker-power-card', name: 'Drucker Strom (HUD)', description: 'Strom-Knöpfe der Drucker mit Sperre bei Druck und Trocknung' },
  { type: 'druckbett-card', name: 'Druckbett freigeben (HUD)', description: 'Bestätigt, dass das Druckbett leer ist (mit Kamera-Link)' },
  { type: 'ams-trocknung-card', name: 'AMS Trocknung (HUD)', description: 'Feuchte und Trocknung der AMS am H2C' },
);
