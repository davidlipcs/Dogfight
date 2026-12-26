// Famous buildings in 3D at their real places on the map (world.js): Budapest first.  Built in code, each one merged mesh
// with vertex colours; near ones are drawn, far ones not.  At night they are floodlit, as in life.  Not collidable.
//   CITIES   where they stand: lat, lon, yaw (degrees, clockwise from north: the way the building's long axis points)
//   RIVERS   drawn into the painted ground when there is no satellite picture (world.js paintCity)
import { THREE } from './util.js';
import { fuse } from './bombers.js';
import { builders2, CITIES2 } from './landmarks2.js';
import { loadPack, cityMaterial, citySheet, FIRES } from './citypack.js';
import { Houses, PARKS } from './houses.js';
import { CityFx } from './cityfx.js';

const PI = Math.PI, STONE = 0xd8d0bf, STONE2 = 0xc4baa6, SLATE = 0x5a4a44, SLATE2 = 0x6d5a50, DARK = 0x4a463f, COPPER = 0x71897c, GOLD = 0xc9a24a, IRON = 0x4b5a55, ROAD = 0x55565a, WHITE = 0xd4d5d0, GREEN = 0x4d7a5c, TILE = 0x9c5a3e;
const T = (g, x, y, z) => { g.translate(x, y, z); return g; };
const flat = (g, n) => { if (n > 8) return g; const q = g.toNonIndexed(); q.computeVertexNormals(); return q; };          // (few sides: sharp edges)
// w across (x), l along (y), h up from z
const box = (w, l, h, c, x = 0, y = 0, z = 0, a = 0) => { const g = new THREE.BoxGeometry(w, l, h); if (a) g.rotateZ(a); return [T(g, x, y, z + h / 2), null, c]; };
const cyl = (r, h, c, x = 0, y = 0, z = 0, n = 12, r2 = r, a = 0) => { const g = new THREE.CylinderGeometry(r2, r, h, n); g.rotateX(PI / 2); if (a) g.rotateZ(a); return [flat(T(g, x, y, z + h / 2), n), null, c]; };
const spire = (r, h, c, x, y, z, n = 4) => cyl(r, h, c, x, y, z, n, 0.02, n === 4 ? PI / 4 : 0);
// a roof over w x l: the ridge runs along y and is k of the length (1: gables, 0: a pyramid)
function roof(w, l, h, c, x = 0, y = 0, z = 0, k = 0.8) {
  const a = w / 2, b = l / 2, r = b * k, P = [[-a, -b, 0], [a, -b, 0], [a, b, 0], [-a, b, 0], [0, -r, h], [0, r, h]], F = [[0, 1, 4], [1, 2, 5], [1, 5, 4], [2, 3, 5], [3, 0, 4], [3, 4, 5]], v = []; for (const f of F) for (const i of f) v.push(...P[i]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return [T(g, x, y, z), null, c];
}
const across = (w, l, h, c, x, y, z, k) => { const q = roof(l, w, h, c, 0, 0, 0, k); q[0].rotateZ(PI / 2); T(q[0], x, y, z); return q; };
const lathe = (pts, c, x = 0, y = 0, z = 0, n = 20) => { const g = new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), n); g.rotateX(PI / 2); return [T(g, x, y, z), null, c]; };
// a straight member between two points
function beam(p, q, t, c, t2 = t) { const a = new THREE.Vector3(...p), b = new THREE.Vector3(...q), d = b.clone().sub(a), L = d.length(), g = new THREE.BoxGeometry(t, L, t2); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); return [T(g, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2), null, c]; }
// dark window slits along a wall: n of them from y0 to y1 at x (or along x at y)
const slits = (n, x, y0, y1, z, h, w = 1.6, c = DARK) => Array.from({ length: n }, (_, i) => box(0.5, w, h, c, x, y0 + (y1 - y0) * (i + 0.5) / n, z));
const slitsX = (n, y, x0, x1, z, h, w = 1.6, c = DARK) => Array.from({ length: n }, (_, i) => box(w, 0.5, h, c, x0 + (x1 - x0) * (i + 0.5) / n, y, z));

export const BUILD = {
  // the Hungarian Parliament: 268 m along the Danube, the ribbed dome of 96 m in the middle, a forest of small spires
  parliament() {
    const P = [box(62, 272, 16, STONE2, 0, 0, -12), box(34, 236, 24, STONE, 0, 0, 4), roof(36, 238, 15, SLATE, 0, 0, 28, 0.94), box(8, 244, 12, STONE2, -26, 0, 4), box(8, 244, 12, STONE2, 26, 0, 4)];
    for (const s of [-1, 1]) {
      // the end pavilions, the two chambers with four turrets each
      P.push(box(66, 30, 23, STONE, 0, s * 119, 4), across(68, 31, 13, SLATE, 0, s * 119, 27, 0.6)); for (const x of [-30, 30]) for (const y of [106, 132]) P.push(box(5, 5, 30, STONE, x, s * y, 4), spire(3.9, 13, SLATE2, x, s * y, 34));
      P.push(box(56, 40, 33, STONE, 0, s * 60, 4), across(57, 41, 21, SLATE, 0, s * 60, 37, 0.62)); for (const x of [-27, 27]) for (const y of [41, 79]) P.push(box(6, 6, 45, STONE, x, s * y, 4), box(7.2, 7.2, 1.4, STONE2, x, s * y, 46), spire(4.8, 19, SLATE2, x, s * y, 49));
    }
    P.push(box(66, 50, 32, STONE, 0, 0, 4), across(67, 50, 12, SLATE, 0, 0, 36, 0.7)); for (const x of [-31, 31]) for (const y of [-23, 23]) P.push(box(5.5, 5.5, 44, STONE, x, y, 4), spire(4.3, 17, SLATE2, x, y, 48));
    P.push(cyl(18.5, 20, STONE, 0, 0, 36, 16), cyl(19.6, 1.6, STONE2, 0, 0, 55, 16), lathe([[18.2, 0], [18, 6], [16.4, 12], [13.2, 17.6], [8.6, 22], [4.4, 24.6], [3.4, 25.4]], SLATE2, 0, 0, 56.6, 16), cyl(3.1, 6.4, STONE, 0, 0, 81, 8), spire(3.4, 9.6, SLATE2, 0, 0, 87.4, 8), cyl(0.25, 3, GOLD, 0, 0, 96, 6));
    for (let k = 0; k < 16; k++) { const a = (k + 0.5) / 16 * PI * 2, c = Math.cos(a), n = Math.sin(a); P.push(box(1.7, 1.7, 23, STONE2, c * 19.2, n * 19.2, 36), spire(1.3, 6.5, STONE2, c * 19.2, n * 19.2, 59), box(1.4, 1.4, 11, DARK, Math.cos(a + PI / 16) * 18.4, Math.sin(a + PI / 16) * 18.4, 40, a + PI / 16)); for (let i = 0; i < 4; i++) { const z = [57, 63, 69, 74.5, 79][i], z2 = [57, 63, 69, 74.5, 79][i + 1], R = [18.5, 18, 16.3, 13.1, 8.4], r1 = R[i], r2 = R[i + 1]; P.push(beam([c * r1, n * r1, z], [c * r2, n * r2, z2], 0.8, STONE2)); } }
    for (const x of [-30.4, 30.4]) for (let y = -98; y <= 98; y += 7) { if (Math.abs(Math.abs(y) - 60) < 23 || Math.abs(y) < 27) continue; P.push(box(1.5, 1.5, 15, STONE, x, y, 4), spire(1.2, 5, STONE2, x, y, 19)); }
    for (const x of [-17.2, 17.2]) P.push(...slits(30, x, -100, 100, 9, 15)); for (const s of [-1, 1]) { for (const x of [-28.2, 28.2]) P.push(...slits(7, x, s * 60 - 15, s * 60 + 15, 12, 18)); for (const x of [-33.2, 33.2]) P.push(...slits(5, x, s * 119 - 11, s * 119 + 11, 9, 13)); P.push(...slitsX(11, s * 134.2, -27, 27, 9, 13)); } for (const x of [-33.2, 33.2]) P.push(...slits(6, x, -19, 19, 10, 19, 2.4));
    return P;
  },
  // the Chain Bridge: 375 m, two stone gates, the iron chains
  chain() {
    const P = [box(15, 380, 1.6, ROAD, 0, 0, -1.6), box(16.4, 380, 1.1, STONE2, 0, 0, -2.6)], H = 21;
    for (const s of [-1, 1]) {
      const y = s * 101; P.push(box(24, 13, 22, STONE2, 0, y, -24), box(5.6, 8.4, 20, STONE, -7.2, y, 0), box(5.6, 8.4, 20, STONE, 7.2, y, 0), box(20, 8.4, 7.6, STONE, 0, y, 19.4), box(22, 10.4, 1.5, STONE2, 0, y, 27), box(19, 8, 1.6, STONE, 0, y, 28.4), box(2.4, 8.4, 3, STONE, -3.4, y, 16.6), box(2.4, 8.4, 3, STONE, 3.4, y, 16.6));
      P.push(box(22, 24, 18, STONE2, 0, s * 192, -16)); for (const x of [-9, 9]) P.push(box(3, 7, 3, STONE2, x, s * 188, 2), box(2, 5, 2.4, STONE, x, s * 188, 5));
    }
    for (const x of [-7.4, 7.4]) for (const dz of [0, 1.7]) {
      const f = (y) => { const a = Math.abs(y); return a <= 101 ? 2.4 + (H - 2.4) * (a / 101) ** 2 : 1.2 + (H - 1.2) * ((187 - a) / 86) ** 1.6; }; for (let y = -187; y < 187; y += 11) { const b = Math.min(187, y + 11); P.push(beam([x, y, f(y) + dz], [x, b, f(b) + dz], 0.45, IRON, 0.75)); if (!dz && y > -184) P.push(box(0.22, 0.22, f(y), IRON, x, y, 0)); }
    }
    for (const x of [-7.4, 7.4]) P.push(box(0.4, 372, 1.3, IRON, x, 0, 0)); return P;
  },
  // Elisabeth Bridge: white, one span of 290 m between two slender gates
  erzsebet() {
    const P = [box(27, 382, 2.2, WHITE, 0, 0, -2.2), box(19, 382, 0.2, ROAD, 0, 0, 0)], H = 41;
    for (const s of [-1, 1]) { const y = s * 145; P.push(box(34, 12, 20, STONE2, 0, y, -23)); for (const x of [-12.6, 12.6]) P.push(beam([x, y, -3], [x * 0.86, y, H], 3, WHITE, 4.2)); P.push(box(24, 3.4, 3.4, WHITE, 0, y, H - 3), box(26, 3.4, 2.4, WHITE, 0, y, 17), box(30, 20, 14, STONE2, 0, s * 192, -14)); }
    for (const x of [-11.2, 11.2]) { const f = (y) => { const a = Math.abs(y); return a <= 145 ? 3 + (H - 3) * (a / 145) ** 2 : 1 + (H - 1) * (191 - a) / 46; }; for (let y = -191; y < 191; y += 9.55) { const b = Math.min(191, y + 9.55); P.push(beam([x, y, f(y)], [x, b, f(b)], 0.7, WHITE)); if (Math.abs(y) < 142) P.push(box(0.2, 0.2, f(y), WHITE, x, y, 0)); } }
    return P;
  },
  // Liberty Bridge: the green cantilever truss, four posts with their golden balls
  szabadsag() {
    const P = [box(20, 336, 1.8, GREEN, 0, 0, -1.8), box(13, 336, 0.2, ROAD, 0, 0, 0)], top = (y) => { const a = Math.abs(Math.abs(y) - 87.5); return 4.5 + 17 * Math.max(0, 1 - a / 82) ** 1.7; };
    for (const s of [-1, 1]) { const y = s * 87.5; P.push(box(26, 11, 18, STONE2, 0, y, -20), box(23, 2.6, 3, GREEN, 0, y, 14.5)); for (const x of [-8.6, 8.6]) P.push(box(2.6, 3.4, 27, GREEN, x, y, 0), spire(2.2, 5, GREEN, x, y, 27), lathe([[0.01, -1.5], [1.1, -1], [1.5, 0], [1.1, 1], [0.01, 1.5]], GOLD, x, y, 33.4, 8)); P.push(box(28, 16, 12, STONE2, 0, s * 172, -12)); for (const x of [-11, 11]) P.push(box(5, 6, 8, TILE, x, s * 171, 0), roof(6, 7, 3.4, SLATE, x, s * 171, 8, 0)); }
    for (const x of [-8.6, 8.6]) for (let y = -166, i = 0; y < 166; y += 12.7, i++) { const b = Math.min(166, y + 12.7); P.push(beam([x, y, top(y)], [x, b, top(b)], 0.8, GREEN), box(0.5, 0.5, top(y), GREEN, x, y, 0), i % 2 ? beam([x, y, 0], [x, b, top(b)], 0.45, GREEN) : beam([x, y, top(y)], [x, b, 0], 0.45, GREEN)); }
    return P;
  },
  // one arm of the Margaret Bridge: three flat iron arches
  margit() {
    const P = [box(26, 306, 2, 0xd9c98c, 0, 0, -2), box(18, 306, 0.2, ROAD, 0, 0, 0)]; for (let i = 0; i < 4; i++) P.push(box(30, 9, 20, STONE2, 0, -150 + i * 100, -21), box(3, 5, 5, STONE, -14, -150 + i * 100, 0), box(3, 5, 5, STONE, 14, -150 + i * 100, 0));
    for (let i = 0; i < 3; i++) for (const x of [-11, 0, 11]) { const c = -100 + i * 100, f = (t) => -2.6 - 7.5 * (t / 45) ** 2; for (let t = -45; t < 45; t += 11.25) P.push(beam([x, c + t, f(t)], [x, c + t + 11.25, f(t + 11.25)], 1, 0xd9c98c), box(0.6, 0.6, -f(t) - 1, 0xd9c98c, x, c + t, f(t))); } return P;
  },
  // Buda Castle: the palace on its hill, 300 m along the river, the green dome in the middle
  palace() {
    const P = [box(96, 330, 34, 0xb9ad96, 6, 0, -34), box(40, 304, 19, STONE, 14, 0, 0), roof(42, 306, 10, 0x6a574b, 14, 0, 19, 0.95), box(52, 34, 23, STONE, 14, 0, 0), across(54, 35, 9, 0x6a574b, 14, 0, 23, 0.6), cyl(12.5, 13, STONE, 14, 0, 29, 12), cyl(13.4, 1.2, STONE2, 14, 0, 41.4, 12), lathe([[12.6, 0], [12.4, 4], [11, 8.4], [7.6, 12], [3.6, 13.8], [2.6, 14.2]], COPPER, 14, 0, 42.6, 12), cyl(2.4, 4.6, STONE, 14, 0, 56.4, 8), spire(2.6, 4.6, COPPER, 14, 0, 61, 8)];
    for (const s of [-1, 1]) P.push(box(78, 30, 19, STONE, -6, s * 146, 0), across(80, 31, 9.5, 0x6a574b, -6, s * 146, 19, 0.8), box(70, 26, 18, STONE, -20, s * 62, 0), across(72, 27, 8.5, 0x6a574b, -20, s * 62, 18, 0.8), box(22, 46, 20, STONE, 28, s * 104, 0), roof(24, 47, 9, 0x6a574b, 28, s * 104, 20, 0.7));
    P.push(...slits(40, 34.3, -140, 140, 4, 4.4), ...slits(40, 34.3, -140, 140, 11, 4), ...slits(34, -6.3, -132, 132, 5, 9)); for (const s of [-1, 1]) P.push(...slits(6, 33.3, s * 146 - 12, s * 146 + 12, 5, 9), ...slits(7, 39.3, s * 104 - 19, s * 104 + 19, 5, 9)); P.push(...slits(6, 40.3, -14, 14, 5, 13, 2.2)); return P;
  },
  // Matthias Church: the tall gothic tower and the coloured roof
  matthias() { const P = [box(26, 58, 16, STONE, 0, 0, -4), roof(28, 60, 20, 0x8f6436, 0, 0, 12, 0.9), box(12, 12, 48, STONE, 8, -30, -4), cyl(6.6, 12, STONE, 8, -30, 44, 8), spire(6.8, 24, STONE2, 8, -30, 56, 8), box(9, 9, 30, STONE, -9, -30, -4), spire(7, 13, 0x8a5a34, -9, -30, 26), box(16, 26, 12, STONE, 16, 12, -4), roof(17, 27, 11, 0x8f6436, 16, 12, 8, 0.6)]; for (let k = 0; k < 7; k++) P.push(cyl(4.4, 12, STONE, 48 + (k % 2) * 5, -48 + k * 17, -5, 10), spire(5, 10, STONE2, 48 + (k % 2) * 5, -48 + k * 17, 7, 10)); P.push(box(3, 108, 6, STONE, 50, 3, -5), ...slits(8, 13.3, -20, 24, 2, 8), ...slits(8, -13.3, -24, 24, 2, 8)); return P; },
  // Saint Stephen's Basilica: the dome of 96 m and two towers beside the porch
  basilica() { const P = [box(56, 78, 26, STONE, 0, 4, -3), roof(30, 88, 13, SLATE2, 0, 0, 23, 0.95), across(58, 28, 12, SLATE2, 0, 8, 23, 0.9), cyl(15.5, 24, STONE, 0, 8, 32, 20), cyl(16.6, 1.6, STONE2, 0, 8, 55, 20), lathe([[15.4, 0], [15, 5.4], [12.8, 11], [9, 15.6], [4.4, 18.4], [3, 19]], COPPER, 0, 8, 56.6, 20), cyl(2.8, 10, STONE, 0, 8, 75.4, 10), spire(3.2, 7.5, COPPER, 0, 8, 85.4, 10), cyl(0.25, 4, GOLD, 0, 8, 92.6, 6), box(30, 8, 25, STONE, 0, -38, -3), across(31, 9, 8, STONE2, 0, -38, 22, 1)]; for (const x of [-21, 21]) P.push(box(13.5, 13.5, 52, STONE, x, -33, -3), box(15, 15, 1.4, STONE2, x, -33, 49), lathe([[6.8, 0], [6.6, 3], [5, 7], [2.2, 10], [1.4, 10.6]], COPPER, x, -33, 50.4, 12), cyl(1.3, 4, STONE, x, -33, 61, 8), spire(1.6, 5, COPPER, x, -33, 65, 8), box(3.4, 14.4, 9, DARK, x, -33, 34)); for (let k = 0; k < 16; k++) { const a = k / 16 * PI * 2; P.push(cyl(0.9, 20, STONE2, Math.cos(a) * 16.2, 8 + Math.sin(a) * 16.2, 34, 6)); } P.push(...slits(8, 28.3, -20, 38, 4, 12), ...slits(8, -28.3, -20, 38, 4, 12)); return P; },
  // the Citadel on Gellért Hill and the Liberty Statue holding up her palm leaf
  citadel() { const P = [box(60, 200, 24, 0xb8a98e, 0, 0, -14), box(46, 186, 0.6, 0x7a7466, 0, 0, 9.4), cyl(24, 26, 0xb8a98e, 0, 92, -14, 18), cyl(24, 26, 0xb8a98e, 0, -92, -14, 18), cyl(10, 5, STONE2, 0, -150, -3, 16), box(7, 7, 26, STONE, 0, -150, 0), box(9, 9, 1.4, STONE2, 0, -150, 26), cyl(1.6, 9.5, 0x5e6b57, 0, -150, 27.4, 8, 1.1), lathe([[0.01, -0.8], [0.8, 0], [0.01, 0.8]], 0x5e6b57, 0, -150, 37.8, 8), beam([-0.9, -150, 35.6], [-1.2, -150, 40.4], 0.6, 0x5e6b57), beam([0.9, -150, 35.6], [1.2, -150, 40.4], 0.6, 0x5e6b57), beam([-3, -150, 40.6], [3, -150, 41.4], 0.8, 0x5e6b57)]; P.push(...slits(16, 30.2, -86, 86, 0, 3.4, 2), ...slits(16, -30.2, -86, 86, 0, 3.4, 2)); return P; },
  // the Puskás Aréna: the oval bowl behind its white ribs
  arena() { const P = [], A = 104, B = 128, n = 38; const ring = (a0, b0, z0, a1, b1, z1, c, m = 48) => { const v = []; for (let k = 0; k < m; k++) { const s = k / m * 2 * PI, t = (k + 1) / m * 2 * PI, p = [a0 * Math.cos(s), b0 * Math.sin(s), z0], q = [a0 * Math.cos(t), b0 * Math.sin(t), z0], r = [a1 * Math.cos(t), b1 * Math.sin(t), z1], u = [a1 * Math.cos(s), b1 * Math.sin(s), z1]; v.push(...p, ...q, ...r, ...p, ...r, ...u); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return [g, null, c]; };
    P.push(ring(A, B, -4, A + 4, B + 4, 40, 0xb7bcc0), ring(A + 4, B + 4, 40, A - 34, B - 34, 47, WHITE), ring(A - 34, B - 34, 46, A - 34, B - 34, 41, 0x8f969b), ring(A - 34, B - 36, 34, 40, 60, 2, 0x6a3336), box(68, 105, 0.5, 0x3f7a35, 0, 0, 1.4)); for (let k = 0; k < n; k++) { const a = k / n * 2 * PI; P.push(beam([Math.cos(a) * (A + 1.5), Math.sin(a) * (B + 1.5), -4], [Math.cos(a) * (A + 7), Math.sin(a) * (B + 7), 45], 3.4, WHITE)); } return P; },
};
export const CITIES = [{ id: 'budapest', name: 'Budapest', lat: 47.4985, lon: 19.0465, r: 8000, base: [47.3453, 18.9808],
  items: [['parliament', 47.5071, 19.0457, 17, 'Országház'], ['chain', 47.49895, 19.04375, 68, 'Lánchíd'], ['palace', 47.4962, 19.0396, -30, 'Budavári Palota'], ['matthias', 47.5020, 19.0341, 22, 'Mátyás-templom'], ['basilica', 47.5009, 19.0540, 110, 'Szent István-bazilika'], ['erzsebet', 47.4903, 19.0490, 64, 'Erzsébet híd'], ['szabadsag', 47.4858, 19.0547, 58, 'Szabadság híd'],
    ['margit', 47.51495, 19.0431, 80, 'Margit híd'], ['margit', 47.5144, 19.0470, 118], ['citadel', 47.4869, 19.0470, 62, 'Citadella'], ['arena', 47.5030, 19.0980, 0, 'Puskás Aréna']],
  river: [[47.72, 19.12], [47.66, 19.10], [47.60, 19.078], [47.565, 19.063], [47.545, 19.056], [47.53, 19.0505], [47.5147, 19.0452], [47.507, 19.0423], [47.4985, 19.0437], [47.4903, 19.0490], [47.4858, 19.0547], [47.4785, 19.0628], [47.466, 19.0655], [47.45, 19.058], [47.43, 19.03], [47.405, 19.005], [47.375, 18.955], [47.34, 18.925], [47.29, 18.92], [47.22, 18.94], [47.1, 18.95]], width: 380, islands: [[[47.5165, 19.0462], [47.5265, 19.0498], [47.5385, 19.0540]]], iw: 330 }];
Object.assign(BUILD, builders2({ THREE, box, cyl, spire, roof, across, lathe, beam, slits, slitsX, C: { STONE, STONE2, DARK, ROAD, WHITE, GOLD } })); CITIES.push(...CITIES2);
const bend = (L) => new THREE.CatmullRomCurve3(L.map(([a, b]) => new THREE.Vector3(a, b, 0)), false, 'centripetal').getPoints(L.length * 5).map((v) => [v.x, v.y]);
for (const c of CITIES) { c.waters = [...(c.river ? [{ pts: c.river, width: c.width }] : []), ...(c.more || [])].map((r) => ({ pts: bend(r.pts), width: r.width })); }
export const cityNear = (lat, lon, km = 60) => CITIES.find((c) => Math.hypot((c.lat - lat) * 111.2, (c.lon - lon) * 111.2 * Math.cos(lat * PI / 180)) < km) || null;

// skyscrapers: a picture of windows on their walls (48 m a tile); at night some of them are lit
const GLASSY = /towers|taipei101|varso|wtc|shard|salesforce|burj|montparnasse/;
let panes = null;
function windows() {
  if (panes) return panes; const make = (night) => { const N = 256, c = document.createElement('canvas'), g = c.getContext('2d'); let s = 21; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647); c.width = c.height = N; g.fillStyle = night ? '#0b0d12' : '#e2e2e0'; g.fillRect(0, 0, N, N);
    for (let j = 0; j < 16; j++) { const row = R(); for (let i = 0; i < 16; i++) { const v = R(); g.fillStyle = night ? (v < 0.16 + row * 0.22 ? `rgb(${190 + v * 200 | 0},${140 + v * 170 | 0},${70 + v * 190 | 0})` : '#12151c') : `rgb(${88 + v * 50 | 0},${98 + v * 52 | 0},${108 + v * 54 | 0})`; g.fillRect(i * 16 + 3, j * 16 + 4, 10, 9); } }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t; };
  return (panes = { day: make(false), night: make(true) });
}
function wallUV(geo) { const p = geo.attributes.position.array, n = geo.attributes.normal.array, u = geo.attributes.uv.array; for (let i = 0; i < p.length / 3; i++) { const nx = Math.abs(n[i * 3]), ny = Math.abs(n[i * 3 + 1]), roof = Math.abs(n[i * 3 + 2]) > 0.7; u[i * 2] = roof ? 0.004 : (nx > ny ? p[i * 3 + 1] : p[i * 3]) / 48; u[i * 2 + 1] = roof ? 0.004 : p[i * 3 + 2] / 48; } return geo; }
const flood = (s) => { s.vertexShader = s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n vColor.rgb *= (0.8 + 0.26 * normal.x + 0.17 * normal.y - 0.22 * max(normal.z, 0.0)) * (1.12 - 0.42 * clamp(position.z / 110.0, 0.0, 1.0));'); };
const cache = {};
// what the Blender packs have beyond that: more buildings, and the right way round for some of them
const BRIDGE = /^(chain|erzsebet|szabadsag|margit)$/, FINE = {};
export const EXTRA = {
  budapest: [['heroes', 47.5149, 19.0779, 47, 'Hősök tere'], ['keleti', 47.5003, 19.0842, 97, 'Keleti pályaudvar'], ['market', 47.4869, 19.0586, 148, 'Nagycsarnok'], ['mol', 47.4683, 19.0560, 20, 'MOL Campus', { dim: 1 }]],
  paris: [['sacrecoeur', 48.8867, 2.3431, 4, 'Sacré-Cœur', { top: 1 }], ['louvre', 48.8611, 2.3352, 117, 'Louvre'], ['invalides', 48.8560, 2.3127, 182, 'Invalidusok temploma']],
  london: [['tower', 51.5081, -0.0761, 0, 'Tower'], ['gherkin', 51.5145, -0.0803, 0, 'The Gherkin', { dim: 1 }]],
  newyork: [['rockefeller', 40.7590, -73.9794, 29, 'Rockefeller Center'], ['park432', 40.7616, -73.9719, 29, '432 Park Avenue', { dim: 1 }], ['flatiron', 40.7411, -73.9897, 16, 'Flatiron Building'], ['un', 40.7489, -73.9680, 29, 'ENSZ-székház', { dim: 1 }]],
  sf: [['coit', 37.8024, -122.4058, 0, 'Coit-torony'], ['ferry', 37.7956, -122.3936, -44, 'Ferry Building'], ['cityhall', 37.7793, -122.4193, -9, 'Városháza']],
  dubai: [['frame', 25.2355, 55.3003, 100, 'Dubai Frame'], ['emirates', 25.2177, 55.2828, 40, 'Emirates-tornyok', { dim: 1 }], ['museum', 25.2191, 55.2820, 40, 'A Jövő Múzeuma'], ['cayan', 25.0864, 55.1450, 40, 'Cayan-torony', { dim: 1 }]],
  rio: [['cathedral', -22.9107, -43.1807, 0, 'Szent Sebestyén-székesegyház'], ['lapa', -22.9130, -43.1800, 20, 'Lapa ívei']],
  warsaw: [['opera', 52.2430, 21.0110, 100, 'Nagyszínház']],
  taipei: [['office', 25.0400, 121.5119, 180, 'Elnöki palota']],
  tokyo: [['diet', 35.6759, 139.7449, 0, 'Országgyűlés'], ['metro', 35.6896, 139.6917, 0, 'Tokió városháza', { dim: 1 }], ['sensoji', 35.7140, 139.7967, 0, 'Szenszó-dzsi']],
};
const FIX = { budapest: { citadel: -66 }, paris: { arc: 115 }, newyork: { empire: 29 } };

export class Landmarks {
  constructor(scene, terrain, info, ground = null, view = null) {
    this.scene = scene; this.view = view; this.T = terrain; this.group = new THREE.Group(); this.items = []; this.night = null; this.day = new THREE.MeshLambertMaterial({ vertexColors: true, color: 0xc4c4c4, side: THREE.DoubleSide }); this.lit = new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xb88a4a, side: THREE.DoubleSide }); this.dark = new THREE.MeshBasicMaterial({ vertexColors: true, color: 0x4c4438, side: THREE.DoubleSide }); for (const q of [this.lit, this.dark]) q.onBeforeCompile = flood;
    const c = info && info.frame && cityNear(info.lat, info.lon); this.city = c; if (!c) return; const lim = terrain.half - 600; this.info = info;
    for (const [kind, lat, lon, yaw, name, o = {}] of [...c.items, ...(EXTRA[c.id] || []).map((i) => [...i.slice(0, 5), { ...(i[5] || {}), extra: 1 }])]) {
      const [x, y] = info.frame.toLocal(lat, lon); if (Math.abs(x) > lim || Math.abs(y) > lim) continue; const f = terrain.airfield; if (f && Math.hypot(x - f.x, y - f.y) < 2200) continue;          // (never on a runway)
      const bridge = BRIDGE.test(kind), a = yaw * PI / 180, L = bridge ? 190 : 70; let z = -1e9, lo = 1e9; for (const t of [-1, -0.5, 0, 0.5, 1]) { const h = terrain.height(x + Math.sin(a) * L * t, y + Math.cos(a) * L * t); z = Math.max(z, h); lo = Math.min(lo, h); }
      if (o.top) for (let q = 0; q < 24; q++) z = Math.max(z, terrain.height(x + Math.cos(q) * (q * 9), y + Math.sin(q) * (q * 9)));
      z = o.z !== undefined ? o.z : o.top ? z : bridge ? Math.min(z, terrain.height(x, y) + 17) + 9 : kind === 'palace' || kind === 'citadel' ? z : (z + lo) / 2;
      this.items.push({ m: null, kind, x, y, z, yaw, s: o.s || 1, name, dim: !!o.dim, extra: !!o.extra, glass: GLASSY.test(kind), far: /arena|parliament/.test(kind) ? 22000 : /eiffel|burj|goldengate|towers|pyramid|taipei101|culture|tokyotower|skytree|varso|rainbow|empire|wtc|shard|salesforce|brooklyn/.test(kind) ? 30000 : 17000 });
    }
    scene.add(this.group); this.lamps = this.items.length ? this.lights(c, info.frame, terrain) : null; if (this.lamps) { this.lamps.visible = false; this.group.add(this.lamps); }
    // the models of Blender (citypack.js); without them the simple ones built here
    this.ready = this.items.length ? Promise.all([loadPack(c.id), loadPack('houses'), citySheet().ready, citySheet('blocks').ready]).then(([p, h]) => { if (this.gone) return; this.pack = p; if (p) this.fine(p); if (h) { this.items = this.items.filter((i) => i.kind !== 'towers'); this.houses = new Houses(scene, terrain, info, c, this.items, ground, h); } for (const i of this.items) if (!i.m && !i.extra) this.plain(i); this.items = this.items.filter((i) => i.m); this.night = null; if (view && view.fx) { this.fx = new CityFx(view, this); FIRES.list.forEach((v, k) => { this.fx.u[k] = v; }); } }) : Promise.resolve();
  }
  // from the pack: full and far detail; one material for all, another for those without floodlights
  fine(p) {
    this.stone = cityMaterial({ flood: 0.52 }); this.tower = cityMaterial(); this.stone.color.set(0xe2e2e0); this.tower.color.set(0xe6e6e6); const fix = FIX[this.city.id] || {};
    for (const i of this.items) { const q = p[FINE[i.kind] || i.kind] || (i.kind === 'pyramid' && i.s < 0.6 && p.menkaure); if (!q) continue; const small = i.kind === 'pyramid' && i.s < 0.6 && p.menkaure, g = small || q; i.fine = g; i.m = new THREE.Mesh(g.geo, i.dim ? this.tower : this.stone); if (small) i.s = 1; i.m.scale.setScalar(i.s); this.put(i, fix[i.kind] ?? i.yaw); i.farGeo = p[`${small ? 'menkaure' : i.kind}_f`] ? p[`${small ? 'menkaure' : i.kind}_f`].geo : g.far; i.m.geometry = i.farGeo; i.near = Math.max(700, g.r * 9); }
  }
  put(i, yaw) { i.m.position.set(i.x, i.y, i.z); i.m.rotation.z = -yaw * PI / 180; i.m.castShadow = i.m.receiveShadow = true; this.group.add(i.m); }
  plain(i) {
    const geo = cache[i.kind] || (cache[i.kind] = i.glass ? wallUV(fuse(BUILD[i.kind]())) : fuse(BUILD[i.kind]())); if (i.glass && !this.pane) { const t = windows(); this.pane = new THREE.MeshLambertMaterial({ vertexColors: true, map: t.day, side: THREE.DoubleSide }); this.paneN = new THREE.MeshBasicMaterial({ map: t.night, side: THREE.DoubleSide }); }
    i.m = new THREE.Mesh(geo, i.glass ? this.pane : this.day); i.m.scale.setScalar(i.s); this.put(i, i.yaw);
  }
  // the lights of the town at night: one cloud of points, none on the river, rows of lamps along its banks
  lights(c, frame, terrain) {
    let s = 9; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647), [cx, cy] = frame.toLocal(c.lat, c.lon), W = c.waters.map((r) => ({ L: r.pts.map((q) => frame.toLocal(q[0], q[1])), w: r.width })), P = [], C = [], lim = terrain.half - 500;
    const wet = (x, y, e = 12) => { for (const { L, w } of W) for (let i = 1; i < L.length; i++) { const [ax, ay] = L[i - 1], [bx, by] = L[i], dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))); if (Math.hypot(x - ax - dx * t, y - ay - dy * t) < w / 2 + e) return true; } return false; };
    const put = (x, y, col, z = 6) => { if (Math.abs(x) > lim || Math.abs(y) > lim) return; const h = terrain.height(x, y); if (h < 0.8) return; P.push(x, y, h + z); C.push(...col); };          // (none on the sea)
    for (let i = 0; i < 5200; i++) { const a = R() * 6.283, d = c.r * 1.15 * Math.pow(R(), 0.62), x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d; if (wet(x, y)) continue; const w = R(), k = 0.45 + 0.55 * R(); put(x, y, w < 0.72 ? [k, k * 0.68, k * 0.36] : w < 0.93 ? [k, k * 0.86, k * 0.66] : [k * 0.75, k * 0.85, k]); }
    for (const { L, w } of W) for (let i = 1, d = 0; i < L.length; i++) { const [ax, ay] = L[i - 1], [bx, by] = L[i], len = Math.hypot(bx - ax, by - ay), nx = -(by - ay) / len, ny = (bx - ax) / len; if (Math.hypot((ax + bx) / 2 - cx, (ay + by) / 2 - cy) > 6500) { d = 0; continue; } for (; d < len; d += 45) for (const q of [-1, 1]) { const x = ax + (bx - ax) * d / len + nx * q * (w / 2 + 25), y = ay + (by - ay) * d / len + ny * q * (w / 2 + 25); if (!wet(x, y)) put(x, y, [1, 0.72, 0.4], 8); } d -= len; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return new THREE.Points(g, new THREE.PointsMaterial({ size: 1.9, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false }));
  }
  // searchlights at [x, y] places; who(): the aircraft they look for
  searchlights(at, who) {
    if (!this.city || this.beams) return; const N = 20, L = 5600, pos = [], col = [], ring = [[0, 5, 1], [0.1, 12, 0.66], [0.3, 40, 0.34], [0.6, 88, 0.12], [1, 160, 0]];
    for (let k = 0; k < N; k++) for (let i = 1; i < ring.length; i++) { const [z0, r0, c0] = ring[i - 1], [z1, r1, c1] = ring[i], a = k / N * 2 * PI, b = (k + 1) / N * 2 * PI, P = (r, t, z) => [Math.cos(t) * r, Math.sin(t) * r, z * L]; pos.push(...P(r0, a, z0), ...P(r0, b, z0), ...P(r1, b, z1), ...P(r0, a, z0), ...P(r1, b, z1), ...P(r1, a, z1)); for (const c of [c0, c0, c1, c0, c1, c1]) col.push(c * 0.86, c * 0.93, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    this.beamMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.FrontSide, fog: false }); this.beamGeo = g;
    // soft edges: bright where we look at the middle of the cone, nothing at its rim
    this.beamMat.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vBn; varying vec3 vBp;\nvoid main() {').replace('#include <project_vertex>', '#include <project_vertex>\n vBn = normalMatrix * vec3(normalize(position.xy + vec2(1e-4)), 0.0); vBp = mvPosition.xyz;'); s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec3 vBn; varying vec3 vBp;\nvoid main() {').replace('#include <color_fragment>', '#include <color_fragment>\n { vec3 n = normalize(vBn), e = normalize(-vBp); float f = abs(dot(n, e)); diffuseColor.rgb *= pow(f, 2.2) * smoothstep(20.0, 260.0, length(vBp)); }'); }; this.who = who;
    this.beams = at.map(([x, y], i) => { const m = new THREE.Mesh(g, this.beamMat); m.position.set(x, y, Math.max(0, this.T.height(x, y)) + 4); m.frustumCulled = false; m.visible = false; this.group.add(m); return { m, i, d: new THREE.Vector3(0.3, 0.3, 1).normalize() }; });
  }
  sweep(t, low, night) {
    const dt = Math.max(0, Math.min(0.1, t - (this.bt ?? t))), up = new THREE.Vector3(0, 0, 1), v = new THREE.Vector3(); this.bt = t; const L = night ? this.who() : [];
    for (const b of this.beams) {
      b.m.visible = night && !(low && b.i > 3); if (!b.m.visible) continue; const p = b.m.position; let best = null, bd = 9500; for (const a of L) { const d = Math.hypot(a.pos.x - p.x, a.pos.y - p.y, a.pos.z - p.z); if (d < bd && a.pos.z - p.z > d * 0.12) { bd = d; best = a; } }
      if (best) v.set(best.pos.x - p.x + Math.sin(t * 1.7 + b.i * 2) * 90, best.pos.y - p.y + Math.cos(t * 1.3 + b.i) * 90, best.pos.z - p.z); else { const a = t * (0.11 + b.i * 0.013) * (b.i % 2 ? 1 : -1) + b.i * 1.7, e = 0.5 + 0.28 * Math.sin(t * 0.17 + b.i * 2.1); v.set(Math.cos(a) * e, Math.sin(a) * e, 1); }
      b.d.lerp(v.normalize(), Math.min(1, dt * (best ? 1.6 : 0.9))).normalize(); b.m.quaternion.setFromUnitVectors(up, b.d);
    }
  }
  // how bright the town is at night (0: blackout)
  lightsAt(k) { for (const m of [this.stone, this.tower, this.houses && this.houses.mat]) if (m) m.userData.lights(k); if (this.lamps) this.lamps.material.opacity = 0.85 * k; }
  // a bomb has bitten a piece out of it, at a place in its own coordinates
  breakAt(i, q) {
    if (i.broken || !i.fine) return; const b = i.fine.box, w = Math.min(b[2] - b[0], b[3] - b[1]), top = i.fine.top, bridge = /^(chain|erzsebet|szabadsag|margit|towerbridge|brooklyn|goldengate|rainbow|swieto)$/.test(i.kind), cl = (v, a, c) => Math.max(a, Math.min(c, v)), x = cl(q.x, b[0], b[2]), y = cl(q.y, b[1], b[3]);
    i.bite = bridge ? [2, x, cl(y, b[1] * 0.7, b[3] * 0.7), Math.min(26, (b[3] - b[1]) * 0.07)] : top > w * 2.4 ? [3, x, y, 1, top * 0.56] : [1, x, y, Math.max(26, Math.min(60, w * 0.6))]; i.broken = cityMaterial({ soot: true, bite: i.bite }); i.broken.userData.night(this.night ? 1 : 0); this.night = null;
    if (!bridge && this.houses) { const m = new THREE.Mesh(this.houses.pack.rn0.geo, this.houses.mat), a = i.m.rotation.z; m.scale.set(0.36, 0.36, 0.5); m.position.set(i.x + (x * Math.cos(a) - y * Math.sin(a)) * i.s, i.y + (x * Math.sin(a) + y * Math.cos(a)) * i.s, i.z + 0.4); m.rotation.z = a + 0.7; this.group.add(m); (this.heaps = this.heaps || []).push(m); }
  }
  // a new match: the town stands again
  heal() { for (const i of this.items) { i.char = false; i.hits = 0; if (i.broken) { i.broken.dispose(); i.broken = i.bite = null; } } for (const m of this.heaps || []) this.group.remove(m); this.heaps = []; if (this.houses) this.houses.heal(); if (this.fx) this.fx.heal(); this.night = null; }
  boom(pos, size, kind) { if (this.fx) this.fx.boom(pos, size, kind); }
  // hit by a bomb: it stays black with soot
  burn(i) { i.char = true; if (i.fine) { if (!this.burnt) this.burnt = cityMaterial({ soot: true }); } else if (!this.soot) this.soot = new THREE.MeshLambertMaterial({ vertexColors: true, color: 0x58524c, side: THREE.DoubleSide }); this.night = null; }
  update(cam, low, night, t = 0, camera = null, quality = 'medium', units = null) {
    if (this.beams) this.sweep(t, low, night); if (this.houses && camera) this.houses.update(camera, quality, night, t, units); const dt = Math.max(0, Math.min(0.1, t - (this.ut ?? t))); this.ut = t; if (this.guard) this.guard.tick(dt, night, cam); if (this.fx) this.fx.update(dt, night, cam); if (!this.items.length) return;
    if (night !== this.night) { this.night = night; for (const m of [this.stone, this.tower, this.burnt, ...this.items.map((i) => i.broken)]) if (m) m.userData.night(night ? 1 : 0); for (const i of this.items) if (i.m) i.m.material = i.fine ? (i.broken ? i.broken : i.char ? this.burnt : i.dim ? this.tower : this.stone) : i.char ? (night ? this.dark : this.soot) : i.glass ? (night ? this.paneN : this.pane) : night ? (i.dim ? this.dark : this.lit) : this.day; if (this.lamps) this.lamps.visible = night; }
    const k = low ? 0.55 : 1; for (const i of this.items) { if (!i.m) continue; const d = Math.hypot(i.x - cam.x, i.y - cam.y, i.z - cam.z); i.m.visible = d < i.far * k; if (i.fine && i.m.visible) i.m.geometry = low ? (d < i.near * 0.28 ? i.farGeo : i.fine.low) : d < i.near ? i.fine.geo : i.farGeo; }
  }
  dispose() { this.gone = true; this.guard = null; if (this.fx) { this.fx.dispose(); this.fx = null; for (const v of FIRES.list) v.w = 0; } for (const i of this.items) if (i.broken) i.broken.dispose(); if (this.houses) { this.houses.dispose(); this.houses = null; } this.scene.remove(this.group); if (this.lamps) { this.lamps.geometry.dispose(); this.lamps.material.dispose(); this.lamps = null; } if (this.pack) for (const k in this.pack) { this.pack[k].geo.dispose(); this.pack[k].far.dispose(); this.pack[k].low.dispose(); } for (const m of [this.day, this.lit, this.dark, this.soot, this.stone, this.tower, this.burnt]) if (m) m.dispose(); if (this.pane) { this.pane.dispose(); this.paneN.dispose(); this.pane = null; } if (this.beams) { this.beamGeo.dispose(); this.beamMat.dispose(); this.beams = null; } this.items = []; }
}
// the river of a city on the painted ground: g the canvas, W its size in pixels, half the map's half size in metres
export function paintCity(g, W, half, frame, lat, lon) {
  const c = cityNear(lat, lon); if (!c || c.id === 'giza') return; const k = W / (2 * half), P = (q) => { const [x, y] = frame.toLocal(q[0], q[1]); return [(x + half) * k, (half - y) * k]; }, line = (L, w, col) => { g.strokeStyle = col; g.lineWidth = Math.max(1, w * k); g.lineJoin = g.lineCap = 'round'; g.beginPath(); L.map(P).forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
  // the town itself: greyish blocks, denser towards the middle
  const [cx, cy] = P([c.lat, c.lon]); let s = 5; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647); const G = g.createRadialGradient(cx, cy, 800 * k, cx, cy, 9500 * k); G.addColorStop(0, 'rgba(86,83,77,.95)'); G.addColorStop(0.6, 'rgba(84,83,74,.76)'); G.addColorStop(1, 'rgba(80,86,64,0)'); g.fillStyle = G; g.fillRect(cx - 9500 * k, cy - 9500 * k, 19000 * k, 19000 * k);
  for (let i = 0; i < 16000; i++) { const a = R() * 6.283, d = 8600 * Math.sqrt(R()) * (0.35 + 0.65 * R()), v = R(); g.fillStyle = v < 0.4 ? 'rgba(98,95,90,.4)' : v < 0.8 ? 'rgba(112,109,102,.4)' : 'rgba(74,80,60,.4)';          // (the houses themselves: houses.js)
    g.fillRect(cx + Math.cos(a) * d * k, cy + Math.sin(a) * d * k, (22 + 46 * R()) * k, (22 + 46 * R()) * k); }
  for (const [la, lo, yaw, w, l] of PARKS[c.id] || []) { const [x, y] = P([la, lo]); g.save(); g.translate(x, y); g.rotate(yaw * PI / 180); g.fillStyle = 'rgba(70,86,46,.92)'; g.fillRect(-w / 2 * k, -l / 2 * k, w * k, l * k); g.restore(); }
  for (const r of c.waters) line(r.pts, r.width + 90, 'rgb(84,84,72)'); for (const r of c.waters) line(r.pts, r.width, 'rgb(48,64,66)'); for (const L of c.islands || []) line(L, c.iw, 'rgb(56,76,42)');
}
// the bed of the rivers a few metres under the banks (so a bridge has air under it, and a tidal river real water)
export function carveRivers(grid, n, cell, half, frame, lat, lon, depth = 8) {
  const c = cityNear(lat, lon); if (!c || !c.waters.length) return; const D = new Float32Array(n * n).fill(1e9), W = c.waters.map((r) => ({ L: r.pts.map((q) => frame.toLocal(q[0], q[1])), w: r.width / 2 })), isles = (c.islands || []).map((I) => I.map((q) => frame.toLocal(q[0], q[1])));
  const near = (L, x, y) => { let best = 1e9; for (let k = 1; k < L.length; k++) { const [ax, ay] = L[k - 1], [bx, by] = L[k], dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); best = Math.min(best, Math.hypot(x - ax - dx * t, y - ay - dy * t)); } return best; };
  for (const { L, w } of W) for (let k = 1; k < L.length; k++) { const [ax, ay] = L[k - 1], [bx, by] = L[k], e = w + 60, i0 = Math.max(0, Math.floor((Math.min(ax, bx) - e + half) / cell)), i1 = Math.min(n - 1, Math.ceil((Math.max(ax, bx) + e + half) / cell)), j0 = Math.max(0, Math.floor((Math.min(ay, by) - e + half) / cell)), j1 = Math.min(n - 1, Math.ceil((Math.max(ay, by) + e + half) / cell)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = i * cell - half, y = j * cell - half, d = near([L[k - 1], L[k]], x, y) - w, q = j * n + i; if (d < D[q]) D[q] = d; } }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = j * n + i; if (D[q] > 20) continue; let t = Math.max(0, Math.min(1, (20 - D[q]) / 70)); if (isles.length) { const x = i * cell - half, y = j * cell - half; for (const I of isles) { const e = near(I, x, y) - (c.iw || 200) / 2; if (e < 40) t *= Math.max(0, Math.min(1, e / 40)); } } grid[q] -= depth * t * t * (3 - 2 * t); if (t > 0.3 && grid[q] < 8) grid[q] = Math.min(grid[q], -5 * t); }          // (a tidal river: water from bank to bank)
}
