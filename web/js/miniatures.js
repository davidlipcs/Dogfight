// The little figures on the war map (warmap.js): painted miniatures built in code, one merged geometry per kind,
// drawn as instances and tinted with the colour of their power (white parts take the colour, dark ones stay dark).
// +X is a figure's front, +Y up; about 2 units long.
const T = () => window.THREE;

// one part: a geometry in one colour (sRGB as picked by eye -> linear vertex colours), moved into place
function part(geo, col, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const THREE = T(), g = geo.index ? geo.toNonIndexed() : geo;
  if (rx || ry || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')));
  g.translate(x, y, z);
  const c = typeof col === 'number' ? [col, col, col] : col, n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c[0] ** 2.2; a[i * 3 + 1] = c[1] ** 2.2; a[i * 3 + 2] = c[2] ** 2.2; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
export function merge(parts) {
  const THREE = T();
  let n = 0;
  for (const p of parts) n += p.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const p of parts) {
    if (!p.attributes.normal) p.computeVertexNormals();
    pos.set(p.attributes.position.array, o * 3); nor.set(p.attributes.normal.array, o * 3); col.set(p.attributes.color.array, o * 3);
    o += p.attributes.position.count; p.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}
const box = (l, h, w, col, x, y, z, ry = 0, rz = 0) => part(new (T().BoxGeometry)(l, h, w), col, x, y + h / 2, z, 0, ry, rz);
const cyl = (r0, r1, h, col, x, y, z, seg = 12, rx = 0, rz = 0) => part(new (T().CylinderGeometry)(r1, r0, h, seg), col, x, y, z, rx, 0, rz);
// a side profile [(x, y)...] with a width (along Z)
function slabZ(pts, w, col, z = 0, bevel = 0.02) {
  const THREE = T(), s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: w - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 6 });
  g.translate(0, 0, -w / 2 + bevel);
  return part(g, col, 0, 0, z);
}
// a plan outline [(x, z)...] with a height (up from y)
function slabY(pts, h, col, y = 0, bevel = 0.015) {
  const THREE = T(), s = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ExtrudeGeometry(s, { depth: h - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 6 });
  g.rotateX(-Math.PI / 2); g.translate(0, bevel, 0);
  return part(g, col, 0, y, 0);
}
// a body of revolution along X: [(x, r)...]
function body(pts, col, x = 0, y = 0, z = 0, seg = 12, flat = 1) {
  const THREE = T(), g = new THREE.LatheGeometry(pts.map(([a, r]) => new THREE.Vector2(Math.max(r, 0.0005), a)), seg);
  g.rotateZ(-Math.PI / 2); g.scale(1, flat, 1);
  return part(g, col, x, y, z);
}
const W = [0.96, 0.96, 0.96], L = 0.72, D = 0.3, K = 0.13, STEEL = [0.62, 0.64, 0.66], GLASS = [0.25, 0.42, 0.55];

// ---- the figures
function tank() {
  const P = [];
  for (const s of [-1, 1]) {
    P.push(slabZ([[-0.86, 0.02], [0.72, 0.02], [0.96, 0.2], [0.93, 0.34], [-0.95, 0.36], [-0.99, 0.2]], 0.22, K, s * 0.44));
    for (let i = 0; i < 6; i++) P.push(cyl(0.13, 0.13, 0.05, 0.36, -0.66 + i * 0.27, 0.15, s * 0.56, 10, Math.PI / 2));
    P.push(box(1.86, 0.035, 0.27, L, -0.02, 0.36, s * 0.44));
  }
  P.push(slabZ([[-0.9, 0.16], [-0.98, 0.42], [-0.86, 0.5], [0.48, 0.5], [0.98, 0.34], [0.8, 0.14]], 0.66, W));
  P.push(box(0.5, 0.05, 0.5, D, -0.62, 0.5, 0));                                    // engine deck
  P.push(slabY([[-0.52, -0.36], [0.22, -0.34], [0.5, -0.13], [0.5, 0.13], [0.22, 0.34], [-0.52, 0.36], [-0.6, 0.2], [-0.6, -0.2]], 0.24, W, 0.52, 0.03));
  P.push(cyl(0.034, 0.034, 1.02, L, 0.98, 0.66, 0, 10, 0, Math.PI / 2)); P.push(cyl(0.05, 0.05, 0.14, L, 1.2, 0.66, 0, 10, 0, Math.PI / 2)); P.push(box(0.16, 0.14, 0.2, L, 0.52, 0.59, 0));
  P.push(cyl(0.11, 0.1, 0.09, D, -0.16, 0.8, 0.13, 12)); P.push(cyl(0.007, 0.007, 0.5, D, -0.5, 1.0, -0.2, 5));
  P.push(box(0.22, 0.12, 0.6, L, -0.7, 0.55, 0));
  return merge(P);
}
function warship() {
  const P = [], hull = (k) => [[-1.42, -0.2 * k], [-1.42, 0.2 * k], [0.4, 0.23 * k], [1.0, 0.15 * k], [1.56, 0], [1.0, -0.15 * k], [0.4, -0.23 * k]];
  P.push(slabY(hull(0.86), 0.16, [0.45, 0.16, 0.14], 0.02, 0.01)); P.push(slabY(hull(1), 0.22, W, 0.16, 0.02)); P.push(slabY(hull(0.92), 0.02, D, 0.38, 0));
  P.push(box(0.62, 0.24, 0.3, W, 0.16, 0.38, 0)); P.push(box(0.4, 0.2, 0.26, W, 0.24, 0.6, 0)); P.push(box(0.03, 0.06, 0.24, GLASS, 0.445, 0.68, 0));
  P.push(box(0.5, 0.18, 0.28, L, -0.62, 0.38, 0)); P.push(box(0.2, 0.3, 0.18, L, -0.22, 0.38, 0, 0, -0.12)); P.push(box(0.17, 0.05, 0.15, K, -0.24, 0.67, 0));
  P.push(cyl(0.03, 0.012, 0.72, STEEL, 0.1, 1.12, 0, 6)); P.push(box(0.03, 0.03, 0.4, STEEL, 0.1, 1.1, 0)); P.push(box(0.05, 0.16, 0.22, D, 0.18, 0.86, 0));
  P.push(box(0.2, 0.12, 0.17, L, 0.86, 0.38, 0)); P.push(cyl(0.017, 0.017, 0.4, D, 1.1, 0.47, 0, 6, 0, Math.PI / 2));
  P.push(box(0.24, 0.05, 0.2, D, 0.62, 0.38, 0)); P.push(box(0.36, 0.02, 0.32, 0.4, -1.14, 0.385, 0)); P.push(cyl(0.12, 0.12, 0.012, 0.85, -1.14, 0.412, 0, 16));
  return merge(P);
}
function carrier() {
  const P = [];
  P.push(slabY([[-1.6, -0.18], [-1.6, 0.18], [1.1, 0.17], [1.72, 0.02], [1.72, -0.02], [1.1, -0.17]], 0.34, W, 0.02, 0.02));
  P.push(slabY([[-1.66, -0.2], [-1.66, 0.3], [-0.7, 0.34], [0.5, 0.34], [0.95, 0.24], [1.72, 0.2], [1.72, -0.16], [0.6, -0.22], [0.2, -0.42], [-0.9, -0.42], [-1.3, -0.24]], 0.09, L, 0.34, 0.012));
  P.push(slabY([[-1.62, -0.17], [-1.62, 0.27], [-0.7, 0.31], [0.5, 0.31], [0.93, 0.21], [1.68, 0.17], [1.68, -0.13], [0.6, -0.19], [0.2, -0.38], [-0.9, -0.38], [-1.28, -0.21]], 0.012, 0.22, 0.43, 0));
  P.push(part(new (T().BoxGeometry)(2.2, 0.004, 0.018), 0.95, -0.42, 0.446, -0.08, 0, 0.13)); P.push(part(new (T().BoxGeometry)(1.0, 0.004, 0.014), [0.9, 0.75, 0.2], 1.1, 0.446, 0.06));
  P.push(box(0.36, 0.2, 0.1, W, -0.1, 0.44, 0.25)); P.push(box(0.26, 0.12, 0.09, W, -0.08, 0.64, 0.25)); P.push(box(0.27, 0.03, 0.095, GLASS, -0.08, 0.69, 0.25)); P.push(cyl(0.012, 0.008, 0.4, STEEL, -0.1, 0.95, 0.25, 6)); P.push(box(0.02, 0.09, 0.16, D, -0.08, 0.86, 0.25));
  for (const [x, z, a] of [[0.75, 0.13, 0.4], [0.95, 0.12, 0.4], [1.15, 0.1, 0.4], [-0.6, 0.22, -0.5], [-0.82, 0.21, -0.5], [-1.05, 0.2, -0.5], [-1.45, -0.1, 0.2], [0.3, -0.26, 0.2]]) {
    const g = new (T().BufferGeometry)(); g.setAttribute('position', new (T().BufferAttribute)(new Float32Array([0.1, 0.02, 0, -0.07, 0.02, -0.065, -0.05, 0.02, 0, 0.1, 0.02, 0, -0.05, 0.02, 0, -0.07, 0.02, 0.065]), 3)); g.computeVertexNormals();
    P.push(part(g, W, x, 0.45, z, 0, a));
  }
  return merge(P);
}
// a fighter (about 1.5 long), nose +X
function jetParts(col = W, k = 1, x = 0, y = 0, z = 0, tilt = 0, roll = 0) {
  const P = [];
  P.push(body([[-0.72, 0.055], [-0.7, 0.085], [-0.3, 0.1], [0.1, 0.095], [0.42, 0.075], [0.66, 0.035], [0.8, 0]], col, 0, 0, 0, 12, 0.92));
  P.push(body([[-0.08, 0], [0.05, 0.05], [0.24, 0.058], [0.42, 0]], GLASS, 0.1, 0.06, 0, 10));
  P.push(slabY([[0.3, -0.07], [-0.36, -0.62], [-0.5, -0.62], [-0.46, -0.07]], 0.026, col, -0.02, 0)); P.push(slabY([[-0.46, 0.07], [-0.5, 0.62], [-0.36, 0.62], [0.3, 0.07]], 0.026, col, -0.02, 0));
  P.push(slabY([[-0.5, -0.06], [-0.68, -0.34], [-0.8, -0.34], [-0.74, -0.06]], 0.02, col, 0, 0)); P.push(slabY([[-0.74, 0.06], [-0.8, 0.34], [-0.68, 0.34], [-0.5, 0.06]], 0.02, col, 0, 0));
  for (const s of [-1, 1]) P.push(part(slabRaw([[-0.38, 0.05], [-0.66, 0.38], [-0.78, 0.38], [-0.74, 0.05]], 0.022), col, 0, 0, s * 0.075, s * 0.2));
  P.push(cyl(0.06, 0.05, 0.08, K, -0.74, 0, 0, 12, 0, Math.PI / 2)); P.push(box(0.3, 0.07, 0.17, L, 0.02, -0.11, 0));
  const g = merge(P), THREE = T(), m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(roll, 0, tilt, 'ZXY')), new THREE.Vector3(k, k, k));
  g.applyMatrix4(m);
  return g;
}
function slabRaw(pts, w) { const THREE = T(), g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: w, bevelEnabled: false }); g.translate(0, 0, -w / 2); return g; }
const keep = (g) => g;
function airbase() {
  const THREE = T(), P = [];
  P.push(part(new THREE.BoxGeometry(1.86, 0.03, 0.3), 0.2, 0, 0.02, 0.3, 0, 0.35)); P.push(part(new THREE.BoxGeometry(1.5, 0.006, 0.022), 0.92, 0, 0.038, 0.3, 0, 0.35));
  for (const [x, z] of [[-0.62, -0.42], [-0.18, -0.56]]) { P.push(part(new THREE.CylinderGeometry(0.17, 0.17, 0.42, 14, 1, false, 0, Math.PI), W, x, 0.0, z, 0, 0.35, Math.PI / 2)); }
  P.push(box(0.12, 0.42, 0.12, W, 0.42, 0, -0.46)); P.push(cyl(0.09, 0.13, 0.11, GLASS, 0.42, 0.47, -0.46, 8)); P.push(cyl(0.13, 0.13, 0.03, L, 0.42, 0.54, -0.46, 8));
  P.push(cyl(0.018, 0.014, 0.75, STEEL, 0.05, 0.4, 0.12, 6));
  P.push(keep(jetParts(W, 1.12, 0.05, 0.92, 0.12, 0.24, -0.16)));
  return merge(P);
}
function sam() {
  const P = [];
  P.push(box(1.7, 0.14, 0.5, D, 0, 0.18, 0)); P.push(slabZ([[0.44, 0.3], [0.44, 0.7], [0.66, 0.74], [0.88, 0.5], [0.9, 0.3]], 0.5, W)); P.push(box(0.03, 0.16, 0.42, GLASS, 0.76, 0.5, 0, 0, 0.72));
  for (const x of [-0.68, -0.36, 0.34, 0.68]) for (const s of [-1, 1]) P.push(cyl(0.15, 0.15, 0.12, K, x, 0.15, s * 0.24, 12, Math.PI / 2));
  const a = 1.02;
  for (const [i, z] of [[0, -0.16], [0, 0.16], [1, -0.16], [1, 0.16]]) P.push(cyl(0.105, 0.105, 1.25, i ? L : W, -0.42 - i * 0.2 + Math.cos(a) * 0.45, 0.52 + i * 0.1 + Math.sin(a) * 0.45, z, 12, 0, a - Math.PI / 2));
  P.push(box(0.3, 0.2, 0.44, L, -0.55, 0.32, 0)); P.push(box(0.05, 0.38, 0.46, D, 0.22, 0.42, 0, 0, -0.3));
  return merge(P);
}
function factory() {
  const P = [], saw = (x0) => [[x0, 0], [x0, 0.62], [x0 + 0.34, 0.42], [x0 + 0.34, 0]];
  for (const x of [-0.8, -0.46, -0.12]) P.push(slabZ(saw(x), 0.86, W, 0.05, 0.01));
  P.push(box(0.6, 0.34, 0.9, L, 0.58, 0, 0.03)); P.push(box(0.3, 0.2, 0.3, D, 0.5, 0.34, -0.1));
  for (const [x, z, h] of [[0.42, -0.6, 1.3], [0.74, -0.6, 1.05]]) { P.push(cyl(0.085, 0.06, h, W, x, h / 2, z, 12)); P.push(cyl(0.066, 0.066, 0.12, [0.75, 0.2, 0.16], x, h - 0.12, z, 12)); }
  for (const x of [-0.65, -0.3, 0.05]) P.push(box(0.02, 0.14, 0.7, GLASS, x - 0.12, 0.42, 0.05, 0, 0));
  P.push(cyl(0.16, 0.16, 0.24, STEEL, -0.66, 0.12, -0.6, 14)); P.push(cyl(0.16, 0.16, 0.24, STEEL, -0.28, 0.12, -0.6, 14));
  return merge(P);
}
// bombers (about 2.4 long), nose +X
function bomber(kind) {
  const P = [], swept = (x0, c0, x1, c1, z0, z1, y0, y1, th = 0.03) => {      // a wing half: root and tip leading edge and chord
    const THREE = T();
    for (const s of [-1, 1]) {
      const v = [[x0, y0, z0], [x0 - c0, y0, z0], [x1, y1, z1], [x1 - c1, y1, z1]].map(([x, y, z]) => [x, y, z * s]), up = th / 2, a = [];
      const q = (i, j, k, dy) => { const t = s > 0 === dy > 0 ? [i, k, j] : [i, j, k]; for (const n of t) a.push(v[n][0], v[n][1] + dy, v[n][2]); };
      q(0, 1, 2, up); q(1, 3, 2, up); q(0, 1, 2, -up); q(1, 3, 2, -up);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(a), 3)); g.computeVertexNormals(); P.push(part(g, W));
    }
  };
  const nac = (x, y, z, l, r, col = L) => { for (const s of [-1, 1]) P.push(body([[-l / 2, r * 0.7], [-l * 0.2, r], [l * 0.35, r], [l / 2, r * 0.75]], col, x, y, z * s, 10)); };
  const finS = (x0, c0, x1, c1, h, y0, z = 0) => P.push(part(slabRaw([[x0, y0], [x1, y0 + h], [x1 - c1, y0 + h], [x0 - c0, y0]], 0.03), W, 0, 0, z));
  if (kind === 'b52') {
    P.push(body([[-1.25, 0.03], [-0.9, 0.09], [-0.3, 0.13], [0.8, 0.13], [1.08, 0.1], [1.22, 0]], W)); P.push(box(0.12, 0.05, 0.16, GLASS, 1.0, 0.08, 0, 0, -0.3));
    swept(0.42, 0.42, -0.5, 0.16, 0.08, 1.42, 0.1, 0.02); swept(-0.9, 0.22, -1.16, 0.1, 0.03, 0.44, 0.05, 0.05); finS(-0.82, 0.3, -1.06, 0.18, 0.44, 0.06);
    nac(0.18, -0.02, 0.46, 0.26, 0.045); nac(0.18, -0.02, 0.56, 0.26, 0.045); nac(-0.12, -0.04, 0.92, 0.26, 0.045); nac(-0.12, -0.04, 1.02, 0.26, 0.045);
  } else if (kind === 'b1b') {
    P.push(body([[-1.2, 0.03], [-0.8, 0.1], [0, 0.14], [0.7, 0.1], [1.05, 0.05], [1.25, 0]], W, 0, 0, 0, 12, 0.8)); P.push(box(0.14, 0.04, 0.1, GLASS, 0.9, 0.06, 0, 0, -0.3));
    P.push(slabY([[0.55, -0.1], [-0.35, -0.4], [-0.6, -0.4], [-0.6, 0.4], [-0.35, 0.4], [0.55, 0.1]], 0.07, L, -0.05)); swept(0.02, 0.3, -0.62, 0.14, 0.36, 1.16, 0, 0); swept(-0.88, 0.22, -1.1, 0.1, 0.03, 0.42, 0.24, 0.24); finS(-0.78, 0.32, -1.06, 0.18, 0.46, 0.05);
    nac(-0.42, -0.1, 0.22, 0.5, 0.06, D);
  } else if (kind === 'tu22m') {
    P.push(body([[-1.2, 0.08], [-0.7, 0.12], [0, 0.13], [0.65, 0.09], [1.0, 0.05], [1.28, 0]], W, 0, 0, 0, 12, 0.9)); P.push(box(0.16, 0.04, 0.1, GLASS, 0.72, 0.09, 0, 0, -0.2));
    P.push(box(0.8, 0.14, 0.42, L, -0.02, -0.1, 0)); swept(0.12, 0.42, -0.2, 0.3, 0.12, 0.42, 0, 0); swept(-0.16, 0.26, -0.72, 0.12, 0.4, 1.12, 0, 0); swept(-0.86, 0.26, -1.18, 0.1, 0.06, 0.5, -0.02, -0.02); finS(-0.66, 0.5, -1.12, 0.2, 0.5, 0.08);
    P.push(cyl(0.075, 0.075, 0.1, K, -1.24, 0, 0.07, 10, 0, Math.PI / 2)); P.push(cyl(0.075, 0.075, 0.1, K, -1.24, 0, -0.07, 10, 0, Math.PI / 2));
  } else if (kind === 'h6') {
    P.push(body([[-1.2, 0.03], [-0.8, 0.08], [-0.2, 0.12], [0.75, 0.12], [1.05, 0.09], [1.18, 0]], W)); P.push(box(0.12, 0.05, 0.12, GLASS, 0.96, 0.07, 0, 0, -0.3));
    swept(0.36, 0.44, -0.38, 0.18, 0.12, 1.16, 0, 0.02); swept(-0.86, 0.22, -1.1, 0.1, 0.03, 0.42, 0.05, 0.05); finS(-0.72, 0.34, -1.06, 0.18, 0.42, 0.06); nac(0.12, 0, 0.17, 0.62, 0.085); nac(-0.34, -0.03, 0.66, 0.42, 0.035);
  } else if (kind === 'b2' || kind === 'b21' || kind === 'h20') {
    // flying wings: the outline (half) as a thin slab, the body and the engines on it
    const O = { b2: [[0.62, 0], [-0.42, 1.36], [-0.56, 1.2], [-0.3, 0.84], [-0.56, 0.5], [-0.4, 0.29], [-0.6, 0]], b21: [[0.6, 0], [-0.42, 1.3], [-0.58, 1.12], [-0.12, 0.52], [-0.55, 0]], h20: [[0.66, 0], [0.24, 0.4], [-0.42, 1.34], [-0.58, 1.16], [-0.14, 0.56], [-0.58, 0]] }[kind];
    P.push(slabY([...O, ...O.slice(1, -1).reverse().map(([x, z]) => [x, -z])], 0.05, W, 0));
    P.push(body([[-0.42, 0.02], [-0.2, 0.1], [0.12, 0.17], [0.34, 0.12], [0.52, 0.02]], W, 0, 0.03, 0, 12, 0.8)); P.push(box(0.09, 0.05, 0.18, GLASS, 0.27, 0.14, 0, 0, -0.5));
    for (const s of [-1, 1]) P.push(body([[-0.36, 0.03], [-0.1, 0.09], [0.14, 0.08], [0.18, 0.06]], L, 0, 0.05, s * (kind === 'b21' ? 0.2 : 0.27), 10, 0.8));
    if (kind === 'h20') finS(-0.3, 0.2, -0.44, 0.1, 0.16, 0.03, 0.36), finS(-0.3, 0.2, -0.44, 0.1, 0.16, 0.03, -0.36);
  } else if (kind === 'tu160') {
    P.push(body([[-1.3, 0.02], [-0.95, 0.08], [-0.2, 0.12], [0.6, 0.1], [1.05, 0.06], [1.36, 0]], W, 0, 0, 0, 12, 0.9)); P.push(box(0.12, 0.04, 0.09, GLASS, 1.02, 0.06, 0, 0, -0.3));
    P.push(slabY([[0.62, -0.08], [0.1, -0.3], [-0.12, -0.44], [-0.56, -0.44], [-0.62, -0.1], [-0.62, 0.1], [-0.56, 0.44], [-0.12, 0.44], [0.1, 0.3], [0.62, 0.08]], 0.05, W, 0)); swept(-0.1, 0.42, -0.72, 0.13, 0.42, 1.24, 0.02, 0.03);
    swept(-0.96, 0.24, -1.18, 0.1, 0.02, 0.34, 0.2, 0.2); finS(-0.66, 0.5, -1.16, 0.2, 0.5, 0.06); nac(-0.42, -0.08, 0.15, 0.84, 0.055, D); nac(-0.42, -0.08, 0.26, 0.84, 0.055, D);
  } else if (kind === 'vulcan') {
    P.push(body([[-1.0, 0.03], [-0.7, 0.08], [0, 0.12], [0.8, 0.12], [1.06, 0.08], [1.18, 0]], W)); P.push(box(0.1, 0.05, 0.09, GLASS, 0.88, 0.11, 0, 0, -0.2));
    P.push(slabY([[0.62, -0.1], [0.5, -0.36], [0.14, -0.62], [-0.06, -0.9], [-0.56, -1.26], [-0.84, -1.26], [-0.76, -0.1], [-0.76, 0.1], [-0.84, 1.26], [-0.56, 1.26], [-0.06, 0.9], [0.14, 0.62], [0.5, 0.36], [0.62, 0.1]], 0.06, W, 0)); finS(-0.42, 0.46, -0.78, 0.24, 0.44, 0.08);
    nac(-0.1, 0.01, 0.22, 1.3, 0.07);
  } else if (kind === 'awacs' || kind === 'il76' || kind === 'y20') {                    // high on its stand: a four engined jet with the radar on its back
    if (kind === 'awacs') P.push(cyl(0.022, 0.022, 0.62, [0.6, 0.62, 0.64], 0, -0.3, 0, 8)); P.push(body([[-1.2, 0.03], [-0.85, 0.09], [-0.2, 0.14], [0.8, 0.14], [1.05, 0.1], [1.18, 0]], W)); P.push(box(0.1, 0.05, 0.14, GLASS, 0.98, 0.09, 0, 0, -0.3));
    swept(0.36, 0.5, -0.36, 0.14, 0.1, 1.24, 0.13, 0.05); swept(-0.98, 0.24, -1.2, 0.12, 0.02, 0.44, 0.52, 0.5); finS(-0.7, 0.44, -1.0, 0.24, 0.46, 0.08); nac(0.34, 0.03, 0.32, 0.34, 0.055); nac(0.16, 0.02, 0.54, 0.34, 0.055);
    if (kind !== 'awacs') return merge(P);
    P.push(cyl(0.3, 0.3, 0.055, D, -0.38, 0.34, 0, 26)); P.push(cyl(0.26, 0.26, 0.075, W, -0.38, 0.34, 0, 26)); P.push(box(0.12, 0.2, 0.1, L, -0.38, 0.2, 0));
  } else if (kind === 'geran') {                  // a swarm: seven little deltas
    for (const [x, z] of [[0.9, 0], [0.35, 0.55], [0.35, -0.55], [-0.2, 0], [-0.2, 1.05], [-0.2, -1.05], [-0.8, 0.5]]) { P.push(slabY([[x + 0.3, 0], [x - 0.2, 0.3], [x - 0.26, 0.3], [x - 0.24, -0.3], [x - 0.2, -0.3]].map(([a, b]) => [a, z + b]), 0.05, W, 0)); P.push(body([[-0.3, 0.02], [-0.1, 0.05], [0.12, 0.05], [0.32, 0]], L, x, 0.02, z, 8)); }
  } else if (kind === 'kh101' || kind === 'cj20') {
    for (const [x, z] of [[0.55, 0], [-0.05, 0.6], [-0.05, -0.6]]) { P.push(body([[-0.6, 0.05], [-0.5, 0.09], [0.4, 0.09], [0.6, 0.05], [0.68, 0]], W, x, 0, z, 10)); P.push(box(0.14, 0.02, 0.62, L, x, 0.02, z)); P.push(box(0.1, 0.02, 0.3, L, x - 0.5, 0.02, z)); P.push(box(0.1, 0.14, 0.02, L, x - 0.5, 0.1, z)); }
  } else if (kind === 'strike' || kind === 'tornado') {
    return merge([jetParts(W, 0.62, 0.45, 0, 0), jetParts(W, 0.62, -0.15, 0, 0.52), jetParts(W, 0.62, -0.15, 0, -0.52), jetParts(W, 0.62, -0.75, 0, 1.04)]);
  } else {                                        // tu95: four pairs of propellers on swept wings
    P.push(body([[-1.28, 0.03], [-0.8, 0.085], [-0.2, 0.11], [0.85, 0.11], [1.1, 0.085], [1.24, 0]], W)); P.push(box(0.1, 0.05, 0.12, GLASS, 1.02, 0.07, 0, 0, -0.3));
    swept(0.34, 0.36, -0.48, 0.15, 0.08, 1.3, 0.05, 0.02); swept(-0.92, 0.22, -1.16, 0.1, 0.03, 0.42, 0.05, 0.05); finS(-0.78, 0.34, -1.1, 0.18, 0.46, 0.06);
    nac(0.2, 0.02, 0.42, 0.62, 0.045); nac(-0.08, 0.02, 0.86, 0.56, 0.04);
    for (const s of [-1, 1]) for (const [x, z] of [[0.53, 0.42], [0.22, 0.86]]) for (let k = 0; k < 4; k++) P.push(part(new (T().BoxGeometry)(0.01, 0.4, 0.025), 0.35, x, 0.02, z * s, k * Math.PI / 4));
  }
  return merge(P);
}
// the round stand: a dark foot with a rim in the colour of the power
export function stand() {
  return merge([cyl(1.12, 1.06, 0.1, K, 0, 0.05, 0, 40), cyl(1.075, 1.03, 0.05, W, 0, 0.115, 0, 40), cyl(0.95, 0.95, 0.02, 0.5, 0, 0.142, 0, 40)]);
}
// a capital: towers round a domed hall
function city() {
  const P = [box(1.5, 0.05, 1.3, D, 0, -0.05, 0)]; for (const [x, z, w, h] of [[-0.55, -0.4, 0.24, 0.62], [-0.2, -0.46, 0.2, 0.9], [0.14, -0.42, 0.26, 0.52], [0.5, -0.4, 0.22, 0.74], [-0.58, 0.02, 0.22, 0.4], [0.58, 0.04, 0.2, 0.5], [-0.42, 0.42, 0.26, 0.3], [0.44, 0.44, 0.24, 0.34]]) P.push(box(w, h, w, W, x, 0, z));
  P.push(box(0.62, 0.2, 0.3, L, 0, 0, 0.16)); P.push(cyl(0.11, 0.13, 0.14, W, 0, 0.27, 0.16, 14)); P.push(cyl(0.02, 0.12, 0.16, L, 0, 0.42, 0.16, 14)); P.push(cyl(0.004, 0.018, 0.18, W, 0, 0.58, 0.16, 6)); return merge(P);
}
export const FIGURES = { city, army: tank, fleet: warship, carrier, airbase, sam, factory, tu95: () => bomber('tu95'), tu22m: () => bomber('tu22m'), h6: () => bomber('h6'), b52: () => bomber('b52'), b1b: () => bomber('b1b'), b2: () => bomber('b2'), awacs: () => bomber('awacs'), il76: () => bomber('il76'), y20: () => bomber('y20'), geran: () => bomber('geran'), kh101: () => bomber('kh101'), cj20: () => bomber('cj20'), b21: () => bomber('b21'), h20: () => bomber('h20'), tu160: () => bomber('tu160'), vulcan: () => bomber('vulcan'), tornado: () => bomber('tornado'), strike: () => bomber('strike'), hunters: () => bomber('strike'), iskander: sam, df17: sam };
