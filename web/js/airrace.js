// Air race over a city (Légiverseny): down the river between pylons, under the bridges, turn round and back again.
// Four courses (Danube, Thames, Seine, East River).  It is a Race (race.js) with its own gates:
//   gate     two pylons, fly between them, not too high        slalom   one pylon, pass it on the marked side
//   bridge   under it: two seconds off (over it costs nothing)  mon      through a monument (the Eiffel Tower): the same
// A pylon hit or a gate missed adds three seconds and the race goes on: nobody has to turn back.
// Alone three aces fly the course with you, each to the time of a medal; your own best run flies along as a ghost.
import { THREE, V, add, sub, mul, dot, cross, len, norm, clamp, qlook } from './util.js';
import { Race, fmtTime } from './race.js';
import { Aircraft } from './sim.js';
import { AIRCRAFT, missilesFor } from './specs.js';
import { ACES, RIVAL, makeAce } from './aces.js';

const KEY = 'dogfight-airrace', W = 100, HIGH = 125, TALL = 58, COST = 3, BONUS = 2, STEP = 700;
const HALF = { chain: 95, erzsebet: 138, szabadsag: 82, margit: 145, brooklyn: 235, towerbridge: 118, eiffel: 30 };
const UNDER = { chain: 'LÁNCHÍD', erzsebet: 'ERZSÉBET HÍD', szabadsag: 'SZABADSÁG HÍD', margit: 'MARGIT HÍD', brooklyn: 'BROOKLYN HÍD', towerbridge: 'TOWER BRIDGE', eiffel: 'EIFFEL-TORONY' };
// path: points of the course (latitude, longitude) or the name of a landmark on it; the gates hang between the second point and
// the last but one.  cut, finish: on the way back the gates before that point are left out, the last one is that landmark
export const COURSES = [
  { id: 'budapest', name: 'Budapest', cup: 'Duna Kupa', text: 'A Szabadság, az Erzsébet, a Lánchíd és a Margit híd alatt, a Parlament előtt.', lat: 47.4985, lon: 19.0465, path: [[47.4520, 19.0592], [47.4665, 19.0654], [47.4785, 19.0628], 'szabadsag', 'erzsebet', 'chain', [47.5070, 19.0423], 'margit', [47.5195, 19.0428, 1], [47.5290, 19.0445, 1]] },
  { id: 'london', name: 'London', cup: 'Temze Kupa', text: 'A Big Ben és a London Eye között, aztán át a Tower Bridge alatt.', lat: 51.506, lon: -0.105, path: [[51.4840, -0.1290], [51.4920, -0.1232], [51.5020, -0.1213], [51.5078, -0.1160], [51.5099, -0.1050], [51.5088, -0.0920], 'towerbridge', [51.5036, -0.0600], [51.5052, -0.0470]] },
  { id: 'paris', name: 'Párizs', cup: 'Szajna Kupa', text: 'Végig a Szajnán a Notre-Dame-ig és vissza: a cél az Eiffel-torony alatt van!', lat: 48.8566, lon: 2.3300, path: [[48.8455, 2.2760], [48.8535, 2.2852], [48.8603, 2.2925], [48.8633, 2.3015], [48.8635, 2.3120], [48.8613, 2.3262], [48.8583, 2.3403], [48.8535, 2.3518], [48.8490, 2.3590]], cut: 3, finish: 'eiffel' },
  { id: 'newyork', name: 'New York', cup: 'East River Kupa', text: 'A Szabadság-szobortól a Brooklyn híd alatt az ENSZ-székházig.', lat: 40.7200, lon: -73.9900, path: [[40.6850, -74.0250], [40.6935, -74.0160], [40.7015, -74.0052], 'brooklyn', [40.7088, -73.9865], [40.7118, -73.9765], [40.7195, -73.9710], [40.7330, -73.9690], [40.7450, -73.9645], [40.7540, -73.9590]] },
];
export const MEDALS = [['ARANYÉREM', '🥇', 285, 160], ['EZÜSTÉREM', '🥈', 252, 80], ['BRONZÉREM', '🥉', 218, 40]];          // (average speed that is worth it, KP)
export const raceStore = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } };
export const courseOf = (id) => COURSES.find((c) => c.id === id);
export const racePlace = (id, tod) => { const c = courseOf(id) || COURSES[0]; return { id: `race-${c.id}`, name: `${c.cup} · ${c.name}`, lat: c.lat, lon: c.lon, tod }; };
// is this place one of the courses (and does it have its town)?
export const courseHere = (g) => { const m = /^race-(\w+)$/.exec((g.place && g.place.id) || ''), L = g.view.landmarks; return m && courseOf(m[1]) && L && L.info && L.info.frame ? courseOf(m[1]) : null; };

// a smooth line through points, by its length
class Line {
  // soft: metres over which its corners are rounded
  constructor(P, gap = 25, soft = 0) {
    const c = new THREE.CatmullRomCurve3(P, false, 'centripetal'); c.arcLengthDivisions = P.length * 40; const n = Math.max(8, Math.round(c.getLength() / gap)); this.p = c.getSpacedPoints(n); for (let k = Math.round(2 * (soft / gap) ** 2); k > 0; k--) { let a = this.p[0].clone(); for (let i = 1; i < n; i++) { const b = this.p[i], o = b.clone(); b.multiplyScalar(0.5).addScaledVector(a, 0.25).addScaledVector(this.p[i + 1], 0.25); a = o; } } this.s = [0]; for (let i = 1; i <= n; i++) this.s.push(this.s[i - 1] + this.p[i].distanceTo(this.p[i - 1])); this.length = this.s[n]; this.gap = this.length / n;
  }
  at(s) { const n = this.p.length - 1, x = clamp(s / this.gap, 0, n - 1e-6), i = Math.floor(x), f = x - i; return { p: this.p[i].clone().lerp(this.p[i + 1], f), t: norm(sub(this.p[Math.min(n, i + 2)], this.p[Math.max(0, i - 1)])) }; }
  // the nearest place on it between two lengths
  near(q, a, b) { let best = a, bd = 1e18; for (let i = Math.max(0, Math.floor(a / this.gap)); i <= Math.min(this.p.length - 1, Math.ceil(b / this.gap)); i++) { const d = (this.p[i].x - q.x) ** 2 + (this.p[i].y - q.y) ** 2; if (d < bd) { bd = d; best = this.s[i]; } } return best; }
  // how it bends at s (1/m, towards the middle of the bend)
  bend(s) { const a = this.at(Math.max(0, s - 60)).t, b = this.at(Math.min(this.length, s + 60)).t; return mul(sub(b, a), 1 / 120); }
}

// ---------------------------------------------------------------------------------------------- the looks
function cloth(kind) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; const g = c.getContext('2d'), P = { gate: ['#b23a2c', '#ece7dc'], start: ['#1d2024', '#ece7dc'], slalom: ['#2f568f', '#ece7dc'] }[kind];
  if (kind === 'start') for (let y = 0; y < 16; y++) for (let x = 0; x < 8; x++) { g.fillStyle = P[(x + y) % 2]; g.fillRect(x * 32, y * 32, 32, 32); }
  else for (let y = 0; y < 5; y++) { g.fillStyle = P[y % 2]; g.fillRect(0, y * 102.4, 256, 103); }
  // seams of the panels, a little dirt near the water, the name on the white parts
  g.fillStyle = 'rgba(0,0,0,.16)'; for (let x = 0; x < 8; x++) g.fillRect(x * 32, 0, 1.5, 512); g.fillStyle = 'rgba(255,255,255,.14)'; for (let x = 0; x < 8; x++) g.fillRect(x * 32 + 2, 0, 3, 512);
  const d = g.createLinearGradient(0, 400, 0, 512); d.addColorStop(0, 'rgba(50,46,38,0)'); d.addColorStop(1, 'rgba(50,46,38,.45)'); g.fillStyle = d; g.fillRect(0, 400, 256, 112);
  if (kind !== 'start') { g.fillStyle = P[0]; g.font = '700 34px Oswald, Arial Narrow, sans-serif'; g.textAlign = 'center'; for (const y of [165, 370]) for (const x of [64, 192]) g.fillText('DOGFIGHT', x, y); }
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
function banner(text) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 96; const g = c.getContext('2d'); g.fillStyle = '#1b2027'; g.fillRect(0, 0, 1024, 96); for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) if ((i + j) % 2) { g.fillStyle = '#ece7dc'; g.fillRect(i * 16, j * 16, 16, 16); g.fillRect(1024 - 96 + i * 16, j * 16, 16, 16); }
  g.fillStyle = '#e8b93c'; g.font = '700 62px Oswald, Arial Narrow, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 512, 52); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t;
}
// an inflated cone of cloth with soft rings, on a float
function pylonGeo() { const P = []; for (let i = 0; i <= 30; i++) { const u = i / 30; P.push(new THREE.Vector2(Math.max(0.02, (6.2 - 4.3 * u) * (1 + 0.035 * Math.sin(u * 5 * Math.PI) ** 2) * (u > 0.96 ? 1 - (u - 0.96) * 22 : 1)), u * TALL)); } return new THREE.LatheGeometry(P, 20).rotateX(Math.PI / 2); }
function boatGeo() {
  const box = (w, l, h, x, y, z, c) => { const g = new THREE.BoxGeometry(w, l, h).toNonIndexed(); g.translate(x, y, z + h / 2); const n = g.attributes.position.count, C = new Float32Array(n * 3), k = new THREE.Color(c).convertSRGBToLinear(); for (let i = 0; i < n; i++) C.set([k.r, k.g, k.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); return g; };
  const L = [box(6, 24, 2.2, 0, 0, -0.4, 0xd9d6cc), box(6.1, 24.1, 0.5, 0, 0, 0.4, 0x7a2f26), box(4.4, 13, 2.6, 0, -2, 1.8, 0xe4e1d8), box(4.5, 12, 1, 0, -2, 2.8, 0x2b3840), box(4.8, 14, 0.25, 0, -2, 4.4, 0xc9c5ba), box(0.2, 0.2, 5, 0, -8, 4.4, 0x9a9a96), box(0.1, 3, 1.8, 0, -9.6, 7.4, 0xb23a2c)];
  const n = L.reduce((a, g) => a + g.attributes.position.count, 0), out = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'color']) { const A = new Float32Array(n * 3); let o = 0; for (const g of L) { A.set(g.attributes[k].array, o); o += g.attributes[k].array.length; } out.setAttribute(k, new THREE.BufferAttribute(A, 3)); } return out;
}

// ---------------------------------------------------------------------------------------------- the race
export class AirRace extends Race {
  constructor(g, course) { super(g.terrain, g.view.scene, { g, course }, 0, { record: false, key: KEY }); this.air = true; this.g = g; this.course = course; this.store = raceStore()[course.id] || {}; this.best = this.store.best || null; this.rivals = []; this.dress(); this.reset(); }
  layout({ g, course }) {
    const L = g.view.landmarks, F = L.info.frame, T = g.terrain, bridges = [], low = (p) => Math.max(0, T.height(p.x, p.y));
    // the middle of the water: the points of the course are moved onto it, and the river's own bends come between them
    const R = (L.city.waters || []).map((w) => new Line(w.pts.map((q) => { const [x, y] = F.toLocal(q[0], q[1]); return V(x, y, 0); }), 40)), snap = (v) => { let b = null; for (const l of R) { const s = l.near(v, 0, l.length), p = l.at(s).p, d = Math.hypot(p.x - v.x, p.y - v.y); if (d < 260 && (!b || d < b.d)) b = { l, s, p, d }; } return b; };
    const P = course.path.map((q) => { if (typeof q !== 'string') { const [x, y] = F.toLocal(q[0], q[1]), v = V(x, y, 0), b = q[2] ? null : snap(v); if (!b) return v; const o = V(b.p.x, b.p.y, 0); o.on = b; return o; } const i = L.items.find((k) => k.kind === q); if (!i) return null; const v = V(i.x, i.y, 0); bridges.push({ v, i }); return v; });
    const ends = [P[1], P[P.length - 2]], cut = course.cut ? P[course.cut] : null, fill = (L0) => { const o = []; L0.forEach((p, i) => { const q = L0[i - 1]; if (q && q.on && p.on && q.on.l === p.on.l) { const d = p.on.s - q.on.s, n = Math.floor(Math.abs(d) / 330); for (let k = 1; k < n; k++) o.push(p.on.l.at(q.on.s + d * k / n).p); } o.push(p); }); return o; }, road = this.road = new Line(fill(P.filter(Boolean)), 20, 90), a = road.near(ends[0], 0, road.length), b = road.near(ends[1], 0, road.length), out = [];
    for (const k of bridges) { const s = road.near(k.v, a, b); out.push({ k: 'bridge', s, item: k.i }); }
    out.push({ k: 'gate', s: a, start: true }, { k: 'gate', s: b, turn: true }); let n = 0, side = 1; const N = Math.round((b - a) / STEP);
    for (let i = 1; i < N; i++) { const s = a + (b - a) * i / N; if (out.some((o) => Math.abs(o.s - s) < 420)) continue; if (n++ % 3 === 2 || len(road.bend(s)) > 1 / 2100) out.push({ k: 'gate', s }); else { out.push({ k: 'slalom', s, side }); side = -side; } }
    out.sort((x, y) => x.s - y.s); this.spots = out;
    for (const o of out) { const q = road.at(o.s); o.p = q.p; o.t = norm(V(q.t.x, q.t.y, 0)); o.r = V(o.t.y, -o.t.x, 0); if (o.item) o.p = V(o.item.x, o.item.y, 0); o.z0 = o.item ? Math.min(low(o.p), low(add(o.p, mul(o.t, 90)))) : low(o.p); }
    // one way: where to fly to, and which way
    const ring = (o, d) => { const right = mul(o.r, d), side = o.k === 'slalom' ? o.side * d : 0, gap = o.item ? o.item.z - o.z0 : 0, tower = o.item && o.item.kind === 'towerbridge', top = tower ? o.item.z + 17 : o.item ? (gap < 17 ? o.item.z + 24 : o.z0 + gap * 0.48) : o.z0 + 40, c = add(V(o.p.x, o.p.y, top), mul(right, side * 27)); return { o, k: tower ? 'mon' : o.k, item: o.item, over: !tower && gap > 0 && gap < 17, turn: !!o.turn && d > 0, p: V(o.p.x, o.p.y, 0), n: mul(o.t, d), right, side, z0: o.z0, c }; };
    const go = out.map((o) => ring(o, 1)); let back = [...out].reverse().map((o) => ring(o, -1));
    if (course.finish) { const i = L.items.find((k) => k.kind === course.finish), sc = road.near(cut, 0, road.length); if (i) { back = back.filter((r) => r.o.s >= sc - 60); const from = back[back.length - 1].p, z = low(V(i.x, i.y, 0)), n = norm(V(i.x - from.x, i.y - from.y, 0)); back.push({ o: null, k: 'mon', item: i, p: V(i.x, i.y, 0), n, right: V(n.y, -n.x, 0), side: 0, z0: z, c: V(i.x, i.y, z + 26) }); } }
    const all = [...go, ...back]; all[0].start = true; all[all.length - 1].end = true;
    // the line the others fly: along the gates, a wide turn at the far end, on and up after the finish
    const Q = [], mark = []; const put = (v, r = null) => { if (r) mark.push([v, r]); Q.push(v); }, e = go[go.length - 1], f = all[all.length - 1], s0 = road.at(Math.max(0, a - 1500));
    put(V(s0.p.x, s0.p.y, go[0].z0 + 100)); put(add(V(road.at(Math.max(0, a - 700)).p.x, road.at(Math.max(0, a - 700)).p.y, go[0].c.z), V(0, 0, 25))); const flat = (r) => { if (!r.item || r.end) return put(r.side ? add(r.c, mul(r.right, r.side * 15)) : r.c, r); if (r.k === 'mon') put(add(r.c, add(mul(r.n, -480), V(0, 0, 3)))); put(add(r.c, mul(r.n, r.over ? -200 : r.k === 'mon' ? -240 : -360))); put(r.c, r); put(add(r.c, mul(r.n, 190))); }; for (const r of go) flat(r); const tz = (v) => V(v.x, v.y, Math.max(low(v) + 170, e.z0 + 210)); for (const [x, y] of [[760, 90], [1560, 690], [2330, 520], [2480, -110], [1870, -620], [930, -240]]) put(tz(add(e.c, add(mul(e.n, x), mul(e.right, y))))); for (const r of back) { if (r.end && r.item) { put(add(r.c, add(mul(r.n, -340), V(0, 0, 7)))); put(add(r.c, mul(r.n, -130))); } flat(r); }
    put(add(f.c, add(mul(f.n, 1200), V(0, 0, 160)))); put(add(f.c, add(mul(f.n, 4200), V(0, 0, 900)))); put(add(f.c, add(mul(f.n, 9000), V(0, 0, 2200)))); const line = this.line = new Line(Q, 25, 130);
    for (let k = 0, s = 0; k < mark.length; k++) { const back1 = k === go.length; s = line.near(mark[k][0], back1 ? s + 2600 : s + (k ? 40 : 0), Math.min(line.length, s + (back1 ? 9000 : 2600))); mark[k][1].ls = s; }
    // how fast a jet can take it: seconds of a unit run at every step of the line
    this.pace = [0]; for (let i = 1; i < line.p.length; i++) { const k = len(line.bend(line.s[i])), v = clamp(Math.sqrt(62 / Math.max(k, 1e-5)), 190, 330); this.pace.push(this.pace[i - 1] + line.gap / v); }
    this.run = all[all.length - 1].ls - all[0].ls; return all;
  }
  // -------------------------------------------------------------------------------------------- pylons, boats, the light that shows the way
  dress() {
    for (const r of this.rings) if (r.mesh) this.group.remove(r.mesh); this.group.clear(); const G = this.group, geo = pylonGeo(), flo = new THREE.CylinderGeometry(9, 9.6, 2, 20).rotateX(Math.PI / 2), own = this.own = [geo, flo]; this.falls = [];
    const M = {}; for (const k of ['gate', 'start', 'slalom']) { const map = cloth(k); M[k] = new THREE.MeshLambertMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0 }); own.push(map, M[k]); } this.cloths = Object.values(M); const fm = new THREE.MeshLambertMaterial({ color: 0x33383c }); own.push(fm);
    for (const o of this.spots) { if (o.k === 'bridge') continue; o.py = []; for (const x of o.k === 'gate' ? [-W / 2, W / 2] : [0]) { const at = add(V(o.p.x, o.p.y, o.z0), mul(o.r, x)), m = new THREE.Mesh(geo, M[o.start ? 'start' : o.k]), b = new THREE.Mesh(flo, fm); m.position.copy(at).add(V(0, 0, 0.8)); b.position.copy(at); m.castShadow = true; m.userData.x = x; G.add(m, b); o.py.push(m); } }
    for (const o of this.spots) if (o.start) for (const d of [1, -1]) { const map = banner(d > 0 ? `${this.course.cup.toUpperCase()} · RAJT` : `${this.course.cup.toUpperCase()} · CÉL`), g = new THREE.PlaneGeometry(W - 6, 7.5), m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0 })); own.push(map, g, m.material); this.cloths.push(m.material); this.face(m, mul(o.t, -d)); m.position.set(o.p.x, o.p.y, o.z0 + TALL + 1); m.position.addScaledVector(o.t, -d * 0.2); G.add(m); }
    // people watching from boats along both sides
    const spots = []; for (const o of this.spots) for (const [x, y] of [[-118, -60], [-124, 40], [118, -20], [126, 85]]) { const v = add(o.p, add(mul(o.r, x), mul(o.t, y))), h = this.terrain.height(v.x, v.y); if (h < o.z0 + 2.5 && o.k !== 'bridge') spots.push([v, o]); }
    if (spots.length) { const g = boatGeo(), mat = new THREE.MeshLambertMaterial({ vertexColors: true }), B = new THREE.InstancedMesh(g, mat, spots.length), m4 = new THREE.Matrix4(); own.push(g, mat); spots.forEach(([v, o], i) => { const a = Math.atan2(-o.t.x, o.t.y) + (((i * 37) % 7) - 3) * 0.09; m4.makeRotationZ(a).setPosition(v.x, v.y, Math.max(o.z0, this.terrain.height(v.x, v.y)) + 0.5); B.setMatrixAt(i, m4); }); B.frustumCulled = false; G.add(B); this.boats = B; }
    const c = document.createElement('canvas'); c.width = 4; c.height = 64; const x = c.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, '#000'); gr.addColorStop(0.35, '#5a5a5a'); gr.addColorStop(1, '#fff'); x.fillStyle = gr; x.fillRect(0, 0, 4, 64); const am = new THREE.CanvasTexture(c), pg = new THREE.PlaneGeometry(1, 1); own.push(am, pg);
    this.veils = [[0x7fe39a, 0.3], [0xe8c25a, 0.16]].map(([color, opacity]) => { const mat = new THREE.MeshBasicMaterial({ color, alphaMap: am, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, fog: false }), m = new THREE.Mesh(pg, mat); own.push(mat); G.add(m); return m; });
  }
  // a plane stood up across n
  face(m, n) { const r = V(n.y, -n.x, 0), M4 = new THREE.Matrix4().makeBasis(r, V(0, 0, 1), mul(n, -1)); m.quaternion.setFromRotationMatrix(M4); }
  paint() {
    if (!this.veils) return; this.veils.forEach((m, k) => { const r = this.rings[this.next + k]; m.visible = !!r && !this.finished; if (!r) return; const br = r.item, w = r.k === 'gate' ? W - 12 : r.k === 'slalom' ? 46 : br.kind === 'towerbridge' ? 54 : r.k === 'mon' ? 44 : Math.min(120, HALF[br.kind] * 1.2), lift = br && br.kind === 'towerbridge' ? br.z + 3 - r.z0 : r.over ? br.z + 9 - r.z0 : 0, h = br ? (lift ? 30 : r.k === 'mon' ? 40 : Math.max(6, br.z - r.z0 - 3)) : TALL - 4; m.scale.set(w, h, 1); this.face(m, r.n); m.position.set(r.c.x, r.c.y, r.z0 + lift + h / 2 + 1); });
  }
  reset() { super.reset(); this.raw = 0; this.plus = 0; this.under = 0; this.splits = []; this.track = []; this.trackT = 0; this.ps = 0; this.note = null; this.medal = 0; this.place = 1; for (const q of this.rivals || []) q.done = null; this.sum = null; }
  // -------------------------------------------------------------------------------------------- the clock and the gates
  update(dt, ac, prev) {
    this.time0 = this.time; if (this.finished) return null; if (this.running) { this.time += dt; this.raw += dt; this.trackT -= dt; if (this.trackT <= 0 && this.track.length < 7 * 5 * 300) { this.trackT += 0.2; const o = this.rings[0].p, q = ac.quat; this.track.push(Math.round((ac.pos.x - o.x) * 10), Math.round((ac.pos.y - o.y) * 10), Math.round(ac.pos.z * 10), Math.round(q.x * 1000), Math.round(q.y * 1000), Math.round(q.z * 1000), Math.round(q.w * 1000)); } }
    const r = this.rings[this.next], lo = this.next ? this.rings[this.next - 1].ls : 0; this.ps = clamp(this.line.near(ac.pos, Math.max(lo, this.ps - 60), Math.min(r.ls, Math.max(lo, this.ps) + 500)), lo, r.ls);
    const s0 = dot(sub(prev, r.p), r.n), s1 = dot(sub(ac.pos, r.p), r.n); if (!(s0 < 0 && s1 >= 0)) return null;
    const hit = add(prev, mul(sub(ac.pos, prev), s0 / (s0 - s1))), a = dot(sub(hit, r.p), r.right), z = hit.z - r.z0; if (Math.abs(a) > 2200 || z > 2500) return null; this.judge(r, a, z, hit.z, (ac.spec.span || 10) / 2); this.next++; this.running = true; this.splits.push(Math.round(this.time * 100) / 100);
    if (this.next >= this.rings.length) { this.finished = true; this.end(ac); this.paint(); return 'finish'; } this.paint(); return 'ring';
  }
  judge(r, a, z, abs, wing) {
    this.off = Math.round(a);
    const N = this.note = { r, d: 0, text: '', bad: false }, add2 = (s) => { this.time = Math.max(0, this.time + s); this.plus += s; N.d += s; };
    if (r.item) { const k = r.item.kind, ok = k === 'towerbridge' ? Math.abs(a) < 30 && abs > r.item.z && abs < r.item.z + 34 : Math.abs(a) < HALF[k] && (r.k === 'mon' ? z > 2 && z < 50 : abs < r.item.z - 1); if (ok) { this.under++; add2(-BONUS); N.text = k === 'towerbridge' ? 'ÁT A TOWER BRIDGE-EN!' : `${UNDER[k]} ALATT!`; N.gold = true; } return; }
    const py = r.o.py || []; for (const m of py) { const x = m.userData.x * (dot(r.right, r.o.r) > 0 ? 1 : -1); if (Math.abs(a - x) < wing + 2.5 && z < TALL + 1) { this.falls.push({ m, t: 0 }); add2(COST); N.text = 'PILONT ÉRTÉL!'; N.bad = N.hit = true; return; } }
    if (z > HIGH) { add2(COST); N.text = 'TÚL MAGASAN!'; N.bad = true; } else if (r.k === 'gate' ? Math.abs(a) > W / 2 : a * r.side < 0 || Math.abs(a) > 170) { add2(COST); N.text = r.k === 'gate' ? 'A KAPU MELLETT!' : 'ROSSZ OLDALON!'; N.bad = true; }
  }
  // easy controls: brushing a bridge or a house costs seconds
  bump(what) { const t = this.g.world.time; if (this.finished || t - (this.bumped ?? -9) < 2.5) return; this.bumped = t; if (this.running) { this.time += COST; this.plus += COST; } this.g.hud.popup(`${what === 'épület' ? 'HÁZNAK' : 'A HÍDNAK'} ÜTKÖZTÉL! +${COST} s`, 'rgba(255,96,70,0.95)'); this.g.sounds.play('hit', 0.5); this.g.cam.kick = Math.max(this.g.cam.kick || 0, 0.9); }
  // seconds of a medal on this course
  medalTime(k) { return this.run / MEDALS[k][2]; }
  end(ac) {
    this.medal = MEDALS.findIndex((_, k) => this.time <= this.medalTime(k)); this.record = !this.best || this.time < this.best; const all = raceStore(), was = all[this.course.id] || {}, old = was.medal ?? -1; this.kp = 0; if (this.medal >= 0) for (let k = MEDALS.length - 1; k >= this.medal; k--) if (old < 0 || k < old) this.kp += MEDALS[k][3];
    const s = { ...was, ...(this.record ? { best: Math.round(this.time * 100) / 100, splits: this.splits, track: this.track, jet: ac.spec.short } : {}), ...(this.medal >= 0 ? { medal: old < 0 ? this.medal : Math.min(old, this.medal) } : {}) }; this.old = this.best; if (this.record) this.best = s.best; all[this.course.id] = s; this.store = s; try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) { /* private mode */ }
    this.place = 1 + this.rivals.filter((q) => q.T <= this.time).length;
  }
  get target() { return this.finished ? null : this.rings[this.next]; }
  // -------------------------------------------------------------------------------------------- the others in the air
  // three aces to the times of the medals, your best run as a ghost (own: false in a room)
  field(own = true) {
    const g = this.g, w = g.world; if (own && !this.rivals.length) MEDALS.forEach((m, k) => {
      const ace = [RIVAL, ACES.find((a) => a.id === 'baron'), ACES.find((a) => a.id === 'wolf')][k], spec = AIRCRAFT[['su57', 'su35', 'mig29'][k]], ac = new Aircraft(spec, ace.name, 'blue', V(0, 0, -5000), 0, 0, { livery: 'viper', missiles: missilesFor(spec, true) });
      makeAce(ac, ace); ac.ghost = true; ac.tag = ace.name.toUpperCase(); ac.takeDamage = () => {}; ac.kill = () => {}; ac.crash = () => {}; ac.pilot = { think() {}, fly: (dt) => this.lead(q, dt) }; const q = { ac, ace, k, T: this.medalTime(k), lane: [-10, 10, 0][k], s: null, done: null }; this.rivals.push(q);
    });
    for (const q of this.rivals) { q.s = null; q.done = null; if (!w.aircraft.includes(q.ac)) w.addAircraft(q.ac); }
    const S = this.store; this.shade = !this.off && S.track && S.track.length > 70 ? { t: S.track, mesh: this.shade ? this.shade.mesh : null } : this.shade; if (this.shade && this.shade.mesh) this.shade.mesh.visible = false;
  }
  tOf(s) { const x = clamp(s / this.line.gap, 0, this.pace.length - 1.001), i = Math.floor(x); return this.pace[i] + (this.pace[i + 1] - this.pace[i]) * (x - i); }
  sOf(t) { let a = 0, b = this.pace.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (this.pace[m] <= t) a = m; else b = m; } return (a + (t - this.pace[a]) / Math.max(1e-6, this.pace[b] - this.pace[a])) * this.line.gap; }
  // one of them moved along the line: before the start beside you, then to his own time
  lead(q, dt) {
    const p = this.g.player, L = this.line, a = this.rings[0].ls, b = this.rings[this.rings.length - 1].ls; if (!p) return; let s; const ta = this.tOf(a), tb = this.tOf(b);
    if (!this.running) { const d = dot(sub(p.pos, this.rings[0].p), this.rings[0].n); s = Math.max(5, a + d + [70, 30, -40][q.k]); } else { s = this.sOf(ta + (this.raw + [0.3, 0.13, -0.17][q.k]) * (tb - ta) / q.T); if (s >= b && q.done === null) q.done = q.T; }
    if (q.s === null || Math.abs(s - q.s) > 1500) q.s = s; else q.s += clamp(s - q.s, -20 * dt, 520 * dt); const at = L.at(q.s), v = this.running ? clamp((q.s - (q.ls ?? q.s)) / Math.max(dt, 1e-3), 0, 420) : len(p.vel); q.ls = q.s; q.v = (q.v ?? v) + (v - (q.v ?? v)) * Math.min(1, dt * 3);
    const K = L.bend(q.s), up = norm(add(V(0, 0, 9.81), mul(K, q.v * q.v))), r = norm(V(at.t.y, -at.t.x, 0)), k = Math.min(1, dt * 5), fm = q.ac.fm; q.up = q.up ? norm(q.up.lerp(up, k)) : up; const wob = Math.sin(this.g.world.time * 0.9 + q.k * 2) * 1.6, pos = add(at.p, add(mul(r, q.lane), V(0, 0, [2, 5, 9][q.k] + wob)));
    fm.pos.copy(pos); fm.vel.copy(mul(at.t, q.v)); fm.quat.copy(qlook(at.t, q.up)); fm.gLoad = len(add(V(0, 0, 9.81), mul(K, q.v * q.v))) / 9.81; fm.onGround = false; fm.gearDown = false; fm.gearPos = 0; fm.engine = 1.05; q.ac.controls.throttle = 1.05; const lead = q.up.x * r.x + q.up.y * r.y; q.ac.controls.roll = clamp((up.x * r.x + up.y * r.y - lead) * 2, -1, 1); q.ac.controls.pitch = clamp((fm.gLoad - 1) / 9, 0, 1);
  }
  // where you begin: on the line, a little before the start, already going down to it
  startPose(back = 1350) { const a = this.line.at(Math.max(20, this.rings[0].ls - back)); return { pos: a.p.clone(), heading: Math.atan2(a.t.x, a.t.y) * 180 / Math.PI }; }
  // each frame: the lights of the cloth, a pylon that was hit falls together and fills again, the ghost
  tick(dt, night) {
    if (night !== this.lit) { this.lit = night; for (const m of this.cloths) m.emissiveIntensity = night ? 0.42 : 0; } for (const f of this.falls) { f.t += dt; const t = f.t, k = t < 0.7 ? 1 - 0.78 * (t / 0.7) ** 0.6 : t < 5 ? 0.22 : Math.min(1, 0.22 + (t - 5) * 0.4); f.m.scale.set(1 + (1 - k) * 0.35, 1 + (1 - k) * 0.35, k); f.m.rotation.x = Math.sin(t * 9) * 0.16 * Math.exp(-t * 0.8) + (1 - k) * 0.12; } this.falls = this.falls.filter((f) => f.t < 7 || ((f.m.scale.set(1, 1, 1), f.m.rotation.x = 0), false));
    const t = performance.now() / 1000; if (this.veils) this.veils[0].material.opacity = 0.25 + 0.07 * Math.sin(t * 5); this.haunt(); this.stand();
  }
  stand() { if (this.finished || !this.rivals.length) return; const me = this.running ? this.ps : this.rings[0].ls; this.place = 1 + this.rivals.filter((q) => q.s !== null && q.s > me + 5).length; }
  // the ghost: your jet's shape, see-through, where you were at this second of the best run
  haunt() {
    const S = this.shade; if (!S || !this.g.player) return; if (!S.mesh) { const v = this.g.view.visuals.get(this.g.player); if (!v) return; const G = S.mesh = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: 0x9cc7df, transparent: true, opacity: 0.2, depthWrite: false }), inv = new THREE.Matrix4(); this.own.push(mat); v.root.updateMatrixWorld(true); inv.copy(v.root.matrixWorld).invert(); v.outside.traverse((o) => { if (!o.isMesh || !o.visible || (o.material && o.material.transparent)) return; const m = new THREE.Mesh(o.geometry, mat); m.matrixAutoUpdate = false; m.matrix.multiplyMatrices(inv, o.matrixWorld); G.add(m); }); G.visible = false; this.group.add(G); }
    const n = S.t.length / 7, x = this.raw / 0.2, i = Math.floor(x), f = x - i, on = this.running && !this.finished && i + 1 < n; S.mesh.visible = on; if (!on) return; const o = this.rings[0].p, A = S.t.slice(i * 7, i * 7 + 14); S.mesh.position.set(o.x + (A[0] + (A[7] - A[0]) * f) / 10, o.y + (A[1] + (A[8] - A[1]) * f) / 10, (A[2] + (A[9] - A[2]) * f) / 10);
    S.mesh.quaternion.set(A[3], A[4], A[5], A[6]).normalize().slerp(new THREE.Quaternion(A[10], A[11], A[12], A[13]).normalize(), f); S.mesh.visible = S.mesh.position.distanceTo(this.g.player.pos) > 25;
  }
  // easy controls: the jet is drawn gently towards the course (never against a clear wish to fly elsewhere) and kept off the water
  help(pilot, w = 0.7, dt = 1 / 60) {
    const r = this.target; pilot.rail = null; if (!r) return; const p = this.g.player; if (this.next && this.rings[this.next - 1].turn && this.ps < r.ls - 1300 && w < 1) { pilot.aim = this.dry(pilot.aim); return; }          // (how to turn round is up to him)
    const L = this.line, v = Math.max(120, p.speed), s = this.running ? this.ps : Math.max(0, this.rings[0].ls + dot(sub(p.pos, this.rings[0].p), this.rings[0].n)), at = L.at(s + v * 0.5), t = at.t, wide = Math.abs((p.pos.x - at.p.x) * t.y - (p.pos.y - at.p.y) * t.x), up = Math.min(75, Math.max(0, wide - 95) * 0.6); at.p.z += up; const          // (beside the river stand houses)
      e = sub(add(p.pos, add(mul(p.vel, 0.5), mul(p.fm.accel, 0.1))), at.p), u = sub(p.vel, mul(t, dot(p.vel, t))), a = Math.acos(clamp(dot(norm(L.at(s + v * 1.2).p.sub(p.pos)), pilot.aim), -1, 1));
    // back to the line: the bend itself, the distance, the drift, what stays; near a bridge without banking much
    const I = this.sum || (this.sum = V(0, 0, 0)), acc = add(mul(e, -0.85), mul(u, -1.65)), q = this.rings.find((k) => k.k === 'bridge' && !k.over && s > k.ls - 330 && s < k.ls + 40), top = q ? 18 : 26; if (len(e) < 45) I.addScaledVector(e, dt).clampLength(0, 30); else I.multiplyScalar(0.97); acc.addScaledVector(I, -0.4);
    const f = Math.hypot(acc.x, acc.y); if (f > top) { acc.x *= top / f; acc.y *= top / f; } acc.add(mul(L.bend(s + v * 0.45), v * v)); acc.z = clamp(acc.z, -8, 60); if (a < 0.8 || w >= 1) pilot.rail = { acc, w: w >= 1 ? 1 : w * clamp((0.8 - a) * 4, 0, 1) }; else pilot.aim = this.dry(pilot.aim); pilot.pitch = null; pilot.roll = null;
  }
  // not into the water: the nose goes up in time
  dry(aim) {
    const p = this.g.player, n = this.line.at(this.ps).p, far = this.running && Math.hypot(p.pos.x - n.x, p.pos.y - n.y) > 160 ? 85 : 12; let low = 1e9; const H = this.g.view.landmarks && this.g.view.landmarks.houses; for (const t of [0.4, 1, 1.7, 2.6, 3.6]) { const x = p.pos.x + p.vel.x * t, y = p.pos.y + p.vel.y * t, z = p.pos.z + p.vel.z * t, h = H ? H.at(x, y) : 0; if (t < 3) low = Math.min(low, z - Math.max(0, this.terrain.height(x, y)) - far); if (h > 0) low = Math.min(low, z - h - 30); }
    return low < 0 ? norm(V(aim.x, aim.y, Math.max(aim.z, 0) + clamp(-low * 0.022, 0.02, 0.7))) : aim;
  }
  // -------------------------------------------------------------------------------------------- what the game shows
  label() { const r = this.target; return !r ? null : r.k === 'gate' ? (r.end ? 'CÉL' : r.start ? 'RAJT' : 'KAPU') : r.k === 'slalom' ? (r.side > 0 ? 'JOBBRÓL ▶' : '◀ BALRÓL') : r.item.kind === 'towerbridge' ? 'A TORNYOK KÖZÖTT −2 s' : r.k === 'mon' ? 'CÉL: ALATTA!' : r.over ? 'KAPU: A HÍDNÁL' : `${UNDER[r.item.kind]} ALATT −${BONUS} s`; }
  // the clock, the place, the course as a bar with everybody on it, speed and height; the names over the others
  board(h, p, cam) {
    const u = h.u, g = h.g, cx = h.w / 2, F = 'Oswald, Impact, sans-serif', k = h.touchLayout ? 0.8 : 1, top = 34 * u; for (const q of this.rivals) { const c = h.project(cam, add(q.ac.pos, V(0, 0, 5))), d = len(sub(q.ac.pos, p.pos)); if (c && d > 25 && d < 6000) h.text(`${MEDALS[q.k][1]} ${q.ace.name}`, c[0], c[1] - 14 * u, 'rgba(240,238,230,.85)', 11 * u + 3, 'center'); }
    for (const [, o] of this.g.net && this.g.net.humans ? this.g.net.humans : []) { const c = h.project(cam, add(o.pos, V(0, 0, 5))); if (c && o.alive) h.text(o.tag || o.name, c[0], c[1] - 14 * u, 'rgba(150,220,255,.95)', 11 * u + 3, 'center'); }
    h.text(fmtTime(this.time), cx, top + 8 * u, '#f4f1e8', (52 * u + 6) * k, 'center', F); if (this.rivals.length) { h.text(`${this.place}.`, cx - 170 * u * k - 30, top + 8 * u, this.place === 1 ? '#ffce54' : '#f4f1e8', (44 * u + 6) * k, 'center', F); h.text('HELY', cx - 170 * u * k - 30, top + 41 * u, 'rgba(240,238,230,.7)', 10 * u + 3, 'center', F); }
    const S = this.store.splits, d = S && this.next && this.splits.length ? this.splits[this.next - 1] - S[this.next - 1] : null; if (this.plus) h.text(`${this.plus > 0 ? '+' : '−'}${Math.abs(this.plus)} s`, cx + 170 * u * k + 30, top + 2 * u, this.plus > 0 ? '#ff7a5c' : '#8fe89f', (24 * u + 5) * k, 'center', F); if (d !== null && Number.isFinite(d)) h.text(`${d <= 0 ? '−' : '+'}${Math.abs(d).toFixed(1)} s a rekordodhoz`, cx, top + 92 * u, d <= 0 ? '#8fe89f' : '#ffb070', 12 * u + 3, 'center');
    // the course
    const w = Math.min(560 * u + 60, h.w * (h.touchLayout ? 0.27 : 0.5)), x0 = cx - w / 2, y = top + 68 * u, a = this.rings[0].ls, b = this.rings[this.rings.length - 1].ls, X = (s) => x0 + w * clamp((s - a) / (b - a), 0, 1); g.fillStyle = 'rgba(8,12,16,.5)'; g.fillRect(x0 - 8 * u, y - 7 * u, w + 16 * u, 14 * u); g.fillStyle = 'rgba(240,238,230,.28)'; g.fillRect(x0, y - 1.2 * u, w, 2.4 * u); g.fillStyle = 'rgba(143,232,159,.8)'; g.fillRect(x0, y - 1.6 * u, X(this.next ? this.ps : a) - x0, 3.2 * u);
    this.rings.forEach((r, i) => { g.fillStyle = r.item ? '#ffce54' : i < this.next ? '#8fe89f' : 'rgba(240,238,230,.75)'; const q = r.item ? 3.4 : 2; g.fillRect(X(r.ls) - q * u / 2, y - 5 * u, q * u, 10 * u); });
    for (const q of this.rivals) if (q.s !== null) { g.fillStyle = ['#ffce54', '#cfd6da', '#c98a52'][q.k]; g.beginPath(); g.arc(X(q.s), y, 4.6 * u + 1, 0, 7); g.fill(); } g.fillStyle = '#ffffff'; g.beginPath(); const x = X(this.next ? this.ps : a); g.moveTo(x, y - 5 * u); g.lineTo(x - 6 * u - 1, y - 16 * u - 2); g.lineTo(x + 6 * u + 1, y - 16 * u - 2); g.fill();
    if (h.touchLayout) return; h.text(`${Math.round(p.speed * 3.6)}`, 40 * u, h.h - 74 * u, '#f4f1e8', 46 * u + 6, 'left', F); h.text('km/h', 40 * u, h.h - 36 * u, 'rgba(240,238,230,.6)', 13 * u + 3, 'left', F); const m = Math.round(p.pos.z - Math.max(0, this.terrain.height(p.pos.x, p.pos.y))); h.text(`${m}`, 210 * u + 20, h.h - 74 * u, m < 12 ? '#ff7a5c' : '#f4f1e8', 46 * u + 6, 'left', F); h.text('m a víz felett', 210 * u + 20, h.h - 36 * u, 'rgba(240,238,230,.6)', 13 * u + 3, 'left', F);
    MEDALS.forEach((q, i) => { const t = this.medalTime(i), gone = this.time > t; h.text(`${q[1]} ${fmtTime(t)}`, h.w - 30 * u, h.h - (110 - i * 30) * u, gone ? 'rgba(240,238,230,.28)' : 'rgba(240,238,230,.95)', 17 * u + 4, 'right', F); });
  }
  text() { const n = this.rings.length; return `${this.course.cup.toUpperCase()} · ${Math.min(this.next, n)}/${n} · ${fmtTime(this.time)}${this.plus ? ` (${this.plus > 0 ? '+' : '−'}${Math.abs(this.plus)} s)` : ''}${this.rivals.length ? ` · ${this.place}. hely` : ''} · rekord ${fmtTime(this.best)}`; }
  shown(ev) {
    const g = this.g, N = this.note; if (ev === 'ring' || ev === 'finish') {
      const b = this.store.splits && !(ev === 'finish' && this.record) ? this.store.splits[this.next - 1] : null, diff = b != null && this.splits.length ? this.splits[this.splits.length - 1] - b : null, gap = diff === null ? '' : `  ${diff <= 0 ? '−' : '+'}${Math.abs(diff).toFixed(2)}`;
      if (N.bad) { g.hud.popup(`${N.text} +${N.d} s`, 'rgba(255,96,70,0.95)'); g.sounds.play(N.hit ? 'hit' : 'splash', 0.5); if (N.hit) g.cam.kick = Math.max(g.cam.kick || 0, 0.7); } else if (N.gold) { g.hud.popup(`${N.text} ${N.d} s`.replace('-', '−'), 'rgba(255,206,84,0.98)'); g.sounds.play('medal', 0.5); g.addScore(60); } else { g.hud.popup(N.r.start && !N.r.end && this.next === 1 ? 'RAJT!' : `KAPU ${this.next}/${this.rings.length}${gap}`, diff !== null && diff > 0 ? 'rgba(255,170,90,0.95)' : 'rgba(140,240,160,0.95)'); g.sounds.play('splash', 0.35); g.addScore(20); }
      if (N.r.turn) g.hud.message('FORDULJ VISSZA! A leggyorsabb: húzd fel, és borulj át a hátadon', 'good', 5, 'race');
    }
    if (ev !== 'finish') return; const st = g.state, m = this.medal, gold = this.medalTime(Math.max(0, m - 1)); g.addScore(300 + (m >= 0 ? (3 - m) * 200 : 0)); if (this.kp && g.research) g.research.add(this.kp);
    st.banner = `CÉL!  ${fmtTime(this.time)}${m >= 0 ? `  ${MEDALS[m][1]} ${MEDALS[m][0]}` : ''}`; st.subBanner = `${this.rivals.length ? `${this.place}. hely · ` : ''}${this.under ? `${this.under}× híd alatt −${this.under * BONUS} s · ` : ''}${this.record ? (this.old ? `ÚJ REKORD (−${(this.old - this.time).toFixed(1)} s)! · ` : 'első időd! · ') : `rekord: ${fmtTime(this.best)} · `}${m === 0 ? '' : `${m < 0 ? 'bronzhoz' : m === 1 ? 'aranyhoz' : 'ezüsthöz'} ${fmtTime(m < 0 ? this.medalTime(2) : gold)} kell · `}${this.kp ? `+${this.kp} KP · ` : ''}${g.touchOn() ? 'Koppints' : 'Enter'}: újra`;
    g.sounds.play('medal', 0.7); g.career.save();
  }
  dispose() { super.dispose(); for (const o of this.own || []) o.dispose(); for (const q of this.rivals) { q.ac.alive = false; if (this.g.world) this.g.world.aircraft = this.g.world.aircraft.filter((a) => a !== q.ac); } this.rivals = []; if (this.boats) this.boats.dispose(); }
}
