// The long, empty legs made short (the career's "boring middle"):
//  * time compression (key 4): the world runs x2 / x4 while nothing can happen - no enemy within 20 km, no missile
//    in the air near you, no radar lock on you, high enough, gear up.  The moment that changes (a new contact, a
//    missile, the ground, the gear for the landing) it drops back to x1 by itself and says why.
//  * the transit autopilot (key 5): the jet flies itself on the AWACS vector to the fight, or home to the gate of
//    the final approach, at a safe height, with the time compression on.  Moving the mouse or a flight key, a
//    contact, or the destination gives the jet back to the pilot.
// Both work everywhere except in a room (the friends' time cannot run faster) and in the races (time is the score).
import { V, add, sub, len, norm, clamp, DEG } from './util.js';
import { steerTowards } from './ai.js';
import { vneOf } from './damage.js';

export const WARP_STEPS = [1, 2, 4];
const SAFE_ENEMY = 20000, SAFE_MISSILE = 12000, MIN_AGL = 250;

export class TimeWarp {
  constructor(game) { this.g = game; this.k = 1; this.idle = 0; }
  reset() { this.k = 1; this.idle = 0; }
  // why the time cannot run faster now (Hungarian), or '' when it may
  blocked() {
    const g = this.g, p = g.player;
    if (!p || !p.alive || p.ejected) return 'most nem';
    if (g.net && g.net.active) return 'közös játékban nem megy (a többiek ideje nem gyorsul)';
    if (g.opts.benchmark || g.replay || g.photo || g.walking) return 'most nem';
    if (['race', 'canyon', 'tube'].includes(g.scenario)) return 'versenyen nem megy (az idő a pontszám)';
    const act = g.tutorial;                                   // an activity (career, story, tutorial) says where it may
    if (act && !act.warpBlock) return 'itt most nem';
    if (act) { const why = act.warpBlock(); if (why) return why; }
    const flown = p.autopilot && p.autopilot.instructorWarp;            // the back seat: the instructor flies
    if (p.onGround && !flown) return 'a földön nem megy';
    const agl = p.pos.z - g.terrain.height(p.pos.x, p.pos.y);
    if (!flown && agl < MIN_AGL) return 'túl alacsonyan vagy';
    if (!flown && p.fm.gearDown) return 'kint a futómű (leszállás)';
    if (p.rwr && p.rwr.maxLevel >= 2) return 'radar fog be';
    for (const m of g.world.missiles) {
      if (!m.alive || m.ag) continue;
      if (m.shooter === p) return 'a rakétád még repül';
      if (m.guidedTarget === p || len(sub(m.pos, p.pos)) < SAFE_MISSILE) return 'rakéta a levegőben';
    }
    let near = Infinity;
    for (const a of g.world.aircraft) if (a.alive && a.team !== p.team) near = Math.min(near, len(sub(a.pos, p.pos)));
    if (near < SAFE_ENEMY) return `ellenség ${(near / 1000).toFixed(0)} km-re`;
    return '';
  }
  // the key: x1 -> x2 -> x4 -> x1
  cycle() {
    const why = this.blocked();
    if (this.k === 1 && why) { this.g.hud.message(`IDŐGYORSÍTÁS: ${why}`, 'warn', 2, 'warp'); return; }
    const i = WARP_STEPS.indexOf(this.k);
    this.set(WARP_STEPS[(i + 1) % WARP_STEPS.length]);
  }
  set(k, why = '') {
    if (k === this.k) return;
    this.k = k;
    if (k === 1) this.g.hud.message(`IDŐ: VALÓS${why ? ` – ${why}` : ''}`, why ? 'warn' : 'info', 2.5, 'warp');
  }
  // every frame, before the world moves: drop to x1 the moment it is not safe any more
  check() {
    if (this.k === 1) return 1;
    const why = this.blocked();
    if (why) this.set(1, why);
    return this.k;
  }
}

// The AWACS vector: a steady flight to a point, at a height that clears the hills ahead, at a cruise speed.
// It is the player's jet's pilot while it flies (the game puts the PlayerPilot back afterwards).
export class TransitPilot {
  // to: { x, y, z (wanted height), r (arrival radius), name }
  constructor(ac, to) {
    this.ac = ac; this.to = to; this.arrived = false;
    this.cruise = Math.min(235, vneOf(ac.spec) * 0.62);
  }
  think() {}
  fly(dt, world) {
    const ac = this.ac, fm = ac.fm, c = ac.controls, t = this.to, T = world.terrain;
    const flat = V(t.x - ac.pos.x, t.y - ac.pos.y, 0), d = len(flat), dir = norm(flat, V(0, 1, 0));
    if (d < (t.r || 3000)) this.arrived = true;
    // the highest ground in the next 8 km on the way (and under the jet)
    let top = T.height(ac.pos.x, ac.pos.y);
    for (let k = 1; k <= 8; k++) top = Math.max(top, T.height(ac.pos.x + dir.x * k * 1000, ac.pos.y + dir.y * k * 1000));
    const zWant = Math.max(t.z || ac.pos.z, top + 700);
    const climb = clamp((zWant - ac.pos.z) / 3000, -0.12, 0.22);
    steerTowards(fm, norm(V(dir.x, dir.y, climb)), c, 0.35, 0.8);
    c.throttle = clamp(0.8 + (this.cruise - fm.ias) * 0.02, 0.35, 1);
    c.airbrake = false; c.brakes = false; ac.trigger = false;
    if (fm.gearDown && !fm.onGround && ac.pos.z - top > 150) ac.toggleGear();
  }
}

// the gate of the final approach of the island's runway 36 (the threshold is 1500 m south of the field's
// middle): 10 km out on the centre line, 700 m above the field
export function finalGate(field) { return { x: field.x, y: field.y - 1500 - 10000, z: (field.elevation || 0) + 700, r: 1800, name: 'VÉGSŐ EGYENES' }; }
// the carrier's: 8 km behind it on its landing line, 400 m
export function carrierGate(cv) {
  const h = cv.landingHeading * DEG, l = cv.landStart, d = cv.landDir;
  const td = cv.world(l[0] + d[0] * 60, l[1] + d[1] * 60, 0);
  return { x: td.x - Math.sin(h) * 8000, y: td.y - Math.cos(h) * 8000, z: 450, r: 1500, name: 'HORDOZÓ – LESZÁLLÁS' };
}
void add;
