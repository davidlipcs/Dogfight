// Damage by part (War Thunder style, our own rules): where a round or a fragment strikes decides what breaks.
// The jet is cut into the pilot, the nose (radar), the fuel tanks of the fuselage, the engine(s), the two wings,
// the two stabilisers and the fin.  Each part has its own health (1 = whole, 0 = gone); the old structure points
// (aircraft.hp) still go down with every hit, so a jet shot to pieces still blows up as before.
//   pilot     wounded below half (slower, the edge of the view closes in), killed at 0: the jet is lost
//   nose      the radar loses range, at 0 it is dead
//   fuel      leaks (the fuel runs out), can catch fire; burnt through it explodes
//   engine    less thrust, at 0 it stops; can catch fire
//   wing      less lift on that side (the jet rolls towards it), leaks from the wing tank; at 0 it breaks off
//   stab      less pitch control; both gone: the jet cannot be flown
//   fin       less yaw control (the tail wags); at 0 it is torn off
// Fires burn the part they are in and the structure, and may go out (faster at high speed, an engine fire
// faster with the throttle back).  The rules are the same in every game mode.
// Model frame: +Y the nose, +X the right wing, +Z up (as the hit boxes and the Blender models).
import { V, clamp } from './util.js';

// the crew's seats per model (filled by render.js from the models' ref_eye points); else estimated
export const CREW = {};

// share: how much of spec.hp the part can take; fire / leak: chance per hit
const PART = {
  pilot: { share: 0.30, fire: 0, leak: 0 },
  nose: { share: 0.35, fire: 0, leak: 0 },
  fuel: { share: 0.60, fire: 0.12, leak: 0.55 },
  engine: { share: 0.45, fire: 0.10, leak: 0 },
  engineL: { share: 0.45, fire: 0.10, leak: 0 },
  engineR: { share: 0.45, fire: 0.10, leak: 0 },
  wingL: { share: 0.50, fire: 0.05, leak: 0.35 },
  wingR: { share: 0.50, fire: 0.05, leak: 0.35 },
  stabL: { share: 0.30, fire: 0, leak: 0 },
  stabR: { share: 0.30, fire: 0, leak: 0 },
  fin: { share: 0.35, fire: 0, leak: 0 },
};
// the order the parts travel in over the network (one digit 0..9 each)
export const NET_PARTS = ['pilot', 'nose', 'fuel', 'engine', 'engineL', 'engineR', 'wingL', 'wingR', 'stabL', 'stabR', 'fin'];
// what the player and the hit camera are told (Hungarian)
export const PART_NAME = {
  pilot: 'PILÓTA', nose: 'RADAR', fuel: 'ÜZEMANYAGTARTÁLY', engine: 'HAJTÓMŰ', engineL: 'BAL HAJTÓMŰ', engineR: 'JOBB HAJTÓMŰ',
  wingL: 'BAL SZÁRNY', wingR: 'JOBB SZÁRNY', stabL: 'BAL VÍZSZINTES VEZÉRSÍK', stabR: 'JOBB VÍZSZINTES VEZÉRSÍK', fin: 'FÜGGŐLEGES VEZÉRSÍK',
};
const BURN_PART = 0.05, BURN_HP = 0.012, LEAK_DECAY = 0.015, LEAK_MAX = 12;

// the zones of a spec, worked out once from its hit boxes (and the crew seat of its model)
const layouts = new WeakMap();
export function layoutOf(spec) {
  let L = layouts.get(spec);
  if (L && (L.crewKnown || !CREW[spec.model])) return L;
  const hb = spec.hitboxes, f = hb[0];
  let minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity, span = 0;
  for (const [c, h] of hb) {
    minY = Math.min(minY, c[1] - h[1]); maxY = Math.max(maxY, c[1] + h[1]);
    minZ = Math.min(minZ, c[2] - h[2]); maxZ = Math.max(maxZ, c[2] + h[2]);
    span = Math.max(span, 2 * (Math.abs(c[0]) + h[0]));
  }
  const len = maxY - minY, hgt = maxZ - minZ;
  const crew = CREW[spec.model];
  const eyeY = crew ? crew.eye[1] : maxY - 0.27 * len, rearY = crew && crew.rear ? crew.rear[1] : null;
  L = {
    fusW: Math.max(0.6, f[1][0] * 1.05), fusZ: f[0][2],
    yTail: minY + 0.27 * len, yNose: minY + 0.64 * len, zFin: minZ + 0.56 * hgt,
    wxT: Math.max(0.7, 0.11 * span), span, len,
    cockpit: [Math.min(eyeY, rearY ?? eyeY) - 0.85, Math.max(eyeY, rearY ?? eyeY) + 0.75],
    twin: (spec.engines || 1) >= 2, crewKnown: !!crew,
  };
  layouts.set(spec, L);
  return L;
}

// which part a point of the jet's frame belongs to
export function partAt(spec, p) {
  const L = layoutOf(spec), ax = Math.abs(p.x);
  if (p.y < L.yTail) {
    if (p.z > L.zFin && ax < L.wxT * 1.6) return 'fin';
    if (ax > L.wxT) return p.x < 0 ? 'stabL' : 'stabR';
    return L.twin ? (p.x < 0 ? 'engineL' : 'engineR') : 'engine';
  }
  if (ax > L.fusW) return p.y > L.yNose ? 'nose' : p.x < 0 ? 'wingL' : 'wingR';      // canards count with the nose
  if (p.y >= L.cockpit[0] && p.y <= L.cockpit[1] && p.z > L.fusZ - 0.1) return 'pilot';
  if (p.y > L.cockpit[0]) return 'nose';
  return 'fuel';
}

// the middle of a part in the jet's frame (where its smoke, fire and leaks come from)
export function partCentre(spec, part) {
  const L = layoutOf(spec), s = L.span / 2, tail = L.yTail - 0.12 * L.len;
  switch (part) {
    case 'pilot': return V(0, (L.cockpit[0] + L.cockpit[1]) / 2, L.fusZ + 0.6);
    case 'nose': return V(0, L.yNose + 0.18 * L.len, L.fusZ);
    case 'fuel': return V(0, (L.yTail + L.cockpit[0]) / 2, L.fusZ - 0.3);
    case 'engine': return V(0, tail, L.fusZ);
    case 'engineL': return V(-0.7, tail, L.fusZ);
    case 'engineR': return V(0.7, tail, L.fusZ);
    case 'wingL': return V(-s * 0.55, (L.yTail + L.yNose) / 2 - 0.05 * L.len, L.fusZ);
    case 'wingR': return V(s * 0.55, (L.yTail + L.yNose) / 2 - 0.05 * L.len, L.fusZ);
    case 'stabL': return V(-L.wxT * 1.8, tail, L.fusZ);
    case 'stabR': return V(L.wxT * 1.8, tail, L.fusZ);
    default: return V(0, tail, L.zFin + 0.6);
  }
}

// the speed limit (indicated airspeed, m/s): 10 % over the fastest the jet flies level near the ground in this
// flight model with the best engine upgrade (so level flight never breaks it, a long dive on full afterburner
// does), never under the real one
const VNE = { f16: 486, fa18: 394, f22: 763, f15: 492, f15a: 504, f35: 521, su35: 484, su57: 443, mig29: 447, mig31: 537,
  gripen: 389, typhoon: 415, rafale: 399, j20: 455, liner: 297, t6: 203, t38: 365, t45: 308 };
export function vneOf(spec) { return spec.vne || VNE[spec.id] || 450; }

export class DamageModel {
  constructor(ac) {
    this.ac = ac;
    this.reset();
  }
  get spec() { return this.ac.spec; }
  reset() {
    const L = layoutOf(this.ac.spec);
    const names = ['pilot', 'nose', 'fuel', ...(L.twin ? ['engineL', 'engineR'] : ['engine']), 'wingL', 'wingR', 'stabL', 'stabR', 'fin'];
    this.parts = {};
    for (const n of names) this.parts[n] = { hp: 1, fire: false, leak: 0, lost: false, said: 1 };
    this.radarDead = false; this.pilotWounded = false; this.version = (this.version || 0) + 1;
    this.applyToFlight();
  }
  has(part) { return !!this.parts[part]; }
  get engines() { return Object.keys(this.parts).filter((n) => n.startsWith('engine')); }
  get burning() { return Object.values(this.parts).some((p) => p.fire); }
  get leak() { return Object.values(this.parts).reduce((s, p) => s + p.leak, 0); }
  get firePart() { return Object.keys(this.parts).find((n) => this.parts[n].fire) || null; }
  lost(part) { return !!(this.parts[part] && this.parts[part].lost); }
  get anyLost() { return Object.values(this.parts).some((p) => p.lost); }

  // a hit of `amount` (structure points) at part; returns what changed for the messages: [part, event] pairs
  hit(part, amount, world, opts = {}) {
    const p = this.parts[part];
    if (!p || p.lost) return [];
    const ev = [], sp = this.spec, rnd = this.ac.rnd || Math.random, R = () => (typeof rnd === 'function' ? rnd() : rnd.uniform(0, 1));
    const before = p.hp;
    if (opts.parts && opts.parts[part]) amount *= opts.parts[part];            // the ammunition belt (weapons.js BELTS)
    p.hp = Math.max(0, p.hp - amount / (sp.hp * PART[part].share));
    const def = PART[part];
    const fireK = opts.fire ?? (opts.incendiary ? 2.5 : 1);
    if (!p.fire && def.fire && R() < def.fire * fireK * (1.4 - p.hp)) { p.fire = true; ev.push([part, 'fire']); }
    if (def.leak && R() < def.leak) {
      const was = p.leak;
      p.leak = Math.min(LEAK_MAX, p.leak + (part === 'fuel' ? 3 + 5 * R() : 2 + 2 * R()));
      if (was < 0.3) ev.push([part, 'leak']);
    }
    ev.push(...this.thresholds(part, before));
    this.applyToFlight();
    this.version++;
    return ev;
  }
  // structural strain (over-G, flutter): the part loses `frac` of its strength, no fire, no leak
  strain(part, frac) {
    const p = this.parts[part];
    if (!p || p.lost || frac <= 0) return [];
    const before = p.hp;
    p.hp = Math.max(0, p.hp - frac);
    const ev = this.thresholds(part, before);
    this.applyToFlight();
    this.version++;
    return ev;
  }
  // the moments a part changes state (said once each)
  thresholds(part, before) {
    const p = this.parts[part], ev = [];
    if (p.hp <= 0 && before > 0) {
      if (part === 'pilot') ev.push([part, 'dead']);
      else if (part === 'nose') { this.radarDead = true; ev.push([part, 'dead']); }
      else if (part.startsWith('engine')) ev.push([part, 'dead']);
      else if (part === 'fuel') ev.push([part, p.fire ? 'explode' : 'dead']);
      else { p.lost = true; p.fire = false; p.leak = 0; ev.push([part, 'lost']); }
    } else if (p.hp < 0.5 && before >= 0.5) {
      if (part === 'pilot') { this.pilotWounded = true; ev.push([part, 'wounded']); }
      else ev.push([part, 'damaged']);
    }
    return ev;
  }
  // every physics step: fires burn and may go out, leaks slow down (self-sealing tanks)
  step(dt, world) {
    const ac = this.ac, ev = [];
    let changed = false;
    for (const [name, p] of Object.entries(this.parts)) {
      if (p.leak > 0) {
        ac.fm.fuel = Math.max(0, ac.fm.fuel - p.leak * dt);
        p.leak = Math.max(0, p.leak - p.leak * LEAK_DECAY * dt - 0.004 * dt);
        if (p.leak < 0.05) { p.leak = 0; changed = true; }
      }
      if (!p.fire) continue;
      const before = p.hp;
      p.hp = Math.max(0, p.hp - BURN_PART * dt);
      ac.hp -= BURN_HP * ac.spec.hp * dt;
      // the chance a fire goes out in this step
      let out = 0.06 + (ac.speed > 280 ? 0.06 : 0);
      if (name.startsWith('engine') && ac.fm.engine < 0.4) out += 0.12;
      const r = ac.rnd ? ac.rnd.uniform(0, 1) : Math.random();
      if (r < out * dt) { p.fire = false; ev.push([name, 'out']); changed = true; continue; }
      if (p.hp <= 0 && before > 0) { ev.push(...this.thresholds(name, before)); changed = true; }
      if (Math.floor(before * 20) !== Math.floor(p.hp * 20)) changed = true;
    }
    if (changed) { this.applyToFlight(); this.version++; }
    return ev;
  }
  // what the damage does to the flight model (flight.js reads fm.dmg)
  applyToFlight() {
    const P = this.parts, fm = this.ac.fm;
    if (!fm) return;
    const eng = this.engines.map((n) => P[n].hp);
    const engMul = (h) => (h <= 0 ? 0 : h >= 0.6 ? 1 : 0.35 + 0.65 * (h / 0.6));
    const thrust = eng.reduce((s, h) => s + engMul(h), 0) / Math.max(1, eng.length);
    const wing = (n) => (P[n].lost ? 0 : 0.55 + 0.45 * P[n].hp);
    const stab = (n) => (P[n].lost ? 0 : 0.2 + 0.8 * P[n].hp);
    const liftL = wing('wingL'), liftR = wing('wingR');
    const pitch = (stab('stabL') + stab('stabR')) / 2;
    const yaw = P.fin.lost ? 0.08 : 0.25 + 0.75 * P.fin.hp;
    const roll = Math.min(liftL, liftR) * 0.6 + 0.4 * (liftL + liftR) / 2;
    const drag = (1 - P.nose.hp) * 0.002 + (2 - liftL - liftR) * 0.006 + (P.fin.lost ? 0.002 : 0) + (2 - pitch * 2) * 0.002;
    const none = thrust === 1 && liftL === 1 && liftR === 1 && pitch === 1 && yaw === 1;
    fm.dmg = none ? null : { thrust, liftL, liftR, pitch, yaw, roll, drag };
  }
  // the radar's reach (1 = whole) and whether it works at all
  get radarRange() { return this.radarDead ? 0 : 0.5 + 0.5 * Math.min(1, this.parts.nose.hp * 1.6); }
  // how well the pilot still flies and sees (1 = fit)
  get pilotFit() { return clamp(0.35 + 0.65 * this.parts.pilot.hp / 0.5, 0.35, 1); }

  // over the network: one digit per part, the fires and the lost parts as bit masks
  toNet() {
    const h = [], f = [], l = [];
    NET_PARTS.forEach((n, i) => {
      const p = this.parts[n];
      h.push(p ? Math.round(p.hp * 9) : 9);
      if (p && p.fire) f.push(i);
      if (p && p.lost) l.push(i);
    });
    return { dh: h.join(''), df: f.reduce((m, i) => m | (1 << i), 0), dl: l.reduce((m, i) => m | (1 << i), 0), dk: Math.round(this.leak * 10) / 10 };
  }
  fromNet(m) {
    if (typeof m.dh !== 'string' || m.dh.length !== NET_PARTS.length) return;
    let changed = false;
    NET_PARTS.forEach((n, i) => {
      const p = this.parts[n];
      if (!p) return;
      const hp = clamp(Number(m.dh[i]) / 9, 0, 1), fire = !!((m.df | 0) & (1 << i)), lost = !!((m.dl | 0) & (1 << i));
      if (Math.abs(hp - p.hp) > 0.01 || fire !== p.fire || lost !== p.lost) changed = true;
      p.hp = hp; p.fire = fire; p.lost = lost;
    });
    // the leak: shared out over the parts that can leak, for the trails
    const leak = clamp(Number(m.dk) || 0, 0, 40), leaky = ['fuel', 'wingL', 'wingR'].filter((n) => this.parts[n].hp < 0.95);
    for (const n of ['fuel', 'wingL', 'wingR']) this.parts[n].leak = leaky.includes(n) ? leak / leaky.length : 0;
    if (changed) this.version++;
  }
}

// a point inside the hit boxes of a spec, on the side facing `from` (a fragment of a warhead going off at
// `from`, both in the jet's frame); rnd: () => 0..1
export function fragmentPoint(spec, from, rnd) {
  const hb = spec.hitboxes;
  let best = null, bd = Infinity;
  for (let k = 0; k < 3; k++) {
    // a box by its size, then a point in it
    const w = hb.map(([, h]) => h[0] * h[1] + h[1] * h[2] + h[0] * h[2]), tot = w.reduce((a, b) => a + b, 0);
    let r = rnd() * tot, i = 0;
    while (i < hb.length - 1 && r > w[i]) { r -= w[i]; i++; }
    const [c, h] = hb[i];
    const p = V(c[0] + (rnd() * 2 - 1) * h[0], c[1] + (rnd() * 2 - 1) * h[1], c[2] + (rnd() * 2 - 1) * h[2]);
    const d = p.distanceTo(from);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}
