// The ordinary town round the landmarks: thousands of blocks of houses (modules made in Blender: tools/blender/city_houses.py),
// set out in quarters with their own street directions, off the water, the hillsides, the airfield and the famous buildings.
//   new Houses(scene, terrain, info, city, items, ground, pack)   items: the landmarks standing there, ground: the canvas of the land
//   update(camera, quality, night, t, units)   which blocks are drawn and how finely (an instanced mesh per module)
//   bomb(x, y, r) -> { x, y, z } a block falls into ruins; heal() all stand again; at(x, y) -> height of the houses there (m), 0 if none
import { cityMaterial } from './citypack.js';

const PI = Math.PI, BW = 112, BD = 90, SW = 52, SD = 42;
// rings from the middle outwards: [radius, { module family: weight }]
const TOWN = {
  budapest: { rings: [[2700, { bp: 14, ch: 0.25, pk: 0.4, of: 0.14 }], [4300, { bp: 8, of: 0.9, pn: 2, pk: 0.7, ch: 0.08 }], [7600, { pn: 4, vl: 6, pk: 1.2, of: 0.5 }]] },
  warsaw: { rings: [[1700, { bp: 6, of: 2.4, pn: 1.6, tw: 0.35, pk: 0.5 }], [4000, { pn: 5, bp: 3.4, of: 1.5, pk: 1.1, ch: 0.12 }], [8000, { pn: 4.5, vl: 5, pk: 1.8 }]] },
  paris: { rings: [[5400, { pa: 14, ch: 0.2, pk: 0.4 }], [8600, { pa: 6, pn: 1.6, of: 1.6, pk: 0.5 }]], fit: ['sm6', 'sm6', 'sm5', 'sm4'] },
  london: { rings: [[2700, { lc: 10, of: 2, ch: 0.3, pk: 0.5 }], [8200, { lo: 10, lc: 2, pk: 1, of: 0.5, ch: 0.12 }]], fit: ['sm5', 'sm0', 'sm2', 'sm4'] },
  newyork: { rings: [[11500, { ny: 14, pk: 0.25, of: 0.8 }]], ang: 29, low: 1, fit: ['sm5', 'sm5', 'sm1', 'sm4'] },
  sf: { rings: [[1400, { ny: 5, of: 2.4 }], [8000, { as2: 5, ny3: 2, lo: 1.5, pk: 0.5 }]], ang: -9, steep: 0.24, fit: ['sm5', 'sm1', 'sm4', 'sm3'] },
  dubai: { rings: [[9500, { sa: 6, vl: 1.6, of: 1.1, tw: 0.25 }]], fill: 0.72, fit: ['sm5', 'sm1', 'sm5'] },
  rio: { rings: [[8000, { sa3: 5, sa0: 3, as1: 2, of: 1, pk: 0.4 }]], steep: 0.14, fit: ['sm5', 'sm1', 'sm4'] },
  giza: { rings: [[7500, { sa: 10, pk: 0.15 }]], keep: (x, y) => x > 900 + 0.25 * Math.abs(y), fit: ['sm5'] },
  taipei: { rings: [[7600, { as: 12, of: 1.5, pk: 0.5, pn: 0.5 }]], fit: ['sm5', 'sm1', 'sm1', 'sm4'] },
  tokyo: { rings: [[11500, { as: 14, of: 2, pk: 0.35, tw: 0.1 }]], fit: ['sm5', 'sm1', 'sm1', 'sm4'] },
};
// the great parks: lat, lon, yaw of the long side, width, length (m)
export const PARKS = {
  budapest: [[47.5150, 19.0855, 30, 900, 1000], [47.4760, 19.1010, 130, 700, 1300], [47.4868, 19.0440, -66, 620, 900], [47.5075, 19.0277, 0, 300, 600]], paris: [[48.8603, 2.2982, 46, 250, 820], [48.8556, 2.2986, 135, 260, 820], [48.8635, 2.3275, 117, 300, 960], [48.8462, 2.3372, 20, 520, 620], [48.8440, 2.3596, 120, 260, 700], [48.8809, 2.3828, 0, 420, 560]],
  london: [[51.5073, -0.1680, 95, 950, 2300], [51.5313, -0.1570, -20, 1200, 1500], [51.5025, -0.1348, 80, 300, 900], [51.5046, -0.1440, 60, 300, 700], [51.4790, -0.1570, 90, 700, 1100], [51.5360, -0.0390, -40, 700, 1400]], newyork: [[40.7829, -73.9654, 29, 800, 4050]],
  sf: [[37.7694, -122.4862, 85, 800, 4800], [37.7985, -122.4660, 40, 1700, 2200]], warsaw: [[52.2150, 21.0350, 10, 600, 1200], [52.2405, 21.0060, 100, 260, 520]], taipei: [[25.0300, 121.5355, 0, 420, 620]], tokyo: [[35.6852, 139.7528, 20, 1300, 1700], [35.6852, 139.7100, 90, 600, 1100], [35.6715, 139.6950, 0, 900, 1300], [35.7140, 139.7730, 20, 500, 1100]],
};
const ROOM = { arc: 190, eiffel: 230, heroes: 60, liberty: 900, culture: 90, sphinx: 300, redeemer: 200, stpauls: 40, taipei101: 50, tokyotower: 50 };          // open space round some of them (m)
const NEAR = { low: 160, medium: 620, high: 950, ultra: 1500 }, MID = { low: 480, medium: 2300, high: 3600, ultra: 6000 }, FAR = { low: 2300, medium: 9000, high: 14000, ultra: 20000 }, REACH = { low: 3600, medium: 1e5, high: 1e5, ultra: 1e5 };
const TINT = [[1, 1, 1], [1.05, 1.02, 0.96], [0.94, 0.94, 0.97], [1.04, 0.98, 0.94], [0.9, 0.9, 0.88], [1.07, 1.06, 1.04]];

export class Houses {
  constructor(scene, T, info, city, items, ground, pack) {
    this.T = T; this.pack = pack; this.group = new THREE.Group(); scene.add(this.group); this.scene = scene; this.kinds = Object.keys(pack).filter((k) => !/_[fg]$/.test(k)); this.night = null; this.stamp = -9; this.last = null; this.version = -1;
    this.plan(info, city, items, ground); this.build();
  }
  // ------------------------------------------------------------ where the blocks stand
  plan(info, city, items, ground) {
    const T = this.T, S = TOWN[city.id] || TOWN.budapest, F = info.frame, [cx, cy] = F.toLocal(city.lat, city.lon), R = S.rings[S.rings.length - 1][0], CELL = 8, N = Math.ceil(2 * R / CELL), occ = new Uint8Array(N * N), x0 = cx - R, y0 = cy - R; let s = 77; for (const c of city.id) s = (s * 31 + c.charCodeAt(0)) % 2147483647; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    this.mid = [cx, cy]; this.R = R;
    // a turned rectangle on the map of taken places: read (is it free?) or marked
    const box = (x, y, w, d, c, n, fn) => { const ex = (Math.abs(c) * w + Math.abs(n) * d) / 2, ey = (Math.abs(n) * w + Math.abs(c) * d) / 2, i0 = Math.max(0, Math.floor((x - ex - x0) / CELL)), i1 = Math.min(N - 1, Math.floor((x + ex - x0) / CELL)), j0 = Math.max(0, Math.floor((y - ey - y0) / CELL)), j1 = Math.min(N - 1, Math.floor((y + ey - y0) / CELL)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = x0 + (i + 0.5) * CELL - x, dy = y0 + (j + 0.5) * CELL - y; if (Math.abs(dx * c + dy * n) <= w / 2 && Math.abs(-dx * n + dy * c) <= d / 2 && fn(j * N + i) === false) return false; } return true; };
    const mark = (x, y, w, d, c = 1, n = 0, v = 1) => box(x, y, w, d, c, n, (k) => { occ[k] = v; }), free = (x, y, w, d, c, n, park = false) => box(x, y, w - 7, d - 7, c, n, (k) => (occ[k] === 0 || (park && occ[k] === 2) ? true : false));
    const line = (L, w, v) => { for (let i = 1; i < L.length; i++) { const [ax, ay] = L[i - 1], [bx, by] = L[i], len = Math.hypot(bx - ax, by - ay) || 1; mark((ax + bx) / 2, (ay + by) / 2, len + w * 0.5, w, (bx - ax) / len, (by - ay) / len, v); } };
    const rivers = city.waters.map((r) => ({ L: r.pts.map((q) => F.toLocal(q[0], q[1])), w: r.width })); for (const r of rivers) line(r.L, r.w + 44, 1); for (const I of city.islands || []) line(I.map((q) => F.toLocal(q[0], q[1])), (city.iw || 200) - 50, 2);
    for (const i of items) { const q = i.fine, a = -(i.m ? i.m.rotation.z : 0), c = Math.cos(-a), n = Math.sin(-a); if (i.kind === 'towers') continue; const b = q ? q.box : [-60, -60, 60, 60], k = i.s, ox = (b[0] + b[2]) / 2 * k, oy = (b[1] + b[3]) / 2 * k; mark(i.x + ox * c - oy * n, i.y + ox * n + oy * c, (b[2] - b[0]) * k + (ROOM[i.kind] || 26), (b[3] - b[1]) * k + (ROOM[i.kind] || 26), c, n); }
    for (const [lat, lon, yaw, w, l] of PARKS[city.id] || []) { const [x, y] = F.toLocal(lat, lon), a = -yaw * PI / 180; box(x, y, w, l, Math.cos(a), Math.sin(a), (k) => { if (!occ[k]) occ[k] = 2; }); }
    const A = T.airfield; if (A) mark(A.x, A.y, 2600, 5200);
    // clusters of skyscrapers
    const high = city.items.filter((i) => i[0] === 'towers').map((i) => { const [x, y] = F.toLocal(i[1], i[2]); return { x, y, r: 260 + 620 * ((i[5] && i[5].s) || 1), a: (i[3] || 0) * PI / 180 }; });
    // the colour of the satellite picture: parks, water and fields stay free
    let px = null, W = 0; try { if (ground && info.imagery > 0.6) { W = ground.width; const k = W / (2 * T.half), a = Math.max(0, Math.floor((cx - R + T.half) * k)), b = Math.max(0, Math.floor((T.half - cy - R) * k)), w = Math.min(W - a, Math.ceil(2 * R * k)), h = Math.min(W - b, Math.ceil(2 * R * k)); px = { d: ground.getContext('2d').getImageData(a, b, w, h).data, a, b, w, h, k }; } } catch (e) { px = null; }
    const tone = (x, y) => { if (!px) return 0; let r = 0, g = 0, b = 0, n = 0; for (const [u, v] of [[0, 0], [35, 0], [-35, 0], [0, 30], [0, -30]]) { const i = Math.floor((x + u + T.half) * px.k) - px.a, j = Math.floor((T.half - y - v) * px.k) - px.b; if (i < 0 || j < 0 || i >= px.w || j >= px.h) continue; const k = (j * px.w + i) * 4; r += px.d[k]; g += px.d[k + 1]; b += px.d[k + 2]; n++; } if (!n) return 0; r /= n; g /= n; b /= n; return r + g + b < 95 && b >= r ? 2 : g > r * 1.07 && g > b * 1.13 ? 1 : 0; };          // 1 green, 2 water
    // quarters: seeds on a loose grid, each with its own direction
    const Q = [], D = 1020, m = Math.ceil(R / D) + 1; for (let j = -m; j <= m; j++) for (let i = -m; i <= m; i++) {
      const x = cx + (i + 0.5 + (rnd() - 0.5) * 0.55) * D, y = cy + (j + 0.5 + (rnd() - 0.5) * 0.62) * D; let a = S.ang !== undefined ? -S.ang * PI / 180 : rnd() * PI / 2, bd = 1700;
      if (S.ang === undefined) for (const r of rivers) for (let k = 1; k < r.L.length; k++) { const [ax, ay] = r.L[k - 1], [bx, by] = r.L[k], d = Math.hypot((ax + bx) / 2 - x, (ay + by) / 2 - y); if (d < bd) { bd = d; a = Math.atan2(by - ay, bx - ax) + (rnd() - 0.5) * 0.12; } }
      Q.push({ x, y, a, i, j });
    }
    const M = 2 * m + 1, whose = (x, y) => { const gi = Math.round((x - cx) / D - 0.5), gj = Math.round((y - cy) / D - 0.5); let best = -1, bd = 1e18; for (let j = gj - 1; j <= gj + 1; j++) for (let i = gi - 1; i <= gi + 1; i++) { if (i < -m || i > m || j < -m || j > m) continue; const k = (j + m) * M + i + m, q = Q[k], d = (q.x - x) ** 2 + (q.y - y) ** 2; if (d < bd) { bd = d; best = k; } } return best; };
    const fam = {}; for (const k of this.kinds) { const f = k.slice(0, 2); (fam[f] = fam[f] || []).push(this.kinds.indexOf(k)); fam[k] = [this.kinds.indexOf(k)]; } const pick = (f) => { const L = fam[f]; return L ? L[Math.floor(rnd() * L.length)] : 0; }, draw = (w) => { let t = 0; for (const k in w) t += w[k]; let v = rnd() * t; for (const k in w) { v -= w[k]; if (v <= 0) return k; } return Object.keys(w)[0]; };
    const X = [], put = (x, y, z, c, n, gx, gy, k, r) => X.push([x, y, z, c, n, gx, gy, k, r, Math.floor(rnd() * TINT.length)]), steep = S.steep || 0.2;
    const tryAt = (x, y, w, d, a, qi, big) => {
      const dd = Math.hypot(x - cx, y - cy); if (dd > R) return; const c = Math.cos(a), n = Math.sin(a), lim = T.half - 500; if (Math.abs(x) > lim || Math.abs(y) > lim) return;
      if (big && qi >= 0) for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) if (whose(x + (u * w * c - v * d * n) * 0.47, y + (u * w * n + v * d * c) * 0.47) !== qi) return; if (S.keep && !S.keep(x - cx, y - cy)) return;
      const isle = !free(x, y, w, d, c, n); if (isle && !free(x, y, w, d, c, n, true)) return;          // (in a park: only trees)
      let lo = 1e9; for (const [u, v] of [[0, 0], [-1, -1], [1, -1], [1, 1], [-1, 1]]) lo = Math.min(lo, T.rawHeight(x + (u * w * c - v * d * n) * 0.5, y + (u * w * n + v * d * c) * 0.5)); if (lo < 1.2) return;
      const e = 48, gx = (T.height(x + e, y) - T.height(x - e, y)) / (2 * e), gy = (T.height(x, y + e) - T.height(x, y - e)) / (2 * e), g = Math.hypot(gx, gy); if (g > steep * 1.3) return; const col = tone(x, y); if (col === 2) return;
      let f; if (isle) f = big ? 'pk' : 'sm4'; else if (big) {
        for (const h of high) { const q = Math.hypot(h.x - x, h.y - y) / h.r; if (q < 1 && rnd() < 0.8 - 0.5 * q) f = 'tw'; else if (q < 1.25 && !f) f = rnd() < 0.5 ? 'of' : city.id === 'newyork' ? 'ny4' : 'of'; }
        if (!f && col === 1 && rnd() < 0.88) f = rnd() < 0.35 && dd > R * 0.45 ? 'vl' : 'none'; if (!f) f = g > 0.13 || (g > 0.09 && rnd() < 0.5) ? (rnd() < 0.8 ? 'vl' : 'pk') : null;
        if (!f) { let w0 = S.rings[S.rings.length - 1][1]; for (const [r, wt] of S.rings) if (dd < r * (0.9 + 0.2 * Math.sin(Math.atan2(y - cy, x - cx) * 3 + 1))) { w0 = wt; break; } const edge = Math.max(0, dd / R - 0.72) / 0.28; f = rnd() < edge * 0.75 || rnd() > (S.fill || 1) ? 'none' : draw(w0); if (S.low && f === 'ny') { let near = 1e9; for (const h of high) near = Math.min(near, Math.hypot(h.x - x, h.y - y) / h.r); f = near < 1.9 ? 'ny' : near < 3.2 ? (rnd() < 0.5 ? 'ny1' : 'ny0') : rnd() < 0.5 ? 'ny0' : 'ny3'; } }
      } else f = col === 1 ? 'none' : g > 0.13 || dd > R * 0.62 ? (rnd() < 0.5 && (!S.fit || S.fit.includes('sm3')) ? 'sm3' : 'sm4') : (S.fit || ['sm0', 'sm1', 'sm2', 'sm4'])[Math.floor(rnd() * (S.fit || [0, 0, 0, 0]).length)];
      mark(x, y, w - 4, d - 4, c, n); if (f === 'none') return; const flip = rnd() < 0.5 ? 1 : -1, j = S.ang === undefined && big ? (rnd() - 0.5) * 0.05 : 0, cj = c - n * j, nj = n + c * j; put(x, y, T.height(x, y) + 0.3, cj * flip, nj * flip, gx, gy, pick(f), big ? 78 : 36);
    };
    for (let qi = 0; qi < Q.length; qi++) { const q = Q[qi]; if (Math.hypot(q.x - cx, q.y - cy) > R + D) continue; const c = Math.cos(q.a), n = Math.sin(q.a); for (let j = -9; j <= 9; j++) for (let i = -8; i <= 8; i++) { const u = i * BW, v = j * BD; tryAt(q.x + u * c - v * n, q.y + u * n + v * c, BW, BD, q.a, qi, true); } }
    for (let qi = 0; qi < Q.length; qi++) { const q = Q[qi]; if (Math.hypot(q.x - cx, q.y - cy) > R * 0.86 + D) continue; const c = Math.cos(q.a), n = Math.sin(q.a); for (let j = -38; j <= 38; j++) for (let i = -36; i <= 36; i++) { const u = i * 0.42 * SW + (j % 2) * 9, v = j * 0.42 * SD, x = q.x + u * c - v * n, y = q.y + u * n + v * c; if (Math.hypot(x - cx, y - cy) < R * 0.86 && whose(x, y) === qi) tryAt(x, y, SW, SD, q.a, -1, false); } }
    // into flat arrays, sorted into squares of 600 m
    const C = 600, map = new Map(); X.forEach((b, i) => { const k = `${Math.floor(b[0] / C)},${Math.floor(b[1] / C)}`; if (!map.has(k)) map.set(k, []); map.get(k).push(b); }); const L = []; this.squares = []; for (const [k, l] of map) { const [i, j] = k.split(',').map(Number); let z = 0; for (const b of l) z += b[2]; this.squares.push({ x: (i + 0.5) * C, y: (j + 0.5) * C, z: z / l.length, a: L.length, b: L.length + l.length }); L.push(...l); }
    const n = this.n = L.length; this.P = new Float32Array(n * 3); this.O = new Float32Array(n * 4); this.K = new Uint8Array(n); this.r = new Uint8Array(n); this.t = new Uint8Array(n); this.off = new Uint8Array(n); L.forEach((b, i) => { this.P.set([b[0], b[1], b[2]], i * 3); this.O.set([b[3], b[4], b[5], b[6]], i * 4); this.K[i] = b[7]; this.r[i] = b[8]; this.t[i] = b[9]; }); this.K0 = this.K.slice(); this.occ = null;
  }
  // ------------------------------------------------------------ drawing: three instanced meshes (near, middle, far) for every module that is used
  build() {
    this.mat = cityMaterial({ sheet: 'blocks', flood: -1 }); this.mat.color.set(0xdcdcda); this.mat.polygonOffset = true; this.mat.polygonOffsetFactor = -1; this.mat.polygonOffsetUnits = -6; const count = new Uint16Array(this.kinds.length); for (let i = 0; i < this.n; i++) count[this.K[i]]++; this.sets = this.kinds.map((k, i) => {
      const rn = k.startsWith('rn'); if (!count[i] && !rn) return null; const make = (q, cap) => { const m = new THREE.InstancedMesh(q.geo, this.mat, cap); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); m.instanceColor.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.receiveShadow = true; m.count = 0; m.cap = cap; this.group.add(m); return m; };
      return { near: make(this.pack[k], rn ? 80 : Math.min(count[i], 420)), mid: make(this.pack[`${k}_f`], rn ? 80 : Math.min(count[i], 1500)), far: make(this.pack[`${k}_g`], rn ? 80 : count[i]) };
    });
    this.v = new THREE.Vector3(); this.f = new THREE.Vector3();
  }
  // a slow machine draws a smaller town (under 27 pictures a second it shrinks, over 45 it grows again)
  pace(now) { const d = now - (this.pt || now); this.pt = now; if (d <= 0 || d > 400) return; this.ms = (this.ms || 20) * 0.96 + d * 0.04; if (now - (this.pk || 0) < 700) return; this.pk = now; const k = this.k ?? 1; if (this.ms > 37 && k > 0.35) { this.k = k - 0.12; this.last = null; } else if (this.ms < 22 && k < 1) { this.k = Math.min(1, k + 0.05); this.last = null; } }
  update(cam, quality, night, t = 0, units = null) {
    if (night !== this.night) { this.night = night; this.mat.userData.night(night ? 1 : 0); }
    if (units && units.version !== this.version) { this.version = units.version; this.clear(units); this.last = null; }
    const p = cam.position, f = cam.getWorldDirection(this.f), L = this.last, now = performance.now(); this.pace(now); if (L && L.q === quality && Math.hypot(p.x - L.x, p.y - L.y, p.z - L.z) < 30 && f.x * L.fx + f.y * L.fy + f.z * L.fz > 0.9975 && now - L.t < 1500) return; this.last = { x: p.x, y: p.y, z: p.z, fx: f.x, fy: f.y, fz: f.z, q: quality, t: now };
    const k0 = this.k ?? 1, near = (NEAR[quality] || NEAR.medium) * k0, mid = (MID[quality] || MID.medium) * k0, far = (FAR[quality] || FAR.medium) * k0, reach = REACH[quality] || 1e5, half = Math.min(1.5, Math.atan(Math.tan((cam.fov || 60) * PI / 360) * Math.hypot(1, cam.aspect || 1.7)) + 0.24), S = this.sets, [mx, my] = this.mid; for (const s of S) if (s) { s.near.count = 0; s.mid.count = 0; s.far.count = 0; }
    for (const q of this.squares) {
      const dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z, d = Math.hypot(dx, dy, dz); if (d > far + 430) continue; if (d > 650) { const c = (dx * f.x + dy * f.y + dz * f.z) / d; if (Math.acos(Math.max(-1, Math.min(1, c))) > half + Math.asin(Math.min(1, 440 / d))) continue; }
      for (let i = q.a; i < q.b; i++) {
        if (this.off[i]) continue; const x = this.P[i * 3], y = this.P[i * 3 + 1], z = this.P[i * 3 + 2]; if (reach < 1e5 && Math.hypot(x - mx, y - my) > reach) continue; const e = Math.hypot(x - p.x, y - p.y, z - p.z); if (e > far) continue; const s = S[this.K[i]]; if (!s) continue; let m = e < near ? s.near : e < mid ? s.mid : s.far; if (m.count >= m.cap) { m = s.far; if (m.count >= m.cap) continue; }
        const k = m.count++, A = m.instanceMatrix.array, o = k * 16, c = this.O[i * 4], n = this.O[i * 4 + 1], gx = this.O[i * 4 + 2], gy = this.O[i * 4 + 3], h = e > far * 0.88 ? Math.max(0.02, (far - e) / (far * 0.12)) : 1;          // (they grow out of the ground at the edge of sight)
        A[o] = c; A[o + 1] = n; A[o + 2] = gx * c + gy * n; A[o + 3] = 0; A[o + 4] = -n; A[o + 5] = c; A[o + 6] = -gx * n + gy * c; A[o + 7] = 0; A[o + 8] = 0; A[o + 9] = 0; A[o + 10] = h; A[o + 11] = 0; A[o + 12] = x; A[o + 13] = y; A[o + 14] = z; A[o + 15] = 1; const T = TINT[this.t[i]], B = m.instanceColor.array; B[k * 3] = T[0]; B[k * 3 + 1] = T[1]; B[k * 3 + 2] = T[2];
      }
    }
    for (const s of S) if (s) for (const m of [s.near, s.mid, s.far]) { m.visible = m.count > 0; if (!m.count) continue; m.instanceMatrix.updateRange.count = m.count * 16; m.instanceMatrix.needsUpdate = true; m.instanceColor.updateRange.count = m.count * 3; m.instanceColor.needsUpdate = true; }
  }
  // guns, radars and tanks need their place: no houses there
  clear(units) { this.off.fill(0); for (const u of units.units) { const p = u.pos || u; this.each(p.x, p.y, 70, (i) => { this.off[i] = 1; }); } }
  each(x, y, r, fn) { for (const q of this.squares) { if (Math.abs(q.x - x) > 380 + r || Math.abs(q.y - y) > 380 + r) continue; for (let i = q.a; i < q.b; i++) if (Math.hypot(this.P[i * 3] - x, this.P[i * 3 + 1] - y) < r) fn(i); } }
  // the block at a place (its own turned rectangle), or -1
  block(x, y, pad = 0) { let best = -1, bd = 1e9; this.each(x, y, 82 + pad, (i) => { const dx = x - this.P[i * 3], dy = y - this.P[i * 3 + 1], c = this.O[i * 4], n = this.O[i * 4 + 1], big = this.r[i] > 50, u = Math.abs(dx * c + dy * n) - (big ? 49 : 21), v = Math.abs(-dx * n + dy * c) - (big ? 38 : 16), d = Math.max(u, v); if (d < pad && d < bd) { bd = d; best = i; } }); return best; }
  // the height above the sea of the roofs at a place (0: a street, a court or no houses): a coarse map of every module
  at(x, y) {
    const i = this.block(x, y, 9); if (i < 0) return 0; const k = this.K[i], M = (this.maps = this.maps || {})[k] || (this.maps[k] = this.roofs(this.pack[this.kinds[k]])), dx = x - this.P[i * 3], dy = y - this.P[i * 3 + 1], c = this.O[i * 4], n = this.O[i * 4 + 1], u = Math.floor((dx * c + dy * n + 56) / 4), v = Math.floor((-dx * n + dy * c + 45) / 4); if (u < 0 || v < 0 || u > 27 || v > 22) return 0; const h = M[v * 28 + u]; return h > 4 ? this.P[i * 3 + 2] + h + dx * this.O[i * 4 + 2] + dy * this.O[i * 4 + 3] : 0;
  }
  roofs(q) { const M = new Float32Array(28 * 23), P = q.geo.attributes.position.array, I = q.geo.index.array; for (let t = 0; t < q.n; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, x = [P[a], P[b], P[c]], y = [P[a + 1], P[b + 1], P[c + 1]], z = [P[a + 2], P[b + 2], P[c + 2]], D = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]); if (Math.abs(D) < 0.5) continue; for (let v = Math.max(0, Math.floor((Math.min(...y) + 45) / 4)); v <= Math.min(22, Math.floor((Math.max(...y) + 45) / 4)); v++) for (let u = Math.max(0, Math.floor((Math.min(...x) + 56) / 4)); u <= Math.min(27, Math.floor((Math.max(...x) + 56) / 4)); u++) { const px = u * 4 - 54, py = v * 4 - 43, w1 = ((px - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (py - y[0])) / D, w2 = ((x[1] - x[0]) * (py - y[0]) - (px - x[0]) * (y[1] - y[0])) / D; if (w1 < -0.01 || w2 < -0.01 || w1 + w2 > 1.01) continue; const h = z[0] + (z[1] - z[0]) * w1 + (z[2] - z[0]) * w2; if (h > M[v * 28 + u]) M[v * 28 + u] = h; } } return M; }
  bomb(x, y, r = 30) { const i = this.block(x, y, r); if (i < 0 || this.r[i] < 50 || this.kinds[this.K[i]].startsWith('rn')) return null; const big = this.kinds[this.K[i]].startsWith('tw'); if (!big) this.K[i] = this.kinds.indexOf(i % 2 ? 'rn1' : 'rn0'); this.last = null; return { i, x: this.P[i * 3], y: this.P[i * 3 + 1], z: this.P[i * 3 + 2], tower: big }; }
  ruined() { const L = []; for (let i = 0; i < this.n; i++) if (this.K[i] !== this.K0[i]) L.push(i); return L; }
  heal() { this.K.set(this.K0); this.last = null; }
  dispose() { this.scene.remove(this.group); for (const s of this.sets) if (s) { s.near.dispose(); s.mid.dispose(); s.far.dispose(); } for (const k in this.pack) { this.pack[k].geo.dispose(); this.pack[k].far.dispose(); } this.mat.dispose(); }
}
