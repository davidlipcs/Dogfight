// Spotting (War Thunder plan, stage 3.5): which enemy jets the player knows about.  An enemy gets a HUD marker
// (and a dot on the situation map) only while somebody on our side really sees it: the player's own eyes (the
// hills and the clouds hide it, the distance and its size count), a wingman's eyes, or the radar.  A jet that
// drops out of sight stays marked for a few seconds (memory).  The harder the level, the shorter the eyes, the
// shorter the memory and the less is shared; on Easy everything stays marked, like before.
import { len, sub, clamp } from './util.js';
import { WEATHER } from './weather.js';

// eye: how far a 12 m jet is picked out in daylight (m); radar: 'contact' = anything on the scope, 'lock' =
// only the locked target; wing: the wingman's (and online teammates') sightings are shared; memory: seconds
export const SPOT_RULES = {
  easy: { all: true },
  normal: { eye: 12000, radar: 'contact', wing: true, memory: 8 },
  hard: { eye: 8000, radar: 'contact', wing: true, memory: 4 },
  ace: { eye: 5000, radar: 'lock', wing: false, memory: 2 },
};
const LIGHT = { day: 1, sunset: 0.8, overcast: 0.75, night: 0.45 };
const STEP = 0.2;                                      // the check runs 5 times a second

export class Spotter {
  constructor(difficulty = 'normal') { this.setRule(difficulty); this.seen = new Map(); this.timer = 0; this.light = 1; this.clouds = []; this.eyeMult = 1; this.me = null; }
  setRule(difficulty) { this.rule = SPOT_RULES[difficulty] || SPOT_RULES.normal; }
  reset() { this.seen.clear(); this.timer = 0; }
  // the light (time of day, a dark storm sky); visAt(alt): how far the haze lets the eye see (weather.js)
  setLight(tod, weather) { this.light = (LIGHT[tod] ?? 1) * ((WEATHER[weather] && WEATHER[weather].eye) ?? 1); }
  // clouds: [{x, y, z, r}] - the dense cores of the clouds that are drawn (none on the low preset)
  update(dt, world, player) {
    if (this.rule.all || !player) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = STEP;
    const r = this.rule, now = world.time, radar = player.radar;
    this.me = player;                                  // (the player's eyes may be trained: eyeMult, research.js)
    const friends = r.wing ? world.aircraft.filter((a) => a !== player && a.alive && a.team === player.team && !a.ejected) : [];
    for (const t of world.aircraft) {
      if (!t.alive || t.team === player.team) { this.seen.delete(t); continue; }
      let src = null;
      if (player.alive && this.sees(player, t, world)) src = 'eye';
      else if (radar && (radar.locked === t || (r.radar === 'contact' && radar.contacts.has(t)))) src = 'radar';
      else for (const f of friends) if (this.sees(f, t, world)) { src = 'wing'; break; }
      if (src) this.seen.set(t, { t: now, src });
    }
  }
  // can `o` see `t` with the naked eye: close enough for its size, no hill and no cloud in between
  sees(o, t, world) {
    const d = len(sub(t.pos, o.pos));
    const span = (t.spec && t.spec.wingSpan) || 10;
    const ab = t.controls && t.controls.throttle > 1.01 ? 1.35 : 1;          // the afterburner flame and its smoke
    if (d > this.rule.eye * clamp(span / 12, 0.6, 1.4) * ab * this.light * (o === this.me ? this.eyeMult : 1)) return false;
    if (this.visAt && d > this.visAt((o.pos.z + t.pos.z) / 2) * 0.8) return false;   // lost in the rain or the fog
    if (!world.terrain.lineOfSight(o.pos, t.pos, clamp(Math.round(d / 350), 8, 40))) return false;
    return !this.cloudBetween(o.pos, t.pos);
  }
  cloudBetween(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L2 = dx * dx + dy * dy + dz * dz || 1;
    for (const c of this.clouds) {
      // closest point of the segment a-b to the cloud's centre
      const s = clamp(((c.x - a.x) * dx + (c.y - a.y) * dy + (c.z - a.z) * dz) / L2, 0, 1);
      const px = a.x + dx * s - c.x, py = a.y + dy * s - c.y, pz = a.z + dz * s - c.z;
      if (px * px + py * py + pz * pz < c.r * c.r) return true;
    }
    return false;
  }
  // null (unknown), or how we know about it: 'eye', 'radar', 'wing'
  known(t, time) {
    if (t.cloak) return null;                           // (the Ghost, for a few seconds: duel.js)
    if (this.rule.all) return 'eye';
    const s = this.seen.get(t);
    return s && time - s.t <= this.rule.memory ? s.src : null;
  }
}
