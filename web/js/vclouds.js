// Volumetric cumulus clouds (high and ultra presets; WebGL2 with the HDR picture of post.js).  The clouds are a
// density field: a map of the island holds, per 100 m column, the cloud top above the shared flat base (the
// condensation level), the distance to the nearest cloud (empty air is skipped in big jumps) and, in a second
// map, the tallest top within 300 m (the march hops over the tops with it); two tiling 3D
// noises eat bubbles into the tops and sides and wisps into the bases.  Every frame, in the middle of the scene's
// pass (after the solid things, before the transparent effects), a half-resolution pass marches each pixel's ray
// through the field up to the solid scene's depth: the sun's light comes from a few steps towards the sun
// (Beer-Lambert, several scattering orders), with a forward-scattering phase (bright edges against the sun), the
// sky's light is stronger on the tops than on the bases.  The result is laid over the picture with the same
// aerial haze as everything else, and the clouds' surface goes into the depth buffer, so smoke, flames and
// tracers behind a cloud stay hidden behind it and those in front of it stay in front.
// The shapes come from render.js (the same turrets as the billboard clouds of the medium preset).
import { THREE } from './util.js';

const MAP = 1024;                 // map texels per side (about 100 m each)
// the clouds' shadows on the ground (render.js addGroundDetail): the same map, looked up along the sun
export const CLOUD_SHADOW = { cMap: { value: null }, cMapP: { value: new THREE.Vector4() }, cSun: { value: new THREE.Vector3(0, 0, 1) }, cK: { value: 0 } };
const TOPR = 4000;                // cloud tops up to base + 4 km in the map
const FULL_VS = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';

// ------------------------------------------------------------------ noise (tiling, generated once)
function mkRnd(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
// Worley noise in a periodic grid of f cells: 1 near a feature point, 0 far from it (billows)
function worley(N, f, rnd) {
  const pts = new Float32Array(f * f * f * 3).map(rnd), out = new Float32Array(N * N * N), cs = N / f;
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const px = x / cs, py = y / cs, pz = z / cs, ix = Math.floor(px), iy = Math.floor(py), iz = Math.floor(pz);
    let d = 9;
    for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = ix + i, cy = iy + j, cz = iz + k;
      const c = ((((cz % f) + f) % f) * f + (((cy % f) + f) % f)) * f + (((cx % f) + f) % f);
      const dx = cx + pts[c * 3] - px, dy = cy + pts[c * 3 + 1] - py, dz = cz + pts[c * 3 + 2] - pz;
      const q = dx * dx + dy * dy + dz * dz;
      if (q < d) d = q;
    }
    out[(z * N + y) * N + x] = 1 - Math.min(1, Math.sqrt(d));
  }
  return out;
}
// smooth value noise in a periodic lattice of f cells
function valueNoise(N, f, rnd) {
  const lat = new Float32Array(f * f * f).map(rnd), out = new Float32Array(N * N * N), cs = N / f;
  const at = (x, y, z) => lat[(((z % f) + f) % f * f + ((y % f) + f) % f) * f + ((x % f) + f) % f];
  const sm = (t) => t * t * (3 - 2 * t);
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const px = x / cs, py = y / cs, pz = z / cs, ix = Math.floor(px), iy = Math.floor(py), iz = Math.floor(pz);
    const tx = sm(px - ix), ty = sm(py - iy), tz = sm(pz - iz);
    const l = (a, b, t) => a + (b - a) * t;
    out[(z * N + y) * N + x] = l(l(l(at(ix, iy, iz), at(ix + 1, iy, iz), tx), l(at(ix, iy + 1, iz), at(ix + 1, iy + 1, iz), tx), ty),
      l(l(at(ix, iy, iz + 1), at(ix + 1, iy, iz + 1), tx), l(at(ix, iy + 1, iz + 1), at(ix + 1, iy + 1, iz + 1), tx), ty), tz);
  }
  return out;
}
// smooth 2D value noise in -1..1 (not tiling)
function noise2D(seed) {
  const h = (x, y) => { let n = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  return (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y), tx = x - ix, ty = y - iy, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const a = h(ix, iy), b = h(ix + 1, iy), c = h(ix, iy + 1), d = h(ix + 1, iy + 1);
    return ((a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy) * 2 - 1;
  };
}
// 3 x 3 box blur of the texels above 0 (smooths the chamfer's facets; the rest stays 0)
function blur(a, N) {
  const o = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i;
    if (a[k] <= 0) continue;
    let s = 0, c = 0;
    for (let y = Math.max(0, j - 1); y <= Math.min(N - 1, j + 1); y++) for (let x = Math.max(0, i - 1); x <= Math.min(N - 1, i + 1); x++) { s += a[y * N + x]; c++; }
    o[k] = s / c;
  }
  return o;
}
// the largest value within R texels (a square), spread out from the texels above 0
function dilateMax(a, N, R) {
  const row = new Float32Array(N * N), o = new Float32Array(N * N);
  for (let k = 0; k < N * N; k++) {
    const v = a[k]; if (v <= 0) continue;
    const i = k % N, r0 = k - i;
    for (let x = Math.max(0, i - R), x1 = Math.min(N - 1, i + R); x <= x1; x++) if (row[r0 + x] < v) row[r0 + x] = v;
  }
  for (let k = 0; k < N * N; k++) {
    const v = row[k]; if (v <= 0) continue;
    const i = k % N, j = (k - i) / N;
    for (let y = Math.max(0, j - R), y1 = Math.min(N - 1, j + R); y <= y1; y++) if (o[y * N + i] < v) o[y * N + i] = v;
  }
  return o;
}
// distance (texels) from every texel to the nearest one where seed(value) holds: a two-pass chamfer; with lab,
// every texel also takes the lab value of that nearest seed
function chamfer(vals, N, seed, lab) {
  const dist = new Float32Array(N * N), D2 = Math.SQRT2;
  for (let k = 0; k < N * N; k++) dist[k] = seed(vals[k]) ? 0 : 1e9;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i; let v = dist[k], src = -1;
    if (v === 0) continue;
    if (i > 0 && dist[k - 1] + 1 < v) { v = dist[k - 1] + 1; src = k - 1; }
    if (j > 0) {
      if (dist[k - N] + 1 < v) { v = dist[k - N] + 1; src = k - N; }
      if (i > 0 && dist[k - N - 1] + D2 < v) { v = dist[k - N - 1] + D2; src = k - N - 1; }
      if (i < N - 1 && dist[k - N + 1] + D2 < v) { v = dist[k - N + 1] + D2; src = k - N + 1; }
    }
    if (src >= 0) { dist[k] = v; if (lab) lab[k] = lab[src]; }
  }
  for (let j = N - 1; j >= 0; j--) for (let i = N - 1; i >= 0; i--) {
    const k = j * N + i; let v = dist[k], src = -1;
    if (v === 0) continue;
    if (i < N - 1 && dist[k + 1] + 1 < v) { v = dist[k + 1] + 1; src = k + 1; }
    if (j < N - 1) {
      if (dist[k + N] + 1 < v) { v = dist[k + N] + 1; src = k + N; }
      if (i < N - 1 && dist[k + N + 1] + D2 < v) { v = dist[k + N + 1] + D2; src = k + N + 1; }
      if (i > 0 && dist[k + N - 1] + D2 < v) { v = dist[k + N - 1] + D2; src = k + N - 1; }
    }
    if (src >= 0) { dist[k] = v; if (lab) lab[k] = lab[src]; }
  }
  return dist;
}
// one size for every connected cloud (the largest turret's height in it): the noise scale follows the size, and
// a change of scale inside a cloud would squeeze the noise (world coordinates are tens of km) into thin sheets
function cloudSizes(top, size, N) {
  const seen = new Uint8Array(N * N), stack = new Int32Array(N * N), comp = [];
  for (let k0 = 0; k0 < N * N; k0++) {
    if (seen[k0] || top[k0] <= 0) continue;
    let sp = 0, mx = 0; comp.length = 0; stack[sp++] = k0; seen[k0] = 1;
    while (sp) {
      const k = stack[--sp], i = k % N, j = (k - i) / N;
      comp.push(k); if (size[k] > mx) mx = size[k];
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const x = i + di, y = j + dj;
        if (x < 0 || y < 0 || x >= N || y >= N) continue;
        const n = y * N + x;
        if (!seen[n] && top[n] > 0) { seen[n] = 1; stack[sp++] = n; }
      }
    }
    for (const k of comp) size[k] = mx;
  }
}
function tex3D(data, N, format) {
  const t = new THREE.Data3DTexture(data, N, N, N);
  t.format = format; t.type = THREE.UnsignedByteType;
  t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}
// shape noise (64^3, one tile = 3.2 km): R = Perlin-Worley (connected billows), G = finer Worley
function shapeNoise() {
  const N = 64, r = mkRnd(71), w1 = worley(N, 4, r), w2 = worley(N, 8, r), w3 = worley(N, 16, r);
  const v1 = valueNoise(N, 4, r), v2 = valueNoise(N, 8, r), v3 = valueNoise(N, 16, r);
  const data = new Uint8Array(N * N * N * 2);
  for (let i = 0; i < N * N * N; i++) {
    const wf = w1[i] * 0.625 + w2[i] * 0.25 + w3[i] * 0.125, vf = v1[i] * 0.55 + v2[i] * 0.3 + v3[i] * 0.15;
    const pw = Math.min(1, Math.max(0, (vf - (1 - wf)) / Math.max(wf, 1e-3) * 0.5 + wf * 0.5));   // Perlin-Worley
    data[i * 2] = Math.round(pw * 255);
    data[i * 2 + 1] = Math.round((w2[i] * 0.625 + w3[i] * 0.375) * 255);
  }
  return tex3D(data, N, THREE.RGFormat);
}
// detail noise (32^3, one tile = 640 m): Worley fbm
function detailNoise() {
  const N = 32, r = mkRnd(93), w1 = worley(N, 4, r), w2 = worley(N, 8, r), w3 = worley(N, 16, r);
  const data = new Uint8Array(N * N * N);
  for (let i = 0; i < N * N * N; i++) data[i] = Math.round((w1[i] * 0.625 + w2[i] * 0.25 + w3[i] * 0.125) * 255);
  return tex3D(data, N, THREE.RedFormat);
}

// ------------------------------------------------------------------ shaders
const MARCH_FS = `
precision highp float;
precision highp sampler3D;
uniform sampler2D depthTex; uniform sampler2D mapTex; uniform sampler2D topTex; uniform sampler3D shapeTex; uniform sampler3D detailTex;
uniform mat4 invViewProj; uniform vec3 camPos; uniform vec3 sunDir;
uniform vec4 mapP;      // map origin x, y, 1 / map size, cloud base height
uniform vec4 cl;        // top range, extinction, max distance, time
uniform vec2 depthSize;
varying vec2 vUv;
#ifndef STEPS
#define STEPS 80
#endif
#ifndef LSTEPS
#define LSTEPS 5
#endif
float remap(float v, float a, float b) { return clamp((v - a) / max(b - a, 1e-4), 0.0, 1.0); }
float hg(float c, float g) { float g2 = g * g; return (1.0 - g2) / pow(1.0 + g2 - 2.0 * g * c, 1.5); }   // (x 4 pi: 1 = even)
vec3 worldAt(vec2 uv, float d) { vec4 p = invViewProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
// the cloud field: the map's top, the flat base, then the noises
float density(vec3 p, bool detail) {
  vec4 m = texture2D(mapTex, (p.xy - mapP.xy) * mapP.z);
  float base = mapP.w, top = base + m.r * cl.x;
  if (p.z > top || p.z < base) return 0.0;
  float h = (p.z - base) / max(top - base, 1.0);
  // how deep inside the cloud's body: under its top and in from the edge of its footprint, against a falloff
  // that grows with the cloud (bigger bulges on a tower than on a small cumulus)
  float inD = m.b * 5100.0 - 50.0, fall = clamp((top - base) * 0.3, 120.0, 600.0);
  float shape = clamp(min(top - p.z, inD) / fall, 0.0, 1.0) * smoothstep(0.0, 60.0, p.z - base);
  if (shape <= 0.0) return 0.0;
  vec3 wind = vec3(cl.w * 2.0, cl.w * 1.2, -cl.w * 0.6);
  float big = smoothstep(0.08, 0.6, m.a);                   // small cumulus get smaller bubbles than the towers
  vec2 sn = texture(shapeTex, (p + wind) / mix(1100.0, 3200.0, big)).rg;
  float n = sn.r * 0.65 + sn.g * 0.35;
  float d = remap(n, 1.0 - shape, 1.0);                     // towards the edge only the strongest billows survive
  d = min(1.0, d * (1.0 + 2.0 * shape));                    // and the inside is dense
  if (detail && d > 0.0 && d < 0.8) {
    float dn = texture(detailTex, (p + wind * 2.0) / mix(380.0, 640.0, big)).r;
    dn = mix(1.0 - dn, dn, smoothstep(0.05, 0.35, h));        // wisps at the base, bubbles higher up
    d = remap(d, dn * 0.36, 1.0);
  }
  return d;
}
void main() {
  // the solid scene's depth: the farthest of the 2 x 2 full-size pixels under this one (the composite rejects
  // the cloud where the scene comes nearer than the cloud's first density)
  ivec2 fp = ivec2(gl_FragCoord.xy) * 2, mx = ivec2(depthSize) - 1;
  float sd = max(max(texelFetch(depthTex, min(fp, mx), 0).r, texelFetch(depthTex, min(fp + ivec2(1, 0), mx), 0).r),
                 max(texelFetch(depthTex, min(fp + ivec2(0, 1), mx), 0).r, texelFetch(depthTex, min(fp + ivec2(1, 1), mx), 0).r));
  vec3 rd = normalize(worldAt(vUv, 1.0) - camPos);
  float sceneT = sd >= 1.0 ? 1e9 : length(worldAt(vUv, sd) - camPos);
  float base = mapP.w, top = base + cl.x;
  float t0 = 0.0, t1 = cl.z;
  if (abs(rd.z) > 1e-5) {
    float ta = (base - camPos.z) / rd.z, tb = (top - camPos.z) / rd.z;
    t0 = max(min(ta, tb), 0.0); t1 = min(t1, max(ta, tb));
  } else if (camPos.z < base || camPos.z > top) { t1 = -1.0; }
  t1 = min(t1, sceneT);
  vec4 res = vec4(0.0, 0.0, 0.0, 1e4);
  if (t1 > t0) {
    float cosT = dot(rd, sunDir);
    float phase = 0.45 + 0.55 * mix(hg(cosT, 0.6), hg(cosT, -0.25), 0.4);   // forward lobe, a little back-scatter
    float T = 1.0, S = 0.0, A = 0.0, first = -1.0;
    // a per-pixel offset of the first step against banding (interleaved gradient noise)
    float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float t = t0;
    bool started = false;
    int lit = 0;
    // STEPS samples inside the cloud (each with its light march); the cheap steps through empty air and over
    // the tops have a budget of their own, so a far cloud behind near ones is still reached
    for (int i = 0; i < STEPS * 4; i++) {
      if (t >= t1 || T < 0.03 || lit >= STEPS) break;
      vec3 p = camPos + rd * t;
      vec4 m = texture2D(mapTex, (p.xy - mapP.xy) * mapP.z);
      float st = clamp(t * 0.004, 30.0, 220.0);              // finer close by, coarser far away
      float empty = m.g * 25500.0;                           // to the nearest cloud (m)
      float ctop = base + m.r * cl.x;
      if (empty > 160.0) { t += max(empty - 120.0, st); continue; }
      // above the tallest column within 300 m: on to the edge of that ring, or down to that height
      float rtop = base + texture2D(topTex, (p.xy - mapP.xy) * mapP.z).r * cl.x;
      if (p.z > rtop + 40.0) {
        float hz = 280.0 / max(length(rd.xy), 0.05), vz = rd.z < 0.0 ? (p.z - rtop - 20.0) / -rd.z : 1e9;
        t += max(min(hz, vz), st); continue;
      }
      if (!started) { started = true; t += st * jit; p = camPos + rd * t; }
      float d = density(p, true);
      if (d > 0.004) {
        lit++;
        if (first < 0.0) first = t;
        // light from the sun: optical depth along a few growing steps towards it (no detail noise)
        float od = 0.0, ls = 45.0;
        vec3 q = p;
        for (int k = 0; k < LSTEPS; k++) { q += sunDir * ls; od += density(q, false) * ls; ls *= 1.9; }
        od *= cl.y * 0.7;
        float sunL = (exp(-od) + 0.5 * exp(-od * 0.35) + 0.25 * exp(-od * 0.12)) * phase / 1.75;
        float h = clamp((p.z - base) / max(ctop - base, 1.0), 0.0, 1.0);
        float amb = mix(0.32, 1.0, sqrt(h)) * mix(1.0, 0.5, d);   // the sky's light: bright tops, dim bases, less inside
        float ext = exp(-d * cl.y * st);
        float w = T * (1.0 - ext);
        S += w * sunL; A += w * amb;
        T *= ext;
      }
      t += st;
    }
    // fade out towards the far limit (into the haze)
    float far = first < 0.0 ? 1.0 : 1.0 - smoothstep(cl.z * 0.7, cl.z, first);
    res = vec4(S * far, A * far, (1.0 - T) * far, first < 0.0 ? 1e4 : first * 0.001);
  }
  gl_FragColor = res;
}`;

// over the picture: sun and sky light, the aerial haze of the fog chunk (atmo.js), drawn as premultiplied colour
const COMP_FS = `
uniform sampler2D cloudTex; uniform sampler2D depthTex; uniform vec2 cloudTexel;
uniform mat4 invViewProj; uniform vec3 camPos; uniform vec3 sunCol; uniform vec3 ambCol; uniform vec4 flash; uniform float flashR;
varying vec2 vUv;
#include <fog_pars_fragment>
vec3 worldAt(vec2 uv, float d) { vec4 p = invViewProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
void main() {
  vec4 c0 = texture2D(cloudTex, vUv);
  // light and cover: a small tent filter over the half-size march (smooths its per-pixel jitter)
  vec2 o = cloudTexel * 0.5;
  vec3 c = (texture2D(cloudTex, vUv + vec2(-o.x, -o.y)).rgb + texture2D(cloudTex, vUv + vec2(o.x, -o.y)).rgb
          + texture2D(cloudTex, vUv + vec2(-o.x, o.y)).rgb + texture2D(cloudTex, vUv + vec2(o.x, o.y)).rgb) * 0.25;
  if (c.b < 0.003) discard;
  float first = c0.a * 1000.0;
  vec3 rd = normalize(worldAt(vUv, 1.0) - camPos);
  float sd = texture2D(depthTex, vUv).r;
  if (sd < 1.0 && length(worldAt(vUv, sd) - camPos) < first - 40.0) discard;   // a jet in front of the cloud
  vec3 col = sunCol * c.r + ambCol * c.g;
  vec3 pos = camPos + rd * first;
  col += vec3(0.62, 0.66, 0.8) * flash.w * (1.0 - smoothstep(0.25 * flashR, flashR, distance(pos, flash.xyz))) * c.b;
  #ifdef USE_FOG
    vec3 fogW = rd * first;
    float fogD = first, fogH = max(fogCam.z, 0.0), fogX = fogGlow.w * fogW.z;
    float fogAvg = exp(-fogGlow.w * fogH) * (abs(fogX) > 1e-3 ? (1.0 - exp(-fogX)) / fogX : 1.0 - 0.5 * fogX);
    float fogK = mix(1.0, clamp(fogAvg, 0.0, 1.0), fogParams.z);
    float fogFactor = 1.0 - exp(-fogDensity * fogDensity * fogD * fogD * fogK);
    fogFactor = max(fogFactor, smoothstep(fogParams.x, fogParams.y, fogD));
    col = mix(col, atmoHorizon(rd) * c.b, fogFactor);
  #endif
  gl_FragColor = vec4(col, c.b);
}`;
// the clouds' surface into the depth buffer (where they are mostly opaque)
const DEPTH_FS = `
uniform sampler2D cloudTex; uniform mat4 invViewProj; uniform mat4 viewProj; uniform vec3 camPos;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(cloudTex, vUv);
  if (c.b < 0.6) discard;
  vec4 f = invViewProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 rd = normalize(f.xyz / f.w - camPos);
  vec4 q = viewProj * vec4(camPos + rd * (c.a * 1000.0), 1.0);
  gl_FragDepth = clamp(q.z / q.w * 0.5 + 0.5, 0.0, 1.0);
  gl_FragColor = vec4(0.0);
}`;

export class VolumeClouds {
  // renderer, and the extent of the island (the map covers -half..half)
  constructor(renderer, half) {
    this.r = renderer; this.half = half;
    this.enabled = false; this.skip = false;
    this.supported = renderer.capabilities.isWebGL2;
    const tri = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.u = {
      depthTex: { value: null }, mapTex: { value: null }, topTex: { value: null }, shapeTex: { value: null }, detailTex: { value: null }, cloudTex: { value: null },
      invViewProj: { value: new THREE.Matrix4() }, viewProj: { value: new THREE.Matrix4() }, camPos: { value: new THREE.Vector3() },
      sunDir: { value: new THREE.Vector3(0, 0, 1) }, mapP: { value: new THREE.Vector4() }, cl: { value: new THREE.Vector4(TOPR, 0.05, 45000, 0) },
      depthSize: { value: new THREE.Vector2(1, 1) }, cloudTexel: { value: new THREE.Vector2(1, 1) }, sunCol: { value: new THREE.Color(1, 1, 1) }, ambCol: { value: new THREE.Color(0.6, 0.65, 0.75) },
      flash: { value: new THREE.Vector4() }, flashR: { value: 1000 },
    };
    const u = this.u;
    this.march = new THREE.ShaderMaterial({ vertexShader: FULL_VS, fragmentShader: MARCH_FS, depthTest: false, depthWrite: false,
      uniforms: { depthTex: u.depthTex, mapTex: u.mapTex, topTex: u.topTex, shapeTex: u.shapeTex, detailTex: u.detailTex, invViewProj: u.invViewProj,
        camPos: u.camPos, sunDir: u.sunDir, mapP: u.mapP, cl: u.cl, depthSize: u.depthSize } });
    this.marchScene = new THREE.Scene();
    const mq = new THREE.Mesh(tri, this.march); mq.frustumCulled = false; this.marchScene.add(mq);
    this.ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    // in the scene: the composite (first of the transparent things: its onBeforeRender runs the march) and the
    // depth write after it
    this.comp = new THREE.ShaderMaterial({ vertexShader: FULL_VS, fragmentShader: COMP_FS, transparent: true, depthTest: false, depthWrite: false, fog: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      toneMapped: false,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]) });
    Object.assign(this.comp.uniforms, { cloudTex: u.cloudTex, cloudTexel: u.cloudTexel, depthTex: u.depthTex, invViewProj: u.invViewProj, camPos: u.camPos, sunCol: u.sunCol, ambCol: u.ambCol, flash: u.flash, flashR: u.flashR });
    this.depthMat = new THREE.ShaderMaterial({ vertexShader: FULL_VS, fragmentShader: DEPTH_FS, transparent: true, depthTest: true, depthWrite: true, colorWrite: false,
      uniforms: { cloudTex: u.cloudTex, invViewProj: u.invViewProj, viewProj: u.viewProj, camPos: u.camPos } });
    this.group = new THREE.Group();
    const cm = new THREE.Mesh(tri, this.comp), dm = new THREE.Mesh(tri, this.depthMat);
    cm.frustumCulled = dm.frustumCulled = false; cm.renderOrder = -1000; dm.renderOrder = -999;
    cm.onBeforeRender = (r, s, cam) => this.run(r, cam);
    this.group.add(cm, dm);
    this.group.visible = false;
  }
  // quality: 'high' or 'ultra' turns it on (with the HDR picture), anything else off
  setQuality(q, post) {
    this.enabled = this.supported && post && (q === 'high' || q === 'ultra');
    const steps = q === 'ultra' ? 112 : 80, lsteps = q === 'ultra' ? 6 : 5;
    if (this.march.defines.STEPS !== steps) { this.march.defines = { STEPS: steps, LSTEPS: lsteps }; this.march.needsUpdate = true; }
    if (this.enabled && !this.u.shapeTex.value) { this.u.shapeTex.value = shapeNoise(); this.u.detailTex.value = detailNoise(); }
    this.group.visible = this.enabled && !!this.u.mapTex.value;
    return this.enabled;
  }
  // the cloud map from the turrets [{x, y, w, h, tower}] standing on the base height
  build(turrets, base) {
    const N = MAP, half = this.half, px = (2 * half) / N, top = new Float32Array(N * N), size = new Float32Array(N * N);
    // a rounded head on every turret (a tower's shoulders round off late, a small cumulus is a dome), the outline
    // and the height made irregular by a 2D noise, so no cloud is a perfect circle or a flat-topped drum
    const n2 = noise2D(17);
    for (const c of turrets) {
      const rr = c.w * 1.25, i0 = Math.max(0, Math.floor((c.x - rr + half) / px)), i1 = Math.min(N - 1, Math.ceil((c.x + rr + half) / px));
      const j0 = Math.max(0, Math.floor((c.y - rr + half) / px)), j1 = Math.min(N - 1, Math.ceil((c.y + rr + half) / px));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const wx = (i + 0.5) * px - half, wy = (j + 0.5) * px - half, dx = wx - c.x, dy = wy - c.y, r = Math.hypot(dx, dy);
        if (r >= c.w * 1.22) continue;                       // (beyond the largest bulge of the outline)
        const d = r / (c.w * (1 + 0.22 * n2(wx / 700, wy / 700)));
        if (d >= 1) continue;
        const prof = c.tower ? Math.pow(1 - d * d * d, 0.6) : Math.pow(1 - d * d, 0.7);
        const h = prof * c.h * (1 + 0.14 * n2(wx / 1500 + 31, wy / 1500 + 7));
        const k = j * N + i;
        if (h > top[k]) { top[k] = h; size[k] = c.h; }
      }
    }
    // distance to the nearest cloud column (in texels); the empty air takes the nearest cloud's size, so the
    // scale changes only halfway between two clouds, where there is no cloud to show it
    cloudSizes(top, size, N);
    const dist = chamfer(top, N, (v) => v > 0, size);
    // and inside: the distance to the edge of the footprint
    const ins = blur(blur(chamfer(top, N, (v) => v <= 0), N), N);
    const data = new Uint8Array(N * N * 4), m = px / 100;   // (G in 100 m units, B in 20 m units)
    for (let k = 0; k < N * N; k++) {
      data[k * 4] = Math.round(Math.min(1, top[k] / TOPR) * 255);
      data[k * 4 + 1] = Math.min(255, Math.max(0, Math.floor((dist[k] - 1) * m)));
      data[k * 4 + 2] = Math.min(255, Math.round(ins[k] * px / 20));
      data[k * 4 + 3] = Math.round(Math.min(1, size[k] / TOPR) * 255);   // (the cloud's height: its bubbles' size)
    }
    // the tallest top within 4 texels (a square of 900 m): the march skips over the clouds' tops with it (any
    // point's bilinear value bounds every column within 3 texels, so the skip stays inside 300 m)
    const near = dilateMax(top, N, 4), ring = new Uint8Array(N * N);
    for (let k = 0; k < N * N; k++) ring[k] = Math.min(255, Math.ceil(near[k] / TOPR * 255));
    if (this.u.mapTex.value) { this.u.mapTex.value.dispose(); this.u.topTex.value.dispose(); }
    const mk = (d, f) => { const t = new THREE.DataTexture(d, N, N, f); t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = false; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
    const t = mk(data, THREE.RGBAFormat);
    this.u.mapTex.value = t; this.u.topTex.value = mk(ring, THREE.RedFormat);
    this.u.mapP.value.set(-half, -half, 1 / (2 * half), base);
    CLOUD_SHADOW.cMap.value = t; CLOUD_SHADOW.cMapP.value.copy(this.u.mapP.value);
    this.group.visible = this.enabled;
  }
  // per frame, before the scene's pass: the camera, the sun, the light colours, the lightning
  update(cam, sunDir, sunCol, ambCol, flash, flashR, time) {
    const u = this.u;
    cam.updateMatrixWorld();
    u.viewProj.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    u.invViewProj.value.copy(u.viewProj.value).invert();
    u.camPos.value.setFromMatrixPosition(cam.matrixWorld);
    u.sunDir.value.copy(sunDir);
    u.sunCol.value.copy(sunCol); u.ambCol.value.copy(ambCol);
    u.flash.value.copy(flash); u.flashR.value = flashR;
    u.cl.value.w = time;
  }
  // in the middle of the scene's pass (the composite's onBeforeRender): the solid scene's depth, then the march
  run(r, cam) {
    const hdr = r.getRenderTarget();
    if (this.skip || !hdr) { this.u.cloudTex.value = null; return; }
    const w = hdr.width, h = hdr.height;
    if (!this.depthRT || this.depthRT.width !== w || this.depthRT.height !== h) this.resize(w, h);
    const gl = r.getContext(), P = r.properties;
    r.setRenderTarget(this.depthRT);                    // (its framebuffer exists from here)
    const src = P.get(hdr), dst = P.get(this.depthRT).__webglFramebuffer;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, src.__webglMultisampledFramebuffer || src.__webglFramebuffer);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, dst);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst);            // (what three.js believes is bound)
    this.u.depthTex.value = this.depthRT.depthTexture;
    this.u.depthSize.value.set(w, h);
    r.setRenderTarget(this.cloudRT);
    r.render(this.marchScene, this.ortho);
    r.setRenderTarget(hdr);
    this.u.cloudTex.value = this.cloudRT.texture;
  }
  resize(w, h) {
    if (this.depthRT) { this.depthRT.dispose(); this.depthRT.depthTexture.dispose(); this.cloudRT.dispose(); }
    const dt = new THREE.DepthTexture(w, h, THREE.UnsignedInt248Type);
    dt.format = THREE.DepthStencilFormat; dt.minFilter = dt.magFilter = THREE.NearestFilter;
    this.depthRT = new THREE.WebGLRenderTarget(w, h, { depthBuffer: true, stencilBuffer: true, depthTexture: dt });
    this.cloudRT = new THREE.WebGLRenderTarget(Math.max(1, w >> 1), Math.max(1, h >> 1), { type: THREE.HalfFloatType, depthBuffer: false, stencilBuffer: false,
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.cloudRT.texture.generateMipmaps = false;
    this.u.cloudTexel.value.set(1 / this.cloudRT.width, 1 / this.cloudRT.height);
  }
}
