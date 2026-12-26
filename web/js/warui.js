// The war room: the war map (warmap.js) with everything on it that is not 3D - the bar at the top, the list of the
// fronts, the mission card, the tabs (air forces, crew, politics, results), the news line and the alarm.
// CareerMode owns the game's side (who you are, flying, promotions); this file shows it and calls back.
import { POWERS, FRONTS, seenFleet, totalFleet, trustOf, alliedWith, atWar, budgetOf, COST } from './campaign.js';
import { RIVALS } from './aces.js';
import { FLAGS, boardOf, unitOf, optionsFor, enemiesAt, openFront, balanceOf, landShare, sideRel, REL_HU, KIND_HU, ADJ, FRONT_IN, RAIDER_HU, isSwarm, isDrop, isBallistic, strengthWord, working, distDeg, pickOrder, orderStale } from './warboard.js';
import { WarMap, FRONT_VIEW } from './warmap.js';
import { OPS, OP_KP, OP_DAYS, opsFor, opStep, isStep, startOp, dropOp, stepName } from './ops.js';
import { MISSIONS, textOf, contextOf, threatOf, isStrike, weatherOf, SKY_HU, heavyOf, HEAVY_RANK, heavyRec } from './warmissions.js';
import { portraitUrl, RANKS, STATUS_HU, rating } from './roster.js';
import { squadHtml } from './squad.js';

const JET = { f16: 'F–16C', f35: 'F–35A', fa18: 'F/A–18E', f15: 'F–15EX', f22: 'F–22A', typhoon: 'Typhoon', rafale: 'Rafale', gripen: 'Gripen', su35: 'Szu–35', su57: 'Szu–57', mig31: 'MiG–31', mig29: 'MiG–29', j20: 'J–20',
  b2: 'B–2A Spirit', b21: 'B–21A Raider', b1b: 'B–1B', b52: 'B–52H' };
export const jetName = (k) => JET[k] || String(k).toUpperCase();
const MONTHS = ['január', 'február', 'március', 'április', 'május', 'június', 'július', 'augusztus', 'szeptember', 'október', 'november', 'december'];
export const warDate = (day) => { const d = new Date(Date.UTC(2027, 2, 1 + day)); return `${d.getUTCFullYear()}. ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}.`; };
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const NEWS_V = 7;
const pic = (t) => { const p = `war/m_${t}.jpg`; return (window.DOGFIGHT_ASSETS && window.DOGFIGHT_ASSETS[p]) || `assets/${p}`; };
const SHORT = { baltic: 'Baltikum', poland: 'Lengyel határ', blacksea: 'Fekete-tenger', arctic: 'Északi-fok', hungary: 'Kárpátok', alaska: 'Bering-szoros', taiwan: 'Tajvani-szoros', scs: 'Dél-kínai-tenger', japan: 'Japán-tenger', siberia: 'Amur', atlantic: 'Izland', india: 'Himalája' };

export class WarUI {
  constructor(cm) { this.cm = cm; this.root = null; this.sel = null; this.opt = 0; this.pick = {}; this.busy = false; this.tab = 'map'; }
  get w() { return this.cm.war; }
  get b() { return this.w.board; }
  $(q) { return this.root.querySelector(q); }
  get isOpen() { return !!this.root; }
  sound(n, v = 0.4) { const s = window.game && window.game.sounds; if (s && s.play) try { s.play(n, v); } catch (e) { /* no audio yet */ } }
  // ------------------------------------------------------------------ open / close
  async open() {
    if (this.root) { this.after(); return; }
    const g = window.game; if (g) g.asleep = true;                     // the hangar behind the map does not need drawing
    const root = this.root = document.createElement('div');
    root.className = 'wm'; root.id = 'warmap';
    root.innerHTML = `<div class="wm-view"></div><div class="wm-vig"></div>
      <header class="wm-top"></header><aside class="wm-fronts"></aside><button type="button" class="wm-op" hidden></button><section class="wm-card" hidden></section><div class="wm-sheet" hidden></div>
      <footer class="wm-foot"><div class="wm-news" title="Napló"></div><nav class="wm-tabs">
        <button type="button" data-tab="map" class="on"><i>🗺</i>Világtérkép</button><button type="button" data-tab="air"><i>✈</i>Légierő</button><button type="button" data-tab="crew"><i>👥</i>Legénység</button>
        <button type="button" data-tab="pol"><i>🤝</i>Politika</button><button type="button" data-tab="res"><i>🏅</i>Eredmények</button></nav></footer>
      <div class="wm-alert" hidden></div>
      <div class="wm-load"><div><b>HADI TÁBLA</b><span>A világtérkép betöltése…</span><div class="bar"><i></i></div></div></div>`;
    document.body.appendChild(root); root.classList.toggle('watch', !!this.cm.watching);
    for (const e of ['keydown', 'keyup']) root.addEventListener(e, (x) => x.stopPropagation());
    for (const t of root.querySelectorAll('[data-tab]')) t.onclick = () => this.showTab(t.dataset.tab);
    this.$('.wm-news').onclick = () => this.showTab('res');
    const q = (() => { try { return JSON.parse(localStorage.getItem('dogfight-settings') || '{}').quality; } catch (e) { return null; } })() || 'high';
    this.map = new WarMap(this.$('.wm-view'), { war: this.w, quality: q, onPick: (s, at) => this.onPick(s, at), frontMark: (f) => this.frontMark(f), onFx: (n) => this.onFx(n), onBoom: (k) => this.boom(k), duels: () => this.cm.duelsOpen() });
    window.dogfightWarMap = this;
    try { await this.map.load((p) => { const i = this.root && this.$('.wm-load .bar i'); if (i) i.style.width = `${Math.round(p * 100)}%`; }); } catch (e) {
      console.error(e);
      if (this.root) this.$('.wm-load div').innerHTML = `<b>Nem sikerült betölteni a térképet</b><span>${esc(e.message)}</span><button type="button" class="small" onclick="this.closest('.wm').remove()">Bezárás</button>`;
      return;
    }
    if (!this.root) return;
    const load = this.$('.wm-load'); load.classList.add('out'); setTimeout(() => load.remove(), 700);
    boardOf(this.w); this.map.refresh();
    this.after(true);
  }
  close() {
    if (!this.root) return;
    if (this.map) { this.lastView = { ...this.map.goal }; this.map.dispose(); }
    clearInterval(this.newsT); clearInterval(this.alertT);
    this.root.remove(); this.root = null; this.map = null; this.sel = null;
    const g = window.game; if (g) g.asleep = false;
  }
  // the map is there: what happened since we saw it last (the sortie's effect, the days after it), then the alarm
  async after(first = false) {
    const cm = this.cm, m = this.map;
    if (!m || !m.kinds || this.busy) return;
    const orderPlace = () => { const o = this.b.order; if (o && o.unit) { const u = unitOf(this.b, o.unit); if (u) return [u.lon, u.lat, 30]; } const v = FRONT_VIEW[(o && o.front) || 'baltic']; return [v[0], v[1], v[2] * 1.3]; };
    this.renderAll();
    if (first) {
      if (this.lastView) { Object.assign(m.view, this.lastView); Object.assign(m.goal, this.lastView); } else { m.jump(30, 40, 190); m.view.pitch = m.goal.pitch = 1.15; }
      m.place('snap');
    }
    if (cm.watching) { if (first && !this.lastView) { const p = orderPlace(); m.flyTo(p[0], p[1], p[2], 0.95); } this.toastBar(`${cm.s.name || 'A gazda'} térképe – nézz körül, és javasolj küldetést!`, 'good'); return; }          // (a guest of the room: coopwar.js)
    const rep = cm.replay; cm.replay = null;
    this.busy = true;
    if (rep) {
      if (rep.from) m.hold(rep.from);
      if (rep.fx && rep.fx.lon !== undefined) {                          // first: what your own sortie did
        m.flyTo(rep.fx.lon, rep.fx.lat, 24, 0.9); await this.wait(1500); if (!this.root) return;
        if (rep.fx.dmg > 0) { m.explode(rep.fx, 1.4); this.sound('explosion', 0.35); m.toast(rep.fx, `−${rep.fx.dmg}%`, 'bad'); } else m.toast(rep.fx, rep.fx.won ? '✔ SIKER' : '✖', rep.fx.won ? 'good' : 'bad');
        await this.wait(1300); if (!this.root) return;
      }
      await this.playDays(rep);
      if (!this.root) return;
    } else if (first && !this.lastView) { const p = orderPlace(); m.flyTo(p[0], p[1], p[2], 0.95); }
    this.busy = false;
    this.renderAll();
    if (cm.war.over) { cm.warRoom(); return; }
    if (cm.s.alert) { this.showAlert(); return; }
    if (cm.s.hospital || cm.s.pow) { this.away(); return; }
    if (rep || first) { const o = this.b.order; if (o && !o.done) this.select(o.unit ? { unit: o.unit } : o.raid ? { raid: o.raid } : { front: o.front }, { fly: !!rep || !this.lastView }); }
    { const q = cm.s.seenMap && cm.duelsOpen().find((x) => !x.rv.asked); if (q) { q.rv.asked = this.w.day; cm.s.newsV = NEWS_V; cm.save(); this.duelBox(q.side); return; } }
    if (!cm.s.seenMap) { cm.s.seenMap = true; cm.s.newsV = NEWS_V; cm.save(); this.help(); } else if ((cm.s.newsV || 0) < NEWS_V) { cm.s.newsV = NEWS_V; cm.save(); this.whatsNew(); }
  }
  wait(ms) { return new Promise((r) => setTimeout(r, ms)); }
  // from: the places before, news: what happened (cm.replay)
  async playDays(rep) {
    const m = this.map;
    m.refresh(false);
    await m.playDay(rep.from, rep.news, 1.2 + 0.7 * rep.days);
    if (!this.root) return;
    m.refresh();
  }
  renderAll() { this.top(); this.fronts(); this.news(); this.opChip(); if (this.sel) this.card(); }
  // a guest: the host's map has changed; he looks at something (we follow while we do nothing ourselves)
  update() { if (!this.map || !this.map.kinds) return; const m = this.map; m.w = m.o.war = this.w; if (this.sel) { const s = this.sel; if ((s.unit && !unitOf(this.b, s.unit)) || (s.raid && !this.b.raids.some((r) => r.id === s.raid))) this.select(null); } m.refresh(); this.renderAll(); if (this.tab !== 'map') this.showTab(this.tab); }
  follow(sel) { if (this.busy || this.tab !== 'map' || performance.now() - (this.ownT || -1e9) < 12000) return; this.select(sel, { fly: true }); }
  // the host: somebody in the room would like to fly this one
  proposal(name, sel) {
    const b = this.b, u = sel.unit ? unitOf(b, sel.unit) : null, r = sel.raid ? b.raids.find((x) => x.id === sel.raid) : null, f = sel.front ? FRONTS.find((x) => x.id === sel.front) : null; if (!u && !r && !f) return; const old = this.$('.wm-prop'); if (old) old.remove();
    const d = document.createElement('div'); d.className = 'wm-prop'; d.innerHTML = `<span>👉 <b>${esc(name)}</b> ezt javasolja: <b>${esc(u ? u.name : r ? `${RAIDER_HU[r.type]} → ${r.tname}` : f.name)}</b></span><button type="button" class="wm-go">Megnézem</button><button type="button" class="small">✕</button>`; this.root.appendChild(d); this.sound('rwr_new', 0.35);
    const [go, no] = d.querySelectorAll('button'); go.onclick = () => { d.remove(); if (!this.busy) this.select(sel, { fly: true }); }; no.onclick = () => d.remove(); setTimeout(() => d.remove(), 25000);
  }
  showErr(t) { this.toastBar(t, 'bad'); }
  toastBar(t, cls = '') { const d = document.createElement('div'); d.className = `wm-toast ${cls}`; d.textContent = t; this.root.appendChild(d); setTimeout(() => d.remove(), 3200); }
  // guns in the distance: one dull thump of the battle on the screen
  boom(k) { const s = window.game && window.game.sounds; if (s && s.play && !this.busy && this.tab === 'map' && this.$('.wm-alert').hidden) try { s.play('explosion', 0.045 * k, 1.25 + Math.random() * 0.5); } catch (e) { /* no audio yet */ } }
  onFx(n) { if (['bombed', 'sunk', 'destroyed', 'captured'].includes(n.kind)) this.sound('explosion', 0.14); }

  // ------------------------------------------------------------------ the bar at the top
  top() {
    const w = this.w, cm = this.cm, s = cm.s, b = this.b, stars = Object.values(b.stars || {}).reduce((x, y) => x + y, 0);
    const share = landShare(b);
    const pow = Object.keys(POWERS).map((id) => {
      const P = w.powers[id], f = seenFleet(w, id), rel = sideRel(w, id), mo = Math.round(P.morale ?? 100);
      return `<div class="wm-p ${rel}${P.out ? ' out' : ''}" style="--c:${POWERS[id].colour}" title="${POWERS[id].name}: harci kedv ${mo}%, ${f.exact ? '' : 'kb. '}${totalFleet(f.fleet)} vadászgép, terület ${Math.round(share[id] * 100)}%">
        <b>${POWERS[id].short}</b><span>${P.out ? 'kiesett' : { own: 'te', ally: '🤝', enemy: '⚔', truce: '⏸' }[rel]}</span><div class="bar"><i style="width:${P.out ? 0 : mo}%"></i></div><small>${P.out ? '–' : `${mo}%`} · ✈ ${f.exact ? '' : '~'}${totalFleet(f.fleet)}</small></div>`;
    }).join('');
    this.$('.wm-top').innerHTML = `<div class="wm-me"><img src="${portraitUrl({ nation: s.nation || 'us', portrait: s.portrait || 0 })}" alt=""><div><b>${esc(s.name)}</b><span>${RANKS[s.rank || 0]} · ${s.sorties || 0} bevetés · ${s.kills || 0} győzelem · <em>★ ${stars}</em></span></div></div>
      <div class="wm-pow">${pow}</div>
      <div class="wm-day"><b>${w.day}. nap</b><span>${warDate(w.day)}</span></div>
      <button type="button" class="wm-rest" title="Egy nap pihenő: a háború megy tovább nélküled">⏭ Pihenő</button><button type="button" class="wm-q" title="Súgó">?</button><button type="button" class="wm-x" title="Főmenü">✕</button>`;
    this.$('.wm-x').onclick = () => { this.close(); cm.close(); };
    this.$('.wm-rest').onclick = () => this.rest();
    this.$('.wm-q').onclick = () => this.help();
  }
  async rest(days = 1) {
    if (this.busy) return;
    const cm = this.cm;
    this.busy = true; this.root.classList.add('busy');
    cm.passDays(days);
    const rep = cm.replay; cm.replay = null;
    if (rep) await this.playDays(rep);
    this.busy = false; if (!this.root) return;
    this.root.classList.remove('busy');
    if (this.sel && ((this.sel.unit && !unitOf(this.b, this.sel.unit)) || (this.sel.raid && !this.b.raids.some((r) => r.id === this.sel.raid)))) this.select(null);
    this.renderAll();
    if (cm.war.over) { cm.warRoom(); return; }
    if (cm.s.alert) this.showAlert();
  }
  // in hospital or a prisoner: the days pass
  away() {
    const s = this.cm.s, a = this.$('.wm-alert');
    a.className = 'wm-alert calm'; a.hidden = false;
    a.innerHTML = `<div class="wm-box"><h2>${s.pow ? 'Hadifogságban' : 'Kórházban'}</h2><p>${s.pow ? 'Ellenséges terület felett értél földet. A fogolycserét még tárgyalják.' : 'A sebeid gyógyulnak. Az orvos még nem enged repülni.'}</p><p>Kimaradsz még: <b>${s.pow || s.hospital}</b> bevetésből. A háború közben megy tovább.</p>
      <div class="buttons"><button type="button" class="primary" id="wm-wait">Teljen az idő ▶</button></div></div>`;
    this.$('#wm-wait').onclick = async () => { a.hidden = true; if (s.hospital) s.hospital--; if (s.pow) s.pow--; await this.rest(2); if (this.root && !this.cm.s.alert && (s.hospital || s.pow)) this.away(); };
  }

  // ------------------------------------------------------------------ the fronts at the side and on the map
  frontMark(f) {
    const w = this.w;
    if (!w.board || !w.board.units) return '';
    const open = openFront(w, f), heat = w.fronts[f.id].heat, order = w.board.order && !w.board.order.done && w.board.order.front === f.id, off = w.board.offensive && w.board.offensive.front === f.id;
    return `<span class="${open ? '' : 'far'}${off ? ' off' : ''}">${order ? '<i>★</i>' : '⚔'} ${SHORT[f.id]}<u style="width:${Math.round(heat * 100)}%"></u></span>`;
  }
  fronts() {
    const w = this.w, b = this.b, me = w.player, navy = this.cm.s.branch === 'navy';
    const row = (f) => {
      const bal = balanceOf(w, f.id), sum = Object.values(bal).reduce((x, y) => x + y, 0) || 1, open = openFront(w, f), order = b.order && !b.order.done && b.order.front === f.id, off = b.offensive && b.offensive.front === f.id ? b.offensive : null;
      const raid = b.raids.some((r) => r.tside === me && r.front === f.id);
      return `<button type="button" data-f="${f.id}" class="${open ? '' : 'far'}${this.sel && this.sel.front === f.id ? ' on' : ''}"><b>${order ? '<i class="wst">★</i> ' : ''}${SHORT[f.id]}${raid ? ' <i class="al">🚨</i>' : ''}</b>
        <span class="bal">${Object.entries(bal).map(([s, v]) => `<i style="width:${(v / sum * 100).toFixed(1)}%;background:${POWERS[s].colour}"></i>`).join('')}</span>
        <small>${off ? `<em>${ADJ[off.side]} offenzíva</em>` : `${enemiesAt(w, f.id).map((s) => POWERS[s].short).join(', ') || 'nincs ellenség'}${navy && !f.sea && open ? ' · szárazföld' : ''}`}</small></button>`;
    };
    const F = FRONTS.slice().sort((x, y) => (openFront(w, y) ? 1 : 0) - (openFront(w, x) ? 1 : 0));
    const el = this.$('.wm-fronts');
    el.innerHTML = `<button type="button" class="wm-fh">Hadszínterek <i>▾</i></button><div class="wm-fl">${F.map(row).join('')}</div>`;
    this.$('.wm-fh').onclick = () => el.classList.toggle('shut');
    for (const x of el.querySelectorAll('[data-f]')) x.onclick = () => { if (innerWidth < 820) el.classList.add('shut'); this.select({ front: x.dataset.f }, { fly: true }); };
    if (innerWidth < 820 && !this.fshut) { this.fshut = true; el.classList.add('shut'); }
  }
  news() {
    const el = this.$('.wm-news'), L = this.w.log.slice(0, 6);
    clearInterval(this.newsT); let i = 0;
    const show = () => { if (!this.root) return; const n = L[i++ % Math.max(1, L.length)]; el.innerHTML = n ? `<b>${n.day}. nap</b> ${esc(n.text)}` : '<b>HÍREK</b> A front csendes.'; el.classList.remove('in'); void el.offsetWidth; el.classList.add('in'); };
    show(); if (L.length > 1) this.newsT = setInterval(show, 5200);
  }

  // the operation that runs: its steps in a line under the top bar, a click goes to the next target
  opChip() {
    const el = this.$('.wm-op'), op = this.b.op; el.hidden = !op; if (!op) return;
    el.innerHTML = `<b>◆ ${OPS[op.key].name}</b>${op.steps.map((s, i) => `<span class="${i < op.i ? 'ok' : i === op.i ? 'cur' : ''}">${i < op.i ? '✔' : `${i + 1}.`} ${stepName(s)}${i === op.i && s.unit ? `: ${esc(s.name)}` : ''}</span>`).join('')}<small>még ${Math.max(1, op.until - this.w.day)} nap</small>`;
    const s = opStep(this.b); el.onclick = () => { if (!this.busy) this.select(s.unit ? { unit: s.unit } : { front: s.front }, { fly: true }); };
  }
  opsHtml(f) {
    const b = this.b, w = this.w, op = b.op, list = (o, i) => `<ol class="wm-steps">${o.steps.map((s, k) => `<li class="${k < i ? 'ok' : k === i ? 'cur' : ''}"><b>${stepName(s)}</b> ${s.unit ? esc(s.name) : 'légi fölény'}</li>`).join('')}</ol>`;
    if (op && op.front === f.id) return `<h4>Hadművelet folyamatban</h4><div class="wm-ops"><div class="on"><h5>${OPS[op.key].icon} ${OPS[op.key].name}</h5>${list(op, op.i)}<p>Határidő: ${Math.max(1, op.until - w.day)} nap${op.fails ? ' · <em>még egy próba van</em>' : ''}</p><button type="button" class="small" id="wm-opx">Lefújom</button></div></div>`;
    if (op) return '';
    const L = opsFor(w, f.id, (o) => this.cm.s.branch !== 'navy' || this.navyOk(o)); if (!L.length) return '';
    return `<h4>Hadműveletek <small>(három küldetés, nagy csapás a végén · +${OP_KP} KP)</small></h4><div class="wm-ops">${L.map((o, i) => `<div><h5>${OPS[o.key].icon} ${OPS[o.key].name}</h5><p>${OPS[o.key].why}</p>${list(o, -1)}<button type="button" class="wm-opgo" data-op="${i}">Hadművelet indítása</button></div>`).join('')}</div>`;
  }
  // ------------------------------------------------------------------ choosing something on the map
  onPick(sel) { this.ownT = performance.now(); if (this.busy) return; if (sel && sel.duel) { this.duelBox(sel.duel); return; } this.sound('rclick', 0.4); this.select(sel, { fly: !!(sel && (sel.front || this.map.view.dist > 60)) }); }
  select(sel, o = {}) {
    this.sel = sel; this.opt = 0; this.map.select(sel);
    if (this.tab !== 'map') this.showTab('map');
    if (sel && o.fly) this.map.focus(sel);
    const c = this.$('.wm-card');
    if (!sel) { c.hidden = true; } else { c.hidden = false; this.card(); c.scrollTop = 0; }
    for (const x of this.root.querySelectorAll('.wm-fl [data-f]')) x.classList.toggle('on', !!sel && sel.front === x.dataset.f);
  }
  // the options of the selection, the order first
  options() {
    const w = this.w, b = this.b, s = this.sel, me = w.player; let out = [];
    if (s.unit) { const u = unitOf(b, s.unit); out = u ? optionsFor(w, u) : []; } else if (s.raid) {
      const r = b.raids.find((x) => x.id === s.raid);
      if (r) { const f = r.front || this.near(r.to); if (r.side === me) out = !FLAGS.escort ? [] : [{ type: 'escort', raid: r.id, front: f, foe: r.tside }]; else if (atWar(w, me, r.side) && (r.tside === me || alliedWith(w, me, r.tside))) out = [{ type: isBallistic(r.type) ? 'scud' : 'intercept', raid: r.id, front: f, foe: r.side }]; }
    } else if (s.front) {
      const e = enemiesAt(w, s.front);
      if (e.length && openFront(w, FRONTS.find((f) => f.id === s.front))) { const o = b.order && b.order.type === 'air' && b.order.front === s.front ? b.order.foe : e[w.day % e.length]; out = [{ type: 'air', front: s.front, foe: o }]; }
    }
    const f = out.length && FRONTS.find((x) => x.id === out[0].front);
    if (this.cm.s.branch === 'navy') out = out.filter((o) => this.navyOk(o, f));
    return out;
  }
  near(p) { return FRONTS.reduce((a, f) => (distDeg(p, f) < distDeg(p, a) ? f : a)).id; }
  // the Navy flies where a carrier can be: at sea and near the coasts
  navyOk(o) { const b = this.b, u = o.unit ? unitOf(b, o.unit) : null, f = FRONTS.find((x) => x.id === o.front); return u ? u.kind === 'fleet' || this.cm.nearSea(u) : !!(f && f.sea) || !!(o.raid && this.cm.nearSea(b.raids.find((r) => r.id === o.raid).to)); }
  isOrder(o) { const q = this.b.order; return !!q && !q.done && q.type === o.type && (q.unit || null) === (o.unit || null) && (q.raid || null) === (o.raid || null) && (q.unit || q.raid || q.front === o.front); }
  card() {
    const w = this.w, b = this.b, s = this.sel, cm = this.cm, el = this.$('.wm-card'); if (!s) return;
    const u = s.unit ? unitOf(b, s.unit) : null, r = s.raid ? b.raids.find((x) => x.id === s.raid) : null, f = s.front ? FRONTS.find((x) => x.id === s.front) : null;
    if (!u && !r && !f) { this.select(null); return; }
    const O = this.options(), o = O[Math.min(this.opt, O.length - 1)];
    const who = u ? u.side : r ? r.side : null, rel = who ? sideRel(w, who) : '';
    const title = u ? u.name : r ? isSwarm(r.type) ? (r.type === 'geran' ? 'Drónraj (Geran–2)' : RAIDER_HU[r.type] + 'k') : isDrop(r.type) ? `Légideszant (${RAIDER_HU[r.type].split(' ')[0]})` : r.type === 'hunters' ? 'Vadászok az AWACS-unk ellen' : isBallistic(r.type) ? `${RAIDER_HU[r.type]} indítóállások` : `${RAIDER_HU[r.type]} bombázók` : f.name;
    const sub = u ? `${KIND_HU[u.kind]} · <span style="color:${POWERS[u.side].colour}">${POWERS[u.side].name}</span> · ${REL_HU[rel]}` : r ? `<span style="color:${POWERS[r.side].colour}">${POWERS[r.side].name}</span> · ${REL_HU[rel]} · célpont: ${esc(r.tname)}` : f.why;
    const st = u ? { fight: 'harcban áll', advance: 'előrenyomul', retreat: 'visszavonul', repair: 'javításon', out: 'üzemképtelen', hold: u.kind === 'army' || u.kind === 'fleet' ? 'állást tart' : u.kind === 'city' ? (u.hp < 60 ? 'romok és füst, de áll' : 'kitart') : 'működik' }[u.st] || '' : '';
    let html = `<button type="button" class="wm-cx" title="Bezárás">✕</button><div class="wm-hero" data-t="${o ? o.type : u ? u.kind : 'air'}">${o ? `<img src="${pic(r && o.type === 'intercept' && (unitOf(this.b, r.target) || {}).kind === 'city' && !isDrop(r.type) ? 'city' : r && isSwarm(r.type) ? (r.type === 'geran' ? 'geran' : 'kh101') : r && isDrop(r.type) ? 'drop' : r && r.type === 'hunters' ? 'guard' : o.type)}" alt="" onerror="this.remove()">` : ''}<div><h3>${esc(title)}</h3><p>${sub}</p></div></div>`;
    if (u) html += `<div class="wm-hp"><span>Erő</span><div class="bar"><i class="${u.hp > 60 ? '' : u.hp > 30 ? 'mid' : 'low'}" style="width:${Math.max(2, u.hp)}%"></i></div><b>${Math.max(1, Math.round(u.hp))}%</b><small>${st}${u.kind === 'army' || u.kind === 'fleet' ? ` · ${strengthWord(u.hp)}` : ''}</small></div>`;
    if (r) html += `<div class="wm-hp"><span>Érkezés</span><b>${r.pending ? 'MOST' : r.held ? 'kíséretre vár' : `${Math.max(1, r.eta)} nap`}</b><small>${r.n} ${isBallistic(r.type) ? 'indító' : isSwarm(r.type) ? (r.type === 'geran' ? 'drón' : 'rakéta') : 'gép'} · ${esc(r.from.name)} → ${esc(r.tname)}</small></div>`;
    if (f) html += this.frontInfo(f);
    if (O.length > 1) html += `<div class="wm-opts">${O.map((x, i) => `<button type="button" data-i="${i}" class="${x === o ? 'on' : ''}">${MISSIONS[x.type].icon} ${MISSIONS[x.type].name}</button>`).join('')}</div>`;
    if (o) html += this.missionHtml(o);
    else html += `<p class="wm-none">${this.noMission(u, r, f, rel)}</p>`;
    if (f && openFront(w, f)) html += this.opsHtml(f);
    if (f) html += this.targetsHtml(f);
    const keepY = el.scrollTop; el.innerHTML = html; el.scrollTop = keepY;                  // (a choice on the card must not jump back to its top)
    this.$('.wm-cx').onclick = () => this.select(null);
    for (const x of el.querySelectorAll('[data-op]')) x.onclick = () => { const L = opsFor(w, f.id, (q) => this.cm.s.branch !== 'navy' || this.navyOk(q)), q = L[Number(x.dataset.op)]; if (!q) return; startOp(w, q); this.cm.save(); this.sound('medal', 0.5); this.map.refresh(); this.renderAll(); this.toastBar(`„${OPS[q.key].name}” hadművelet elindult – lépésenként ${OP_DAYS} napotok van`, 'good'); const s = opStep(b); this.select(s.unit ? { unit: s.unit } : { front: s.front }, { fly: true }); };
    { const x = this.$('#wm-opx'); if (x) x.onclick = () => { dropOp(w, null); this.cm.save(); this.map.refresh(); this.renderAll(); }; }
    for (const x of el.querySelectorAll('[data-i]')) x.onclick = () => { this.opt = Number(x.dataset.i); this.card(); };
    for (const x of el.querySelectorAll('[data-u]')) x.onclick = () => this.select({ unit: Number(x.dataset.u) }, { fly: true });
    for (const x of el.querySelectorAll('[data-r]')) x.onclick = () => this.select({ raid: Number(x.dataset.r) }, { fly: true });
    for (const x of el.querySelectorAll('[data-jet]')) x.onclick = () => { if (x.classList.contains('lock')) { this.toastBar(heavyOf(w.player)[x.dataset.jet] ? 'Bombázót főhadnagyi rangtól vezethetsz.' : 'Őrnagyi rangtól választhatsz másik gépet.'); return; } this.pick.jet = x.dataset.jet; this.card(); };
    for (const x of el.querySelectorAll('[data-hs]')) x.onclick = () => { this.pick.hs = x.dataset.hs; this.card(); };
    for (const x of el.querySelectorAll('[data-tod]')) x.onclick = () => { this.pick.tod = x.dataset.tod; this.card(); };
    if (o && this.$('#wm-go')) this.$('#wm-go').onclick = () => this.start(o, true);
    if (o && this.$('#wm-room')) this.$('#wm-room').onclick = () => { if (this.busy) return; const free = (cm.s.rank || 0) >= 3; this.sound('squelch', 0.4); cm.roomFly(o, { jet: free && !heavyOf(this.w.player)[this.pick.jet] ? this.pick.jet : null, tod: free ? this.pick.tod : null, order: this.isOrder(o) }); };
    if (o && this.$('#wm-prop')) this.$('#wm-prop').onclick = () => { this.ownT = performance.now(); cm.share.propose(this.sel); this.sound('squelch', 0.4); this.toastBar('Elküldtem a javaslatodat', 'good'); };
    if (o && this.$('#wm-full')) this.$('#wm-full').onclick = () => this.start(o, false);
    if (o && this.$('#wm-order')) this.$('#wm-order').onclick = () => this.sendCrew(o);
    void cm;
  }
  noMission(u, r, f, rel) {
    if (this.cm.s.branch === 'navy' && (u || f || r) && rel !== 'own') return 'A haditengerészet innen túl messze van: a hordozóról a tengeri és part menti célokat éred el.';
    if (u && rel === 'own') return u.kind === 'airbase' ? 'Saját bázisunk. Ha bombázók jönnek ellene, megszólal a riadó – te is felszállhatsz megvédeni.' : u.kind === 'sam' ? 'A légvédelmünk: a környékén nehezebben jutnak át az ellenséges bombázók.' : u.kind === 'awacs' ? 'A szemünk a levegőben: amíg itt köröz, a csapataink erősebb támogatást kapnak. Ha vadászok indulnak ellene, te védheted meg.' : u.kind === 'city' ? 'A fővárost bombázók és drónok fenyegetik: ha felé indulnak, te is megvédheted. Minden bomba, ami átjut, a harci kedvünket töri.' : u.kind === 'factory' ? 'Itt készülnek az új gépeink. Vigyázzunk rá.' : 'Most nincs ellenség a közelében.';
    if (u && rel === 'ally') return u.kind === 'city' ? 'Szövetséges főváros. Ha bombázók vagy drónok indulnak ellene, te is felszállhatsz megvédeni.' : 'Szövetségesünk. Ha harcba keveredik, itt segíthetsz neki.';
    if (rel === 'truce') return 'Tűzszünet van velük: nem támadhatjuk meg.';
    return f ? 'Ezen a hadszíntéren most nincs dolgunk: mások háborúja. Ha szövetséget kötünk valamelyik féllel, segíthetünk neki.' : 'Itt most nincs bevetés.';
  }
  frontInfo(f) {
    const w = this.w, bal = balanceOf(w, f.id), sum = Object.values(bal).reduce((x, y) => x + y, 0) || 1, off = this.b.offensive && this.b.offensive.front === f.id ? this.b.offensive : null;
    return `<div class="wm-bal">${Object.entries(bal).map(([s, v]) => `<div style="flex:${Math.max(0.08, v / sum)};background:${POWERS[s].colour}" title="${POWERS[s].name}">${POWERS[s].short} ${Math.round(v / sum * 100)}%</div>`).join('')}</div>
      <p class="wm-line">Hevesség: ${'●'.repeat(Math.max(1, Math.round(w.fronts[f.id].heat * 5)))}${'○'.repeat(5 - Math.max(1, Math.round(w.fronts[f.id].heat * 5)))}${off ? ` · <em>${ADJ[off.side]} offenzíva</em>` : ''}</p>`;
  }
  // the enemy's units on a front, as a list to click
  targetsHtml(f) {
    const w = this.w, b = this.b, L = b.units.filter((u) => u.front === f.id && sideRel(w, u.side) === 'enemy').sort((x, y) => ({ army: 0, fleet: 0, airbase: 1, sam: 2 }[x.kind] ?? 3) - ({ army: 0, fleet: 0, airbase: 1, sam: 2 }[y.kind] ?? 3));
    const R = b.raids.filter((r) => r.front === f.id);
    if ((!L.length && !R.length) || !openFront(w, f)) return '';
    return `<h4>Célpontok ezen a fronton</h4><div class="wm-tl">${R.map((r) => `<button type="button" data-r="${r.id}"><i style="background:${POWERS[r.side].colour}"></i>${r.side === w.player ? '🛡' : '🚨'} ${RAIDER_HU[r.type]} → ${esc(r.tname)}</button>`).join('')}${L.map((u) => `<button type="button" data-u="${u.id}"><i style="background:${POWERS[u.side].colour}"></i>${{ army: '🚜', fleet: '⚓', airbase: '🛫', sam: '📡', awacs: '🛰', city: '🏙' }[u.kind] || ''} ${esc(u.name)}<small>${Math.round(u.hp)}%</small></button>`).join('')}</div>`;
  }
  missionHtml(o) {
    const w = this.w, cm = this.cm, s = cm.s, M = textOf(w, o), c = contextOf(w, o), rank = s.rank || 0, order = this.isOrder(o), t = threatOf(w, o), key = `${o.type}:${o.front}`, had = (this.b.stars || {})[key] || 0;
    const plan = this.plan(o), navy = s.branch === 'navy', free = rank >= 3, mine = cm.fleetJet(), jets = (w.player === 'eu' ? ['gripen', 'typhoon', 'rafale', 'f35', 'f16'] : navy ? ['fa18', 'f35'] : ['f16', 'f35', 'fa18', 'f15', 'f22']).filter((k) => k === mine || (w.powers[w.player].fleet[k] || 0) > 0);
    const canHeavy = isStrike(o.type) && o.type !== 'scud', heavy = canHeavy && rank >= HEAVY_RANK && heavyOf(w.player)[this.pick.jet] ? this.pick.jet : null, jet = heavy || (free && jets.includes(this.pick.jet) ? this.pick.jet : mine);
    const big = canHeavy ? `<h4>Vagy bombázóval <small>${rank >= HEAVY_RANK ? '(szárazföldi bázisról, vadászkísérettel)' : '(főhadnagytól)'}</small></h4><div class="wm-jets">${Object.keys(heavyOf(w.player)).map((k) => `<button type="button" data-jet="${k}" class="${k === jet ? 'on' : ''}${rank < HEAVY_RANK ? ' lock' : ''}${heavyRec(o.type, k) ? ' rec' : ''}">${jetName(k)}</button>`).join('')}</div>${heavy ? `<p class="wm-line">${jetName(heavy)}: ${heavyOf(w.player)[heavy]}</p><div class="wm-jets tod"><button type="button" data-hs="air" class="${this.pick.hs !== 'ground' ? 'on' : ''}">már a levegőben indulok</button><button type="button" data-hs="ground" class="${this.pick.hs === 'ground' ? 'on' : ''}">felszállással</button></div>` : ''}` : '';
    const chips = jets.map((k) => `<button type="button" data-jet="${k}" class="${k === jet ? 'on' : ''}${!free && k !== mine ? ' lock' : ''}${M.rec.includes(k) || (w.player === 'eu' && (canHeavy ? ['gripen', 'rafale'] : ['typhoon', 'gripen']).includes(k)) ? ' rec' : ''}">${jetName(k)}</button>`).join('');
    const tods = [['day', '☀ nappal'], ['overcast', '☁ borult'], ['sunset', '🌅 alkony'], ['night', '🌙 éjjel']];
    const crew = [plan.leadId ? [cm.pilot(plan.leadId), 'Vezér'] : null, ...(plan.wingIds || []).map((id) => [cm.pilot(id), 'Kísérő'])].filter((x) => x && x[0]);
    const quick = !!s.fullSorties || navy, kp = Math.round(80 * (order ? 1.5 : 1));
    return `<div class="wm-mis"><h4 class="wm-mt">${M.icon} ${M.name}${order ? '<b class="wm-ord">★ PARANCS</b>' : ''}${isStep(this.b, o) ? `<b class="wm-ord op">◆ HADMŰVELET ${this.b.op.i + 1}/${this.b.op.steps.length}</b>` : ''}</h4><p>${esc(M.desc(c))}</p>
      <h4>Küldetés céljai</h4><ul class="wm-goals">${M.goals.map((g, i) => `<li class="${i < had ? 'got' : ''}"><i>★</i>${g}</li>`).join('')}</ul>
      <div class="wm-row"><span>Veszély</span><b class="wm-dan">${'▮'.repeat(t)}<u>${'▮'.repeat(5 - t)}</u></b><span>Jutalom</span><b>${kp} KP / ★${order ? ' <em>(parancs)</em>' : ''}</b></div>
      <p class="wm-line wm-sky">${SKY_HU[weatherOf(w, o.front)][0]} ${SKY_HU[weatherOf(w, o.front)][1]} a célterület felett${{ rain: ' – rosszabb látás, csúszós pálya', storm: ' – villámok, erős szél, rossz látás', fog: ' – a radarodra lesz szükséged' }[weatherOf(w, o.front)] || ''}</p>
      <h4>Ajánlott gépek <small>(zöld)</small></h4><div class="wm-jets">${chips}</div>${big}
      ${free ? `<div class="wm-jets tod">${tods.map(([k, n]) => `<button type="button" data-tod="${k}" class="${(this.pick.tod || 'day') === k ? 'on' : ''}">${n}</button>`).join('')}</div>` : ''}
      ${crew.length ? `<div class="wm-crew">${crew.map(([p, l]) => `<div><img src="${portraitUrl(p)}" alt=""><span><b>${esc(p.callsign)}</b>${l} · ${jetName(p.type)}</span></div>`).join('')}</div>` : ''}
      ${cm.watching ? `<div class="wm-act"><button type="button" class="wm-go wm-room" id="wm-prop">👉 Ezt javaslom</button></div><p class="wm-tip">A küldetést ${esc(s.name || 'a szoba gazdája')} indítja, és mindenki együtt repüli. A saját gépeddel mész: azt a főmenüben választod ki.</p></div>` : `<div class="wm-act"><button type="button" class="wm-go" id="wm-go">${cm.roomCan(o) ? 'Indítás egyedül' : 'Küldetés indítása'}</button>${cm.roomCan(o) ? `<button type="button" class="wm-go wm-room" id="wm-room">👥 A szobával (${cm.roomCan(o)} pilóta)</button>` : ''}</div>
      ${cm.roomCan(o) ? '' : cm.roomKind(o) ? '<p class="wm-tip">👥 Haverokkal is megy: nyiss szobát a főmenüben (Haverokkal), aztán gyere vissza ide.</p>' : ''}
      ${rank >= 4 ? '<button type="button" class="wm-full wm-send" id="wm-order">🎖 A pilótáim repüljék (nélkülem)</button>' : ''}
      ${quick && !navy ? '<button type="button" class="wm-full" id="wm-full">teljes felkészüléssel (felszerelés, séta, ellenőrzés)</button>' : navy ? '<p class="wm-tip">Indulás a hordozóról, katapulttal.</p>' : '<p class="wm-tip">Az első bevetésed: teljes felkészülés a felszereléstől a naplóig. Utána egyből a kifutóról is indulhatsz.</p>'}</div>`}`;
  }
  // who flies with you: stays the same while you look at the card
  plan(o) {
    const cm = this.cm, role = (cm.s.rank || 0) < 1 ? 'wing' : 'lead', key = `${this.w.day}:${role}`;
    if (!this.pick.flight || this.pick.fkey !== key || (cm.s.wings2 || '') !== this.pick.fw) { cm.ensureRoster(); this.pick.flight = cm.planFlight(role); this.pick.fkey = key; this.pick.fw = cm.s.wings2 || ''; }
    void o; return this.pick.flight;
  }
  start(o, quick) {
    if (this.busy) return;
    const free = (this.cm.s.rank || 0) >= 3;
    this.sound('squelch', 0.4);
    this.cm.flyWar(o, { quick: quick && (!!this.cm.s.fullSorties || this.cm.s.branch === 'navy'), jet: heavyOf(this.w.player)[this.pick.jet] ? (isStrike(o.type) && o.type !== 'scud' && (this.cm.s.rank || 0) >= HEAVY_RANK ? this.pick.jet : null) : free ? this.pick.jet : null, tod: free ? this.pick.tod : null, flight: this.plan(o), order: this.isOrder(o), ground: this.pick.hs === 'ground' });
  }

  // a commander's order (from lieutenant colonel on): four of his pilots fly it, he sees what came of it
  sendCrew(o) {
    if (this.busy) return;
    const cm = this.cm, P = cm.crewFor(o), a = this.$('.wm-alert'), row = (p, t) => `<div class="wm-pil"><img src="${portraitUrl(p)}" alt=""><div><b>${RANKS[p.rank]} ${esc(p.name)} „${esc(p.callsign)}”</b><span>${t}</span></div></div>`;
    if (P.pilots.length < 2) { this.toastBar('Nincs elég bevethető pilótád: pihenniük kell.', 'bad'); return; }
    a.className = 'wm-alert calm'; a.hidden = false;
    a.innerHTML = `<div class="wm-box"><h2>${MISSIONS[o.type].icon} ${MISSIONS[o.type].name}</h2><p>Kiket küldesz: a Legénység fülön kiválasztottakat, vagy a legkipihentebb jó pilótákat. Az esélyük: <b>${Math.round(P.p * 100)}%</b></p>
      <div class="wm-crewlist">${P.pilots.map((p) => row(p, `${jetName(p.type)} · alkalmasság ${rating(p, P.kind)} · fáradtság ${Math.round(p.fatigue * 100)}%`)).join('')}</div>
      <div class="buttons"><button type="button" class="wm-go" id="wm-send1">Induljanak!</button><button type="button" class="small" id="wm-send0">Mégse</button></div></div>`;
    this.$('#wm-send0').onclick = () => { a.hidden = true; };
    this.$('#wm-send1').onclick = async () => {
      a.hidden = true; this.busy = true; this.root.classList.add('busy'); this.select(null);
      const r = cm.sendCrew(o, P), rep = cm.replay; cm.replay = null;
      if (rep && rep.fx && rep.fx.lon !== undefined) {
        if (rep.from) this.map.hold(rep.from);
        this.map.flyTo(rep.fx.lon, rep.fx.lat, 24, 0.9); await this.wait(1200); if (!this.root) return;
        if (rep.fx.dmg > 0) { this.map.explode(rep.fx, 1.4); this.sound('explosion', 0.3); this.map.toast(rep.fx, `−${rep.fx.dmg}%`, 'bad'); } else this.map.toast(rep.fx, r.won ? '✔ SIKER' : '✖', r.won ? 'good' : 'bad');
        await this.wait(1000); if (!this.root) return;
      }
      a.className = 'wm-alert calm'; a.hidden = false;
      a.innerHTML = `<div class="wm-box"><h2>${r.won ? '✔ Sikeres bevetés' : '✖ Nem sikerült'}</h2>${r.lines.length ? `<ul>${r.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}
        <div class="wm-crewlist">${r.pilots.map((x) => row(x.p, `${x.kills ? `${x.kills} légi győzelem · ` : ''}${{ ok: 'épségben hazatért', kia: '<em>HŐSI HALOTT</em>', pow: '<em>hadifogságba esett</em>', rescued: '<em>katapultált, megmentették</em>' }[x.fate]}`)).join('')}</div>
        <div class="buttons"><button type="button" class="primary" id="wm-sent">Tovább ▶</button></div></div>`;
      this.$('#wm-sent').onclick = async () => { a.hidden = true; if (rep) await this.playDays(rep); if (!this.root) return; this.busy = false; this.root.classList.remove('busy'); this.renderAll(); if (cm.war.over) { cm.warRoom(); return; } if (cm.s.alert) this.showAlert(); };
    };
  }

  // ------------------------------------------------------------------ the alarm
  showAlert() {
    const cm = this.cm, a = cm.s.alert, el = this.$('.wm-alert'), r = a.raid ? this.b.raids.find((x) => x.id === a.raid) : null, t = r ? unitOf(this.b, r.target) : null;
    if (a.raid && (!r || !t)) { cm.s.alert = null; cm.save(); return; }
    this.select(null);
    if (t) this.map.flyTo(t.lon, t.lat - 1.5, 30, 0.9);
    el.className = 'wm-alert'; el.hidden = false;
    el.innerHTML = `<div class="wm-box"><h2>🚨 RIADÓ!</h2><p>${r ? `<b>${r.n} db ${RAIDER_HU[r.type]}</b> közeledik, a célpontjuk: <b>${esc(t.name)}</b>${t.kind === 'airbase' ? ' légibázis' : ''}! ${isSwarm(r.type) ? 'Alacsonyan repülnek, a radar későn látta meg őket.' : 'Kísérővadászokkal jönnek.'}` : 'Azonosítatlan gépek közelednek a bázis felé!'}</p>
      <p>Fuss a gépedhez, és szállj fel, amilyen gyorsan csak tudsz. ${r ? 'Ha elkésel, <b>lebombázzák</b>.' : ''}</p><div class="wm-clock">Az ellenség távolsága: <b>…</b></div>
      <div class="buttons"><button type="button" class="wm-go" id="wm-run">Futás a géphez!</button><button type="button" class="small" id="wm-stay">${r ? 'Nem szállok fel' : 'Kihagyom'}</button>${r && cm.roomCan({ type: 'intercept', raid: r.id }) ? '<button type="button" class="small" id="wm-aroom">👥 A szobával</button>' : ''}</div></div>`;
    this.sound('caution', 0.7); setTimeout(() => this.sound('caution', 0.7), 700);
    const t0 = performance.now(), km0 = r ? 118 : 90;
    const upd = () => { if (!this.root || el.hidden) { clearInterval(this.alertT); return; } const s = (performance.now() - t0) / 1000, km = Math.max(34, km0 - s * 0.7); this.$('.wm-clock b').textContent = `${Math.round(km)} km`; };
    clearInterval(this.alertT); this.alertT = setInterval(upd, 200); upd();
    this.$('#wm-run').onclick = () => { const late = Math.min(100, (performance.now() - t0) / 1000); clearInterval(this.alertT); el.hidden = true; cm.s.alert = null; cm.save(); cm.fireAlert({ ...a, late }); };
    if (this.$('#wm-aroom')) this.$('#wm-aroom').onclick = () => { clearInterval(this.alertT); el.hidden = true; cm.s.alert = null; cm.save(); cm.roomFly({ type: 'intercept', raid: a.raid, front: a.front, foe: a.foe }, { tod: Math.random() < 0.7 ? 'day' : 'night' }); };
    this.$('#wm-stay').onclick = () => { clearInterval(this.alertT); el.hidden = true; cm.s.alert = null; cm.skipAlert(a); this.after(); };
  }

  // a rival's challenge (duel.js)
  duelBox(side) {
    const cm = this.cm, q = cm.duelsOpen().find((x) => x.side === side), el = this.$('.wm-alert'); if (!q) return; const { A, D, rv } = q, free = (cm.s.rank || 0) >= 3, mine = cm.fleetJet(), jets = (this.w.player === 'eu' ? ['gripen', 'typhoon', 'rafale', 'f16'] : ['f16', 'f15', 'f22', 'f35', 'fa18']).filter((k) => k === mine || (free && (this.w.powers[this.w.player].fleet[k] || 0) > 0)), jet = free && jets.includes(this.pick.jet) ? this.pick.jet : mine, o = { type: 'duel', ace: D.id, front: q.front, foe: side };
    this.select(null); this.map.flyTo(D.at[1], D.at[0] - 1.2, 26, 0.9); el.className = 'wm-alert calm duel'; el.hidden = false; if (!this.duelRung) { this.duelRung = true; this.sound('caution', 0.35); }
    el.innerHTML = `<div class="wm-box wm-duelbox"><img src="${portraitUrl(A.portrait)}" alt=""><div><h2>⚔ A ${A.name} kihívott!</h2><p>„${rv.wins > 0 ? 'Egyszer már legyőztelek. Gyere, próbáld meg újra!' : side === 'cn' ? 'Kétszer voltál szerencsés. Most csak te és én – rakéták nélkül, messziről.' : 'Kétszer estem miattad az ejtőernyőbe. Harmadszor nem fogok. Csak te és én.'}”</p>
      <p class="wm-line"><b>${D.at[2]}</b> · ${D.tod === 'night' ? 'éjjel' : 'napnyugtakor'} · ${esc(A.pilot)}, ${A.jets[1] === 'su57' ? 'Szu–57' : 'J–20'}</p><ul><li>Szemből indultok, <b>az első keresztezés előtt tilos lőni</b>.</li><li>Csak gépágyú és hőkövető rakéta, erősítés nincs.</li><li>Ha nyersz, a háborúnak ez a fejezete véget ér – és a festése a tiéd.</li></ul>
      ${jets.length > 1 ? `<div class="wm-jets">${jets.map((k) => `<button type="button" data-dj="${k}" class="${k === jet ? 'on' : ''}">${jetName(k)}</button>`).join('')}</div>` : ''}
      <div class="buttons"><button type="button" class="wm-go" id="wm-duel1">Elfogadom</button><button type="button" class="small" id="wm-duel0">Még nem</button></div></div></div>`;
    for (const x of el.querySelectorAll('[data-dj]')) x.onclick = () => { this.pick.jet = x.dataset.dj; this.duelBox(side); };
    this.$('#wm-duel0').onclick = () => { el.hidden = true; el.className = 'wm-alert calm'; };
    this.$('#wm-duel1').onclick = () => { el.hidden = true; this.sound('squelch', 0.4); cm.flyWar(o, { quick: true, jet: free ? jet : null }); };
  }
  // ------------------------------------------------------------------ the tabs
  showTab(t) {
    if (this.busy) return;
    if (t === 'pol' && (this.cm.s.rank || 0) >= 5) { this.cm.politics(); return; }
    this.tab = t;
    for (const x of this.root.querySelectorAll('[data-tab]')) x.classList.toggle('on', x.dataset.tab === t);
    const el = this.$('.wm-sheet'); el.hidden = t === 'map'; this.root.classList.toggle('sheet', t !== 'map');
    if (t === 'map') return;
    el.innerHTML = `<button type="button" class="wm-cx">✕</button>${{ air: () => this.airHtml(), crew: () => this.crewHtml(), pol: () => this.polHtml(), res: () => this.resHtml() }[t]()}`; el.scrollTop = 0;
    el.querySelector('.wm-cx').onclick = () => this.showTab('map');
    const on = (id, f) => { const e = el.querySelector(id); if (e) e.onclick = f; };
    on('#wm-send', () => this.cm.rosterScreen((this.sel && this.sel.front) || (this.b.order && this.b.order.front) || 'baltic'));
    on('#wm-log', () => this.cm.logbookScreen(() => this.cm.warRoom()));
    for (const x of el.querySelectorAll('[data-w]')) x.onclick = () => { this.cm.toggleWing(Number(x.dataset.w)); this.showTab('crew'); };
    for (const x of el.querySelectorAll('[data-prod]')) x.onclick = () => { (this.w.policy.production = this.w.policy.production || {})[this.w.player] = x.dataset.prod; this.cm.save(); this.showTab('air'); };
  }
  airHtml() {
    const w = this.w, me = w.player, share = landShare(this.b), rank = this.cm.s.rank || 0;
    const one = (id) => {
      const P = w.powers[id], { fleet, exact } = seenFleet(w, id), t = totalFleet(fleet), max = Math.max(...Object.values(fleet), 1), own = id === me, bud = own ? budgetOf(w, id) : null, mo = Math.round(P.morale ?? 100);
      return `<div class="wm-af" style="--c:${POWERS[id].colour}"><h3>${POWERS[id].name}<span>${P.out ? 'kiesett' : own ? 'mi' : REL_HU[sideRel(w, id)]}</span></h3>
        <div class="wm-hp"><span>Harci kedv</span><div class="bar"><i class="${mo > 60 ? '' : mo > 30 ? 'mid' : 'low'}" style="width:${mo}%"></i></div><b>${mo}%</b></div>
        <p>${exact ? '' : '≈'}<b>${t}</b> vadászgép${exact ? '' : ' (becslés)'} · a kezdeti ${Math.min(100, Math.round(t / P.start * 100))}%-a · terület ${Math.round(share[id] * 100)}%</p>
        <div class="wm-types">${Object.entries(fleet).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div><span>${jetName(k)}</span><div class="bar"><i style="width:${v / max * 100}%"></i></div><b>${exact ? '' : '~'}${v}</b></div>`).join('')}</div>
        ${own ? `<h4>Fejlesztés és gyártás</h4><p>Költségvetés: <b>${bud.money} M$</b> (+${bud.income} M$/nap) – havonta kb. <b>${bud.perMonth}</b> új gépre elég. Melyik gyártósor kapja először a pénzt?</p>
          <div class="wm-jets">${Object.keys(POWERS[me].production).map((k) => `<button type="button" ${rank >= 5 ? `data-prod="${k}"` : 'disabled'} class="${(w.policy.production || {})[me] === k ? 'on' : ''}">${jetName(k)} · ${COST[k]} M$ · max ${POWERS[me].production[k]}/hó</button>`).join('')}</div>${rank < 5 ? '<p class="wm-tip">Ezredesi rangtól te döntesz a gyártásról.</p>' : ''}` : `<p class="wm-tip">Bizalom: ${Math.round(trustOf(w, me, id))} / 100</p>`}</div>`;
    };
    return `<h2>Légierő</h2><p class="wm-lead">Ha egy hatalom harci kedve nullára esik, leteszi a fegyvert. A sikeres bevetéseid, a megsemmisített csapatok, elesett bázisok és bombázott gyárak törik meg.</p><div class="wm-grid">${Object.keys(POWERS).sort((a, b) => (b === me) - (a === me)).map(one).join('')}</div>`;
  }
  crewHtml() {
    if (this.cm.watching) return `<h2>A közös század</h2>${squadHtml(this.cm.s)}`;
    const cm = this.cm, s = cm.s, R = cm.roster || (cm.ensureRoster(), cm.roster), rank = s.rank || 0, mate = cm.mate(), W = new Set(s.wingPick || []);
    const ready = R.filter((p) => p.status === 'ready').sort((a, b) => rating(b) - rating(a)), away = R.filter((p) => p.status === 'wounded' || p.status === 'pow'), kia = R.filter((p) => p.status === 'kia');
    const row = (p, pickable) => `<div class="wm-pil${W.has(p.id) ? ' on' : ''}" ${pickable ? `data-w="${p.id}"` : ''}><img src="${portraitUrl(p)}" alt=""><div><b>${RANKS[p.rank]} ${esc(p.name)} „${esc(p.callsign)}”</b><span>${jetName(p.type)} · ${p.sorties} bevetés · ${p.kills} győzelem</span><span>közelharc ${p.dogfight} · rakétás ${p.bvr} · idegek ${p.nerve} · fáradtság ${Math.round(p.fatigue * 100)}%</span></div><em>${p.status === 'ready' ? rating(p) : STATUS_HU[p.status]}</em></div>`;
    return `${s.squad && Object.keys(s.squad).length ? `<h2>A közös század</h2>${squadHtml(s)}` : ''}<h2>Legénység</h2>${mate ? cm.raceLine() : ''}
      <p class="wm-lead">${rank >= 2 ? 'Válaszd ki, kik repüljenek veled (legfeljebb 3). Ha nem választasz, a század jelöli ki őket.' : 'A kísérődet és a vezéredet a század jelöli ki. Századosi rangtól te választhatsz.'}</p>
      ${rank >= 4 ? '<div class="buttons"><button type="button" class="small" id="wm-send">Pilóták kiküldése egy frontra (nélküled)</button></div>' : ''}
      <div class="wm-pils">${ready.slice(0, 24).map((p) => row(p, rank >= 2)).join('')}</div>
      ${away.length ? `<h4>Kórházban vagy fogságban (${away.length})</h4><div class="wm-pils">${away.slice(0, 8).map((p) => row(p, false)).join('')}</div>` : ''}${kia.length ? `<h4>Hősi halottaink (${kia.length})</h4><p>${kia.slice(0, 30).map((p) => `${esc(p.name)} „${esc(p.callsign)}”`).join(' · ')}</p>` : ''}`;
  }
  polHtml() {
    const w = this.w, me = w.player;
    return `<h2>Politika</h2><p class="wm-lead">Szövetséget, tűzszünetet ezredesi rangtól kezdeményezhetsz. A bizalom addig is változik: a közös harc növeli, a lelőtt gépek csökkentik.</p>
      <div class="wm-grid">${Object.keys(POWERS).filter((x) => x !== me).map((id) => { const t = Math.round(trustOf(w, me, id)); return `<div class="wm-af" style="--c:${POWERS[id].colour}"><h3>${POWERS[id].name}<span>${w.powers[id].out ? 'kiesett' : REL_HU[sideRel(w, id)]}</span></h3><div class="wm-hp"><span>Bizalom</span><div class="bar"><i class="${t > 40 ? '' : t > 0 ? 'mid' : 'low'}" style="width:${(t + 100) / 2}%"></i></div><b>${t}</b></div><p>${t >= 60 ? 'Szövetséget köthetnénk velük.' : t > 0 ? 'Óvatosan figyelnek minket.' : 'Ellenségesek velünk.'}</p></div>`; }).join('')}</div>`;
  }
  // what you have hit in the war so far
  tallyHtml() {
    const T = this.cm.s.tally; if (!T) return '';
    const L = [['🛡', T.armour, 'páncélos'], ['⚓', T.ships, 'hajó'], ['📡', T.flak, 'légvédelmi állás'], ['✈', T.parked, 'gép a földön'], ['🏭', T.halls, 'csarnok, tartály'], ['💣', T.bombers, 'bombázó'], ['🤝', T.cas, 'megmentett csapat'], ['🚨', T.shield, 'kivédett támadás'], ['🛸', T.drones, 'drón, robotrepülő'], ['🚀', T.scuds, 'rakétaindító'], ['🚁', T.helos, 'helikopter'], ['🪂', T.lifts, 'szállítógép'], ['🛰', T.awacs, 'AWACS lelőve'], ['👁', T.guards, 'megvédett AWACS'], ['◆', this.cm.s.ops, 'hadművelet']].filter((x) => x[1] > 0);
    return L.length ? `<h4>Amit eltaláltál</h4><div class="wm-tally">${L.map(([i, n, t]) => `<span>${i} <b>${n}</b> ${t}</span>`).join('')}</div>` : '';
  }
  // the two aces who hunt you (aces.js RIVALS)
  rivalsHtml() {
    const s = this.cm.s, L = [['ru', s.rival], ['cn', s.rival2]].filter(([, r]) => r && r.met);
    if (!L.length) return '';
    return `<h4>Riválisaid</h4><div class="wm-rivals">${L.map(([k, r]) => { const A = RIVALS[k]; return `<div class="${r.out ? 'out' : ''}"><img src="${portraitUrl(A.portrait)}" alt=""><b>${A.name}</b><small>${A.pilot} · ${r.out ? 'hadifogságban' : r.duel ? 'párbajra hív' : A.jets[Math.min(1, r.downs)] === 'su57' ? 'Szu–57' : A.jets[Math.min(1, r.downs)] === 'su35' ? 'Szu–35' : 'J–20'}</small><span>találkozás: ${r.met} · lelőttétek: ${r.downs} · ő téged: ${r.wins}</span></div>`; }).join('')}</div>`;
  }
  resHtml() {
    const cm = this.cm, s = cm.s, w = this.w, b = this.b, st = b.stars || {}, sum = Object.values(st).reduce((x, y) => x + y, 0);
    return `<h2>Eredmények</h2><div class="wm-stats"><div><b>${s.sorties || 0}</b>bevetés</div><div><b>${s.kills || 0}</b>légi győzelem</div><div><b>${b.done || 0}</b>teljesített küldetés</div><div><b>★ ${sum}</b>csillag</div><div><b>${s.radioAvg ?? '–'}%</b>rádiófegyelem</div><div><b>${w.day}</b>nap a háborúban</div></div>
      ${this.tallyHtml()}${this.rivalsHtml()}${(s.papers || []).length ? `<h4>Címlapjaid (${s.papers.length})</h4><div class="wm-hist">${s.papers.slice(0, 8).map((q) => `<div><b>${q.day}. nap</b><span>📰 ${esc(q.head)}</span></div>`).join('')}</div>` : ''}
      <h4>Kitüntetések (${(s.awards || []).length})</h4><p>${(s.awards || []).map((a) => `<span class="wm-med">🎖 ${esc(a)}</span>`).join(' ') || 'Még nincs.'}</p>
      <div class="buttons"><button type="button" class="small" id="wm-log">Repülési napló (${(s.logbook || []).length})</button></div>
      <h4>A háború naplója</h4><div class="wm-hist">${w.log.slice(0, 50).map((l) => `<div><b>${l.day}. nap</b><span>${esc(l.text)}</span></div>`).join('') || 'Még üres.'}</div>`;
  }
  // once, for a war that was begun before these came
  whatsNew() {
    const el = this.$('.wm-alert'); el.className = 'wm-alert calm'; el.hidden = false; this.select(null);
    el.innerHTML = `<div class="wm-box"><h2>Újdonságok a háborúban</h2><ul>
      <li>◆ <b>Hadműveletek:</b> egy hadszíntérre kattintva három egymásra épülő küldetést indíthatsz, a végén nagy csapással.</li>
      <li>🛸 <b>Drónrajok és robotrepülők</b> támadják a bázisokat – és 🪂 <b>légideszant</b> szállhat le a hátatokban.</li>
      <li>🛰 <b>AWACS-gépek</b> köröznek az ellenséges frontok mögött: lopakodj oda, és lődd le őket. A mi <b>E–3-asainkat</b> pedig te védheted meg.</li>
      <li>🚀 <b>Ballisztikusrakéta-indítók</b> készülnek a frontok mögött: üsd ki őket, mielőtt lőnek – és hazafelé egy <b>tartálygépről</b> tankolhatsz is.</li>
      <li>🏙 <b>Fővárosok</b> a térképen: Budapest, Varsó, Tajpej és Tokió felé bombázók és drónok indulnak. Igazi utcák és házak várnak: légiriadókor elsötétül a város, és ha átjutnak a bombázók, házak dőlnek romba.</li>
      <li>👥 <b>Haverokkal:</b> nyiss szobát a főmenüben, és a légi csatákat meg a bombázók elfogását együtt repülhetitek – az eredmény a te háborúdba számít.</li>
      <li>⚔ <b>Párbaj:</b> akit kétszer lelősz a riválisaid közül, az kihív – csak ti ketten, a hegyek között.</li>
      <li>🚁 A csatákban <b>harci helikopterek</b> is részt vesznek.</li>
      <li>💣 Csapásra főhadnagytól <b>bombázóval</b> is mehetsz (B–2, B–21, B–1B, B–52), és be is ülhetsz a pilótafülkéjébe.</li></ul>
      <div class="buttons"><button type="button" class="primary" id="wm-ok">Lássuk!</button></div></div>`;
    this.$('#wm-ok').onclick = () => { el.hidden = true; };
  }
  help() {
    const el = this.$('.wm-alert'); el.className = 'wm-alert calm'; el.hidden = false;
    el.innerHTML = `<div class="wm-box"><h2>A hadi tábla</h2><p>Ez a háború élő térképe: a csapatok maguktól harcolnak, naponta mozog a front. <b>Te a bevetéseiddel billented el a mérleget.</b></p>
      <ul><li><b>Húzd</b> a térképet, <b>görgővel</b> közelíts, <b>jobb gombbal</b> forgasd (telefonon két ujjal).</li><li>Kattints egy <b>ellenséges figurára</b>: megtudod, mit lehet ott csinálni, és onnan indul a küldetés.</li>
      <li>Saját, harcban álló csapatra kattintva <b>támogathatod</b> őket. Szaggatott vonal: bombázók úton – elfoghatod vagy kísérheted őket.</li><li>A <b>★ PARANCS</b> a főparancsnokság kérése: több jutalom.</li><li>◆ <b>Hadművelet:</b> válassz egy hadszínteret a bal oldali listából, és indíts el egy háromlépéses műveletet.</li>
      <li>👥 <b>Haverokkal:</b> ha nyitott szobád van (főmenü → Haverokkal), a küldetés kártyáján zöld „A szobával” gomb jelenik meg.</li>
      <li>Ha egy ország <b>harci kedve</b> elfogy, megadja magát.</li></ul><div class="buttons"><button type="button" class="primary" id="wm-ok">Értem</button></div></div>`;
    this.$('#wm-ok').onclick = () => { el.hidden = true; };
  }
}
void isStrike; void pickOrder; void orderStale; void working; void FRONT_IN;
