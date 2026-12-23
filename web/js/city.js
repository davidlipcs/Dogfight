// A capital under attack (the war map's raids on a 'city' unit: warboard.js).  raid.js and swarm.js ask it where the city is,
// what the bombers aim at (the landmarks: landmarks.js), and tell it what was hit; it puts the air defence round the town.
import { V } from './util.js';
import { CITIES, EXTRA, cityNear } from './landmarks.js';
import { GroundForces } from './ground.js';

// words: acc 'whom' (Hungarian), en: what the radio says
export const TOWNS = {
  budapest: { name: 'Budapest', acc: 'Budapestet', en: 'Budapest', front: 'hungary', side: 'eu', lon: 19.05, lat: 47.4985 },
  warsaw: { name: 'Varsó', acc: 'Varsót', en: 'Warsaw', front: 'poland', side: 'eu', lon: 21.01, lat: 52.23 },
  taipei: { name: 'Tajpej', acc: 'Tajpejt', en: 'Taipei', front: 'taiwan', side: 'us', lon: 121.54, lat: 25.045 },
  tokyo: { name: 'Tokió', acc: 'Tokiót', en: 'Tokyo', front: 'japan', side: 'us', lon: 139.765, lat: 35.68 },
};
for (const [id, from] of [['budapest', 75], ['warsaw', 80], ['taipei', 300], ['tokyo', 320]]) TOWNS[id].from = from;          // (the attackers come from there, degrees from north)
// more towns for the common defence in a room (front.js)
export const MORE = {
  paris: { name: 'Párizs', acc: 'Párizst', en: 'Paris', side: 'eu', from: 60 }, london: { name: 'London', acc: 'Londont', en: 'London', side: 'eu', from: 95 }, newyork: { name: 'New York', acc: 'New Yorkot', en: 'New York', side: 'us', from: 70 },
};
export const townOf = (id) => TOWNS[id] || MORE[id] || null;
// the town this world is built round, if it is one of these: { id, name, ..., x, y }
export function townHere(g) { const i = g.worldInfo, c = i && i.frame ? cityNear(i.lat, i.lon, 25) : null, t = c && townOf(c.id); if (!t) return null; const [x, y] = i.frame.toLocal(c.lat, c.lon); return { ...t, id: c.id, x, y }; }
// the places of the room's list: the towns themselves
export const TOWN_PLACES = Object.keys({ ...TOWNS, ...MORE }).map((id) => { const c = CITIES.find((q) => q.id === id); return { id: `city-${id}`, name: `${townOf(id).name} védelme`, town: townOf(id).name, lat: c.lat, lon: c.lon }; });
export class CityGuard {
  constructor(g, id, dir, arms = true) {
    const T = g.terrain, F = g.worldInfo && g.worldInfo.frame, C = CITIES.find((c) => c.id === id); this.g = g; this.id = id; this.t = townOf(id); this.hit = []; this.marks = [];
    const [x, y] = F ? F.toLocal(C.lat, C.lon) : [0, 0]; this.at = V(x, y, Math.max(0, T.height(x, y)));
    // the famous buildings (not the plain blocks of flats); the ones in the middle first
    const L = g.view.landmarks && g.view.landmarks.city === C ? g.view.landmarks.items : []; this.items = L;
    this.marks = (F ? [...C.items, ...(L.some((i) => i.extra) ? EXTRA[id] || [] : [])] : []).filter((i) => i[0] !== 'towers' && i[4]).map(([kind, lat, lon, , name]) => { const [a, b] = F.toLocal(lat, lon), it = L.find((i) => i.name === name); return { name, kind, x: a, y: b, z: it ? it.z : Math.max(0, T.height(a, b)), it, n: 0 }; });
    this.spots = this.marks.map((m) => V(m.x, m.y, m.z)); if (!this.spots.length) this.spots = [this.at];
    if (this.spots.length < 4) for (const [a, b] of [[700, 300], [-600, -500], [300, -900]]) this.spots.push(V(x + a, y + b, Math.max(0, T.height(x + a, y + b))));
    const n = V(-dir.y, dir.x, 0); if (g.view.landmarks) { this.lamps(x, y, dir, n); g.view.landmarks.guard = this; }
    this.guns = [[1500, 900], [1300, -1100], [-1000, 200], [500, 1500], [2300, 100], [300, -400], [-500, -1300]].map(([f, r]) => { const a = x + dir.x * f + n.x * r, b = y + dir.y * f + n.y * r; return V(a, b, Math.max(0, T.height(a, b))); }); if (!arms) return;
    // guns between the landmarks, a missile battery on the side they come from
    const gf = g.world.ground || (g.world.ground = new GroundForces(T, Math.floor(Math.random() * 1e9), { skill: 0.42 })); gf.time = g.world.time;
    const s = gf.addSite(x, y, `${this.t.name} légvédelme`, { team: 'blue', power: this.t.side, home: true }), put = (k, a, b, w = 0) => { if (T.rawHeight(a, b) > 1) gf.addUnit(k, s, a, b, w); };
    for (const [f, r] of [[1500, 900], [1300, -1100], [-1000, 200]]) put('aaa', x + dir.x * f + n.x * r, y + dir.y * f + n.y * r);
    const bx = x + dir.x * 4200, by = y + dir.y * 4200; put('fcr', bx, by); put('lsam', bx + 130, by + 60); put('truck', bx + 40, by - 70); for (const u of s.units) gf.place(u, gf.time);
  }
  // at night searchlights sweep the sky and follow what comes near
  lamps(x, y, dir, n) {
    const g = this.g; g.view.landmarks.searchlights([[1800, 700], [1500, -1500], [-700, 1900], [-1300, -900], [3000, 1700], [2900, -1900], [400, 300], [600, 3200]].map(([f, r]) => [x + dir.x * f + n.x * r, y + dir.y * f + n.y * r]), () => this.raiders());
  }
  raiders() { const w = this.g.world; return w ? w.aircraft.filter((a) => a.alive && (a.raider || (a.team === 'red' && a.spec && a.spec.bomber))) : []; }
  // the siren goes when they are a minute and a half away; the lights go out; the town's guns shoot at what is over it
  tick(dt, night) {
    const fx = this.g.view.landmarks && this.g.view.landmarks.fx; if (!fx || !dt) return; const A = this.raiders(), at = this.at, near = []; let eta = 1e9;
    for (const a of A) { const d = Math.hypot(a.pos.x - at.x, a.pos.y - at.y), v = Math.max(45, Math.hypot(a.vel.x, a.vel.y)), to = (at.x - a.pos.x) * a.vel.x + (at.y - a.pos.y) * a.vel.y > 0; if (to || d < 5000) eta = Math.min(eta, d / v); if (d < 7600 && a.pos.z < 9000) near.push(a); }
    if (!fx.on && eta < 90) { fx.alarm(true, this.g.sounds); this.clearT = 0; this.g.hud.message(night ? `LÉGIRIADÓ – ${this.t.name} elsötétít` : `LÉGIRIADÓ – ${this.t.name}`, 'bad', 4, 'siren'); }
    if (fx.on) { this.clearT = eta < 1e9 || near.length ? 0 : (this.clearT || 0) + dt; if (this.clearT > 9) { fx.alarm(false); this.g.hud.message('A LÉGIRIADÓNAK VÉGE', 'good', 4, 'siren'); } }
    fx.flak(near, dt, this.guns);
  }
  // what is left of the town, in per cent: its famous buildings and its houses
  health() { const L = this.g.view.landmarks, fx = L && L.fx; let v = 100; for (const m of this.marks) if (m.n) v -= m.it && m.it.broken ? 14 : 7; return Math.max(0, Math.round(v - (fx ? fx.homes * 0.8 : 0))); }
  get homes() { const L = this.g.view.landmarks; return L && L.fx ? L.fx.homes : 0; }
  // a new start: everything stands again
  heal() { const L = this.g.view.landmarks; for (const m of this.marks) { m.n = 0; m.at = -9; if (m.it) m.it.char = false; } this.hit = []; if (L) L.heal(); }
  // building i is hit (what the host of a room tells: front.js)
  strike(i, loud = true) { const m = this.marks[i]; if (!m) return null; if (loud) { m.at = -9; return this.blast({ x: m.x, y: m.y }, 2); } if (!m.n) { m.n = 1; this.hit.push(m.name); if (m.it && this.g.view.landmarks) this.g.view.landmarks.burn(m.it); } return m.name; }
  // something blew up on the ground: which building was it?  It burns, and stays black
  blast(p, size) {
    if (size < 0.9) return null; let best = null, bd = 260; for (const m of this.marks) { const d = Math.hypot(m.x - p.x, m.y - p.y); if (d < bd) { bd = d; best = m; } } if (!best) return null;
    const now = this.g.world.time, first = !best.n; if (first) { this.hit.push(best.name); if (best.it && this.g.view.landmarks) this.g.view.landmarks.burn(best.it); }
    if (best.n < 4 && !(now - (best.at ?? -9) < 1.5)) { best.n++; best.at = now; const T = this.g.terrain, a = Math.random() * 6.3, x = best.x + Math.cos(a) * 25, y = best.y + Math.sin(a) * 25; this.quiet = true; this.g.world.emit('explosion', { pos: V(x, y, Math.max(best.z, T.height(x, y)) + 12), size: 1.7, ground: true, kind: 'strike', smoke: 150 }); this.quiet = false; }
    return first ? best.name : null;
  }
}
