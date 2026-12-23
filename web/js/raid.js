// The bombers' sorties of the war.
//   raid    (kind 'raid')    enemy bombers with an escort are on their way to your base (or carrier): climb, get to them
//                            and stop them before they let go.  A clock runs from the alarm; who gets through really
//                            bombs the place.  Your own base's missiles and guns help when they are near.
//   escort  (kind 'escort')  two or three B-52s / B-1Bs (or an ally's) fly to a real target: keep the interceptors off
//                            them until they have dropped and turned for home
// Both are a Mission (your flight, the radio, backup); bombers fly with BomberPilot (strikeai.js).
import { V, add, mul, norm, clamp, len, sub, DEG } from './util.js';
import { Mission } from './mission.js';
import { AIPilot } from './ai.js';
import { BANDITS } from './specs.js';
import { GroundForces } from './ground.js';
import { pickSite, buildTarget, SURFACE } from './sites.js';
import { BomberPilot, hunterOf } from './strikeai.js';
import { CityGuard, TOWNS } from './city.js';

const mmss = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;

export class RaidMission extends Mission {
  constructor(g, m, onEnd) {
    const list = (m.red || []).filter((r) => !(BANDITS[r.type] || {}).bomber);
    super(g, { ...m, red: m.kind === 'escort' ? list : [] }, onEnd);          // (a raid's escort comes with its bombers)
    this.escortList = list;
    const own = this.own = m.kind === 'escort', T = g.terrain;
    this.n = m.raid ? m.raid.n : 3; this.type = m.raid && m.raid.type === 'strike' ? 'rafale' : m.raid && BANDITS[m.raid.type] ? m.raid.type : own ? 'b52' : 'tu95';
    this.bombs = []; this.gone = 0; this.dropped = 0; this.turned = 0; this.down = 0; this.airT = null;
    this.spec = BANDITS[this.type]; this.fast = this.spec.bomber ? Math.min(255, 300 * (this.spec.mach || 0.75) * 0.92) : 250;
    const home = own ? this.P : g.opts.carrierStart && g.carrier && g.carrier.active !== false ? V(g.carrier.x, g.carrier.y, 20) : V(T.airfield.x + 210, T.airfield.y + 120, T.airfield.elevation), base = this.base = own ? home : this.aimAt(home);
    if (this.city) { this.town = this.city.t; const n = this.town.en; this.lines = { none: `all of them stopped. ${n} is safe, outstanding!`, few: `most of them stopped. Light damage in ${n}.`, bad: `${n} is hit hard. RTB.` }; this.placeOver(); }
    if (!own) {
      // how far out they are when the clock starts: the alarm gives about four minutes, what you waited is gone
      const arrive = Math.max(130, (m.arrive || 265) - (m.late || 0)), room = this.room(base, this.dir), fall = this.fast * 36;
      this.clock = arrive; this.startD = Math.min(room, this.fast * arrive + fall); this.delay = Math.max(0, arrive - (this.startD - fall) / this.fast);
      this.area = { x: base.x + this.dir.x * 16000, y: base.y + this.dir.y * 16000, r: 16000, engage: 42000 };
      g.nav.zone = { x: this.area.x, y: this.area.y, r: 12000, engage: 30000, label: 'BOMBÁZÓK ÚTJA' };
      for (const a of this.blue) if (a.pilot && a.pilot.area) a.pilot.area = this.area;
      this.escorts = [];
    } else { this.delay = 0; this.clock = null; }
    this.transit = own ? { r: 15000, z: 6000, name: 'A BOMBÁZÓKKAL' } : { r: 9000, z: 6800, name: 'A BOMBÁZÓK FELÉ' };
    this.render();
  }
  aimAt(home) { const id = this.m.raid && this.m.raid.city; if (!id || !TOWNS[id] || !this.g.worldInfo) return home; this.city = new CityGuard(this.g, id, this.dir); return this.city.at; }
  // an air start: over the town, towards them
  placeOver() {
    if (!this.m.airborne) return; const p = this.p, b = this.base, d = this.dir, q = p.fm.pos, o = V(b.x - d.x * 5200 - d.y * 1500 - q.x, b.y - d.y * 5200 + d.x * 1500 - q.y, 0);
    for (const a of new Set([p, ...this.blue])) { a.fm.pos = add(a.fm.pos, o); const h = this.g.terrain.height(a.fm.pos.x, a.fm.pos.y) + 700; if (a.fm.pos.z < h) a.fm.pos.z = h; } this.g.cam.reset(p);
  }                          // (para.js: they do not come for the base itself)
  // how far it is from a point to the edge of the map in a direction
  room(p, d) { const lim = this.g.terrain.half - 5500; let t = 1e9; if (Math.abs(d.x) > 1e-3) t = Math.min(t, ((d.x > 0 ? lim : -lim) - p.x) / d.x); if (Math.abs(d.y) > 1e-3) t = Math.min(t, ((d.y > 0 ? lim : -lim) - p.y) / d.y); return Math.max(15000, t); }
  fightAt(f, dir, lim) {
    if (this.m.kind !== 'escort') return super.fightAt(f, dir, lim);
    // the target of our bombers: a real site, as in a strike
    const g = this.g, m = this.m, T = g.terrain, kind = this.tkind = m.target || 'airbase', skill = { easy: 0.25, normal: 0.55, hard: 0.8, ace: 1 }[m.skill] ?? 0.55;
    const gf = this.gf = g.world.ground = new GroundForces(T, Math.floor(Math.random() * 1e9), { skill: skill * 0.7 }); gf.time = g.world.time;
    const made = g.worldInfo && g.worldInfo.site && g.worldInfo.site.kind === kind ? g.worldInfo.site : null;
    let p = made || pickSite((x, y) => T.rawHeight(x, y), T.half, f, m.bearing ?? 1, kind);
    if (!p) { const q = SURFACE[kind] === 'sea' ? gf.findSea(f.x + dir.x * 26000, f.y + dir.y * 26000, 16000) : gf.findLand(f.x + dir.x * 26000, f.y + dir.y * 26000, 9000); p = { x: q[0], y: q[1] }; }
    this.site = buildTarget(gf, kind, p, { dir: norm(V(p.x - f.x, p.y - f.y, 0), dir), size: 1, sams: 0, foe: m.foe, raider: m.raider || null, jets: (m.red || []).map((r) => r.type) });
    this.guardArea = { x: this.site.x, y: this.site.y, r: 14000, engage: 34000 };
    return V(this.site.x, this.site.y, 0);
  }
  // escort: the interceptors wait beyond the target; raid: the escort's jets are put beside their bombers (spawnBombers)
  guardAt(k) {
    const a = Math.atan2(this.dir ? this.dir.x : 0, this.dir ? this.dir.y : 1), P = this.P, own = this.m.kind === 'escort', back = own ? 9000 + (k % 3) * 1500 : 16000;
    return { x: P.x + Math.sin(a) * back + Math.cos(a) * ((k % 5) - 2) * 2600, y: P.y + Math.cos(a) * back - Math.sin(a) * ((k % 5) - 2) * 2600, z: 6500 + (k % 3) * 600 };
  }
  // your flight goes for the bombers first
  pilotFor(a, kind) { super.pilotFor(a, kind); if (this.m.kind !== 'escort') hunterOf(a.pilot, 0.45); }
  briefLine() {
    const cs = this.g.radio.callsign, m = this.m;
    if (m.brief) return m.brief;
    const n = m.raid ? m.raid.n : 3, nm = (BANDITS[(m.raid || {}).type === 'strike' ? 'rafale' : (m.raid || {}).type] || BANDITS.tu95).short;
    if (m.kind === 'escort') return `${cs}, Magic: ${n} ${nm} are on their way to the target. Stay with them, keep the fighters off.`;
    return `${cs}, Magic: ${n} ${nm} inbound for ${m.raid && TOWNS[m.raid.city] ? TOWNS[m.raid.city].en : this.g.opts.carrierStart ? 'the boat' : 'home plate'}, bearing ${String(Math.round(((Math.atan2(this.dir.x, this.dir.y) / DEG) + 360) % 360)).padStart(3, '0')}, with escort. Buster, buster!`;
  }
  spawnBombers() {
    const g = this.g, T = g.terrain, own = this.own, d = this.dir, side = V(d.y, -d.x, 0), team = own ? 'blue' : 'red', low = this.alt, alt = low || (own ? 6200 : this.type === 'tu22m' ? 5600 : 6600), Pilot = this.Pilot || BomberPilot;
    const from = own ? this.ownStart() : add(V(this.base.x, this.base.y, 0), mul(d, this.startD)), hdg = own ? Math.atan2(this.P.x - from.x, this.P.y - from.y) : Math.atan2(-d.x, -d.y);
    const fwd = V(Math.sin(hdg), Math.cos(hdg), 0), right = V(fwd.y, -fwd.x, 0), lim = T.half - 3500, exit = own ? V(this.home.x - d.x * 30000, this.home.y - d.y * 30000, 0) : V(this.base.x + d.x * 60000 + side.x * 30000, this.base.y + d.y * 60000 + side.y * 30000, 0);
    const spots = this.targets();
    for (let i = 0; i < this.n; i++) {
      const row = Math.floor((i + 1) / 2), s = i === 0 ? 0 : (i % 2 ? 1 : -1) * row * 420, x = clamp(from.x + right.x * s - fwd.x * row * 420, -lim, lim), y = clamp(from.y + right.y * s - fwd.y * row * 420, -lim, lim), z = Math.max(alt, T.height(x, y) + (low ? 1200 : 2500)) + row * 60;
      const ac = this.mk(this.spec, team, V(x, y, z), hdg, `${this.spec.short} ${i + 1}`);
      ac.fm.vel = mul(fwd, this.fast * 0.96); ac.raider = !own; ac.power = own ? 'us' : this.m.foe; if (own) { ac.escortee = true; ac.tag = `${this.spec.short} ${i + 1}`; }
      const t = spots[i % spots.length];
      new Pilot(ac, { target: V(t.x, t.y, t.z || 0), alt: z, exit: V(clamp(exit.x, -lim, lim), clamp(exit.y, -lim, lim), 0), skill: { easy: 0.2, normal: 0.45, hard: 0.7, ace: 0.9 }[this.m.skill] ?? 0.45, spread: own ? 45 : 70,
        onDrop: (a, why) => this.letGo(a, why), onGone: (a) => this.left_(a), onJump: (q, v) => this.jumped && this.jumped(q, v) });
      this.bombs.push(ac); (own ? this.blue : this.red).push(ac);
    }
    if (!own) {
      // the escort: in front and to the sides of them
      const q = this.bombs[0].pos;
      this.escortArea = { x: q.x, y: q.y, r: 2600, engage: 15000 };
      const flat = []; for (const grp of this.escortList) for (let i = 0; i < grp.n; i++) flat.push(grp);
      this.escorts = flat.map((grp, i) => { const s = (i % 2 ? 1 : -1) * (900 + 500 * Math.floor(i / 2)); const a = this.spawnRed({ ...grp, at: { x: q.x + right.x * s + fwd.x * 1200, y: q.y + right.y * s + fwd.y * 1200, z: q.z + 500 }, area: this.escortArea }); a.fm.vel = mul(fwd, 240); return a; });
      this.say('awacs', `${g.radio.callsign}, Magic: bombers, ${this.n} ${this.spec.short}, bearing ${this.bearingTo(this.bombs[0])}, ${Math.round(len(sub(this.bombs[0].pos, this.p.pos)) / 1852)} miles, angels ${Math.round(alt / 304.8)}. Commit!`, 200);
    } else for (const a of this.red) if (a.pilot) hunterOf(a.pilot, 0.42);
    this.launched = true;
    this.render();
  }
  // our bombers come in from behind the base, high, when you are up
  ownStart() { const f = this.home, d = this.dir, b = this.room(V(f.x, f.y, 0), mul(d, -1)); return add(V(f.x, f.y, 0), mul(d, -Math.min(13000, b * 0.6))); }
  targets() {
    if (this.own) { const L = this.site.units.filter((u) => u.team === 'red' && u.def.primary); return L.length ? L.filter((_, i) => i % Math.max(1, Math.floor(L.length / this.n)) === 0).map((u) => u.pos) : [this.P]; }
    if (this.city) { if (!this.aims) { const L = this.city.spots.slice(), a = []; while (L.length) a.push(L.splice(Math.floor(Math.random() * Math.min(5, L.length)), 1)[0]); this.aims = a; } return this.aims; }
    if (this.g.opts.carrierStart) return [this.base];
    const f = this.g.terrain.airfield, z = f.elevation;
    return [[205, 430], [0, 300], [240, 60], [0, -500], [300, 250], [120, -100]].map(([x, y]) => V(f.x + x, f.y + y, z));          // hangar row, runway, apron
  }
  letGo(a, why) {
    const g = this.g;
    if (why === 'drop') {
      this.dropped++; a.dropped = true;
      if (this.own) this.say('awacs', `${this.spec.callsign} ${this.bombs.indexOf(a) + 1}, bombs away!`, 100);
      else { this.say('awacs', `${g.radio.callsign}, Magic, a bomber got through! Bombs in the air, ${this.town ? this.town.en : 'home plate'} is about to be hit!`, 200); g.hud.message('EGY BOMBÁZÓ LEDOBTA A BOMBÁIT!', 'bad', 5, 'raid'); }
    } else { this.turned++; a.turned = true; if (!this.own) g.hud.message('EGY BOMBÁZÓ VISSZAFORDULT – sikerült elkergetni', 'good', 4, 'raid'); }
    this.render();
  }
  left_(a) { a.left = true; const w = this.g.world; w.aircraft = w.aircraft.filter((x) => x !== a); a.alive = false; a.crashed = true; }
  event(kind, d) {
    super.event(kind, d);
    if (kind === 'explosion' && this.city && !this.city.quiet && d.ground && d.kind === 'strike') { const n = this.city.blast(d.pos, d.size || 1); if (n) this.g.hud.message(`TALÁLAT: ${n.toUpperCase()}`, 'bad', 4, 'raid3'); }
    if (kind !== 'kill' || !this.bombs || !this.bombs.includes(d.victim)) return;
    this.down++;
    if (!d.victim.dropped && !d.victim.turned) this.stopped = (this.stopped || 0) + 1;
    if (!this.own && d.killer === this.p) this.g.hud.splash('BOMBÁZÓ LELŐVE', `még ${this.active().length} tart ${this.town ? this.town.name : 'a bázis'} felé`, 1.6);
    if (this.own) { this.say('awacs', `${this.g.radio.callsign}, Magic, we lost a bomber!`, 300); this.g.hud.message('EGY BOMBÁZÓNKAT LELŐTTÉK', 'bad', 5, 'raid'); }
    this.render();
  }
  active() { return this.bombs.filter((a) => a.alive && !a.dropped && !a.turned); }          // still coming, bombs aboard
  endStep(dt, reds) {
    const g = this.g, p = this.p;
    if (this.airT === null && !p.onGround) this.airT = this.t;
    if (this.clock !== null) this.clock -= dt;
    if (!this.launched && (this.own ? this.airT !== null && this.t - this.airT > 6 : this.t >= this.delay)) this.spawnBombers();
    if (!this.launched) return false;
    if (this.phase === 'ingress' && this.bombs.some((a) => len(sub(a.pos, p.pos)) < 14000)) this.phase = 'merge';
    const act = this.active();
    // near the base you hear its siren when they are nearly there
    if (!this.own && !this.wail) { const e = this.eta(); if (e !== null && e < 50 && Math.hypot(p.pos.x - (this.city ? this.base : this.home).x, p.pos.y - (this.city ? this.base : this.home).y) < 9000) { this.wail = true; if (g.tutorial && g.tutorial.siren) g.tutorial.siren(); } }
    // the escort stays with its bombers until somebody comes near
    if (!this.own && this.bombs.length) {
      const q = (act[0] || this.bombs.find((a) => a.alive) || {}).pos;
      if (q) { this.escortArea.x = q.x - this.dir.x * 1500; this.escortArea.y = q.y - this.dir.y * 1500; }
      if (this.escortT === undefined || this.t - this.escortT > 4) { this.escortT = this.t; for (const a of this.escorts) if (a.alive && a.pilot && a.pilot.state === 'patrol' && q) a.pilot.waypoint = V(q.x - this.dir.x * 3500 + (Math.random() - 0.5) * 2400, q.y - this.dir.y * 3500 + (Math.random() - 0.5) * 2400, q.z + 500); }
    }
    if (this.own && this.escortT === undefined && this.launched) this.escortT = this.t;
    if (!act.length) {
      this.doneT = this.doneT ?? this.t;
      const wait = this.own ? (this.dropped ? 42 : 3) : this.dropped ? (this.city ? 54 : 40) : 3;          // (the bombs of the last one are still falling)
      if (this.t - this.doneT > wait) {
        if (this.own) {
          const ok = this.dropped > 0;
          this.say('awacs', ok ? `${g.radio.callsign}, Magic, target destroyed, the bombers are heading home. Good escort!` : `${g.radio.callsign}, Magic, the raid is off. RTB.`, 300); this.finish(ok, ok ? null : 'bombers_lost');
        } else {
          const ok = this.dropped <= Math.floor(this.n * 0.4), L = this.lines || { none: 'all bombers stopped. Home plate is safe, outstanding!', few: 'most of them stopped. Damage at home plate is light.', bad: 'home plate is hit hard. RTB.' };
          this.say('awacs', `${g.radio.callsign}, Magic, ${this.dropped === 0 ? L.none : ok ? L.few : L.bad}`, 300);
          this.finish(ok, ok ? null : 'bombed');
        }
        return true;
      }
    }
    if (this.t > 16 * 60) { this.finish(this.own ? this.dropped > 0 : this.dropped === 0, 'timeout'); return true; }
    if (Math.floor(this.t) !== Math.floor(this.t - dt)) this.render();
    void reds;
    return false;
  }
  // seconds until the first one lets go
  eta() { if (!this.launched) return this.clock; const L = this.active().map((a) => (a.pilot && a.pilot.eta !== undefined ? a.pilot.eta : null)).filter((x) => x !== null); return L.length ? Math.min(...L) : null; }
  extra() {
    return { ...(this.city ? { city: { id: this.city.id, name: this.town.name, acc: this.town.acc, hit: this.city.hit.slice(), health: this.city.health(), homes: this.city.homes } } : {}), bombers: this.n, bombersThrough: this.dropped, bombersLost: this.own ? this.down : 0, bombersDown: this.own ? 0 : this.down, time: this.t - (this.airT || 0), raider: this.type,
      targets: this.site ? this.site.units.filter((u) => u.team === 'red' && u.def.primary).length : 0, destroyed: this.site ? this.site.units.filter((u) => u.team === 'red' && u.def.primary && u.deadAt !== null).length : 0 };
  }
  render() {
    if (this.quiet || !this.panel || !this.bombs) return;
    const m = this.m, own = this.own, e = this.eta(), act = this.launched ? this.active().length : this.n, reds = this.red.filter((a) => a.alive && !a.raider).length;
    const task = own ? (this.launched ? `Bombázóink: ${this.bombs.filter((a) => a.alive || a.left).length} / ${this.n}${e !== null ? ` · célba érnek: <b>${mmss(e)}</b>` : ' · hazafelé tartanak'}` : 'Szállj fel – a bombázók a bázis felett várnak rád')
      : act ? `<b>${act}</b> bombázó tart ${this.town ? `${this.town.name} felé` : 'ide'} · bombák: <b>${mmss(e ?? 0)}</b>` : this.dropped ? 'Mindjárt becsapódnak a bombák…' : 'Mindet megállítottátok!';
    this.panel.innerHTML = `<div class="tut-head"><span>${m.title || 'Bevetés'}</span></div><h3>${own ? 'Bombázóink kísérése' : this.town ? `${this.town.name} védelme` : 'Bombázók elfogása'}</h3>
      <p>${own ? 'Maradj a bombázók közelében, és tartsd távol tőlük az elfogó vadászokat.' : `${this.spec.name}: hátulról a farok-lövész visszalő – oldalról, alulról vagy szemből támadj. A megsérült bombázó visszafordul.`}</p>
      <div class="tut-task ${this.over ? 'done' : !own && act && e !== null && e < 60 ? 'alarm' : ''}"><b>${this.over ? (this.result && this.result.won ? 'KÉSZ' : 'VÉGE') : 'FELADAT'}</b>${task}</div>
      <div class="tut-foot">${own ? `Ellenséges vadászok: ${reds}` : `Lelőve: ${this.down} · visszafordult: ${this.turned} · átjutott: ${this.dropped} · kísérők: ${reds}${this.city ? ` · <b>${this.town.name}: ${this.city.health()}%</b>` : ''}`} · erősítés: <kbd>I</kbd> REQUEST BACKUP</div>`;
  }
}
void AIPilot;
