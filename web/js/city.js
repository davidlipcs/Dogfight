// A capital under attack (the war map's raids on a 'city' unit: warboard.js).  raid.js and swarm.js ask it where the city is,
// what the bombers aim at (the landmarks: landmarks.js), and tell it what was hit; it puts the air defence round the town.
import { V } from './util.js';
import { CITIES } from './landmarks.js';
import { GroundForces } from './ground.js';

// words: acc 'whom' (Hungarian), en: what the radio says
export const TOWNS = {
  budapest: { name: 'Budapest', acc: 'Budapestet', en: 'Budapest', front: 'hungary', side: 'eu', lon: 19.05, lat: 47.4985 },
  warsaw: { name: 'Varsó', acc: 'Varsót', en: 'Warsaw', front: 'poland', side: 'eu', lon: 21.01, lat: 52.23 },
  taipei: { name: 'Tajpej', acc: 'Tajpejt', en: 'Taipei', front: 'taiwan', side: 'us', lon: 121.54, lat: 25.045 },
  tokyo: { name: 'Tokió', acc: 'Tokiót', en: 'Tokyo', front: 'japan', side: 'us', lon: 139.765, lat: 35.68 },
};
export class CityGuard {
  constructor(g, id, dir) {
    const T = g.terrain, F = g.worldInfo && g.worldInfo.frame, C = CITIES.find((c) => c.id === id); this.g = g; this.id = id; this.t = TOWNS[id]; this.hit = []; this.marks = [];
    const [x, y] = F ? F.toLocal(C.lat, C.lon) : [0, 0]; this.at = V(x, y, Math.max(0, T.height(x, y)));
    // the famous buildings (not the plain blocks of flats); the ones in the middle first
    const L = g.view.landmarks && g.view.landmarks.city === C ? g.view.landmarks.items : []; this.items = L;
    this.marks = (F ? C.items : []).filter((i) => i[0] !== 'towers' && i[4]).map(([kind, lat, lon, , name]) => { const [a, b] = F.toLocal(lat, lon), it = L.find((i) => i.name === name); return { name, kind, x: a, y: b, z: it ? it.z : Math.max(0, T.height(a, b)), it, n: 0 }; });
    this.spots = this.marks.map((m) => V(m.x, m.y, m.z)); if (!this.spots.length) this.spots = [this.at];
    if (this.spots.length < 4) for (const [a, b] of [[700, 300], [-600, -500], [300, -900]]) this.spots.push(V(x + a, y + b, Math.max(0, T.height(x + a, y + b))));
    // guns between the landmarks, a missile battery on the side they come from
    const gf = g.world.ground || (g.world.ground = new GroundForces(T, Math.floor(Math.random() * 1e9), { skill: 0.6 })); gf.time = g.world.time;
    const s = gf.addSite(x, y, `${this.t.name} légvédelme`, { team: 'blue', power: this.t.side, home: true }), put = (k, a, b, w = 0) => { if (T.rawHeight(a, b) > 1) gf.addUnit(k, s, a, b, w); }, n = V(-dir.y, dir.x, 0);
    for (const [f, r] of [[1500, 900], [1300, -1100], [-1000, 200]]) put('aaa', x + dir.x * f + n.x * r, y + dir.y * f + n.y * r);
    const bx = x + dir.x * 4200, by = y + dir.y * 4200; put('fcr', bx, by); put('lsam', bx + 130, by + 60); put('lsam', bx - 110, by + 80); put('truck', bx + 40, by - 70); for (const u of s.units) gf.place(u, gf.time);
    // at night searchlights sweep the sky and follow what comes near
    if (g.view.landmarks) g.view.landmarks.searchlights([[1800, 700], [1500, -1500], [-700, 1900], [-1300, -900], [3000, 1700], [2900, -1900], [400, 300], [600, 3200]].map(([f, r]) => [x + dir.x * f + n.x * r, y + dir.y * f + n.y * r]), () => (g.world ? g.world.aircraft.filter((a) => a.raider && a.alive) : []));
  }
  // something blew up on the ground: which building was it?  It burns, and stays black
  blast(p, size) {
    if (size < 0.9) return null; let best = null, bd = 260; for (const m of this.marks) { const d = Math.hypot(m.x - p.x, m.y - p.y); if (d < bd) { bd = d; best = m; } } if (!best) return null;
    const now = this.g.world.time, first = !best.n; if (first) { this.hit.push(best.name); if (best.it && this.g.view.landmarks) this.g.view.landmarks.burn(best.it); }
    if (best.n < 4 && !(now - (best.at ?? -9) < 1.5)) { best.n++; best.at = now; const T = this.g.terrain, a = Math.random() * 6.3, x = best.x + Math.cos(a) * 25, y = best.y + Math.sin(a) * 25; this.quiet = true; this.g.world.emit('explosion', { pos: V(x, y, Math.max(best.z, T.height(x, y)) + 12), size: 1.7, ground: true, kind: 'strike', smoke: 150 }); this.quiet = false; }
    return first ? best.name : null;
  }
}
