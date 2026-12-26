// The war together: a room has one war map.  The host's map (his career's war, the Hungarian war or the common one, CoopWar) is
// sent to everybody in pieces ('cw') whenever it changes; the others see it live in the same room (WarWatch), look round on it
// and propose a mission.  The host starts it, everybody flies it (front.js, roomstrike.js), and after it everybody is back at
// the map, with a report and the common squadron: missions, victories and ranks of every pilot by name.
import { CareerMode } from './careermode.js';
import { newWar } from './campaign.js';
import { boardOf, pickOrder } from './warboard.js';
import { makeRoster } from './roster.js';
import { squadHtml, squadBook, reportRows, clean } from './squad.js';
import { room } from './net.js';

const K = { s: 'dogfight-coop-career', r: 'dogfight-coop-roster', w: 'dogfight-coop-war' }, $ = (id) => document.getElementById(id), PIECE = 12000, MAX = 900000;
// ------------------------------------------------------------------ a war of the room's own
export class CoopWar extends CareerMode {
  load() { const get = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }; this.s = get(K.s); this.roster = get(K.r); this.war = get(K.w); }
  save() { try { localStorage.setItem(K.s, JSON.stringify(this.s)); if (this.roster) localStorage.setItem(K.r, JSON.stringify(this.roster)); if (this.war) localStorage.setItem(K.w, JSON.stringify(this.war)); } catch (e) { /* private mode */ } }
  // America and Europe side by side against Russia and China, from the first day of the war
  freshWar() { const w = newWar('us', Math.floor(Math.random() * 1e9)); w.trust['eu-us'] = 80; w.allied['eu-us'] = true; w.war['eu-us'] = false; w.started = true; boardOf(w); pickOrder(w); return w; }
  fleetJet() { const p = this.jet ? this.jet() : 'f16'; return ['f16', 'f35', 'fa18', 'f15', 'f22', 'gripen', 'typhoon', 'rafale'].includes(p) ? p : 'f16'; }
  reset() { this.s = this.war = this.roster = null; if (this.map) { this.map.close(); this.map = null; } for (const k of Object.values(K)) localStorage.removeItem(k); }
  begin(name) {
    if (this.s && this.s.alive && this.war && !this.war.over) { this.s.name = name || this.s.name; return; } this.reset();
    this.s = { stage: 'ww3', name: name || 'Pilóta', callsign: 'VIPER', permadeath: false, nation: 'us', branch: 'af', jet: null, portrait: 0, lessons: ['radio1', 'radio2', 'radio3', 'radio4', 'radio5', 'radio6', 'radio7'], rank: 1, wings: true, fullSorties: 1, sorties: 0, kills: 0, awards: [], alive: true, qra: 0, radio: [], logbook: [{ n: 0, title: 'A közös század megalakult', won: true, kills: 0, status: 'ok', text: '' }], seenMap: true, newsV: 99, squad: {} };
    this.war = this.freshWar(); this.ensureRoster(); this.save();
  }
  ensureRoster() { if (!this.roster) this.roster = makeRoster('us', 240, Math.floor(Math.random() * 1e6)); this.save(); }
  enlist() { this.begin(this.nameOf ? this.nameOf() : 'Pilóta'); this.warRoom(); }
  medalName(n) { return n; }
}

// ------------------------------------------------------------------ what a guest sees: the host's war, nothing of it is kept here
export class WarWatch extends CareerMode {
  constructor(share) { super(async () => null); this.share = share; }
  load() { this.s = null; this.war = null; this.roster = null; }
  save() {} saveLog() {} passDays() {} ensureRoster() { this.roster = this.roster || []; }
  get watching() { return true; }
  roomKind() { return false; } roomCan() { return 0; } duelsOpen() { return []; } mate() { return null; } planFlight() { return { leadId: null, wingIds: [] }; } fleetJet() { return 'f16'; } flyWar() {} politics() {} render() { this.warRoom(); }
  warRoom() { if (!this.war) return; if (this.war.over) { this.root.hidden = true; } super.warRoom(); }
  warEnd() { this.frame(`<h1>Vége a háborúnak</h1><p>${this.war.over && this.war.over.player ? 'Győztetek! Az ellenség letette a fegyvert.' : 'A háború véget ért – ezúttal nélkületek.'}</p><h3>A közös század</h3>${squadHtml(this.s)}`, 'Közös háború'); }
  close() { this.root.hidden = true; if (this.map) this.map.close(); this.share.left(); }
}

// ------------------------------------------------------------------ the two ends of the wire
// o: { hosts: the wars this machine can show, home(): back to the room's window, free(): not flying just now, hide(): the menus away }
export class WarShare {
  constructor(o) {
    this.o = o; this.v = 0; this.sent = ''; this.live = false; this.parts = null; this.watch = new WarWatch(this); this.away = false; this.repT = null;
    room.on('cw', (m, f) => this.got(m, f)); setInterval(() => this.tick(), 700);
  }
  get host() { return room.open && room.role === 'host'; }
  get guest() { return room.open && room.role !== 'host'; }
  // the war map that is open here
  shown() { return this.o.hosts.find((c) => c.map && c.map.isOpen) || null; }
  // ---- the host
  tick() {
    if (!room.open) { if (this.live || this.data) { this.live = false; if (this.data) this.watch.root.hidden = true; this.data = null; this.waiting = false; this.sent = ''; if (this.watch.map) this.watch.map.close(); } return; } if (!this.host || room.members.size < 2) { this.sent = ''; return; }
    const cm = this.shown(); if (!cm || !cm.war || !cm.war.board) { if (this.live && !this.fly && this.o.free() && !this.o.hosts.some((c) => !c.root.hidden)) { this.live = false; this.sent = ''; room.send({ t: 'cw', k: 'x' }); } return; }
    const s = cm.s || {}, txt = JSON.stringify({ war: cm.war, s: { name: s.name, callsign: s.callsign, nation: s.nation, branch: s.branch, rank: s.rank, sorties: s.sorties, kills: s.kills, portrait: s.portrait, awards: (s.awards || []).slice(0, 12), squad: s.squad || {}, seenMap: true, newsV: 99, alive: true, stage: 'ww3', lessons: [], radio: [] } });
    this.live = true; if (txt !== this.sent) { this.sent = txt; this.push(); } const q = JSON.stringify(cm.map.sel || null); if (q !== this.selWas) { this.selWas = q; room.send({ t: 'cw', k: 's', sel: cm.map.sel || null }); }
  }
  push(dst = null) { const n = Math.ceil(this.sent.length / PIECE), v = ++this.v; for (let i = 0; i < n; i++) room.send({ t: 'cw', k: 'w', v, i, n, d: this.sent.slice(i * PIECE, (i + 1) * PIECE), ...(dst ? { dst } : {}) }); }
  // the report of a mission flown together: into the squadron's book, and to the others
  report(cm, m, r, stars, lines) {
    this.fly = false; { const seen = {}; for (const x of r.rows || []) { const n = clean(x.name, 16) || 'Pilóta', k = seen[n] = (seen[n] || 0) + 1; x.name = k > 1 ? `${n} ${k}` : n; } }          // (two of the same name)
    const up = squadBook(cm.s, r), rows = (r.rows || []).slice(0, 8).map((x) => ({ n: clean(x.name, 20), k: x.k || 0, g: x.g || 0, d: x.d || 0 })); cm.save(); room.send({ t: 'cw', k: 'r', title: clean(m.title, 80), won: !!r.won, st: stars, l: (lines || []).slice(0, 6).map((x) => clean(String(x).replace(/<[^>]*>/g, ''), 160)), rows, up: up.slice(0, 8) }); return { up, rows };
  }
  rowsHtml(r) { return reportRows(r); }
  // ---- both
  got(m, from) {
    if (!m || typeof m.k !== 'string') return;
    if (this.host) {
      if (m.k === '?' && this.live && this.sent) this.push(from);
      if (m.k === 'p') { const cm = this.shown(), sel = this.sel(m.sel); if (cm && sel) cm.map.proposal(clean((room.members.get(from) || {}).n || 'Pilóta', 16), sel); }
      return;
    }
    if (from !== 'p0') return;
    if (m.k === 'w') {
      if (!Number.isInteger(m.n) || m.n < 1 || m.n * PIECE > MAX || !Number.isInteger(m.i) || m.i < 0 || m.i >= m.n || typeof m.d !== 'string' || m.d.length > PIECE) return; if (!this.parts || this.parts.v !== m.v) this.parts = { v: m.v, n: m.n, a: [], c: 0 }; const P = this.parts; if (P.a[m.i] === undefined) { P.a[m.i] = m.d; P.c++; } if (P.c < P.n) return; this.parts = null;
      let d; try { d = JSON.parse(P.a.join(''), (_, v) => (typeof v === 'string' ? v.replace(/[<>&"]/g, '') : v)); } catch (e) { return; } if (!d || !d.war || !d.s || !d.war.board || !Array.isArray(d.war.board.units) || !d.war.powers) return; const first = !this.data; this.data = d; const w = this.watch; w.war = d.war; w.s = d.s;
      if (w.map && w.map.isOpen) w.map.update(); else if (first || !this.away) this.show(); if (first) this.o.changed();
    } else if (m.k === 's') { const u = this.watch.map, sel = this.sel(m.sel); if (u && u.isOpen && sel) u.follow(sel); }
    else if (m.k === 'x') { this.data = null; this.waiting = false; if (this.o.free()) this.watch.root.hidden = true; if (this.watch.map) this.watch.map.close(); this.o.changed(); if (this.o.free() && !this.away && $('quick').hidden) this.o.home(); }
    else if (m.k === 'r') { this.last = { title: clean(m.title, 80), won: !!m.won, st: Math.max(0, Math.min(3, m.st | 0)), l: (Array.isArray(m.l) ? m.l : []).slice(0, 6).map((x) => clean(x, 160)), up: (Array.isArray(m.up) ? m.up : []).slice(0, 8).map((x) => clean(x, 60)), rows: (Array.isArray(m.rows) ? m.rows : []).slice(0, 8).map((x) => ({ n: clean(x && x.n, 20), k: (x && x.k) | 0, g: (x && x.g) | 0, d: (x && x.d) | 0 })) }; if (this.waiting) this.showReport(); }
  }
  sel(q) { return q && typeof q === 'object' ? Number.isInteger(q.unit) ? { unit: q.unit } : Number.isInteger(q.raid) ? { raid: q.raid } : typeof q.front === 'string' && /^\w{2,14}$/.test(q.front) ? { front: q.front } : null : null; }
  propose(sel) { room.send({ t: 'cw', k: 'p', sel }); }
  // ---- a guest
  hello() { if (this.guest) room.send({ t: 'cw', k: '?' }); }
  show() { if (!this.data || !this.o.free()) return; this.away = false; this.o.hide(); this.watch.warRoom(); }
  left() { this.away = true; this.o.home(); }
  // the mission is over: to the report as soon as the host has sent it, then to the map; without a common map to the room's window
  back() {
    if (!this.data) return false; this.o.hide(); this.waiting = true; if (this.last) this.showReport(); else { this.watch.frame('<h1>A jelentés készül…</h1><p class="hint">A szoba gazdája még a térképasztalnál összegzi a küldetést.</p><div class="buttons"><button type="button" class="primary" id="cw-map">A térképhez ▶</button></div>', 'Közös háború'); $('cw-map').onclick = () => this.toMap(); } return true;
  }
  showReport() {
    const r = this.last; this.last = null; this.waiting = false; this.watch.frame(`<h1>${r.title} – ${r.won ? 'SIKER' : 'nem sikerült'}</h1><div class="wm-result"><div class="big">${[0, 1, 2].map((i) => `<i class="${i < r.st ? 'on' : ''}">★</i>`).join('')}</div></div>${reportRows(r)}<div class="buttons"><button type="button" class="primary" id="cw-map">A térképhez ▶</button></div>`, 'Közös háború · jelentés'); $('cw-map').onclick = () => this.toMap();
  }
  toMap() { this.waiting = false; this.watch.root.hidden = true; if (this.data) this.show(); else this.o.home(); }
}
