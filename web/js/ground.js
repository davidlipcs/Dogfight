// Ground attack: bombs and unguided rockets in flight (Ordnance), the bomb / rocket aiming point (impactPoint),
// and the ground forces they are dropped on (GroundForces): a tank column on the move, a short range heat-seeking
// SAM and quad 23 mm guns that shoot back, a search radar that wakes the SAMs up, hangars. GroundView draws them.
// The ordnance flies in world.missiles (so the renderer, the replay and the missile camera take it as it is);
// it carries `ag` and no guidance, so the warners and the AI ignore it.
import { G, V, add, sub, mul, dot, len, copy, norm, clamp, rng } from './util.js';
import { Missile, gunLead, irIntensity, irLockRange, BELTS } from './weapons.js';
import { SAM_MISSILE, AAA_GUN } from './specs.js';

let oids = 1000000;                 // (missiles count from 1: the replay keys both by id)

// --------------------------------------------------------------------- ordnance
export class Ordnance {
  constructor(spec, shooter, pos, vel, dir) {
    this.id = oids++; this.spec = spec; this.ag = spec.ag; this.shooter = shooter;
    this.pos = copy(pos); this.vel = copy(vel); this.dir = norm(dir); this.age = 0; this.alive = true;
    this.status = spec.ag === 'bomb' ? 'ZUHAN' : 'RAKÉTA'; this.intended = null;
  }
  get burning() { return this.ag === 'rocket' && this.age < this.spec.burn; }
  get guidedTarget() { return null; }
  update(dt, world) {
    if (!this.alive) return;
    this.age += dt;
    const old = copy(this.pos);
    stepBallistic(this.spec, this.pos, this.vel, this.age, dt);
    if (len(this.vel) > 1) this.dir = norm(this.vel);
    const gf = world.ground;
    if (gf && this.age > 0.15) {
      const u = gf.segmentHit(old, this.pos);
      if (u) { this.pos.copy(u.hitAt); this.detonate(world, true, u); return; }
    }
    const h = world.terrain.height(this.pos.x, this.pos.y);
    if (this.pos.z <= h) { this.pos.z = h; this.detonate(world, true); return; }
    if (this.age > 90) this.alive = false;
  }
  detonate(world, ground, direct = null) {
    if (!this.alive) return;
    this.alive = false;
    const sp = this.spec, b = sp.blast, k = (this.shooter && this.shooter.blastMult) || 1, bomb = this.ag === 'bomb';
    const blast = { lethal: b.lethal * k, radius: b.radius * k, damage: b.damage };
    if (world.ground) world.ground.blast(this.pos, blast, this.shooter, sp.name, world, direct);
    // jets near the blast (the one that dropped it too, if it flew that low): the shock and the fragments
    const reach = blast.radius * 1.6;
    for (const ac of world.aircraft) {
      if (!ac.alive) continue;
      const d = len(sub(ac.pos, this.pos));
      if (d >= reach) continue;
      const dmg = blast.damage * 0.5 * (d <= blast.lethal ? 1 : 1 - (d - blast.lethal) / (reach - blast.lethal));
      world.emit('hit', { target: ac, pos: copy(ac.pos), shooter: this.shooter, missile: this });
      ac.takeDamage(dmg, this.shooter, sp.name, world);
    }
    world.emit('explosion', { pos: copy(this.pos), size: (bomb ? 3 : 1.1) * (k > 1 ? 1.3 : 1), ground, kind: bomb ? 'strike' : 'rocket' });
    world.emit('missile_end', { missile: this });
  }
}
// one step of a bomb or a rocket: gravity, drag, and the rocket motor along the flight path while it burns
function stepBallistic(sp, pos, vel, age, dt) {
  const v = len(vel), k = sp.dragK * v;
  let ax = -k * vel.x, ay = -k * vel.y, az = -k * vel.z - G;
  if (sp.ag === 'rocket' && age < sp.burn && v > 1) { const a = sp.accel / v; ax += a * vel.x; ay += a * vel.y; az += a * vel.z; }
  vel.x += ax * dt; vel.y += ay * dt; vel.z += az * dt;
  pos.x += vel.x * dt; pos.y += vel.y * dt; pos.z += vel.z * dt;
}
// where a bomb dropped / a rocket fired now would hit the ground: {pos, t} or null (the aiming pipper)
export function impactPoint(spec, pos, vel, terrain, maxT = 40) {
  const p = copy(pos), v = copy(vel), dt = spec.ag === 'rocket' ? 0.02 : 0.04;
  for (let t = 0; t < maxT; t += dt) {
    stepBallistic(spec, p, v, t, dt);
    const h = terrain.height(p.x, p.y);
    if (p.z <= h) { p.z = h; return { pos: p, t: t + dt }; }
  }
  return null;
}
// what a pod or a rack lets go of: the store's own round (a pod fires Hydra rockets), or the store itself
export const roundOf = (spec) => spec.round || spec;

// --------------------------------------------------------------------- the units
// hp; gunK / blastK: how much a gun round / a blast hurts it; r / h: its size for hits (m); score
export const UNITS = {
  tank: { name: 'Harckocsi', hp: 260, gunK: 0.12, blastK: 1, r: 3.6, h: 2.4, score: 150, primary: true },
  truck: { name: 'Teherautó', hp: 45, gunK: 1, blastK: 1.3, r: 3.6, h: 2.9, score: 60, primary: true },
  sam: { name: 'Légvédelmi rakéta', hp: 90, gunK: 0.5, blastK: 1, r: 3.4, h: 3.4, score: 250 },
  aaa: { name: 'Légvédelmi gépágyú', hp: 60, gunK: 0.8, blastK: 1.2, r: 2.6, h: 2.0, score: 200 },
  radar: { name: 'Radar', hp: 80, gunK: 1, blastK: 1.3, r: 4, h: 7, score: 200 },
  hangar: { name: 'Hangár', hp: 720, gunK: 0.05, blastK: 1, r: 17, h: 10, score: 300, primary: true },
  ship: { name: 'Szállítóhajó', hp: 900, gunK: 0.05, blastK: 1, r: 24, h: 14, score: 300, primary: true },
  destroyer: { name: 'Rombolóhajó (légvédelem)', hp: 700, gunK: 0.06, blastK: 1, r: 20, h: 14, score: 450, primary: true },
  bomber: { name: 'Bombázó a földön', hp: 240, gunK: 0.5, blastK: 1.2, r: 14, h: 5, score: 350, primary: true },
};
const AAA_RANGE = 2400, SAM_RANGE = 6500, SAM_ROUNDS = 4, SAM_RELOAD = 11;
const AAA_TRACER = [1, 0.62, 0.34, 0.95, 0.28, 0.08];        // their tracers glow orange-red

export class GroundForces {
  constructor(terrain, seed = 1, opts = {}) {
    this.terrain = terrain; this.rnd = rng(seed); this.units = []; this.sites = []; this.time = 0;
    this.skill = opts.skill ?? 0.6;               // 0..1: how well the guns aim and how fast the SAMs react
    this.passive = !!opts.passive;                // test flight: the defences do not shoot
    this.version = 0;                             // +1 when units are added (GroundView rebuilds)
  }
  // ------------------------------------------------------------- placing
  // a flat piece of land near (x, y): tries a ring of points around it
  findLand(x, y, spread = 3000, flat = 0.12) {
    const T = this.terrain, r = this.rnd;
    for (let i = 0; i < 60; i++) {
      const a = r() * Math.PI * 2, d = i === 0 ? 0 : spread * Math.sqrt(r());
      const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
      if (T.rawHeight(px, py) < 3 || T.slope(px, py, 20) > flat) continue;
      let ok = true;
      for (let k = 0; k < 6 && ok; k++) { const b = k * Math.PI / 3; if (T.rawHeight(px + Math.cos(b) * 400, py + Math.sin(b) * 400) < 2) ok = false; }
      if (ok) return [px, py];
    }
    return [x, y];
  }
  // open water near (x, y) for ships
  findSea(x, y, spread = 6000) {
    const T = this.terrain, r = this.rnd;
    for (let i = 0; i < 60; i++) {
      const a = r() * Math.PI * 2, d = i === 0 ? 0 : spread * Math.sqrt(r()), px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
      let ok = T.rawHeight(px, py) < -4;
      for (let k = 0; k < 6 && ok; k++) { const b = k * Math.PI / 3; if (T.rawHeight(px + Math.cos(b) * 150, py + Math.sin(b) * 150) > -2) ok = false; }
      if (ok) return [px, py];
    }
    return [x, y];
  }
  addUnit(kind, site, x, y, yaw, extra = {}) {
    const def = UNITS[kind];
    const u = { kind, def, site, hp: def.hp, x, y, yaw, along: 0, deadAt: null, pos: V(x, y, this.terrain.height(x, y)), hitAt: V(),
      aimYaw: yaw, aimPitch: 0.2, reload: 2 + this.rnd() * 4, fired: 0, track: 0, burst: 0, pause: 0, acc: 0, err: V(), ...extra };
    if (kind === 'sam' || kind === 'aaa' || kind === 'radar' || kind === 'destroyer') {
      u.shooter = { name: kind === 'sam' || kind === 'destroyer' ? 'Strela-10' : kind === 'aaa' ? 'ZU-23' : 'radar', team: 'red', pos: u.pos, vel: V(), forward: V(Math.sin(yaw), Math.cos(yaw), 0),
        alive: true, blastMult: 1, kills: 0, ground: true, tracerColor: AAA_TRACER };
    }
    this.units.push(u); site.units.push(u);
    return u;
  }
  // a target area: a tank column on a road (moving, it halts when attacked), the air defence beside it (a SAM,
  // two guns, a search radar) and a depot with hangars; `size` 0..2 adds units
  addStrikeArea(cx, cy, size = 1, opts = {}) {
    const r = this.rnd, [x, y] = this.findLand(cx, cy, 5000);
    const site = { x, y, units: [], route: null, haltAt: null, name: opts.name || 'Célterület' };
    this.sites.push(site);
    // the column: along a direction that stays on land for its whole run
    let dir = null;
    for (let i = 0; i < 12 && !dir; i++) {
      const a = r() * Math.PI * 2, d = V(Math.cos(a), Math.sin(a), 0);
      let ok = true;
      for (let s = -300; s <= 2800 && ok; s += 300) if (this.terrain.rawHeight(x + d.x * s, y + d.y * s) < 3) ok = false;
      if (ok) dir = d;
    }
    dir = dir || V(0, 1, 0);
    site.route = { x, y, dir, speed: opts.moving === false ? 0 : 6.5, t0: this.time, run: 2600 };
    const yaw = Math.atan2(dir.x, dir.y);
    const kinds = size >= 2 ? ['tank', 'tank', 'truck', 'tank', 'tank', 'truck', 'tank', 'truck'] : size === 1 ? ['tank', 'tank', 'truck', 'tank', 'truck', 'tank', 'truck']
      : ['tank', 'truck', 'tank', 'truck', 'tank'];
    kinds.forEach((kind, i) => this.addUnit(kind, site, x, y, yaw, { along: -i * 30, moving: true }));
    // the air defence: off the road to the side, the depot on the other side
    const side = V(dir.y, -dir.x, 0), at = (s, f) => [x + side.x * s + dir.x * f, y + side.y * s + dir.y * f];
    const place = (kind, s, f, yw = yaw) => { const [px, py] = at(s, f); this.addUnit(kind, site, px, py, yw); };
    place('sam', 380 + r() * 120, 200 + r() * 200);
    if (size > 1) place('sam', -520, 900);
    place('aaa', 160, -120); place('aaa', 260 + r() * 80, 520);
    if (size > 0) place('aaa', -300, 300);
    place('radar', 620, 380 + r() * 150);
    place('hangar', -420, -60, yaw + Math.PI / 2);
    place('hangar', -440, 60, yaw + Math.PI / 2);
    if (size > 1) place('hangar', -440, 180, yaw + Math.PI / 2);
    place('truck', -360, 240, yaw + 0.4);
    for (const u of site.units) this.place(u, this.time);
    this.version++;
    return site;
  }
  // a few targets on their own (test flight): a tank, a truck, a hangar - the defences do not shoot
  addRange(cx, cy) {
    const [x, y] = this.findLand(cx, cy, 4000);
    const site = { x, y, units: [], route: null, haltAt: null, name: 'Lőtér' };
    this.sites.push(site);
    const yaw = 0;
    [['tank', 0, 0], ['tank', 40, 0], ['truck', -40, 10], ['truck', 80, -10], ['sam', 0, 160], ['aaa', 120, 140], ['radar', -150, 150], ['hangar', 0, -160]]
      .forEach(([k, dx, dy]) => this.addUnit(k, site, x + dx, y + dy, yaw));
    for (const u of site.units) this.place(u, this.time);
    this.version++;
    return site;
  }
  // where a unit is at time t (the column moves along its road: the same at any time, so the replay can ask)
  place(u, t) {
    const s = u.site, R = s.route;
    let x = u.x, y = u.y;
    if (u.moving && R) {
      const end = Math.min(t, s.haltAt ?? Infinity, u.deadAt ?? Infinity);
      const run = clamp(R.speed * (end - R.t0), 0, R.run) + u.along;
      x = R.x + R.dir.x * run; y = R.y + R.dir.y * run;
    }
    u.pos.set(x, y, this.terrain.height(x, y));
    return u.pos;
  }
  dead(u, t = this.time) { return u.deadAt !== null && u.deadAt <= t; }
  get alive() { return this.units.filter((u) => u.deadAt === null); }
  primaryLeft(site = null) { return this.units.filter((u) => u.deadAt === null && u.def.primary && (!site || u.site === site)).length; }
  defenceLeft(site = null) { return this.units.filter((u) => u.deadAt === null && !u.def.primary && (!site || u.site === site)).length; }
  clear() { this.units = []; this.sites = []; this.version++; }
  // test flight: a destroyed target stands up again
  revive(u) { u.hp = u.def.hp; u.deadAt = null; u.fired = 0; if (u.shooter) u.shooter.alive = true; }
  // keep only the last n areas (older wrecks go)
  prune(n) {
    while (this.sites.length > n) { const s = this.sites.shift(); this.units = this.units.filter((u) => u.site !== s); }
    this.version++;
  }

  // ------------------------------------------------------------- the defenders
  update(dt, world) {
    this.time = world.time;
    const radarUp = new Set();
    for (const u of this.units) {
      if (u.deadAt !== null) continue;
      if (u.moving) this.place(u, this.time);
      if (u.kind === 'radar') { u.aimYaw += dt * 2.1; radarUp.add(u.site); }
    }
    if (this.passive) return;
    for (const u of this.units) {
      if (u.deadAt !== null) continue;
      if (u.kind === 'sam' || u.kind === 'destroyer') this.samStep(u, dt, world, radarUp.has(u.site) || u.kind === 'destroyer');
      else if (u.kind === 'aaa') this.aaaStep(u, dt, world);
    }
  }
  // the nearest enemy jet in range and in sight
  targetFor(u, world, range) {
    const top = V(u.pos.x, u.pos.y, u.pos.z + 3);
    let best = null, bd = range;
    for (const ac of world.aircraft) {
      if (!ac.alive || ac.team === 'red' || ac.ghost || ac.onGround) continue;
      const d = len(sub(ac.pos, top));
      if (d < bd && world.terrain.lineOfSight(top, ac.pos, 16)) { best = ac; bd = d; }
    }
    return best;
  }
  turn(u, dir, dt, rate) {
    const yaw = Math.atan2(dir.x, dir.y), pitch = Math.asin(clamp(dir.z, -1, 1));
    let dy = yaw - u.aimYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    u.aimYaw += clamp(dy, -rate * dt, rate * dt); u.aimPitch += clamp(pitch - u.aimPitch, -rate * dt, rate * dt);
    return Math.abs(dy) < 0.08;
  }
  // the SAM: it needs a few seconds to find and follow a jet (much less when its radar points it there); it
  // launches only when its heat seeker can already see the jet (head-on a jet is cool: it waits for the pass)
  samStep(u, dt, world, radarUp) {
    u.reload -= dt;
    const t = this.targetFor(u, world, SAM_RANGE * (radarUp ? 1 : 0.75));
    if (!t) { u.track = Math.max(0, u.track - dt); u.target = null; return; }
    const top = V(u.pos.x, u.pos.y, u.pos.z + 3), to = sub(t.pos, top), d = len(to);
    const aimed = this.turn(u, norm(to), dt, 1.2);
    u.target = t; u.track += dt;
    if (u.fired >= SAM_ROUNDS || u.reload > 0 || !aimed || u.track < (radarUp ? 1.5 : 4) * (1.3 - this.skill * 0.5)) return;
    if (d < SAM_MISSILE.minRange || d > irLockRange(SAM_MISSILE.seekerRange, irIntensity(t, top))) return;
    const dir = norm(add(to, V(0, 0, d * 0.12)));
    const m = new Missile(SAM_MISSILE, u.shooter, add(top, mul(dir, 2)), mul(dir, 28), dir, this.rnd, t, dir);
    world.addMissile(m);
    world.emit('message', { to: t, text: 'SAM INDÍTÁS! – flare (X) és fordulj', level: 'bad', key: 'sam' });
    u.fired++; u.reload = SAM_RELOAD * (1.2 - this.skill * 0.4);
  }
  // the quad guns: short bursts with lead, a wandering aiming error (worse on the easier levels)
  aaaStep(u, dt, world) {
    const t = this.targetFor(u, world, AAA_RANGE);
    if (!t) { u.burst = 0; return; }
    const muzzle = V(u.pos.x, u.pos.y, u.pos.z + 1.6);
    const [dir] = gunLead(muzzle, V(), t.pos, t.vel, AAA_GUN);
    // the gunner's error: drifts to a new offset every second or two (35 mrad on easy, 7 on ace)
    const sig = 0.035 - 0.028 * this.skill, R = this.rnd;
    u.errT = (u.errT ?? 0) - dt;
    if (u.errT <= 0) { u.errGoal = V(R.gauss(0, sig), R.gauss(0, sig), R.gauss(0, sig * 0.7)); u.errT = 1 + R() * 1.5; }
    u.err.lerp(u.errGoal, Math.min(1, dt * 1.5));
    const aim = norm(add(dir, u.err));
    const aimed = this.turn(u, aim, dt, 1.6);
    if (u.pause > 0) { u.pause -= dt; return; }
    if (!aimed) return;
    u.burst += dt;
    if (u.burst > 1.1 + R() * 0.8) { u.burst = 0; u.pause = 1.2 + R() * 1.4; return; }
    u.acc += dt * AAA_GUN.rateRpm / 60;
    const n = Math.floor(u.acc); u.acc -= n;
    const s = AAA_GUN.dispersionMrad * 1e-3;
    for (let i = 0; i < n; i++) {
      u.fired++;
      const fwd = V(Math.sin(u.aimYaw) * Math.cos(u.aimPitch), Math.cos(u.aimYaw) * Math.cos(u.aimPitch), Math.sin(u.aimPitch));
      const d = norm(add(fwd, V(R.gauss(0, s), R.gauss(0, s), R.gauss(0, s))));
      world.bullets.push({ pos: add(muzzle, mul(d, 2.5)), vel: mul(d, AAA_GUN.muzzle), age: 0, owner: u.shooter, alive: true, tracer: u.fired % 3 === 0, spec: AAA_GUN, belt: BELTS.mixed });
    }
  }
  // threats for the player's radar warner: a search radar that sees the jet, a SAM following it
  rwrThreats(o, world, bearing) {
    const out = [];
    for (const u of this.units) {
      if (u.deadAt !== null) continue;
      if (u.kind === 'radar') {
        const top = V(u.pos.x, u.pos.y, u.pos.z + 6);
        if (len(sub(o.pos, top)) < 22000 && world.terrain.lineOfSight(top, o.pos, 12)) out.push({ source: u.shooter, symbol: 'S', level: 'search', bearing: bearing(u.pos) });
      } else if (u.kind === 'sam' && u.target === o && u.track > 0.5) out.push({ source: u.shooter, symbol: 'SA', level: 'lock', bearing: bearing(u.pos) });
    }
    return out;
  }

  // ------------------------------------------------------------- hits
  // the unit a bomb or rocket path p0 -> p1 runs into (it stores where: u.hitAt)
  segmentHit(p0, p1) {
    let best = null, bt = 2;
    for (const u of this.units) {
      if (u.deadAt !== null) continue;
      const t = segBox(p0, p1, u.pos, u.def.r * (u.kind === 'hangar' ? 1 : 0.75), u.def.h);
      if (t !== null && t < bt) { bt = t; best = u; }
    }
    if (best) best.hitAt.copy(p0).lerp(p1, bt);
    return best;
  }
  // a gun round: true if it struck a unit (that unit takes the damage)
  bulletHit(b, old, world) {
    if (!b.owner || b.owner.team === 'red' || b.pos.z > this.maxTop()) return false;
    const u = this.segmentHit(old, b.pos);
    if (!u) return false;
    const belt = b.belt || BELTS.mixed, armour = u.kind === 'tank' || u.kind === 'sam';
    world.emit('ghit', { pos: copy(u.hitAt), unit: u, shooter: b.owner });
    this.damage(u, b.spec.damage * belt.dmg * u.def.gunK * (armour && belt.id === 'ap' ? 2.2 : 1), b.owner, b.spec.name, world);
    return true;
  }
  maxTop() {
    if (!this.units.length) return -1e9;
    if (!this.topCache || this.topCache.t !== this.time) {
      let m = -1e9;
      for (const u of this.units) m = Math.max(m, u.pos.z + u.def.h);
      this.topCache = { t: this.time, m };
    }
    return this.topCache.m + 2;
  }
  // a blast: every unit near takes damage by distance (a direct hit counts as lethal)
  blast(pos, b, shooter, weapon, world, direct = null) {
    for (const u of this.units) {
      if (u.deadAt !== null) continue;
      const c = V(u.pos.x, u.pos.y, u.pos.z + u.def.h / 2), d = u === direct ? 0 : Math.max(0, len(sub(c, pos)) - u.def.r * 0.6);
      if (d >= b.radius) continue;
      const f = d <= b.lethal ? 1 : Math.pow(1 - (d - b.lethal) / (b.radius - b.lethal), 1.3);
      this.damage(u, b.damage * f * u.def.blastK, shooter, weapon, world);
    }
  }
  damage(u, amount, shooter, weapon, world) {
    if (u.deadAt !== null || amount <= 0) return;
    u.hp -= amount;
    if (u.site.route && u.site.haltAt === null) u.site.haltAt = world.time;        // the column stops when attacked
    if (u.hp > 0) return;
    u.deadAt = world.time; u.hp = 0;
    if (u.shooter) u.shooter.alive = false;
    const big = u.kind === 'hangar' || u.kind === 'ship' || u.kind === 'destroyer' ? 2.6 : u.kind === 'sam' || u.kind === 'radar' ? 1.6 : 1.2;
    world.emit('explosion', { pos: V(u.pos.x, u.pos.y, u.pos.z + u.def.h * 0.5), size: big, ground: true, kind: 'strike' });
    world.emit('groundkill', { unit: u, killer: shooter, weapon });
  }
}
// where the segment p0-p1 enters the upright box around c (half width r, height h): its t (0..1) or null
function segBox(p0, p1, c, r, h) {
  let t0 = 0, t1 = 1;
  const lo = [c.x - r, c.y - r, c.z - 0.5], hi = [c.x + r, c.y + r, c.z + h], a = [p0.x, p0.y, p0.z], b = [p1.x, p1.y, p1.z];
  for (let i = 0; i < 3; i++) {
    const d = b[i] - a[i];
    if (Math.abs(d) < 1e-9) { if (a[i] < lo[i] || a[i] > hi[i]) return null; continue; }
    let u0 = (lo[i] - a[i]) / d, u1 = (hi[i] - a[i]) / d;
    if (u0 > u1) [u0, u1] = [u1, u0];
    t0 = Math.max(t0, u0); t1 = Math.min(t1, u1);
    if (t0 > t1) return null;
  }
  return t0;
}

// --------------------------------------------------------------------- drawing
// Low-poly models built in code (one merged, vertex-coloured mesh per unit; the turret, the launcher and the
// radar aerial turn on their own). A destroyed unit goes burnt black, its turret knocked askew.
const OLIVE = [0.29, 0.31, 0.2], OLIVE_D = [0.22, 0.24, 0.15], TRACK = [0.12, 0.12, 0.11], CANVAS = [0.36, 0.36, 0.25], STEEL = [0.2, 0.21, 0.2],
  CONCRETE = [0.42, 0.43, 0.38], SAND = [0.5, 0.45, 0.33], GLASS = [0.12, 0.15, 0.17], MISSILE = [0.62, 0.64, 0.6];
function part(geo, col, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (rx || ry || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'XYZ')));
  g.translate(x, y, z);
  // the colours above are sRGB (as picked by eye); vertex colours are read as linear, so convert them
  const n = g.attributes.position.count, c = new Float32Array(n * 3), r = col[0] ** 2.2, gg = col[1] ** 2.2, b = col[2] ** 2.2;
  for (let i = 0; i < n; i++) { c[i * 3] = r; c[i * 3 + 1] = gg; c[i * 3 + 2] = b; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
const box = (w, l, h, col, x, y, z, rz = 0) => part(new THREE.BoxGeometry(w, l, h), col, x, y, z + h / 2, 0, 0, rz);
// a cylinder along Y (barrels, tubes) or upright (wheels lie on X: rz = PI/2)
const cylY = (r, L, col, x, y, z, seg = 8) => part(new THREE.CylinderGeometry(r, r, L, seg), col, x, y + L / 2, z);
const wheel = (r, w, col, x, y, z) => part(new THREE.CylinderGeometry(r, r, w, 10), col, x, y, z, 0, 0, Math.PI / 2);
function merge(parts) {
  let n = 0;
  for (const p of parts) n += p.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const p of parts) {
    pos.set(p.attributes.position.array, o * 3); nor.set(p.attributes.normal.array, o * 3); col.set(p.attributes.color.array, o * 3);
    o += p.attributes.position.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}
// +Y is the unit's front, +Z up; each model: body (fixed) and top (turns: turret, launcher, aerial), top at `pivot`
function buildModels() {
  const M = {};
  const tracks = (L, w, gap) => [box(w, L, 0.95, TRACK, -gap, 0, 0.05), box(w, L, 0.95, TRACK, gap, 0, 0.05)];
  M.tank = {
    body: merge([...tracks(6.6, 0.62, 1.48), box(3.0, 6.3, 0.75, OLIVE, 0, 0, 0.55), box(3.5, 6.0, 0.18, OLIVE_D, 0, -0.2, 1.22),
      part(new THREE.BoxGeometry(3.0, 1.2, 0.6), OLIVE, 0, 3.25, 0.95, -0.55), box(1.0, 0.6, 0.5, OLIVE_D, 1.1, -3.0, 1.3), box(1.0, 0.6, 0.5, OLIVE_D, -1.1, -3.0, 1.3)]),
    top: merge([part(new THREE.CylinderGeometry(1.05, 1.3, 0.62, 10), OLIVE, 0, 0, 0.31, Math.PI / 2), part(new THREE.SphereGeometry(0.35, 6, 4), OLIVE_D, 0.5, -0.3, 0.7),
      cylY(0.085, 4.6, STEEL, 0, 0.9, 0.32), cylY(0.13, 0.6, OLIVE_D, 0, 0.8, 0.32), box(0.5, 0.9, 0.2, OLIVE_D, -0.7, -1.0, 0.55)]),
    pivot: [0, -0.4, 1.4], dead: [0.3, 0.45, 0.25],
  };
  M.truck = {
    body: merge([box(2.3, 7.0, 0.35, STEEL, 0, 0, 0.75), box(2.35, 2.2, 1.55, OLIVE, 0, 2.3, 1.05), box(2.0, 0.08, 0.6, GLASS, 0, 3.41, 1.85),
      box(2.4, 4.4, 0.55, OLIVE_D, 0, -1.2, 1.1), part(new THREE.CylinderGeometry(1.2, 1.2, 4.4, 10, 1, false, -Math.PI / 2, Math.PI), CANVAS, 0, -1.2, 1.65),
      ...[2.4, -0.6, -2.4].flatMap((yy) => [wheel(0.55, 0.38, TRACK, -1.05, yy, 0.55), wheel(0.55, 0.38, TRACK, 1.05, yy, 0.55)])]),
    top: null, pivot: [0, 0, 0],
  };
  M.sam = {
    body: merge([...tracks(6.2, 0.55, 1.25), box(2.6, 6.0, 1.0, OLIVE, 0, 0, 0.5), part(new THREE.BoxGeometry(2.6, 1.0, 0.7), OLIVE, 0, 2.95, 0.95, -0.6), box(1.6, 1.7, 0.6, OLIVE_D, 0, 1.8, 1.5)]),
    top: merge([part(new THREE.CylinderGeometry(0.75, 0.85, 0.6, 10), OLIVE_D, 0, 0, 0.3, Math.PI / 2), box(0.25, 0.5, 1.2, OLIVE, 0, 0, 0.5), box(2.8, 0.25, 0.25, STEEL, 0, 0, 1.2),
      ...[-1, 1].flatMap((s) => [cylY(0.15, 2.3, MISSILE, s * 1.15, -0.9, 1.05), cylY(0.15, 2.3, MISSILE, s * 1.15, -0.9, 1.4)])]),
    pivot: [0, -1.1, 1.5], elevate: true, dead: [0.15, 0.3, 0.1],
  };
  M.aaa = {
    body: merge([...Array.from({ length: 10 }, (_, i) => { const a = i / 10 * Math.PI * 2; return box(1.6, 0.9, 0.8, SAND, Math.cos(a) * 3.2, Math.sin(a) * 3.2, 0, a + Math.PI / 2); }),
      box(1.8, 3.0, 0.35, STEEL, 0, 0, 0.3), wheel(0.4, 0.3, TRACK, -1.0, 0, 0.4), wheel(0.4, 0.3, TRACK, 1.0, 0, 0.4)]),
    top: merge([box(1.4, 1.2, 0.6, OLIVE, 0, 0, 0), box(1.5, 0.08, 0.7, OLIVE_D, 0, 0.7, 0.35), cylY(0.05, 2.6, STEEL, -0.28, 0.4, 0.45), cylY(0.05, 2.6, STEEL, 0.28, 0.4, 0.45),
      box(0.3, 0.6, 0.6, OLIVE_D, -0.55, -0.1, 0.3), box(0.3, 0.6, 0.6, OLIVE_D, 0.55, -0.1, 0.3)]),
    pivot: [0, 0, 0.7], elevate: true, dead: [0.2, 0.2, 0.3],
  };
  M.radar = {
    body: merge([box(2.4, 6.4, 0.35, STEEL, 0, 0, 0.75), box(2.4, 2.0, 1.5, OLIVE, 0, 2.2, 1.0), box(2.5, 4.0, 2.0, OLIVE_D, 0, -1.2, 1.1),
      ...[2.2, -0.4, -2.2].flatMap((yy) => [wheel(0.5, 0.35, TRACK, -1.05, yy, 0.5), wheel(0.5, 0.35, TRACK, 1.05, yy, 0.5)]),
      part(new THREE.CylinderGeometry(0.1, 0.14, 2.2, 6), STEEL, 0, -1.2, 4.2, Math.PI / 2, 0, 0)]),
    top: merge([box(6.0, 0.25, 1.6, STEEL, 0, 0, 0), ...[-2.4, -0.8, 0.8, 2.4].map((xx) => box(0.08, 0.9, 1.5, STEEL, xx, 0.5, 0.05)), box(0.6, 0.6, 0.3, OLIVE_D, 0, 0, -0.3)]),
    pivot: [0, -1.2, 5.3], dead: [0.6, 0.2, 0.15],
  };
  M.hangar = {
    body: merge([part(new THREE.CylinderGeometry(12, 12, 34, 14, 1, true, -Math.PI / 2, Math.PI), CONCRETE),
      part(new THREE.CircleGeometry(12, 14, 0, Math.PI), [0.3, 0.31, 0.27], 0, -17, 0, Math.PI / 2, 0, 0),
      part(new THREE.CircleGeometry(11.6, 14, Math.PI, Math.PI), [0.2, 0.21, 0.19], 0, 17, 0, -Math.PI / 2, 0, 0), box(26, 38, 0.3, [0.36, 0.36, 0.33], 0, 0, -0.1)]),
    top: null, pivot: [0, 0, 0], squash: true,
  };
  const HULL = [0.34, 0.37, 0.4], HULL_D = [0.2, 0.22, 0.25], GREY = [0.52, 0.54, 0.56];
  M.ship = {
    body: merge([box(11, 70, 5, HULL_D, 0, 0, -1), part(new THREE.ConeGeometry(5.5, 12, 4), HULL_D, 0, 41, 1.5, -Math.PI / 2, 0, Math.PI / 4), box(9, 14, 7, GREY, 0, -22, 4), box(7, 8, 4, HULL, 0, -22, 11),
      box(8, 14, 3, [0.45, 0.2, 0.15], 0, 8, 4), box(8, 14, 3, [0.2, 0.3, 0.45], 0, 24, 4)]),
    top: null, pivot: [0, 0, 0], squash: true,
  };
  M.destroyer = {
    body: merge([box(10, 78, 5, HULL, 0, 0, -1), part(new THREE.ConeGeometry(5, 14, 4), HULL, 0, 45, 1.5, -Math.PI / 2, 0, Math.PI / 4), box(8, 16, 7, GREY, 0, -4, 4), box(5, 8, 5, GREY, 0, -4, 11),
      cylY(0.4, 12, STEEL, 0, -4, 16), box(6, 10, 2, HULL_D, 0, 26, 4), cylY(0.5, 8, STEEL, 0, 28, 6.5), box(6, 10, 2, HULL_D, 0, -30, 4)]),
    top: merge([box(1.6, 8, 0.4, STEEL, 0, 0, 0), ...[-1, 1].map((sx) => cylY(0.4, 6, MISSILE, sx * 1.8, -3, 0.5))]), pivot: [0, 8, 6], squash: true, elevate: true, dead: [0.1, 0.2, 0.1],
  };
  M.bomber = {
    body: merge([part(new THREE.CylinderGeometry(2.2, 1.6, 40, 8), GREY, 0, 0, 3.4, Math.PI / 2, 0, 0), part(new THREE.ConeGeometry(2.2, 6, 8), GREY, 0, 22, 3.4),
      box(46, 6, 0.6, GREY, 0, 2, 3, 0), box(14, 4, 0.5, GREY, 0, -17, 4.2), box(0.5, 4, 6, GREY, 0, -17, 5),
      ...[-9, -4, 4, 9].map((xx) => part(new THREE.CylinderGeometry(0.9, 0.9, 5, 8), STEEL, xx, 3, 2.2)), wheel(0.9, 0.5, TRACK, -2.5, 4, 0.9), wheel(0.9, 0.5, TRACK, 2.5, 4, 0.9)]),
    top: null, pivot: [0, 0, 0], squash: true,
  };
  return M;
}

export class GroundView {
  constructor(ground, scene, terrain) {
    this.ground = ground; this.scene = scene; this.terrain = terrain; this.group = new THREE.Group(); this.version = -1; this.items = [];
    scene.add(this.group);
    this.models = GroundView.models || (GroundView.models = buildModels());
    this.mat = GroundView.mat || (GroundView.mat = {
      live: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.12 }),
      dead: new THREE.MeshStandardMaterial({ vertexColors: true, color: 0x2c2926, roughness: 0.95, metalness: 0.05 }),
    });
  }
  rebuild() {
    for (const it of this.items) this.group.remove(it.root);
    this.items = [];
    for (const u of this.ground.units) {
      const md = this.models[u.kind], root = new THREE.Group(), body = new THREE.Mesh(md.body, this.mat.live);
      body.castShadow = true; body.receiveShadow = true;
      root.add(body);
      let top = null;
      if (md.top) { top = new THREE.Mesh(md.top, this.mat.live); top.castShadow = true; top.position.fromArray(md.pivot); root.add(top); }
      this.group.add(root);
      this.items.push({ u, root, body, top, md, dead: false });
    }
    this.version = this.ground.version;
  }
  update(t, camPos) {
    const G = this.ground;
    if (this.version !== G.version) this.rebuild();
    for (const it of this.items) {
      const u = it.u, p = G.place(u, t), far = Math.hypot(p.x - camPos.x, p.y - camPos.y, p.z - camPos.z) > (u.kind === 'hangar' ? 22000 : 9000);
      it.root.visible = !far;
      if (far) continue;
      const dead = G.dead(u, t);
      it.root.position.copy(p);
      // facing its road, tilted with the ground under it
      const fwd = V(Math.sin(u.yaw), Math.cos(u.yaw), 0), Lh = u.kind === 'hangar' ? 0 : 3;
      const pitch = Lh ? Math.atan2(this.terrain.height(p.x + fwd.x * Lh, p.y + fwd.y * Lh) - this.terrain.height(p.x - fwd.x * Lh, p.y - fwd.y * Lh), 2 * Lh) : 0;
      it.root.rotation.set(0, 0, 0); it.root.rotateZ(-u.yaw); it.root.rotateX(pitch);
      if (dead !== it.dead) {
        it.dead = dead;
        const m = dead ? this.mat.dead : this.mat.live;
        it.body.material = m; if (it.top) it.top.material = m;
        if (it.md.squash) it.root.scale.set(1, 1, dead ? 0.32 : 1);
      }
      if (it.top) {
        if (dead) { const d = it.md.dead || [0.2, 0.3, 0.1]; it.top.rotation.set(d[0], d[1], d[2]); }
        else {
          const yaw = (u.kind === 'radar' || u.kind === 'sam' || u.kind === 'aaa') ? u.aimYaw - u.yaw : 0;
          it.top.rotation.set(0, 0, 0); it.top.rotateZ(-yaw);
          if (it.md.elevate) it.top.rotateX(clamp(u.aimPitch, 0, 1.3));
        }
      }
    }
  }
  dispose() { this.scene.remove(this.group); this.items = []; }
}

// the models of the stores themselves (bomb, rocket pod, rocket), drawn by render.js's Models.missile
export function storeModel(key) {
  const c = storeModel.cache || (storeModel.cache = {});
  if (!c[key]) {
    const prof = (pts) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 14);
    if (key === 'Mk 82') {
      const L = 2.21, R = 0.137;
      c[key] = merge([part(prof([[0.001, -L / 2], [0.05, -L / 2], [R * 0.75, -L / 2 + 0.35], [R, -L / 2 + 0.85], [R, L / 2 - 0.55], [R * 0.7, L / 2 - 0.15], [0.03, L / 2], [0.001, L / 2]]), OLIVE),
        part(new THREE.CylinderGeometry(R + 0.004, R + 0.004, 0.06, 14), [0.75, 0.62, 0.14], 0, L / 2 - 0.52, 0),
        ...[0, 1, 2, 3].map((i) => part(new THREE.BoxGeometry(0.012, 0.42, 0.17).translate(0, 0, 0.17), OLIVE_D, 0, -L / 2 + 0.24, 0, 0, i * Math.PI / 2 + Math.PI / 4, 0)),
        box(0.05, 0.3, 0.06, STEEL, 0, 0, R - 0.01)]);
    } else if (key === 'LAU-68') {
      const L = 1.9, R = 0.18;
      c[key] = merge([part(prof([[0.001, -L / 2], [R * 0.92, -L / 2], [R, -L / 2 + 0.06], [R, L / 2 - 0.12], [R * 0.85, L / 2], [0.001, L / 2]]), [0.56, 0.58, 0.52]),
        part(new THREE.CylinderGeometry(R + 0.003, R + 0.003, 0.05, 14), [0.25, 0.26, 0.24], 0, L / 2 - 0.3, 0), box(0.06, 0.5, 0.08, STEEL, 0, 0, R - 0.02)]);
    } else {
      const L = 1.4, R = 0.035;
      c[key] = merge([part(prof([[0.001, -L / 2], [R, -L / 2], [R, L / 2 - 0.25], [0.001, L / 2]]), [0.5, 0.52, 0.48]),
        ...[0, 1, 2].map((i) => part(new THREE.BoxGeometry(0.01, 0.12, 0.08).translate(0, 0, 0.07), STEEL, 0, -L / 2 + 0.07, 0, 0, i * 2.094, 0))]);
    }
  }
  const mat = storeModel.mat || (storeModel.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.25 }));
  const m = new THREE.Mesh(c[key], mat); m.castShadow = true;
  return m;
}
export const STORE_MODELS = new Set(['Mk 82', 'LAU-68', 'Hydra 70']);
