// Visual effects: camera-facing particle quads (smoke, flames, glows, flashes) with a procedural
// texture atlas, glowing streaks (tracers, sparks, motor flames), tumbling debris chunks, short light
// flashes and lingering ground fires. The explosion, hit and impact recipes live here too.
// Pure eye candy: it uses Math.random, never the world's random generator, so the simulation is untouched.
import { THREE, V, copy } from './util.js';

// ------------------------------------------------------------------ texture atlas (4 x 4 frames)
const CELL = 128, GRID = 4;
export const FRAME = { SMOKE: [0, 1, 2, 3], FIRE: [4, 5, 6, 7], GLOW: 8, RING: 9, STAR: 10, DOT: 11, WISP: [12, 13, 14, 15] };

function hash(x, y, s) {
  let h = (x * 374761393 + y * 668265263 + s * 982451653) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, s, oct = 5) {
  let t = 0, amp = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { t += amp * vnoise(x * f, y * f, s + i * 17); f *= 2; amp *= 0.5; }
  return t / 0.97;
}
const sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (e0, e1, x) => { const t = sat((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };

// one frame: f(dx, dy, d) -> [intensity 0..1, alpha 0..1]; dx, dy in -1..1 from the centre, d the distance
function frameFn(i) {
  if (i < 4) return (x, y, d, s) => {                        // billowing smoke
    const n = fbm(x * 2.2 + 9, y * 2.2 + 3, s), m = fbm(x * 4 + 1, y * 4 + 7, s + 5);
    const a = sat((1 - d * 1.22 + (n - 0.5) * 0.95) * 1.7) ** 1.15 * smooth(1, 0.82, d);
    return [0.68 + 0.32 * m, a];
  };
  if (i < 8) return (x, y, d, s) => {                        // flames: ragged, hot in the middle
    const n = fbm(x * 2.6 + 4, y * 2.6 + 8, s), m = fbm(x * 6 + 2, y * 6 + 5, s + 3);
    const sh = 1 - d * 1.35 + (n - 0.5) * 1.15;
    return [sat(0.5 + sh * 0.9 + (m - 0.5) * 0.3), sat(sh * 2.1) * smooth(1, 0.85, d)];
  };
  if (i === 8) return (x, y, d) => [1, sat(1 - d) ** 2.2];
  if (i === 9) return (x, y, d) => [1, sat(Math.exp(-(((d - 0.8) / 0.075) ** 2)) + 0.18 * Math.exp(-(((d - 0.58) / 0.22) ** 2))) * smooth(1, 0.94, d)];
  if (i === 10) return (x, y, d, s) => {                     // star: muzzle flash, hit flash
    const ang = Math.atan2(y, x), n = fbm(ang * 3 + 2, 1, s, 3);
    const spikes = Math.abs(Math.cos(ang * 3 + 0.4)) ** 28 * sat(1 - d) ** 1.1 * (0.6 + 0.8 * n);
    return [1, sat(sat(1 - d * 1.6) ** 2.4 + spikes + 0.35 * sat(1 - d) ** 3)];
  };
  if (i === 11) return (x, y, d) => [1, sat(1 - d) ** 4 + (d < 0.18 ? 0.5 : 0)];
  return (x, y, d, s) => {                                   // wisps: thin dissolving smoke
    const n = fbm(x * 2.8 + 6, y * 2.8 + 2, s), m = fbm(x * 5 + 3, y * 5 + 1, s + 9);
    const a = sat((1 - d * 1.1 + (n - 0.5) * 1.5) * 1.25) ** 1.6 * smooth(1, 0.8, d) * 0.9;
    return [0.75 + 0.25 * m, a];
  };
}

let atlasCache = null;
export function fxAtlas() {
  if (atlasCache) return atlasCache;
  const W = CELL * GRID, data = new Uint8Array(W * W * 4);
  for (let f = 0; f < GRID * GRID; f++) {
    const fn = frameFn(f), ox = (f % GRID) * CELL, oy = Math.floor(f / GRID) * CELL, seed = 11 + f * 31;
    for (let py = 0; py < CELL; py++) for (let px = 0; px < CELL; px++) {
      const x = (px + 0.5) / CELL * 2 - 1, y = (py + 0.5) / CELL * 2 - 1, d = Math.hypot(x, y);
      const [c, a] = d >= 1 ? [0, 0] : fn(x, y, d, seed);
      const k = ((oy + py) * W + ox + px) * 4, cv = Math.round(sat(c) * 255);
      data[k] = cv; data[k + 1] = cv; data[k + 2] = cv; data[k + 3] = Math.round(sat(a) * 255);
    }
  }
  const t = new THREE.DataTexture(data, W, W, THREE.RGBAFormat);
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  atlasCache = t;
  return t;
}

// ------------------------------------------------------------------ billboards
const BB_VS = `
attribute vec3 iPos; attribute vec4 iCol; attribute vec3 iData;
uniform vec3 nearFade;                  // size / distance where the fade starts, where it ends, what is left
varying vec2 vUv; varying vec4 vCol;
#include <fog_pars_vertex>
void main(){
  vec4 mvPosition = modelViewMatrix * vec4(iPos, 1.0);
  float cover = iData.x / max(-mvPosition.z, 0.5);
  float c = cos(iData.y), s = sin(iData.y);
  vec2 q = position.xy;
  mvPosition.xy += vec2(c * q.x - s * q.y, s * q.x + c * q.y) * iData.x;
  vec2 cell = vec2(mod(iData.z, 4.0), floor(iData.z / 4.0 + 0.01));
  vUv = (cell + q + 0.5) / 4.0;
  vCol = iCol;
  vCol.a *= mix(1.0, nearFade.z, smoothstep(nearFade.x, nearFade.y, cover));
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
// smoke: normal blending, fogged like the scene; fire: additive, it fades out in the fog instead
const BB_FS_SMOKE = `
uniform sampler2D map; varying vec2 vUv; varying vec4 vCol;
#include <fog_pars_fragment>
void main(){
  vec4 t = texture2D(map, vUv);
  float a = vCol.a * t.a;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vCol.rgb * t.rgb, a);
  #include <fog_fragment>
}`;
const FOG_FADE = `
#ifdef USE_FOG
  #ifdef FOG_EXP2
    a *= exp(-fogDensity * fogDensity * vFogDepth * vFogDepth * 0.55);
  #else
    a *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
  #endif
#endif`;
const BB_FS_FIRE = `
uniform sampler2D map; varying vec2 vUv; varying vec4 vCol;
#include <fog_pars_fragment>
void main(){
  vec4 t = texture2D(map, vUv);
  float a = vCol.a * t.a;
  ${FOG_FADE}
  if (a < 0.003) discard;
  gl_FragColor = vec4(vCol.rgb * t.rgb, a);
}`;

function instanced(max, attrs) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const arrays = {};
  for (const [name, size] of attrs) {
    arrays[name] = new Float32Array(max * size);
    g.setAttribute(name, new THREE.InstancedBufferAttribute(arrays[name], size).setUsage(THREE.DynamicDrawUsage));
  }
  g.instanceCount = 0;
  return [g, arrays];
}
function flush(g, names, n) {
  g.instanceCount = n;
  for (const a of names) {
    const at = g.attributes[a];
    at.updateRange.offset = 0; at.updateRange.count = Math.max(1, n) * at.itemSize;
    at.needsUpdate = true;
  }
}
const pick = (f) => (Array.isArray(f) ? f[Math.floor(Math.random() * f.length)] : f);

// Particles. spawn(pos, vel, life, [size0, size1], colours, drag, rise, opt): colours are [r, g, b, a] stops,
// spread evenly over the life or placed by a fifth number (0..1). opt: frame, rot, spin, grow (size eases
// out: 1 - (1 - t)^grow), delay (s), fadeIn (part of the life).
export class Billboards {
  constructor(scene, tex, additive, max, frames, spin = 0, opt = {}) {
    this.max = max; this.list = []; this.frames = frames; this.spin = spin;
    const [g, arr] = instanced(max, [['iPos', 3], ['iCol', 4], ['iData', 3]]);
    this.g = g; this.arr = arr;
    this.uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null }, nearFade: { value: null } }]);
    this.uniforms.map.value = tex;
    // fire and flashes are gone before they could fill the screen; smoke thins out when the camera is inside it
    this.uniforms.nearFade.value = new THREE.Vector3(...(opt.nearFade || (additive ? [0.5, 1.3, 0] : [1.2, 3.5, 0.25])));
    const m = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: BB_VS, fragmentShader: additive ? BB_FS_FIRE : BB_FS_SMOKE,
      transparent: true, depthWrite: false, fog: true, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = opt.order ?? (additive ? 4 : 3);
    scene.add(this.mesh);
  }
  spawn(pos, vel, life, size, color, drag = 0, rise = 0, opt = null) {
    if (this.list.length > this.max * 1.3) this.list.splice(0, this.list.length - this.max);
    const o = opt || {}, n = color.length;
    const ts = color.map((c, i) => (c.length > 4 ? c[4] : i / (n - 1)));
    this.list.push({ p: copy(pos), v: vel ? copy(vel) : V(), age: -(o.delay || 0), life, s0: size[0], s1: size[1], c: color, ts, drag, rise,
      frame: pick(o.frame ?? this.frames), rot: o.rot ?? (this.spin ? Math.random() * 6.283 : 0),
      spin: o.spin ?? (this.spin ? (Math.random() - 0.5) * this.spin : 0), grow: o.grow || 0, fadeIn: o.fadeIn || 0 });
  }
  update(dt) {
    const keep = [];
    for (const q of this.list) {
      q.age += dt;
      if (q.age < 0) { keep.push(q); continue; }
      if (q.age >= q.life) continue;
      if (q.drag) q.v.multiplyScalar(Math.max(0, 1 - q.drag * dt));
      if (q.rise) q.v.z += q.rise * dt;
      q.p.addScaledVector(q.v, dt);
      q.rot += q.spin * dt;
      keep.push(q);
    }
    if (keep.length > this.max) keep.splice(0, keep.length - this.max);
    this.list = keep;
    const P = this.arr.iPos, C = this.arr.iCol, D = this.arr.iData;
    let n = 0;
    for (const q of keep) {
      if (q.age < 0) continue;
      const t = q.age / q.life;
      const e = q.grow ? 1 - (1 - t) ** q.grow : t;
      let i = 0;
      while (i < q.ts.length - 2 && t > q.ts[i + 1]) i++;
      const c0 = q.c[i], c1 = q.c[i + 1], span = q.ts[i + 1] - q.ts[i], k = span > 0 ? Math.min(1, Math.max(0, (t - q.ts[i]) / span)) : 1;
      P[n * 3] = q.p.x; P[n * 3 + 1] = q.p.y; P[n * 3 + 2] = q.p.z;
      C[n * 4] = c0[0] + (c1[0] - c0[0]) * k; C[n * 4 + 1] = c0[1] + (c1[1] - c0[1]) * k; C[n * 4 + 2] = c0[2] + (c1[2] - c0[2]) * k;
      C[n * 4 + 3] = (c0[3] + (c1[3] - c0[3]) * k) * (q.fadeIn ? Math.min(1, t / q.fadeIn) : 1);
      D[n * 3] = q.s0 + (q.s1 - q.s0) * e; D[n * 3 + 1] = q.rot; D[n * 3 + 2] = q.frame;
      n++;
    }
    flush(this.g, ['iPos', 'iCol', 'iData'], n);
  }
}

// ------------------------------------------------------------------ streaks
// A glowing line from A (head) to B (tail), always facing the camera, at least minPx pixels wide.
const ST_VS = `
attribute vec3 iA; attribute vec3 iB; attribute vec4 iC0; attribute vec4 iC1; attribute vec2 iW;
uniform float focal;
varying vec2 vUv; varying vec4 vC0; varying vec4 vC1;
#include <fog_pars_vertex>
void main(){
  vec4 a = modelViewMatrix * vec4(iA, 1.0), b = modelViewMatrix * vec4(iB, 1.0);
  const float nz = -0.8;
  if (a.z > nz && b.z > nz) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  if (a.z > nz) a.xyz = mix(a.xyz, b.xyz, (a.z - nz) / (a.z - b.z));
  if (b.z > nz) b.xyz = mix(b.xyz, a.xyz, (b.z - nz) / (b.z - a.z));
  vec3 axis = b.xyz - a.xyz;
  vec4 mvPosition = mix(a, b, position.y + 0.5);
  vec3 side = cross(axis, mvPosition.xyz);
  float sl = length(side);
  side = sl > 1e-6 ? side / sl : vec3(1.0, 0.0, 0.0);
  float w = max(iW.x, iW.y * -mvPosition.z / focal);
  float al = length(axis);
  vec3 dir = al > 1e-6 ? axis / al : vec3(0.0);
  mvPosition.xyz += side * position.x * 2.0 * w + dir * (position.y * 2.0) * w * 0.5;
  vUv = vec2(position.x * 2.0, position.y + 0.5);
  vC0 = iC0; vC1 = iC1;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const ST_FS = `
varying vec2 vUv; varying vec4 vC0; varying vec4 vC1;
#include <fog_pars_fragment>
void main(){
  float x = vUv.x, along = vUv.y;                  // along: 0 at the head, 1 at the tail
  float core = exp(-x * x * 14.0), halo = exp(-x * x * 2.6) * 0.38;
  float endFade = smoothstep(0.0, 0.06, along) * (1.0 - smoothstep(0.7, 1.0, along) * 0.85);
  vec4 c = mix(vC0, vC1, along);
  float a = c.a * (core + halo) * endFade;
  ${FOG_FADE}
  if (a < 0.003) discard;
  gl_FragColor = vec4(mix(c.rgb, vec3(1.0), core * 0.4 * (1.0 - along)), a);
}`;

export class Streaks {
  constructor(scene, max) {
    this.max = max; this.sparks = []; this.now = []; this.n = 0;
    const [g, arr] = instanced(max, [['iA', 3], ['iB', 3], ['iC0', 4], ['iC1', 4], ['iW', 2]]);
    this.g = g; this.arr = arr;
    this.uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { focal: { value: 600 } }]);
    const m = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: ST_VS, fragmentShader: ST_FS,
      transparent: true, depthWrite: false, fog: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });   // the quad's winding depends on the view
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
    scene.add(this.mesh);
  }
  // drawn this frame only (tracers, motor flames)
  add(a, b, c0, c1, width, minPx = 1.5) {
    if (this.n >= this.max) return;
    const A = this.arr, n = this.n++;
    A.iA.set([a.x, a.y, a.z], n * 3); A.iB.set([b.x, b.y, b.z], n * 3);
    A.iC0.set(c0, n * 4); A.iC1.set(c1, n * 4); A.iW[n * 2] = width; A.iW[n * 2 + 1] = minPx;
  }
  // a hot fragment that flies, falls and cools: its streak is the path of the last `trail` seconds
  spark(pos, vel, life, c0, c1, width = 0.3, minPx = 1.4, trail = 0.04, grav = 9.8, drag = 1) {
    if (this.sparks.length > this.max * 0.6) this.sparks.shift();
    this.sparks.push({ p: copy(pos), v: copy(vel), age: 0, life, c0, c1, width, minPx, trail, grav, drag });
  }
  update(dt) {
    const keep = [], tail = V();
    for (const s of this.sparks) {
      s.age += dt;
      if (s.age >= s.life) continue;
      s.v.multiplyScalar(Math.max(0, 1 - s.drag * dt)); s.v.z -= s.grav * dt;
      s.p.addScaledVector(s.v, dt);
      const k = 1 - s.age / s.life;
      tail.copy(s.p).addScaledVector(s.v, -s.trail);
      this.add(s.p, tail, [s.c0[0], s.c0[1], s.c0[2], s.c0[3] * k], [s.c1[0], s.c1[1], s.c1[2], s.c0[3] * k * 0.6], s.width, s.minPx * (0.5 + 0.5 * k));
      keep.push(s);
    }
    this.sparks = keep;
    flush(this.g, ['iA', 'iB', 'iC0', 'iC1', 'iW'], this.n);
    this.n = 0;
  }
}

// ------------------------------------------------------------------ debris
function shardGeometry() {
  const ico = new THREE.IcosahedronGeometry(1, 0), g = ico.index ? ico.toNonIndexed() : ico, p = g.attributes.position;
  const seen = new Map();
  for (let i = 0; i < p.count; i++) {                 // the same corner moves the same way (no cracks)
    const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    if (!seen.has(key)) seen.set(key, [0.55 + 0.9 * hash(i, 1, 7), 0.5 + 0.8 * hash(i, 2, 7), 0.25 + 0.35 * hash(i, 3, 7)]);
    const k = seen.get(key);
    p.setXYZ(i, p.getX(i) * k[0], p.getY(i) * k[1], p.getZ(i) * k[2]);
  }
  g.computeVertexNormals();
  return g;
}
const TMP_M = new THREE.Matrix4(), TMP_Q = new THREE.Quaternion(), TMP_S = new THREE.Vector3(), TMP_C = new THREE.Color();

export class Debris {
  constructor(scene, max) {
    this.max = max; this.list = [];
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0.35, flatShading: true });
    this.mesh = new THREE.InstancedMesh(shardGeometry(), mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, TMP_C.setRGB(1, 1, 1));
    this.mesh.count = 0; this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }
  // opt: scale (m, a number or [x, y, z]), life, burn (s of flames), smoke ('dark' | 'dust' | null), color [r, g, b]
  add(pos, vel, opt = {}) {
    if (this.list.length >= this.max) this.list.shift();
    const s = opt.scale || 1, sc = Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s);
    const axis = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    this.list.push({ p: copy(pos), v: copy(vel), q: new THREE.Quaternion().setFromAxisAngle(axis, Math.random() * 6.28), axis,
      spin: (2 + Math.random() * 9) * (Math.random() < 0.5 ? -1 : 1), sc, age: 0, life: opt.life || 5, burn: opt.burn || 0,
      smoke: opt.smoke === undefined ? 'dark' : opt.smoke, smokeEnd: opt.smokeEnd ?? 1.2, color: opt.color || [0.2, 0.2, 0.21], drag: opt.drag ?? 0.25, emit: 0, rest: false });
  }
  update(dt, fx, terrain) {
    const keep = [];
    for (const d of this.list) {
      d.age += dt;
      if (d.age >= d.life) continue;
      if (!d.rest) {
        d.v.multiplyScalar(Math.max(0, 1 - d.drag * dt)); d.v.z -= 9.8 * dt;
        d.p.addScaledVector(d.v, dt);
        d.q.multiply(TMP_Q.setFromAxisAngle(d.axis, d.spin * dt));
        if (terrain) {
          const raw = terrain.rawHeight(d.p.x, d.p.y), h = Math.max(raw, 0);
          if (d.p.z < h) {
            if (raw <= 0) { fx.splash(V(d.p.x, d.p.y, 0), 0.25 + d.sc.x * 0.2); continue; }   // into the sea
            d.p.z = h + d.sc.z * 0.3; d.rest = true; d.burn = Math.min(d.burn, d.age + 2.5);
            d.life = Math.min(d.life, d.age + 3 + Math.random() * 3);
            if (d.sc.x > 0.6) fx.smoke.spawn(d.p, V(0, 0, 3), 2.5, [2, 7], [[0.42, 0.36, 0.3, 0.7], [0.5, 0.46, 0.4, 0]], 1);
          }
        }
        d.emit -= dt;
        if (d.emit <= 0) {
          const sz = d.sc.x, from = d.last, step = from ? from.distanceTo(d.p) : 0;
          const burning = d.age < d.burn, smoking = !burning && d.smoke && d.age < d.smokeEnd;
          const n = from ? Math.max(1, Math.min(burning ? 6 : 4, Math.ceil(step / (1.2 * sz + 1.2)))) : 1;
          const gap = step / n, at = (i) => (from ? from.clone().lerp(d.p, i / n) : d.p);
          if (burning) {
            d.emit = 0.025;
            fx.fire.spawn(d.p, d.v.clone().multiplyScalar(0.2), 0.35 + 0.2 * Math.random(), [2.6 * sz + 1, 1.2 * sz + 0.6],
              [[1, 0.8, 0.45, 0.85], [1, 0.42, 0.1, 0.55], [0.5, 0.1, 0.02, 0]], 1.5, 0, { frame: FRAME.FIRE, spin: (Math.random() - 0.5) * 4, rot: Math.random() * 6.28 });
            const s0 = Math.max(1.5 * sz + 1, gap * 1.5);
            for (let i = 1; i <= n; i++) fx.smoke.spawn(at(i), d.v.clone().multiplyScalar(0.1), 2.6 + 1.4 * Math.random(), [s0, s0 * 1.6 + 6 * sz + 3],
              [[0.1, 0.09, 0.09, 0.7], [0.25, 0.24, 0.23, 0.38, 0.4], [0.35, 0.35, 0.35, 0]], 0.8, 0.6, { grow: 2.5 });
          } else if (smoking) {
            d.emit = 0.05;
            const dust = d.smoke === 'dust', s0 = Math.max(0.9 * sz + 0.7, gap * 1.5);
            for (let i = 1; i <= n; i++) fx.smoke.spawn(at(i), null, 1.4 + 0.8 * Math.random(), [s0, s0 * 1.5 + 4 * sz + 2],
              dust ? [[0.45, 0.38, 0.3, 0.42], [0.5, 0.45, 0.4, 0]] : [[0.25, 0.24, 0.23, 0.28], [0.38, 0.38, 0.38, 0]], 0.6, 0.4, { grow: 2.5 });
          }
          d.last = d.p.clone();
        }
      } else if (d.age < d.burn && Math.random() < dt * 25) {
        fx.fire.spawn(d.p, V(0, 0, 4), 0.5, [1.8 * d.sc.x + 1, 0.8], [[1, 0.75, 0.35, 0.9], [0.8, 0.25, 0.05, 0]], 0, 2, { frame: FRAME.FIRE });
      }
      keep.push(d);
    }
    this.list = keep;
    let n = 0;
    for (const d of keep) {
      const fade = Math.min(1, (d.life - d.age) / 0.6);
      TMP_S.copy(d.sc).multiplyScalar(fade);
      TMP_M.compose(d.p, d.q, TMP_S);
      this.mesh.setMatrixAt(n, TMP_M);
      const glow = d.age < d.burn ? 0.35 : 0;                // a burning piece glows a little
      this.mesh.setColorAt(n, TMP_C.setRGB(d.color[0] + glow, d.color[1] + glow * 0.4, d.color[2]));
      n++;
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

// ------------------------------------------------------------------ light flashes
// A fixed pool (the number of lights must not change, or every material is compiled again).
class FlashLights {
  constructor(scene, n) {
    this.pool = [];
    for (let i = 0; i < n; i++) {
      const L = new THREE.PointLight(0xffa24a, 0, 1, 2);
      L.layers.enable(1);
      scene.add(L);
      this.pool.push({ L, t: 1, dur: 1, i0: 0 });
    }
  }
  flash(pos, i0, range, dur) {
    let best = this.pool[0];
    for (const e of this.pool) if (e.L.intensity < best.L.intensity) best = e;
    if (best.L.intensity > i0) return;
    best.L.position.copy(pos); best.L.distance = range; best.i0 = i0; best.t = 0; best.dur = dur;
  }
  update(dt) {
    for (const e of this.pool) {
      e.t += dt;
      const k = Math.max(0, 1 - e.t / e.dur);
      e.L.intensity = k > 0 ? e.i0 * k * k * (0.85 + 0.3 * Math.random()) : 0;
    }
  }
}

// ------------------------------------------------------------------ the effects
const rdir = () => {
  const z = Math.random() * 2 - 1, a = Math.random() * 6.283, r = Math.sqrt(1 - z * z);
  return V(r * Math.cos(a), r * Math.sin(a), z);
};
const jit = (p, s) => V(p.x + (Math.random() - 0.5) * 2 * s, p.y + (Math.random() - 0.5) * 2 * s, p.z + (Math.random() - 0.5) * 2 * s);
const HOT = [1, 0.76, 0.42, 1], EMBER = [1, 0.36, 0.08, 1];
const PANEL = [[0.46, 0.48, 0.5], [0.36, 0.38, 0.4], [0.55, 0.56, 0.57], [0.25, 0.26, 0.27]];      // torn skin panels
const DETAIL = { low: 0.45, medium: 0.7, high: 1, ultra: 1.25 };

export class Effects {
  constructor(scene) {
    this.atlas = fxAtlas();
    this.smoke = new Billboards(scene, this.atlas, false, 6000, FRAME.SMOKE, 0.5);
    this.fire = new Billboards(scene, this.atlas, true, 2600, FRAME.GLOW, 0);
    // the fireball's flames are blended like paint, not added up: a dense fireball stays yellow-orange
    // instead of burning out to white
    this.flame = new Billboards(scene, this.atlas, false, 1600, FRAME.FIRE, 0, { nearFade: [0.5, 1.3, 0], order: 3.5 });
    this.streaks = new Streaks(scene, 1800);
    this.debris = new Debris(scene, 220);
    this.lights = new FlashLights(scene, 2);
    this.fires = [];                // lingering fires on the ground
    this.jobs = [];                 // [seconds, fn]: things that happen a moment later
    this.detail = 1;
    this.terrain = null;
  }
  setQuality(q) { this.detail = DETAIL[q] || 1; }
  count(n) { return Math.max(1, Math.round(n * this.detail)); }
  isWater(p) { return !!this.terrain && this.terrain.rawHeight(p.x, p.y) <= 0.5 && p.z < 8; }

  // kind: 'warhead' (a missile in the air), 'kill' (a jet blown up), 'crash' (a jet into the ground), 'strike'
  // a tank round strikes: a small flash and a fountain of earth (or, on armour, sparks and a dark puff)
  shellHit(pos, size, ground) {
    const R = Math.random, s = size * 1.6, C = ground ? [[0.33, 0.27, 0.2, 0.9], [0.45, 0.39, 0.31, 0.5, 0.45], [0.52, 0.47, 0.4, 0]] : [[0.12, 0.11, 0.1, 0.8], [0.26, 0.25, 0.24, 0.45, 0.5], [0.34, 0.33, 0.32, 0]];
    this.fire.spawn(pos, null, 0.11, [5 * s, 15 * s], [[1, 0.72, 0.4, 0.7], [1, 0.42, 0.12, 0]], 0, 0, { frame: FRAME.STAR, rot: R() * 6.28 });
    for (let i = 0, n = this.count(ground ? 6 : 3); i < n; i++) { const a = R() * 6.283, h = R() * 6; this.smoke.spawn(jit(pos, s), V(Math.cos(a) * h, Math.sin(a) * h, ground ? 12 + 20 * R() : 4 + 5 * R()), 2.4 + 2 * R(), [2.5 * s, (9 + 6 * R()) * s], C, 1.2, ground ? -4 : 0.6, { grow: 1.6 }); }
    if (ground) for (let i = 0, n = this.count(2); i < n; i++) this.smoke.spawn(jit(pos, 3 * s), V(1.5 + R() * 2, 0.6, 1.5 + R()), 7 + 4 * R(), [6 * s, 26 * s], [[0.5, 0.45, 0.38, 0], [0.52, 0.47, 0.4, 0.34, 0.15], [0.56, 0.52, 0.46, 0]], 0.3, 0.1, { grow: 1.4 });
    for (let i = 0, n = this.count(ground ? 5 : 12); i < n; i++) { const v = rdir().multiplyScalar(30 + 80 * R()); v.z = Math.abs(v.z); this.streaks.spark(pos, v, 0.25 + 0.5 * R(), HOT, EMBER, 0.12 + 0.16 * R(), 1, 0.03, 9.8, 1.4); }
  }
  explosion(pos, size, o = {}) {
    if (o.kind === 'shell') { this.shellHit(pos, size, o.ground); return; }
    const R = Math.random, N = (n) => this.count(n), s = size * 1.25;
    const iv = o.vel ? o.vel.clone().multiplyScalar(0.45) : null;          // a blast on a moving jet is carried along a little
    const go = (v) => (iv ? v.add(iv) : v);
    const water = o.ground && this.isWater(pos), ground = o.ground && !water, kind = o.kind || '';
    // 1. the flash: a white-hot star, a warm glow around it and a light on everything near
    const r = Math.sqrt(s);                       // the flash and the ring grow slower than the fireball
    this.fire.spawn(pos, null, 0.12, [14 * r, 40 * r], [[1, 0.72, 0.4, 0.55], [1, 0.45, 0.15, 0]], 0, 0, { frame: FRAME.STAR, rot: R() * 6.28 });
    this.fire.spawn(pos, null, 0.3, [24 * r, 50 * r], [[1, 0.58, 0.25, 0.25], [1, 0.4, 0.12, 0]], 0, 0, { frame: FRAME.GLOW, grow: 2 });
    // (over the sea the glossy water throws the light back as a white glare: much weaker there)
    const sea = !!this.terrain && pos.z < 120 && this.terrain.rawHeight(pos.x, pos.y) < 0;
    this.lights.flash(pos, (2.5 + 1.2 * s) * (sea ? 0.22 : 1), 200 + 220 * s, 0.6 + 0.2 * s);
    // (no shock-wave ring: asked for without one)
    // the glow of the fire inside the smoke, for a second or so
    for (let i = 0; i < 3; i++) this.fire.spawn(jit(pos, 2 * s), iv ? iv.clone() : null, 1 + 0.6 * R(), [14 * s, 30 * s], [[1, 0.55, 0.2, 0.22], [1, 0.38, 0.1, 0.14, 0.5], [0.8, 0.2, 0.04, 0]], 2, 0, { frame: FRAME.GLOW, delay: 0.05 });
    // 3. the fireball: rolling flames, white-yellow -> orange -> dark red
    for (let i = 0, n = N(14 + 8 * s); i < n; i++) {
      this.flame.spawn(jit(pos, 2 * s), go(rdir().multiplyScalar((6 + R() * 13) * s)), 0.85 + 0.9 * R(), [4.5 * s, (9 + 7 * R()) * s],
        [[1, 0.88, 0.56, 0.9], [1, 0.66, 0.26, 0.85, 0.35], [0.92, 0.36, 0.08, 0.6, 0.7], [0.4, 0.1, 0.03, 0]], 2.6, ground ? 2 : 0.6,
        { frame: FRAME.FIRE, grow: 2.6, spin: (R() - 0.5) * 3 });
    }
    // 4. its body, which goes dark and becomes the smoke cloud
    for (let i = 0, n = N(6 + 5 * s); i < n; i++) {
      this.smoke.spawn(jit(pos, 3 * s), go(rdir().multiplyScalar((4 + R() * 11) * s)), 5 + 4 * R(), [6 * s, (24 + 22 * R()) * s],
        [[1, 0.62, 0.26, 0.95, 0], [0.55, 0.28, 0.12, 0.9, 0.1], [0.2, 0.16, 0.13, 0.85, 0.22], [0.3, 0.29, 0.28, 0.55, 0.55], [0.4, 0.39, 0.38, 0, 1]],
        1.7, ground ? 3 : 0.7, { grow: 1.8, delay: 0.04 });
    }
    // 5. the smoke that stays
    for (let i = 0, n = N(5 + 5 * s); i < n; i++) {
      const v = rdir().multiplyScalar((3 + 6 * R()) * s); if (ground) v.z = Math.abs(v.z) + 4;
      this.smoke.spawn(jit(pos, 5 * s), v, 8 + 7 * R(), [12 * s, (40 + 32 * R()) * s],
        [[0.2, 0.19, 0.18, 0, 0], [0.22, 0.2, 0.19, 0.72, 0.08], [0.34, 0.33, 0.32, 0.45, 0.5], [0.42, 0.41, 0.4, 0, 1]],
        0.9, ground ? 2.6 : 0.35, { delay: 0.2 + 0.35 * R(), grow: 1.4 });
    }
    // 6. hot fragments
    for (let i = 0, n = N((kind === 'warhead' ? 34 : 18) + 10 * s); i < n; i++) {
      const v = rdir().multiplyScalar((90 + 240 * R()) * Math.sqrt(s));
      if (ground && v.z < 0) v.z = -v.z;
      this.streaks.spark(pos, go(v), 0.45 + 1.1 * R(), HOT, EMBER, 0.25 + 0.35 * R(), 1.6, 0.035, 9.8, 1.1);
    }
    // 7. burning pieces trailing fire and smoke, and the chunks
    const trails = o.trails ?? (kind === 'warhead' ? 0 : Math.round(1 + s));
    for (let i = 0, n = N(trails); i < n; i++) {
      const v = rdir().multiplyScalar(45 + 70 * R()); v.z = Math.abs(v.z) * 0.8 + 15;
      this.debris.add(pos, go(v), { scale: 0.35 + 0.4 * R(), burn: 1.6 + 1.8 * R(), life: 7, color: [0.12, 0.11, 0.1] });
    }
    for (let i = 0, n = N(o.debris ?? (kind === 'warhead' ? 3 : 6 + 2 * s)); i < n; i++) {
      const c = o.colors ? o.colors[i % o.colors.length] : [0.16, 0.16, 0.17];
      this.debris.add(jit(pos, s), go(rdir().multiplyScalar(25 + 70 * R())), { scale: 0.25 + 0.6 * R() * Math.min(1.5, s), life: 6 + 4 * R(), color: c, smoke: R() < 0.3 ? 'dark' : null });
    }
    // 8. the ground or the sea
    if (ground) {
      for (let i = 0, n = N(10 + 6 * s); i < n; i++) {
        const a = R() * 6.283, h = R();
        this.smoke.spawn(jit(pos, 3 * s), V(Math.cos(a) * 14 * s * h, Math.sin(a) * 14 * s * h, (25 + 45 * R()) * Math.sqrt(s)), 3 + 2.5 * R(), [6 * s, 24 * s],
          [[0.36, 0.29, 0.21, 0.92, 0], [0.43, 0.36, 0.28, 0.65, 0.4], [0.5, 0.45, 0.38, 0, 1]], 1.1, -6, { grow: 1.5 });
      }
      for (let i = 0, n = N(6 + 4 * s); i < n; i++) {
        const a = R() * 6.283, sp = 15 + 30 * R();
        this.debris.add(V(pos.x, pos.y, pos.z + 1), V(Math.cos(a) * sp, Math.sin(a) * sp, 30 + 55 * R()), { scale: 0.3 + 0.5 * R(), life: 5, color: [0.24, 0.2, 0.16], smoke: 'dust', smokeEnd: 2.5 });
      }
      if (o.linger) {
        this.fires.push({ pos: copy(pos), age: 0, life: o.linger, s, fire: 0, smoke: 0 });
        if (this.fires.length > 18) { let k = 0; for (let i = 1; i < this.fires.length - 1; i++) if (this.fires[i].life - this.fires[i].age < this.fires[k].life - this.fires[k].age) k = i; this.fires.splice(k, 1); }          // (a battlefield: the ones nearly out go first)
      }
    }
    if (water) this.splash(pos, s * 1.4);
  }
  // a column of spray where something hits the sea
  splash(pos, s) {
    const R = Math.random;
    for (let i = 0, n = this.count(6 + 10 * s); i < n; i++) {
      const a = R() * 6.283, h = R();
      this.smoke.spawn(jit(pos, 2 * s), V(Math.cos(a) * 9 * s * h, Math.sin(a) * 9 * s * h, (18 + 40 * R()) * Math.sqrt(s)), 2.2 + 1.6 * R(), [3 * s, 15 * s],
        [[0.96, 0.98, 1, 0.92], [0.9, 0.93, 0.96, 0.6, 0.5], [0.9, 0.92, 0.95, 0]], 0.7, -9.8, { grow: 1.3, frame: FRAME.WISP });
    }
    for (let i = 0, n = this.count(4 + 4 * s); i < n; i++) {
      const a = R() * 6.283;
      this.smoke.spawn(V(pos.x, pos.y, pos.z + 1), V(Math.cos(a) * 12 * s, Math.sin(a) * 12 * s, 1), 3 + R(), [5 * s, 22 * s],
        [[0.92, 0.95, 0.98, 0.6], [0.92, 0.94, 0.96, 0]], 0.9, 0, { grow: 1.5 });
    }
  }
  // a jet blown apart in the air: a big fireball and chunks in its colours (wreck.js adds the jet's own pieces;
  // without them, plain = true, two big burning plates stand in for the wings)
  breakup(pos, vel, colors, plain = false) {
    const v0 = vel ? vel.clone().multiplyScalar(0.55) : V();
    this.explosion(pos, 2.6, { kind: 'kill', trails: 10, debris: 26, colors, vel });
    if (!plain) return;
    for (const sgn of [-1, 1]) {
      const v = v0.clone().add(V(sgn * (10 + 15 * Math.random()), 0, 8 + 10 * Math.random())).add(rdir().multiplyScalar(10));
      this.debris.add(pos, v, { scale: [2.6 + Math.random(), 1.6, 0.35], burn: 4 + 2 * Math.random(), life: 14, color: colors ? colors[0] : [0.3, 0.3, 0.32], drag: 0.12 });
    }
  }
  // a gun round hitting a jet: a small flash, a puff, and bits of skin torn off that flutter away
  hit(pos, vel, big = false) {
    const R = Math.random, v0 = vel ? vel.clone().multiplyScalar(0.85) : V();
    this.fire.spawn(pos, v0, 0.06, [2, big ? 8 : 5], [[1, 0.95, 0.82, 0.9], [1, 0.6, 0.2, 0]], 0, 0, { frame: FRAME.STAR, rot: R() * 6.28 });
    this.smoke.spawn(pos, v0.clone().multiplyScalar(0.6), 1.6, [1.5, 7], [[0.24, 0.23, 0.22, 0.7], [0.35, 0.35, 0.35, 0]], 1.5);
    for (let i = 0, n = (big ? 4 : 1) + (R() < 0.6 ? 1 : 0); i < n; i++) {
      const sz = 0.18 + 0.32 * R();
      this.debris.add(pos, rdir().multiplyScalar(14 + 26 * R()).add(v0), { scale: [sz, sz * (0.5 + 0.5 * R()), 0.03], life: 3 + 2 * R(), smoke: null,
        color: PANEL[Math.floor(R() * PANEL.length)], drag: 0.9 });
    }
  }
  // a round into the ground or the sea
  impact(pos) {
    const R = Math.random;
    if (this.isWater(pos)) {
      for (let i = 0; i < 3; i++) this.smoke.spawn(pos, V((R() - 0.5) * 4, (R() - 0.5) * 4, 10 + 14 * R()), 1.4, [1, 5], [[0.95, 0.97, 1, 0.8], [0.92, 0.94, 0.96, 0]], 0.6, -9.8, { frame: FRAME.WISP });
      return;
    }
    this.fire.spawn(pos, null, 0.05, [2, 4], [[1, 0.85, 0.55, 0.9], [1, 0.5, 0.2, 0]], 0, 0, { frame: FRAME.STAR, rot: R() * 6.28 });
    this.smoke.spawn(pos, V(0, 0, 6), 1.8, [3, 10], [[0.52, 0.45, 0.36, 0.75], [0.6, 0.55, 0.45, 0]], 1.5);
    for (let i = 0; i < 2; i++) this.smoke.spawn(pos, V((R() - 0.5) * 8, (R() - 0.5) * 8, 8 + 12 * R()), 1.2, [1, 3.5], [[0.4, 0.33, 0.25, 0.85], [0.45, 0.4, 0.33, 0]], 0.5, -9.8, { frame: FRAME.WISP });
  }
  later(t, fn) { this.jobs.push([t, fn]); }
  // a new match: nothing of the old one stays in the air
  clear() {
    for (const b of [this.smoke, this.flame, this.fire]) b.list = [];
    this.debris.list = []; this.streaks.sparks = []; this.fires = []; this.jobs = [];
  }
  update(dt, focal) {
    if (this.jobs.length) {
      const due = [];
      this.jobs = this.jobs.filter((j) => ((j[0] -= dt) > 0 ? true : (due.push(j[1]), false)));
      for (const fn of due) fn();
    }
    const load = Math.max(1, this.fires.length / 6);          // many fires (a battlefield): each smokes a little less
    for (const f of this.fires) {                          // crash sites keep burning for a while
      f.age += dt;
      const k = Math.min(1, (f.life - f.age) / (f.life * 0.35)), s = f.s;
      if (k <= 0) continue;
      f.fire -= dt; f.smoke -= dt;
      if (f.fire <= 0) {
        f.fire = 0.05 / this.detail * load;
        this.fire.spawn(jit(V(f.pos.x, f.pos.y, f.pos.z + 1), 4 * s), V(0, 0, 6 + 6 * Math.random()), 0.7 + 0.6 * Math.random(), [(4 + 3 * Math.random()) * s * k, 2 * s * k],
          [[1, 0.8, 0.42, 0.95], [1, 0.42, 0.1, 0.7, 0.45], [0.5, 0.1, 0.02, 0]], 0.4, 3, { frame: FRAME.FIRE, spin: (Math.random() - 0.5) * 2 });
      }
      if (f.smoke <= 0) {
        f.smoke = 0.14 / this.detail * load;
        this.smoke.spawn(jit(V(f.pos.x, f.pos.y, f.pos.z + 4 * s), 3 * s), V(0, 0, 7 + 5 * Math.random()), 11 + 5 * Math.random(), [7 * s, (40 + 25 * Math.random()) * s],
          [[0.08, 0.07, 0.07, 0.85 * k], [0.2, 0.19, 0.19, 0.5 * k, 0.5], [0.32, 0.32, 0.32, 0]], 0.25, 1.5, { grow: 1.3 });
      }
    }
    this.fires = this.fires.filter((f) => f.age < f.life);
    this.debris.update(dt, this, this.terrain);
    this.smoke.update(dt); this.flame.update(dt); this.fire.update(dt);
    this.streaks.uniforms.focal.value = focal;
    this.streaks.update(dt);
    this.lights.update(dt);
  }
}
