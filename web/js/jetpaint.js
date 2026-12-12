// The own paint's camouflage painted on the airframe itself (paint.js SCHEME_KIND): the shader picks the colour
// from the place on the jet (its own frame, metres: x right, y forward, z up) instead of from the texture, so a
// patch runs on over every seam and panel as if it was sprayed, the belly can have its own colour (counter-
// shading), and the paint can be worn.  The factory texture keeps giving the fine detail (panel lines, rivets,
// stains, skinart.js repaint): it is repainted in a neutral grey, and the shader takes its ratio to that grey.
// The same patterns as small pictures for the editor's tiles (schemeTile).
import { THREE } from './util.js';

export const DETAIL_GREY = 0xa0a0a0;               // the grey the detail texture is painted in (sRGB)
const GREY_LIN = Math.pow((0xa0 / 255 + 0.055) / 1.055, 2.4);

// every painted vertex's place and normal on the jet at rest (moving parts carry them along, so a rudder keeps its
// stripe of the pattern when it turns).  root: the glb tree (glb.js); painted(prim): whether a primitive is paint.
// glTF frame: x right, y up, z back -> the jet's: x right, y forward (-z), z up (y)
export function bakeJetFrame(root, painted) {
  const M = new THREE.Matrix4(), L = new THREE.Matrix4(), N = new THREE.Matrix3(), v = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0);
  const walk = (n, parent) => {
    const q = new THREE.Quaternion().fromArray(n.quaternion), shut = n.extras.door ?? n.extras.bay;
    // gear and bay doors are drawn open: painted as they sit shut (render.js setGear / setBays), in the belly's colour
    if (shut !== undefined) q.multiply(new THREE.Quaternion().setFromAxisAngle(X, shut * Math.PI / 180));
    L.compose(new THREE.Vector3().fromArray(n.position), q, new THREE.Vector3().fromArray(n.scale));
    const W = parent.clone().multiply(L);
    for (const p of n.prims) {
      const g = p.geometry;
      if (!painted(p) || g.attributes.jetPos) continue;
      if (!g.attributes.normal) g.computeVertexNormals();
      const pos = g.attributes.position, nrm = g.attributes.normal, n3 = pos.count * 3;
      const jp = new Float32Array(n3), jn = new Float32Array(n3);
      N.getNormalMatrix(W);
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(W);
        jp[i * 3] = v.x; jp[i * 3 + 1] = -v.z; jp[i * 3 + 2] = v.y;
        v.fromBufferAttribute(nrm, i).applyMatrix3(N).normalize();
        jn[i * 3] = v.x; jn[i * 3 + 1] = -v.z; jn[i * 3 + 2] = v.y;
      }
      g.setAttribute('jetPos', new THREE.BufferAttribute(jp, 3));
      g.setAttribute('jetNrm', new THREE.BufferAttribute(jn, 3));
    }
    for (const c of n.children) walk(c, W);
  };
  walk(root, M.identity());
}

// the scheme, by the place p (m) and the outward normal n.  Kinds: 0 one colour, 1 soft blotches (three noise
// fields over the base), 2 splinter (angular cells, taped edges), 3 digital (square pixels), 4 a dark spine over a
// mid tone (the F-16's two greys).  Then the belly's colour, then the wear.
const GLSL = /* glsl */`
uniform vec3 jpC0; uniform vec3 jpC1; uniform vec3 jpC2; uniform vec3 jpC3; uniform vec4 jpUnder; uniform vec2 jpK;
varying vec3 vJP; varying vec3 vJN;
float jpH(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float jpN(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(jpH(i), jpH(i + vec3(1.0, 0.0, 0.0)), f.x), mix(jpH(i + vec3(0.0, 1.0, 0.0)), jpH(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(jpH(i + vec3(0.0, 0.0, 1.0)), jpH(i + vec3(1.0, 0.0, 1.0)), f.x), mix(jpH(i + vec3(0.0, 1.0, 1.0)), jpH(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}
float jpF(vec3 p) { return jpN(p) * 0.56 + jpN(p * 2.03 + 17.1) * 0.29 + jpN(p * 4.07 + 5.3) * 0.15; }
// a sprayed edge: sharp up close, never finer than a pixel (no shimmer far away)
float jpE(float v, float t, float soft) { float w = max(fwidth(v) * 0.7, soft); return smoothstep(t - w, t + w, v); }
vec3 jpPick(float id) { return id < 0.34 ? jpC0 : id < 0.6 ? jpC1 : id < 0.82 ? jpC2 : jpC3; }
vec3 jpScheme(vec3 p, vec3 n) {
  float kind = jpK.x;
  vec3 col = jpC0;
  if (kind > 0.5 && kind < 1.5) {                       // blotches, a little longer along the jet, soft sprayed edges
    vec3 q = p * vec3(1.0, 0.72, 1.0) / 3.1;
    col = mix(col, jpC1, jpE(jpF(q + 3.7), 0.5, 0.012));
    col = mix(col, jpC2, jpE(jpF(q + 41.3), 0.56, 0.012));
    if (distance(jpC3, jpC2) > 0.002) col = mix(col, jpC3, jpE(jpF(q + 83.9), 0.62, 0.012));   // (a fourth colour only if it differs)
  } else if (kind > 1.5 && kind < 2.5) {                // splinter: the cells of scattered points, stretched along the jet
    vec3 q = p * vec3(1.0, 0.5, 1.0) / 1.45 + 7.3, i = floor(q), f = fract(q);
    float d1 = 9.0, d2 = 9.0, id1 = 0.0, id2 = 0.0;
    for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec3 o = vec3(float(x), float(y), float(z)), c = i + o;
      vec3 r = o + vec3(jpH(c), jpH(c + 19.1), jpH(c + 47.3)) - f;
      float d = dot(r, r), id = jpH(c + 7.7);
      if (d < d1) { d2 = d1; id2 = id1; d1 = d; id1 = id; } else if (d < d2) { d2 = d; id2 = id; }
    }
    float e = sqrt(d2) - sqrt(d1);                      // (about the distance to the cell's edge)
    col = mix(jpPick(id2), jpPick(id1), smoothstep(0.0, max(fwidth(e), 0.004), e));
  } else if (kind > 2.5 && kind < 3.5) {                // digital: 20 cm squares
    vec3 c = (floor(p / 0.2) + 0.5) * 0.2, q = c * vec3(1.0, 0.72, 1.0) / 2.4;
    col = mix(col, jpC1, step(0.5, jpF(q + 3.7)));
    col = mix(col, jpC2, step(0.57, jpF(q + 41.3)));
    if (distance(jpC3, jpC2) > 0.002) col = mix(col, jpC3, step(0.63, jpF(q + 83.9)));
  } else if (kind > 3.5) {                              // a dark spine over the top, wavy edged, out onto the wing roots
    float w = 0.8 + 2.6 * jpF(vec3(p.y / 2.6, 5.1, 2.3)) + (jpF(p / 1.6 + 9.0) - 0.5) * 1.6;
    float up = jpE(n.z, 0.42, 0.04);
    col = mix(col, jpC1, up * (1.0 - jpE(abs(p.x), w, 0.03)));
  }
  float down = -n.z + (jpN(p * 1.4 + 2.0) - 0.5) * 0.14;
  // the belly: a crisp line, or (one colour, the navy's) shaded softly into the top
  if (jpUnder.a > 0.5) col = mix(col, jpUnder.rgb, kind < 0.5 ? smoothstep(-0.05, 0.45, down) : jpE(down, 0.3, 0.02));
  float wear = jpK.y;
  if (wear > 0.0) {
    vec3 cell = floor(p / vec3(0.75, 1.3, 0.75));        // touched-up panels: a few a shade off
    float pnl = jpH(cell + 3.1) > 0.78 ? (jpH(cell + 9.2) - 0.5) * 0.16 : 0.0;
    float fade = jpN(p * vec3(0.9, 0.35, 0.9)) - 0.5;
    // grime streaks along the airflow, more under the jet
    float streak = smoothstep(0.58, 0.92, jpN(vec3(p.x * 5.0, p.y * 0.3, p.z * 5.0) + 11.0)) * (0.45 + 0.55 * smoothstep(-0.2, 0.4, down));
    col *= 1.0 + wear * (pnl + fade * 0.14 - streak * 0.24);
    float l = dot(col, vec3(0.2126, 0.7152, 0.0722));      // faded by the sun on top
    col = mix(col, vec3(l), wear * 0.14 * max(n.z, 0.0));
  }
  return col;
}`;

const lin = (n) => new THREE.Color(n).convertSRGBToLinear();
// a skin material (render.js skinMats, its map: the detail texture) painted with `scheme` (paint.js paintSkin)
export function applyScheme(mat, scheme) {
  const [c0, c1, c2, c3] = scheme.c.map(lin);
  const u = { jpC0: { value: c0 }, jpC1: { value: c1 }, jpC2: { value: c2 }, jpC3: { value: c3 },
    jpUnder: { value: scheme.under >= 0 ? new THREE.Vector4(...lin(scheme.under).toArray(), 1) : new THREE.Vector4(0, 0, 0, 0) },
    jpK: { value: new THREE.Vector2(scheme.kind, [0, 0.6, 1][scheme.wear] ?? 0.6) } };
  mat.userData.scheme = u;
  mat.extensions = { ...(mat.extensions || {}), derivatives: true };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 jetPos; attribute vec3 jetNrm; varying vec3 vJP; varying vec3 vJN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvJP = jetPos; vJN = jetNrm;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL)
      .replace('#include <map_fragment>', `#include <map_fragment>
        diffuseColor.rgb *= jpScheme(vJP, normalize(vJN)) * ${(1 / GREY_LIN).toFixed(5)};`);
  };
  mat.customProgramCacheKey = () => 'jet-paint';
  return mat;
}

// ---- the same in JavaScript, for the editor's tiles: a patch of the jet's top seen from above, the belly's colour
// as a strip along the bottom edge (the noise is the shader's, so the shapes look alike)
const fract = (x) => x - Math.floor(x);
function H(x, y, z) {
  x = fract(x * 0.1031); y = fract(y * 0.1031); z = fract(z * 0.1031);
  const d = x * (z + 31.32) + y * (y + 31.32) + z * (x + 31.32);
  x += d; y += d; z += d;
  return fract((x + y) * z);
}
function N3(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  let fx = x - ix, fy = y - iy, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const m = (a, b, t) => a + (b - a) * t;
  const L = (dz) => m(m(H(ix, iy, iz + dz), H(ix + 1, iy, iz + dz), fx), m(H(ix, iy + 1, iz + dz), H(ix + 1, iy + 1, iz + dz), fx), fy);
  return m(L(0), L(1), fz);
}
const F3 = (x, y, z) => N3(x, y, z) * 0.56 + N3(x * 2.03 + 17.1, y * 2.03 + 17.1, z * 2.03 + 17.1) * 0.29 + N3(x * 4.07 + 5.3, y * 4.07 + 5.3, z * 4.07 + 5.3) * 0.15;
const rgb = (n) => [n >> 16 & 255, n >> 8 & 255, n & 255];

// o: { pattern kind (paint.js SCHEME_KIND), c: [4 colours], under }; the tile spans `span` metres of the jet
export function schemeTile(ctx, w, h, kind, c, under, span = 9) {
  if (kind === 4) span *= 1.7;                       // (the dark spine with the mid grey either side of it)
  const img = ctx.createImageData(w, h), d = img.data, C = c.map(rgb), belly = under >= 0 ? Math.round(h * 0.26) : 0, U = under >= 0 ? rgb(under) : null;
  const pick = (id) => C[id < 0.34 ? 0 : id < 0.6 ? 1 : id < 0.82 ? 2 : 3];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    // the tile's x runs along the jet, its y across it; the jet's top at z = 0.6
    const py = (i / w - 0.5) * span, px = (j / h - 0.5) * span * h / w, pz = 0.6;
    let col = C[0];
    if (j >= h - belly) col = U;
    else if (kind === 1 || kind === 3) {
      let x = px, y = py, z = pz;
      if (kind === 3) { x = (Math.floor(x / 0.2) + 0.5) * 0.2; y = (Math.floor(y / 0.2) + 0.5) * 0.2; }
      const s = kind === 3 ? 2.4 : 3.1, qx = x / s, qy = y * 0.72 / s, qz = z / s;
      if (F3(qx + 83.9, qy + 83.9, qz + 83.9) > 0.62) col = C[3];
      else if (F3(qx + 41.3, qy + 41.3, qz + 41.3) > 0.565) col = C[2];
      else if (F3(qx + 3.7, qy + 3.7, qz + 3.7) > 0.5) col = C[1];
    } else if (kind === 2) {
      const qx = px / 1.45 + 7.3, qy = py * 0.5 / 1.45 + 7.3, qz = pz / 1.45 + 7.3, ix = Math.floor(qx), iy = Math.floor(qy), iz = Math.floor(qz);
      let d1 = 9, id = 0;
      for (let z = -1; z <= 1; z++) for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
        const cx = ix + x, cy = iy + y, cz = iz + z;
        const rx = x + H(cx, cy, cz) - (qx - ix), ry = y + H(cx + 19.1, cy + 19.1, cz + 19.1) - (qy - iy), rz = z + H(cx + 47.3, cy + 47.3, cz + 47.3) - (qz - iz);
        const dd = rx * rx + ry * ry + rz * rz;
        if (dd < d1) { d1 = dd; id = H(cx + 7.7, cy + 7.7, cz + 7.7); }
      }
      col = pick(id);
    } else if (kind === 4) {
      const wd = 0.8 + 2.6 * F3(py / 2.6, 5.1, 2.3) + (F3(px / 1.6 + 9, py / 1.6 + 9, pz / 1.6 + 9) - 0.5) * 1.6;
      if (Math.abs(px) < wd) col = C[1];
    }
    const k = (j * w + i) * 4;
    d[k] = col[0]; d[k + 1] = col[1]; d[k + 2] = col[2]; d[k + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}
