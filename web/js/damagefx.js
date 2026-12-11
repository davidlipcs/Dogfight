// What damage looks like (damage.js decides what is broken):
//  * holes: every round and fragment that strikes leaves a hole with a sooty ring where it went in, on the
//    model's real surface (a cloud of surface points per model finds the spot the round entered);
//  * a part that is torn off (a wing, a stabiliser, the fin) disappears from the jet - its pixels are cut away
//    in the shader, so the rest still animates - and the piece itself tumbles down (wreck.js);
//  * where the smoke, fire and fuel mist come from: the part that is damaged (render.js aircraftEffects).
// The jet's frame: +Y the nose, +X the right wing, +Z up (the root of the visual, as wreck.js).
import { THREE, V } from './util.js';
import { splitAircraft } from './wreck.js';

const MAX_HOLES = 64, SAMPLES = 3500;
const samples = new Map();

// ------------------------------------------------------------------ the hole decal texture
function holeTexture() {
  const S = 128, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d'), m = S / 2;
  // soot: a soft dark ring that fades out
  let grd = g.createRadialGradient(m, m, 4, m, m, m);
  grd.addColorStop(0, 'rgba(14,12,10,0.95)'); grd.addColorStop(0.3, 'rgba(22,19,16,0.8)');
  grd.addColorStop(0.62, 'rgba(36,32,28,0.38)'); grd.addColorStop(1, 'rgba(40,36,32,0)');
  g.fillStyle = grd; g.fillRect(0, 0, S, S);
  // the torn rim: bare metal petals bent outwards
  g.save(); g.translate(m, m);
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2 + Math.random() * 0.4, r0 = 9, r1 = 15 + Math.random() * 9;
    g.fillStyle = `rgba(${150 + Math.random() * 40},${150 + Math.random() * 40},${155 + Math.random() * 40},0.9)`;
    g.beginPath(); g.moveTo(Math.cos(a - 0.25) * r0, Math.sin(a - 0.25) * r0);
    g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); g.lineTo(Math.cos(a + 0.25) * r0, Math.sin(a + 0.25) * r0); g.closePath(); g.fill();
  }
  // the hole: black, a little ragged
  g.fillStyle = 'rgba(4,4,4,1)'; g.beginPath();
  for (let i = 0; i <= 14; i++) { const a = i / 14 * Math.PI * 2, r = 8 + Math.random() * 3; i ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  g.fill(); g.restore();
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding;
  return t;
}
let holeMat = null;
const holeGeo = new THREE.PlaneGeometry(1, 1);

// ------------------------------------------------------------------ surface points of a model
// area-weighted points on the model's triangles with their normals, in the jet's frame (cached per model)
export function surfaceOf(v) {
  const key = v.type.key;
  if (samples.has(key)) return samples.get(key);
  const root = v.root, p0 = root.position.clone(), q0 = root.quaternion.clone();
  root.position.set(0, 0, 0); root.quaternion.identity(); root.updateMatrixWorld(true);
  const tris = [];                      // [ax,ay,az, bx..., cx..., area]
  let total = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), ab = new THREE.Vector3(), ac = new THREE.Vector3();
  try {
    v.outside.traverseVisible((m) => {
      if (!m.isMesh || m.isInstancedMesh) return;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      if (mats.every((x) => x.transparent || x.blending === THREE.AdditiveBlending)) return;     // glass, flames
      const pos = m.geometry.attributes.position, idx = m.geometry.index, M = m.matrixWorld;
      const n = (idx ? idx.count : pos.count) / 3;
      for (let t = 0; t < n; t++) {
        const i0 = idx ? idx.getX(t * 3) : t * 3, i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        a.fromBufferAttribute(pos, i0).applyMatrix4(M); b.fromBufferAttribute(pos, i1).applyMatrix4(M); c.fromBufferAttribute(pos, i2).applyMatrix4(M);
        const area = ab.subVectors(b, a).cross(ac.subVectors(c, a)).length() / 2;
        if (area < 1e-5) continue;
        total += area;
        tris.push([a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, total]);
      }
    });
  } finally { root.position.copy(p0); root.quaternion.copy(q0); root.updateMatrixWorld(true); }
  const P = new Float32Array(SAMPLES * 3), N = new Float32Array(SAMPLES * 3);
  let k = 0;
  for (let s = 0; s < SAMPLES && tris.length; s++) {
    const r = Math.random() * total;
    let lo = 0, hi = tris.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (tris[mid][9] < r) lo = mid + 1; else hi = mid; }
    const t = tris[lo];
    let u = Math.random(), w = Math.random();
    if (u + w > 1) { u = 1 - u; w = 1 - w; }
    a.set(t[0], t[1], t[2]); b.set(t[3], t[4], t[5]); c.set(t[6], t[7], t[8]);
    const nrm = ab.subVectors(b, a).cross(ac.subVectors(c, a)).normalize();
    P[k * 3] = a.x + (b.x - a.x) * u + (c.x - a.x) * w; P[k * 3 + 1] = a.y + (b.y - a.y) * u + (c.y - a.y) * w; P[k * 3 + 2] = a.z + (b.z - a.z) * u + (c.z - a.z) * w;
    N[k * 3] = nrm.x; N[k * 3 + 1] = nrm.y; N[k * 3 + 2] = nrm.z;
    k++;
  }
  const res = { P, N, n: k };
  samples.set(key, res);
  return res;
}

// the surface spot a round coming along `dir` (jet's frame) near `at` went in at; without a direction the
// nearest spot.  Returns [point, normal] or null.
export function entryPoint(surf, at, dir) {
  const { P, N, n } = surf;
  let best = -1, bt = Infinity, near = -1, nd = Infinity;
  for (let i = 0; i < n; i++) {
    const dx = P[i * 3] - at.x, dy = P[i * 3 + 1] - at.y, dz = P[i * 3 + 2] - at.z;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < nd) { nd = d2; near = i; }
    if (!dir) continue;
    const t = dx * dir.x + dy * dir.y + dz * dir.z;          // along the round's path (negative: before `at`)
    const off2 = d2 - t * t;
    if (off2 > 0.16) continue;                                // within 40 cm of the path
    let ndot = N[i * 3] * dir.x + N[i * 3 + 1] * dir.y + N[i * 3 + 2] * dir.z;
    if (Math.abs(ndot) < 0.05) continue;
    if (t < bt) { bt = t; best = i; }
  }
  const i = best >= 0 ? best : nd < 4 ? near : -1;
  if (i < 0) return null;
  const nrm = V(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]);
  // the normals of a model may face either way: turn it towards where the round came from
  if (dir && nrm.dot(dir) > 0) nrm.multiplyScalar(-1);
  if (!dir && nrm.dot(V(P[i * 3] - at.x, P[i * 3 + 1] - at.y, P[i * 3 + 2] - at.z)) < 0) nrm.multiplyScalar(-1);
  return [V(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), nrm];
}

const Z = new THREE.Vector3(0, 0, 1), TQ = new THREE.Quaternion(), TR = new THREE.Quaternion(), TS = new THREE.Vector3(), TM = new THREE.Matrix4();
// a hole on the jet of visual v
export function addHole(v, at, dir, size) {
  const surf = surfaceOf(v), e = entryPoint(surf, at, dir);
  if (!e) return;
  if (!holeMat) {
    holeMat = new THREE.MeshLambertMaterial({ map: holeTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  }
  let h = v.holes;
  if (!h) {
    h = v.holes = new THREE.InstancedMesh(holeGeo, holeMat, MAX_HOLES);
    h.count = 0; h.frustumCulled = false; h.renderOrder = 1; h.userData.next = 0;
    h.layers.set(v.layer || 0);
    v.root.add(h);
  }
  const [p, n] = e;
  p.addScaledVector(n, 0.012);
  TQ.setFromUnitVectors(Z, n).multiply(TR.setFromAxisAngle(Z, Math.random() * 6.28));
  const s = size * (0.8 + 0.4 * Math.random());
  TM.compose(p, TQ, TS.set(s, s, s));
  const i = h.userData.next;
  h.setMatrixAt(i, TM);
  h.userData.next = (i + 1) % MAX_HOLES;
  h.count = Math.min(MAX_HOLES, h.count + 1);
  h.instanceMatrix.needsUpdate = true;
}
export function clearHoles(v) {
  if (v.holes) { v.holes.count = 0; v.holes.userData.next = 0; }
}

// ------------------------------------------------------------------ torn-off parts
// the cut lines of wreck.js (the same split), the pieces of a part, and the cut-away shader
export const PIECES = { wingL: ['wingL'], wingR: ['wingR'], stabL: ['stabL'], stabR: ['stabR'], fin: ['fin', 'finL', 'finR'] };
const BIT = { wingL: 0, wingR: 1, stabL: 2, stabR: 3, fin: 4, finL: 5, finR: 6 };
export const LOSABLE = Object.keys(PIECES);

export function splitOf(v) {
  const root = v.root, p0 = root.position.clone(), q0 = root.quaternion.clone();
  // cut on the jet's own (uncut) materials: the pieces live in their own frames
  let saved = null;
  if (v.origMats) { saved = new Map(); for (const [m, o] of v.origMats) { saved.set(m, m.material); m.material = o; } }
  const mats = [];
  v.outside.traverse((m) => { if (m.isMesh && mats.length < 8) mats.push(...(Array.isArray(m.material) ? m.material : [m.material]).map((x) => x.uuid)); });
  root.position.set(0, 0, 0); root.quaternion.identity(); root.updateMatrixWorld(true);
  try { return splitAircraft([v.outside], new Set(v.stores.values()), v.type.key + '|' + mats.join(',')); }
  finally {
    root.position.copy(p0); root.quaternion.copy(q0); root.updateMatrixWorld(true);
    if (saved) for (const [m, c] of saved) m.material = c;
  }
}

// the materials of this one jet are copied once and taught to drop the pixels of its lost parts
function cutMaterials(v) {
  if (v.cut) return v.cut;
  const box = splitOf(v).box, len = box.max.y - box.min.y, span = box.max.x - box.min.x, hgt = box.max.z - box.min.z;
  const u = {
    uAirInv: { value: new THREE.Matrix4() },
    uCut: { value: new THREE.Vector4(box.min.y + 0.27 * len, box.min.y + 0.64 * len, box.min.z + 0.56 * hgt, Math.max(0.8, 0.12 * span)) },
    uCutT: { value: Math.max(0.7, 0.11 * span) },
    uLost: { value: 0 },
  };
  const copies = new Map();
  v.origMats = new Map();
  v.outside.traverse((m) => {
    if (!m.isMesh) return;
    v.origMats.set(m, m.material);
    const list = Array.isArray(m.material) ? m.material : [m.material];
    const out = list.map((mat) => {
      if (mat.blending === THREE.AdditiveBlending) return mat;
      if (!copies.has(mat)) copies.set(mat, cutCopy(mat, u));
      return copies.get(mat);
    });
    m.material = Array.isArray(m.material) ? out : out[0];
  });
  v.cut = u;
  return u;
}
function cutCopy(mat, u) {
  const m = mat.clone(), prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey ? mat.customProgramCacheKey() : '';
  m.onBeforeCompile = (sh, r) => {
    if (prev && prev !== THREE.Material.prototype.onBeforeCompile) prev.call(m, sh, r);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'uniform mat4 uAirInv;\nvarying vec3 vAirPos;\n' + sh.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n  vAirPos = (uAirInv * modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = `uniform vec4 uCut;\nuniform float uCutT;\nuniform float uLost;\nvarying vec3 vAirPos;
bool lostBit(float b) { return mod(floor(uLost / pow(2.0, b)), 2.0) > 0.5; }
bool cutAway(vec3 p) {
  if (uLost < 0.5) return false;
  if (p.y > uCut.y) return false;
  if (p.y < uCut.x) {
    if (p.z > uCut.z) return p.x < -0.35 ? lostBit(5.0) || lostBit(4.0) : p.x > 0.35 ? lostBit(6.0) || lostBit(4.0) : lostBit(4.0);
    return p.x < -uCutT ? lostBit(2.0) : p.x > uCutT ? lostBit(3.0) : false;
  }
  return p.x < -uCut.w ? lostBit(0.0) : p.x > uCut.w ? lostBit(1.0) : false;
}
` + sh.fragmentShader.replace('void main() {', 'void main() {\n  if (cutAway(vAirPos)) discard;');
  };
  m.customProgramCacheKey = () => prevKey + '|cut';
  return m;
}
// keep the cut shader's frame in step with the jet (every frame, only for jets that lost something)
const ONE = new THREE.Vector3(1, 1, 1);
export function updateCut(v) {
  if (v.cut && v.cut.uLost.value) v.cut.uAirInv.value.compose(v.root.position, v.root.quaternion, ONE).invert();
}
// part (damage.js name) torn off the jet of visual v: hide it and hand back its pieces for wreck.js
export function tearOff(v, part) {
  const split = splitOf(v);
  const u = cutMaterials(v);
  let mask = u.uLost.value;
  for (const name of PIECES[part] || []) mask |= 1 << BIT[name];
  u.uLost.value = mask;
  v.root.updateMatrixWorld(true);
  updateCut(v);
  return split.pieces.filter((pc) => (PIECES[part] || []).includes(pc.name));
}
export function mendAll(v) {
  if (v.cut) v.cut.uLost.value = 0;
}
