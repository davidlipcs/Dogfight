// The hunt for the enemy's radar plane (war map: a unit of the kind 'awacs').  An A-50 or a KJ-2000 flies its oval far
// behind the front with fighters around it.  It sees you from far when you come in high; low between the hills it does not
// - then it is late when it runs for home.  Won when it is down: for weeks the enemy flies blind there (warboard.js).
import { V, sub, norm, len, dot, clamp, DEG } from './util.js';
import { Mission } from './mission.js';
import { BANDITS } from './specs.js';
import { steerTowards } from './ai.js';
import { hunterOf } from './strikeai.js';

const LOW = 1200;                                            // under this height over the ground it does not see you beyond 22 km

// flies an oval; told to run it goes for `exit` as fast as it can, with chaff and flares against what follows it
export class RadarPlanePilot {
  constructor(ac, o) { this.ac = ac; this.o = o; this.leg = 0; this.run = false; ac.pilot = this; ac.passive = true; }
  think(world) {
    const ac = this.ac;
    for (const m of world.missiles) if (m.alive && m.shooter && m.shooter.team !== ac.team && (m.guidedTarget === ac || m.intended === ac) && len(sub(m.pos, ac.pos)) < 6500) { ac.dispense(world); break; }
  }
  fly(dt, world) {
    const ac = this.ac, o = this.o, f = norm(V(ac.vel.x, ac.vel.y, 0)), c = ac.controls;
    const t = this.run ? o.exit : V(o.at.x + o.side.x * (this.leg ? 9000 : -9000), o.at.y + o.side.y * (this.leg ? 9000 : -9000), 0);
    if (!this.run && Math.hypot(t.x - ac.pos.x, t.y - ac.pos.y) < 2600) this.leg = 1 - this.leg;
    let d = norm(V(t.x - ac.pos.x, t.y - ac.pos.y, 0), f);
    const a = clamp(Math.atan2(f.x * d.y - f.y * d.x, dot(f, d)), -0.4, 0.4), ca = Math.cos(a), sa = Math.sin(a), z = Math.max(o.alt, world.terrain.height(ac.pos.x, ac.pos.y) + 2500);
    d = V(f.x * ca - f.y * sa, f.x * sa + f.y * ca, clamp((z - ac.pos.z) / 2600, -0.1, 0.1));
    steerTowards(ac.fm, norm(d), c, 0.8, 0.55); c.throttle = this.run ? 1 : 0.72; ac.trigger = false;
  }
}

export class HuntMission extends Mission {
  constructor(g, m, onEnd) {
    super(g, { ...m, kind: 'hunt' }, onEnd);
    const T = g.terrain, P = this.P, d = this.dir, side = V(d.y, -d.x, 0), lim = T.half - 4500, spec = BANDITS[m.foe === 'cn' ? 'kj2000' : 'a50'], z = Math.max(8600, T.height(P.x, P.y) + 5000), h = Math.atan2(side.x, side.y);
    const a = this.big = this.mk(spec, 'red', V(P.x, P.y, z), h, spec.short); a.fm.vel = V(side.x * 190, side.y * 190, 0); a.raider = true; a.power = m.foe; a.flares = 40; a.chaff = 60;
    // where it runs: away from the front, the way with the most room (often along the edge of the map)
    let exit = P, best = -1;
    for (let q = -80; q <= 80; q += 10) {
      const c = Math.cos(q * DEG), n = Math.sin(q * DEG), u = { x: d.x * c - d.y * n, y: d.x * n + d.y * c }; let far = 60000;
      if (Math.abs(u.x) > 1e-3) far = Math.min(far, ((u.x > 0 ? lim : -lim) - P.x) / u.x); if (Math.abs(u.y) > 1e-3) far = Math.min(far, ((u.y > 0 ? lim : -lim) - P.y) / u.y);
      if (far * (1 - Math.abs(q) / 400) > best) { best = far * (1 - Math.abs(q) / 400); exit = V(P.x + u.x * far, P.y + u.y * far, 0); }
    }
    new RadarPlanePilot(a, { at: V(P.x, P.y, 0), side, alt: z, exit });
    this.red.push(a); this.seen = 0; this.alarm = null; this.airT = null; this.guards = this.red.filter((x) => x !== a);
    this.mergeAt = 24000; this.transit = { r: 30000, z: Math.max(700, T.height(g.player.pos.x, g.player.pos.y) + 700), name: 'A CÉL FELÉ, ALACSONYAN' };
    g.nav.zone = { x: P.x, y: P.y, r: 11000, engage: 26000, label: 'AWACS' };
    for (const x of this.blue) if (x.pilot && x.pilot.area) x.pilot.area = { x: P.x, y: P.y, r: 9000, engage: 30000 };
    this.render();
  }
  // as deep behind the front as the map allows
  fightAt(f, dir, lim) { let d = 38000; while (d > 24000 && (Math.abs(f.x + dir.x * d) > lim + 4000 || Math.abs(f.y + dir.y * d) > lim + 4000)) d -= 1000; return V(clamp(f.x + dir.x * d, -lim - 4000, lim + 4000), clamp(f.y + dir.y * d, -lim - 4000, lim + 4000), 0); }
  guardAt(k) { const a = k * 2.2 + 0.8, r = 4200 + k * 700, T = this.g.terrain, x = this.P.x + Math.sin(a) * r, y = this.P.y + Math.cos(a) * r; return { x, y, z: Math.max(7200 + k * 350, T.height(x, y) + 2600) }; }
  get guardArea() { return this._ga || (this._ga = { x: this.P.x, y: this.P.y, r: 8000, engage: 17000 }); }
  pilotFor(a, kind) { super.pilotFor(a, kind); if (a.pilot) hunterOf(a.pilot, 0.35); }
  briefLine() { return `${this.g.radio.callsign}, Magic: their radar plane is on station ${Math.round(len(sub(this.P, V(this.g.player.pos.x, this.g.player.pos.y, 0))) / 1852)} miles behind the front. Stay low, below four thousand feet, or it will see you coming.`; }
  // does it see your flight?  Low and far away it does not; a stealth jet only from near
  sees(a) {
    const T = this.g.terrain, d = len(sub(a.pos, this.big.pos)), stealth = (a.spec.rcsFront || 1) < 0.2;
    if (d < (stealth ? 12000 : 22000)) return true;
    return !stealth && a.pos.z - T.height(a.pos.x, a.pos.y) > LOW && d < 78000;
  }
  raise(why) {
    if (this.alarm !== null) return;
    const g = this.g, near = len(sub(this.p.pos, this.big.pos)) < 25000; this.alarm = this.t; this.surprise = near && why !== 'seen'; this.big.pilot.run = true;
    const ga = this.guardArea; ga.engage = 60000; ga.r = 14000; for (const x of this.guards) if (x.pilot && x.pilot.area) x.pilot.area = ga;
    if (near) { this.say('awacs', `${g.radio.callsign}, Magic: he is running! Get him before he is home!`, 200); g.hud.message('AZ AWACS MENEKÜL – utána, mielőtt eltűnik!', 'warn', 5, 'hunt'); }
    else { this.say('awacs', `${g.radio.callsign}, Magic: they have seen you! The radar plane is turning away, fighters are coming at you!`, 200); g.hud.message('ÉSZREVETTEK! Az AWACS elfordul, a vadászok feléd jönnek', 'bad', 6, 'hunt'); }
    this.render();
  }
  endStep(dt) {
    const g = this.g, p = this.p, a = this.big, d = len(sub(a.pos, p.pos));
    if (this._ga) { this._ga.x = a.pos.x; this._ga.y = a.pos.y; }
    if (this.airT === null && !p.onGround) this.airT = this.t;
    if (!a.alive) {
      this.downT = this.downT ?? this.t;
      if (this.t - this.downT > 4) { this.say('awacs', `${g.radio.callsign}, Magic: splash the radar plane! They are blind now. Come home, well done!`, 200); this.finish(true); return true; }
      return false;
    }
    if (this.alarm === null && this.airT !== null) {
      const eye = this.sees(p), agl = p.pos.z - g.terrain.height(p.pos.x, p.pos.y);
      this.seen = clamp(this.seen + (eye ? dt : -dt * 0.5), 0, 20);
      if (eye && d > 22000 && this.seen > 1.5 && this.t - (this.warnT || -9) > 5) { this.warnT = this.t; g.hud.message(`A RADARJUK KERES – menj ${LOW} m alá! (${Math.round(agl)} m)`, 'warn', 3, 'hunt'); }
      if (d < 19500 || g.world.missiles.some((m) => m.alive && m.shooter && m.shooter.team === 'blue' && m.intended === a)) this.raise('near'); else if (this.seen > 14 && d > 22000) this.raise('seen');
    }
    const o = a.pilot.o;
    if (this.alarm !== null && Math.hypot(a.pos.x - o.exit.x, a.pos.y - o.exit.y) < 3500) { this.escaped = true; this.say('awacs', `${g.radio.callsign}, Magic: he got away. RTB.`, 200); g.hud.message('AZ AWACS ELMENEKÜLT', 'bad', 5, 'hunt'); this.big.alive = false; g.world.aircraft = g.world.aircraft.filter((x) => x !== a); this.finish(false, 'escaped'); return true; }
    if (this.t > 18 * 60) { this.finish(false, 'timeout'); return true; }
    if (Math.floor(this.t) !== Math.floor(this.t - dt)) this.render();
    return false;
  }
  event(kind, d) {
    super.event(kind, d);
    if (kind === 'kill' && d.victim === this.big) { this.g.hud.splash(`${this.big.spec.short} LELŐVE!`, 'az ellenség vak ezen a fronton', 2.6); this.g.sounds.play('medal', 0.7); this.byMe = d.killer === this.p; this.render(); }
  }
  extra() { return { awacs: !this.big.alive && !this.escaped, surprise: !!this.surprise, awacsByMe: !!this.byMe, time: this.t - (this.airT || 0) }; }
  render() {
    if (this.quiet || !this.panel || !this.big) return;
    const p = this.p, a = this.big, km = Math.round(len(sub(a.pos, p.pos)) / 1000), agl = Math.max(0, Math.round((p.pos.z - this.g.terrain.height(p.pos.x, p.pos.y)) / 10) * 10), eye = this.alarm === null && this.airT !== null && this.sees(p), f = this.guards.filter((x) => x.alive).length;
    const task = !a.alive ? (this.escaped ? 'Elmenekült' : 'Lelőttétek! Irány haza') : this.alarm === null ? `Közelíts ${LOW} m alatt · most: <b>${agl} m</b>${eye ? ' – <b>LÁTNAK!</b>' : ' – rejtve'}` : `Lődd le, mielőtt eltűnik! · <b>${km} km</b>`;
    this.panel.innerHTML = `<div class="tut-head"><span>${this.m.title || 'Bevetés'}</span></div><h3>AWACS-vadászat</h3>
      <p>${a.spec.name}: a hátán a nagy radartányér 400 km-re ellát – de a dombok mögé nem. Alacsonyan lopakodj oda, aztán emelkedj ki és lődd le.</p>
      <div class="tut-task ${this.over || !a.alive ? 'done' : eye || this.alarm !== null ? 'alarm' : ''}"><b>${this.over ? (this.result && this.result.won ? 'KÉSZ' : 'VÉGE') : 'FELADAT'}</b>${task}</div>
      <div class="tut-foot">Távolság: ${km} km · kísérő vadászok: ${f} · erősítés: <kbd>I</kbd> REQUEST BACKUP</div>`;
  }
}
