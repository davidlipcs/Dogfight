// Pilots that bomb.
//   Striker     your flight mates and the allies on a strike (strike.js): they fight what comes near like any AI pilot,
//               and between two fights they put guided bombs (HARMs on radars) on the target area, one per pass
//   BomberPilot a heavy bomber: a level run to the target, the stick of bombs, the turn for home; it scatters flares
//               when a heat seeker comes, its tail gunner fires at fighters behind it, and badly hurt it drops its
//               bombs where it is and turns back
import { V, add, sub, mul, len, norm, dot, clamp, DEG, rng } from './util.js';
import { AIPilot, WingmanPilot, steerTowards } from './ai.js';
import { Ordnance, impactPoint, roundOf, guidedReach } from './ground.js';
import { AG_WEAPONS, TAIL_GUN, IR } from './specs.js';
import { gunLead, BELTS } from './weapons.js';

const JDAM = AG_WEAPONS['GBU-54'], HARM = AG_WEAPONS['AGM-88'], HARPOON = AG_WEAPONS['AGM-84'], IRON = AG_WEAPONS['Mk 82'];

const striker = (Base) => class extends Base {
  // o: { site, gf, bombs, sead, near (m: how near your own jet must be before they start, 0: at once) }
  arm(o) { this.job = { bombs: 2, near: 0, cool: 4 + this.rnd() * 6, ...o }; return this; }
  think(world) {
    this.w = world;
    super.think(world);
    const j = this.job;
    if (j) j.cool -= 0.1;
  }
  // between two fights: is there something to bomb, and from here?
  patrol() {
    const j = this.job, ac = this.ac;
    if (!j || j.bombs <= 0 || !this.w || this.order === 'rejoin' || this.order === 'cover' || j.gf.sites.indexOf(j.site) < 0) return super.patrol();
    const l = this.lead;
    if (j.near && l && l.alive && this.order !== 'engage' && Math.hypot(l.pos.x - j.site.x, l.pos.y - j.site.y) > j.near) return super.patrol();
    let u = this.prey;
    if (!u || u.deadAt !== null || u.team === ac.team) u = this.prey = this.choose();
    if (!u) return super.patrol();
    const spec = j.sead && u.def.emits ? HARM : u.def.ship ? HARPOON : JDAM, dx = u.pos.x - ac.pos.x, dy = u.pos.y - ac.pos.y, d = Math.hypot(dx, dy), fwd = norm(V(ac.vel.x, ac.vel.y, 0)), off = Math.acos(clamp((dx * fwd.x + dy * fwd.y) / Math.max(d, 1), -1, 1));
    const h = ac.pos.z - u.pos.z, want = this.w.terrain.height(ac.pos.x, ac.pos.y) + (spec === JDAM ? 2900 : 3800) + (ac.id || 0) % 3 * 200, climb = clamp((want - ac.pos.z) / 2500, -0.25, 0.35);
    // too near and not on it: fly on, then come round again
    if (j.away > 0) { j.away -= 1 / 60; return [norm(V(-dx, -dy, climb * d)), 1]; }
    if (d < 2600 && off > 25 * DEG) { j.away = 9; return [norm(V(fwd.x, fwd.y, climb)), 1]; }
    if (j.cool <= 0 && off < 14 * DEG && d < guidedReach(spec, h, ac.speed) * 0.8 && d > 1500) this.drop(u, spec);
    return [norm(add(norm(V(dx, dy, 0)), V(0, 0, climb))), 1];
  }
  choose() {
    const j = this.job, ac = this.ac, busy = new Map();
    for (const m of this.w.missiles) if (m.gt && m.alive) busy.set(m.gt, (busy.get(m.gt) || 0) + 1);
    let best = null, bs = 1e18;
    for (const u of j.site.units) {
      if (u.deadAt !== null || u.team === ac.team || (busy.get(u) || 0) >= (u.def.hp > 500 ? 2 : 1)) continue;
      const G = j.goal && j.goal(), want = !G ? 1 : G.includes(u) ? 0.6 : 1.4;
      const s = want * Math.hypot(u.pos.x - ac.pos.x, u.pos.y - ac.pos.y) * (u.def.primary ? 1 : j.sead ? 0.6 : 1.3) * (0.8 + this.rnd() * 0.4);
      if (s < bs) { bs = s; best = u; }
    }
    return best;
  }
  drop(u, spec) {
    const j = this.job, ac = this.ac, w = this.w;
    const o = new Ordnance(spec, ac, sub(ac.pos, mul(ac.fm.up, 1.4)), sub(ac.vel, mul(ac.fm.up, spec.eject || 3)), ac.forward, u);
    w.addOrdnance(o); j.bombs--; j.cool = 14 + this.rnd() * 8; this.prey = null; j.away = 7;
    if (j.onDrop) j.onDrop(ac, spec, u);
  }
};
export class WingStriker extends striker(WingmanPilot) {}
export class FlightStriker extends striker(AIPilot) {}

// ------------------------------------------------------------------ heavy bombers
export class BomberPilot {
  // o: { target: V, alt, exit: V, onDrop(ac, why), onGone(ac), hold (bombs stay on: only passing), spread }
  constructor(ac, o) {
    this.ac = ac; this.o = { spread: 55, ...o }; this.phase = 'in'; this.left = ac.spec.drop || 4; this.dropT = 0; this.calm = 0; this.rnd = ac.rnd || rng(ac.id || 1); this.gun = { acc: 0, burst: 0, pause: 1 }; this.held = false;
    ac.pilot = this; ac.passive = true;
  }
  get dropping() { return this.phase === 'drop'; }
  // seconds until it lets go (level run at its present speed), null when it has
  get eta() {
    if (this.phase !== 'in') return null;
    const d = Math.hypot(this.o.target.x - this.ac.pos.x, this.o.target.y - this.ac.pos.y), v = Math.max(120, this.ac.speed), h = Math.max(200, this.ac.pos.z - this.o.target.z);
    return Math.max(0, (d - v * Math.sqrt(2 * h / 9.81) * 0.93) / v);
  }
  think(world) {
    const ac = this.ac;
    this.calm -= 0.1;
    // a heat seeker on its way: flares
    for (const m of world.missiles) if (m.alive && m.shooter && m.shooter.team !== ac.team && (m.guidedTarget === ac || m.intended === ac) && len(sub(m.pos, ac.pos)) < (m.spec.guidance === IR ? 3200 : 6000)) { ac.dispense(world); break; }
    // hurt badly: the bombs go anywhere, and it turns for home
    if (this.phase === 'in' && (ac.hp < ac.spec.hp * 0.42 || ac.dm.burning) && this.rnd() < 0.06) { this.phase = 'out'; if (this.o.onDrop) this.o.onDrop(ac, 'abort'); this.jettison(world); }
  }
  jettison(world) { for (let i = 0; i < Math.min(4, this.left); i++) this.release(world, 90); this.left = 0; }
  fly(dt, world) {
    const ac = this.ac, c = ac.controls, o = this.o, t = this.phase === 'out' ? o.exit : o.target, terr = world.terrain;
    const to = V(t.x - ac.pos.x, t.y - ac.pos.y, 0), d = len(to), floor = terr.height(ac.pos.x + ac.vel.x * 12, ac.pos.y + ac.vel.y * 12) + 1200, alt = Math.max(o.alt, floor);
    let dir = norm(to);
    const fwd = norm(V(ac.vel.x, ac.vel.y, 0));
    if (this.phase === 'drop') dir = fwd;                                                         // steady while the bombs fall
    // a wide turn: at most 35 degrees of lead, so the big jet banks gently
    const cr = fwd.x * dir.y - fwd.y * dir.x, cs = dot(fwd, dir), a = Math.atan2(cr, cs), lim = clamp(a, -0.35, 0.35), ca = Math.cos(lim), sa = Math.sin(lim);
    dir = V(fwd.x * ca - fwd.y * sa, fwd.x * sa + fwd.y * ca, 0);
    dir.z = clamp((alt - ac.pos.z) / 2600, -0.12, 0.12);
    steerTowards(ac.fm, norm(dir), c, 0.8, 0.55);
    const want = (ac.spec.mach || 0.88) * 0.92; c.throttle = clamp(0.75 + (want - ac.mach) * 6, 0.25, 1); c.airbrake = false; ac.trigger = false;
    if (this.phase === 'in' && !o.hold) {
      this.aimT = (this.aimT || 0) - dt;
      if (this.aimT <= 0) {
        this.aimT = 0.12;
        const ip = impactPoint(roundOf(IRON), ac.pos, sub(ac.vel, mul(ac.fm.up, 3)), terr, 60), half = this.left * 0.2 * ac.speed * 0.5;
        if (ip) { const rx = o.target.x - ip.pos.x, ry = o.target.y - ip.pos.y, along = rx * fwd.x + ry * fwd.y; if (along < half && Math.abs(rx * fwd.y - ry * fwd.x) < 900) { this.phase = 'drop'; if (o.onDrop) o.onDrop(ac, 'drop'); } }
        if (this.phase === 'in' && d < 900) { this.phase = 'out'; if (o.onDrop) o.onDrop(ac, 'miss'); }                     // (it never lined up)
      }
    } else if (this.phase === 'drop') {
      this.dropT -= dt;
      if (this.dropT <= 0) { this.dropT = 0.2; this.release(world, o.spread); if (--this.left <= 0) this.phase = 'out'; }
    } else if (this.phase === 'out' && (d < 3500 || Math.abs(ac.pos.x) > terr.half - 5000 || Math.abs(ac.pos.y) > terr.half - 5000)) { if (o.onGone && !this.gone) { this.gone = true; o.onGone(ac); } }
    if (ac.spec.gunTail) this.tailGun(dt, world);
    const open = this.phase === 'drop' || (this.phase === 'in' && !o.hold && d < 16000 && this.eta < 9);
    ac.doors = clamp((ac.doors || 0) + (open ? dt / 1.4 : -dt / 2), 0, 1);
  }
  release(world, spread) {
    const ac = this.ac, R = this.rnd, g = (s) => (R.gauss ? R.gauss(0, s) : (R() - 0.5) * 2 * s), fall = Math.sqrt(2 * Math.max(500, ac.pos.z - world.terrain.height(ac.pos.x, ac.pos.y)) / 9.81);
    const o = new Ordnance(IRON, ac, add(ac.pos, V(g(2), g(4), -2.4)), sub(add(ac.vel, V(g(spread / fall), g(spread / fall), 0)), mul(ac.fm.up, 3)), ac.forward);
    o.light = 0.75; o.burn = this.left % 4 === 1 ? 110 : 0;             // (every fourth one starts a fire that burns on)
    world.addOrdnance(o);
  }
  // the gunner in the tail: short bursts at the nearest fighter behind it, in his cone, not too well aimed
  tailGun(dt, world) {
    const ac = this.ac, G = this.gun, sp = ac.spec.gunTail, q = ac.fm;
    if (G.pause > 0) { G.pause -= dt; return; }
    G.look = (G.look || 0) - dt;
    if (G.look <= 0) {
      G.look = 0.4; G.t = null; let bd = 1500;
      for (const e of world.aircraft) { if (!e.alive || e.team === ac.team || e.ghost) continue; const r = sub(e.pos, ac.pos), d = len(r); if (d < bd && dot(r, ac.forward) < -0.72 * d) { bd = d; G.t = e; } }
    }
    if (!G.t || !G.t.alive) return;
    const mz = add(ac.pos, add(add(mul(q.right, sp[0]), mul(ac.forward, sp[1])), mul(q.up, sp[2]))), [dir] = gunLead(mz, ac.vel, G.t.pos, G.t.vel, TAIL_GUN);
    if (dot(dir, ac.forward) > -0.6) { G.t = null; return; }
    const sk = (this.o.skill ?? 0.5), sig = 0.03 - 0.018 * sk, R = this.rnd, g = (s) => (R.gauss ? R.gauss(0, s) : (R() - 0.5) * 2 * s);
    G.errT = (G.errT ?? 0) - dt; if (G.errT <= 0) { G.errT = 0.7; G.err = V(g(sig), g(sig), g(sig)); }
    G.burst += dt; if (G.burst > 0.9) { G.burst = 0; G.pause = 1.1 + R() * 1.6; return; }
    G.acc += dt * TAIL_GUN.rateRpm / 60;
    const n = Math.floor(G.acc), s = TAIL_GUN.dispersionMrad * 1e-3; G.acc -= n;
    for (let i = 0; i < n; i++) { G.n = (G.n || 0) + 1; const v = norm(add(add(dir, G.err), V(g(s), g(s), g(s)))); world.bullets.push({ pos: add(mz, mul(v, 1)), vel: add(ac.vel, mul(v, TAIL_GUN.muzzle)), age: 0, owner: ac, alive: true, tracer: G.n % 2 === 0, spec: TAIL_GUN, belt: BELTS.mixed }); }
  }
}
// the second bomber of your pair: it keeps its place beside you, lets go when you do (each bomb to a target that has none
// yet), and turns for home with you.  o: { lead, site, gf, goal(), slot: V(right, forward, up), bombs, store, onDrop(ac, spec) }
export class WingBomber extends BomberPilot {
  constructor(ac, o) { super(ac, { target: V(o.site.x, o.site.y, 0), exit: V(0, 0, 0), alt: ac.pos.z, ...o }); this.bombs = o.bombs ?? 4; this.cool = 0; this.go = false; this.n = 0; }
  get dropping() { return this.go && this.bombs > 0; }
  get eta() { return null; }
  think(world) {
    const ac = this.ac, l = this.o.lead;
    for (const m of world.missiles) if (m.alive && m.shooter && m.shooter.team !== ac.team && (m.guidedTarget === ac || m.intended === ac) && len(sub(m.pos, ac.pos)) < (m.spec.guidance === IR ? 3200 : 6000)) { ac.dispense(world); break; }
    // it lets go when your first bomb is on its way (or you are nearly over the target and have none left)
    if (!this.go && l && l.alive && !l.onGround) this.go = world.missiles.some((m) => m.alive && m.gt && m.shooter === l) || (Math.hypot(l.pos.x - this.o.site.x, l.pos.y - this.o.site.y) < 6500 && !l.stations.some((s) => s.loaded && s.spec.ag));
  }
  choose(world) {
    const busy = new Map(), G = this.o.goal && this.o.goal(), ac = this.ac; let best = null, bs = 1e18;
    for (const m of world.missiles) if (m.gt && m.alive) busy.set(m.gt, (busy.get(m.gt) || 0) + 1);
    for (const u of this.o.site.units) {
      if (u.deadAt !== null || u.team === ac.team || (busy.get(u) || 0) >= (u.def.hp > 500 ? 2 : 1)) continue;
      const s = Math.hypot(u.pos.x - this.o.site.x, u.pos.y - this.o.site.y) + (G && !G.includes(u) ? 2500 : 0) + this.rnd() * 500;
      if (s < bs) { bs = s; best = u; }
    }
    return best;
  }
  fly(dt, world) {
    const ac = this.ac, c = ac.controls, l = this.o.lead, terr = world.terrain, fwd = norm(V(ac.vel.x, ac.vel.y, 0)), S = this.o.slot;
    let aim, want = 225, z = this.o.alt;
    if (l && l.alive && !l.onGround) {
      const lf = norm(V(l.vel.x, l.vel.y, 0), fwd), rt = V(lf.y, -lf.x, 0), slot = add(add(l.pos, mul(rt, S.x)), mul(lf, S.y)), e = sub(slot, ac.pos), along = e.x * lf.x + e.y * lf.y;
      aim = sub(add(slot, mul(lf, 1500 + clamp(along, 0, 3000))), ac.pos); want = l.speed + clamp(along * 0.045, -40, 55); z = l.pos.z + S.z;
      const r = sub(ac.pos, l.pos), dr = len(r); if (dr < Math.hypot(S.x, S.y) * 0.62) { aim = add(aim, mul(norm(r), 2500)); z += 40; }          // (you came too close: it opens the gap)
    } else {                                                          // you are still on the ground (or gone): a wide circle over the field
      const f = terr.airfield || { x: 0, y: 0 }, r = V(ac.pos.x - f.x, ac.pos.y - f.y, 0), d = len(r) || 1, k = clamp((d - 6000) / 3000, -1, 1);
      aim = V(-r.y / d - r.x / d * k, r.x / d - r.y / d * k, 0); z = Math.max(2600, terr.height(ac.pos.x, ac.pos.y) + 2000); want = 190;
    }
    z = Math.max(z, terr.height(ac.pos.x + ac.vel.x * 10, ac.pos.y + ac.vel.y * 10) + 500);
    let dir = norm(V(aim.x, aim.y, 0), fwd);
    const a = clamp(Math.atan2(fwd.x * dir.y - fwd.y * dir.x, dot(fwd, dir)), -0.45, 0.45), ca = Math.cos(a), sa = Math.sin(a);
    dir = V(fwd.x * ca - fwd.y * sa, fwd.x * sa + fwd.y * ca, clamp((z - ac.pos.z) / 1300, -0.16, 0.14));
    steerTowards(ac.fm, norm(dir), c, 0.9, 0.6);
    c.throttle = clamp(0.72 + (want - ac.speed) * 0.05, 0.12, 1); c.airbrake = ac.speed > want + 22; ac.trigger = false;
    // the bombs
    this.cool -= dt;
    if (this.go && this.bombs > 0 && this.cool <= 0) {
      const u = this.choose(world), sp = this.o.store;
      if (!u) this.bombs = 0;
      else {
        const dx = u.pos.x - ac.pos.x, dy = u.pos.y - ac.pos.y, d = Math.hypot(dx, dy), off = Math.acos(clamp((dx * fwd.x + dy * fwd.y) / Math.max(1, d), -1, 1));
        if (d < guidedReach(sp, ac.pos.z - u.pos.z, ac.speed) * 0.92 && off < 40 * DEG && (ac.doors || 0) > 0.85) {
          world.addOrdnance(new Ordnance(sp, ac, sub(ac.pos, mul(ac.fm.up, 2.4)), sub(ac.vel, mul(ac.fm.up, sp.eject || 3)), ac.forward, u)); this.bombs--; this.n++; this.cool = 0.7;
          if (this.o.onDrop && this.n === 1) this.o.onDrop(ac, sp);
        } else this.cool = 0.2;
      }
    }
    ac.doors = clamp((ac.doors || 0) + (this.dropping ? dt / 1.2 : -dt / 2), 0, 1);
    if (ac.spec.gunTail) this.tailGun(dt, world);
  }
}
// interceptors that want the bombers more than their escort: their distance counts less
export const hunterOf = (pilot, k = 0.4) => { pilot.prefer = (e) => (e.spec.bomber ? k : 1); return pilot; };
