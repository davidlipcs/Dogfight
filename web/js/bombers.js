// The heavy bombers of the war (Tu-95MS, Tu-22M3, H-6K, B-52H, B-1B; the others are in bombers2.js), built in code from
// their real dimensions: lofted
// bodies, wings with an airfoil section, engine pods, contra-rotating propellers, glazing, the tail gunner's cabin.
// Used three ways: flying (proc.js hands their design to buildBomber: the same kind of object the jets have), parked on
// an airfield (parkedBomber: one merged mesh, wheels down) and as the source of their reference points (procInfo).
// Frame: +Y forward, +Z up, +X right, metres, the origin at the centre of gravity.
import { THREE } from './util.js';
import { DESIGNS2, shapes2 } from './bombers2.js';
import { DESIGNS3, shapes3 } from './special.js';

const PI = Math.PI, DEG = PI / 180;
// what the game needs to know of each: `fus` (nose and tail), `wing` (tips, for the lights), engines' outlets, wheels
export const BOMBER_DESIGNS = {
  tu95: { name: 'Tu–95MS', nation: 'ru', bomber: true, paint: 0x8b939a, accent: 0x666e75,
    fus: [[23.2, 0.05, 0.05, -0.35], [18, 1.45, 1.5, 0.05], [0, 1.45, 1.45, 0], [-23.2, 0.5, 0.6, 0.7]], canopy: [[20.6, 17.6], 0.8, 0.4], seats: [0.4],
    wing: { root: [4.6, -4.2], tip: [-12.9, -15.5], x0: 1.4, x1: 25.0, z0: 0.25, z1: -0.75, thick: 0.12 }, vtails: [], nozzles: [], gun: [0, -23, 0.9],
    gear: [[0, 14.8, -1.2, 2.9, 0.55, 95, 2], [-6.4, -2.6, -0.6, 3.5, 0.75, 95, 4], [6.4, -2.6, -0.6, 3.5, 0.75, 95, 4]] },
  tu22m: { name: 'Tu–22M3', nation: 'ru', bomber: true, paint: 0x8c9189, accent: 0x6b7068,
    fus: [[21.5, 0.02, 0.02, -0.2], [12, 1.2, 1.35, 0.2], [0, 1.4, 1.35, 0], [-20.4, 1.75, 1.0, 0]], canopy: [[14.6, 11.4], 0.8, 0.4], seats: [0.4],
    wing: { root: [4.0, -8.2], tip: [-10.6, -13.0], x0: 2.7, x1: 14.6, z0: -0.35, z1: -0.25, thick: 0.09 }, vtails: [], nozzles: [[-0.95, -20.9, 0.05, 0.78], [0.95, -20.9, 0.05, 0.78]], gun: [0, -20.5, 1.5],
    gear: [[0, 11.0, -1.0, 1.9, 0.5, -95, 2], [-2.9, -3.0, -0.9, 2.0, 0.62, 95, 4], [2.9, -3.0, -0.9, 2.0, 0.62, 95, 4]] },
  h6: { name: 'H–6K', nation: 'cn', bomber: true, paint: 0x7c8488, accent: 0x5b6367,
    fus: [[17.2, 0.05, 0.05, -0.35], [12, 1.25, 1.3, 0], [0, 1.25, 1.27, 0], [-17.6, 0.3, 0.4, 0.6]], canopy: [[14.9, 12.2], 0.8, 0.4], seats: [0.4],
    wing: { root: [5.2, -3.8], tip: [-6.8, -9.0], x0: 1.2, x1: 16.5, z0: 0.1, z1: -0.7, thick: 0.11 }, vtails: [], nozzles: [[-2.35, -8.3, 0.1, 0.55], [2.35, -8.3, 0.1, 0.55]], gun: [0, -17, 0.7],
    gear: [[0, 9.4, -1.0, 1.9, 0.5, -95, 2], [-5.9, -3.4, -0.5, 2.2, 0.55, 95, 4], [5.9, -3.4, -0.5, 2.2, 0.55, 95, 4]] },
  b52: { name: 'B–52H', nation: 'us', mark: 'uslow', bomber: true, paint: 0x5a6064, accent: 0x42474b,
    fus: [[22.8, 0.1, 0.1, -0.4], [16, 1.5, 1.77, 0.12], [0, 1.5, 1.77, 0.1], [-25.7, 0.55, 0.6, 0.8]], canopy: [[21.0, 18.4], 0.8, 0.4], seats: [0.4],
    wing: { root: [7.6, -3.0], tip: [-12.3, -15.7], x0: 1.5, x1: 28.0, z0: 1.35, z1: 2.1, thick: 0.12 }, vtails: [], nozzles: [], gun: [0, -25.5, 0.8],
    gear: [[-1.2, 9.4, -1.5, 1.35, 0.6, 95, 2], [1.2, 9.4, -1.5, 1.35, 0.6, 95, 2], [-1.2, -6.2, -1.5, 1.35, 0.6, 95, 2], [1.2, -6.2, -1.5, 1.35, 0.6, 95, 2]] },
  b1b: { name: 'B–1B', nation: 'us', mark: 'uslow', bomber: true, paint: 0x4d5359, accent: 0x383d42,
    fus: [[21.5, 0.03, 0.03, -0.5], [12, 1.35, 1.5, 0.1], [0, 1.8, 1.45, 0], [-22.8, 0.2, 0.3, 0.4]], canopy: [[17.4, 14.4], 0.8, 0.4], seats: [0.4],
    wing: { root: [1.0, -7.0], tip: [-9.4, -11.6], x0: 5.6, x1: 18.0, z0: 0.0, z1: 0.0, thick: 0.1 }, vtails: [], nozzles: [[-4.1, -13.4, -1.3, 0.66], [-2.55, -13.4, -1.3, 0.66], [2.55, -13.4, -1.3, 0.66], [4.1, -13.4, -1.3, 0.66]], gun: [0, -22, 0.4],
    gear: [[0, 12.4, -1.2, 1.5, 0.45, -95, 2], [-2.3, -3.6, -1.6, 1.15, 0.6, 95, 4], [2.3, -3.6, -1.6, 1.15, 0.6, 95, 4]] },
  ...DESIGNS2, ...DESIGNS3,
};
export const isBomberModel = (k) => !!BOMBER_DESIGNS[k];

// ------------------------------------------------------------------ geometry
const lerp = (a, b, t) => a + (b - a) * t;
// cross sections [y, half width, half height, z centre, roundness] made smooth: rings in between on a Catmull-Rom curve
function rings(st, n) {
  const out = [];
  for (let i = 0; i < st.length - 1; i++) {
    const p0 = st[Math.max(0, i - 1)], p1 = st[i], p2 = st[i + 1], p3 = st[Math.min(st.length - 1, i + 2)];
    const m = Math.max(1, Math.round(n * Math.abs(p1[0] - p2[0]) / Math.abs(st[0][0] - st[st.length - 1][0])));
    for (let k = 0; k < m; k++) {
      const t = k / m, r = [];
      for (let c = 0; c < 5; c++) {
        const a = p0[c] ?? 2, b = p1[c] ?? 2, d = p2[c] ?? 2, e = p3[c] ?? 2;
        const h1 = Math.abs(p2[0] - p0[0]) > 1e-6 ? (d - a) * Math.abs(p2[0] - p1[0]) / Math.abs(p2[0] - p0[0]) : d - b, h2 = Math.abs(p3[0] - p1[0]) > 1e-6 ? (e - b) * Math.abs(p2[0] - p1[0]) / Math.abs(p3[0] - p1[0]) : d - b;
        const v = (2 * t ** 3 - 3 * t * t + 1) * b + (t ** 3 - 2 * t * t + t) * h1 + (-2 * t ** 3 + 3 * t * t) * d + (t ** 3 - t * t) * h2;
        r.push(c === 0 ? lerp(p1[0], p2[0], t) : c === 1 || c === 2 ? Math.max(0.001, v) : v);
      }
      out.push(r);
    }
  }
  const l = st[st.length - 1]; out.push([l[0], l[1], l[2], l[3], l[4] ?? 2]);
  return out;
}
const onRing = (r, a) => { const c = Math.cos(a), s = Math.sin(a), e = 2 / (r[4] || 2); return [Math.sign(c) * Math.pow(Math.abs(c), e) * r[1], r[0], r[3] + Math.sign(s) * Math.pow(Math.abs(s), e) * r[2]]; };
function mesh(pos, idx) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; }
export function loft(st, seg = 28, n = 26, caps = true) {
  const R = rings(st, n), pos = [], idx = [];
  for (const r of R) for (let k = 0; k <= seg; k++) pos.push(...onRing(r, k / seg * PI * 2));
  const w = seg + 1;
  for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < seg; k++) { const a = i * w + k; idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); }
  if (caps) for (const i of [0, R.length - 1]) { const c = pos.length / 3; pos.push(0, R[i][0], R[i][3]); for (let k = 0; k < seg; k++) idx.push(...(i ? [c, i * w + k + 1, i * w + k] : [c, i * w + k, i * w + k + 1])); }
  return mesh(pos, idx);
}
// a patch of the loft's skin between two stations and two angles, lifted off it a little: windows, radomes, walkways
export function patch(st, y0, y1, a0, a1, off = 0.02, ny = 6, na = 6, n = 60) {
  const R = rings(st, n), at = (y) => { for (let i = 0; i < R.length - 1; i++) if (y <= R[i][0] && y >= R[i + 1][0]) { const t = (R[i][0] - y) / (R[i][0] - R[i + 1][0] || 1); return R[i].map((v, c) => lerp(v, R[i + 1][c], t)); } return R[y > R[0][0] ? 0 : R.length - 1]; };
  const pos = [], idx = [];
  for (let i = 0; i <= ny; i++) for (let k = 0; k <= na; k++) {
    const r = at(lerp(y0, y1, i / ny)).slice(); r[1] += off; r[2] += off;
    pos.push(...onRing(r, lerp(a0, a1, k / na) * DEG));
  }
  for (let i = 0; i < ny; i++) for (let k = 0; k < na; k++) { const a = i * (na + 1) + k; idx.push(a, a + 1, a + na + 1, a + 1, a + na + 2, a + na + 1); }
  return mesh(pos, idx);
}
// a wing from stations [x, leading edge y, trailing edge y, z, thickness ratio]; +x side, or mirrored
const FOIL = [[0, 0], [0.012, 0.32], [0.05, 0.62], [0.14, 0.88], [0.32, 1], [0.52, 0.86], [0.74, 0.5], [0.9, 0.2], [1, 0.02]];
export function wing(stations, mir = false, camber = 0.012) {
  const pos = [], idx = [], F = [...FOIL.map(([u, t]) => [u, t]), ...FOIL.slice(1, -1).reverse().map(([u, t]) => [u, -t * 0.82])], m = F.length;
  for (const [x, le, te, z, tc] of stations) for (const [u, t] of F) { const c = le - te; pos.push(mir ? -x : x, le - c * u, z + t * tc * c / 2 + camber * c * Math.sin(PI * u)); }
  for (let i = 0; i < stations.length - 1; i++) for (let k = 0; k < m; k++) { const a = i * m + k, b = i * m + (k + 1) % m; idx.push(...(mir ? [a, b, a + m, b, b + m, a + m] : [a, a + m, b, b, a + m, b + m])); }
  for (const i of [0, stations.length - 1]) { const o = i * m; for (let k = 1; k < m - 1; k++) idx.push(...((i > 0) !== mir ? [o, o + k, o + k + 1] : [o, o + k + 1, o + k])); }
  return mesh(pos, idx);
}
// a fin: stations [z, leading edge y, trailing edge y, thickness], standing up at x
export function fin(stations, x = 0, cant = 0) {
  const g = wing(stations.map(([z, le, te, tc]) => [z, le, te, 0, tc]), false, 0);
  g.rotateY(-PI / 2 + cant * DEG); g.translate(x, 0, 0);
  return g;
}
export const tube = (r0, r1, l, x, y, z, seg = 18, open = false) => { const g = new THREE.CylinderGeometry(r0, r1, l, seg, 1, open); g.translate(x, y, z); return g; };          // along y, r0 at the front
export const disc = (r, x, y, z, seg = 18, front = true) => { const g = new THREE.CircleGeometry(r, seg); g.rotateX(front ? -PI / 2 : PI / 2); g.translate(x, y, z); return g; };
export const boxAt = (w, l, h, x, y, z) => { const g = new THREE.BoxGeometry(w, l, h); g.translate(x, y, z); return g; };

// ------------------------------------------------------------------ the shapes
// each returns a list of [geometry, material name, colour]: 'paint' takes the panel texture
const both = (f) => [f(1), f(-1)];
const DARK = 0x17191c, GLASS = 0x0d151b, HOT = 0x3d3732, RADOME = 0xd9d8d0;

function tu95(d) {
  const F = [[23.2, 0.05, 0.05, -0.35], [22.8, 0.62, 0.56, -0.36], [21.9, 1.02, 0.98, -0.25], [20.4, 1.32, 1.36, -0.02], [18, 1.45, 1.52, 0.06], [10, 1.45, 1.45, 0], [-8, 1.45, 1.45, 0], [-14, 1.28, 1.28, 0.16], [-19, 0.95, 1.02, 0.45], [-22, 0.72, 0.8, 0.62], [-23.2, 0.5, 0.62, 0.72]];
  const P = [[loft(F, 30, 34), 'paint', d.paint]], z = (x) => 0.32 - (x - 1.4) * 0.044;
  const st = [[0.6, 5.2, -4.0, 0.34, 0.13], [1.5, 4.6, -4.2, 0.32, 0.13], [7.5, 0.1, -6.2, z(7.5), 0.12], [14.5, -5.1, -9.6, z(14.5), 0.11], [24.3, -12.4, -15.2, z(24.3), 0.1], [25.05, -13.3, -15.6, z(25), 0.06]];
  for (const m of [false, true]) P.push([wing(st, m), 'paint', d.paint]);
  // the engines: long nacelles ahead of the wing, the inner ones run on behind it with the wheels
  for (const s of [1, -1]) for (const [x, y0, y1, r] of [[6.4, 6.6, -9.6, 0.86], [14.2, 1.2, -9.8, 0.8]]) {
    const zc = z(x) - 0.12, inner = x < 10;
    const N = [[y0, 0.52, 0.52, 0], [y0 - 0.5, 0.66, 0.68, -0.02], [y0 - 2.2, r, r + 0.06, -0.06], [y0 - 5.5, r, r + 0.12, -0.1], [y0 - (inner ? 10.5 : 7.4), r * 0.94, r * (inner ? 1.1 : 0.8), inner ? -0.2 : 0], [y1, 0.12, 0.16, inner ? 0.05 : 0.12]];
    const g = loft(N, 18, 16); g.translate(s * x, 0, zc); P.push([g, 'paint', d.paint]);
    P.push([tube(0.5, 0.66, 0.5, s * x, y0 + 0.62, zc, 16), 'dark', 0x3a3f44], [new THREE.ConeGeometry(0.5, 0.9, 16).translate(s * x, y0 + 1.32, zc), 'dark', 0x3a3f44]);
    P.push([boxAt(0.7, 0.9, 0.34, s * x, y0 - 1.0, zc - r * 0.86), 'dark', DARK]);
    for (const q of [1, -1]) P.push([tube(0.16, 0.2, 1.3, s * x + q * r * 0.72, y0 - 4.6, zc - 0.5, 10), 'dark', HOT]);
  }
  for (const m of [false, true]) P.push([wing([[0.4, -16.0, -21.2, 1.15, 0.1], [7.1, -21.9, -24.0, 1.25, 0.09], [7.4, -22.3, -24.1, 1.25, 0.05]], m, 0), 'paint', d.paint]);
  P.push([fin([[0.9, -11.6, -22.0, 0.05], [2.3, -14.6, -22.2, 0.09], [8.6, -20.6, -23.7, 0.09], [9.1, -21.3, -23.8, 0.05]]), 'paint', d.paint]);
  // glazing: the stepped windscreen, the navigator's side windows, the gunner's cabin; radars; the probe; the guns
  P.push([patch(F, 20.9, 19.7, 48, 132, 0.03, 4, 10), 'glass', GLASS], [patch(F, 19.5, 18.6, 30, 52, 0.03), 'glass', GLASS], [patch(F, 19.5, 18.6, 128, 150, 0.03), 'glass', GLASS]);
  P.push([patch(F, 23.05, 21.2, 200, 340, 0.03, 6, 12), 'paint', RADOME], [patch(F, -21.9, -22.9, 20, 160, 0.03, 4, 10), 'glass', GLASS]);
  const chin = loft([[17.6, 0.1, 0.1, 0], [16.6, 0.75, 0.42, -0.05], [13.6, 0.8, 0.46, -0.05], [12.4, 0.1, 0.1, 0.05]], 16, 10); chin.translate(0, 0, -1.4); P.push([chin, 'paint', RADOME]);
  P.push([tube(0.05, 0.07, 3.4, 0, 23.9, 0.55, 8), 'metal', 0x9aa0a4], [boxAt(0.12, 2.6, 0.5, 0, 21.8, 0.72), 'paint', d.paint]);
  for (const s of [1, -1]) P.push([tube(0.05, 0.05, 1.3, s * 0.14, -23.7, 0.42, 6), 'dark', DARK]);
  // the missiles in the bay show only as its long door lines; the air data and blade aerials
  P.push([boxAt(0.05, 0.9, 0.7, 0, 9, 1.75), 'dark', DARK], [boxAt(0.05, 0.9, 0.7, 0, 3, 1.75), 'dark', DARK]);
  return { parts: P, body: F, props: [[6.4, 7.0, z(6.4) - 0.12], [14.2, 1.6, z(14.2) - 0.12]].flatMap(([x, y, zz]) => [[x, y, zz], [-x, y, zz]]), propR: 2.8 };
}

function tu22m(d) {
  const F = [[21.5, 0.02, 0.02, -0.25], [19.6, 0.36, 0.36, -0.2], [17.4, 0.76, 0.82, -0.02], [15, 1.08, 1.22, 0.12], [12.6, 1.2, 1.36, 0.2], [9, 1.22, 1.38, 0.2], [4, 1.35, 1.38, 0.12], [-4, 1.6, 1.32, 0.08, 2.4], [-11, 1.75, 1.2, 0.06, 2.8], [-17, 1.78, 1.06, 0.05, 3], [-20.4, 1.7, 0.95, 0.05, 3]];
  const P = [[loft(F, 30, 34), 'paint', d.paint]];
  // the big slab-sided intakes and their trunks along the body
  for (const s of [1, -1]) {
    const T = [[6.6, 0.72, 1.14, 0, 7], [4.0, 0.86, 1.2, -0.03, 6], [-2, 0.95, 1.18, -0.05, 5], [-9, 0.7, 1.05, 0, 4], [-16, 0.3, 0.7, 0.05, 3]];
    const g = loft(T, 20, 14); g.translate(s * 2.18, 0, -0.1); P.push([g, 'paint', d.paint]);
    const mth = new THREE.PlaneGeometry(1.26, 2.1); mth.rotateX(PI / 2); mth.rotateZ(PI); mth.translate(s * 2.18, 6.63, -0.1); P.push([mth, 'dark', DARK]);
    P.push([boxAt(0.08, 1.8, 2.2, s * 1.42, 6.9, -0.1), 'paint', d.accent]);
    P.push([wing([[2.4, 4.4, -8.4, -0.35, 0.07], [4.2, 1.6, -8.3, -0.33, 0.075], [6.2, -1.6, -7.8, -0.31, 0.09]], s < 0), 'paint', d.paint]);                  // the fixed glove
    P.push([wing([[5.6, -1.9, -7.4, -0.3, 0.1], [10, -5.7, -9.7, -0.28, 0.09], [14.0, -9.9, -12.6, -0.26, 0.08], [14.6, -10.8, -12.9, -0.26, 0.05]], s < 0), 'paint', d.paint]);
    P.push([wing([[1.5, -14.0, -19.6, -0.1, 0.06], [5.3, -18.2, -20.8, -0.1, 0.05], [5.65, -18.8, -20.9, -0.1, 0.03]], s < 0, 0), 'paint', d.paint]);
    P.push([tube(0.8, 0.86, 1.3, s * 0.95, -20.7, 0.05, 20, true), 'metal', 0x5a524a], [disc(0.76, s * 0.95, -20.3, 0.05, 20, false), 'dark', DARK]);
  }
  P.push([fin([[1.0, -5.6, -19.0, 0.03], [1.9, -10.4, -19.4, 0.06], [3.2, -13.4, -19.6, 0.07], [7.7, -18.0, -20.6, 0.07], [8.1, -18.7, -20.7, 0.04]]), 'paint', d.paint]);
  // the crew's windows, the radome, the tail gun under its radar, a missile half sunk into the belly
  P.push([patch(F, 14.9, 13.9, 38, 142, 0.03, 4, 12), 'glass', GLASS], [patch(F, 12.9, 12.1, 40, 62, 0.03), 'glass', GLASS], [patch(F, 12.9, 12.1, 118, 140, 0.03), 'glass', GLASS]);
  P.push([patch(F, 21.4, 17.2, 0, 360, 0.02, 10, 24), 'paint', RADOME], [boxAt(0.5, 1.6, 0.6, 0, -20.6, 1.45), 'paint', d.accent], [tube(0.06, 0.06, 1.1, 0, -21.8, 1.35, 6), 'dark', DARK]);
  P.push(...missile(0, -1.2, -1.75, 11.6, 0.46, 0x9aa1a0));
  return { parts: P, body: F, props: [] };
}
function missile(x, y, z, l, r, col) {
  const g = loft([[l / 2, 0.02, 0.02, 0], [l / 2 - l * 0.12, r * 0.7, r * 0.7, 0], [l / 2 - l * 0.24, r, r, 0], [-l / 2 + l * 0.1, r, r, 0], [-l / 2, r * 0.7, r * 0.7, 0]], 14, 12); g.translate(x, y, z);
  const w = []; for (const m of [false, true]) { const q = wing([[r * 0.8, l * 0.05, -l * 0.3, 0, 0.06], [r * 3.2, -l * 0.18, -l * 0.3, 0, 0.05]], m, 0); q.translate(x, y, z); w.push([q, 'paint', col]); }
  return [[g, 'paint', col], ...w];
}

function h6(d) {
  const F = [[17.2, 0.05, 0.05, -0.3], [16.8, 0.62, 0.62, -0.3], [15.6, 1.05, 1.08, -0.18], [13.6, 1.24, 1.3, 0], [10, 1.25, 1.3, 0], [-6, 1.25, 1.26, 0.03], [-11, 1.0, 1.06, 0.2], [-15, 0.62, 0.72, 0.45], [-17.6, 0.28, 0.4, 0.62]];
  const P = [[loft(F, 28, 30), 'paint', d.paint]], z = (x) => 0.12 - (x - 1.2) * 0.05;
  for (const m of [false, true]) {
    const s = m ? -1 : 1;
    P.push([wing([[0.5, 5.7, -4.4, 0.14, 0.12], [2.6, 4.0, -4.6, z(2.6), 0.12], [6.3, 0.8, -4.9, z(6.3), 0.11], [15.9, -6.5, -8.9, z(15.9), 0.1], [16.5, -7.2, -9.1, z(16.5), 0.05]], m), 'paint', d.paint]);
    // the engines in the wing roots: round intakes beside the cockpit's back, outlets behind the wing
    const N = [[6.4, 0.92, 0.95, 0], [5.6, 1.04, 1.06, 0], [2, 1.08, 1.1, 0], [-4, 0.98, 1.0, 0.03], [-8.0, 0.66, 0.68, 0.1]], g = loft(N, 22, 16); g.translate(s * 1.98, 0, 0); P.push([g, 'paint', d.paint]);
    P.push([disc(0.82, s * 1.98, 6.43, 0), 'dark', DARK], [new THREE.TorusGeometry(0.9, 0.09, 8, 24).rotateX(PI / 2).translate(s * 1.98, 6.4, 0), 'metal', 0xa9aeb0]);
    P.push([tube(0.6, 0.64, 0.9, s * 2.2, -8.2, 0.12, 18, true), 'metal', 0x575048], [disc(0.56, s * 2.2, -8.1, 0.12, 18, false), 'dark', DARK]);
    // the wheel pods behind the wing, the missiles under it
    const G = loft([[0.2, 0.2, 0.2, 0], [-1.4, 0.62, 0.62, 0], [-6.4, 0.6, 0.6, 0], [-9.9, 0.08, 0.1, 0.12]], 16, 12); G.translate(s * 5.9, 0, z(5.9) - 0.32); P.push([G, 'paint', d.paint]);
    for (const x of [4.3, 8.6, 11.6]) { P.push([boxAt(0.14, 1.9, 0.5, s * x, -1.6 - (x - 4.3) * 0.74, z(x) - 0.5), 'paint', d.accent], ...missile(s * x, -1.4 - (x - 4.3) * 0.74, z(x) - 0.98, 6.2, 0.27, 0xc4c8c8)); }
    P.push([wing([[0.3, -11.6, -15.9, 0.85, 0.1], [5.6, -16.0, -18.2, 0.95, 0.09], [5.9, -16.5, -18.3, 0.95, 0.05]], m, 0), 'paint', d.paint]);
  }
  P.push([fin([[0.9, -7.6, -15.8, 0.05], [1.9, -10.3, -16.0, 0.09], [6.5, -15.1, -17.9, 0.09], [6.9, -15.7, -18.0, 0.05]]), 'paint', d.paint]);
  P.push([patch(F, 17.1, 15.3, 0, 360, 0.02, 8, 24), 'paint', 0x3c4145], [patch(F, 14.7, 13.8, 40, 140, 0.03, 4, 12), 'glass', GLASS], [patch(F, 13.3, 12.6, 30, 52, 0.03), 'glass', GLASS], [patch(F, 13.3, 12.6, 128, 150, 0.03), 'glass', GLASS]);
  P.push([new THREE.SphereGeometry(0.42, 14, 10).translate(0, 13.9, -1.35), 'glass', GLASS]);
  return { parts: P, body: F, props: [] };
}

function b52(d) {
  const F = [[22.8, 0.1, 0.1, -0.45], [22.4, 0.86, 0.92, -0.4, 2.2], [21.2, 1.24, 1.4, -0.16, 2.8], [19.6, 1.44, 1.68, 0.04, 3.4], [16, 1.5, 1.77, 0.12, 4.2], [-10, 1.5, 1.77, 0.12, 4.4], [-16, 1.3, 1.5, 0.3, 4], [-22, 0.9, 1.06, 0.6, 3.2], [-25.2, 0.6, 0.68, 0.8, 2.6], [-25.8, 0.4, 0.45, 0.82, 2.4]];
  const P = [[loft(F, 32, 36), 'paint', d.paint]], z = (x) => 1.42 + (x - 1.5) * 0.022 + ((x / 28) ** 2) * 0.55;          // the long wing bends up in flight
  for (const m of [false, true]) {
    const s = m ? -1 : 1, le = (x) => 7.6 - (x - 1.5) * 0.751;
    P.push([wing([[0.8, 8.0, -3.0, 1.42, 0.14], [1.6, 7.6, -3.1, z(1.6), 0.14], [9, 1.97, -5.4, z(9), 0.12], [18, -4.8, -9.6, z(18), 0.1], [27.2, -11.7, -14.9, z(27.2), 0.09], [28.2, -12.8, -15.3, z(28.2), 0.05]], m), 'paint', d.paint]);
    for (const x of [9.7, 17.7]) {                                 // eight engines in four pods, ahead of and below the wing
      const zz = z(x) - 1.75, yy = le(x) + 2.2;
      P.push([boxAt(0.2, 4.2, 1.5, s * x, le(x) - 0.2, z(x) - 0.75), 'paint', d.accent]);
      for (const q of [-0.72, 0.72]) {
        const N = [[1.6, 0.62, 0.62, 0], [0.9, 0.74, 0.74, 0], [-0.8, 0.74, 0.74, 0], [-2.6, 0.52, 0.52, 0]], g = loft(N, 18, 10); g.translate(s * x + q, yy, zz); P.push([g, 'paint', d.paint]);
        P.push([disc(0.56, s * x + q, yy + 1.62, zz, 16), 'dark', DARK], [new THREE.TorusGeometry(0.61, 0.06, 6, 20).rotateX(PI / 2).translate(s * x + q, yy + 1.6, zz), 'metal', 0x8f9498]);
        P.push([tube(0.36, 0.3, 1.0, s * x + q, yy - 2.9, zz, 14, true), 'metal', 0x4d463f], [new THREE.ConeGeometry(0.2, 0.9, 12).rotateX(PI).translate(s * x + q, yy - 3.1, zz), 'dark', HOT]);
      }
    }
    const tk = loft([[3.2, 0.02, 0.02, 0], [2.2, 0.42, 0.42, 0], [-1.6, 0.46, 0.46, 0], [-3.4, 0.04, 0.04, 0]], 14, 10); tk.translate(s * 23.2, le(23.2) - 0.6, z(23.2) - 0.85); P.push([tk, 'paint', d.paint], [boxAt(0.1, 1.6, 0.5, s * 23.2, le(23.2) - 1.2, z(23.2) - 0.42), 'paint', d.accent]);
    P.push([wing([[0.5, -18.0, -24.4, 0.95, 0.1], [7.8, -23.4, -26.4, 1.0, 0.09], [8.2, -23.9, -26.5, 1.0, 0.05]], m, 0), 'paint', d.paint]);
    P.push(...missileRow(s, z, le));
  }
  P.push([fin([[1.4, -14.0, -24.6, 0.04], [2.4, -16.4, -24.8, 0.09], [8.7, -22.2, -25.6, 0.08], [9.1, -22.8, -25.6, 0.05]]), 'paint', d.paint]);
  P.push([patch(F, 21.0, 20.1, 42, 138, 0.03, 4, 12), 'glass', GLASS], [patch(F, 19.9, 19.2, 26, 46, 0.03), 'glass', GLASS], [patch(F, 19.9, 19.2, 134, 154, 0.03), 'glass', GLASS]);
  for (const s of [1, -1]) P.push([new THREE.SphereGeometry(0.4, 12, 10).translate(s * 0.55, 21.3, -1.55), 'dark', DARK]);
  P.push([tube(0.3, 0.44, 0.9, 0, -26.1, 0.8, 14), 'dark', DARK]);
  return { parts: P, body: F, props: [] };
}
const missileRow = (s, z, le) => [-0.35, 0.35].flatMap((q) => missile(s * 5.2 + q, le(5.2) - 1.6, z(5.2) - 1.25 - Math.abs(q) * 0.2, 5.2, 0.24, 0xb6babb)).concat([[boxAt(0.5, 3.4, 0.6, s * 5.2, le(5.2) - 1.8, z(5.2) - 0.75), 'paint', 0x42474b]]);

function b1b(d) {
  const F = [[21.5, 0.03, 0.03, -0.55], [20.2, 0.42, 0.42, -0.5], [18, 0.92, 1.0, -0.25], [15.4, 1.26, 1.42, 0.04], [12, 1.4, 1.55, 0.12], [7, 1.75, 1.52, 0.06, 2.4], [0, 2.0, 1.42, 0, 2.8], [-8, 1.75, 1.28, 0.02, 2.6], [-14, 1.15, 1.12, 0.12], [-19, 0.7, 0.8, 0.26], [-22.8, 0.16, 0.22, 0.42]];
  const P = [[loft(F, 32, 34), 'paint', d.paint]];
  for (const m of [false, true]) {
    const s = m ? -1 : 1;
    // the blended glove, the swinging outer wing, two engines side by side under each root
    P.push([wing([[0.9, 12.6, -11.0, 0.02, 0.1], [2.2, 9.4, -11.2, 0.02, 0.1], [4.2, 4.4, -10.4, 0.01, 0.1], [6.2, 0.7, -8.6, 0, 0.11]], m, 0.004), 'paint', d.paint]);
    P.push([wing([[5.6, 0.5, -6.6, 0, 0.11], [11, -4.2, -8.8, 0.02, 0.1], [17.4, -9.4, -11.9, 0.05, 0.09], [18.0, -10.2, -12.1, 0.05, 0.05]], m), 'paint', d.paint]);
    const N = [[-1.0, 1.5, 0.86, 0, 5], [-2.4, 1.58, 0.94, 0, 5], [-9, 1.58, 0.9, 0.02, 4], [-12.4, 1.46, 0.72, 0.05, 3.4]], g = loft(N, 26, 14); g.translate(s * 3.32, 0, -1.3); P.push([g, 'paint', d.paint]);
    for (const q of [-0.76, 0.76]) {
      const mt = new THREE.PlaneGeometry(1.34, 1.4); mt.rotateX(PI / 2); mt.rotateZ(PI); mt.translate(s * 3.32 + q, -0.97, -1.3); P.push([mt, 'dark', DARK]);
      P.push([tube(0.68, 0.58, 1.4, s * 3.32 + q, -12.9, -1.26, 20, true), 'metal', 0x5b534b], [disc(0.6, s * 3.32 + q, -12.5, -1.26, 20, false), 'dark', DARK]);
    }
    P.push([wing([[0.15, -16.2, -20.9, 3.4, 0.08], [6.5, -21.2, -23.2, 3.4, 0.07], [6.8, -21.7, -23.3, 3.4, 0.04]], m, 0), 'paint', d.paint]);
    const cv = wing([[1.0, 17.0, 15.6, -0.5, 0.07], [2.5, 15.9, 15.2, -0.95, 0.06]], m, 0); P.push([cv, 'paint', d.paint]);
  }
  P.push([fin([[0.6, -9.6, -20.4, 0.05], [1.8, -12.8, -20.8, 0.09], [7.2, -18.9, -22.1, 0.08], [7.7, -19.6, -22.2, 0.05]]), 'paint', d.paint]);
  P.push([patch(F, 16.7, 15.5, 40, 140, 0.03, 4, 14), 'glass', GLASS], [patch(F, 15.3, 14.6, 34, 56, 0.03), 'glass', GLASS], [patch(F, 15.3, 14.6, 124, 146, 0.03), 'glass', GLASS], [patch(F, 21.45, 18.6, 0, 360, 0.02, 8, 24), 'paint', 0x3a3f44]);
  return { parts: P, body: F, props: [] };
}
const SHAPES = { tu95, tu22m, h6, b52, b1b, ...shapes2({ loft, patch, wing, fin, tube, disc, boxAt, missile, DARK, GLASS, HOT, RADOME }), ...shapes3({ loft, patch, wing, fin, tube, disc, boxAt, DARK, GLASS }) };

// ------------------------------------------------------------------ putting it together
// a faint skin: panel lines, rivet rows, oil and soot streaks along the flow; it multiplies the paint
let skin = null;
function skinTexture() {
  if (skin) return skin;
  const N = 1024, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, N, N);
  let s = 11; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '120,120,110'},${0.015 + r() * 0.035})`; g.fillRect(r() * N, r() * N, 40 + r() * 160, 40 + r() * 200); }
  g.strokeStyle = 'rgba(0,0,0,0.26)'; g.lineWidth = 1.6;
  for (let i = 0, y = 0; y < N; i++, y += 70 + r() * 60) { g.beginPath(); g.moveTo(0, y); g.lineTo(N, y); g.stroke(); }
  for (let i = 0, x = 0; x < N; i++, x += 90 + r() * 90) { g.beginPath(); const y0 = r() * N; g.moveTo(x, y0); g.lineTo(x, y0 + N * (0.3 + r() * 0.5)); g.stroke(); }
  g.fillStyle = 'rgba(0,0,0,0.13)'; for (let i = 0; i < 900; i++) { const x = Math.floor(r() * 16) * 64 + 6, y = r() * N; g.fillRect(x, y, 1.6, 1.6); }
  for (let i = 0; i < 70; i++) { const x = r() * N, y = r() * N, l = 60 + r() * 220, q = g.createLinearGradient(0, y, 0, y + l); q.addColorStop(0, `rgba(30,26,20,${0.05 + r() * 0.12})`); q.addColorStop(1, 'rgba(30,26,20,0)'); g.fillStyle = q; g.fillRect(x, y, 3 + r() * 9, l); }
  skin = new THREE.CanvasTexture(c); skin.wrapS = skin.wrapT = THREE.RepeatWrapping; skin.encoding = THREE.sRGBEncoding; skin.anisotropy = 4;
  return skin;
}
// merge geometries into one, non indexed, with vertex colours and box-projected UVs
export function fuse(list) {
  let n = 0; const flat = list.map(([g, , col]) => { const q = g.index ? g.toNonIndexed() : g; if (!q.attributes.normal) q.computeVertexNormals(); n += q.attributes.position.count; return [q, new THREE.Color(col).convertSRGBToLinear()]; });
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  let o = 0;
  for (const [g, c] of flat) {
    const p = g.attributes.position.array, q = g.attributes.normal.array, m = g.attributes.position.count;
    pos.set(p, o * 3); nor.set(q, o * 3);
    for (let i = 0; i < m; i += 3) {
      const nx = Math.abs(q[i * 3] + q[i * 3 + 3] + q[i * 3 + 6]), nz = Math.abs(q[i * 3 + 2] + q[i * 3 + 5] + q[i * 3 + 8]);
      for (let k = i; k < i + 3; k++) { uv[(o + k) * 2] = (nx > nz ? p[k * 3 + 2] : p[k * 3]) / 12; uv[(o + k) * 2 + 1] = -p[k * 3 + 1] / 12; col[(o + k) * 3] = c.r; col[(o + k) * 3 + 1] = c.g; col[(o + k) * 3 + 2] = c.b; }
    }
    o += m;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.computeBoundingSphere();
  return g;
}
// one propeller of four blades (a contra pair has two turning against each other)
function blades(R) {
  const L = [];
  for (let k = 0; k < 4; k++) { const b = wing([[0.45, 0.16, -0.16, 0, 0.16], [R * 0.6, 0.2, -0.2, 0, 0.08], [R, 0.1, -0.1, 0, 0.05]], false, 0); b.rotateX(0.75); b.rotateY(k * PI / 2); L.push([b, 'dark', 0x24282b]); }
  return fuse(L);
}
const BAYS = {
  tu95: [[0, 0.85, 2.4, -5.6, -1.42]], tu22m: [[0, 0.8, 2.6, -4.6, -1.4]], h6: [[0, 0.75, 2.6, -4.2, -1.22]], b52: [[0, 0.95, 4.2, -4.4, -1.62]], b1b: [[0, 0.95, 7.6, 1.4, -1.42], [0, 0.95, -1.2, -7.0, -1.3]],
  b2: [[-1.55, 0.85, 3.4, -3.0, -1.26], [1.55, 0.85, 3.4, -3.0, -1.26]], b21: [[0, 1.2, 3.8, -2.0, -1.4]], h20: [[0, 1.4, 3.8, -2.6, -1.38]], tu160: [[0, 0.95, 9.2, -2.0, -1.42], [0, 0.95, -4.4, -13.6, -1.3]], vulcan: [[0, 0.75, 6.6, -2.0, -1.38]], tornado: [],
};
const cache = {};
function kit(key) {
  if (cache[key]) return cache[key];
  const d = BOMBER_DESIGNS[key], S = SHAPES[key](d), by = {};
  for (const p of S.parts) (by[p[1]] = by[p[1]] || []).push(p);
  return (cache[key] = { d, S, geo: Object.fromEntries(Object.entries(by).map(([k, l]) => [k, fuse(l)])), blade: S.props.length ? blades(S.propR) : null });
}
// where the wheels of a leg sit
const wheels = (n) => (n === 1 ? [[0, 0]] : n === 2 ? [[-0.32, 0], [0.32, 0]] : n === 6 ? [-1.32, 0, 1.32].flatMap((y) => [[-0.6, y], [0.6, y]]) : n === 8 ? [-0.55, 0.55].flatMap((y) => [-0.62, -0.24, 0.24, 0.62].map((x) => [x, y])) : [[-0.5, 0.7], [0.5, 0.7], [-0.5, -0.7], [0.5, -0.7]]);
// two-tone camouflage: big wavy patches, one tile 40 m wide (the UVs repeat every 12 m)
const blotch = (x, y) => Math.sin(x * 0.29 + 1.3 * Math.sin(y * 0.21 + 0.6)) + Math.sin(y * 0.36 + 1.1 * Math.sin(x * 0.24) + 1.9) + 0.35 * Math.sin(x * 0.9 + y * 0.7);
const camos = {};
function camoOf(d, env) {
  const k = d.camo.join();
  if (!camos[k]) {
    const N = 1024, L = 40, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), im = g.createImageData(N, N), rgb = d.camo.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = rgb[blotch((i / N - 0.5) * L, (0.5 - j / N) * L) > 0.05 ? 0 : 1], o = (j * N + i) * 4, n = (Math.random() - 0.5) * 7; for (let e = 0; e < 3; e++) im.data[o + e] = q[e] + n; im.data[o + 3] = 255; }
    g.putImageData(im, 0, 0); g.strokeStyle = 'rgba(0,0,0,0.2)'; g.lineWidth = 1; for (let y = 12; y < N; y += 34 + (y % 7) * 5) { g.beginPath(); g.moveTo(0, y); g.lineTo(N, y); g.stroke(); } for (let x = 9; x < N; x += 58 + (x % 5) * 11) { g.beginPath(); g.moveTo(x, (x * 37) % N); g.lineTo(x, (x * 37) % N + N * 0.45); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(12 / L, 12 / L); t.offset.set(0.5, 0.5); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    camos[k] = new THREE.MeshStandardMaterial({ map: t, roughness: 0.72, metalness: 0.08, side: THREE.DoubleSide, envMapIntensity: 0.25 });
  }
  if (env && camos[k].envMap !== env) { camos[k].envMap = env; camos[k].needsUpdate = true; }
  return camos[k];
}
let mats = null;
function materials(env) {
  if (!mats) mats = {
    paint: new THREE.MeshStandardMaterial({ vertexColors: true, map: skinTexture(), roughness: 0.66, metalness: 0.12, side: THREE.DoubleSide, envMapIntensity: 0.3 }),
    dark: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.15, side: THREE.DoubleSide }),
    glass: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.06, metalness: 0.9, envMapIntensity: 1.5, side: THREE.DoubleSide }),
    metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.75, side: THREE.DoubleSide, envMapIntensity: 0.8 }),
    tyre: new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.9 }), leg: new THREE.MeshStandardMaterial({ color: 0xc9cdd0, roughness: 0.4, metalness: 0.5 }),
    bay: new THREE.MeshStandardMaterial({ color: 0xb9bfb4, roughness: 0.85, side: THREE.BackSide }), bayDark: new THREE.MeshBasicMaterial({ color: 0x0b0d0e }), door: new THREE.MeshStandardMaterial({ color: 0xc2c8c2, roughness: 0.7, side: THREE.DoubleSide }),
    blur: new THREE.MeshBasicMaterial({ color: 0x20242a, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }),
  };
  if (env) for (const m of Object.values(mats)) if (m.isMeshStandardMaterial && m.envMap !== env) { m.envMap = env; m.needsUpdate = true; }
  return mats;
}
// (parked ones in the targeting camera's infrared picture: warm)
export function hotBombers(on) { const m = materials(null).paint; m.emissive.setHex(on ? 0xffffff : 0x000000); m.emissiveIntensity = on ? 0.28 : 1; }
// flying: { model, parts, gear } like proc.js buildProc.  Its propellers: model.userData.props [{ o, dir }]
export function buildBomber(key, env, decalMat = null) {
  const K = kit(key), m = materials(env), model = new THREE.Group(), gear = [], props = [], d = K.d;
  for (const [k, g] of Object.entries(K.geo)) model.add(new THREE.Mesh(g, k === 'camo' ? camoOf(d, env) : m[k]));
  for (const [x, y, z] of K.S.props) for (const [dy, dir] of [[0.12, 1], [0.78, -1]]) {
    const o = new THREE.Group(); o.position.set(x, y + dy, z); o.add(new THREE.Mesh(K.blade, m.dark));
    const dsc = new THREE.Mesh(new THREE.CircleGeometry(K.S.propR, 36).rotateX(PI / 2), m.blur); dsc.renderOrder = 3; o.add(dsc);
    model.add(o); props.push({ o, dir });
  }
  for (const [x, y, z, l, r, fold, n] of d.gear) {
    const pivot = new THREE.Group(); pivot.position.set(x, y, z);
    pivot.add(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, l, 10).rotateX(PI / 2).translate(0, 0, -l / 2), m.leg));
    for (const [wx, wy] of wheels(n)) pivot.add(new THREE.Mesh(new THREE.CylinderGeometry(r, r, r * 0.55, 18).rotateZ(PI / 2).translate(wx, wy, -l), m.tyre));
    model.add(pivot); gear.push({ o: pivot, rest: pivot.quaternion.clone(), angle: fold * DEG, door: false, hide: true });
  }
  // the bomb bays: [x of the middle, half width, front y, back y, z of the belly] - an opening (dark) and two doors
  const bays = [];
  for (const [x, w, y0, y1, z] of BAYS[key] || []) {
    const L = y0 - y1, hole = new THREE.Group(), box = new THREE.BoxGeometry(w * 2, L, 1.1); box.translate(x, (y0 + y1) / 2, z + 0.5);
    const inn = new THREE.Mesh(box, m.bay); hole.add(inn); const lip = new THREE.Mesh(new THREE.PlaneGeometry(w * 2, L).rotateX(PI).translate(x, (y0 + y1) / 2, z - 0.04), m.bayDark); hole.add(lip); hole.visible = false; model.add(hole);
    const doors = [-1, 1].map((s) => { const h = new THREE.Group(), g = new THREE.BoxGeometry(w, L, 0.06); g.translate(-s * w / 2, 0, -0.03); h.add(new THREE.Mesh(g, m.door)); h.position.set(x + s * w, (y0 + y1) / 2, z - 0.05); h.visible = false; model.add(h); return { h, s }; });
    bays.push({ hole, doors });
  }
  model.userData.bombBays = bays;
  if (decalMat) for (const g of marks(K)) { const q = new THREE.Mesh(g, decalMat); q.renderOrder = 1; model.add(q); }
  model.userData.props = props;
  // a helicopter's rotors: they turn about their mast
  const rotors = [];
  for (const { p: at, R, n, dir } of K.S.rotors || []) {
    const o = new THREE.Group(), L = []; o.position.set(...at); for (let k = 0; k < n; k++) { const b = wing([[0.4, 0.12, -0.12, 0, 0.3], [1.1, 0.27, -0.27, 0, 0.1], [R, 0.24, -0.24, 0.12, 0.07]], false, 0); b.rotateZ(k * 2 * PI / n); L.push([b, 'dark', 0x2b2e2c]); }
    L.push([new THREE.CylinderGeometry(0.34, 0.34, 0.26, 14).rotateX(PI / 2), 'dark', 0x343835]); o.add(new THREE.Mesh(fuse(L), m.dark)); const q = new THREE.Mesh(new THREE.CircleGeometry(R, 40), m.blur); q.renderOrder = 3; o.add(q); model.add(o); rotors.push({ o, dir });
  }
  model.userData.rotors = rotors;
  return { model, parts: {}, gear };
}
// the national markings: on the fin (Russia) or the rear fuselage, and on the wings
function marks(K) {
  const d = K.d, w = d.wing, out = [], s = 2.0, f = K.S.body;
  if (K.S.marks) {                                             // (bombers2.js gives them one by one)
    for (const { p: at, s: size, up, side } of K.S.marks) { const p = new THREE.PlaneGeometry(size, size); if (side) { p.rotateY(PI / 2); p.rotateX(PI / 2); if (side < 0) p.rotateZ(PI); } else if (!up) p.rotateY(PI); p.translate(...at); out.push(p); }
    return out;
  }
  const t = 0.62, wx = lerp(w.x0, w.x1, t), wy = (lerp(w.root[0], w.tip[0], t) + lerp(w.root[1], w.tip[1], t)) / 2, chord = lerp(w.root[0] - w.root[1], w.tip[0] - w.tip[1], t);
  const zz = (key) => ({ tu95: 0.32 - (wx - 1.4) * 0.044, tu22m: -0.28, h6: 0.12 - (wx - 1.2) * 0.05, b52: 1.42 + (wx - 1.5) * 0.022 + ((wx / 28) ** 2) * 0.55, b1b: 0.02 }[key]);
  const key = Object.keys(BOMBER_DESIGNS).find((k) => BOMBER_DESIGNS[k] === d), size = Math.min(s, chord * 0.6);
  for (const sx of [-1, 1]) for (const up of d.nation === 'us' ? (sx < 0 ? [1] : [-1]) : [1, -1]) { const p = new THREE.PlaneGeometry(size, size); if (up < 0) p.rotateY(PI); p.translate(sx * wx, wy, zz(key) + up * (chord * 0.055 + 0.03)); out.push(p); }
  const fy = { tu95: -20.6, tu22m: -17.6, h6: -14.6, b52: -14.5, b1b: -19.2 }[key], onFin = d.nation !== 'us', fz = onFin ? { tu95: 5.0, tu22m: 4.6, h6: 3.8 }[key] : 0.5;
  for (const sx of [-1, 1]) {
    const p = new THREE.PlaneGeometry(1.7, 1.7); p.rotateY(PI / 2); p.rotateX(PI / 2); if (sx < 0) p.rotateZ(PI);
    let half = 0.2; if (!onFin) { for (let i = 0; i < f.length - 1; i++) if (fy <= f[i][0] && fy >= f[i + 1][0]) half = lerp(f[i][1], f[i + 1][1], (f[i][0] - fy) / (f[i][0] - f[i + 1][0])) + 0.03; }
    p.translate(sx * half, fy, fz); out.push(p);
  }
  return out;
}
// parked: { geo, mat, z } - one mesh with everything, wheels down; z: how high its origin sits over the concrete
export function parkedBomber(key) {
  const K = kit(key), d = K.d;
  if (!K.parked) {
    const L = K.S.parts.map(([g, k, c]) => [g.clone(), k, c]);
    for (const [x, y, z, l, r, , n] of d.gear) {
      L.push([new THREE.CylinderGeometry(0.13, 0.15, l, 8).rotateX(PI / 2).translate(x, y, z - l / 2), 'metal', 0xc9cdd0]);
      for (const [wx, wy] of wheels(n)) L.push([new THREE.CylinderGeometry(r, r, r * 0.55, 14).rotateZ(PI / 2).translate(x + wx, y + wy, z - l), 'dark', 0x141414]);
    }
    for (const [x, y, z] of K.S.props) for (const dy of [0.12, 0.78]) { const b = K.blade.clone(); b.translate(x, y + dy, z); L.push([b, 'dark', 0x24282b]); }
    K.parked = fuse(L);
    if (d.camo) {                                              // (one material for all parked ones: the camouflage goes into the corners' colours)
      const P = K.parked.attributes.position.array, C = K.parked.attributes.color.array, q = d.camo.map((h) => new THREE.Color(h).convertSRGBToLinear());
      for (let i = 0; i < P.length; i += 3) if (C[i] > 0.98 && C[i + 1] > 0.98) { const e = q[blotch(P[i], P[i + 1]) > 0.05 ? 0 : 1]; C[i] = e.r; C[i + 1] = e.g; C[i + 2] = e.b; }
    }
    K.z = Math.max(...d.gear.map(([, , z, l, r]) => l + r - z));
  }
  return { geo: K.parked, mat: materials(null).paint, z: K.z };
}
// a bomber seen from above (nose up), for the displays: { px, half (metres from the middle to the edge), y0 (the middle), fill, line }:
// two white pictures, `tint` gives them in a colour
const VIEWS = new Map();
export function topView(key, px = 320) {
  if (VIEWS.has(key)) return VIEWS.get(key);
  const K = kit(key), box = [1e9, -1e9, 1e9, -1e9], tris = [];
  for (const [g] of K.S.parts) {
    const p = g.attributes.position.array, ix = g.index ? g.index.array : null, n = ix ? ix.length : p.length / 3;
    for (let i = 0; i < n; i += 3) {
      const t = []; for (let k = 0; k < 3; k++) { const j = (ix ? ix[i + k] : i + k) * 3; t.push(p[j], p[j + 1]); box[0] = Math.min(box[0], p[j]); box[1] = Math.max(box[1], p[j]); box[2] = Math.min(box[2], p[j + 1]); box[3] = Math.max(box[3], p[j + 1]); }
      const a = (t[2] - t[0]) * (t[5] - t[1]) - (t[4] - t[0]) * (t[3] - t[1]);
      if (Math.abs(a) > 1e-5) tris.push(a > 0 ? t : [t[0], t[1], t[4], t[5], t[2], t[3]]);          // (all the same way round: they add up to one shape)
    }
  }
  const half = Math.max(box[1] - box[0], box[3] - box[2]) / 2 * 1.04, y0 = (box[2] + box[3]) / 2, k = px / 2 / half;
  const make = () => { const c = document.createElement('canvas'); c.width = c.height = px; return [c, c.getContext('2d')]; };
  const [fill, f] = make(); f.fillStyle = '#fff'; f.beginPath();
  for (const t of tris) { f.moveTo(px / 2 + t[0] * k, px / 2 - (t[1] - y0) * k); f.lineTo(px / 2 + t[2] * k, px / 2 - (t[3] - y0) * k); f.lineTo(px / 2 + t[4] * k, px / 2 - (t[5] - y0) * k); f.closePath(); }
  f.fill();
  const [line, l] = make(), w = px / 110;
  for (let i = 0; i < 12; i++) l.drawImage(fill, Math.cos(i * PI / 6) * w, Math.sin(i * PI / 6) * w);
  l.globalCompositeOperation = 'destination-out'; l.drawImage(fill, 0, 0); l.globalCompositeOperation = 'source-over';
  const V = { px, half, y0, fill, line, cols: new Map(), tint(color, what = 'fill') {
    const id = what + color; let c = this.cols.get(id);
    if (!c) { const [e, x] = make(); x.drawImage(this[what], 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, px, px); this.cols.set(id, c = e); }
    return c;
  } };
  VIEWS.set(key, V); return V;
}
