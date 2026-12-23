// Guard your own radar plane (war map: a raid of the type 'hunters' at an E-3).  The Sentry flies its oval near your base and
// guides everybody; two or three groups of enemy fighters come one after the other and want only one thing: to bring it
// down.  Won when all of them are down or out of fuel and the E-3 still flies.
import { V, add, mul, sub, len, clamp, DEG } from './util.js';
import { Mission } from './mission.js';
import { BANDITS } from './specs.js';
import { hunterOf } from './strikeai.js';
import { RadarPlanePilot } from './hunt.js';

const HOLD = 230;                                            // seconds a group stays before it is out of fuel

export class GuardMission extends Mission {
  constructor(g, m, onEnd) {
    super(g, { ...m, red: [] }, onEnd);
    const T = g.terrain, P = this.P, d = this.dir, side = V(d.y, -d.x, 0), spec = BANDITS.e3, z = Math.max(8200, T.height(P.x, P.y) + 5000), h = Math.atan2(side.x, side.y), lim = T.half - 5000;
    // the groups: about half of them first, the rest in one or two more
    const flat = []; for (const grp of m.red || []) for (let i = 0; i < grp.n; i++) flat.push(grp);
    const n = flat.length, a = Math.max(1, Math.ceil(n * 0.42)), b = Math.max(1, Math.ceil((n - a) * 0.6)); this.waves = [flat.slice(0, a), flat.slice(a, a + b), flat.slice(a + b)].filter((x) => x.length); this.total = n; this.wave = 0; this.waveT = null;
    const e = this.big = this.mk(spec, 'blue', V(P.x, P.y, z), h, 'MAGIC (E-3)'); e.fm.vel = V(side.x * 190, side.y * 190, 0); e.escortee = true; e.power = 'us'; e.tag = 'MAGIC'; e.flares = 30; e.chaff = 60;
    new RadarPlanePilot(e, { at: V(P.x, P.y, 0), side, alt: z, exit: V(clamp(P.x - d.x * 60000, -lim, lim), clamp(P.y - d.y * 60000, -lim, lim), 0) });
    // a big, tough aircraft with its own jamming: a missile that is meant for it goes wide now and then
    const hurt = e.takeDamage.bind(e), hard = { easy: 0.42, normal: 0.46, hard: 0.48, ace: 0.54 }[m.skill] ?? 0.5; e.takeDamage = (dmg, ...x) => hurt(dmg * hard, ...x);
    this.blue.push(e); this.airT = null; this.hunt = { x: P.x, y: P.y, r: 4000, engage: 70000 };
    this.area = { x: P.x + d.x * 7000, y: P.y + d.y * 7000, r: 11000, engage: 34000 };
    for (const x of this.blue) if (x.pilot && x.pilot.area) x.pilot.area = this.area;
    g.nav.zone = { x: P.x, y: P.y, r: 12000, engage: 30000, label: 'MAGIC (E–3)' }; this.transit = { r: 14000, z: Math.max(6500, z - 1500), name: 'MAGIC MELLÉ' }; this.mergeAt = 22000; this.render();
  }
  // the oval lies between the base and the front, not far out
  fightAt(f, dir, lim) { return V(clamp(f.x + dir.x * 15000, -lim, lim), clamp(f.y + dir.y * 15000, -lim, lim), 0); }
  briefLine() { return `${this.g.radio.callsign}, Magic: enemy fighters are coming for us. We are on station ${Math.round(len(sub(this.P, V(this.home.x, this.home.y, 0))) / 1852)} miles out. Keep them off, please!`; }
  launch() {
    const g = this.g, T = g.terrain, P = this.big.pos, w = this.waves[this.wave], lim = T.half - 4500, q = (this.wave === 0 ? 0 : this.wave % 2 ? 34 : -34) * DEG, d = this.dir, u = V(d.x * Math.cos(q) - d.y * Math.sin(q), d.x * Math.sin(q) + d.y * Math.cos(q), 0), s = V(u.y, -u.x, 0);
    const far = this.wave === 0 ? 46000 : 42000, at = add(V(P.x, P.y, 0), mul(u, far)); this.wave++; this.waveT = this.t; this.group = [];
    w.forEach((grp, i) => { const o = (i - (w.length - 1) / 2) * 1500, x = clamp(at.x + s.x * o, -lim, lim), y = clamp(at.y + s.y * o, -lim, lim); const a = this.spawnRed({ ...grp, n: 1, at: { x, y, z: Math.max(6800 + i * 300, T.height(x, y) + 2500) }, area: this.hunt }); if (a.pilot) hunterOf(a.pilot, i % 3 === 1 ? 0.9 : 0.25); a.fm.vel = mul(u, -280); this.group.push(a); });
    this.say('awacs', `${g.radio.callsign}, Magic: ${w.length === 1 ? 'one bandit' : `${w.length} bandits`}, bearing ${this.bearingTo(this.group[0])}, ${Math.round(len(sub(this.group[0].pos, this.p.pos)) / 1852)} miles, coming straight at us!`, 200);
    g.hud.message(`${this.wave}. HULLÁM: ${w.length} vadász tart az E–3-as felé`, 'warn', 5, 'guard'); this.render();
  }
  endStep(dt) {
    const g = this.g, p = this.p, e = this.big, hp = e.hp / e.spec.hp;
    if (this.airT === null && !p.onGround) this.airT = this.t;
    if (!e.alive) { this.downT = this.downT ?? this.t; if (this.t - this.downT > 4) { this.say('lead', `Mayday, mayday! Magic is down! All flights, return to base.`, 200); this.finish(false, 'awacs_lost'); return true; } return false; }
    if (this.airT === null) return false;
    this.hunt.x = e.pos.x; this.hunt.y = e.pos.y;
    if (hp < 0.4 && !e.pilot.run) { e.pilot.run = true; this.say('awacs', `${g.radio.callsign}, Magic: we are hit! Turning for home, cover us!`, 200); g.hud.message('AZ E–3 SÉRÜLT, HAZAFELÉ FORDUL – fedezd!', 'bad', 6, 'guard'); }
    // the edge of the map: it circles again
    if (e.pilot.run && Math.hypot(e.pos.x - e.pilot.o.exit.x, e.pos.y - e.pilot.o.exit.y) < 6000) { e.pilot.run = false; e.pilot.o.at = V(e.pilot.o.exit.x * 0.86, e.pilot.o.exit.y * 0.86, 0); }
    if (this.wave === 0) { if (this.t - this.airT > (this.m.airborne ? 5 : 14)) this.launch(); return false; }
    const up = this.group.filter((a) => a.alive && !a.left).length, gone = this.t - this.waveT;
    if (this.wave < this.waves.length && ((up === 0 && gone > 25) || gone > 110)) this.launch();
    else if (this.wave >= this.waves.length) {
      const all = this.red.filter((a) => a.alive);
      if (!all.length) { this.clearT = this.clearT ?? this.t; if (this.t - this.clearT > 3) { this.say('awacs', `${g.radio.callsign}, Magic: all bandits down. We owe you one. Come home!`, 200); this.finish(true); return true; } }
      else if (gone > HOLD) { this.fled = all.length; this.say('awacs', `${g.radio.callsign}, Magic: they are out of fuel and turning away. We are still here, thank you!`, 200); this.finish(true, 'held'); return true; }
    }
    // hunters look for the E-3 again when they have lost it
    if (Math.floor(this.t / 5) !== Math.floor((this.t - dt) / 5)) for (const a of this.red) if (a.alive && a.pilot && a.pilot.state === 'patrol') a.pilot.waypoint = V(e.pos.x, e.pos.y, e.pos.z);
    if (Math.floor(this.t) !== Math.floor(this.t - dt)) this.render();
    return false;
  }
  event(kind, d) {
    super.event(kind, d);
    if (kind === 'hit' && d.target === this.big && this.t - (this.hitT || -9) > 6) { this.hitT = this.t; this.g.hud.message(`AZ E–3-AST LÖVIK! (${Math.max(0, Math.round(this.big.hp / this.big.spec.hp * 100))}%)`, 'bad', 4, 'guard'); }
    if (kind === 'kill' && d.victim === this.big) { this.g.hud.splash('AZ E–3 ELVESZETT', 'a mieink vakok ezen a fronton', 2.6); this.render(); }
  }
  extra() { return { bombers: 1, bombersThrough: this.big.alive ? 0 : 1, guard: this.big.alive ? Math.max(0, this.big.hp / this.big.spec.hp) : 0, fled: this.fled || 0, time: this.t - (this.airT || 0) }; }
  render() {
    if (this.quiet || !this.panel || !this.big || !this.waves) return;
    const e = this.big, hp = Math.max(0, Math.round(e.hp / e.spec.hp * 100)), up = this.red.filter((a) => a.alive).length, near = this.red.filter((a) => a.alive).reduce((x, a) => Math.min(x, len(sub(a.pos, e.pos))), 1e9), left = this.waves.slice(this.wave).reduce((n, x) => n + x.length, 0);
    const task = !e.alive ? 'Az E–3-ast lelőtték' : this.wave === 0 ? 'Repülj Magic mellé – mindjárt jönnek' : up ? `<b>${up}</b> vadász támad · a legközelebbi <b>${Math.round(near / 1000)} km</b>-re Magictől` : left ? 'Szünet – jön a következő hullám' : 'Mindet megállítottátok!';
    this.panel.innerHTML = `<div class="tut-head"><span>${this.m.title || 'Bevetés'}</span></div><h3>AWACS védelme</h3>
      <p>Az E–3 Sentry a szemünk: a hátán a radar 400 km-re ellát. Lassú és fegyvertelen – állj közé és a vadászok közé.</p>
      <div class="tut-task ${this.over ? 'done' : near < 12000 || hp < 60 ? 'alarm' : ''}"><b>${this.over ? (this.result && this.result.won ? 'KÉSZ' : 'VÉGE') : 'FELADAT'}</b>${task}</div>
      <div class="tut-foot">Magic állapota: <b>${hp}%</b> · hullám: ${this.wave} / ${this.waves.length} · erősítés: <kbd>I</kbd> REQUEST BACKUP</div>`;
  }
}
