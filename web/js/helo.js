// Attack helicopters over a battlefield (strike.js: troops in contact, a column on the march).  They fly on rails like the
// drones (swarm.js): from one firing place to the next, low, and send guided missiles at the other side's tanks.
import { V, add, mul, norm, clamp, DEG, qheading } from './util.js';
import { Ordnance } from './ground.js';
import { AG_WEAPONS } from './specs.js';

const ATGM = AG_WEAPONS.ATGM;
export class HeloPilot {
  // o: { site, home: V (where it comes from and goes to), dir: towards the other side, acc, shots, side }
  constructor(ac, o) {
    this.ac = ac; this.o = o; this.t = Math.random() * 9; this.yaw = Math.atan2(o.dir.x, o.dir.y); this.v = V(); this.shots = o.shots ?? 6; this.gun = 6 + Math.random() * 6; this.place = null; this.stay = 0; this.pit = 0; this.bank = 0; this.agl = 42 + Math.random() * 22;
    ac.pilot = this; ac.passive = true; if (ac.radar.on) ac.radar.togglePower();
    const fm = ac.fm; fm.gearDown = false; fm.gearPos = 0; fm.engine = 0.8;
    fm.step = (dt) => {
      fm.contactEvent = null; fm.onGround = false; fm.gLoad = 1; fm.mach = 0.15; fm.ias = 40;
      if (!ac.alive) { fm.vel.z -= 8 * dt; this.yaw += dt * 5; this.pit += (-22 - this.pit) * dt * 0.8; }          // shot down: it spins into the ground
      fm.pos = add(fm.pos, mul(fm.vel, dt)); fm.quat = qheading(this.yaw / DEG, this.pit);
    };
  }
  // a tank of the other side within reach
  prey(world) { let b = null, bd = 3300; for (const u of this.o.site.units) { if (u.team === this.ac.team || u.deadAt !== null || !u.def.armour) continue; const d = Math.hypot(u.pos.x - this.ac.pos.x, u.pos.y - this.ac.pos.y) * (0.8 + Math.random() * 0.4); if (d < bd) { bd = d; b = u; } } void world; return b; }
  think(world) {
    const ac = this.ac; for (const m of world.missiles) if (m.alive && m.shooter && m.shooter.team !== ac.team && (m.guidedTarget === ac || m.intended === ac)) { ac.dispense(world); break; }
    if (!this.goal || this.goal.deadAt !== null) this.goal = this.prey(world);
  }
  fly(dt, world) {
    const ac = this.ac, o = this.o, P = ac.pos, T = world.terrain, S = o.site, d = o.dir, r = V(d.y, -d.x, 0); this.t += dt;
    // its places: a line across the field, behind its own tanks
    if (!this.place || (this.stay -= dt) <= 0) {
      this.stay = 14 + Math.random() * 12; const own = S.units.filter((u) => u.team === ac.team && u.def.armour && u.deadAt === null), c = own.length ? own.reduce((q, u) => V(q.x + u.pos.x / own.length, q.y + u.pos.y / own.length, 0), V()) : V(S.x, S.y, 0);
      const s = (Math.random() - 0.5) * 1500, b = -(500 + Math.random() * 500); this.place = o.leave ? o.home : V(c.x + r.x * s + d.x * b, c.y + r.y * s + d.y * b, 0);
    }
    const to = V(this.place.x - P.x, this.place.y - P.y, 0), dist = Math.hypot(to.x, to.y), sp = Math.min(68, dist * 0.35), w = dist > 1 ? mul(to, sp / dist) : V(), k = Math.min(1, dt * 0.7);
    this.v.x += (w.x - this.v.x) * k; this.v.y += (w.y - this.v.y) * k;
    const h = Math.max(T.height(P.x, P.y), T.height(P.x + this.v.x * 3, P.y + this.v.y * 3), 0) + this.agl + Math.sin(this.t * 0.6) * 3, vz = clamp((h - P.z) * 0.6, -9, 12);
    ac.fm.vel = V(this.v.x, this.v.y, vz);
    // the nose: along the way when it is fast, at the target when it is slow
    const g = this.goal, fast = Math.hypot(this.v.x, this.v.y) > 25, a = fast || !g ? Math.atan2(this.v.x, this.v.y) : Math.atan2(g.pos.x - P.x, g.pos.y - P.y), e = Math.atan2(Math.sin(a - this.yaw), Math.cos(a - this.yaw));
    if (fast || g) this.yaw += clamp(e, -0.9 * dt, 0.9 * dt); this.pit += ((fast ? -9 : 1) - this.pit) * Math.min(1, dt * 1.2);
    this.gun -= dt;
    if (g && !fast && !o.leave && this.gun <= 0 && Math.abs(e) < 0.12 && this.shots > 0) {
      this.gun = 8 + Math.random() * 6; this.shots--; const hit = Math.random() < (o.acc ?? 0.6), f = norm(V(Math.sin(this.yaw), Math.cos(this.yaw), 0.05)), at = hit ? g : { spot: true, deadAt: null, def: g.def, pos: V(g.pos.x + (Math.random() - 0.5) * 60, g.pos.y + (Math.random() - 0.5) * 60, g.pos.z) }, s = this.shots % 2 ? 2.85 : -2.85;
      world.addOrdnance(new Ordnance(ATGM, ac, add(P, add(mul(ac.fm.right, s), V(0, 0, -0.5))), mul(f, 60), f, at)); if (o.onShot) o.onShot(ac, g);
    }
  }
}
