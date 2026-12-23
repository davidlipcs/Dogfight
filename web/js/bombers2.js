// More heavy bombers, in code like bombers.js (which adds them to its own): the flying wings (B-2A Spirit, B-21 Raider,
// the Chinese H-20 whose shape is not public: a guess from the published drawings), the Tu-160M, the Avro Vulcan B.2
// and the Tornado IDS.  A flying wing is one skin: a height over its outline, so body, engine humps and wing flow into
// each other.  Frame as in bombers.js; `aft` = metres behind the nose.
import { THREE } from './util.js';

const PI = Math.PI;
export const DESIGNS2 = {
  b2: { name: 'B–2A Spirit', nation: 'us', mark: 'uslow', bomber: true, paint: 0x40474d, accent: 0x343a3f,
    fus: [[11.2, 0.05, 0.05, 0], [5, 1.9, 1.6, 0.4], [0, 2.0, 1.4, 0.2], [-9.8, 0.1, 0.05, 0]], canopy: [[7.6, 5.6], 1.6, 0.7], seats: [0.4],
    wing: { root: [7.5, -5], tip: [-6.9, -8.6], x0: 4, x1: 26.2, z0: 0, z1: 0.1, thick: 0.1 }, vtails: [], nozzles: [[-4.85, -5.4, 0.75, 0.5], [4.85, -5.4, 0.75, 0.5]], gun: [0, 9, 0],
    gear: [[0, 6.9, -0.9, 1.75, 0.45, 95, 2], [-6.1, -2.8, -0.7, 1.85, 0.56, 95, 4], [6.1, -2.8, -0.7, 1.85, 0.56, 95, 4]] },
  b21: { name: 'B–21A Raider', nation: 'us', mark: 'uslow', bomber: true, paint: 0x868d91, accent: 0x737a7f,
    fus: [[9.2, 0.05, 0.05, 0], [4, 1.9, 1.6, 0.4], [0, 2.0, 1.4, 0.2], [-6.8, 0.1, 0.05, 0]], canopy: [[5.8, 4.2], 1.5, 0.7], seats: [0.4],
    wing: { root: [6, -3], tip: [-5.4, -7.3], x0: 4, x1: 21.3, z0: 0, z1: 0.1, thick: 0.1 }, vtails: [], nozzles: [[-3.0, -3.6, 0.6, 0.45], [3.0, -3.6, 0.6, 0.45]], gun: [0, 7, 0],
    gear: [[0, 5.2, -0.9, 1.7, 0.42, 95, 2], [-4.3, -2.0, -0.7, 1.8, 0.62, 95, 2], [4.3, -2.0, -0.7, 1.8, 0.62, 95, 2]] },
  h20: { name: 'H–20', nation: 'cn', bomber: true, paint: 0x596066, accent: 0x474d52,
    fus: [[10.6, 0.05, 0.05, 0], [5, 2.0, 1.6, 0.4], [0, 2.2, 1.4, 0.2], [-8.0, 0.1, 0.05, 0]], canopy: [[6.6, 4.8], 1.5, 0.7], seats: [0.4],
    wing: { root: [4.5, -3], tip: [-5.8, -7.9], x0: 6.5, x1: 22.5, z0: 0, z1: 0.1, thick: 0.1 }, vtails: [], nozzles: [[-4.0, -4.4, 0.7, 0.5], [4.0, -4.4, 0.7, 0.5]], gun: [0, 8, 0],
    gear: [[0, 6.2, -0.9, 1.75, 0.45, 95, 2], [-5.2, -2.4, -0.7, 1.85, 0.56, 95, 4], [5.2, -2.4, -0.7, 1.85, 0.56, 95, 4]] },
  tu160: { name: 'Tu–160M', nation: 'ru', bomber: true, paint: 0xaeb4b5, accent: 0x8f9697,
    fus: [[29.2, 0.03, 0.03, -0.75], [20, 1.35, 1.5, 0.1], [0, 1.7, 1.5, 0], [-24.9, 0.15, 0.15, 1.1]], canopy: [[23.6, 20.4], 0.9, 0.5], seats: [0.4],
    wing: { root: [2.4, -9.6], tip: [-12.6, -15.0], x0: 8.2, x1: 25.3, z0: 0, z1: 0.1, thick: 0.1 }, vtails: [], nozzles: [[-5.15, -16.6, -1.1, 0.95], [-3.1, -16.6, -1.1, 0.95], [3.1, -16.6, -1.1, 0.95], [5.15, -16.6, -1.1, 0.95]], gun: [0, -24, 1.1],
    gear: [[0, 15.6, -1.2, 1.9, 0.54, -95, 2], [-2.75, -2.2, -1.0, 2.0, 0.63, 95, 6], [2.75, -2.2, -1.0, 2.0, 0.63, 95, 6]] },
  vulcan: { name: 'Avro Vulcan B.2', nation: 'eu', mark: 'uklow', bomber: true, camo: ['#5d6467', '#3f4a3a'], paint: 0xffffff, accent: 0x565c5f, belly: 0x8b9294,
    fus: [[16.2, 0.05, 0.05, 0], [10, 1.42, 1.45, 0], [0, 1.45, 1.45, 0], [-14.2, 0.5, 0.6, 0.35]], canopy: [[13.0, 11.0], 0.7, 0.4], seats: [0.4],
    wing: { root: [8.6, -10], tip: [-7.6, -11.1], x0: 1.4, x1: 16.9, z0: 0, z1: 0, thick: 0.1 }, vtails: [], nozzles: [[-3.25, -11.4, 0, 0.5], [-2.0, -11.6, 0, 0.5], [2.0, -11.6, 0, 0.5], [3.25, -11.4, 0, 0.5]], gun: [0, -14, 0.3],
    gear: [[0, 9.4, -0.9, 2.2, 0.4, 95, 2], [-4.75, -1.3, -0.5, 2.6, 0.38, -95, 8], [4.75, -1.3, -0.5, 2.6, 0.38, -95, 8]] },
  tornado: { name: 'Tornado IDS', nation: 'eu', mark: 'de', bomber: true, paint: 0x777e83, accent: 0x5f666b,
    fus: [[8.6, 0.02, 0.02, -0.25], [4, 0.62, 0.75, 0.05], [0, 0.95, 0.8, 0], [-7.4, 0.9, 0.5, 0]], canopy: [[5.4, 1.9], 0.5, 0.5], seats: [0.25, 0.68],
    wing: { root: [0.6, -2.8], tip: [-3.6, -4.9], x0: 1.7, x1: 6.0, z0: 0.35, z1: 0.3, thick: 0.1 }, vtails: [], nozzles: [[-0.52, -7.2, -0.05, 0.36], [0.52, -7.2, -0.05, 0.36]], gun: [0.4, 6, -0.6],
    gear: [[0, 4.4, -0.6, 1.3, 0.24, 95, 2], [-1.5, -1.3, -0.55, 1.35, 0.4, 95, 1], [1.5, -1.3, -0.55, 1.35, 0.4, 95, 1]] },
};

const lerp = (a, b, t) => a + (b - a) * t, c01 = (v) => Math.min(1, Math.max(0, v));
const S = (a, b, v) => { const t = c01((v - a) / (b - a)); return t * t * t * (t * (6 * t - 15) + 10); };
const foil = (u) => (u <= 0 || u >= 1 ? 0 : 10 * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1015 * u ** 4));          // 0 .. 1, highest at 30 %
const lin = (st, x) => { if (x <= st[0][0]) return st[0][1]; for (let i = 0; i < st.length - 1; i++) if (x <= st[i + 1][0]) return lerp(st[i][1], st[i + 1][1], (x - st[i][0]) / (st[i + 1][0] - st[i][0])); return st[st.length - 1][1]; };
// the same through the points, but smooth
const soft = (st, x) => {
  if (x <= st[0][0]) return st[0][1];
  for (let i = 0; i < st.length - 1; i++) if (x <= st[i + 1][0]) {
    const p1 = st[i], p2 = st[i + 1], p0 = st[i - 1] || [2 * p1[0] - p2[0], p2[1]], p3 = st[i + 2] || [2 * p2[0] - p1[0], p1[1]], h = p2[0] - p1[0], t = (x - p1[0]) / h, m1 = (p2[1] - p0[1]) / (p2[0] - p0[0]) * h, m2 = (p3[1] - p1[1]) / (p3[0] - p1[0]) * h;
    return (2 * t ** 3 - 3 * t * t + 1) * p1[1] + (t ** 3 - 2 * t * t + t) * m1 + (-2 * t ** 3 + 3 * t * t) * p2[1] + (t ** 3 - t * t) * m2;
  }
  return st[st.length - 1][1];
};

// ------------------------------------------------------------------ the flying wings
// o: cg (aft), le / te: the outline [x, aft], T / B: how thick the skin is over / under the middle plane by x, C: the chord the
// section is made for by x, z0: how the plane itself bends, extra(x, aft): humps on the top
class Skin {
  constructor(o) { Object.assign(this, o); this.half = o.te[o.te.length - 1][0]; }
  LE(x) { return lin(this.le, Math.abs(x)); }
  TE(x) { return lin(this.te, Math.abs(x)); }
  z(x, a, top) {
    const X = Math.abs(x), le = this.LE(X), te = this.TE(X), base = soft(this.z0, X), c = te - le;
    if (c < 0.02) return base;
    const xs = X < 3 ? 3 * ((X / 3) ** 2) * (2 - X / 3) : X, u = (a - this.LE(xs)) / soft(this.C, X), dl = Math.max(0, a - le), dt = Math.max(0, te - a), Ll = Math.min(0.9, c * 0.2), Lt = Math.min(2.4, c * 0.5);
    const kl = dl >= Ll ? 1 : Math.sqrt(1 - (1 - dl / Ll) ** 2), kt = dt >= Lt ? 1 : 1 - (1 - dt / Lt) ** 1.7, h = soft(top ? this.T : this.B, X) * foil(Math.min(0.985, Math.max(0.0005, u))) * kl * kt;
    return top ? base + h + (this.extra ? this.extra(X, a) * kl * kt : 0) : base - h - (this.under ? this.under(X, a) * kl * kt : 0);
  }
  n(x, a, top) {
    const e = 0.06, zx = (this.z(x + e, a, top) - this.z(x - e, a, top)) / (2 * e), zy = (this.z(x, a - e, top) - this.z(x, a + e, top)) / (2 * e), l = Math.hypot(zx, zy, 1) * (top ? 1 : -1);
    return [-zx / l, -zy / l, 1 / l];
  }
  y(a) { return this.cg - a; }
  // the whole skin: columns across the span, rows along the flow (close together near the edges, even in the middle)
  hull() {
    const xs = [], H = this.half, brk = [...new Set([...this.le, ...this.te].map((p) => p[0]))].sort((p, q) => p - q);
    for (let i = 0; i < brk.length - 1; i++) { const a = brk[i], b = brk[i + 1], n = Math.max(1, Math.round((b - a) / (a < 8 ? 0.42 : 0.95))); for (let k = 0; k < n; k++) xs.push(lerp(a, b, k / n)); }
    xs.push(H); const X = [...xs.slice(1).reverse().map((v) => -v), ...xs], fr = [0, 0.03, 0.1, 0.22, 0.4, 0.65, 1.0], bk = [0.9, 0.45, 0.18, 0], len = Math.max(...this.te.map((p) => p[1])), Y = [];
    for (let a = 0.6; a < len; a += 0.42) Y.push(a);
    const rows = (x) => { const le = this.LE(x), te = this.TE(x), c = te - le, k = Math.min(1, c / 2.6); return [...fr.map((v) => le + v * k), ...Y.map((a) => Math.min(te - bk[0] * k, Math.max(le + fr[fr.length - 1] * k, a))), ...bk.map((v) => te - v * k)]; };
    const out = [];
    for (const top of [true, false]) {
      const pos = [], nor = [], idx = [], m = fr.length + Y.length + bk.length;
      for (const x of X) for (const a of rows(x)) { pos.push(x, this.y(a), this.z(x, a, top)); const e = Math.abs(x) >= H - 0.01 ? Math.sign(x) * (H - 0.08) : x; nor.push(...this.n(e, Math.min(this.TE(e) - 0.03, Math.max(this.LE(e) + 0.03, a)), top)); }
      const far = (p, q) => Math.abs(pos[p * 3] - pos[q * 3]) + Math.abs(pos[p * 3 + 1] - pos[q * 3 + 1]) > 1e-4, tri = (a, b, c) => { if (far(a, b) && far(b, c) && far(a, c)) idx.push(...(top ? [a, b, c] : [a, c, b])); };
      for (let i = 0; i < X.length - 1; i++) for (let j = 0; j < m - 1; j++) { const p = i * m + j; tri(p, p + 1, p + m); tri(p + m, p + 1, p + m + 1); }
      out.push(this.geo(pos, nor, idx));
    }
    return out;
  }
  geo(pos, nor, idx) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g; }
  // a patch laid on the skin: f(s, t) -> [x, aft], s and t 0 .. 1
  patch(f, ns = 8, nt = 6, off = 0.025, top = true) {
    const pos = [], nor = [], idx = [];
    for (let j = 0; j <= nt; j++) for (let i = 0; i <= ns; i++) { const [x, a] = f(i / ns, j / nt), n = this.n(x, a, top); pos.push(x + n[0] * off, this.y(a) + n[1] * off, this.z(x, a, top) + n[2] * off); nor.push(...n); }
    for (let j = 0; j < nt; j++) for (let i = 0; i < ns; i++) { const p = j * (ns + 1) + i; idx.push(p, p + ns + 1, p + 1, p + 1, p + ns + 1, p + ns + 2); }
    return this.geo(pos, nor, idx);
  }
  // a gap line between panels, along points [x, aft]
  seam(pts, w = 0.055, top = true) {
    const pos = [], nor = [], idx = [];
    for (let k = 0; k < pts.length - 1; k++) {
      const [x0, a0] = pts[k], [x1, a1] = pts[k + 1], L = Math.hypot(x1 - x0, a1 - a0), n = Math.max(1, Math.ceil(L / 0.6)), px = -(a1 - a0) / L * w / 2, pa = (x1 - x0) / L * w / 2;
      for (let i = 0; i <= n; i++) for (const s of [1, -1]) { const x = lerp(x0, x1, i / n) + s * px, a = lerp(a0, a1, i / n) + s * pa, q = this.n(x, a, top); pos.push(x, this.y(a), this.z(x, a, top) + (top ? 0.014 : -0.014)); nor.push(...q); if (i < n) { if (s > 0) { const p = pos.length / 3 - 1; idx.push(p, p + 1, p + 2, p + 2, p + 1, p + 3); } } }
    }
    return this.geo(pos, nor, idx);
  }
  // an engine's hump with its mouth: { x, w: [half width front, back], a: [front, back], h, open (share of h at the mouth), teeth, bite }
  pod(o, m) {
    const pos = [], idx = [], ns = 24, nt = 22, sx = m ? -1 : 1, zig = (s) => { const q = (s + 1) / 2 * o.teeth, f = q - Math.floor(q); return o.bite * (1 - Math.abs(2 * f - 1)); };
    const hump = (s, t) => o.h * (t < 0.16 ? lerp(o.open, 1, S(0, 0.16, t)) : 1 - S(0.2, 1, t)) * (1 - Math.abs(s) ** 3.2) ** 0.62, at = (s, t) => { const x = o.x + s * lerp(o.w[0], o.w[1], t), a = lerp(o.a[0] - zig(s), o.a[1], t); return [x, a, this.z(x, a, true)]; };
    for (let j = 0; j <= nt; j++) for (let i = 0; i <= ns; i++) { const s = i / ns * 2 - 1, t = (j / nt) ** 1.25, [x, a, z] = at(s, t); pos.push(sx * x, this.y(a), z + hump(s, t) - (Math.abs(s) === 1 || j === nt ? 0.02 : 0)); }
    for (let j = 0; j < nt; j++) for (let i = 0; i < ns; i++) { const p = j * (ns + 1) + i; idx.push(...(m ? [p, p + 1, p + ns + 1, p + 1, p + ns + 2, p + ns + 1] : [p, p + ns + 1, p + 1, p + 1, p + ns + 1, p + ns + 2])); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const mp = [], mi = []; for (let i = 0; i <= ns; i++) { const s = i / ns * 2 - 1, [x, a, z] = at(s, 0); mp.push(sx * x, this.y(a + 0.22), z - 0.05, sx * x, this.y(a + 0.22), z + hump(s, 0) * 0.97); } for (let i = 0; i < ns; i++) mi.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    const mouth = new THREE.BufferGeometry(); mouth.setAttribute('position', new THREE.Float32BufferAttribute(mp, 3)); mouth.setIndex(mi); mouth.computeVertexNormals();
    return [g, mouth];
  }
}
const mir = (g) => { const q = g.clone(); q.applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1)); if (q.index) { const i = q.index.array; for (let k = 0; k < i.length; k += 3) { const t = i[k]; i[k] = i[k + 1]; i[k + 1] = t; } } return q; };

export function shapes2({ loft, patch, wing, fin, tube, disc, boxAt, missile, DARK, GLASS, HOT, RADOME }) {
  // what all the flying wings share: the skin, a darker band along the leading edge, seams, windows, engines, exhausts
  function flying(d, o) {
    const K = new Skin(o), P = [], both = (g, m, c) => P.push([g, m, c], [mir(g), m, c]), H = K.half;
    for (const g of K.hull()) P.push([g, 'paint', d.paint]);
    for (const top of [true, false]) both(K.patch((s, t) => { const x = lerp(0.02, H - 1.2, s), le = K.LE(x); return [x, le + lerp(0.12, Math.min(o.band || 0.62, (K.TE(x) - le) * 0.3), t)]; }, 60, 3, 0.012, top), 'paint', d.accent);
    for (const p of o.pods) for (const m of [false, true]) { const [g, mouth] = K.pod(p, m); P.push([g, 'paint', d.paint], [mouth, 'dark', DARK]); }
    for (const p of o.pods) both(K.patch((s, t) => { const q = s * 2 - 1; return [p.x + q * lerp(p.ex[2], p.ex[3], t), lerp(p.ex[0], p.ex[1] - (1 - Math.abs(q)) * (p.ex[4] || 0), t)]; }, 14, 5, 0.03), 'dark', 0x25221f);
    for (const w of o.panes) both(K.patch((s, t) => [lerp(w.x[0], w.x[1], s) + (w.lean || 0) * t, lerp(w.f(s), w.r(s), t)], 10, 8, 0.03), 'glass', GLASS);
    // the gaps between the panels: a shade darker than the paint (black hairlines would only flicker from the outside camera)
    const gap = new THREE.Color(d.accent).multiplyScalar(0.66).getHex();
    for (const l of o.seams || []) both(K.seam(l, 0.07), 'paint', gap);
    for (const l of o.below || []) both(K.seam(l, 0.08, false), 'paint', gap);
    for (const l of o.middle || []) P.push([K.seam(l, 0.08, false), 'paint', gap]);
    const mk = (x, a, s, top) => { const n = K.n(x, a, top); return { p: [x, K.y(a), K.z(x, a, top) + n[2] * 0.05], s, up: top }; };
    return { parts: P, body: d.fus, props: [], marks: [mk(-o.star[0], o.star[1], o.star[2], true), mk(o.star[0], o.star[1], o.star[2], false)].concat(d.nation === 'us' ? [] : [mk(o.star[0], o.star[1], o.star[2], true), mk(-o.star[0], o.star[1], o.star[2], false)]) };
  }
  const near = (l, k) => l.map(([x, a]) => [x, a - k]);
  function b2(d) {
    const le = [], L = (x) => 0.672 + 0.666 * x - 0.672 * Math.exp(-x / 1.6);
    for (const x of [0, 0.3, 0.7, 1.2, 1.8, 2.5, 3.4, 4.6, 6, 26.2]) le.push([x, L(x)]);
    const te = [[0, 21.03], [5.43, 17.45], [9.6, 20.2], [16.1, 15.9], [22.81, 20.36], [26.2, L(26.2)]];
    return flying(d, { cg: 11.2, le, te, z0: [[0, 0], [6, 0.05], [12, 0.12], [26.2, 0.3]], C: [[0, 22], [5.43, 16.8], [9.6, 13.4], [16.1, 6.6], [22.81, 4.8], [26.2, 3.4]],
      T: [[0, 1.2], [3, 1.13], [6, 0.98], [9.6, 0.72], [16.1, 0.33], [22.81, 0.22], [26.2, 0.05]], B: [[0, 1.3], [3, 1.24], [6, 1.04], [9.6, 0.64], [16.1, 0.21], [22.81, 0.14], [26.2, 0.03]],
      extra: (x, a) => 1.2 * Math.exp(-((x / 2.05) ** 2.9)) * S(2.5, 6.1, a) * (1 - S(7.6, 16.8, a)),
      pods: [{ x: 4.85, w: [1.95, 1.5], a: [7.3, 16.4], h: 0.98, open: 0.78, teeth: 2, bite: 0.6, ex: [14.5, 16.5, 1.25, 0.8, -0.9] }],
      panes: [{ x: [0.07, 1.02], f: (s) => 3.95 + 0.34 * s * s, r: (s) => 5.1 + 0.32 * s * s }, { x: [1.12, 1.84], f: (s) => 4.36 + 0.5 * s, r: (s) => 5.46 + 0.62 * s, lean: 0.06 }],
      seams: [near([[9.75, 20.0], [16.05, 15.75]], 1.7), [[9.75, 18.3], [9.75, 19.9]], [[13.0, 16.1], [13.0, 17.7]], near([[16.2, 15.95], [22.7, 20.2]], 1.45), [[19.3, 16.55], [19.3, 17.95]], [[17.0, 14.98], [17.0, 16.3]], near([[22.9, 20.2], [25.4, 18.5]], 1.1), near([[0.05, 20.95], [3.4, 18.7]], 2.2), [[3.4, 16.5], [3.4, 18.6]],
        near([[6.1, 17.95], [9.5, 20.1]], 1.9), [[6.1, 16.0], [6.1, 17.8]], [[2.3, 6.4], [2.6, 9.2], [2.4, 13.6]], [[7.4, 8.2], [7.7, 13.2]], [[0.05, 9.0], [0.9, 9.6], [0.05, 10.2]]],
      below: [[[0.55, 7.7], [0.95, 7.2], [1.7, 8.0], [2.5, 7.2], [2.5, 14.6], [1.7, 13.8], [0.95, 14.6], [0.55, 14.1], [0.55, 7.7]], [[1.55, 7.8], [1.55, 14.0]], [[5.0, 10.6], [7.2, 11.2], [7.2, 16.0], [5.0, 15.4], [5.0, 10.6]], [[6.1, 10.9], [6.1, 15.7]], [[0.05, 3.1], [0.6, 3.5], [0.6, 6.3], [0.05, 6.7]], near([[9.75, 20.0], [16.05, 15.75]], 1.7), near([[16.2, 15.95], [22.7, 20.2]], 1.45), near([[22.9, 20.2], [25.4, 18.5]], 1.1), [[3.2, 7.2], [3.2, 14.8]], [[9.0, 8.6], [9.3, 16.4]]],
      middle: [[[0, 7.6], [0, 14.2]]], star: [13.6, 13.0, 1.9] });
  }
  function b21(d) {
    const le = [], L = (x) => 0.5 + 0.66 * x - 0.5 * Math.exp(-x / 1.4);
    for (const x of [0, 0.3, 0.7, 1.2, 1.8, 2.5, 3.4, 4.6, 6, 21.3]) le.push([x, L(x)]);
    const te = [[0, 16.0], [8.7, 10.26], [18.27, 16.56], [21.3, L(21.3)]];
    return flying(d, { cg: 9.2, le, te, band: 0.5, z0: [[0, 0], [5, 0.06], [10, 0.14], [21.3, 0.32]], C: [[0, 17.4], [4.4, 12.6], [8.7, 6.4], [18.27, 4.3], [21.3, 3.2]],
      T: [[0, 1.12], [3, 1.0], [5.6, 0.72], [8.7, 0.42], [14, 0.28], [18.27, 0.2], [21.3, 0.05]], B: [[0, 1.42], [2.6, 1.34], [5.2, 0.86], [8.7, 0.3], [14, 0.18], [18.27, 0.13], [21.3, 0.03]],
      extra: (x, a) => 1.32 * Math.exp(-((x / 1.95) ** 2.5)) * S(1.9, 5.6, a) * (1 - S(6.6, 14.4, a)) + 0.5 * Math.exp(-(((x - 3.2) / 1.25) ** 2)) * S(5.4, 7.0, a) * (1 - S(8.4, 12.6, a)),
      pods: [{ x: 3.15, w: [1.3, 1.1], a: [6.0, 11.6], h: 0.42, open: 0.7, teeth: 1, bite: 0.5, ex: [11.2, 13.1, 0.95, 0.8, -0.5] }],
      panes: [{ x: [0.06, 1.0], f: (s) => 3.3 + 0.2 * s * s, r: (s) => 4.5 + 0.16 * s * s }, { x: [1.2, 1.72], f: (s) => 3.9 + 1.0 * s, r: (s) => 4.7 + 0.62 * s }],
      seams: [near([[8.8, 10.35], [18.1, 16.45]], 1.35), [[11.6, 10.85], [11.6, 12.1]], [[15.0, 13.1], [15.0, 14.4]], near([[0.05, 15.9], [8.5, 10.4]], 1.7), [[4.2, 11.6], [4.2, 13.1]], [[2.1, 5.6], [2.2, 8.6]], near([[18.4, 16.4], [20.7, 14.9]], 0.9)],
      below: [[[0.05, 5.3], [0.8, 4.7], [1.6, 5.3], [1.6, 11.2], [0.8, 11.8], [0.05, 11.2]], [[3.5, 8.9], [5.2, 9.3], [5.2, 12.4], [3.5, 12.6], [3.5, 8.9]], near([[8.8, 10.35], [18.1, 16.45]], 1.35), [[0.05, 2.6], [0.55, 2.9], [0.55, 4.4], [0.05, 4.6]]],
      middle: [[[0, 5.3], [0, 11.2]]], star: [12.2, 10.6, 1.5] });
  }
  function h20(d) {
    const te = [[0, 18.6], [9.72, 12.29], [19.3, 18.52], [22.5, 16.4]], le = [[0, 0], [0.5, 0.42], [1.2, 1.08], [2.2, 2.0], [4.4, 4.05], [6.2, 5.72], [7.0, 6.36], [22.5, 16.4]];
    const R = flying(d, { cg: 10.6, le, te, z0: [[0, 0], [5, 0.06], [10, 0.14], [22.5, 0.34]], C: [[0, 20], [4.6, 14.6], [9.72, 7.0], [19.3, 4.6], [22.5, 3.4]],
      T: [[0, 1.22], [3, 1.12], [6, 0.86], [9.72, 0.46], [15, 0.3], [19.3, 0.22], [22.5, 0.05]], B: [[0, 1.4], [3, 1.3], [6, 0.9], [9.72, 0.36], [15, 0.2], [19.3, 0.14], [22.5, 0.03]],
      extra: (x, a) => 1.18 * Math.exp(-((x / 2.1) ** 2.7)) * S(2.8, 6.4, a) * (1 - S(7.6, 16.0, a)),
      pods: [{ x: 4.0, w: [1.7, 1.35], a: [7.8, 15.2], h: 0.86, open: 0.74, teeth: 3, bite: 0.42, ex: [13.2, 14.7, 1.1, 0.8, -0.7] }],
      panes: [{ x: [0.07, 1.0], f: (s) => 4.2 + 0.3 * s * s, r: (s) => 5.3 + 0.28 * s * s }, { x: [1.1, 1.78], f: (s) => 4.55 + 0.45 * s, r: (s) => 5.6 + 0.6 * s }],
      seams: [near([[9.9, 12.4], [19.1, 18.4]], 1.5), [[13, 12.9], [13, 14.3]], [[16.2, 15.0], [16.2, 16.4]], near([[0.05, 18.5], [9.4, 12.5]], 1.9), [[4.6, 13.7], [4.6, 15.4]], [[2.4, 6.6], [2.5, 12.6]], near([[19.5, 18.3], [21.8, 16.8]], 1.0)],
      below: [[[0.05, 6.6], [0.9, 5.9], [1.8, 6.6], [1.8, 13.2], [0.9, 13.9], [0.05, 13.2]], [[4.3, 10.6], [6.2, 11.0], [6.2, 14.4], [4.3, 14.8], [4.3, 10.6]], near([[9.9, 12.4], [19.1, 18.4]], 1.5), [[0.05, 3.4], [0.6, 3.8], [0.6, 5.5], [0.05, 5.7]]],
      middle: [[[0, 6.6], [0, 13.2]]], star: [12.6, 12.0, 1.6] });
    // the small canted tails of the drawings
    for (const s of [1, -1]) { const f = fin([[-0.1, -0.7, -4.0, 0.05], [2.0, -2.7, -4.7, 0.045], [2.2, -3.2, -4.8, 0.03]], 0, 0); f.rotateY(s * 0.6); f.translate(s * 5.3, 0, 0.1); R.parts.push([f, 'paint', d.paint]); }
    return R;
  }

  function tu160(d) {
    const F = [[29.2, 0.03, 0.03, -0.8], [28.0, 0.34, 0.34, -0.74], [25.6, 0.78, 0.82, -0.52], [23.0, 1.12, 1.24, -0.18], [20.6, 1.36, 1.56, 0.1], [17, 1.5, 1.66, 0.18], [10, 1.66, 1.62, 0.14, 2.2], [2, 1.9, 1.5, 0.08, 2.5], [-8, 1.8, 1.42, 0.12, 2.5], [-15, 1.42, 1.3, 0.3, 2.2], [-20, 0.86, 0.92, 0.72], [-24.0, 0.34, 0.38, 1.06], [-24.9, 0.1, 0.1, 1.12]];
    const P = [[loft(F, 34, 44), 'paint', d.paint]];
    for (const m of [false, true]) {
      const s = m ? -1 : 1;
      // the glove flows out of the body from behind the cockpit, the outer wing swings in it (set at 35 degrees)
      P.push([wing([[0.9, 18.6, -12.6, 0.06, 0.09], [1.9, 14.6, -12.4, 0.05, 0.085], [3.2, 9.9, -11.9, 0.04, 0.09], [4.8, 6.1, -11.3, 0.03, 0.1], [6.6, 3.2, -10.7, 0.02, 0.105], [8.3, 1.0, -10.1, 0.01, 0.11], [9.0, 0.0, -9.6, 0.01, 0.1]], m, 0.004), 'paint', d.paint]);
      P.push([wing([[7.9, 0.4, -8.6, 0.0, 0.11], [12, -2.8, -9.8, 0.03, 0.105], [19, -8.1, -12.6, 0.08, 0.095], [24.6, -12.3, -14.8, 0.12, 0.085], [25.35, -13.3, -15.1, 0.12, 0.05]], m), 'paint', d.paint]);
      P.push([boxAt(0.12, 6.6, 0.5, s * 8.45, -5.2, 0.42), 'paint', d.accent]);                                    // the fence at the pivot
      for (const [x0, y0, x1, y1] of [[9.4, -8.0, 16.4, -10.6], [16.8, -10.8, 23.8, -13.6]]) P.push([boxAt(0.08, 0.08, 0.02, 0, 0, 0).applyMatrix4(new THREE.Matrix4().makeScale(Math.hypot(x1 - x0, y1 - y0) / 0.08, 0.8, 1)).rotateZ(Math.atan2(y1 - y0, x1 - x0) * s).translate(s * (x0 + x1) / 2, (y0 + y1) / 2, 0.32), 'dark', 0x5a6062]);
      // two engines side by side under each glove, a wedge between their intakes
      const N = [[1.2, 1.98, 1.06, 0.06, 7], [-1.0, 2.06, 1.14, 0, 6], [-8, 2.06, 1.12, 0, 5], [-13, 1.98, 1.02, 0.02, 4], [-15.4, 1.9, 0.92, 0.04, 3.4]], g = loft(N, 30, 18); g.translate(s * 4.12, 0, -1.12); P.push([g, 'paint', d.paint]);
      for (const q of [-1.02, 1.02]) {
        const mt = new THREE.PlaneGeometry(1.74, 1.8); mt.rotateX(PI / 2); mt.rotateZ(PI); mt.translate(s * 4.12 + q, 1.24, -1.1); P.push([mt, 'dark', DARK]);
        P.push([tube(0.96, 0.82, 2.0, s * 4.12 + q, -15.9, -1.06, 24, true), 'metal', 0x5b534b], [tube(0.99, 0.97, 0.5, s * 4.12 + q, -15.0, -1.06, 24, true), 'metal', 0x827a70], [disc(0.84, s * 4.12 + q, -15.4, -1.06, 24, false), 'dark', DARK]);
      }
      const w = new THREE.BufferGeometry(); w.setAttribute('position', new THREE.Float32BufferAttribute([0, 4.0, 0.95, 0.5, 1.0, 0.95, -0.5, 1.0, 0.95, 0, 4.0, -0.95, 0.5, 1.0, -0.95, -0.5, 1.0, -0.95], 3)); w.setIndex([0, 2, 1, 3, 4, 5, 0, 1, 4, 0, 4, 3, 0, 3, 5, 0, 5, 2]); w.computeVertexNormals(); w.translate(s * 4.12, 0, -1.12); P.push([w, 'paint', d.accent]);
      P.push([boxAt(4.1, 3.0, 0.14, s * 4.12, 2.4, -0.12), 'paint', d.paint]);
      P.push([wing([[0.2, -16.8, -22.0, 3.35, 0.08], [6.2, -20.9, -23.3, 3.35, 0.07], [6.63, -21.5, -23.4, 3.35, 0.04]], m, 0), 'paint', d.paint]);
    }
    P.push([fin([[1.0, -9.0, -21.0, 0.035], [2.0, -12.4, -21.6, 0.07], [3.3, -15.2, -22.3, 0.085]]), 'paint', d.paint], [fin([[3.4, -15.3, -22.4, 0.085], [8.7, -20.0, -23.9, 0.08], [9.25, -20.9, -24.0, 0.05]]), 'paint', d.paint], [boxAt(0.5, 5.4, 0.5, 0, -19.4, 3.36), 'paint', d.accent]);
    P.push([patch(F, 23.7, 22.5, 44, 136, 0.03, 4, 14), 'glass', GLASS], [patch(F, 22.3, 21.4, 36, 60, 0.03), 'glass', GLASS], [patch(F, 22.3, 21.4, 120, 144, 0.03), 'glass', GLASS], [patch(F, 29.1, 25.2, 0, 360, 0.015, 8, 26), 'paint', 0xb0b3ae]);
    P.push([tube(0.05, 0.07, 2.2, 0, 26.6, 0.45, 8), 'metal', 0x9aa0a4]);
    for (const y of [9.6, -4.4]) for (const x of [-0.85, 0, 0.85]) P.push([boxAt(0.05, 11.2, 0.03, x, y - 3.6, -1.38), 'dark', 0x6a7072]);
    return { parts: P, body: F, props: [], marks: [-1, 1].flatMap((s) => [1, 0].map((u) => ({ p: [s * 15.5, -8.2, u ? 0.5 : -0.42], s: 1.9, up: !!u }))).concat([-1, 1].map((s) => ({ p: [s * 0.24, -20.6, 5.4], s: 1.7, side: s }))) };
  }

  function vulcan(d) {
    const F = [[16.2, 0.04, 0.04, -0.12], [15.7, 0.62, 0.62, -0.1], [14.6, 1.12, 1.14, -0.04], [13, 1.38, 1.42, 0], [10, 1.45, 1.46, 0], [0, 1.45, 1.42, 0], [-6, 1.2, 1.2, 0.08], [-10, 0.86, 0.92, 0.2], [-12.4, 0.84, 0.86, 0.3], [-13.8, 0.66, 0.66, 0.34], [-14.3, 0.2, 0.2, 0.36]];
    const P = [[loft(F, 30, 36), 'camo', 0xffffff]];
    for (const m of [false, true]) {
      const s = m ? -1 : 1;
      // the delta: 50 degrees inside, the kinked and drooped outer edge of the B.2; thick root with the intakes in it
      P.push([wing([[0.8, 8.0, -9.9, 0, 0.115], [4.9, 6.2, -10.0, 0, 0.115], [8.2, 2.3, -10.2, -0.02, 0.1], [11.9, -0.75, -10.6, -0.05, 0.085], [14.4, -4.3, -10.9, -0.1, 0.075], [16.4, -7.4, -11.1, -0.12, 0.06], [16.95, -8.6, -11.15, -0.12, 0.03]], m), 'camo', 0xffffff]);
      const under = wing([[0.85, 7.9, -9.8, -0.03, 0.115], [4.9, 6.1, -9.9, -0.03, 0.115], [8.2, 2.2, -10.1, -0.05, 0.1], [11.9, -0.85, -10.5, -0.08, 0.085], [14.4, -4.4, -10.8, -0.13, 0.075], [16.4, -7.5, -11.0, -0.15, 0.06]], m), a = under.attributes.position.array; for (let i = 2; i < a.length; i += 3) a[i] = Math.min(a[i], -0.06); under.computeVertexNormals(); P.push([under, 'paint', d.belly]);
      const it = loft([[8.3, 1.72, 0.62, 0, 5], [7.2, 1.82, 0.78, 0, 5], [4, 1.9, 0.98, 0, 4], [-2, 1.7, 1.0, 0, 3], [-8, 1.3, 0.72, 0, 2.6], [-10.4, 1.1, 0.52, 0, 2.4]], 26, 16); const lo = patch([[8.3, 1.72, 0.62, 0, 5], [7.2, 1.82, 0.78, 0, 5], [4, 1.9, 0.98, 0, 4], [-2, 1.7, 1.0, 0, 3], [-8, 1.3, 0.72, 0, 2.6], [-10.4, 1.1, 0.52, 0, 2.4]], 8.25, -10.3, 184, 356, 0.02, 18, 16); lo.translate(s * 2.95, 0, 0.02); it.translate(s * 2.95, 0, 0.02); P.push([it, 'camo', 0xffffff], [lo, 'paint', d.belly]);
      const mt = loft([[8.33, 1.5, 0.46, 0, 5], [8.3, 1.5, 0.46, 0, 5]], 26, 1); mt.translate(s * 2.95, 0.02, 0.02); P.push([mt, 'dark', DARK], [boxAt(0.12, 0.7, 1.0, s * 2.95, 8.2, 0.02), 'paint', d.accent]);
      for (const x of [2.05, 3.3]) P.push([tube(0.52, 0.47, 2.0, s * x, -10.9, 0.02, 20, true), 'metal', 0x575048], [disc(0.47, s * x, -11.4, 0.02, 20, false), 'dark', DARK]);
      for (const x of [6.2, 9.2, 12.2, 15.0]) P.push([boxAt(0.05, 1.5, 0.05, s * x, -9.6, 0.24 - (x - 6) * 0.018), 'dark', 0x22262a]);
      P.push([boxAt(0.1, 0.1, 0.1, s * 1.2, 0, 0), 'dark', DARK]);
    }
    P.push([fin([[1.1, -5.4, -12.4, 0.07], [2.2, -7.0, -12.7, 0.1], [6.3, -10.7, -14.0, 0.095]]), 'camo', 0xffffff], [boxAt(0.42, 3.4, 0.55, 0, -12.5, 6.5), 'paint', d.accent]);
    const C = [[1.0, 0.04, 0.04, -0.12], [0.55, 0.42, 0.38, 0.02], [0.1, 0.58, 0.58, 0.06], [-0.8, 0.64, 0.64, 0.06], [-2.2, 0.4, 0.4, 0], [-3.4, 0.04, 0.06, -0.12]], cab = (g) => g.translate(0, 12.3, 1.28);
    P.push([cab(loft(C, 22, 18)), 'camo', 0xffffff]);
    for (const [y0, y1, a0, a1] of [[0.72, 0.2, 62, 88], [0.72, 0.2, 92, 118], [0.5, -0.02, 28, 56], [0.5, -0.02, 124, 152], [-0.22, -0.72, 26, 52], [-0.22, -0.72, 128, 154]]) P.push([cab(patch(C, y0, y1, a0, a1, 0.02, 4, 5)), 'glass', GLASS]);
    P.push([patch(F, 16.15, 13.8, 0, 360, 0.015, 8, 26), 'dark', 0x2c3032], [tube(0.05, 0.07, 1.7, 0, 16.9, -0.1, 8), 'metal', 0x9aa0a4], [patch(F, 13.6, -9, 192, 348, 0.02, 20, 10), 'paint', d.belly], [new THREE.SphereGeometry(0.4, 12, 10).translate(0, 11.6, -1.35), 'glass', GLASS]);
    for (const x of [-0.7, 0.7]) P.push([boxAt(0.05, 8.6, 0.03, x, 2.4, -1.3), 'dark', 0x3a3f42]);
    return { parts: P, body: F, props: [], marks: [-1, 1].map((s) => ({ p: [s * 10.6, -6.0, 0.62], s: 2.2, up: true })).concat([-1, 1].map((s) => ({ p: [s * 1.47, 9.6, 0.1], s: 1.3, side: s })), [-1, 1].map((s) => ({ p: [s * 0.3, -11.6, 4.0], s: 1.0, side: s }))) };
  }

  function tornado(d) {
    const F = [[8.6, 0.02, 0.02, -0.28], [7.8, 0.2, 0.22, -0.25], [6.4, 0.42, 0.52, -0.14], [4.6, 0.56, 0.74, 0.02], [2.6, 0.66, 0.84, 0.1, 2.3], [1.2, 0.8, 0.84, 0.12, 2.8], [-1, 0.98, 0.78, 0.1, 3.4], [-4, 1.02, 0.7, 0.06, 3.4], [-6.2, 0.98, 0.56, 0, 3], [-7.0, 0.92, 0.46, -0.02, 2.8]];
    const P = [[loft(F, 30, 30), 'paint', d.paint]];
    for (const m of [false, true]) {
      const s = m ? -1 : 1;
      const it = loft([[2.7, 0.3, 0.6, 0.02, 7], [2.2, 0.36, 0.66, 0, 6], [0, 0.42, 0.66, 0, 5], [-3, 0.3, 0.5, 0, 3]], 20, 12); it.translate(s * 1.14, 0, 0.02); P.push([it, 'paint', d.paint]);
      const mt = new THREE.PlaneGeometry(0.52, 1.06); mt.rotateX(PI / 2); mt.rotateZ(PI); mt.translate(s * 1.14, 2.72, 0.03); P.push([mt, 'dark', DARK], [boxAt(0.05, 0.7, 1.1, s * 0.8, 2.9, 0.06), 'paint', d.accent], [boxAt(0.66, 0.6, 0.06, s * 1.14, 2.85, 0.66), 'paint', d.paint]);
      P.push([wing([[0.8, 2.5, -2.9, 0.42, 0.06], [1.3, 1.5, -2.9, 0.42, 0.075], [1.9, 0.4, -2.7, 0.41, 0.1]], m, 0.004), 'paint', d.paint], [wing([[1.7, 0.4, -2.3, 0.4, 0.11], [3.6, -1.2, -3.1, 0.4, 0.1], [5.6, -2.9, -4.2, 0.39, 0.085], [5.85, -3.3, -4.3, 0.39, 0.05]], m), 'paint', d.paint]);
      P.push([wing([[0.95, -4.2, -7.0, -0.12, 0.06], [3.2, -6.2, -7.7, -0.16, 0.05], [3.4, -6.5, -7.75, -0.16, 0.03]], m, 0), 'paint', d.paint]);
      P.push([tube(0.42, 0.36, 0.9, s * 0.52, -7.2, -0.04, 20, true), 'metal', 0x585149], [disc(0.36, s * 0.52, -7.0, -0.04, 20, false), 'dark', DARK]);
      // under the wing the big tanks, under the body two stand-off missiles
      const tk = loft([[2.6, 0.02, 0.02, 0], [1.7, 0.3, 0.3, 0], [-1.4, 0.33, 0.33, 0], [-2.8, 0.03, 0.03, 0]], 16, 10); tk.translate(s * 2.75, -0.9, -0.38); P.push([tk, 'paint', d.paint], [boxAt(0.1, 1.6, 0.5, s * 2.75, -1.0, 0.1), 'paint', d.accent], ...missile(s * 0.5, 0.2, -0.98, 4.9, 0.27, 0x8f9896));
    }
    P.push([fin([[0.7, -2.2, -6.9, 0.035], [1.2, -3.6, -7.1, 0.07], [3.9, -6.1, -8.0, 0.07], [4.05, -6.4, -8.0, 0.04]]), 'paint', d.paint], [boxAt(0.24, 1.6, 0.26, 0, -7.2, 3.3), 'paint', d.accent]);
    P.push([loft([[2.1, 0.05, 0.05, -0.1], [1.4, 0.3, 0.26, 0], [0.2, 0.42, 0.46, 0.06], [-1.2, 0.42, 0.46, 0.06], [-2.6, 0.2, 0.2, 0]], 20, 16).translate(0, 3.6, 0.68), 'glass', 0x16242c], [patch(F, 8.55, 6.5, 0, 360, 0.012, 6, 24), 'paint', 0x4e5457], [tube(0.02, 0.03, 0.9, 0, 9.0, -0.28, 6), 'metal', 0x9aa0a4]);
    P.push([boxAt(0.06, 0.05, 0.5, 0, 3.4, 1.02), 'dark', DARK]);
    return { parts: P, body: F, props: [], marks: [-1, 1].map((s) => ({ p: [s * 3.4, -2.0, 0.55], s: 0.9, up: true })).concat([-1, 1].map((s) => ({ p: [s * 1.6, 0.6, 0.06], s: 0.7, side: s }))) };
  }
  return { b2, b21, h20, tu160, vulcan, tornado };
}
