// A jet blown apart: its own model cut into pieces (nose, centre, tail, both wings) by where each triangle
// sits, and the pieces that tumble down burning. Model frame: +Y the nose, +X the right wing, +Z up.
import { THREE, V } from './util.js';
import { FRAME } from './fx.js';
import { buildPilot } from './pilotmodel.js';

const SKIP_ATTR = new Set(['skinIndex', 'skinWeight']);
const cache = new Map();

// objects: the parts of the model to cut (their matrixWorld must be in the jet's frame); skip: objects left out
export function splitAircraft(objects, skip, key) {
  if (key && cache.has(key)) return cache.get(key);
  const meshes = [];
  for (const o of objects) {
    if (!o) continue;
    o.traverseVisible((m) => {
      if (!m.isMesh || m.isInstancedMesh) return;
      for (let a = m; a; a = a.parent) if (skip.has(a)) return;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      if (mats.every((x) => x.blending === THREE.AdditiveBlending)) return;     // flames, glows
      meshes.push(m);
    });
  }
  // the size of the jet, for the cut lines
  const box = new THREE.Box3(), tmp = new THREE.Box3();
  for (const m of meshes) {
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    box.union(tmp.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld));
  }
  const len = box.max.y - box.min.y, span = box.max.x - box.min.x, hgt = box.max.z - box.min.z;
  const yTail = box.min.y + 0.27 * len, yNose = box.min.y + 0.64 * len, zFin = box.min.z + 0.56 * hgt;
  const wx = Math.max(0.8, 0.12 * span), wxT = Math.max(0.7, 0.11 * span);
  // the nose (with the cockpit and any canards), the tail: fin(s) up high, stabilisers out to the sides, the
  // engine section between them; the wings; what is left is the fuselage, which stays on the falling wreck
  const region = (x, y, z) => (y > yNose ? 'nose'
    : y < yTail ? (z > zFin ? (x < -0.35 ? 'finL' : x > 0.35 ? 'finR' : 'fin') : x < -wxT ? 'stabL' : x > wxT ? 'stabR' : 'engine')
      : x < -wx ? 'wingL' : x > wx ? 'wingR' : 'center');
  const out = { nose: [], center: [], engine: [], wingL: [], wingR: [], stabL: [], stabR: [], fin: [], finL: [], finR: [] };
  const nm = new THREE.Matrix3(), pv = new THREE.Vector3(), nv = new THREE.Vector3();
  for (const m of meshes) {
    const g = m.geometry, pos = g.attributes.position, idx = g.index, M = m.matrixWorld;
    nm.getNormalMatrix(M);
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    const P = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { pv.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(M); P[i * 3] = pv.x; P[i * 3 + 1] = pv.y; P[i * 3 + 2] = pv.z; }
    const ntri = (idx ? idx.count : pos.count) / 3;
    const groups = g.groups.length && Array.isArray(m.material) ? g.groups : [{ start: 0, count: ntri * 3, materialIndex: 0 }];
    const lists = {};                              // region|material -> triangle vertex indices
    for (const gr of groups) {
      const t0 = Math.floor(gr.start / 3), t1 = Math.min(ntri, Math.floor((gr.start + gr.count) / 3));
      for (let t = t0; t < t1; t++) {
        const a = idx ? idx.getX(t * 3) : t * 3, b = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, c = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        const r = region((P[a * 3] + P[b * 3] + P[c * 3]) / 3, (P[a * 3 + 1] + P[b * 3 + 1] + P[c * 3 + 1]) / 3, (P[a * 3 + 2] + P[b * 3 + 2] + P[c * 3 + 2]) / 3);
        const k = r + '|' + (gr.materialIndex || 0);
        (lists[k] || (lists[k] = [])).push(a, b, c);
      }
    }
    for (const [k, vs] of Object.entries(lists)) {
      const [r, mi] = k.split('|');
      const geo = new THREE.BufferGeometry();
      for (const [name, at] of Object.entries(g.attributes)) {
        if (SKIP_ATTR.has(name)) continue;
        const n = at.itemSize, arr = new Float32Array(vs.length * n);
        for (let j = 0; j < vs.length; j++) {
          const i = vs[j];
          if (name === 'position') { arr[j * 3] = P[i * 3]; arr[j * 3 + 1] = P[i * 3 + 1]; arr[j * 3 + 2] = P[i * 3 + 2]; continue; }
          if (name === 'normal' || name === 'tangent') {
            nv.set(at.getX(i), at.getY(i), at.getZ(i)).applyMatrix3(nm).normalize();
            arr[j * n] = nv.x; arr[j * n + 1] = nv.y; arr[j * n + 2] = nv.z;
            if (n === 4) arr[j * n + 3] = at.getW(i);
            continue;
          }
          arr[j * n] = at.getX(i);
          if (n > 1) arr[j * n + 1] = at.getY(i);
          if (n > 2) arr[j * n + 2] = at.getZ(i);
          if (n > 3) arr[j * n + 3] = at.getW(i);
        }
        geo.setAttribute(name, new THREE.BufferAttribute(arr, n));
      }
      out[r].push([geo, mats[+mi] || mats[0]]);
    }
  }
  // each free piece turns about its own middle: its triangles are moved so that the middle is the origin
  const pieces = [];
  for (const name of ['nose', 'engine', 'wingL', 'wingR', 'stabL', 'stabR', 'fin', 'finL', 'finR']) {
    const parts = out[name];
    if (!parts.length) continue;
    const pb = new THREE.Box3();
    for (const [geo] of parts) { geo.computeBoundingBox(); pb.union(geo.boundingBox); }
    const pivot = pb.getCenter(new THREE.Vector3()), size = pb.getSize(new THREE.Vector3());
    for (const [geo] of parts) { geo.translate(-pivot.x, -pivot.y, -pivot.z); geo.computeBoundingSphere(); }
    pieces.push({ name, parts, pivot, size });
  }
  for (const [geo] of out.center) geo.computeBoundingSphere();
  const res = { pieces, center: out.center, box };
  if (key) cache.set(key, res);
  return res;
}

export function groupOf(parts) {
  const g = new THREE.Group();
  for (const [geo, mat] of parts) g.add(new THREE.Mesh(geo, mat));
  return g;
}

const TQ = new THREE.Quaternion(), TV = new THREE.Vector3();
// fn(point) at even steps from `from` (exclusive) to `to`, at most max of them; just `to` without a from
export function along(from, to, step, max, fn) {
  const d = from ? from.distanceTo(to) : 0, n = Math.max(1, Math.min(max, Math.ceil(d / step)));
  for (let i = 1; i <= n; i++) fn(from ? from.clone().lerp(to, i / n) : to);
}

// the free pieces: they tumble, burn from the torn end and trail smoke; on the ground they burst and smoulder
export class Wrecks {
  constructor(scene, fx) { this.scene = scene; this.fx = fx; this.list = []; this.max = 40; }
  add(piece, pos, quat, vel, spinAxis, spinRate, opt = {}) {
    while (this.list.length >= this.max) this.remove(this.list.shift());
    const obj = groupOf(piece.parts);
    obj.position.copy(pos); obj.quaternion.copy(quat);
    this.scene.add(obj);
    const big = Math.max(piece.size.x, piece.size.y, piece.size.z);
    // the torn end: towards where the middle of the jet was (the origin of the jet's frame)
    const torn = piece.pivot.clone().multiplyScalar(-1);
    if (torn.length() > big * 0.45) torn.setLength(big * 0.45);
    this.list.push({ obj, v: vel.clone(), axis: spinAxis.clone().normalize(), spin: spinRate, big, torn, age: 0, burn: opt.burn ?? 8,
      drag: opt.drag ?? 0.08, life: 60, rest: false, emit: 0, smoke: 0 });
    const w = this.list[this.list.length - 1];
    return w;
  }
  remove(w) { this.scene.remove(w.obj); }
  clear() { for (const w of this.list) this.remove(w); this.list = []; }
  update(dt, terrain) {
    const fx = this.fx, keep = [];
    for (const w of this.list) {
      w.age += dt;
      if (w.age > w.life) { this.remove(w); continue; }
      const o = w.obj;
      if (!w.rest) {
        w.v.multiplyScalar(Math.max(0, 1 - w.drag * dt)); w.v.z -= 9.8 * dt;
        o.position.addScaledVector(w.v, dt);
        o.quaternion.premultiply(TQ.setFromAxisAngle(w.axis, w.spin * dt));
        w.spin *= Math.max(0, 1 - 0.05 * dt);
        if (terrain) {
          const raw = terrain.rawHeight(o.position.x, o.position.y), h = Math.max(raw, 0);
          if (o.position.z < h + 0.4) {
            if (raw <= 0) { fx.splash(V(o.position.x, o.position.y, 0), 0.6 + w.big * 0.12); this.remove(w); continue; }
            o.position.z = h + 0.4; w.rest = true; w.life = w.age + 18 + Math.random() * 8;
            w.burn = Math.min(w.burn, w.age + 10);
            fx.explosion(o.position.clone(), w.big > 5 ? 1.3 : 0.8, { ground: true, trails: 0, debris: 3 });
            o.quaternion.setFromAxisAngle(V(0, 0, 1), Math.random() * 6.28).multiply(TQ.setFromAxisAngle(V(1, 0, 0), (Math.random() - 0.5) * 0.4));
          }
        }
      }
      const fade = Math.min(1, (w.life - w.age) / 3);
      if (fade < 1) o.position.z -= dt * 0.3;                       // the smouldering piece sinks out of sight at the end
      // fire from the torn end and a smoke trail
      const at = TV.copy(w.torn).applyQuaternion(o.quaternion).add(o.position);
      const R = Math.random;
      w.emit -= dt; w.smoke -= dt;
      const s = Math.min(2, 0.6 + w.big * 0.18);
      if (w.age < w.burn && w.emit <= 0) {
        w.emit = w.rest ? 0.07 : 0.03;
        along(w.lastFire, at, 2.2 * s, 4, (p) => fx.fire.spawn(p, w.rest ? V(0, 0, 5) : w.v.clone().multiplyScalar(0.25), 0.4 + 0.3 * R(), [3.5 * s, (w.rest ? 6 : 1.8) * s],
          [[1, 0.88, 0.5, 0.95], [1, 0.45, 0.1, 0.7, 0.45], [0.45, 0.1, 0.02, 0]], 1.2, w.rest ? 3 : 0, { frame: FRAME.FIRE, rot: R() * 6.28, spin: (R() - 0.5) * 3, grow: 1.4 }));
        w.lastFire = at.clone();
      }
      if (w.smoke <= 0 && (w.age < w.burn + 6)) {
        w.smoke = w.rest ? 0.18 : 0.05;
        const burning = w.age < w.burn;
        // puffs along the whole path since the last ones, so the trail is one unbroken ribbon
        along(w.rest ? null : w.lastSmoke, at, 2 * s, 8, (p) => fx.smoke.spawn(p, w.rest ? V(0, 0, 6) : w.v.clone().multiplyScalar(0.1), (w.rest ? 9 : 6) + 3 * R(), [2.5 * s, (w.rest ? 30 : 16) * s],
          burning ? [[0.09, 0.08, 0.08, 0.85], [0.22, 0.21, 0.2, 0.5, 0.4], [0.33, 0.33, 0.33, 0]] : [[0.3, 0.3, 0.3, 0.5], [0.4, 0.4, 0.4, 0]],
          0.6, w.rest ? 1.6 : 0.5, { grow: 1.4 }));
        w.lastSmoke = at.clone();
      }
      keep.push(w);
    }
    this.list = keep;
  }
}

// the ejection seat and the parachute: a short rocket ride up, the drogue, then the canopy opens and the pilot
// comes down at ~6 m/s, drifting with the wind; on the ground the canopy collapses
export class Parachute {
  constructor(scene, pos, vel, up, outfit = null) {
    this.scene = scene; this.pos = pos.clone(); this.vel = vel.clone().addScaledVector(up, 45); this.t = 0; this.landed = false;
    const g = this.group = new THREE.Group();
    const canopyMat = new THREE.MeshStandardMaterial({ color: outfit ? outfit.accent : 0xd8742c, roughness: 0.8, side: THREE.DoubleSide });
    const white = new THREE.MeshStandardMaterial({ color: 0xe9e6dc, roughness: 0.8, side: THREE.DoubleSide });
    const canopy = this.canopy = new THREE.Group();
    for (let k = 0; k < 12; k++) {                     // gores in two colours
      const gore = new THREE.Mesh(new THREE.SphereGeometry(4.2, 4, 8, k * Math.PI / 6, Math.PI / 6, 0, Math.PI / 2.4), k % 2 ? canopyMat : white);
      canopy.add(gore);
    }
    canopy.rotation.x = Math.PI / 2; canopy.position.z = 7.5;
    const lines = new THREE.BufferGeometry(), lp = [];
    for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; lp.push(0, 0, 0.9, Math.cos(a) * 3.3, Math.sin(a) * 3.3, 7.5 + 0.6); }
    lines.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
    canopy.userData.lines = new THREE.LineSegments(lines, new THREE.LineBasicMaterial({ color: 0x333333 }));
    const pilot = buildPilot(outfit, { full: true });       // the pilot hangs under the canopy (pilotmodel.js)
    pilot.position.z = 1.25; pilot.scale.setScalar(1.05);
    // the seat under him until the canopy opens
    const seat = this.seat = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.7, 1.05), new THREE.MeshStandardMaterial({ color: 0x2a2c2e, roughness: 0.7 }));
    seat.position.set(0, -0.25, 0.75);
    g.add(pilot, canopy, canopy.userData.lines, seat);
    canopy.visible = false; canopy.userData.lines.visible = false;
    g.position.copy(this.pos);
    scene.add(g);
  }
  update(dt, terrain) {
    if (!dt) return;
    this.t += dt;
    const ground = terrain.height(this.pos.x, this.pos.y);
    if (this.landed) return;
    const open = this.t > 2.2;
    if (open && this.seat.visible) this.seat.visible = false;
    if (open && !this.canopy.visible) { this.canopy.visible = true; this.canopy.userData.lines.visible = true; this.canopy.scale.set(0.2, 0.2, 0.2); }
    if (this.canopy.visible && this.canopy.scale.x < 1) { const s = Math.min(1, this.canopy.scale.x + dt * 1.2); this.canopy.scale.set(s, s, s); }
    const k = open ? 0.9 : 0.12;                       // drag
    this.vel.x += (2.5 - this.vel.x) * Math.min(1, k * dt);          // drift with a light wind
    this.vel.y += (1.5 - this.vel.y) * Math.min(1, k * dt);
    this.vel.z += -9.81 * dt;
    if (open) this.vel.z += (-6 - this.vel.z) * Math.min(1, 1.6 * dt);
    else this.vel.z -= this.vel.z * Math.min(1, 0.12 * dt);
    this.pos.addScaledVector(this.vel, dt);
    if (this.pos.z <= Math.max(ground, 0) + 0.2) {
      this.pos.z = Math.max(ground, 0) + 0.2; this.landed = true; this.vel.set(0, 0, 0);
      this.canopy.rotation.x = 0.2; this.canopy.position.set(4, 0, 0.5); this.canopy.scale.set(1, 1, 0.15); this.canopy.userData.lines.visible = false;
    }
    this.group.position.copy(this.pos);
  }
  dispose() { this.scene.remove(this.group); }
}
