// A swarm on its way to your base: Geran-2 drones, slow and low and many, and cruise missiles that hug the ground and come
// in fast (the war map launches it: warboard.js).  A raid (raid.js) whose attackers are the bombs themselves: they fly on
// rails (SwarmPilot: no flight model), whoever gets through dives on the hangars.  The guns and missiles of the base help.
import { V, add, mul, len, clamp, DEG, qheading } from './util.js';
import { RaidMission } from './raid.js';
import { TOWNS } from './city.js';
import { Ordnance } from './ground.js';
import { AG_WEAPONS, BANDITS } from './specs.js';

export const SWARM = { geran: 1, kh101: 1, cj20: 1 };
const WAR = AG_WEAPONS['Mk 82'];

// flies a line over the ground to its target; o: { target, agl, speed, wobble, onHit(ac) }
export class SwarmPilot {
  constructor(ac, o) {
    this.ac = ac; this.o = o; this.t = Math.random() * 9; ac.pilot = this; ac.passive = true;
    if (ac.radar.on) ac.radar.togglePower();
    const fm = ac.fm; fm.gearDown = false; fm.gearPos = 0; fm.engine = 0.7;
    // on rails: its speed is where it goes; shot down it falls
    fm.step = (dt) => {
      fm.contactEvent = null; fm.onGround = false; fm.gLoad = 1; fm.mach = len(fm.vel) / 330; fm.ias = Math.min(len(fm.vel), 90);
      if (!ac.alive) { fm.vel.z -= 9.81 * dt; fm.vel.multiplyScalar(1 - 0.12 * dt); }
      fm.pos = add(fm.pos, mul(fm.vel, dt)); const h = Math.atan2(fm.vel.x, fm.vel.y) / DEG, p = Math.atan2(fm.vel.z, Math.hypot(fm.vel.x, fm.vel.y)) / DEG; fm.quat = qheading(h, p);
    };
  }
  get left() { return Math.hypot(this.o.target.x - this.ac.pos.x, this.o.target.y - this.ac.pos.y); }
  get eta() { return this.left / this.o.speed; }
  think() {}
  fly(dt, world) {
    const ac = this.ac, o = this.o, P = ac.pos, T = world.terrain, d = this.left; this.t += dt;
    if (d < 30 || P.z < T.height(P.x, P.y) + 1.5) { o.onHit(ac); return; }
    let dir = V((o.target.x - P.x) / d, (o.target.y - P.y) / d, 0);
    if (d > 2500) { const w = Math.sin(this.t * o.wobble) * 0.16; dir = V(dir.x * Math.cos(w) - dir.y * Math.sin(w), dir.x * Math.sin(w) + dir.y * Math.cos(w), 0); }
    const dive = o.agl * (o.speed > 120 ? 2.6 : 1.5), s = o.speed;
    let vz;
    if (d < dive) vz = (o.target.z - P.z) / Math.max(0.3, d / s);                                       // the last bit: down on it
    else { const z = Math.max(0, T.height(P.x, P.y), T.height(P.x + dir.x * s * 3, P.y + dir.y * s * 3), T.height(P.x + dir.x * s * 6, P.y + dir.y * s * 6)) + o.agl; vz = clamp((z - P.z) * 0.5, -s * 0.3, s * 0.45); }
    const v = ac.fm.vel, k = Math.min(1, dt * 2.5); ac.fm.vel = V(v.x + (dir.x * s - v.x) * k, v.y + (dir.y * s - v.y) * k, v.z + (vz - v.z) * Math.min(1, dt * 3));
  }
}

export class SwarmMission extends RaidMission {
  constructor(g, m, onEnd) {
    super(g, m, onEnd);
    const kind = this.type; this.drones = kind === 'geran';
    // the drones come first; a few cruise missiles are timed to arrive with them
    this.second = this.drones ? Math.min(4, Math.max(0, this.n - 10)) : 0; this.first = this.n - this.second; this.missile = m.foe === 'cn' ? 'cj20' : 'kh101';
    this.dead = 0; this.mineN = 0;
    g.nav.zone.label = this.drones ? 'DRÓNOK ÚTJA' : 'ROBOTREPÜLŐK ÚTJA';
    this.transit = { r: 6000, z: Math.max(1400, g.terrain.height(this.area.x, this.area.y) + 1100), name: 'A RAJ FELÉ' };
    this.render();
  }
  briefLine() {
    const cs = this.g.radio.callsign, b = String(Math.round(((Math.atan2(this.dir.x, this.dir.y) / DEG) + 360) % 360)).padStart(3, '0'), dr = this.m.raid && this.m.raid.type === 'geran';
    return `${cs}, Magic: ${dr ? 'large group of drones, slow and low' : 'cruise missiles, low and fast'}, inbound for ${TOWNS[(this.m.raid || {}).city] ? TOWNS[this.m.raid.city].en : this.g.opts.carrierStart ? 'the boat' : 'home plate'}, bearing ${b}. Shoot them all down!`;
  }
  // a row across their way, some behind; d: how far out
  wave(type, n, d, agl, speed) {
    const g = this.g, T = g.terrain, dir = this.dir, right = V(-dir.y, dir.x, 0), spec = BANDITS[type], spots = this.targets(), lim = T.half - 1500, out = [];
    for (let i = 0; i < n; i++) {
      const s = (i - (n - 1) / 2) * (this.drones && type === 'geran' ? 330 : 620) + (Math.random() - 0.5) * 160, back = (i % 4) * (type === 'geran' ? 420 : 700) + Math.random() * 200;
      const x = clamp(this.base.x + dir.x * (d + back) + right.x * s, -lim, lim), y = clamp(this.base.y + dir.y * (d + back) + right.y * s, -lim, lim), z = Math.max(0, T.height(x, y)) + agl, hdg = Math.atan2(-dir.x, -dir.y);
      const ac = this.mk(spec, 'red', V(x, y, z), hdg, `${spec.short} ${this.bombs.length + 1}`), t = spots[(i * 5 + this.bombs.length) % spots.length];
      ac.fm.vel = V(Math.sin(hdg) * speed, Math.cos(hdg) * speed, 0); ac.raider = true; ac.power = this.m.foe; ac.flares = ac.chaff = 0;
      new SwarmPilot(ac, { target: V(t.x + (Math.random() - 0.5) * 60, t.y + (Math.random() - 0.5) * 90, T.height(t.x, t.y) + 3), agl: agl * (0.8 + Math.random() * 0.5), speed: speed * (0.95 + Math.random() * 0.1), wobble: 0.25 + Math.random() * 0.3, onHit: (a) => this.impact(a) });
      this.bombs.push(ac); this.red.push(ac); out.push(ac);
    }
    return out;
  }
  spawnBombers() {
    const g = this.g, sp = this.spec, v = this.drones ? 52 : 215;
    this.escortArea = { x: this.base.x + this.dir.x * 12000, y: this.base.y + this.dir.y * 12000, r: 5000, engage: 24000 };
    this.wave(this.type, this.first, Math.min(this.startD, this.room(this.base, this.dir)), this.drones ? 340 : 95, v);
    const flat = []; for (const grp of this.escortList) for (let i = 0; i < grp.n; i++) flat.push(grp);
    this.escorts = flat.map((grp, i) => this.spawnRed({ ...grp, at: { x: this.escortArea.x + this.dir.x * 9000 + i * 900, y: this.escortArea.y + this.dir.y * 9000, z: 5200 }, area: this.escortArea }));
    this.say('awacs', `${g.radio.callsign}, Magic: ${this.first} ${this.drones ? 'drones' : 'cruise missiles'}, bearing ${this.bearingTo(this.bombs[0])}, very low. ${this.drones ? 'Slow down for them, use your gun!' : 'They are fast, get ahead of them!'}`, 200);
    g.hud.message(this.drones ? `${this.first} DRÓN KÖZELEDIK – lassíts le, és gépágyúval lődd őket!` : `${this.first} ROBOTREPÜLŐ KÖZELEDIK – alacsonyan, gyorsan jönnek`, 'warn', 6, 'raid');
    this.launched = true; this.render();
  }
  // the second wave: cruise missiles, launched so that they are there together with the drones
  sendSecond() {
    const n = this.second; this.second = 0; const far = this.room(this.base, this.dir) - 1500; this.wave(this.missile, n, Math.min(far, 40000), 90, 215);
    this.say('awacs', `${this.g.radio.callsign}, Magic: new contacts! ${n} cruise missiles behind the drones, very fast!`, 200); this.g.hud.message(`ROBOTREPÜLŐK! ${n} db ${BANDITS[this.missile].short} jön a drónok mögött`, 'bad', 6, 'raid2'); this.render();
  }
  impact(a) {
    if (!a.alive || a.dropped) return;
    const g = this.g, o = new Ordnance(WAR, a, add(a.pos, V(0, 0, 4)), V(a.vel.x * 0.3, a.vel.y * 0.3, -60), V(0, 0, -1)); o.light = 0.8; g.world.addOrdnance(o); o.age = 1;
    a.dropped = true; this.dropped++; this.left_(a);
    g.hud.message(`BECSAPÓDÁS A ${this.town ? 'VÁROSBAN' : 'BÁZISON'}! (${this.dropped})`, 'bad', 3, 'raid'); if (this.dropped === 1) this.say('awacs', `${g.radio.callsign}, Magic, impact ${this.town ? `in ${this.town.en}` : 'at home plate'}!`, 200);
    this.render();
  }
  event(kind, d) {
    const v = d && d.victim, ours = kind === 'kill' && this.bombs && this.bombs.includes(v) && v.pilot instanceof SwarmPilot, n = this.kills.length;
    super.event(kind, d);
    if (!ours) return;
    // it blows up in the air; a drone is not an air victory
    this.kills.length = Math.min(this.kills.length, n); this.dead++; if (d.killer === this.p) this.mineN++;
    this.g.world.emit('explosion', { pos: v.pos.clone(), size: 1.3, ground: false, kind: 'warhead' }); this.left_(v);
    if (d.killer === this.p) this.g.hud.splash(`${v.spec.short.toUpperCase()} LELŐVE`, `még ${this.active().length + this.second} jön`, 1.1);
    this.render();
  }
  endStep(dt, reds) {
    if (this.launched && this.second) { const act = this.active(), e = act.length ? Math.min(...act.map((a) => a.pilot.eta)) : 0; if (!act.length || e < 165) this.sendSecond(); }
    return super.endStep(dt, reds);
  }
  extra() { return { ...super.extra(), swarm: true, dronesDown: this.dead, dronesMine: this.mineN }; }
  render() {
    if (this.quiet || !this.panel || !this.bombs || this.first === undefined) return;
    const m = this.m, e = this.eta(), act = (this.launched ? this.active().length : this.first) + this.second, mmss = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
    this.panel.innerHTML = `<div class="tut-head"><span>${m.title || 'Bevetés'}</span></div><h3>${this.town ? `${this.town.name} védelme: ${this.drones ? 'drónraj' : 'robotrepülők'}` : this.drones ? 'Drónraj elfogása' : 'Robotrepülők elfogása'}</h3>
      <p>${this.drones ? 'Lassúak (190 km/h) és alacsonyan jönnek: vedd vissza a gázt, féklap, és rövid sorozatokkal lődd őket. A rakétáidat tartsd meg a robotrepülőkre.' : 'Száz méteren, 770 km/h-val jönnek: vágj eléjük, és hátulról vagy oldalról lőj rakétával.'}</p>
      <div class="tut-task ${this.over ? 'done' : act && e !== null && e < 45 ? 'alarm' : ''}"><b>${this.over ? (this.result && this.result.won ? 'KÉSZ' : 'VÉGE') : 'FELADAT'}</b>${act ? `<b>${act}</b> jön még · az első becsapódás: <b>${mmss(e ?? 0)}</b>` : 'Nincs több!'}</div>
      <div class="tut-foot">Lelőve: ${this.dead} (te: ${this.mineN}) · átjutott: ${this.dropped} · a ${this.town ? 'város' : 'bázis'} légvédelme is lövi őket${this.city ? ` · <b>${this.town.name}: ${this.city.health()}%</b>` : ''}</div>`;
  }
}

// everything at once: drones to keep the guns busy, cruise missiles behind them, and from another side the bombers
export class MixedMission extends SwarmMission {
  constructor(g, m, onEnd) { super(g, { ...m, raid: { ...m.raid, type: 'geran', n: 10 } }, onEnd); this.first = 8; this.second = 4; this.heavy = this.m.skill === 'easy' ? 2 : 3; this.n = this.first + this.second + this.heavy; this.render(); }
  briefLine() { return `${this.g.radio.callsign}, Magic: a combined attack on ${this.town ? this.town.en : 'home plate'}! Drones first, cruise missiles behind them, bombers from another direction. Good luck!`; }
  sendHeavy() {
    const n = this.heavy, side = Math.random() < 0.5 ? -1 : 1, a = side * (0.8 + Math.random() * 0.4), d = this.dir, keep = { type: this.type, spec: this.spec, fast: this.fast, dir: this.dir, startD: this.startD, n: this.n, escortList: this.escortList, escorts: this.escorts, area: this.escortArea }; this.heavy = 0;
    this.type = this.m.foe === 'cn' ? 'h6' : 'tu95'; this.spec = BANDITS[this.type]; this.fast = Math.min(255, 300 * (this.spec.mach || 0.75) * 0.92); this.dir = V(d.x * Math.cos(a) - d.y * Math.sin(a), d.x * Math.sin(a) + d.y * Math.cos(a), 0); this.n = n; this.escortList = []; this.startD = Math.min(this.room(this.base, this.dir), 42000);
    RaidMission.prototype.spawnBombers.call(this); Object.assign(this, { type: keep.type, spec: keep.spec, fast: keep.fast, dir: keep.dir, startD: keep.startD, n: keep.n, escortList: keep.escortList, escorts: keep.escorts, escortArea: keep.area });
    this.g.hud.message(`BOMBÁZÓK! ${n} db ${BANDITS[this.m.foe === 'cn' ? 'h6' : 'tu95'].short} közeledik ${side > 0 ? 'balról' : 'jobbról'}, nagy magasságban`, 'bad', 7, 'raid3'); this.render();
  }
  endStep(dt, reds) { if (this.launched && this.heavy) { const act = this.active(), e = act.length ? Math.min(...act.map((a) => a.pilot.eta)) : 0; if (!act.length || e < 125) this.sendHeavy(); } return super.endStep(dt, reds); }
  active() { const L = super.active(); return L; }
  render() {
    if (this.quiet || !this.panel || !this.bombs || this.heavy === undefined) return; const A = this.launched ? this.active() : [], dr = A.filter((a) => a.pilot instanceof SwarmPilot).length + (this.launched ? 0 : this.first) + this.second, bo = A.filter((a) => !(a.pilot instanceof SwarmPilot)).length + this.heavy, e = this.eta(), mm = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
    this.panel.innerHTML = `<div class="tut-head"><span>${this.m.title || 'Bevetés'}</span></div><h3>${this.town ? `${this.town.name} védelme: vegyes támadás` : 'Vegyes támadás'}</h3>
      <p>Elöl a lassú drónok jönnek: azokat gépágyúval lődd. Mögöttük robotrepülők, és egy másik irányból, magasan a bombázók: a rakétáidat rájuk tartogasd.</p>
      <div class="tut-task ${this.over ? 'done' : A.length && e !== null && e < 45 ? 'alarm' : ''}"><b>${this.over ? (this.result && this.result.won ? 'KÉSZ' : 'VÉGE') : 'FELADAT'}</b>${dr + bo ? `<b>${dr}</b> drón és rakéta, <b>${bo}</b> bombázó · az első becsapódás: <b>${mm(e ?? 0)}</b>` : 'Nincs több!'}</div>
      <div class="tut-foot">Lelőve: ${this.dead + this.down} · átjutott: ${this.dropped}${this.city ? ` · <b>${this.town.name}: ${this.city.health()}%</b>` : ''} · erősítés: <kbd>I</kbd></div>`;
  }
}
