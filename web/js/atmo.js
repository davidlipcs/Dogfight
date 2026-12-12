// Atmosphere: a per-pixel sky (gradient that deepens with altitude, sun glow, sun disc, high cirrus), fog that
// thins with height and takes the sky's colour at the horizon (also the sun's glow), the sky's reflection for
// shiny surfaces (prefiltered environment map, PMREM) and lit clouds.  The world is +Z up.
import { THREE } from './util.js';

// ------------------------------------------------------------------ fog
// The fog shader chunks are replaced for every material: the fog colour gets the sun's glow (as the sky has it
// around the horizon), the fog thins out with height (thick in valleys, clear high up), and everything beyond
// ~150 km fades fully into it (no visible edge of the sea).  Extra values travel in shared plain-object vec4
// uniforms: three.js copies uniform objects by reference unless they are vectors/colours, so one object here
// feeds every material.
export const FOG = {
  sun: { x: -0.45, y: 0.55, z: 0.7, w: 0.22 },        // sun direction, glow strength
  glow: { x: 1, y: 0.95, z: 0.85, w: 1 / 3200 },       // glow colour, 1 / scale height of the haze (m)
  params: { x: 95000, y: 150000, z: 1, w: 0 },         // full fog from x to y metres, height fog on/off
  // the camera's position, set every frame (three.js r149 gives cameraPosition only to some materials: on
  // Lambert and Basic materials it stays at 0)
  cam: { x: 0, y: 0, z: 0 },
};
const FOG_UNIFORMS = { fogSun: { value: FOG.sun }, fogGlow: { value: FOG.glow }, fogParams: { value: FOG.params }, fogCam: { value: FOG.cam } };
Object.assign(THREE.UniformsLib.fog, FOG_UNIFORMS);
for (const k of Object.keys(THREE.ShaderLib)) {
  const u = THREE.ShaderLib[k].uniforms;
  if (u && u.fogColor) Object.assign(u, FOG_UNIFORMS);
}
const C = THREE.ShaderChunk;
C.fog_pars_vertex = `#ifdef USE_FOG
  varying float vFogDepth;
  varying vec3 vFogView;
#endif`;
C.fog_vertex = `#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vFogView = mvPosition.xyz;
#endif`;
C.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor;
  uniform vec4 fogSun;
  uniform vec4 fogGlow;
  uniform vec4 fogParams;
  uniform vec3 fogCam;
  varying float vFogDepth;
  varying vec3 vFogView;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
  // the sky's colour at the horizon in this direction: the same glow as the sky dome (atmo.js SKY_FS)
  vec3 atmoHorizon(vec3 dir) {
    float around = max(dot(dir, fogSun.xyz), 0.0);
    vec2 a = dir.xy, b = fogSun.xy;
    float la = length(a), lb = length(b);
    float flat2 = (la > 1e-4 && lb > 1e-4) ? max(dot(a / la, b / lb), 0.0) : 0.0;
    float k = fogSun.w * (pow(around, 6.0) + 0.45 * flat2 * flat2 * flat2 * pow(1.0 - min(1.0, abs(dir.z) * 2.5), 2.0));
    vec3 c = fogColor + fogGlow.rgb * k;                    // (as the sky: half clamped, half scaled, keeps the hue)
    return mix(min(c, vec3(1.0)), c / max(1.0, max(c.r, max(c.g, c.b))), 0.5);
  }
#endif`;
C.fog_fragment = `#ifdef USE_FOG
  #ifdef FOG_EXP2
    vec3 fogW = (vec4(vFogView, 0.0) * viewMatrix).xyz;      // camera -> fragment, world axes
    float fogD = length(fogW);
    vec3 fogDir = fogW / max(fogD, 1e-3);
    float fogH = max(fogCam.z, 0.0), fogX = fogGlow.w * fogW.z;
    // mean haze density along the ray (exponential with height), relative to sea level
    float fogAvg = exp(-fogGlow.w * fogH) * (abs(fogX) > 1e-3 ? (1.0 - exp(-fogX)) / fogX : 1.0 - 0.5 * fogX);
    float fogK = mix(1.0, clamp(fogAvg, 0.0, 1.0), fogParams.z);
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * fogD * fogD * fogK );
    fogFactor = max(fogFactor, smoothstep(fogParams.x, fogParams.y, fogD));
    gl_FragColor.rgb = mix( gl_FragColor.rgb, atmoHorizon(fogDir), fogFactor );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
    gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
  #endif
#endif`;

// ------------------------------------------------------------------ noise
// tileable value noise (fbm), grey in all channels: the cirrus and the cloud puffs use it
function fbmCanvas(size, seed, octaves, base) {
  let s = seed >>> 0;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const out = new Float32Array(size * size);
  let amp = 1, total = 0;
  for (let o = 0; o < octaves; o++) {
    const n = base << o, lat = new Float32Array(n * n).map(rnd);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const fx = x / size * n, fy = y / size * n, ix = Math.floor(fx), iy = Math.floor(fy);
      const tx = fx - ix, ty = fy - iy, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const at = (i, j) => lat[((j + n) % n) * n + ((i + n) % n)];
      const v = (at(ix, iy) * (1 - sx) + at(ix + 1, iy) * sx) * (1 - sy) + (at(ix, iy + 1) * (1 - sx) + at(ix + 1, iy + 1) * sx) * sy;
      out[y * size + x] += v * amp;
    }
    total += amp; amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}
let noiseCache = null;
export function noiseTexture() {
  if (noiseCache) return noiseCache;
  const size = 256, v = fbmCanvas(size, 7, 5, 4), data = new Uint8Array(size * size * 4);
  for (let i = 0; i < v.length; i++) { const c = Math.round(v[i] * 255); data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = c; data[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return (noiseCache = t);
}
// a cloud puff: a cauliflower of overlapping blobs with frayed edges.  Alpha = density; colour = how much of
// the puff lies above this point (the shader darkens the lower, inner parts with it)
export function cloudPuffTexture(seed = 3) {
  const size = 256, h = size / 2;
  let s = seed >>> 0;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const blobs = [];
  for (let k = 0; k < 26; k++) {
    const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * 0.42;
    const y = Math.sin(a) * d * 0.8 + 0.06;
    blobs.push([Math.cos(a) * d, y, 0.16 + rnd() * 0.2 * (1 - d) + (y < 0 ? 0.04 : 0)]);
  }
  const noise = fbmCanvas(size, seed * 13 + 1, 4, 8);
  const dens = new Float32Array(size * size);
  // row 0 is the bottom of the quad (flipY off); flat base, cauliflower top
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const x = (px - h) / h, y = (py - h) / h;
    let v = 0;
    for (const [bx, by, br] of blobs) {
      const q = ((x - bx) ** 2 + (y - by) ** 2) / (br * br);
      if (q < 1) v += (1 - q) * (1 - q);
    }
    const n = noise[py * size + px];
    v = v * (0.75 + 0.5 * n) - 0.18 * (1 - n);
    const base = Math.min(1, Math.max(0, (y + 0.62) / 0.24));
    const edge = 1 - Math.min(1, Math.max(0, (Math.hypot(x, y) - 0.78) / 0.2));
    dens[py * size + px] = Math.max(0, Math.min(1, v * 1.6)) * edge * base * base * (3 - 2 * base);
  }
  const data = new Uint8Array(size * size * 4);
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    let above = 0;                                   // density summed upwards (sampled), for self-shadowing
    for (let k = 1; k <= 8; k++) { const yy = py + k * 6; if (yy < size) above += dens[yy * size + px]; }
    const i = py * size + px, sh = Math.max(0, 1 - above / 5);
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = Math.round((0.35 + 0.65 * sh) * 255);
    data[i * 4 + 3] = Math.round(Math.min(1, dens[i] * 1.15) * 255);
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// ------------------------------------------------------------------ sky
const SKY_VS = `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const SKY_FS = `
uniform vec3 hor, zen, below, glow, sunCol, groundCol, sunDir;
uniform vec4 skyP;        // glow strength, camera altitude (m), sun disc brightness, 1 = environment capture
uniform vec4 cirrus;      // amount, time (s), layer height (m), 0
uniform sampler2D noiseMap;
varying vec3 vDir;
vec3 atmoSoftClamp(vec3 c) { return mix(min(c, vec3(1.0)), c / max(1.0, max(c.r, max(c.g, c.b))), 0.5); }
void main() {
  vec3 d = normalize(vDir);
  float alt = max(skyP.y, 0.0);
  float el = d.z + sqrt(2.0 * alt / 6.371e6);              // above the visible horizon (it dips when high up)
  float ak = smoothstep(1500.0, 15000.0, alt);             // high up the sky is deeper blue, the haze band thinner
  vec3 z2 = zen * mix(1.0, 0.6, ak);
  vec3 c = mix(hor, z2, pow(clamp(el / 0.75, 0.0, 1.0), 0.8 * mix(1.0, 0.62, ak)));
  // below the horizon: the reflections see the ground and the sea, blended in softly (a hard edge there
  // would draw stripes on the waves)
  c = skyP.w > 0.5 ? mix(groundCol, c, smoothstep(-0.12, 0.02, el)) : mix(below, c, smoothstep(-0.012, 0.004, el));
  float around = max(dot(d, sunDir), 0.0);
  vec2 a = d.xy, b = sunDir.xy;
  float la = length(a), lb = length(b);
  float flat2 = (la > 1e-4 && lb > 1e-4) ? max(dot(a / la, b / lb), 0.0) : 0.0;
  float k = skyP.x * (pow(around, 6.0) + 0.45 * flat2 * flat2 * flat2 * pow(1.0 - min(1.0, abs(el) * 2.5), 2.0));
  c = atmoSoftClamp(c + glow * k);
  #ifdef CIRRUS
  if (cirrus.x > 0.0 && d.z > 0.0 && alt < cirrus.z - 500.0) {
    vec2 p = (cameraPosition.xy + d.xy * (cirrus.z - alt) / max(d.z, 0.035)) / 9000.0;
    p = vec2(p.x * 0.8 + p.y * 0.6, (p.y * 0.8 - p.x * 0.6) * 3.2) + vec2(cirrus.y * 0.0012, 0.0);
    float n = texture2D(noiseMap, p).r * 0.62 + texture2D(noiseMap, p * 2.7 + 0.37).r * 0.38;
    float cov = smoothstep(0.56 - 0.12 * cirrus.x, 0.86, n) * smoothstep(0.02, 0.16, d.z) * cirrus.x;
    // lit like the sky around it: white by day, a faint moonlit grey at night
    float lit = clamp(max(hor.r, max(hor.g, hor.b)) * 1.1, 0.0, 1.0);
    vec3 cc = mix(vec3(1.0), hor, 0.25) * (0.92 + 0.5 * pow(around, 8.0)) * lit + glow * k * 0.6;
    c = mix(c, min(cc, vec3(1.15)), cov * 0.6);
  }
  #endif
  if (skyP.w < 0.5 && skyP.z > 0.0) {
    float ang = length(d - sunDir);                          // ~ angle from the sun (radians)
    float disc = 1.0 - smoothstep(0.0095, 0.0125, ang);
    float limb = 0.72 + 0.28 * sqrt(max(0.0, 1.0 - ang * ang / 1.4e-4));
    c += sunCol * disc * limb * skyP.z;
  }
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <encodings_fragment>
}`;

export class Sky {
  constructor() {
    this.uniforms = {
      hor: { value: new THREE.Color() }, zen: { value: new THREE.Color() }, below: { value: new THREE.Color() },
      glow: { value: new THREE.Color() }, sunCol: { value: new THREE.Color() }, groundCol: { value: new THREE.Color() },
      sunDir: { value: new THREE.Vector3(0, 0, 1) }, skyP: { value: new THREE.Vector4(0.2, 0, 10, 0) },
      cirrus: { value: new THREE.Vector4(0, 0, 9000, 0) }, noiseMap: { value: noiseTexture() },
    };
    this.material = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: SKY_VS, fragmentShader: SKY_FS,
      side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, defines: { CIRRUS: 1 } });
    this.geometry = new THREE.SphereGeometry(1000, 48, 24);
  }
  mesh() {
    const m = new THREE.Mesh(this.geometry, this.material);
    m.renderOrder = -10; m.frustumCulled = false;
    return m;
  }
  // t: render.js TIMES preset
  set(t, dir) {
    const u = this.uniforms;
    u.hor.value.setRGB(...t.hor); u.zen.value.setRGB(...t.zen); u.below.value.setRGB(...t.below); u.glow.value.setRGB(...t.glow);
    u.sunCol.value.setHex(t.sunCol); u.sunDir.value.copy(dir);
    u.skyP.value.x = t.glowK; u.skyP.value.z = t.disc ?? 0;
    u.cirrus.value.x = t.cirrus ?? 0;
    // the ground as the reflections see it below the horizon: darker than the sky, a mix of sea and land
    u.groundCol.value.setHex(t.ground).lerp(new THREE.Color(t.sea), 0.5).multiplyScalar(0.8);
    FOG.sun.x = dir.x; FOG.sun.y = dir.y; FOG.sun.z = dir.z; FOG.sun.w = t.glowK;
    FOG.glow.x = t.glow[0]; FOG.glow.y = t.glow[1]; FOG.glow.z = t.glow[2];
    FOG.glow.w = 1 / (t.haze || 3200);                  // the haze's scale height (weather.js makes it deeper)
  }
  setCirrusQuality(on) {
    const want = on ? 1 : undefined;
    if (this.material.defines.CIRRUS !== want) {
      if (on) this.material.defines.CIRRUS = 1; else delete this.material.defines.CIRRUS;
      this.material.needsUpdate = true;
    }
  }
  update(camera, time) {
    this.uniforms.skyP.value.y = camera.position.z;
    this.uniforms.cirrus.value.y = time;
  }
}

// ------------------------------------------------------------------ reflections
// The sky (without the sun disc, the directional light already gives the highlight) rendered into a cube and
// prefiltered for rough and smooth surfaces.  Every material keeps the same texture: a later capture (another
// time of day) is copied into it.
const COPY_VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const COPY_FS = 'uniform sampler2D map; varying vec2 vUv; void main() { gl_FragColor = texture2D(map, vUv); }';
export class SkyEnvironment {
  constructor(renderer, sky) {
    this.renderer = renderer;
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.scene = new THREE.Scene();
    this.scene.add(sky.mesh());
    this.sky = sky;
    this.target = null;
  }
  capture() {
    const r = this.renderer, u = this.sky.uniforms, old = { alt: u.skyP.value.y, env: u.skyP.value.w };
    u.skyP.value.y = 0; u.skyP.value.w = 1;
    const prevTarget = r.getRenderTarget(), tm = r.toneMapping;
    const rt = this.pmrem.fromScene(this.scene, 0, 1, 3000);
    u.skyP.value.y = old.alt; u.skyP.value.w = old.env;
    if (!this.target) { this.target = rt; }
    else {                                               // copy into the texture the materials already use
      if (!this.copy) {
        this.copy = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { map: { value: null } },
          vertexShader: COPY_VS, fragmentShader: COPY_FS, depthTest: false, depthWrite: false }));
        this.copy.frustumCulled = false;
        this.copyScene = new THREE.Scene(); this.copyScene.add(this.copy);
        this.copyCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      }
      this.copy.material.uniforms.map.value = rt.texture;
      r.setRenderTarget(this.target);
      r.render(this.copyScene, this.copyCam);
      rt.dispose();
    }
    r.setRenderTarget(prevTarget); r.toneMapping = tm;
    return this.target.texture;
  }
}

// ------------------------------------------------------------------ clouds
// Billboard puffs lit like volumes: a sphere-ish normal from the quad, the sun's side bright, the base and the
// inside darker and tinted by the sky, a bright rim when the sun is behind them (silver lining), and they fade
// out as the camera flies into them instead of showing a flat quad.
export const CLOUD = {
  sunView: { value: new THREE.Vector3(0, 0, 1) },     // sun direction in view space (per frame)
  sunWorld: { value: new THREE.Vector3(0, 0, 1) },
  sunCol: { value: new THREE.Color(1, 1, 1) },
  ambient: { value: new THREE.Color(0.7, 0.75, 0.82) },
  base: { value: new THREE.Vector2(2500, 3400) },     // cloud base and top heights (m)
  cam: { value: new THREE.Vector3() },                 // camera position (cameraPosition is not set for Basic)
  // lightning inside a cloud (weather.js): where (xyz) and how bright (w), and how far the glow reaches
  flash: { value: new THREE.Vector4(0, 0, 0, 0) },
  flashR: { value: 1000 },
};
export function litCloudMaterial(tex, opacity) {
  const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity, depthWrite: false });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { cSunV: CLOUD.sunView, cSunW: CLOUD.sunWorld, cSunCol: CLOUD.sunCol, cAmb: CLOUD.ambient, cBase: CLOUD.base, cCam: CLOUD.cam,
      cFlash: CLOUD.flash, cFlashR: CLOUD.flashR });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      uniform vec3 cCam; uniform vec4 cFlash; uniform float cFlashR;
      varying vec2 vQ; varying float vZ; varying vec3 vV; varying float vNear; varying float vFlash;`)
      .replace('#include <project_vertex>', `
      vec4 cW = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      vec4 mvPosition = viewMatrix * cW;
      float sz = length(vec3(instanceMatrix[0]));
      mvPosition.xy += position.xy * sz;
      gl_Position = projectionMatrix * mvPosition;
      vQ = position.xy * 2.0;
      vZ = cW.z + (vec4(position.xy * sz, 0.0, 0.0) * viewMatrix).z;
      vV = normalize(cW.xyz - cCam);
      vNear = smoothstep(0.2 * sz, 0.85 * sz, -mvPosition.z);
      vFlash = cFlash.w * (1.0 - smoothstep(0.25 * cFlashR, cFlashR, distance(cW.xyz, cFlash.xyz)));`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform vec3 cSunV; uniform vec3 cSunW; uniform vec3 cSunCol; uniform vec3 cAmb; uniform vec2 cBase;
      varying vec2 vQ; varying float vZ; varying vec3 vV; varying float vNear; varying float vFlash;`)
      .replace('#include <map_fragment>', `
      vec4 cTex = texture2D(map, vUv);
      diffuseColor.a *= cTex.a;`)
      .replace('#include <output_fragment>', `
      float r2 = min(dot(vQ, vQ), 1.0);
      vec3 n = vec3(vQ, sqrt(1.0 - r2) + 0.25);
      n = normalize(n);
      float self = cTex.r;                                  // the puff texture: how little of it lies above
      float diff = clamp(dot(n, cSunV) * 0.55 + 0.45, 0.0, 1.0) * mix(0.55, 1.0, self);
      float h = smoothstep(cBase.x, cBase.y, vZ);
      vec3 amb = cAmb * mix(0.58, 0.95, h);
      float behind = pow(max(dot(vV, cSunW), 0.0), 10.0);
      float rim = behind * (1.0 - diffuseColor.a) * 1.6;
      vec3 lit = diffuseColor.rgb;                          // the cloud colour of the time of day
      vec3 col = lit * (amb * 0.62 + cSunCol * (diff * 0.58 + rim));
      col += vec3(0.62, 0.66, 0.8) * vFlash * mix(0.55, 1.0, self);   // lightning inside the cloud (not on the screen)
      gl_FragColor = vec4(col, diffuseColor.a * vNear);`);
  };
  m.customProgramCacheKey = () => 'lit-cloud';
  return m;
}
