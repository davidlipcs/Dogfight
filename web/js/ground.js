// Ground attack: bombs, unguided rockets and guided weapons in flight (Ordnance), the bomb / rocket aiming point
// (impactPoint), the picked target of the guided ones (pickTarget), and the forces on the ground and at sea
// (GroundForces) of BOTH sides: tank columns and tank battles, short range heat-seeking SAMs, long range batteries
// that need their fire control radar, quad 23 mm guns, warships with their own missiles and guns, hangars, plants,
// fuel tanks, parked aircraft.  Every unit has a team: 'red' (the enemy) or 'blue' (yours); each side's defences
// shoot at the other side's aircraft.  groundmodels.js draws them, sites.js lays out the target areas.
// The ordnance flies in world.missiles (so the renderer, the replay and the missile camera take it as it is);
// it carries `ag` and no seeker, so the warners and the AI ignore it.
import { G, V, add, sub, mul, dot, len, copy, norm, clamp, rng } from './util.js';
import { Missile, gunLead, irIntensity, irLockRange, rcs, radarRange, BELTS, STT } from './weapons.js';
import { SAM_MISSILE, AAA_GUN, CIWS_GUN, LSAM_MISSILE, NSAM_MISSILE } from './specs.js';

let oids = 1000000;                 // (missiles count from 1: the replay keys both by id)

// --------------------------------------------------------------------- ordnance
export class Ordnance {
  constructor(spec, shooter, pos, vel, dir, target = null) {
    this.id = oids++; this.spec = spec; this.ag = spec.ag; this.shooter = shooter; this.gt = spec.guided ? target : null;
    this.pos = copy(pos); this.vel = copy(vel); this.dir = norm(dir); this.age = 0; this.alive = true;
    this.status = spec.ag === 'bomb' ? 'ZUHAN' : 'RAKÉTA'; this.intended = null;
  }
  get burning() { return this.ag !== 'bomb' && this.age > (this.ag === 'missile' ? 0.35 : 0) && this.age < this.spec.burn; }
  get guidedTarget() { return null; }
  update(dt, world) {
    if (!this.alive) return;
    this.age += dt;
    const old = copy(this.pos), sp = this.spec;
    if (sp.guided && this.age > 0.35 && (this.gt || sp.ag === 'missile')) this.steer(dt, world);
    else stepBallistic(sp, this.pos, this.vel, this.age, dt);
    if (len(this.vel) > 1) this.dir = norm(this.vel);
    const gf = world.ground;
    if (gf && this.age > 0.15) {
      const u = gf.segmentHit(old, this.pos);
      if (u) { this.pos.copy(u.hitAt); this.explode(world, false, u); return; }
      if ((sp.guided === 'ship' || sp.cruise) && gf.shotDown(this, dt, world)) { this.alive = false; world.emit('explosion', { pos: copy(this.pos), size: 1, kind: 'warhead' }); world.emit('missile_end', { missile: this }); return; }
    }
    const h = world.terrain.height(this.pos.x, this.pos.y);
    if (this.pos.z <= h) { this.pos.z = h; this.explode(world, true); }
    else if (this.age > (sp.ag === 'bomb' ? 110 : sp.ag === 'missile' ? (sp.cruise ? 280 : 140) : 12)) { this.alive = false; world.emit('missile_end', { missile: this }); }
  }
  // the guided ones: turn the velocity towards where the target will be (with a G limit), glide or fly on the motor
  steer(dt, world) {
    const sp = this.spec, v = Math.max(len(this.vel), 1), u = this.gt, dir = mul(this.vel, 1 / v);
    if (u && u.deadAt !== null && !u.spot) { this.gt = { spot: true, deadAt: null, pos: copy(u.pos), def: u.def }; }     // it is gone: go on to where it stood
    const ground = world.terrain.height(this.pos.x, this.pos.y);
    let want = dir, k = 2.6;
    if (this.gt) {
      const c = this.gt.pos, tp = V(c.x, c.y, c.z + (this.gt.def ? this.gt.def.h * 0.4 : 0)), flat = Math.hypot(c.x - this.pos.x, c.y - this.pos.y);
      if (sp.cruise && flat > 2200) {                                             // a cruise missile: it follows the ground a hundred metres up
        const T = world.terrain, at = (s) => T.height(this.pos.x + dir.x * v * s, this.pos.y + dir.y * v * s), z = Math.max(0, ground, at(2), at(4.5), at(8)) + sp.cruise, n = 1000 / flat;
        want = norm(V((c.x - this.pos.x) * n, (c.y - this.pos.y) * n, clamp((z - this.pos.z) * 1.1, -420, 420)));
      } else if (sp.skim && flat > 900) { const z = Math.max(0, ground) + sp.skim, n = 1000 / flat; want = norm(V((c.x - this.pos.x) * n, (c.y - this.pos.y) * n, clamp((z - this.pos.z) * 1.4, -420, 260))); }
      else {
        if (!this.gt.def || !this.gt.def.ship) tp.z += clamp(flat - v * 1.3, 0, 1600) * 0.11;          // it comes down on the target from above, not along the ground
        const rel = sub(tp, this.pos);
        want = norm(rel); k = clamp(3.6 * v / Math.max(len(rel), 1), 2.6, 14);
        if (sp.loft && this.age < 5 && flat > 9000) want = norm(V(want.x, want.y, want.z + sp.loft));
      }
    }
    // what its fins can do: turn, and carry its weight (a glide bomb pays for that with speed)
    const err = sub(want, mul(dir, dot(want, dir))), lim = sp.steerG * G * Math.min(1.4, (v / 225) ** 2);
    const aero = V(err.x * v * k - dir.x * dir.z * G, err.y * v * k - dir.y * dir.z * G, err.z * v * k + (1 - dir.z * dir.z) * G), al = len(aero);
    if (al > lim) aero.multiplyScalar(lim / al);
    let along = -sp.dragK * v * v - Math.min(al, lim) * (sp.glide ? 0.27 : 0.08) - dir.z * G;
    if (this.burning && v < sp.vmax) along += sp.accel;
    const acc = V(aero.x + dir.x * (along + dir.z * G), aero.y + dir.y * (along + dir.z * G), aero.z - G + dir.z * (along + dir.z * G));
    this.vel.addScaledVector(acc, dt); this.pos.addScaledVector(this.vel, dt);
  }
  // the blast hurts the ground units and any aircraft too close (the dropping jet as well: fragments!)
  explode(world, ground, direct = null) {
    if (!this.alive) return;
    this.alive = false;
    const sp = this.spec, k = (this.shooter && this.shooter.blastMult) || 1, blast = { ...sp.blast, lethal: sp.blast.lethal * k, radius: sp.blast.radius * k };
    if (world.ground) world.ground.blast(this.pos, blast, this.shooter, sp.name, world, direct);
    const bomb = sp.ag !== 'rocket', reach = bomb ? 170 : 45;
    for (const ac of world.aircraft) {
      if (!ac.alive) continue;
      const d = len(sub(ac.pos, this.pos));
      if (d >= reach) continue;
      const dmg = blast.damage * 0.5 * (d <= blast.lethal ? 1 : 1 - (d - blast.lethal) / (reach - blast.lethal));
      world.emit('hit', { target: ac, pos: copy(ac.pos), shooter: this.shooter, missile: this });
      ac.takeDamage(dmg, this.shooter, sp.name, world);
    }
    world.emit('explosion', { pos: copy(this.pos), size: (bomb ? 3 : 1.1) * (sp.boom || 1) * (k > 1 ? 1.3 : 1) * (this.light || 1), ground, kind: bomb ? 'strike' : 'rocket', smoke: this.burn || 0 });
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

// can a guided weapon (spec) released now reach a target `d` metres away (level distance) and `h` below?
export function guidedReach(spec, alt, speed, drop = 0) {
  const h = Math.max(0, alt + drop);
  if (spec.cruise) return spec.range;
  if (spec.ag === 'missile') return Math.min(spec.range, 9000 + h * (spec.skim ? 4 : 3.2));
  return h < 150 ? 0 : (5200 * Math.pow(speed / 245, 1.5) + 2.3 * h - 1e-4 * h * h) * 0.93;
}
// which ground target a guided weapon takes: the enemy unit nearest to where you look, inside a cone and in sight.
// `keep` = the one it has now (it needs a clearly better one to change)
// (a heavy bomber flies level high above them: there only the direction on the map counts, not how far down they are)
export function pickTarget(spec, ac, dir, world, keep = null) {
  const gf = world.ground;
  if (!gf || !spec || !spec.guided) return null;
  const level = !!ac.spec.heavy, fh = Math.hypot(dir.x, dir.y) || 1; let best = null, bs = level ? 0.85 : 0.42;
  const flying = new Map(); for (const m of world.missiles) if (m.gt && m.alive) flying.set(m.gt, (flying.get(m.gt) || 0) + 1);
  for (const u of gf.units) {
    if (u.deadAt !== null || u.team === ac.team) continue;
    if (spec.guided === 'radar' && !u.def.emits) continue;
    if (spec.guided === 'ship' && !u.def.ship) continue;
    const rel = V(u.pos.x - ac.pos.x, u.pos.y - ac.pos.y, u.pos.z + u.def.h / 2 - ac.pos.z), d = len(rel);
    if (d > Math.max(36000, spec.range || 0) || d < 300) continue;
    const ang = level ? Math.acos(clamp((rel.x * dir.x + rel.y * dir.y) / fh / Math.max(1, Math.hypot(rel.x, rel.y)), -1, 1)) * 0.8 + Math.max(0, d - 6000) * 2e-6 : Math.acos(clamp(dot(rel, dir) / d, -1, 1));
    // the defences and the goals first, what is near first; a little stickiness
    const s = ang - (u === keep ? 0.05 : 0) - (level && gf.goals ? (gf.goals.has(u) ? 0.12 : 0) : u.def.primary ? 0.01 : 0) + Math.max(0, d - 14000) * 4e-6 + (flying.get(u) || 0) * (u.def.hp > 500 ? 0.03 : 0.16);          // (one that a bomb is already flying to can wait)
    if (s < bs && world.terrain.lineOfSight(ac.pos, V(u.pos.x, u.pos.y, u.pos.z + u.def.h + 3), 24)) { best = u; bs = s; }
  }
  return best;
}

// --------------------------------------------------------------------- the units
// hp; gunK / blastK: how much a gun round / a blast hurts it; r / h: its size for hits (m); box: half width and half
// length of a long one (ships, hangars), turned with it; emits: a radar (HARMs find it); primary: what a strike is for
export const UNITS = {
  tank: { name: 'Harckocsi', hp: 260, gunK: 0.12, blastK: 1, r: 3.6, h: 2.4, score: 150, primary: true, armour: true },
  ifv: { name: 'Páncélozott harcjármű', hp: 130, gunK: 0.42, blastK: 1.1, r: 3.4, h: 2.6, score: 110, primary: true, armour: true },
  truck: { name: 'Teherautó', hp: 45, gunK: 1, blastK: 1.3, r: 3.6, h: 2.9, score: 60, primary: true },
  sam: { name: 'Légvédelmi rakéta', hp: 90, gunK: 0.5, blastK: 1, r: 3.4, h: 3.4, score: 250 },
  lsam: { name: 'Nagy hatótávú rakétaindító', hp: 110, gunK: 0.7, blastK: 1.2, r: 5.5, h: 7, score: 300 },
  tel: { name: 'Rakétaindító jármű', hp: 120, gunK: 0.6, blastK: 1.35, r: 5.8, h: 5, score: 450, primary: true },
  fcr: { name: 'Tűzvezető radar', hp: 80, gunK: 1, blastK: 1.3, r: 4.5, h: 9, score: 300, emits: true },
  aaa: { name: 'Légvédelmi gépágyú', hp: 60, gunK: 0.8, blastK: 1.2, r: 2.6, h: 2.0, score: 200 },
  radar: { name: 'Radar', hp: 80, gunK: 1, blastK: 1.3, r: 4, h: 7, score: 200, emits: true },
  hangar: { name: 'Hangár', hp: 720, gunK: 0.05, blastK: 1, r: 17, h: 10, box: [13, 18], score: 300, primary: true },
  plant: { name: 'Gyárcsarnok', hp: 780, gunK: 0.03, blastK: 1, r: 30, h: 15, box: [22, 42], score: 400, primary: true },
  fuel: { name: 'Üzemanyagtartály', hp: 170, gunK: 0.45, blastK: 1.4, r: 8, h: 8, score: 180, primary: true },
  ship: { name: 'Szállítóhajó', hp: 640, gunK: 0.05, blastK: 1, r: 50, h: 20, box: [13, 84], score: 300, primary: true, ship: true },
  destroyer: { name: 'Romboló', hp: 620, gunK: 0.06, blastK: 1, r: 44, h: 20, box: [9, 76], score: 450, primary: true, ship: true, emits: true },
  flattop: { name: 'Repülőgép-hordozó', hp: 1700, gunK: 0.02, blastK: 1, r: 90, h: 22, box: [34, 150], score: 900, primary: true, ship: true },
  bomber: { name: 'Bombázó a földön', hp: 240, gunK: 0.5, blastK: 1.2, r: 16, h: 6, score: 350, primary: true },
  fighter: { name: 'Vadászgép a földön', hp: 110, gunK: 0.8, blastK: 1.3, r: 8, h: 4.5, score: 260, primary: true },
};
const AAA_RANGE = 2400, SAM_RANGE = 6500, SAM_ROUNDS = 4, SAM_RELOAD = 11;
export const LSAM_RANGE = 24000, NSAM_RANGE = 15000;
const RED_TRACER = [1, 0.62, 0.34, 0.95, 0.28, 0.08], BLUE_TRACER = [1, 0.9, 0.62, 0.95, 0.72, 0.25];        // orange-red theirs, yellow-white yours
const SHELL = { name: 'shell', dragK: 2e-6, life: 1.6, damage: 0 };           // a tank round (only to look at: the hit is worked out by the battle)
const DEFENDS = new Set(['sam', 'lsam', 'fcr', 'aaa', 'radar', 'destroyer', 'flattop']);

export class GroundForces {
  constructor(terrain, seed = 1, opts = {}) {
    this.terrain = terrain; this.rnd = rng(seed); this.units = []; this.sites = []; this.time = 0;
    this.skill = opts.skill ?? 0.6;               // 0..1: how well the enemy's guns aim and how fast the SAMs react
    this.passive = !!opts.passive;                // test flight: the defences do not shoot
    this.version = 0;                             // +1 when units are added (GroundView rebuilds)
    this.shells = [];
  }
  skillOf(team) { return team === 'blue' ? 0.6 : this.skill; }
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
  addSite(x, y, name, extra = {}) { const s = { x, y, units: [], route: null, haltAt: null, name, team: 'red', deco: [], ...extra }; this.sites.push(s); this.version++; return s; }
  addUnit(kind, site, x, y, yaw, extra = {}) {
    const def = UNITS[kind], team = extra.team || site.team || 'red';
    const u = { kind, def, site, team, hp: def.hp, x, y, yaw, along: 0, deadAt: null, pos: V(x, y, this.terrain.height(x, y)), hitAt: V(),
      aimYaw: yaw, aimPitch: 0.2, reload: 2 + this.rnd() * 4, fired: 0, track: 0, burst: 0, pause: 0, acc: 0, err: V(), ...extra };
    if (DEFENDS.has(kind) || def.armour) {
      u.shooter = { name: { sam: 'Strela-10', aaa: 'ZU-23', radar: 'radar', fcr: 'radar', lsam: 'SAM', destroyer: 'SAM', flattop: 'CIWS' }[kind] || 'tank', team, pos: u.pos, vel: V(), forward: V(Math.sin(yaw), Math.cos(yaw), 0),
        alive: true, blastMult: 1, kills: 0, ground: true, tracerColor: team === 'blue' ? BLUE_TRACER : RED_TRACER, unit: u };
    }
    if (def.ship) u.pos.z = 0;
    this.units.push(u); site.units.push(u); this.version++;
    return u;
  }
  // a target area: a tank column on a road (moving, it halts when attacked), the air defence beside it (a SAM,
  // two guns, a search radar) and a depot with hangars; `size` 0..2 adds units
  addStrikeArea(cx, cy, size = 1, opts = {}) {
    const r = this.rnd, [x, y] = this.findLand(cx, cy, 5000);
    const site = this.addSite(x, y, opts.name || 'Célterület');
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
    const site = this.addSite(x, y, 'Lőtér');
    const yaw = 0;
    [['tank', 0, 0], ['tank', 40, 0], ['truck', -40, 10], ['truck', 80, -10], ['sam', 0, 160], ['aaa', 120, 140], ['radar', -150, 150], ['hangar', 0, -160]]
      .forEach(([k, dx, dy]) => this.addUnit(k, site, x + dx, y + dy, yaw));
    for (const u of site.units) this.place(u, this.time);
    this.version++;
    return site;
  }
  // where a unit is at time t (the column moves along its road, a tank of a battle along its legs: the same at any
  // time, so the replay can ask)
  place(u, t) {
    const s = u.site, R = s.route;
    let x = u.x, y = u.y;
    if (u.moving && R) {
      const end = Math.min(t, s.haltAt ?? Infinity, u.deadAt ?? Infinity);
      const run = clamp(R.speed * (end - R.t0), 0, R.run) + u.along;
      x = R.x + R.dir.x * run; y = R.y + R.dir.y * run;
    } else if (u.legs && u.legs.length) {
      let L = u.legs[0];
      for (const q of u.legs) if (q.t0 <= t) L = q;
      const run = L.v * Math.max(0, Math.min(t, L.t1, u.deadAt ?? Infinity) - L.t0);
      x = L.x + L.dx * run; y = L.y + L.dy * run;
    }
    u.pos.set(x, y, u.def.ship ? 0 : this.terrain.height(x, y));
    return u.pos;
  }
  // a new leg for a unit: from where it is now towards (dx, dy) at v m/s, for `secs`
  order(u, dx, dy, v, secs = 1e9) {
    const n = Math.hypot(dx, dy) || 1, last = u.legs && u.legs[u.legs.length - 1];
    this.place(u, this.time);
    if (last) last.t1 = Math.min(last.t1, this.time);
    (u.legs = u.legs || []).push({ t0: this.time, t1: this.time + secs, x: u.pos.x, y: u.pos.y, dx: dx / n, dy: dy / n, v });
    if (v > 0) u.yaw = Math.atan2(dx, dy);
  }
  halt(u) { const L = u.legs && u.legs[u.legs.length - 1]; if (L && L.t1 > this.time) L.t1 = this.time; }
  rolling(u) { const L = u.legs && u.legs[u.legs.length - 1]; return !!L && L.v > 0 && L.t0 <= this.time && L.t1 > this.time; }
  dead(u, t = this.time) { return u.deadAt !== null && u.deadAt <= t; }
  get alive() { return this.units.filter((u) => u.deadAt === null); }
  primaryLeft(site = null) { return this.units.filter((u) => u.deadAt === null && u.team === 'red' && u.def.primary && (!site || u.site === site)).length; }
  defenceLeft(site = null) { return this.units.filter((u) => u.deadAt === null && u.team === 'red' && !u.def.primary && (!site || u.site === site)).length; }
  clear() { this.units = []; this.sites = []; this.shells = []; this.version++; }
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
    const radarUp = new Set(), fcrUp = new Map();
    for (const u of this.units) {
      if (u.deadAt !== null) continue;
      if (u.moving || u.legs) this.place(u, this.time);
      if (u.kind === 'radar') { u.aimYaw += dt * 2.1; radarUp.add(u.site); }
      else if (u.kind === 'fcr') fcrUp.set(u.site, u);
    }
    if (this.passive) return;
    for (const s of this.sites) if (s.battle && s.battle.on) this.battleStep(s, dt, world);
    this.shellStep(world);
    for (const u of fcrUp.values()) this.fcrStep(u, dt, world);
    for (const u of this.units) {
      if (u.deadAt !== null) continue;
      if (u.kind === 'sam') this.samStep(u, dt, world, radarUp.has(u.site));
      else if (u.kind === 'aaa') this.gunStep(u, dt, world, AAA_GUN, AAA_RANGE, 1.6);
      else if (u.kind === 'lsam') this.lsamStep(u, dt, world, fcrUp.get(u.site));
      else if (u.kind === 'destroyer') { this.fcrStep(u, dt, world, NSAM_RANGE, 22); this.launchStep(u, dt, world, u, NSAM_MISSILE, 6, 8); this.gunStep(u, dt, world, CIWS_GUN, 1900, 11); }
      else if (u.kind === 'flattop') this.gunStep(u, dt, world, CIWS_GUN, 1900, 17);
    }
  }
  // the nearest enemy jet in range and in sight
  targetFor(u, world, range, up = 3) {
    const top = V(u.pos.x, u.pos.y, u.pos.z + up);
    let best = null, bd = range;
    for (const ac of world.aircraft) {
      if (!ac.alive || ac.team === u.team || ac.ghost || ac.onGround) continue;
      const d = len(sub(ac.pos, top));
      if (d < bd && world.terrain.lineOfSight(top, ac.pos, 16)) { best = ac; bd = d; }
    }
    return best;
  }
  turn(u, dir, dt, rate, gun = false) {
    const ky = gun ? 'gunYaw' : 'aimYaw', kp = gun ? 'gunPitch' : 'aimPitch';
    if (gun && u.gunYaw === undefined) { u.gunYaw = u.yaw; u.gunPitch = 0.2; }
    const yaw = Math.atan2(dir.x, dir.y), pitch = Math.asin(clamp(dir.z, -1, 1));
    let dy = yaw - u[ky]; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    u[ky] += clamp(dy, -rate * dt, rate * dt); u[kp] += clamp(pitch - u[kp], -rate * dt, rate * dt);
    return Math.abs(dy) < 0.08;
  }
  // the short range SAM: it needs a few seconds to find and follow a jet (much less when its radar points it there); it
  // launches only when its heat seeker can already see the jet (head-on a jet is cool: it waits for the pass)
  samStep(u, dt, world, radarUp) {
    u.reload -= dt;
    const t = this.targetFor(u, world, SAM_RANGE * (radarUp ? 1 : 0.75)), skill = this.skillOf(u.team);
    if (!t) { u.track = Math.max(0, u.track - dt); u.target = null; return; }
    const top = V(u.pos.x, u.pos.y, u.pos.z + 3), to = sub(t.pos, top), d = len(to);
    const aimed = this.turn(u, norm(to), dt, 1.2);
    u.target = t; u.track += dt;
    if (u.fired >= SAM_ROUNDS || u.reload > 0 || !aimed || u.track < (radarUp ? 1.5 : 4) * (1.3 - skill * 0.5) * (t.isPlayer ? 1 : 1.8)) return;
    if (d < SAM_MISSILE.minRange || d > irLockRange(SAM_MISSILE.seekerRange, irIntensity(t, top))) return;
    const dir = norm(add(to, V(0, 0, d * 0.12)));
    const m = new Missile(SAM_MISSILE, u.shooter, add(top, mul(dir, 2)), mul(dir, 28), dir, this.rnd, t, dir);
    world.addMissile(m);
    if (t.isPlayer) world.emit('message', { to: t, text: 'SAM INDÍTÁS! – flare (X) és fordulj', level: 'bad', key: 'sam' });
    u.fired++; u.reload = SAM_RELOAD * (1.2 - skill * 0.4);
  }
  // a fire control radar follows one jet: it must see it (not behind a hill, not hugging the ground), a stealthy one only
  // near.  The launchers of its site use its track, their missiles get it over the link until their seeker takes over.
  fcrStep(u, dt, world, range = LSAM_RANGE, mast = 9) {
    const top = V(u.pos.x, u.pos.y, u.pos.z + mast), low = u.def.ship ? 25 : 90;
    const sees = (ac) => {
      if (!ac || !ac.alive || ac.team === u.team || ac.ghost || ac.onGround) return false;
      const d = len(sub(ac.pos, top));
      return d < Math.min(range, radarRange(range * 1.15, rcs(ac, top))) && ac.pos.z - Math.max(0, world.terrain.height(ac.pos.x, ac.pos.y)) > low && world.terrain.lineOfSight(top, ac.pos, 20);
    };
    if (u.target && sees(u.target)) { u.track += dt; u.lost = 0; }
    else if (u.target && (u.lost = (u.lost || 0) + dt) > 1.4) { u.target = null; u.track = 0; }
    if (!u.target) {
      u.scan = (u.scan || 0) - dt;
      if (u.scan <= 0) {
        u.scan = 0.5;
        let bd = 1e9;
        for (const ac of world.aircraft) { const d = len(sub(ac.pos, top)); if (d < bd && sees(ac)) { u.target = ac; bd = d; u.track = 0; } }
      }
      if (u.kind === 'fcr') u.aimYaw += dt * 0.8;
    }
    const t = u.target, ln = u.shooter.radar || (u.shooter.radar = { on: true, mode: 0, locked: null, trackPos: null, trackVel: null });
    if (t) { this.turn(u, norm(sub(t.pos, top)), dt, 1.6); ln.mode = STT; ln.locked = t; ln.trackPos = copy(t.pos); ln.trackVel = copy(t.vel); } else { ln.mode = 0; ln.locked = null; }
  }
  lsamStep(u, dt, world, fcr) {
    const up = fcr && fcr.target ? 1 : 0;
    u.aimPitch += clamp((up ? 1.2 : 0.25) - u.aimPitch, -0.35 * dt, 0.35 * dt);          // the tubes rise when there is a target
    if (fcr) this.launchStep(u, dt, world, fcr, LSAM_MISSILE, 4, 13);
  }
  // a launcher fires at what its radar follows: after a few seconds of track, two missiles in the air at most
  launchStep(u, dt, world, radar, spec, rounds, reload) {
    u.reload -= dt;
    const t = radar.target, skill = this.skillOf(u.team);
    if (radar.coolAt > this.time) return;                                       // the battery fires one after the other, not all at once
    if (!t || u.fired >= rounds || u.reload > 0 || radar.track < (5.5 - 2.5 * skill) * (t.isPlayer ? 1 : 1.6)) return;          // (they think a little longer about the AI's jets: your flight should come home)
    const top = V(u.pos.x, u.pos.y, u.pos.z + 6), to = sub(t.pos, top), d = len(to);
    if (d < spec.minRange || d > (spec === NSAM_MISSILE ? NSAM_RANGE : LSAM_RANGE) * 0.86) return;
    const flying = world.missiles.filter((m) => m.alive && m.shooter && m.shooter.site === radar.site && m.intended === t).length;
    if (flying >= (skill > 0.75 ? 2 : 1)) return;
    const flat = norm(V(to.x, to.y, 0)), dir = norm(add(mul(flat, 0.5), V(0, 0, 0.9)));
    const sh = { ...u.shooter, site: radar.site };
    Object.defineProperties(sh, { radar: { get: () => radar.shooter.radar }, alive: { get: () => radar.deadAt === null } });          // the radar's link; without the radar the missile is on its own
    sh.pos = u.pos;
    const m = new Missile(spec, sh, add(top, mul(dir, 5)), mul(dir, 55), dir, this.rnd, t);
    world.addMissile(m);
    if (t.isPlayer) world.emit('message', { to: t, text: 'RADAROS RAKÉTA INDULT! – bukj le a dombok mögé, fordulj keresztbe, X: chaff', level: 'bad', key: 'sam' });
    u.fired++; u.reload = reload * (1.25 - skill * 0.4); radar.coolAt = this.time + 27 - 15 * skill;
  }
  // the quad guns and the ships' close-in guns: short bursts with lead, a wandering aiming error (worse on the easier levels)
  gunStep(u, dt, world, gun, range, high) {
    const t = this.targetFor(u, world, range, high), ship = !!u.def.ship, skill = this.skillOf(u.team);
    if (!t) { u.burst = 0; return; }
    const muzzle = V(u.pos.x, u.pos.y, u.pos.z + high);
    const [dir] = gunLead(muzzle, V(), t.pos, t.vel, gun);
    // the gunner's error: drifts to a new offset every second or two (35 mrad on easy, 7 on ace)
    const sig = 0.035 - 0.028 * skill, R = this.rnd;
    u.errT = (u.errT ?? 0) - dt;
    if (u.errT <= 0) { u.errGoal = V(R.gauss(0, sig), R.gauss(0, sig), R.gauss(0, sig * 0.7)); u.errT = 1 + R() * 1.5; }
    u.err.lerp(u.errGoal, Math.min(1, dt * 1.5));
    const aim = norm(add(dir, u.err));
    const aimed = this.turn(u, aim, dt, 1.6, ship);
    if (u.pause > 0) { u.pause -= dt; return; }
    if (!aimed) return;
    u.burst += dt;
    if (u.burst > 1.1 + R() * 0.8) { u.burst = 0; u.pause = 1.2 + R() * 1.4; return; }
    u.acc += dt * gun.rateRpm / 60;
    const n = Math.floor(u.acc); u.acc -= n;
    const s = gun.dispersionMrad * 1e-3, yaw = ship ? u.gunYaw : u.aimYaw, pitch = ship ? u.gunPitch : u.aimPitch;
    for (let i = 0; i < n; i++) {
      u.shots = (u.shots || 0) + 1;
      const fwd = V(Math.sin(yaw) * Math.cos(pitch), Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch));
      const d = norm(add(fwd, V(R.gauss(0, s), R.gauss(0, s), R.gauss(0, s))));
      world.bullets.push({ pos: add(muzzle, mul(d, 2.5)), vel: mul(d, gun.muzzle), age: 0, owner: u.shooter, alive: true, tracer: u.shots % (ship ? 4 : 3) === 0, spec: gun, belt: BELTS.mixed });
    }
  }
  // a Harpoon that comes in over the waves: the close-in guns of the ships near its path may get it
  shotDown(o, dt, world) {
    if (o.checked) return false;
    for (const u of this.units) {
      if (u.deadAt !== null || u.team === (o.shooter && o.shooter.team) || (u.kind !== 'destroyer' && u.kind !== 'flattop')) continue;
      if (Math.hypot(u.pos.x - o.pos.x, u.pos.y - o.pos.y) > 1500) continue;
      o.checked = true;
      const near = this.units.filter((q) => q.deadAt === null && q.team === u.team && (q.kind === 'destroyer' || q.kind === 'flattop') && Math.hypot(q.pos.x - o.pos.x, q.pos.y - o.pos.y) < 2600).length;
      return this.rnd() < Math.min(0.5, 0.1 + 0.1 * near) * (0.6 + this.skillOf(u.team) * 0.6);
    }
    return false;
  }
  // threats for the player's radar warner: a search radar that sees the jet, a SAM battery following it
  rwrThreats(o, world, bearing) {
    const out = [];
    for (const u of this.units) {
      if (u.deadAt !== null || u.team === o.team) continue;
      if (u.kind === 'radar') {
        const top = V(u.pos.x, u.pos.y, u.pos.z + 6);
        if (len(sub(o.pos, top)) < 22000 && world.terrain.lineOfSight(top, o.pos, 12)) out.push({ source: u.shooter, symbol: 'S', level: 'search', bearing: bearing(u.pos) });
      } else if (u.kind === 'fcr' || u.kind === 'destroyer') {
        const top = V(u.pos.x, u.pos.y, u.pos.z + 9), sym = u.kind === 'fcr' ? '10' : 'N';
        if (u.target === o) out.push({ source: u.shooter, symbol: sym, level: 'lock', bearing: bearing(u.pos) });
        else if (len(sub(o.pos, top)) < 30000 && world.terrain.lineOfSight(top, o.pos, 12)) out.push({ source: u.shooter, symbol: sym, level: 'search', bearing: bearing(u.pos) });
      } else if (u.kind === 'sam' && u.target === o && u.track > 0.5) out.push({ source: u.shooter, symbol: 'SA', level: 'lock', bearing: bearing(u.pos) });
    }
    return out;
  }

  // ------------------------------------------------------------- a tank battle (sites.js battlefield)
  // site.battle: { on, stop, acc: { red, blue }, dir }: the red armour rolls at the blue line, stops within range and both
  // sides fire; the side with too little left pulls back (over: 'won' | 'lost' from blue's side)
  battleStep(site, dt, world) {
    const b = site.battle, R = this.rnd, arm = site.units.filter((u) => u.def.armour && u.deadAt === null);
    const red = arm.filter((u) => u.team === 'red'), blue = arm.filter((u) => u.team === 'blue');
    if (!b.over && red.length <= b.breakAt) { b.over = 'won'; for (const u of red) this.order(u, b.dir.x + (R() - 0.5) * 0.4, b.dir.y + (R() - 0.5) * 0.4, 11, 140); }
    if (!b.over && !blue.length) { b.over = 'lost'; for (const u of red) this.order(u, -b.dir.x, -b.dir.y, 8, 200); }
    for (const u of arm) {
      const foes = u.team === 'red' ? blue : red;
      u.think = (u.think ?? R() * 0.8) - dt;
      if (u.think <= 0 || (u.prey && u.prey.deadAt !== null)) {
        u.think = 0.8; u.prey = null;
        let bd = 2500;
        for (const f of foes) { const d = Math.hypot(f.pos.x - u.pos.x, f.pos.y - u.pos.y) * (0.85 + R() * 0.3); if (d < bd) { bd = d; u.prey = f; } }
        u.preyD = bd;
      }
      if (u.team === 'red' && !b.over && this.rolling(u) && u.prey && u.preyD < b.stop * u.nerve) this.halt(u);
      if (u.team === 'red' && !b.over && !this.rolling(u) && (!u.prey || u.preyD > b.stop * u.nerve + 260)) this.order(u, -b.dir.x, -b.dir.y, u.kind === 'ifv' ? 7.5 : 6.5);      // the line fell back or broke: on again
      if (!u.prey || b.over) continue;
      const to = V(u.prey.pos.x - u.pos.x, u.prey.pos.y - u.pos.y, u.prey.pos.z - u.pos.z), aimed = this.turn(u, norm(to), dt, 0.8);
      u.gunT = (u.gunT ?? 1 + R() * 6) - dt;
      if (u.gunT > 0 || !aimed) continue;
      const d = len(to), ifv = u.kind === 'ifv';
      u.gunT = (ifv ? 4.5 : 6.5) + R() * 3;
      const dir = norm(V(to.x, to.y, to.z + 1)), mz = V(u.pos.x + dir.x * 6, u.pos.y + dir.y * 6, u.pos.z + 2.1);
      const p = b.acc[u.team] * (d < 1000 ? 1.35 : d > 1800 ? 0.6 : 1) * (this.rolling(u) ? 0.5 : 1), hit = R() < p;
      const aim = hit ? V(0, 0, 1) : V((R() - 0.5) * 34, (R() - 0.5) * 34, 0);
      this.shells.push({ t: this.time + d / 1500, u: u.prey, hit, x: u.prey.pos.x + aim.x, y: u.prey.pos.y + aim.y, dmg: (ifv ? 45 : 95) + R() * 50, by: u });
      const fly = norm(V(u.prey.pos.x + aim.x - mz.x, u.prey.pos.y + aim.y - mz.y, u.prey.pos.z + 1.2 - mz.z));
      world.bullets.push({ pos: mz, vel: mul(fly, 1500), age: 0, owner: u.shooter, alive: true, tracer: true, spec: SHELL, belt: BELTS.mixed, show: true });
      world.emit('tankfire', { pos: mz, dir, small: ifv });
    }
  }
  shellStep(world) {
    if (!this.shells.length) return;
    const keep = [];
    for (const s of this.shells) {
      if (s.t > this.time) { keep.push(s); continue; }
      const z = this.terrain.height(s.x, s.y);
      if (s.hit && s.u.deadAt === null) { world.emit('explosion', { pos: V(s.u.pos.x, s.u.pos.y, s.u.pos.z + 1.6), size: 0.45, ground: false, kind: 'shell' }); this.damage(s.u, s.dmg, s.by.shooter, 'shell', world); }
      else world.emit('explosion', { pos: V(s.x, s.y, z), size: 0.55, ground: true, kind: 'shell' });
    }
    this.shells = keep;
  }

  // ------------------------------------------------------------- hits
  // the unit a bomb or rocket path p0 -> p1 runs into (it stores where: u.hitAt)
  segmentHit(p0, p1) {
    let best = null, bt = 2;
    for (const u of this.units) {
      if (u.deadAt !== null) continue;
      if (Math.abs(u.pos.x - p1.x) > 260 || Math.abs(u.pos.y - p1.y) > 260) continue;
      const bx = u.def.box, t = bx ? segBox(turnTo(p0, u), turnTo(p1, u), ZERO, bx[0], u.def.h, bx[1]) : segBox(p0, p1, u.pos, u.def.r * 0.75, u.def.h);
      if (t !== null && t < bt) { bt = t; best = u; }
    }
    if (best) best.hitAt.copy(p0).lerp(p1, bt);
    return best;
  }
  // a gun round: true if it struck a unit (that unit takes the damage)
  bulletHit(b, old, world) {
    if (!b.owner || b.show || b.pos.z > this.maxTop()) return false;
    const u = this.segmentHit(old, b.pos);
    if (!u || (u.team === b.owner.team && !b.owner.isPlayer)) return false;
    const belt = b.belt || BELTS.mixed, armour = u.kind === 'tank' || u.kind === 'sam' || u.kind === 'ifv';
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
  // how far a point is from a unit's outside (0: in it)
  distTo(u, pos) {
    const bx = u.def.box;
    if (!bx) return Math.max(0, len(sub(V(u.pos.x, u.pos.y, u.pos.z + u.def.h / 2), pos)) - u.def.r * 0.6);
    const q = turnTo(pos, u);
    return Math.hypot(Math.max(0, Math.abs(q.x) - bx[0]), Math.max(0, Math.abs(q.y) - bx[1]), Math.max(0, q.z - u.def.h));
  }
  // a blast: every unit near takes damage by distance (a direct hit counts as lethal)
  blast(pos, b, shooter, weapon, world, direct = null) {
    for (const u of this.units) {
      if (u.deadAt !== null) continue;
      const d = u === direct ? 0 : this.distTo(u, pos);
      if (d >= b.radius) continue;
      const f = d <= b.lethal ? 1 : Math.pow(1 - (d - b.lethal) / (b.radius - b.lethal), 1.3);
      this.damage(u, b.damage * f * u.def.blastK, shooter, weapon, world);
    }
  }
  damage(u, amount, shooter, weapon, world) {
    if (u.deadAt !== null || amount <= 0) return;
    u.hp -= amount;
    if (u.site.route && u.site.haltAt === null) u.site.haltAt = world.time;        // the column stops when attacked
    if (shooter && shooter.isPlayer && u.team === 'red') u.site.hit = true;
    if (u.hp > 0) return;
    u.deadAt = world.time; u.hp = 0;
    if (u.shooter) u.shooter.alive = false;
    const big = { hangar: 2.6, plant: 3, ship: 3, destroyer: 2.8, flattop: 3.6, fuel: 3.2, bomber: 2.4, fighter: 1.7, sam: 1.6, radar: 1.6, fcr: 1.6, lsam: 2.2, tel: 3 }[u.kind] || 1.2;
    world.emit('explosion', { pos: V(u.pos.x, u.pos.y, u.pos.z + u.def.h * 0.5), size: big, ground: true, kind: 'strike', smoke: 90 });
    world.emit('groundkill', { unit: u, killer: shooter, weapon });
  }
}
const ZERO = V();
// a point in a unit's own frame (its front is +y)
function turnTo(p, u) { const c = Math.cos(u.yaw), s = Math.sin(u.yaw), dx = p.x - u.pos.x, dy = p.y - u.pos.y; return V(dx * c - dy * s, dx * s + dy * c, p.z - u.pos.z); }
// where the segment p0-p1 enters the upright box around c (half width r, half length l, height h): its t (0..1) or null
function segBox(p0, p1, c, r, h, l = r) {
  let t0 = 0, t1 = 1;
  const lo = [c.x - r, c.y - l, c.z - 0.5], hi = [c.x + r, c.y + l, c.z + h], a = [p0.x, p0.y, p0.z], b = [p1.x, p1.y, p1.z];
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
