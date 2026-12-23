// What stands on the ground and sails on the sea, drawn (ground.js moves it, sites.js lays it out): low-poly models built
// in code - one merged, vertex-coloured mesh per unit, plus the part that turns (turret, launcher, radar aerial).
// Each side has its own vehicles and paint: the Russian and Chinese ones olive or grey-green, yours sand coloured.
// A destroyed unit goes burnt black, its turret knocked askew; a ship heels over and settles.
// Also the scenery of the target areas (runway, apron, tower, chimneys, tank berms), the wakes of the ships and the
// stores themselves (bombs, pods, guided weapons: storeModel, used by render.js).
import { THREE, V, clamp } from './util.js';
import { loft, wing, fin, patch, fuse, parkedBomber, isBomberModel } from './bombers.js';

const PI = Math.PI;
const PAL = {
  ru: { a: [0.39, 0.41, 0.27], b: [0.3, 0.32, 0.21], c: [0.46, 0.46, 0.32] },
  cn: { a: [0.44, 0.47, 0.4], b: [0.33, 0.36, 0.31], c: [0.5, 0.52, 0.43] },
  eu: { a: [0.4, 0.44, 0.32], b: [0.3, 0.34, 0.24], c: [0.46, 0.48, 0.36] },
  us: { a: [0.62, 0.55, 0.41], b: [0.5, 0.44, 0.32], c: [0.66, 0.6, 0.47] },
};
const TRACK = [0.11, 0.11, 0.1], STEEL = [0.2, 0.21, 0.2], CONCRETE = [0.46, 0.46, 0.42], SAND = [0.52, 0.46, 0.34], GLASS = [0.08, 0.11, 0.14], TUBE = [0.44, 0.46, 0.4], WHITE = [0.78, 0.79, 0.77],
  HULL = [0.38, 0.41, 0.44], HULL_D = [0.24, 0.26, 0.29], DECK = [0.27, 0.29, 0.3], RUST = [0.34, 0.17, 0.12], GREY = [0.52, 0.54, 0.56];

function part(geo, col, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (rx || ry || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'XYZ')));
  g.translate(x, y, z);
  // the colours above are sRGB (as picked by eye); vertex colours are read as linear, so convert them
  const n = g.attributes.position.count, c = new Float32Array(n * 3), r = col[0] ** 2.2, gg = col[1] ** 2.2, b = col[2] ** 2.2;
  for (let i = 0; i < n; i++) { c[i * 3] = r; c[i * 3 + 1] = gg; c[i * 3 + 2] = b; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
const box = (w, l, h, col, x = 0, y = 0, z = 0, rz = 0, rx = 0) => part(new THREE.BoxGeometry(w, l, h), col, x, y, z + h / 2, rx, 0, rz);
const cylY = (r, L, col, x, y, z, seg = 8, r2 = r) => part(new THREE.CylinderGeometry(r2, r, L, seg), col, x, y + L / 2, z);          // lies along Y from y on
const cylZ = (r, h, col, x, y, z, seg = 14, r2 = r) => part(new THREE.CylinderGeometry(r2, r, h, seg), col, x, y, z + h / 2, PI / 2);       // stands up from z on
const wheel = (r, w, col, x, y, z) => part(new THREE.CylinderGeometry(r, r, w, 12), col, x, y, z, 0, 0, PI / 2);
// a side profile [(y, z)...] with a width (a hull with sloped plates, a turret)
function plate(pts, w, col, x = 0) {
  const s = new THREE.Shape(pts.map(([y, z]) => new THREE.Vector2(y, z))), g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false });
  g.translate(0, 0, -w / 2); g.applyMatrix4(new THREE.Matrix4().makeBasis(V(0, 1, 0), V(0, 0, 1), V(1, 0, 0)));
  return part(g, col, x, 0, 0);
}
// a plan outline [(x, y)...] with a height from z
function slab(pts, h, col, z = 0) { const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: h, bevelEnabled: false }); return part(g, col, 0, 0, z); }
const mirrored = (pts) => [...pts, ...pts.slice().reverse().map(([x, y]) => [-x, y])];
function merge(parts) {
  let n = 0;
  for (const p of parts) n += p.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const p of parts) {
    if (!p.attributes.normal) p.computeVertexNormals();
    pos.set(p.attributes.position.array, o * 3); nor.set(p.attributes.normal.array, o * 3); col.set(p.attributes.color.array, o * 3);
    o += p.attributes.position.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}

// the missile itself, along +Y from its nozzle: an Iskander, or a DF-17 with its flat glider on top
function missileParts(cn) {
  const G = cn ? [0.4, 0.43, 0.37] : [0.42, 0.44, 0.36], D = [0.16, 0.17, 0.15], r = cn ? 0.5 : 0.46, P = [cylY(r, cn ? 7.4 : 4.6, G, 0, 0.4, 0, 16), cylY(r * 0.72, 0.4, D, 0, 0, 0, 14, r * 0.62), cylY(r * 1.03, 0.16, D, 0, 1.5, 0, 16)];
  if (cn) P.push(cylY(r, 0.8, D, 0, 7.8, 0, 16, r * 0.8), part(new THREE.ConeGeometry(0.62, 3.0, 4), [0.3, 0.32, 0.3], 0, 10.0, 0, 0, PI / 4)); else P.push(cylY(r, 2.0, G, 0, 5.0, 0, 16, r * 0.34), cylY(r * 0.34, 0.45, D, 0, 7.0, 0, 12, 0.02));
  for (let k = 0; k < 4; k++) { const a = k * PI / 2 + PI / 4, g = new THREE.BoxGeometry(0.55, 0.8, 0.05); g.translate(r + 0.2, 0.75, 0); g.rotateY(a); P.push(part(g, D)); }
  return P;
}
const SHOT = {};
export const missileGeo = (foe) => SHOT[foe === 'cn' ? 'cn' : 'ru'] || (SHOT[foe === 'cn' ? 'cn' : 'ru'] = merge(missileParts(foe === 'cn')).translate(0, -3.8, 0));

// ------------------------------------------------------------------ the vehicles
// +Y is the unit's front, +Z up; each: body (fixed) and top (turns: turret, launcher, aerial), top at `pivot`
const tracks = (L, w, gap, h = 0.95) => [-1, 1].flatMap((s) => [plate([[-L / 2 + 0.3, 0.02], [L / 2 - 0.5, 0.02], [L / 2, h * 0.62], [L / 2 - 0.35, h], [-L / 2 + 0.2, h], [-L / 2, h * 0.55]], w, TRACK, s * gap),
  ...Array.from({ length: Math.round(L / 1.1) }, (_, i) => wheel(0.33, w + 0.06, STEEL, s * gap, -L / 2 + 0.85 + i * (L - 1.7) / (Math.round(L / 1.1) - 1), 0.36))]);
const wheels = (ys, x, r, w = 0.42) => ys.flatMap((y) => [wheel(r, w, TRACK, -x, y, r), wheel(r, w, TRACK, x, y, r)]);

const MAKE = {
  tank(P, pw) {
    if (pw === 'us' || pw === 'eu') return {          // M1 / Leopard 2: a big angular turret
      body: merge([...tracks(7.7, 0.64, 1.5), plate([[-3.85, 0.75], [-3.7, 1.55], [2.2, 1.5], [3.95, 1.05], [3.5, 0.5], [-3.5, 0.5]], 2.5, P.a), box(3.62, 6.9, 0.1, P.a, 0, -0.2, 1.32), box(0.08, 6.4, 0.62, P.b, -1.86, -0.2, 0.72), box(0.08, 6.4, 0.62, P.b, 1.86, -0.2, 0.72), box(2.4, 1.0, 0.16, P.b, 0, -2.9, 1.5)]),
      top: merge([slab(mirrored([[0, 2.0], [0.9, 1.9], [1.62, 0.5], [1.72, -1.6], [1.3, -2.9], [0, -2.9]]), 0.78, P.a, 0), box(1.0, 0.9, 0.3, P.b, 0.62, -0.5, 0.78), box(0.5, 0.6, 0.42, P.b, -0.75, 0.1, 0.78), cylY(0.09, 4.7, STEEL, 0, 1.9, 0.4), cylY(0.15, 0.7, P.b, 0, 3.6, 0.4), box(2.8, 0.7, 0.5, P.b, 0, -3.15, 0.15), cylY(0.035, 1.1, STEEL, 0.62, -0.2, 1.25, 5)]),
      pivot: [0, -0.1, 1.44], dead: [0.12, 0.35, 0.25] };
    return {                                                                      // T-90 / Type 99: low and round, with reactive armour
      body: merge([...tracks(6.7, 0.6, 1.42, 0.9), plate([[-3.35, 0.7], [-3.2, 1.3], [1.9, 1.28], [3.4, 0.86], [2.9, 0.42], [-3.0, 0.42]], 2.3, P.a), box(3.4, 6.1, 0.1, P.a, 0, -0.1, 1.14), box(0.08, 5.6, 0.55, P.c, -1.74, 0, 0.62), box(0.08, 5.6, 0.55, P.c, 1.74, 0, 0.62), box(2.4, 1.1, 0.14, P.c, 0, 2.2, 1.1, 0, -0.32),
        part(new THREE.CylinderGeometry(0.26, 0.26, 1.2, 10), P.b, 0.7, -3.4, 1.15, 0, 0, PI / 2), part(new THREE.CylinderGeometry(0.26, 0.26, 1.2, 10), P.b, -0.7, -3.4, 1.15, 0, 0, PI / 2)]),
      top: merge([part(new THREE.CylinderGeometry(1.0, 1.42, 0.62, 12), P.a, 0, 0, 0.31, PI / 2), slab([[-1.4, 0.5], [-0.35, 1.7], [0.35, 1.7], [1.4, 0.5], [0.9, 0.2], [-0.9, 0.2]], 0.52, P.c, 0.05), box(1.7, 0.9, 0.42, P.b, 0, -1.35, 0.14), cylZ(0.36, 0.22, P.b, -0.55, -0.15, 0.6, 10), box(0.4, 0.4, 0.3, STEEL, 0.6, 0.35, 0.6),
        cylY(0.085, 4.9, STEEL, 0, 1.5, 0.32), cylY(0.14, 0.7, P.b, 0, 3.3, 0.32), cylY(0.035, 1.2, STEEL, -0.55, 0, 0.95, 5)]),
      pivot: [0, 0.2, 1.24], dead: [0.3, 0.45, 0.25] };
  },
  ifv(P, pw) {
    const us = pw === 'us' || pw === 'eu', H = us ? 1.95 : 1.55;
    return { body: merge([...tracks(6.2, 0.5, 1.28, 0.85), plate([[-3.1, 0.55], [-3.1, H], [1.5, H], [3.15, H * 0.62], [2.9, 0.45]], 2.9, P.a), box(3.1, 4.8, 0.55, P.b, 0, -0.5, 0.72), box(2.2, 0.08, 1.1, P.b, 0, -3.14, 0.65), box(0.7, 0.7, 0.14, P.b, -0.7, 1.2, H - 0.05)]),
      top: merge([part(new THREE.CylinderGeometry(0.7, 0.95, 0.55, 10), P.a, 0, 0, 0.27, PI / 2), box(0.9, 1.0, 0.3, P.b, 0, -0.3, 0.4), cylY(0.05, 2.7, STEEL, 0, 0.7, 0.3, 6), box(0.36, 1.1, 0.34, us ? P.c : TUBE, us ? -1.0 : 0.3, 0.1, 0.32)]), pivot: [0, -0.4, H], dead: [0.25, 0.3, 0.2] };
  },
  truck(P) {
    return { body: merge([box(2.3, 7.0, 0.3, STEEL, 0, 0, 0.8), plate([[1.25, 1.05], [1.25, 2.75], [2.55, 2.75], [2.95, 1.85], [3.55, 1.75], [3.55, 1.05]], 2.35, P.a), box(2.05, 0.06, 0.62, GLASS, 0, 2.86, 1.95, 0, -0.42), box(0.04, 0.8, 0.5, GLASS, -1.19, 2.0, 1.98), box(0.04, 0.8, 0.5, GLASS, 1.19, 2.0, 1.98),
      box(2.4, 4.4, 0.6, P.b, 0, -1.2, 1.05), part(new THREE.CylinderGeometry(1.2, 1.2, 4.4, 12, 1, false, -PI / 2, PI), P.c, 0, -1.2, 1.65), ...wheels([2.4, -0.9, -2.3], 1.05, 0.55)]), top: null, pivot: [0, 0, 0] };
  },
  sam(P, pw) {
    if (pw === 'us') return {                         // Avenger: two boxes of Stingers on a Humvee
      body: merge([box(2.2, 4.7, 0.5, P.a, 0, 0, 0.55), plate([[0.1, 1.0], [0.1, 1.85], [1.2, 1.85], [1.6, 1.2], [2.35, 1.1], [2.35, 0.8]], 2.1, P.a), box(1.9, 0.06, 0.5, GLASS, 0, 1.45, 1.3, 0, -0.5), box(2.2, 2.0, 0.35, P.b, 0, -1.2, 1.0), ...wheels([1.55, -1.5], 0.95, 0.48)]),
      top: merge([cylZ(0.55, 0.7, P.b, 0, 0, 0, 10), box(0.7, 0.8, 0.8, P.a, 0, 0.1, 0.55), ...[-1, 1].flatMap((s) => [box(0.62, 1.5, 0.62, P.b, s * 0.85, 0, 0.75), ...[0, 1].flatMap((i) => [0, 1].map((k) => cylY(0.08, 0.06, STEEL, s * 0.85 + (i - 0.5) * 0.28, 0.75, 0.93 + k * 0.28)))])]), pivot: [0, -1.2, 1.35], elevate: true, dead: [0.15, 0.3, 0.1] };
    return { body: merge([...tracks(6.2, 0.5, 1.22, 0.85), plate([[-3.1, 0.5], [-3.0, 1.5], [2.1, 1.5], [3.1, 0.95], [2.9, 0.5]], 2.5, P.a), box(1.6, 1.4, 0.55, P.b, 0, 1.6, 1.45)]),
      top: merge([part(new THREE.CylinderGeometry(0.75, 0.85, 0.6, 12), P.b, 0, 0, 0.3, PI / 2), box(0.3, 0.6, 1.2, P.a, 0, 0, 0.5), box(2.8, 0.3, 0.26, STEEL, 0, 0, 1.2), ...[-1, 1].flatMap((s) => [box(0.42, 2.4, 0.42, TUBE, s * 0.85, 0, 1.05), box(0.42, 2.4, 0.42, TUBE, s * 1.32, 0, 1.05)]), box(0.5, 0.2, 0.4, STEEL, 0, 0.35, 1.35)]), pivot: [0, -1.1, 1.5], elevate: true, dead: [0.15, 0.3, 0.1] };
  },
  // a launcher vehicle of a long range battery: the tubes lie on the truck and stand up when there is a target
  lsam(P, pw) {
    const us = pw === 'us', chassis = [box(2.7, us ? 9.4 : 12.4, 0.4, STEEL, 0, 0, 0.95), ...wheels(us ? [3.6, 2.2, -2.6, -4.0] : [4.8, 3.2, -2.4, -4.1], 1.22, 0.66, 0.5), plate(us ? [[2.6, 1.3], [2.6, 3.0], [3.9, 3.0], [4.6, 2.2], [4.8, 1.3]] : [[4.2, 1.3], [4.2, 2.9], [5.6, 2.9], [6.4, 2.1], [6.5, 1.3]], 2.7, P.a), box(2.4, 0.06, 0.7, GLASS, 0, us ? 4.35 : 6.1, 2.1, 0, -0.5)];
    if (us) return { body: merge([...chassis, box(2.6, 5.6, 0.5, P.b, 0, -1.8, 1.3), box(1.4, 1.2, 0.9, P.a, 0, 1.6, 1.4)]),
      top: merge([0, 1].flatMap((i) => [0, 1].map((k) => box(1.08, 5.6, 1.0, P.a, (i - 0.5) * 1.14, 1.8, 0.1 + k * 1.05))).concat([0, 1].flatMap((i) => [0, 1].map((k) => box(0.96, 0.06, 0.88, WHITE, (i - 0.5) * 1.14, 4.62, 0.16 + k * 1.05))))), pivot: [0, -4.0, 1.9], elevate: true, still: true, maxPitch: 0.66, dead: [0.05, 0.12, 0.04] };
    return { body: merge([...chassis, box(2.6, 7.6, 0.45, P.b, 0, -1.6, 1.3), box(2.5, 1.5, 1.1, P.a, 0, 3.1, 1.4)]),
      top: merge([0, 1].flatMap((i) => [0, 1].flatMap((k) => [cylY(0.48, 7.6, P.a, (i - 0.5) * 1.06, 0, 0.5 + k * 1.04, 12), cylY(0.52, 0.3, P.b, (i - 0.5) * 1.06, 7.4, 0.5 + k * 1.04, 12), cylY(0.52, 0.25, P.b, (i - 0.5) * 1.06, 2.4, 0.5 + k * 1.04, 12)]))), pivot: [0, -5.6, 1.75], elevate: true, still: true, maxPitch: 1.5, dead: [0.05, 0.1, 0.05] };
  },
  // a ballistic missile launcher (scud.js): an eight wheeler with its missile lying in the open roof; it stands up to fire
  tel(P, pw) {
    const cn = pw === 'cn', L = cn ? 14.6 : 13, h = L / 2, W = cn ? [5.6, 4.1, 2.6, -3.2, -4.7] : [4.8, 3.2, -2.7, -4.3];
    return { body: merge([box(2.7, L - 0.4, 0.42, STEEL, 0, 0, 0.98), ...wheels(W, 1.24, 0.68, 0.52), plate([[h - 2.7, 1.3], [h - 2.7, 3.05], [h - 0.9, 3.05], [h - 0.15, 2.2], [h, 1.3]], 2.95, P.a), part(new THREE.BoxGeometry(2.6, 0.05, 0.98), GLASS, 0, h - 0.5, 2.68, 0.724), box(0.05, 0.95, 0.6, GLASS, -1.49, h - 1.7, 2.2), box(0.05, 0.95, 0.6, GLASS, 1.49, h - 1.7, 2.2), box(2.5, 0.12, 0.4, P.b, 0, h - 0.02, 1.35), ...[-1, 1].flatMap((s) => [box(0.42, 0.06, 0.26, WHITE, s * 1.05, h + 0.02, 1.5), box(0.1, 0.3, 0.55, STEEL, s * 1.68, h - 0.8, 2.35)]), ...[-1, 1].flatMap((s) => [0, 1, 2, 3].map((i) => box(0.05, 0.05, 1.5, P.b, s * 1.5, -h + 1.4 + i * 2.4, 1.38))),
      ...[-1, 1].flatMap((s) => [box(0.62, L - 3.6, 1.65, P.a, s * 1.17, -1.5, 1.3), box(0.08, L - 4.4, 0.5, P.b, s * 1.5, -1.5, 1.75), box(0.5, 0.5, 1.0, STEEL, s * 1.25, -h + 0.7, 0.2), box(0.5, 0.5, 1.0, STEEL, s * 1.25, 0.1, 0.2)]), box(1.75, L - 4.2, 0.2, P.b, 0, -1.6, 1.32), box(2.9, 0.7, 1.7, P.b, 0, h - 3.2, 1.3)]),
      top: merge([box(0.5, cn ? 8.6 : 6.6, 0.3, STEEL, 0, cn ? 4.6 : 3.6, -0.72), missileParts(cn)].flat()), pivot: [0, -h + 0.8, 2.35], still: true, elevate: true, maxPitch: PI / 2, dead: [0.25, 0.12, 0.1] };
  },
  fcr(P) {
    return { body: merge([box(2.6, 10.6, 0.4, STEEL, 0, 0, 0.95), ...wheels([3.9, 2.4, -2.2, -3.8], 1.2, 0.64, 0.48), plate([[3.2, 1.3], [3.2, 2.9], [4.6, 2.9], [5.4, 2.1], [5.5, 1.3]], 2.6, P.a), box(2.3, 0.06, 0.7, GLASS, 0, 5.05, 2.1, 0, -0.5), box(2.6, 4.2, 1.9, P.b, 0, 0.7, 1.35), box(2.4, 2.4, 0.9, P.a, 0, -3.2, 1.35), cylZ(0.42, 1.6, STEEL, 0, -3.2, 2.2, 12)]),
      top: merge([box(1.2, 1.2, 0.6, P.b, 0, 0, 0), part(new THREE.BoxGeometry(3.6, 0.5, 3.8), P.a, 0, 0.6, 2.1, -0.42), part(new THREE.BoxGeometry(3.2, 0.12, 3.4), [0.2, 0.22, 0.2], 0, 0.88, 2.2, -0.42), box(3.0, 0.3, 0.3, STEEL, 0, 1.4, 4.1), box(0.3, 1.4, 0.3, STEEL, -1.0, -0.4, 0.9, 0, 0.6), box(0.3, 1.4, 0.3, STEEL, 1.0, -0.4, 0.9, 0, 0.6)]), pivot: [0, -3.2, 3.8], dead: [0.7, 0.2, 0.15] };
  },
  aaa(P, pw) {
    if (pw === 'us') return {                         // C-RAM: the white dome of a Phalanx on a trailer
      body: merge([box(2.6, 6.4, 0.45, P.b, 0, 0, 0.8), ...wheels([-1.2, -2.4], 1.1, 0.52), box(0.5, 1.8, 0.2, STEEL, 0, 3.9, 0.8), box(1.9, 1.7, 0.7, P.a, 0, -2.1, 1.25)]),
      top: merge([cylZ(0.75, 0.6, GREY, 0, 0, 0, 12), box(0.9, 1.0, 1.0, WHITE, 0, 0, 0.5), cylZ(0.58, 1.3, WHITE, 0, -0.1, 1.3, 14), part(new THREE.SphereGeometry(0.58, 14, 8), WHITE, 0, -0.1, 2.6), cylY(0.13, 1.9, STEEL, 0, 0.4, 0.95, 8), box(0.5, 0.7, 0.6, GREY, 0.65, 0, 0.55)]), pivot: [0, 0.6, 1.25], elevate: false, dead: [0.2, 0.2, 0.3] };
    return { body: merge([...Array.from({ length: 12 }, (_, i) => { const a = i / 12 * PI * 2; return box(1.5, 0.8, 0.8, i % 2 ? SAND : [0.47, 0.41, 0.3], Math.cos(a) * 3.3, Math.sin(a) * 3.3, 0, a + PI / 2); }), box(1.8, 3.0, 0.35, STEEL, 0, 0, 0.3), wheel(0.4, 0.3, TRACK, -1.0, 0, 0.4), wheel(0.4, 0.3, TRACK, 1.0, 0, 0.4)]),
      top: merge([box(1.4, 1.2, 0.6, P.a, 0, 0, 0), box(1.5, 0.08, 0.7, P.b, 0, 0.7, 0.35), ...[-0.42, -0.18, 0.18, 0.42].map((x) => cylY(0.045, 2.5, STEEL, x, 0.4, 0.45, 6)), box(0.3, 0.6, 0.6, P.b, -0.75, -0.1, 0.3), box(0.3, 0.6, 0.6, P.b, 0.75, -0.1, 0.3)]), pivot: [0, 0, 0.7], elevate: true, dead: [0.2, 0.2, 0.3] };
  },
  radar(P) {
    return { body: merge([box(2.4, 6.4, 0.35, STEEL, 0, 0, 0.75), plate([[1.4, 1.0], [1.4, 2.6], [2.5, 2.6], [3.2, 1.8], [3.25, 1.0]], 2.4, P.a), box(2.1, 0.06, 0.6, GLASS, 0, 2.9, 1.75, 0, -0.55), box(2.5, 4.0, 2.0, P.b, 0, -1.2, 1.1), ...wheels([2.2, -0.6, -2.0], 1.05, 0.5), cylZ(0.13, 2.2, STEEL, 0, -1.2, 3.1, 8)]),
      top: merge([...[-2, -1, 0, 1, 2].map((i) => box(1.32, 0.12, 1.9, STEEL, i * 1.26, 0.18 - Math.abs(i) ** 1.6 * -0.16, 0, -i * 0.17)), ...[-2.2, -0.75, 0.75, 2.2].map((x) => box(0.08, 0.7, 1.7, P.b, x, 0.35, 0.05)), box(0.1, 1.5, 0.1, STEEL, 0, 0.6, -0.05), box(0.6, 0.4, 0.4, P.b, 0, 1.4, -0.1), box(0.6, 0.6, 0.3, P.b, 0, 0, -0.3)]), pivot: [0, -1.2, 5.3], dead: [0.6, 0.2, 0.15] };
  },
  // ---------------- buildings
  hangar() {
    const ribs = []; for (let i = 0; i <= 6; i++) { const t = new THREE.TorusGeometry(12.1, 0.18, 4, 16, PI); t.rotateX(PI / 2); ribs.push(part(t, [0.36, 0.37, 0.34], 0, -16.8 + i * 5.6, 0)); }
    return { body: merge([part(new THREE.CylinderGeometry(12, 12, 34, 18, 1, true, -PI / 2, PI), CONCRETE), ...ribs, part(new THREE.CircleGeometry(12, 18, 0, PI), [0.33, 0.34, 0.31], 0, -17, 0, PI / 2), part(new THREE.CircleGeometry(11.8, 18, 0, PI), [0.12, 0.13, 0.13], 0, 16.6, 0, PI / 2),
      ...[-1, 1].map((s) => box(7.4, 0.4, 8.2, [0.4, 0.43, 0.42], s * 4.6, 17.1, 0)), box(28, 42, 0.25, [0.4, 0.4, 0.37], 0, 2, -0.12), box(0.4, 0.5, 9.4, STEEL, 0.95, 17.3, 0), box(0.4, 0.5, 9.4, STEEL, -0.95, 17.3, 0)]), top: null, pivot: [0, 0, 0], squash: true };
  },
  plant() {
    const W2 = 21, L2 = 41, P = [box(W2 * 2, L2 * 2, 10, [0.55, 0.55, 0.52], 0, 0, 0), box(W2 * 2 + 0.3, L2 * 2 + 0.3, 1.2, [0.3, 0.34, 0.38], 0, 0, 8.4)];
    for (let i = 0; i < 8; i++) { const y = -L2 + 5.1 + i * 10.2; P.push(plate([[y - 5, 10], [y - 5, 14.2], [y + 5, 10]], W2 * 2, [0.42, 0.43, 0.42])); P.push(box(W2 * 1.9, 0.1, 3.0, [0.2, 0.3, 0.36], 0, y - 5.02, 10.5)); }          // the saw tooth roof with its skylights
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) P.push(box(0.12, 5.4, 2.1, [0.14, 0.2, 0.25], s * (W2 + 0.03), -L2 + 6 + i * 8.7, 4.6));
    P.push(box(14, 0.2, 7.4, [0.33, 0.36, 0.38], 0, L2 + 0.08, 0), box(3.2, 3.2, 2.4, GREY, 8, -20, 13.2), box(3.2, 3.2, 2.4, GREY, -9, 12, 13.2), box(6, 14, 5, [0.5, 0.47, 0.42], W2 + 3, -18, 0), cylZ(1.6, 7, GREY, -W2 - 2.6, 22, 0, 12), cylZ(1.6, 7, GREY, -W2 - 2.6, 26, 0, 12));
    return { body: merge(P), top: null, pivot: [0, 0, 0], squash: true };
  },
  fuel() {
    return { body: merge([cylZ(7.6, 7.2, [0.72, 0.73, 0.7], 0, 0, 0, 26), cylZ(7.7, 0.4, GREY, 0, 0, 6.9, 26), part(new THREE.ConeGeometry(7.6, 1.2, 26), [0.66, 0.67, 0.64], 0, 0, 7.9, PI / 2), cylZ(7.65, 0.5, [0.6, 0.22, 0.16], 0, 0, 4.6, 26), box(0.7, 5.4, 0.2, STEEL, 7.9, 0, 3.4, 0, 0.85), box(1.1, 1.1, 1.1, STEEL, -7.9, 0, 0.1),
      part(new THREE.TorusGeometry(10.6, 0.7, 5, 30), [0.36, 0.34, 0.26], 0, 0, 0.1)]), top: null, pivot: [0, 0, 0], squash: true };
  },
  // ---------------- ships (real sizes: 155 m destroyers, a 170 m transport, a 300 m carrier)
  ship() {
    const P = [hull(168, 25, 11.5, HULL_D), slab(shipPlan(164, 24.4), 0.5, RUST, 9.6), box(21, 17, 15, GREY, 0, -58, 10), box(24.5, 8, 3.2, WHITE, 0, -56, 24.6), box(23.4, 0.2, 1.4, GLASS, 0, -51.9, 25.6), box(6, 7, 8, [0.42, 0.2, 0.14], 0, -68, 22), cylZ(0.35, 9, STEEL, 0, -56, 27.6, 6)];
    const C = [[0.5, 0.2, 0.15], [0.2, 0.32, 0.46], [0.36, 0.4, 0.3], [0.56, 0.5, 0.34], [0.42, 0.44, 0.45]];
    for (let r = 0; r < 7; r++) for (let c = 0; c < 4; c++) { const h = 2.6 * (1 + ((r * 7 + c * 3) % 3)); P.push(box(5.1, 11.6, h, C[(r * 3 + c * 5) % 5], (c - 1.5) * 5.4, -38 + r * 13.4, 10)); }
    for (const y of [-31, 9, 49]) P.push(cylZ(0.9, 15, [0.6, 0.56, 0.4], 0, y - 0.2, 10, 8), box(0.8, 20, 0.8, [0.6, 0.56, 0.4], 0, y + 9.5, 23.4, 0, 0.24));
    return { body: merge(P), top: null, pivot: [0, 0, 0], sinks: true };
  },
  destroyer(P0, pw) {
    const H = pw === 'cn' ? [0.52, 0.55, 0.57] : HULL, D = [0.44, 0.47, 0.49];
    const P = [hull(152, 17.6, 9.2, H), slab(shipPlan(149, 17), 0.35, DECK, 7.6), plate([[-34, 8], [-32, 13.5], [-8, 13.5], [-4, 17.5], [16, 17.5], [21, 14], [24, 8]], 14.6, D), box(14.8, 0.2, 1.4, GLASS, 0, 17.6, 15.2, 0, 0.6), box(11, 9, 3.6, D, 0, 6, 17.4), plate([[-26, 13.4], [-25, 19.5], [-15, 19.5], [-13.5, 13.4]], 8.4, D), box(5, 7, 2.2, [0.16, 0.17, 0.18], 0, -20, 19.5),
      plate([[-1.5, 20.8], [0.6, 33], [2.4, 33], [5.5, 20.8]], 2.6, D), box(6.5, 0.5, 0.5, STEEL, 0, 1.8, 29), box(4.4, 0.4, 0.4, STEEL, 0, 1.8, 31.6), cylZ(0.2, 6, STEEL, 0, 1.6, 33, 6), box(9.5, 15, 0.7, [0.3, 0.32, 0.33], 0, 37, 7.7), box(9.2, 9, 0.7, [0.3, 0.32, 0.33], 0, -40, 7.7), box(13.5, 24, 0.12, [0.22, 0.24, 0.25], 0, -60, 7.95), part(new THREE.RingGeometry(4.4, 4.9, 24), WHITE, 0, -60, 8.12),
      ...[-1, 1].flatMap((s) => [part(new THREE.BoxGeometry(0.2, 4.2, 3.6), [0.36, 0.38, 0.4], s * 5.7, 8.5, 18.9, 0, 0, 0), box(2.0, 6, 1.6, D, s * 6, -30, 13.4), part(new THREE.SphereGeometry(1.1, 10, 8), WHITE, s * 4.6, -8, 15)]),
      cylZ(2.6, 1.2, D, 0, 50, 7.8, 12), box(3.6, 5.4, 2.6, D, 0, 50, 8.6), cylY(0.17, 7.6, STEEL, 0, 52.4, 10.2, 8)];
    return { body: merge(P), top: merge([cylZ(0.9, 0.9, GREY, 0, 0, 0, 10), box(1.2, 1.3, 1.2, WHITE, 0, 0, 0.8), part(new THREE.SphereGeometry(0.75, 10, 8), WHITE, 0, -0.1, 2.5), cylY(0.14, 2.2, STEEL, 0, 0.5, 1.3, 6)]), pivot: [0, 27, 13.6], gun: true, dead: [0.2, 0.3, 0.2], sinks: true };
  },
  flattop(P0, pw) {
    const D = [0.44, 0.47, 0.49], jump = pw !== 'us', deck = [[-17, -148], [17, -148], [30, -120], [31, 40], [26, 96], [15, 128], [12, 150], [-12, 150], [-16, 122], [-20, 60], [-36, 46], [-37, -96], [-26, -120]];
    const P = [hull(286, 34, 16, HULL), slab(deck, 1.6, [0.25, 0.27, 0.28], 15.2), slab(deck.map(([x, y]) => [x * 0.9, y * 0.985]), 3.2, HULL_D, 12.1),
      box(9.5, 46, 9, D, 25.6, 8, 16.8), box(8.5, 26, 6.5, D, 25.6, 6, 25.8), box(8.8, 24, 1.3, GLASS, 25.4, 6.4, 29.2), box(6.4, 12, 6.5, D, 25.6, -2, 32.3), cylZ(0.8, 14, STEEL, 25.6, -2, 38.8, 8, 0.4), box(10, 0.6, 0.6, STEEL, 25.6, -2, 44), box(6, 10, 4, [0.16, 0.17, 0.18], 25.6, -9, 32.3), ...[0, 1, 2, 3].map((i) => part(new THREE.BoxGeometry(0.2, 5, 4), [0.34, 0.36, 0.38], i < 2 ? 20.7 : 30.5, 2 + (i % 2) * 11, 30.4))];
    if (jump) P.push(plate([[118, 16.8], [150, 16.8], [150, 21.6], [138, 18.6]], 24, [0.25, 0.27, 0.28]));
    // deck markings: the angled landing strip, the launch lines
    const line = (x0, y0, x1, y1, w = 0.8, col = WHITE) => { const L = Math.hypot(x1 - x0, y1 - y0); P.push(part(new THREE.PlaneGeometry(w, L), col, (x0 + x1) / 2, (y0 + y1) / 2, 16.86, 0, 0, -Math.atan2(x1 - x0, y1 - y0))); };
    line(-3, -146, -31, 44); line(17, -146, -11, 60); line(7, -146, -21, 52, 1.0); line(8, -40, 6, 118, 0.7, [0.75, 0.6, 0.2]); for (let i = 0; i < 4; i++) line(-14 - i * 1.7, -92 + i * 11.6, 8 - i * 1.7, -89 + i * 11.6, 0.35, STEEL);
    for (const [x, y, r] of [[22, -40, 2.6], [22, -56, 2.6], [22, -72, 2.6], [22, -88, 2.6], [24, 62, 2.2], [20, 78, 2.2]]) P.push(...jetBits(x, y, 16.9, r));
    return { body: merge(P), top: null, pivot: [0, 0, 0], sinks: true };
  },
};
// a ship's plan (its waterline outline): pointed bow, full stern
const shipPlan = (L, W) => mirrored([[0, L / 2], [W * 0.13, L * 0.44], [W * 0.32, L * 0.33], [W * 0.46, L * 0.2], [W * 0.5, L * 0.05], [W * 0.5, -L * 0.36], [W * 0.42, -L * 0.5], [0, -L * 0.5]]);
// a hull with flare: narrower at the waterline than at the deck, the bow raked
function hull(L, W, H, col) {
  const a = shipPlan(L, W), n = a.length, pos = [], idx = [], z0 = -2.5, z1 = H;
  for (const [z, k, rake] of [[z0, 0.8, 0.95], [0.2, 0.86, 0.96], [z1 * 0.7, 0.97, 0.99], [z1, 1, 1]]) for (const [x, y] of a) pos.push(x * k, y > 0 ? y * rake : y * (0.985 + 0.015 * k), z + (z === z1 ? Math.max(0, y / L - 0.2) * H * 0.7 : 0));
  for (let r = 0; r < 3; r++) for (let i = 0; i < n; i++) { const p = r * n + i, q = r * n + (i + 1) % n; idx.push(p, p + n, q, q, p + n, q + n); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const f = g.toNonIndexed(); f.computeVertexNormals();
  return part(f, col);
}
// a few flat pieces that read as a jet on a flight deck
function jetBits(x, y, z, yaw) {
  const G = [0.5, 0.55, 0.6], P = [box(1.6, 17, 1.4, G, 0, 0, 1), slab(mirrored([[0, 2.6], [5.2, -2.2], [5.4, -4.2], [0, -4.6]]), 0.25, G, 1.6), slab(mirrored([[0, -5.8], [3.4, -7.4], [3.4, -8.6], [0, -8.4]]), 0.2, G, 1.6), box(0.2, 2.6, 2.6, G, 1.3, -6.6, 2), box(0.2, 2.6, 2.6, G, -1.3, -6.6, 2)];
  const m = new THREE.Matrix4().makeRotationZ(-yaw).setPosition(x, y, z);
  for (const p of P) p.applyMatrix4(m);
  return P;
}

// ------------------------------------------------------------------ parked fighters: simple, but with the right shape
const FIGHTER = { su35: 'flanker', su57: 'stealth', mig29: 'flanker', mig31: 'flanker', j20: 'stealth', f35: 'stealth', f22: 'stealth', gripen: 'delta', typhoon: 'delta', rafale: 'delta', f16: 'delta' };
const FPAINT = { su35: 0x8593a2, su57: 0x8b949d, mig29: 0x93a1ae, mig31: 0x9aa2aa, j20: 0x5a6168, gripen: 0x87919b, typhoon: 0xa6afb7, rafale: 0x6e767f, f35: 0x6d747a, f16: 0x8d959c, f22: 0x757c83 };
const fighters = {};
function parkedFighter(key) {
  key = FIGHTER[key] ? key : 'su35';
  if (fighters[key]) return fighters[key];
  const st = FIGHTER[key], c = FPAINT[key], d = 0x1b1e21, L = [];
  const both = (f) => { for (const m of [false, true]) L.push([f(m), 'p', c]); };
  if (st === 'flanker') {
    const F = [[11, 0.03, 0.03, -0.3], [9, 0.5, 0.55, -0.12], [6.4, 0.85, 1.0, 0.16], [4, 1.05, 0.95, 0.25], [0, 1.2, 0.6, 0.35], [-6, 0.8, 0.4, 0.3], [-11, 0.2, 0.2, 0.2]]; L.push([loft(F, 18, 18), 'p', c], [patch(F, 7.2, 3.9, 55, 125, 0.16, 6, 6), 'p', d]);
    both((m) => { const g = loft([[3.6, 0.62, 0.56, 0, 5], [1, 0.72, 0.62, 0, 4], [-6, 0.66, 0.6, 0], [-9, 0.56, 0.54, 0]], 14, 10); g.translate(m ? -1.4 : 1.4, 0, -0.55); return g; });
    both((m) => wing([[0.6, 5.2, -7.4, 0.24, 0.06], [2.4, 1.6, -7.2, 0.2, 0.06], [7.3, -4.4, -6.6, 0.05, 0.04]], m)); both((m) => wing([[2.0, -7.0, -10.2, 0, 0.04], [4.8, -9.2, -10.9, 0, 0.03]], m, 0));
    for (const s of [-1, 1]) L.push([fin([[0.4, -4.8, -8.8, 0.05], [4.2, -8.2, -9.7, 0.04]], s * 2.1, s * 3), 'p', c], [new THREE.CircleGeometry(0.5, 14).rotateX(PI / 2).translate(s * 1.4, -9.05, -0.55), 'p', d]);
  } else if (st === 'stealth') {
    const F = [[9.8, 0.03, 0.03, -0.1], [8, 0.62, 0.42, 0, 2.4], [5.4, 1.05, 0.82, 0.12, 2.6], [2, 1.9, 0.72, 0.1, 3], [-4, 2.1, 0.6, 0.06, 3], [-8.6, 1.5, 0.46, 0.05, 3]]; L.push([loft(F, 20, 18), 'p', c], [patch(F, 6.8, 3.4, 58, 122, 0.12, 6, 6), 'p', d]);
    both((m) => wing([[1.2, 2.2, -7.2, 0.1, 0.05], [6.6, -5.2, -7.0, 0.05, 0.035]], m)); both((m) => (key === 'j20' ? wing([[1.4, 3.4, 1.5, 0.3, 0.05], [3.8, 1.6, 1.0, 0.32, 0.04]], m, 0) : wing([[1.6, -6.6, -9.4, 0, 0.04], [4.9, -8.8, -9.9, 0, 0.03]], m, 0)));
    for (const s of [-1, 1]) L.push([fin([[0.3, -5.4, -8.8, 0.05], [2.8, -7.8, -9.4, 0.04]], s * 1.6, s * 26), 'p', c], [new THREE.CircleGeometry(0.5, 14).rotateX(PI / 2).translate(s * 0.75, -8.8, 0), 'p', d]);
  } else {
    const F = [[7.6, 0.03, 0.03, -0.1], [6, 0.42, 0.46, 0], [3.8, 0.62, 0.86, 0.16], [0.8, 0.9, 0.8, 0.1, 2.5], [-3, 0.95, 0.7, 0.05, 2.6], [-7.4, 0.62, 0.52, 0.05]]; L.push([loft(F, 18, 16), 'p', c], [patch(F, 4.9, 2.2, 58, 122, 0.12, 6, 6), 'p', d]);
    both((m) => wing([[0.7, 0.6, -6.2, -0.1, 0.05], [5.2, -5.4, -6.6, -0.1, 0.035]], m)); both((m) => wing([[0.6, 3.2, 1.9, 0.2, 0.05], [2.3, 2.0, 1.4, 0.2, 0.04]], m, 0));
    L.push([fin([[0.6, -2.8, -7.0, 0.05], [3.7, -5.8, -7.3, 0.04]]), 'p', c], [new THREE.CircleGeometry(0.46, 14).rotateX(PI / 2).translate(0, -7.45, 0.05), 'p', d]);
  }
  const H = 1.9;
  for (const [x, y] of [[0, 4.4], [-1.7, -2], [1.7, -2]]) L.push([new THREE.CylinderGeometry(0.07, 0.08, H - 0.4, 6).rotateX(PI / 2).translate(x, y, -H / 2 - 0.2), 'p', 0xc0c4c8], [new THREE.CylinderGeometry(0.38, 0.38, 0.26, 12).rotateZ(PI / 2).translate(x, y, -H + 0.38), 'p', 0x151515]);
  return (fighters[key] = { geo: fuse(L), z: H });
}

// ------------------------------------------------------------------ the scenery of a target area
const TEX = {};
function stripTexture(kind) {
  if (TEX[kind]) return TEX[kind];
  const c = document.createElement('canvas'), rw = kind === 'runway'; c.width = 256; c.height = rw ? 2048 : 256;
  const g = c.getContext('2d'), W = c.width, H = c.height, R = Math.random;
  g.fillStyle = rw ? '#46474a' : kind === 'apron' ? '#5f605c' : '#505152'; g.fillRect(0, 0, W, H);
  for (let k = 0; k < (rw ? 5000 : 2200); k++) { g.fillStyle = `rgba(${R() < 0.5 ? '20,20,22' : '130,130,125'},${R() * 0.16})`; g.fillRect(R() * W, R() * H, 1 + R() * 3, 1 + R() * 5); }
  if (rw) {
    g.fillStyle = '#deded6'; g.fillRect(6, 0, 4, H); g.fillRect(W - 10, 0, 4, H);
    for (let y = 60; y < H - 60; y += 40) g.fillRect(W / 2 - 3, y, 6, 24);
    for (const y0 of [8, H - 40]) for (let k = 0; k < 12; k++) if (k !== 5 && k !== 6) g.fillRect(24 + k * 17.6, y0, 10, 32);
    g.fillStyle = 'rgba(12,12,14,0.35)'; g.fillRect(W * 0.3, 80, W * 0.4, 260); g.fillRect(W * 0.3, H - 340, W * 0.4, 260);
  } else { g.strokeStyle = 'rgba(20,20,20,0.5)'; g.lineWidth = 2; for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo(0, k * 64); g.lineTo(256, k * 64); g.stroke(); g.beginPath(); g.moveTo(k * 64, 0); g.lineTo(k * 64, 256); g.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return (TEX[kind] = t);
}
// concrete laid on the terrain: follows it (on a levelled base it is flat)
function strip(d, terrain) {
  const nx = d.t === 'apron' ? 6 : 1, ny = Math.max(1, Math.round(d.l / 40)), pos = [], uv = [], idx = [], c = Math.cos(d.yaw), s = Math.sin(d.yaw), rw = d.t === 'runway';
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const a = (i / nx - 0.5) * d.w, f = (j / ny - 0.5) * d.l, x = d.x + a * c + f * s, y = d.y - a * s + f * c;
    pos.push(x, y, terrain.height(x, y) + (rw ? 0.16 : 0.1)); uv.push(rw ? i / nx : a / 30, rw ? j / ny : f / 30);
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; idx.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: stripTexture(d.t), polygonOffset: true, polygonOffsetFactor: rw ? -3 : -2, polygonOffsetUnits: rw ? -6 : -4 })); m.receiveShadow = true;
  return m;
}
// shell holes: burnt earth with a soft edge, laid on the ground (all of a field in one mesh)
function craters(d, terrain) {
  if (!TEX.crater) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), R = Math.random;
    const ray = (r0, r1, st) => { const q = g.createRadialGradient(64, 64, r0, 64, 64, r1); for (const [t, k] of st) q.addColorStop(t, k); g.fillStyle = q; g.fillRect(0, 0, 128, 128); };
    ray(0, 63, [[0, 'rgba(74,60,42,0.85)'], [0.45, 'rgba(92,76,54,0.7)'], [1, 'rgba(96,80,58,0)']]);
    for (let i = 0; i < 46; i++) { const a = R() * 6.283, l = 26 + R() * 34; g.strokeStyle = `rgba(52,42,30,${0.15 + R() * 0.3})`; g.lineWidth = 1 + R() * 3; g.beginPath(); g.moveTo(64 + Math.cos(a) * 16, 64 + Math.sin(a) * 16); g.lineTo(64 + Math.cos(a) * l, 64 + Math.sin(a) * l); g.stroke(); }
    ray(0, 26, [[0, 'rgba(22,18,14,0.95)'], [0.7, 'rgba(30,25,19,0.9)'], [0.86, 'rgba(120,102,76,0.5)'], [1, 'rgba(110,92,66,0)']]);
    TEX.crater = new THREE.CanvasTexture(c); TEX.crater.encoding = THREE.sRGBEncoding; TEX.crater.anisotropy = 4;
  }
  const pos = [], uv = [], idx = [], n = 3;
  for (const [x0, y0, r, a] of d.holes) {
    const c = Math.cos(a), s = Math.sin(a), b = pos.length / 3;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const u = i / n * 2 - 1, v = j / n * 2 - 1, x = x0 + (u * c - v * s) * r * 2, y = y0 + (u * s + v * c) * r * 2; pos.push(x, y, terrain.height(x, y) + 0.12); uv.push(i / n, j / n); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = b + j * (n + 1) + i; idx.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: TEX.crater, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })); m.receiveShadow = true; m.renderOrder = 1;
  return m;
}
const DECO = {
  tower: () => merge([box(9, 9, 20, [0.6, 0.59, 0.55], 0, 0, 0), box(13, 13, 4.4, GLASS, 0, 0, 20.4), box(14, 14, 0.8, [0.66, 0.65, 0.6], 0, 0, 24.8), box(14, 14, 0.6, [0.66, 0.65, 0.6], 0, 0, 19.9), box(18, 26, 6, [0.56, 0.55, 0.5], -13, 0, 0), cylZ(0.15, 7, STEEL, 2, 2, 25.6, 6), part(new THREE.SphereGeometry(1.5, 10, 8), WHITE, -3, -3, 26.8)]),
  stack: () => merge([cylZ(2.6, 46, [0.56, 0.5, 0.46], 0, 0, 0, 16, 1.7), cylZ(1.86, 3, [0.62, 0.2, 0.15], 0, 0, 40, 16, 1.8), cylZ(2.0, 3, WHITE, 0, 0, 34, 16, 1.95)]),
  berm: (d) => { if (d.front) return merge([part(new THREE.CylinderGeometry(0.2, 1.5, 9, 6), [0.4, 0.35, 0.25], 0, 0, 0.2, 0, 0, PI / 2), box(3, 1.6, 0.8, [0.42, 0.37, 0.27], -3.6, -1.4, 0, 0.5), box(3, 1.6, 0.8, [0.42, 0.37, 0.27], 3.6, -1.4, 0, -0.5)]); return merge([part(new THREE.TorusGeometry(d.r, 2.2, 5, 28, PI * 1.7), [0.42, 0.38, 0.28], 0, 0, -0.4)]); },
};

// ------------------------------------------------------------------ the view
const cacheM = {};
const palOf = (u) => u.power || (u.team === 'blue' && u.site && u.site.team !== 'blue' ? 'us' : u.site && u.site.power) || (u.team === 'blue' ? 'us' : 'ru');
function modelOf(u) {
  const pw = palOf(u), key = `${u.kind}:${u.kind === 'bomber' || u.kind === 'fighter' ? u.model || pw : pw}`;
  if (cacheM[key]) return cacheM[key];
  let m;
  if (u.kind === 'bomber') { const b = parkedBomber(isBomberModel(u.model) ? u.model : { cn: 'h6', us: 'b52', eu: 'tornado' }[pw] || 'tu22m'); m = { body: b.geo, bmat: b.mat, z: b.z, top: null, pivot: [0, 0, 0], squash: true }; }
  else if (u.kind === 'fighter') { const f = parkedFighter(u.model || { cn: 'j20', eu: 'typhoon', us: 'f35' }[pw] || 'su35'); m = { body: f.geo, z: f.z, top: null, pivot: [0, 0, 0], squash: true }; }
  else m = MAKE[u.kind](PAL[pw] || PAL.ru, pw);
  return (cacheM[key] = m);
}

// in the targeting camera's infrared picture engines and people are hot: the units glow, the burnt-out ones do not
export function hotUnits(on) { const m = GroundView.mat && GroundView.mat.live; if (m) { m.emissive.setHex(on ? 0xffffff : 0x000000); m.emissiveIntensity = on ? 0.55 : 1; } }
export class GroundView {
  constructor(ground, scene, terrain, view = null) {
    this.ground = ground; this.scene = scene; this.terrain = terrain; this.view = view; this.group = new THREE.Group(); this.version = -1; this.items = []; this.deco = []; this.last = null; this.smokeT = 0;
    scene.add(this.group);
    this.mat = GroundView.mat || (GroundView.mat = {
      live: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.12 }),
      dead: new THREE.MeshStandardMaterial({ vertexColors: true, color: 0x2c2926, roughness: 0.95, metalness: 0.05 }),
      wake: new THREE.MeshBasicMaterial({ map: wakeTexture(), transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }),
    });
  }
  rebuild() {
    for (const it of this.items) this.group.remove(it.root);
    for (const d of this.deco) { this.group.remove(d.o); if (d.own) d.o.geometry.dispose(); }
    this.items = []; this.deco = [];
    for (const u of this.ground.units) {
      const md = modelOf(u), root = new THREE.Group(), body = new THREE.Mesh(md.body, md.bmat || this.mat.live);
      body.castShadow = true; body.receiveShadow = true;
      root.add(body);
      let top = null, wake = null;
      if (md.top) { top = new THREE.Mesh(md.top, this.mat.live); top.castShadow = true; top.position.fromArray(md.pivot); root.add(top); }
      if (u.def.ship && u.legs) { const L = u.def.box[1]; wake = new THREE.Mesh(new THREE.PlaneGeometry(u.def.box[0] * 5, L * 5), this.mat.wake); wake.position.set(0, -L * 1.62, 0.35); wake.renderOrder = 1; root.add(wake); }
      this.group.add(root);
      this.items.push({ u, root, body, top, md, wake, dead: false, far: u.def.ship ? 26000 : u.def.box || u.kind === 'bomber' || u.kind === 'fuel' ? 20000 : 9000 });
    }
    for (const s of this.ground.sites) for (const d of s.deco || []) {
      if (d.t === 'craters') { if (d.holes.length) { const o = craters(d, this.terrain); this.group.add(o); this.deco.push({ o, d, site: s, own: true, far: 7000 }); } continue; }
      if (d.t === 'wreck') {                                   // a tank burnt out earlier (its shapes belong to the living ones)
        const md = modelOf({ kind: 'tank', team: d.side, site: s }), o = new THREE.Group(), b = new THREE.Mesh(md.body, this.mat.dead), k = md.dead || [0.2, 0.3, 0.1]; b.castShadow = true; o.add(b);
        if (md.top) { const t = new THREE.Mesh(md.top, this.mat.dead); t.position.fromArray(md.pivot); t.rotation.set(k[0], k[1], k[2] + d.yaw); t.castShadow = true; o.add(t); }
        o.position.set(d.x, d.y, this.terrain.height(d.x, d.y)); o.rotation.z = -d.yaw; this.group.add(o); this.deco.push({ o, d, site: s, own: false, far: 9000 }); continue;
      }
      const flat = d.t === 'runway' || d.t === 'taxi' || d.t === 'apron';
      const o = flat ? strip(d, this.terrain) : new THREE.Mesh(DECO[d.t](d), this.mat.live);
      if (!flat) { o.position.set(d.x, d.y, this.terrain.height(d.x, d.y)); o.rotation.z = -d.yaw; o.castShadow = o.receiveShadow = true; }
      this.group.add(o); this.deco.push({ o, d, site: s, own: true, far: flat ? 32000 : 14000 });
    }
    this.version = this.ground.version;
  }
  update(t, camPos) {
    const G = this.ground, low = this.view && this.view.quality === 'low';
    if (this.version !== G.version) this.rebuild();
    const dt = this.last === null ? 0 : clamp(t - this.last, 0, 0.2); this.last = t;
    for (const it of this.items) {
      const u = it.u, p = G.place(u, t), far = Math.hypot(p.x - camPos.x, p.y - camPos.y, p.z - camPos.z) > it.far * (low ? 0.75 : 1);
      it.root.visible = !far;
      if (far) continue;
      const dead = G.dead(u, t), md = it.md;
      it.root.position.copy(p); if (md.z) it.root.position.z += md.z;
      // facing its road, tilted with the ground under it
      const fwd = V(Math.sin(u.yaw), Math.cos(u.yaw), 0), Lh = u.def.box || u.def.ship || md.z ? 0 : 3;
      const pitch = Lh ? Math.atan2(this.terrain.height(p.x + fwd.x * Lh, p.y + fwd.y * Lh) - this.terrain.height(p.x - fwd.x * Lh, p.y - fwd.y * Lh), 2 * Lh) : 0;
      const roll = Lh ? Math.atan2(this.terrain.height(p.x + fwd.y * 2, p.y - fwd.x * 2) - this.terrain.height(p.x - fwd.y * 2, p.y + fwd.x * 2), 4) : 0;
      it.root.rotation.set(0, 0, 0); it.root.rotateZ(-u.yaw); it.root.rotateX(pitch); it.root.rotateY(-roll);
      if (u.def.ship) { it.root.rotateX(Math.sin(t * 0.5 + u.x) * 0.006); it.root.rotateY(Math.sin(t * 0.4 + u.y) * 0.012); }
      if (dead !== it.dead) {
        it.dead = dead;
        const m = dead ? this.mat.dead : null;
        it.body.material = m || md.bmat || this.mat.live; if (it.top) it.top.material = m || this.mat.live;
        if (md.squash) it.root.scale.set(1, 1, dead ? (u.kind === 'fuel' ? 0.2 : 0.34) : 1);
      }
      if (dead && md.sinks) { const q = clamp((t - u.deadAt) / 150, 0, 1); it.root.position.z -= q * u.def.h * 0.62; it.root.rotateY((u.x % 2 > 1 ? 1 : -1) * q * 0.36); it.root.rotateX(-q * 0.05); }
      if (it.wake) it.wake.visible = !dead && G.rolling(u);
      if (it.top) {
        if (u.kind === 'tel') it.top.visible = !(u.firedAt !== undefined && u.firedAt <= t);          // (its missile is gone)
        if (dead) { const d = md.dead || [0.2, 0.3, 0.1]; it.top.rotation.set(d[0], d[1], d[2]); }
        else {
          const yaw = md.still ? 0 : md.gun ? (u.gunYaw ?? u.yaw) - u.yaw : (u.aimYaw - u.yaw);
          it.top.rotation.set(0, 0, 0); it.top.rotateZ(-yaw);
          if (md.elevate) it.top.rotateX(clamp(u.aimPitch, 0, 1.3) / 1.3 * (md.maxPitch || 1.3));
        }
      }
    }
    for (const d of this.deco) d.o.visible = Math.hypot(d.d.x - camPos.x, d.d.y - camPos.y) < d.far;
    // the burnt-out wrecks of a battlefield: a tall dark column each, seen from far away
    if (this.view && this.view.smoke && dt > 0) for (const s of G.sites) for (const c of s.smokes || []) {
      c.t = (c.t ?? Math.random()) - dt;
      if (c.t > 0 || Math.hypot(c.x - camPos.x, c.y - camPos.y) > 26000) continue;
      c.t = (low ? 1.3 : 0.5) * (0.8 + Math.random() * 0.4); const z = this.terrain.height(c.x, c.y), R = Math.random, k = c.s;
      this.view.smoke.spawn(V(c.x + (R() - 0.5) * 3, c.y + (R() - 0.5) * 3, z + 3), V(3.4 + R(), 1.6 + R(), (11 + 4 * R()) * k), 30 + 8 * R(), [9 * k, (72 + 38 * R()) * k],
        [[0.05, 0.045, 0.045, 0.88], [0.13, 0.125, 0.12, 0.62, 0.3], [0.25, 0.245, 0.24, 0.3, 0.7], [0.36, 0.355, 0.35, 0]], 0.025, 0, { grow: 1.15 });
      if (!low && this.view.fire && Math.hypot(c.x - camPos.x, c.y - camPos.y, z - camPos.z) < 4000) for (let i = 0; i < 3; i++) this.view.fire.spawn(V(c.x + (R() - 0.5) * 3, c.y + (R() - 0.5) * 3, z + 1.5), V(0.4, 0.2, 3 + 3 * R()), 0.7 + 0.5 * R(), [3.4 * k, 1.4 * k], [[1, 0.72, 0.36, 0.8], [1, 0.38, 0.1, 0.55, 0.45], [0.5, 0.1, 0.02, 0]], 0.3, 2, { frame: 4 + Math.floor(R() * 4), delay: R() * 0.5 });
    }
    // chimneys smoke while their plant works; dust behind rolling vehicles
    this.smokeT -= dt;
    if (this.smokeT <= 0 && this.view && this.view.smoke && !low && dt > 0) {
      this.smokeT = 0.35;
      for (const d of this.deco) if (d.d.t === 'stack' && d.o.visible && d.o.position.distanceTo(camPos) < 9000 && d.site.units.some((u) => u.kind === 'plant' && u.deadAt === null)) this.view.smoke.spawn(V(d.d.x, d.d.y, d.o.position.z + 47), V(3 + Math.random() * 2, 1.5, 5), 14, [4, 26], [[0.72, 0.72, 0.72, 0.5], [0.8, 0.8, 0.82, 0]], 0.1, 0.6);
      for (const it of this.items) if (it.root.visible && !it.dead && it.u.def.armour && G.rolling(it.u) && it.root.position.distanceTo(camPos) < 3500 && Math.random() < 0.7) this.view.smoke.spawn(V(it.root.position.x - Math.sin(it.u.yaw) * 4, it.root.position.y - Math.cos(it.u.yaw) * 4, it.root.position.z + 0.6), V(0, 0, 1.2), 2.6, [2, 8], [[0.55, 0.5, 0.4, 0.4], [0.6, 0.55, 0.45, 0]], 0.6);
    }
  }
  dispose() { this.scene.remove(this.group); for (const d of this.deco) if (d.own) d.o.geometry.dispose(); this.items = []; this.deco = []; }
}
// the white water behind a ship: a foaming track that widens
function wakeTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 512; const g = c.getContext('2d');
  for (let i = 0; i < 2600; i++) {
    const v = Math.random(), w = 0.12 + v * 0.34, edge = Math.random() < 0.5, x = 0.5 + (edge ? (Math.random() < 0.5 ? -1 : 1) * w * (0.82 + Math.random() * 0.2) : (Math.random() - 0.5) * 0.24), a = (1 - v) ** 1.4 * (edge ? 0.4 : 0.55);
    g.fillStyle = `rgba(255,255,255,${a * Math.random()})`; g.beginPath(); g.ellipse(x * 128, v * 512, 1 + Math.random() * 3.4, 2 + Math.random() * 6, 0, 0, 6.3); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
  return t;
}

// ------------------------------------------------------------------ the stores themselves
// (bomb, rocket pod, rocket, guided bomb, anti-radar and anti-ship missile), drawn by render.js's Models.missile
export function storeModel(key) {
  const c = storeModel.cache || (storeModel.cache = {});
  if (!c[key]) {
    const prof = (pts) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 14), OLIVE = PAL.ru.a, OLIVE_D = PAL.ru.b;
    const cross = (n, w, l, h, y, r, col, off = 0) => Array.from({ length: n }, (_, i) => part(new THREE.BoxGeometry(w, l, h).translate(0, 0, r + h / 2), col, 0, y, 0, 0, i * 2 * PI / n + off, 0));
    if (key === 'Mk 82') {
      const L = 2.21, R = 0.137;
      c[key] = merge([part(prof([[0.001, -L / 2], [0.05, -L / 2], [R * 0.75, -L / 2 + 0.35], [R, -L / 2 + 0.85], [R, L / 2 - 0.55], [R * 0.7, L / 2 - 0.15], [0.03, L / 2], [0.001, L / 2]]), OLIVE),
        part(new THREE.CylinderGeometry(R + 0.004, R + 0.004, 0.06, 14), [0.75, 0.62, 0.14], 0, L / 2 - 0.52, 0), ...cross(4, 0.012, 0.42, 0.17, -L / 2 + 0.24, 0.08, OLIVE_D, PI / 4), box(0.05, 0.3, 0.06, STEEL, 0, 0, R - 0.01)]);
    } else if (key === 'GBU-54') {
      const L = 2.35, R = 0.137, G = [0.5, 0.52, 0.5];
      c[key] = merge([part(prof([[0.001, -L / 2], [0.09, -L / 2], [R * 0.95, -L / 2 + 0.55], [R, -L / 2 + 0.8], [R, L / 2 - 0.6], [R * 0.72, L / 2 - 0.22], [0.06, L / 2 - 0.12], [0.06, L / 2], [0.001, L / 2]]), OLIVE), part(new THREE.CylinderGeometry(R + 0.006, R + 0.006, 0.7, 14), G, 0, 0.02, 0),
        part(new THREE.CylinderGeometry(R + 0.004, R + 0.004, 0.06, 14), [0.75, 0.62, 0.14], 0, L / 2 - 0.58, 0), part(new THREE.SphereGeometry(0.055, 10, 8), GLASS, 0, L / 2, 0), ...cross(4, 0.014, 0.4, 0.2, -L / 2 + 0.24, 0.08, G, PI / 4), ...cross(2, 0.02, 0.9, 0.07, 0.05, R, G, PI / 2)]);
    } else if (key === 'GBU-39') {
      const L = 1.8, R = 0.095, G = [0.56, 0.58, 0.58];
      c[key] = merge([part(prof([[0.001, -L / 2], [R, -L / 2], [R, L / 2 - 0.45], [R * 0.6, L / 2 - 0.15], [0.01, L / 2], [0.001, L / 2]]), G), box(0.12, 1.3, 0.05, G, 0, 0, R - 0.01), ...cross(4, 0.01, 0.2, 0.12, -L / 2 + 0.12, R * 0.9, STEEL, PI / 4)]);
    } else if (key === 'GBU-54x2' || key === 'Mk 82x2' || key === 'GBU-39x4') {
      // two bombs side by side under a rack; four small ones in a bay
      const one = storeModel(key.replace(/x\d$/, '')).geometry, P = [part(new THREE.BoxGeometry(0.12, 1.5, 0.14), STEEL, 0, 0, 0.16)], put = (x, z) => { const g = one.clone(); g.translate(x, 0, z); P.push(g); };
      if (key === 'GBU-39x4') { put(-0.12, 0.05); put(0.12, 0.05); put(-0.12, -0.17); put(0.12, -0.17); } else { put(-0.2, -0.02); put(0.2, -0.02); }
      c[key] = merge(P);
    } else if (key === 'AGM-88') {
      const L = 4.17, R = 0.127, W = [0.74, 0.75, 0.72];
      c[key] = merge([part(prof([[0.001, -L / 2], [R, -L / 2], [R, L / 2 - 0.75], [R * 0.7, L / 2 - 0.3], [0.02, L / 2], [0.001, L / 2]]), W), part(new THREE.CylinderGeometry(R + 0.003, R + 0.003, 0.09, 14), [0.6, 0.45, 0.15], 0, 0.3, 0), ...cross(4, 0.016, 0.75, 0.42, 0.18, R, W, PI / 4), ...cross(4, 0.014, 0.3, 0.24, -L / 2 + 0.2, R, W, PI / 4)]);
    } else if (key === 'AGM-84') {
      const L = 3.85, R = 0.17, W = [0.76, 0.77, 0.76];
      c[key] = merge([part(prof([[0.001, -L / 2], [R * 0.7, -L / 2], [R, -L / 2 + 0.3], [R, L / 2 - 0.5], [R * 0.7, L / 2 - 0.12], [0.02, L / 2], [0.001, L / 2]]), W), part(new THREE.CylinderGeometry(R + 0.004, R + 0.004, 0.5, 14), [0.42, 0.44, 0.45], 0, L / 2 - 0.75, 0), ...cross(4, 0.02, 0.6, 0.3, -0.2, R, W, PI / 4), ...cross(4, 0.016, 0.3, 0.24, -L / 2 + 0.25, R * 0.9, W, PI / 4)]);
    } else if (key === 'GBU-31' || key === 'GBU-57' || key === 'LS-6' || key === 'FAB-500' || key === 'MC 1000') {
      // big bombs: [length, radius, body, kit]; the guided ones with strakes and a tail kit
      const [L, R, col, kit] = { 'GBU-31': [3.88, 0.23, OLIVE, [0.5, 0.52, 0.5]], 'GBU-57': [6.25, 0.4, [0.62, 0.62, 0.58], [0.36, 0.38, 0.38]], 'LS-6': [3.3, 0.19, [0.6, 0.62, 0.6], [0.44, 0.46, 0.46]], 'FAB-500': [2.5, 0.2, [0.36, 0.42, 0.36], null], 'MC 1000': [2.2, 0.21, [0.24, 0.3, 0.2], null] }[key];
      c[key] = merge([part(prof([[0.001, -L / 2], [R * 0.6, -L / 2], [R * 0.9, -L / 2 + L * 0.2], [R, -L / 2 + L * 0.36], [R, L / 2 - L * 0.26], [R * 0.72, L / 2 - L * 0.09], [0.04, L / 2], [0.001, L / 2]]), col), ...cross(4, 0.02, L * 0.17, R * 1.25, -L / 2 + L * 0.1, R * 0.5, kit || STEEL, PI / 4),
        ...(kit ? [part(new THREE.CylinderGeometry(R + 0.012, R + 0.012, L * 0.2, 16), kit, 0, 0, 0), ...cross(4, 0.03, L * 0.3, R * 0.5, 0, R, kit, PI / 4), part(new THREE.CylinderGeometry(R * 0.86, R * 0.7, L * 0.2, 16), kit, 0, -L / 2 + L * 0.1, 0)] : [part(new THREE.CylinderGeometry(R + 0.006, R + 0.006, 0.07, 16), [0.75, 0.62, 0.14], 0, L / 2 - L * 0.24, 0)])]);
    } else if (['AGM-158', 'Kh-101', 'CJ-20', 'Taurus', 'Kh-32'].includes(key)) {
      // cruise missiles: a slim body, folded-out wings, the tail
      const [L, R, W] = { 'AGM-158': [4.27, 0.27, 1.35], 'Kh-101': [7.45, 0.37, 2.1], 'CJ-20': [6.3, 0.33, 1.7], Taurus: [5.1, 0.31, 1.05], 'Kh-32': [11.6, 0.46, 1.5] }[key], G = key === 'Kh-32' ? [0.7, 0.71, 0.7] : [0.5, 0.53, 0.55], wg = (x) => { const g = new THREE.BoxGeometry(W, L * 0.1, 0.035); g.rotateZ(x * -0.42); g.translate(x * (W / 2 + R * 0.4), -L * 0.02, 0.02); return part(g, G); };
      c[key] = merge([part(prof([[0.001, -L / 2], [R * 0.72, -L / 2], [R, -L / 2 + L * 0.14], [R, L / 2 - L * 0.2], [R * 0.66, L / 2 - L * 0.06], [0.03, L / 2], [0.001, L / 2]]), G), wg(1), wg(-1), ...cross(3, 0.03, L * 0.08, R * 1.7, -L / 2 + L * 0.06, R * 0.5, G, 0), part(new THREE.CylinderGeometry(R * 0.6, R * 0.6, 0.05, 14), [0.12, 0.12, 0.12], 0, -L / 2 - 0.01, 0)]);
    } else if (key === 'LAU-68') {
      const L = 1.9, R = 0.18;
      c[key] = merge([part(prof([[0.001, -L / 2], [R * 0.92, -L / 2], [R, -L / 2 + 0.06], [R, L / 2 - 0.12], [R * 0.85, L / 2], [0.001, L / 2]]), [0.56, 0.58, 0.52]),
        part(new THREE.CylinderGeometry(R + 0.003, R + 0.003, 0.05, 14), [0.25, 0.26, 0.24], 0, L / 2 - 0.3, 0), box(0.06, 0.5, 0.08, STEEL, 0, 0, R - 0.02)]);
    } else if (key === 'LSAM' || key === 'NSAM') {
      const L = 5.3, R = 0.2;
      c[key] = merge([part(prof([[0.001, -L / 2], [R, -L / 2], [R, L / 2 - 1.1], [R * 0.6, L / 2 - 0.4], [0.02, L / 2], [0.001, L / 2]]), [0.72, 0.73, 0.7]), part(new THREE.CylinderGeometry(R + 0.004, R + 0.004, 0.14, 14), [0.3, 0.32, 0.3], 0, 0.8, 0), ...cross(4, 0.03, 0.8, 0.36, -L / 2 + 0.5, R, [0.5, 0.52, 0.48])]);
    } else {
      const L = 1.4, R = 0.035;
      c[key] = merge([part(prof([[0.001, -L / 2], [R, -L / 2], [R, L / 2 - 0.25], [0.001, L / 2]]), [0.5, 0.52, 0.48]), ...cross(3, 0.01, 0.12, 0.08, -L / 2 + 0.07, R, STEEL)]);
    }
  }
  const mat = storeModel.mat || (storeModel.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.25 }));
  const m = new THREE.Mesh(c[key], mat); m.castShadow = true;
  return m;
}
export const STORE_MODELS = new Set(['GBU-31', 'GBU-57', 'LS-6', 'FAB-500', 'MC 1000', 'AGM-158', 'Kh-101', 'CJ-20', 'Taurus', 'Kh-32', 'Mk 82', 'LAU-68', 'Hydra 70', 'GBU-54', 'GBU-39', 'GBU-54x2', 'Mk 82x2', 'GBU-39x4', 'AGM-88', 'AGM-84', 'LSAM', 'NSAM']);
export { MAKE as _MAKE, PAL as _PAL, parkedFighter as _parkedFighter };
