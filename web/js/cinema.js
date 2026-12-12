// The main menu's film: short scenes the game plays by itself behind the menu, with the real flight model,
// missiles, guns, break-ups, smoke and ejection seats - a take-off with the afterburner, a missile kill and the
// wingman flying through the smoke, a gun kill and the pilot ejecting, a low formation pass over the field.
// Every scene makes its own jets (removed at its end), drives them with simple scripted pilots, and points a
// film camera (eye, target, field of view) that the lobby walker takes over (base.js Walker.idle).
// Nothing here counts: the game sends these events only to the renderer (no score, no kill feed, no tasks).
import { V, add, sub, mul, norm, len, clamp, rng, DEG } from './util.js';
import { AIRCRAFT, missilesFor } from './specs.js';
import { Aircraft } from './sim.js';
import { steerTowards } from './ai.js';
import { InstructorPilot } from './autopilot.js';
import { TRAINERS } from './specs.js';
import { MAX_AB } from './flight.js';

const BLUE = ['f16', 'f15', 'fa18', 'f22', 'f35', 'gripen', 'typhoon', 'rafale'];
const RED = ['su35', 'su57', 'mig29', 'mig31', 'j20'];

// flies along a straight line (origin o, horizontal unit direction d) at an altitude and a speed
class LinePilot {
  constructor(ac, o, d, alt, speed, g = 0.4) { this.ac = ac; this.o = o; this.d = d; this.alt = alt; this.speed = speed; this.g = g; this.fire = false; ac.pilot = this; }
  think() {}
  fly() {
    const ac = this.ac, fm = ac.fm, c = ac.controls, p = ac.pos;
    const along = (p.x - this.o.x) * this.d.x + (p.y - this.o.y) * this.d.y;
    const to = V(this.o.x + this.d.x * (along + 700), this.o.y + this.d.y * (along + 700), this.alt);
    steerTowards(fm, norm(sub(to, p)), c, this.g, 1);
    c.throttle = clamp(0.8 + (this.speed - fm.speed) * 0.03, 0.35, ac.spec.noAB ? 1 : MAX_AB);
    ac.trigger = this.fire;
  }
}
// chases another jet: aims a little ahead of it (lead for the guns)
class ChasePilot {
  constructor(ac, target, speed) { this.ac = ac; this.t = target; this.speed = speed; this.fire = false; ac.pilot = this; }
  think() {}
  fly() {
    const ac = this.ac, fm = ac.fm, c = ac.controls, t = this.t;
    const aim = add(t.pos, mul(t.vel, clamp(len(sub(t.pos, ac.pos)) / 1000, 0.05, 1.2)));
    steerTowards(fm, norm(sub(aim, ac.pos)), c, 0.5, 1.4);
    c.throttle = clamp(0.8 + (this.speed - fm.speed) * 0.03, 0.35, MAX_AB);
    ac.trigger = this.fire;
  }
}

const pick = (list, r) => list[Math.floor(r() * list.length)];
const hdgVec = (deg) => V(Math.sin(deg * DEG), Math.cos(deg * DEG), 0);

export class Cinema {
  constructor(game) {
    this.g = game; this.r = rng(Math.floor(Math.random() * 1e9)); this.scene = null; this.jets = []; this.order = []; this.cam = null;
  }
  get field() { return this.g.terrain.airfield; }
  spawn(key, team, pos, heading, speed) {
    const spec = AIRCRAFT[key] || TRAINERS[key] || AIRCRAFT.f16, g = this.g;
    const ac = new Aircraft(spec, spec.short, team, pos, heading, speed, { livery: 'viper', missiles: missilesFor(spec, team === 'red'), rnd: rng(Math.floor(this.r() * 1e9)) });
    ac.cinema = true;
    g.world.addAircraft(ac); this.jets.push(ac);
    return ac;
  }
  clear() {
    const w = this.g.world, mine = new Set(this.jets);
    w.aircraft = w.aircraft.filter((a) => !mine.has(a));
    w.missiles = w.missiles.filter((m) => !mine.has(m.shooter));
    w.bullets = w.bullets.filter((b) => !mine.has(b.shooter));
    this.jets = []; this.scene = null;
  }
  stop() { this.clear(); this.cam = null; this.order = []; this.pinned = null; }
  // a new jet picked in the menu: its card's jet is shown on the flight line first, the film goes on after
  hold() { this.clear(); this.scene = { t: 0, ...this.orbit() }; this.cam = null; }
  get mine() { return this.g.opts.aircraft || 'f16'; }
  orbit() { return { len: 9, step() {}, camera: () => null }; }
  // every frame while the menu is open over the lobby: the world runs for the film's jets
  step(dt) {
    if (!this.scene || this.scene.t >= this.scene.len) this.next();
    const s = this.scene;
    s.t += dt;
    this.g.world.update(dt);
    s.step(s.t, dt);
    this.cam = s.camera(s.t);
  }
  next() {
    this.clear();
    if (this.pinned && this[this.pinned] && (this.pinned !== 'catapult' || (this.g.carrier && this.g.carrier.active !== false))) {   // the story's briefing: one scene again and again
      this.scene = { t: 0, ...this[this.pinned]() };
      return;
    }
    if (!this.order.length) {
      this.order = ['takeoff', 'missile', 'guns', 'pass', 'flares', 'orbit'];
      if (this.g.carrier && this.g.carrier.active !== false) this.order.push('catapult');
      for (let i = this.order.length - 1; i > 0; i--) { const j = Math.floor(this.r() * (i + 1)); [this.order[i], this.order[j]] = [this.order[j], this.order[i]]; }
      if (this.first === undefined) { this.first = true; this.order.splice(this.order.indexOf('orbit'), 1); this.order.unshift('orbit'); }
      else if (this.order[0] === 'orbit') this.order.push(this.order.shift());
    }
    this.scene = { t: 0, ...this[this.order.shift()]() };
  }

  // a jet on the runway, afterburner, the roll past a camera beside the runway, the rotation, gear up, the climb
  takeoff() {
    const f = this.field, e = f.elevation, r = this.r;
    const a = this.spawn(this.mine, 'blue', V(f.x, f.y - 1350, e), 0, 0);
    a.fm.placeOnGround(f.x, f.y - 1350, this.g.terrain.height(f.x, f.y - 1350), 0);
    a.fm.engine = MAX_AB; a.fm.vel = V(0, 22, 0);     // the film starts a few seconds into the roll, the burner lit
    const p = new InstructorPilot(a, f, { height: 900 });
    p.set('roll');
    const side = r() < 0.5 ? -1 : 1, camY = f.y - 1350 + 620 + r() * 250;
    const eye = V(f.x + side * 36, camY, this.g.terrain.height(f.x + side * 36, camY) + 1.4);
    return {
      len: 18,
      step() {},
      camera: (t) => {
        if (t < 10.5 || !a.alive) return { jet: a, eye, at: add(a.pos, V(0, 0, 0.8)), fov: clamp(2 * Math.atan(40 / len(sub(a.pos, eye))) / DEG, 9, 50) };
        // then behind it, low, as it climbs away
        const back = norm(V(a.vel.x, a.vel.y, 0));
        return { jet: a, eye: add(a.pos, add(mul(back, -42), V(side * 9, 0, 5))), at: add(a.pos, mul(norm(a.vel), 60)), fov: 50 };
      },
    };
  }

  // a missile kill over the hills: the shot from behind the attacker, the break-up ahead, then his wingman
  // flies through the fireball and the smoke; the seat and the parachute of the other pilot drift past
  missile() {
    const f = this.field, r = this.r, h = 150 + r() * 60, d = hdgVec(h), e = f.elevation;
    const alt = e + 1300 + r() * 400, o = add(V(f.x, f.y, 0), mul(d, -3500));
    const side = V(d.y, -d.x, 0);
    const T = this.spawn(pick(RED, r), 'red', V(o.x + d.x * 1150, o.y + d.y * 1150, alt), h, 210);
    const A = this.spawn(AIRCRAFT[this.mine] ? this.mine : pick(BLUE, r), 'blue', V(o.x, o.y, alt), h, 280);
    const W = this.spawn(A.spec.id, 'blue', add(V(o.x, o.y, alt + 8), add(mul(d, -160), mul(side, 18))), h, 285);
    new LinePilot(T, V(o.x, o.y, 0), d, alt, 210);
    new LinePilot(A, add(V(o.x, o.y, 0), mul(side, -60)), d, alt + 25, 280);
    new LinePilot(W, V(o.x, o.y, 0), d, alt + 2, 290);
    let fired = false;
    const g = this.g;
    return {
      len: 15,
      step: (t) => {
        if (!fired && t > 1.6) {
          fired = true;
          const st = A.stations.find((s) => s.loaded && !s.spec.ag && s.spec.guidance === 'IR') || A.stations.find((s) => s.loaded && !s.spec.ag);
          if (st) A.release(st, T, null, g.world, 0);
        }
        // a sure hit: if the missile did not finish it, the next frame does (the film must not miss)
        if (t > 4.6 && T.alive) T.kill(g.world, A, 'AIM-9M');
      },
      camera: (t) => {
        const ref = W.alive ? W : A, fwd = norm(ref.vel);
        // behind the shooter, the jet a little below the middle and the target far ahead; then behind the wingman
        if (t < 3.2) { const f2 = norm(A.vel); return { jet: A, eye: add(A.pos, add(mul(f2, -32), add(mul(side, -5), V(0, 0, 5)))), at: add(A.pos, mul(f2, 90)), fov: 46 }; }
        return { jet: ref, eye: add(ref.pos, add(mul(fwd, -28), add(mul(side, 4), V(0, 0, 4)))), at: add(ref.pos, mul(fwd, 80)), fov: 52 };
      },
    };
  }

  // a gun kill seen from beside the victim: the tracers, the hits, the break-up and the seat going out
  guns() {
    const f = this.field, r = this.r, h = r() * 360, d = hdgVec(h), e = f.elevation;
    const alt = e + 1100 + r() * 500, c = add(V(f.x, f.y, 0), mul(hdgVec(h + 90), 2500 + r() * 2000));
    const o = add(c, mul(d, -1500)), side = V(d.y, -d.x, 0);
    const T = this.spawn(pick(RED, r), 'red', V(o.x, o.y, alt), h, 200);
    const A = this.spawn(pick(BLUE, r), 'blue', add(V(o.x, o.y, alt + 20), mul(d, -380)), h, 215);
    new LinePilot(T, V(o.x, o.y, 0), d, alt, 200);
    const ap = new ChasePilot(A, T, 215);
    const g = this.g;
    let fixed = null;
    return {
      len: 14,
      step: (t) => {
        ap.fire = t > 2.2 && t < 4.6 && T.alive;
        if (t > 5 && T.alive) T.kill(g.world, A, 'M61A1');
      },
      camera: (t) => {
        // beside the victim, a little ahead and above; after the break-up the camera stays where it was
        if (T.alive && t < 5.2) return { jet: T, eye: add(T.pos, add(mul(side, 34), add(mul(d, 26), V(0, 0, 6)))), at: add(T.pos, mul(d, -40)), fov: 50 };
        if (!fixed) fixed = add(T.pos, add(mul(side, 34), add(mul(d, 26), V(0, 0, 6))));
        return { jet: A, eye: fixed, at: add(T.pos, V(0, 0, 30)), fov: 50 };
      },
    };
  }

  // a missile from behind: the jet breaks hard and pumps out flares, the missile goes for a flare and misses
  flares() {
    const f = this.field, r = this.r, h = r() * 360, d = hdgVec(h), e = f.elevation, side = V(d.y, -d.x, 0);
    const alt = e + 650 + r() * 250, o = add(V(f.x, f.y, 0), mul(hdgVec(h - 90), 3000));
    const B = this.spawn(AIRCRAFT[this.mine] ? this.mine : pick(BLUE, r), 'blue', V(o.x, o.y, alt), h, 260);
    const R = this.spawn(pick(RED, r), 'red', add(V(o.x, o.y, alt + 30), mul(d, -1500)), h, 290);
    const bp = new LinePilot(B, V(o.x, o.y, 0), d, alt, 260);
    new LinePilot(R, V(o.x, o.y, 0), d, alt + 30, 290);
    const g = this.g, turn = r() < 0.5 ? 1 : -1;
    let m = null;
    return {
      len: 13,
      step: (t) => {
        if (!m && t > 0.6) {
          const st = R.stations.find((s) => s.loaded && !s.spec.ag && s.spec.guidance === 'IR');
          if (st) m = R.release(st, B, null, g.world, 0);
        }
        if (t > 1.7 && bp.d === d) {                       // the break: a hard turn across the missile's path, flares
          const nd = hdgVec(h + turn * 60);
          bp.o = V(B.pos.x, B.pos.y, 0); bp.d = nd; bp.g = 1; bp.speed = 300;
        }
        B.cmHold = t > 1.7 && t < 5;
        // the flare wins (the film must not lose its hero)
        if (m && m.alive && m.seeker && m.seeker.target === B && g.world.flares.length && m.pos.distanceTo(B.pos) < 700) m.seeker.target = g.world.flares[g.world.flares.length - 1];
        if (B.hp < B.spec.hp) B.hp = B.spec.hp;
      },
      camera: (t) => {
        // ahead of the jet, over its shoulder, looking back at it and at the smoke trail coming up behind
        const fwd = norm(B.vel), sd = norm(V(fwd.y, -fwd.x, 0));
        return { jet: B, eye: add(B.pos, add(mul(fwd, 38), add(mul(sd, -turn * 14), V(0, 0, 5)))), at: add(B.pos, mul(fwd, -70)), fov: 56 };
      },
    };
  }

  // the carrier: the jet on the bow catapult, burner lit, the shuttle throws it off the deck, the climb over the sea
  catapult() {
    const cv = this.g.carrier, [x, y, hdg] = cv.catapult(0), key = AIRCRAFT[this.mine] ? this.mine : pick(BLUE, this.r);
    const a = this.spawn(key, 'blue', V(x, y, 30), hdg, 0);
    a.fm.placeOnGround(x, y, this.g.terrain.height(x, y), hdg);
    a.fm.engine = MAX_AB;
    const d = hdgVec(hdg), vRot = (a.spec.rotateIas || 60) + 6;
    let shot = false;
    a.pilot = { think() {}, fly() {
      const fm = a.fm, c = a.controls;
      c.throttle = MAX_AB; c.roll = 0; c.yaw = 0; c.brakes = !shot; fm.parkBrake = !shot;
      if (fm.onGround) c.pitch = fm.ias > vRot ? 0.5 : 0;
      else { steerTowards(fm, norm(add(d, V(0, 0, 0.22))), c, 0.5, 1); if (fm.gearDown && a.pos.z > 60) a.toggleGear(); }
    } };
    const eye = cv.world(26, 150, 19.5 + 3.2), back = cv.world(-30, -60, 19.5 + 14);
    return {
      len: 13,
      step: (t) => {
        const fm = a.fm;
        if (!shot) fm.vel.set(0, 0, 0);                    // held by the hold-back bar until the shuttle fires
        if (!shot && t > 2.4) { shot = true; fm.catapultAcc = 30; }
        if (fm.catapultAcc && (!fm.onGround || a.speed > 88)) fm.catapultAcc = 0;
      },
      camera: (t) => {
        if (t < 2.4) return { jet: a, eye: back, at: add(a.pos, V(0, 0, 1)), fov: 30 };
        if (t < 6.5) return { jet: a, eye, at: add(a.pos, V(0, 0, 1)), fov: clamp(2 * Math.atan(30 / len(sub(a.pos, eye))) / DEG, 12, 60) };
        const bk = norm(V(a.vel.x, a.vel.y, 0), d);
        return { jet: a, eye: add(a.pos, add(mul(bk, -45), V(8, 0, 4))), at: add(a.pos, mul(bk, 60)), fov: 50 };
      },
    };
  }

  // three jets low over the runway in a vee, afterburners on, past a camera on the grass
  pass() {
    const f = this.field, r = this.r, e = f.elevation, k = pick(BLUE, r), hdg = r() < 0.5 ? 0 : 180, d = hdgVec(hdg), side = V(d.y, -d.x, 0);
    const alt = e + 70 + r() * 30, o = add(V(f.x, f.y, 0), mul(d, -2300));
    const jets = [[0, 0], [-1, -1], [1, -1]].map(([s, b]) => {
      const p = add(add(V(o.x, o.y, alt), mul(side, s * 26)), mul(d, b * 30));
      const ac = this.spawn(k, 'blue', V(p.x, p.y, alt + b * -3), hdg, 300);
      ac.fm.gearDown = false; ac.fm.gearPos = 0;
      new LinePilot(ac, add(V(o.x, o.y, 0), mul(side, s * 26)), d, alt - b * 3, 300);
      return ac;
    });
    const sideCam = r() < 0.5 ? -1 : 1, eye = add(V(f.x, f.y, 0), mul(V(1, 0, 0), sideCam * 120));
    eye.z = this.g.terrain.height(eye.x, eye.y) + 1.6;
    return {
      len: 13,
      step: (t) => { for (const a of jets) a.controls.throttle = t > 3 ? MAX_AB : a.controls.throttle; },
      // a long lens while they are far, opening up as they roar past
      camera: () => ({ jet: jets[0], eye, at: add(jets[0].pos, V(0, 0, -4)), fov: clamp(2 * Math.atan(55 / len(sub(jets[0].pos, eye))) / DEG, 8, 60) }),
    };
  }
}
