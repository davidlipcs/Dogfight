// Three.js scene: aircraft, terrain, sky, clouds, airfield, particles, tracers.
import { THREE, V, add, mul, xform, b64ToArray, DEG, clamp, rng, copy } from './util.js';
import { RUNWAY_LENGTH, RUNWAY_WIDTH, TAXIWAY_OFFSET, TAXIWAY_WIDTH, APRON } from './terrain.js';
import { buildProc, procInfo, DESIGNS } from './proc.js';
import { GoogleTiles } from './gtiles.js';
import { patterned } from './skinart.js';
import { bakeJetFrame, applyScheme, DETAIL_GREY } from './jetpaint.js';
import { buildPilot } from './pilotmodel.js';
import { Effects, FRAME } from './fx.js';
import { splitAircraft, groupOf, Wrecks, Parachute, along } from './wreck.js';
import { CREW, partCentre, layoutOf } from './damage.js';
import { addHole, clearHoles, tearOff, mendAll, updateCut, splitOf, PIECES } from './damagefx.js';
import { Sky, SkyEnvironment, FOG, CLOUD, cloudPuffMaterial, cloudPuffAtlas } from './atmo.js';
import { VolumeClouds, CLOUD_SHADOW } from './vclouds.js';
import { Post } from './post.js';
import { Landmarks } from './landmarks.js';
import { GroundView, storeModel, STORE_MODELS } from './groundmodels.js';
import { buildDeck } from './flightdeck.js';
import { WeatherFx, weatherTime, visibility, WEATHER } from './weather.js';
import { decalCanvas, DECAL_ASPECT } from './paint.js';

export const SUN_DIR = new THREE.Vector3(-0.45, 0.55, 0.70).normalize();
const HORIZON = new THREE.Color(0.72, 0.81, 0.90);
// time of day presets: sun (or moon) direction and light, sky gradient, fog, sea, clouds, reflections
const TIMES = {
  day: { sun: [-0.45, 0.55, 0.70], sunCol: 0xfff4e0, sunI: 2.2, sky: 0xbcd2f0, ground: 0x4a5236, hemiI: 0.95,
    hor: [0.72, 0.81, 0.90], zen: [0.19, 0.38, 0.72], below: [0.62, 0.70, 0.76], glow: [1, 0.95, 0.85], glowK: 0.22,
    fog: 1.9e-5, sea: 0x2b5674, cloud: 0xffffff, sprite: 0xfff2cc, spriteS: 120, exposure: 1.0, stars: false, disc: 14, cirrus: 0.55,
    env: ['#3a66b8', '#c9daf0', '#e8eef5', '#5a6a4a', '#2c3424'] },
  sunset: { sun: [-0.82, 0.52, 0.11], sunCol: 0xffa465, sunI: 2.4, sky: 0x9c8fb8, ground: 0x3d3326, hemiI: 0.72,
    hor: [0.98, 0.66, 0.42], zen: [0.20, 0.26, 0.50], below: [0.52, 0.44, 0.42], glow: [1, 0.55, 0.22], glowK: 0.95,
    fog: 2.3e-5, sea: 0x2d3d57, cloud: 0xffcfae, sprite: 0xffb070, spriteS: 170, exposure: 1.05, stars: false, disc: 9, cirrus: 0.7,
    env: ['#33407a', '#e9a77a', '#ffd2a0', '#4a3c2c', '#211a14'] },
  overcast: { sun: [-0.3, 0.4, 0.86], sunCol: 0xdfe5ea, sunI: 0.95, sky: 0xc7ced5, ground: 0x575c50, hemiI: 1.45,
    hor: [0.70, 0.73, 0.76], zen: [0.50, 0.55, 0.60], below: [0.62, 0.65, 0.67], glow: [1, 1, 1], glowK: 0.04,
    fog: 4.2e-5, sea: 0x3c505c, cloud: 0xc3c8cd, sprite: null, spriteS: 0, exposure: 1.0, stars: false, disc: 0, cirrus: 0,
    env: ['#7d8791', '#b8bfc6', '#c9cfd4', '#555a50', '#2e322c'] },
  night: { sun: [0.35, -0.55, 0.62], sunCol: 0x9fb4ff, sunI: 0.32, sky: 0x2a3550, ground: 0x0e1014, hemiI: 0.3,
    hor: [0.07, 0.10, 0.17], zen: [0.01, 0.015, 0.05], below: [0.035, 0.045, 0.06], glow: [0.55, 0.65, 1], glowK: 0.12,
    fog: 2.0e-5, sea: 0x0a1424, cloud: 0x343c4a, sprite: 0xe4ebff, spriteS: 45, exposure: 0.95, stars: true, disc: 2.5, cirrus: 0.25,
    env: ['#05070f', '#141c30', '#202a40', '#0b0d10', '#040506'] },
};

// ------------------------------------------------------------------ geometry
function geom(g) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(b64ToArray(g.pos, Float32Array), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(b64ToArray(g.nrm, Float32Array), 3));
  if (g.uv) geo.setAttribute('uv', new THREE.BufferAttribute(b64ToArray(g.uv, Float32Array), 2));
  if (g.col) {
    // the vertex colours were picked for Panda3D's non gamma-correct pipeline: convert sRGB -> linear
    const col = b64ToArray(g.col, Float32Array);
    for (let i = 0; i < col.length; i++) if (i % 4 !== 3) col[i] = Math.pow(col[i], 2.2);
    geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  }
  geo.setIndex(new THREE.BufferAttribute(b64ToArray(g.idx, Uint32Array), 1));
  geo.computeBoundingSphere();
  return geo;
}

function softTexture(size = 64, power = 1.6) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  const h = (size - 1) / 2;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const d = Math.hypot(x - h, y - h) / h;
    const a = Math.pow(Math.max(0, 1 - d), power);
    const i = (y * size + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = Math.round(a * 255);
  }
  g.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(c);
}

// tileable water normals: a sum of waves whose frequencies are whole numbers per tile
function waterNormals(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d'), img = g.createImageData(size, size), r = rng(21);
  const waves = Array.from({ length: 14 }, () => ({ kx: Math.round(r.uniform(-9, 9)) || 1, ky: Math.round(r.uniform(-9, 9)), a: r.uniform(0.3, 1), p: r.uniform(0, 6.3) }));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let dx = 0, dy = 0;
    for (const w of waves) {
      const ph = 2 * Math.PI * (w.kx * x + w.ky * y) / size + w.p, k = Math.cos(ph) * w.a / Math.hypot(w.kx, w.ky);
      dx += k * w.kx; dy += k * w.ky;
    }
    const n = new THREE.Vector3(-dx * 0.08, -dy * 0.08, 1).normalize(), i = (y * size + x) * 4;
    img.data[i] = (n.x * 0.5 + 0.5) * 255; img.data[i + 1] = (n.y * 0.5 + 0.5) * 255; img.data[i + 2] = (n.z * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
// ground detail: grey noise around 1.0 multiplied into the terrain colour at two scales (world position based)
function detailTexture(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d'), img = g.createImageData(size, size), r = rng(33);
  const lat = new Float32Array(size * size).map(() => r());
  const at = (x, y) => lat[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let v = 0;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) v += at(x + ox, y + oy);
    v = v / 9 * 0.6 + at(x, y) * 0.4;
    const i = (y * size + x) * 4, k = 128 + (v - 0.5) * 120;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = k; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
// (and the clouds' shadows: the cloud map of vclouds.js looked up where the sun's ray from this point meets the
// clouds; only the sunlight is taken away, the sky's light stays)
function addGroundDetail(mat, tex) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.detailMap = { value: tex };
    Object.assign(sh.uniforms, CLOUD_SHADOW);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGround;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvGround = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D detailMap;\nvarying vec3 vGround;\nuniform sampler2D cMap; uniform vec4 cMapP; uniform vec3 cSun; uniform float cK;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        if (cK > 0.0) {
          vec3 cq = vGround + cSun * ((cMapP.w + 500.0 - vGround.z) / max(cSun.z, 0.08));
          cq.xy += (vec2(texture2D(detailMap, vGround.xy / 23000.0).r, texture2D(detailMap, vGround.yx / 21000.0 + 0.37).r) - 0.5) * 420.0;   // (ragged, not round)
          float cs = smoothstep(0.0, 0.16, texture2D(cMap, (cq.xy - cMapP.xy) * cMapP.z).b);   // (soft over ~800 m)
          reflectedLight.directDiffuse *= 1.0 - cs * cK;
        }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float dd = length(vGround - fogCam);
        float d1 = texture2D(detailMap, vGround.xy / 37.0).r, d2 = texture2D(detailMap, vGround.xy / 410.0).r;
        float fadeNear = 1.0 - smoothstep(1500.0, 6000.0, dd);
        diffuseColor.rgb *= mix(1.0, (0.55 + 0.9 * d1), 0.55 * fadeNear) * (0.75 + 0.5 * d2);`);
  };
  mat.customProgramCacheKey = () => 'ground-detail';
}

// ------------------------------------------------------------------- models
// The aircraft seen from outside are the Blender models (tools/blender/build_f16.py, build_fa18.py ->
// assets/f16.glb, fa18.glb).  The Super Hornet's cockpit is part of its model (with the four displays as
// screen_* objects); the F-16 pilot's own view still uses the older model built from code (assets/f16.json)
// with its detailed instrument panel.
// how each canopy opens (real jets): the hinge (rear: it tilts up; front: F-35, Gripen; right: it swings over to
// the right side - Rafale, T-45, T-6), how far (degrees), and where its fixed windscreen ends (model y, m; none:
// the windscreen is part of the canopy and goes up with it)
const CANOPY = {
  f16: ['rear', 35], f22: ['rear', 38], f35: ['front', 35], gripen: ['front', 45],
  f15: ['rear', 40, 5.98], f15a: ['rear', 40, 5.98], fa18: ['rear', 35, 4.68], mig29: ['rear', 40, 5.28],
  mig31: ['rear', 35, 6.68], su35: ['rear', 40, 4.23], su57: ['rear', 35, 6.88], j20: ['rear', 35, 6.08],
  typhoon: ['rear', 35, 5.03], t38: ['rear', 32, 3.53], rafale: ['right', 70, 4.33], t45: ['right', 80, 3.18],
  t6: ['right', 80, 2.08],
};
// a geometry's triangles in two (sharing its vertices): those for which keep(centre z) holds, and the rest
function splitTriangles(geo, keep) {
  const pos = geo.attributes.position.array, idx = geo.index ? geo.index.array : [...Array(pos.length / 3).keys()];
  const a = [], b = [];
  for (let t = 0; t < idx.length; t += 3) {
    const z = (pos[idx[t] * 3 + 2] + pos[idx[t + 1] * 3 + 2] + pos[idx[t + 2] * 3 + 2]) / 3;
    (keep(z) ? a : b).push(idx[t], idx[t + 1], idx[t + 2]);
  }
  const make = (list) => {
    const g = new THREE.BufferGeometry();
    for (const [k, v] of Object.entries(geo.attributes)) g.setAttribute(k, v);
    g.setIndex(list); g.computeBoundingBox(); g.computeBoundingSphere();
    return g;
  };
  return [make(a), make(b)];
}
const MOVING = ['lef_L', 'lef_R', 'flap_L', 'flap_R', 'ail_L', 'ail_R', 'stab_L', 'stab_R', 'rudder', 'rudder_L', 'rudder_R',
  'sb_up_L', 'sb_up_R', 'sb_lo_L', 'sb_lo_R', 'vec_L', 'vec_R', 'sb_dorsal', 'canard_L', 'canard_R'];
const ROT = new THREE.Quaternion(), V3 = new THREE.Vector3();
const VAPOR_STEP = { f16: [0.27, -1.0, -0.03], fa18: [0.45, -1.4, -0.05] };   // second LEX / strake vapour point
const LEGACY_SCREENS = ['mfd_l', 'mfd_r', 'ded', 'rwr'];                   // the quads of f16.json's screens, in order
// each engine's afterburner: exit radius (m), length at full burner (in exit radii), the flame's and its core's
// colours, the shock diamonds in it, its cross-section (sx / sz: the F-22's flat two-dimensional nozzles)
const FLAME = {
  f16: { r: 0.46, len: 9, col: 0xff8a3c, core: 0xfff0c8, diamonds: 5 },
  fa18: { r: 0.40, len: 9, col: 0xff8a3c, core: 0xfff0c8, diamonds: 5 },
  f15: { r: 0.48, len: 9, col: 0xff8a3c, core: 0xfff0c8, diamonds: 5 },
  f15a: { r: 0.52, len: 9, col: 0xff9a4c, core: 0xfff4d8, diamonds: 5 },
  f22: { r: 0.42, len: 8, col: 0xffa050, core: 0xfff4d8, diamonds: 4, sx: 1.5, sz: 0.45 },
  f35: { r: 0.56, len: 9, col: 0xff7a50, core: 0xfff0e0, diamonds: 6 },
  su35: { r: 0.52, len: 11, col: 0xff7a2a, core: 0xffe8b0, diamonds: 6 },
  su57: { r: 0.50, len: 10, col: 0xff8030, core: 0xffecc0, diamonds: 6 },
  mig29: { r: 0.45, len: 10, col: 0xff7a2a, core: 0xffe8b0, diamonds: 5 },
  mig31: { r: 0.62, len: 11, col: 0xff6a20, core: 0xffe0a0, diamonds: 6 },
  gripen: { r: 0.42, len: 9, col: 0xff8a3c, core: 0xfff0c8, diamonds: 5 },
  typhoon: { r: 0.42, len: 9, col: 0xff9040, core: 0xfff2d0, diamonds: 5 },
  rafale: { r: 0.38, len: 9, col: 0xff9040, core: 0xfff2d0, diamonds: 5 },
  j20: { r: 0.48, len: 10, col: 0xff8030, core: 0xffecc0, diamonds: 5 },
};
const PAINT_TONE = 0.58;          // the aircraft paint's brightness under the game's light (Models.material)
const MISSILE_MODELS = { 'AIM-9M': 'aim9m', 'AIM-120A': 'aim120c', 'R-73': 'r73', 'R-77': 'r77', 'R-27R': 'r27r', 'R-33': 'r33',
  'IRIS-T': 'asraam', 'ASRAAM': 'asraam', 'MICA IR': 'micair', 'MICA EM': 'micaem', 'Meteor': 'meteor', 'PL-10': 'pl10', 'PL-15': 'pl15' };
// any other name: a short-range (heat) missile looks like the AIM-9, a long-range one like the AMRAAM
const missileModel = (key) => MISSILE_MODELS[key] || (/9|73|IR|10|ASRAAM/i.test(key || '') ? 'aim9m' : 'aim120c');
const FOLD = new THREE.Quaternion(), X_AXIS = new THREE.Vector3(1, 0, 0);
const COCKPIT_STATIONS = {      // where the missiles hang on the cockpit view model
  1: [-4.88, -0.55, 0.10], 2: [-3.75, -0.95, -0.38], 3: [-2.60, -0.55, -0.45],
  7: [2.60, -0.55, -0.45], 8: [3.75, -0.95, -0.38], 9: [4.88, -0.55, 0.10],
};

export class Models {
  constructor(data, textures, glb, specs) {
    this.data = data;
    this.tex = textures;
    this.geo = {
      skin: geom(data.skin), plain: geom(data.plain), glass: geom(data.glass), lights: geom(data.lights),
      cockpit: geom(data.cockpit), screens: geom(data.screens), missiles: { 'AIM-9M': geom(data.missiles['AIM-9M']), 'AIM-120A': geom(data.missiles['AIM-120A']) },
    };
    this.parts = data.parts.map((p) => ({ ...p, geo: geom(p.geom) }));
    this.env = this.makeEnv();
    this.mat = {
      plain: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.2, roughness: 0.6 }),
      // front faces only: from inside the cockpit the canopy does not fog the view
      glass: new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, metalness: 0.9, roughness: 0.05,
        envMap: this.env, envMapIntensity: 1.2, side: THREE.FrontSide, depthWrite: false }),
      lights: new THREE.MeshBasicMaterial({ vertexColors: true }),
      missile: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.3, roughness: 0.45 }),
    };
    this.skin = {};
    for (const name of ['viper', 'aggressor']) {
      const t = textures[name];
      t.anisotropy = 8; t.encoding = THREE.sRGBEncoding;
      this.skin[name] = new THREE.MeshStandardMaterial({ map: t, color: 0xe0e0e0, metalness: 0.12, roughness: 0.62, envMap: this.env, envMapIntensity: 0.35 });
    }
    const ct = textures.cockpit;
    ct.anisotropy = 8; ct.encoding = THREE.sRGBEncoding;
    this.mat.cockpit = new THREE.MeshStandardMaterial({ map: ct, metalness: 0.1, roughness: 0.75 });
    this.mat.screens = new THREE.MeshBasicMaterial({ map: ct });
    this.eye = data.eye;
    this.flameGeo = new THREE.ConeGeometry(0.46, 1, 18, 1, true).rotateX(Math.PI).translate(0, -0.5, 0);
    this.flameCoreGeo = new THREE.ConeGeometry(0.28, 0.55, 14, 1, true).rotateX(Math.PI).translate(0, -0.275, 0);
    this.flameMat = new THREE.MeshBasicMaterial({ color: 0xff8a3c, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.flameCoreMat = new THREE.MeshBasicMaterial({ color: 0xfff0c8, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    // the shock diamonds: small bright lenses along the flame
    this.diamondGeo = new THREE.SphereGeometry(1, 12, 8);
    this.diamondMat = new THREE.MeshBasicMaterial({ color: 0xfff3d6, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false });
    this.flameMats = new Map();
    this.glb = glb;
    this.glbMat = {};
    for (const [key, g] of Object.entries(glb)) this.glbMat[key] = g.materials.map((m) => this.material(m));
    this.types = {};
    for (const spec of Object.values(specs)) if (!this.types[spec.model]) this.types[spec.model] = this.glb[spec.model] ? this.typeInfo(spec) : procInfo(spec);   // first spec per model
    // the crew seats for the damage model (damage.js: a round through the cockpit hits the pilot)
    for (const [m, t] of Object.entries(this.types)) if (t && t.eye && t.cockpit !== 'deck') CREW[m] = { eye: [t.eye.x, t.eye.y, t.eye.z], rear: t.eyeRear ? [t.eyeRear.x, t.eyeRear.y, t.eyeRear.z] : null };
    this.skinCache = {};
    this.decalCache = {}; this.decalMats = {};      // paint.js decals: where they sit on each model, their pictures
  }
  // Reference points of a Blender model in the aircraft frame (+Y forward, +Z up) and the effects hung on
  // them.  The flight model's origin sits spec.gearHeight above the ground; the model is shifted down so its
  // wheels touch the ground there.
  typeInfo(spec) {
    const marks = this.glb[spec.model].root.children.filter((n) => !n.prims.length && !n.children.length);
    const modelZ = -(spec.gearHeight + marks.find((n) => n.name === 'ref_gear_main_R').position[1]);
    const ref = {};
    for (const n of marks) ref[n.name] = V(n.position[0], -n.position[2], n.position[1] + modelZ);
    const pick = (re) => Object.keys(ref).filter((k) => re.test(k)).sort().map((k) => ref[k]);
    const nozzles = pick(/^ref_nozzle/);
    const step = VAPOR_STEP[spec.model] || VAPOR_STEP.f16;
    const vL = ref.ref_vapor_L, vR = ref.ref_vapor_R;
    const nav = [[ref.ref_nav_L, 0xff2a1a], [ref.ref_nav_R, 0x33ff55], [ref.ref_tail, 0xfffff0]];
    if (ref.ref_intake_light_L) nav.push([ref.ref_intake_light_L, 0xff2a1a], [ref.ref_intake_light_R, 0x33ff55]);
    const legacy = false;          // (the F-16 used the old model built from code, assets/f16.json, for its cockpit; it has its own now)
    return {
      key: spec.model, spec, modelZ, ref, nozzles, nav, gearHeight: spec.gearHeight,
      flameScale: spec.engines > 1 ? 0.84 : 1, flame: FLAME[spec.model] || null,
      tail: nozzles.reduce((a, n) => add(a, mul(n, 1 / nozzles.length)), V()),
      wingtips: [ref.ref_wingtip_L, ref.ref_wingtip_R],
      vapor: [vL, vR, add(vL, V(-step[0], step[1], step[2])), add(vR, V(step[0], step[1], step[2]))],
      strobes: pick(/^ref_strobe/), gun: ref.ref_gun,
      // the pilot's eye: the old F-16 cockpit model has its own; the Hornet's is a point of its model
      cockpit: legacy ? 'legacy' : 'self', eye: legacy ? V(...this.data.eye) : ref.ref_eye,
      eyeRear: legacy ? null : ref.ref_eye_rear || null,              // the back seat of a two seater
      // the middle of the displays (N) and the field of view that fits them
      panel: legacy ? V(0, 3.28, 0.63) : ref.ref_panel || { f22: V(0, 4.98, 0.82 + modelZ), f15: V(0, 5.42, 1.13 + modelZ), f15a: V(0, 5.42, 1.13 + modelZ) }[spec.model] || V(0, 5.37, 1.0 + modelZ),
      panelFov: legacy ? 30 : { f22: 42, f15: 38, f15a: 38 }[spec.model] || 40,
    };
  }
  flameMaterials(fp) {
    const key = `${fp.col}/${fp.core}`;
    if (!this.flameMats.has(key)) {
      // the outer flame tints what is behind it (against a bright sky an additive flame would only turn it white),
      // the core glows on top of it
      const outer = this.flameMat.clone(), core = this.flameCoreMat.clone();
      outer.color.setHex(fp.col); core.color.setHex(fp.core);
      outer.blending = THREE.NormalBlending; outer.opacity = 0.5;
      this.flameMats.set(key, [outer, core]);
    }
    return this.flameMats.get(key);
  }
  // glTF material -> three.js: painted skin (textures), glass, lamps (unlit) or vertex coloured details
  material(m) {
    const def = m.def, pbr = def.pbrMetallicRoughness || {}, base = pbr.baseColorFactor || [1, 1, 1, 1];
    if (def.emissiveFactor) {
      const e = def.emissiveFactor;
      return new THREE.MeshBasicMaterial({ color: new THREE.Color(...[0, 1, 2].map((k) => Math.min(1, e[k] + 0.5 * base[k]))) });
    }
    const common = { metalness: pbr.metallicFactor ?? 1, roughness: pbr.roughnessFactor ?? 1, envMap: this.env };
    if (def.alphaMode === 'BLEND') {
      return new THREE.MeshStandardMaterial({ ...common, color: new THREE.Color(base[0], base[1], base[2]), opacity: base[3], transparent: true,
        envMapIntensity: 1.2, side: THREE.FrontSide, depthWrite: false });
    }
    if (m.map) {
      // the paint a little darker than its texture: under the game's strong sun the light greys otherwise run into
      // the tone curve's shoulder and two-tone schemes wash out to white
      const mat = new THREE.MeshStandardMaterial({ ...common, map: m.map, normalMap: m.normalMap, roughnessMap: m.ormMap, metalnessMap: m.ormMap,
        envMapIntensity: 0.25, color: new THREE.Color(PAINT_TONE, PAINT_TONE, PAINT_TONE) });
      mat.normalScale.set(1, -1);                       // glTF UVs run top-down
      return mat;
    }
    return new THREE.MeshStandardMaterial({ ...common, vertexColors: true, envMapIntensity: common.metalness > 0.5 ? 0.9 : 0.3 });
  }
  // A copy of a .glb scene (geometry and materials are shared).  Moving parts are registered in `parts`:
  // each one hangs on its hinge and turns about its local X axis.  Gear legs and doors (extras.retract /
  // extras.door = degrees about local X that fold them away) go to `gear`.
  // F-22 internal carriage (in `bays`): doors (extras.bay = degrees that close them, extras.group), launchers
  // rack_N (extras.rack = degrees that swing them down, or slide_x/y/z = metres they slide out) and the
  // missiles' places store_N.
  // a paint scheme (hangar.js SKINS) on the painted (textured) materials of a model; glass, lamps and details stay
  skinMats(key, skin) {
    if (!skin || skin.id === 'factory' || (skin.jets && !skin.jets.includes(key))) return this.glbMat[key];     // a real livery only on its own jets
    const ck = `${key}:${skin.id}`;
    if (this.skinCache[ck]) return this.skinCache[ck];
    if (skin.scheme) this.jetFrame(key);
    return (this.skinCache[ck] = this.glbMat[key].map((m) => {
      if (!m.map || m.transparent) return m;
      const c = m.clone();
      c.color.setHex(skin.color); c.emissive.setHex(skin.emissive);
      if (skin.scheme && m.map.image) {               // a camouflage on the airframe (jetpaint.js) over the factory detail in grey
        try {
          c.map = this.detailMap(m);
          applyScheme(c, skin.scheme);
        } catch (e) { /* a texture that cannot be drawn keeps the plain tint */ }
      } else if ((skin.pattern || skin.repaint != null) && m.map && m.map.image) {   // pattern / new colour over the factory paint texture (skinart.js)
        try {
          const t = new THREE.CanvasTexture(patterned(m.map.image, skin));
          t.userData.own = true;
          t.flipY = m.map.flipY; t.wrapS = m.map.wrapS; t.wrapT = m.map.wrapT; t.anisotropy = m.map.anisotropy;
          if ('colorSpace' in m.map) t.colorSpace = m.map.colorSpace; else t.encoding = m.map.encoding;
          c.map = t;
        } catch (e) { /* a texture that cannot be drawn keeps the plain tint */ }
      }
      if (skin.metal !== null) { c.metalness = skin.metal; c.metalnessMap = null; c.envMapIntensity = 0.35 + skin.metal; }
      if (skin.rough !== null) { c.roughness = skin.rough; c.roughnessMap = null; }
      return c;
    }));
  }
  // the factory texture's detail (panel lines, rivets, stains) on an even grey, for the camouflages of jetpaint.js;
  // one per paint texture, whatever the colours (so a new colour in the paint editor needs no repainting)
  detailMap(m) {
    const dm = this.detailMaps || (this.detailMaps = new Map());
    if (!dm.has(m)) {
      const t = new THREE.CanvasTexture(patterned(m.map.image, { repaint: DETAIL_GREY, pattern: null }));
      t.flipY = m.map.flipY; t.wrapS = m.map.wrapS; t.wrapT = m.map.wrapT; t.anisotropy = m.map.anisotropy;
      if ('colorSpace' in m.map) t.colorSpace = m.map.colorSpace; else t.encoding = m.map.encoding;
      dm.set(m, t);
    }
    return dm.get(m);
  }
  // each painted vertex's place on the jet at rest (jetpaint.js), once per model; the canopy's split copies
  // (setupCanopy) made before get it too
  jetFrame(key) {
    const g = this.glb[key];
    if (!g || g.jetFrame) return;
    const mats = this.glbMat[key];
    bakeJetFrame(g.root, (p) => mats[p.material] && mats[p.material].map && !mats[p.material].transparent);
    g.jetFrame = true;
    if (this.canopyGeo) for (const [geo, pair] of this.canopyGeo) for (const half of [].concat(pair)) {
      if (!half || !half.attributes || !geo.attributes.jetPos || half.attributes.jetPos) continue;
      half.setAttribute('jetPos', geo.attributes.jetPos); half.setAttribute('jetNrm', geo.attributes.jetNrm);
    }
  }
  instance(key, parts, gear, bays, skin = null) {
    const mats = this.skinMats(key, skin);
    const roll = { wheels: [], oleos: [], T: 0 };
    const build = (n) => {
      const o = new THREE.Object3D();
      o.name = n.name; o.position.fromArray(n.position); o.quaternion.fromArray(n.quaternion); o.scale.fromArray(n.scale);
      // wheels spin about their local X (the axle); shock absorbers slide along theirs (up the leg) and the
      // nose one also turns about it to steer
      if (n.extras.wheel_r !== undefined) roll.wheels.push({ o, rest: o.quaternion.clone(), r: n.extras.wheel_r });
      if (n.extras.travel !== undefined) {
        roll.oleos.push({ o, rest: o.quaternion.clone(), restPos: o.position.clone(), travel: n.extras.travel,
          dir: new THREE.Vector3(1, 0, 0).applyQuaternion(o.quaternion), nose: /^gear_nose/.test(n.name) });
        if (!/^gear_nose/.test(n.name)) roll.T = Math.max(roll.T, n.extras.travel);
      }
      const fold = n.extras.retract ?? n.extras.door;
      if (gear && fold !== undefined) gear.push({ o, rest: o.quaternion.clone(), angle: fold * DEG, door: n.extras.door !== undefined });
      if (bays && n.extras.bay !== undefined) bays.doors.push({ o, rest: o.quaternion.clone(), angle: n.extras.bay * DEG, group: n.extras.group });
      if (bays && /^rack_/.test(n.name)) {
        bays.racks[Number(n.name.slice(5))] = { o, rest: o.quaternion.clone(), restPos: o.position.clone(), angle: (n.extras.rack || 0) * DEG,
          // glTF frame: x right, y up, z backwards
          slide: n.extras.slide_x !== undefined ? new THREE.Vector3(n.extras.slide_x, n.extras.slide_z, -n.extras.slide_y) : null };
      }
      if (bays && /^store_/.test(n.name)) bays.stores[Number(n.name.slice(6))] = new THREE.Vector3().fromArray(n.position);
      if (n.prims.length) {
        const surf = new THREE.Group();
        for (const p of n.prims) {
          const mesh = new THREE.Mesh(p.geometry, mats[p.material]);
          if (!mats[p.material].transparent) { mesh.castShadow = true; mesh.receiveShadow = true; }
          if (mats[p.material].transparent) mesh.renderOrder = 2;
          surf.add(mesh);
        }
        o.add(surf);
        if (parts && MOVING.includes(n.name)) parts[n.name] = { surf, sign: 1, angle: 0 };
      }
      for (const c of n.children) o.add(build(c));
      if (n.name === 'prop') propNode = o;
      return o;
    };
    let propNode = null;
    const model = build(this.glb[key].root);
    if (propNode) { model.userData.prop = propNode; propNode.userData.glb = true; }
    if (roll.wheels.length) model.userData.roll = roll;
    model.rotation.x = Math.PI / 2;                     // glTF: +Y up, -Z forward; the game: +Z up, +Y forward
    return model;
  }
  makeEnv() {
    // tiny painted sky for reflections until the scene makes the real one (SceneView -> useEnv)
    const c = this.envCanvas = document.createElement('canvas');
    c.width = 256; c.height = 128;
    const t = new THREE.CanvasTexture(c);
    t.mapping = THREE.EquirectangularReflectionMapping;
    this.envTex = t;
    this.paintEnv(TIMES.day.env, true);
    return t;
  }
  // the real sky's reflection (atmo.js SkyEnvironment) instead of the painted one: the materials made so far
  // switch to it, later ones take it from this.env
  useEnv(tex) {
    const old = this.env;
    this.env = tex;
    const mats = [this.mat.glass, ...Object.values(this.skin)];
    for (const m of mats) if (m.envMap === old) { m.envMap = tex; m.needsUpdate = true; }
  }
  paintEnv(cols, sun) {
    const g = this.envCanvas.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 0, 128);
    grd.addColorStop(0, cols[0]); grd.addColorStop(0.47, cols[1]); grd.addColorStop(0.5, cols[2]);
    grd.addColorStop(0.53, cols[3]); grd.addColorStop(1, cols[4]);
    g.fillStyle = grd; g.fillRect(0, 0, 256, 128);
    if (sun) {
      const s = g.createRadialGradient(150, 30, 0, 150, 30, 18);
      s.addColorStop(0, 'rgba(255,255,240,1)'); s.addColorStop(1, 'rgba(255,255,240,0)');
      g.fillStyle = s; g.fillRect(120, 0, 60, 60);
    }
    if (this.envTex) this.envTex.needsUpdate = true;
  }
  aircraft(key = 'f16', skin = null) {
    if (!this.glb[key] && DESIGNS[key]) {                 // built in code (proc.js)
      const root = new THREE.Group(), { model, parts, gear } = buildProc(key, this.env, skin);
      root.add(model);
      Object.assign(root.userData, { model, parts, gear, gearPos: 1, bays: { doors: [], racks: {}, stores: {} } });
      if (skin && skin.decals) this.addDecals(root, key, skin.decals);
      return root;
    }
    const root = new THREE.Group(), parts = {}, gear = [], bays = { doors: [], racks: {}, stores: {} };
    const model = this.instance(key, parts, gear, bays, skin);
    // the bay doors are drawn open: shut them (a parked jet, the hangar; setBays opens them for a launch)
    for (const d of bays.doors) d.o.quaternion.copy(d.rest).multiply(ROT.setFromAxisAngle(X_AXIS, d.angle));
    root.userData.bays = bays;
    model.position.z = this.types[key].modelZ;
    root.userData.model = model;
    root.add(model);
    root.userData.parts = parts;
    root.userData.gear = gear;
    root.userData.gearPos = 1;
    this.setupCanopy(root, key);
    if (skin && skin.decals) this.addDecals(root, key, skin.decals);
    return root;
  }
  // ---- decals (paint.js): the number on the nose, an emblem and two letters on the fin.  Where they go is found
  // once per model by casting rays at it (TriCast); each decal is a small grid laid onto the surface, hung on the
  // part it sits on (a rudder takes its decal with it, a torn-off fin too)
  paintedMeshes(root) {
    const out = [];
    root.traverse((o) => { if (o.isMesh && o.material && !o.material.transparent && o.visible && !o.userData.decal) out.push(o); });
    return out;
  }
  addDecals(root, key, dec) {
    if (this.decalCache[key] === undefined) {
      try { this.decalCache[key] = decalLayout(root, this.paintedMeshes(root)); } catch (e) { console.warn('decals', e); this.decalCache[key] = null; }
    }
    const L = this.decalCache[key];
    if (!L) return;
    const meshes = this.paintedMeshes(root);
    for (const s of L) {
      const val = s.kind === 'num' ? dec.num : s.kind === 'code' ? dec.code : dec.emblem;
      const host = meshes[s.mesh];
      if (!val || val === 'none' || !host) continue;
      const mk = `${s.kind}:${val}:${dec.dc}`;
      const mat = this.decalMats[mk] || (this.decalMats[mk] = (() => {
        const t = new THREE.CanvasTexture(decalCanvas(s.kind === 'emblem' ? val : 'text', val, dec.dc, s.kind === 'num' ? 3 : 2));
        t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
        return new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 0.55, metalness: 0,
          envMap: this.env, envMapIntensity: 0.5, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
      })());
      const m = new THREE.Mesh(s.geo, mat);
      m.receiveShadow = true; m.renderOrder = 1; m.userData.decal = true;
      host.add(m);
    }
  }
  // drops the own paints (paint.js) and decal pictures that nothing in these scenes shows any more, e.g. the ones
  // tried in the paint editor; each paint is a set of large canvases.  `keep`: skin ids to hold on to.
  trim(scenes, keep = []) {
    const used = new Set();
    for (const s of scenes) if (s) s.traverse((o) => { if (o.material) for (const m of [].concat(o.material)) used.add(m); });
    for (const [ck, mats] of Object.entries(this.skinCache)) {
      const [key, id] = ck.split(':'), base = this.glbMat[key] || [];
      const own = mats.filter((m) => !base.includes(m));
      if (!id.startsWith('paint-') || keep.includes(id) || own.some((m) => used.has(m))) continue;
      for (const m of own) { if (m.map && m.map.userData.own) m.map.dispose(); m.dispose(); }
      delete this.skinCache[ck];
    }
    for (const [k, m] of Object.entries(this.decalMats)) if (!used.has(m)) { m.map.dispose(); m.dispose(); delete this.decalMats[k]; }
  }
  // the canopy on a hinge: its moving part (and the frame's) under a pivot at the hinge line; the windscreen and its
  // arch stay where they are
  setupCanopy(root, key) {
    const cfg = CANOPY[key], model = root.userData.model;
    if (!cfg || !model) return;
    const [hinge, deg, wsEnd] = cfg, cache = this.canopyGeo || (this.canopyGeo = new Map());
    const moving = [], box = new THREE.Box3();
    for (const node of model.children) {
      if (node.name !== 'canopy' && node.name !== 'canopy_frame') continue;
      const surf = node.children[0];
      if (!surf) continue;
      for (const mesh of [...surf.children]) {
        if (!mesh.isMesh) continue;
        let pair = cache.get(mesh.geometry);
        // (glTF frame: z backwards - the windscreen is ahead of -wsEnd)
        if (!pair) { pair = wsEnd ? splitTriangles(mesh.geometry, (z) => z < -wsEnd) : [null, mesh.geometry]; cache.set(mesh.geometry, pair); }
        if (pair[0]) {
          const fixed = mesh.clone(); fixed.geometry = pair[0]; surf.add(fixed);
          mesh.geometry = pair[1];
        }
        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
        box.union(mesh.geometry.boundingBox);
        moving.push(mesh);
      }
    }
    if (!moving.length || box.isEmpty()) return;
    const pivot = new THREE.Object3D();
    pivot.name = 'canopy_hinge';
    if (hinge === 'rear') pivot.position.set(0, box.min.y - 0.02, box.max.z);
    else if (hinge === 'front') pivot.position.set(0, box.min.y - 0.02, box.min.z);
    else pivot.position.set(box.max.x, box.min.y, 0.5 * (box.min.z + box.max.z));
    model.add(pivot);
    for (const mesh of moving) { pivot.add(mesh); mesh.position.copy(pivot.position).negate(); }
    root.userData.canopy = { pivot, axis: hinge === 'right' ? new THREE.Vector3(0, 0, 1) : X_AXIS,
      angle: (hinge === 'rear' ? 1 : -1) * deg * DEG, open: -1, still: 0 };
  }
  // parked (on the ground, stopped, throttle back) the canopy opens; when the pilot opens the throttle it closes
  // again, slowly
  setCanopy(root, ac, dt) {
    const c = root.userData.canopy;
    if (!c) return;
    const parked = ac.alive && ac.onGround && ac.fm.vel.length() < 1 && (ac.controls.throttle || 0) <= 0.05;
    c.still = parked ? c.still + dt : 0;
    const want = parked && (c.still > 1.5 || c.open < 0) ? 1 : 0;
    if (c.open < 0) c.open = want;                                   // (a jet that starts parked starts open)
    const was = c.open;
    c.open = want > c.open ? Math.min(1, c.open + dt / 5) : Math.max(0, c.open - dt / 3);
    if (c.open === was && c.applied) return;
    c.applied = true;
    const e = c.open * c.open * (3 - 2 * c.open);
    c.pivot.quaternion.setFromAxisAngle(c.axis, c.angle * e);
  }
  // gearPos 1 = down and locked, 0 = up: the doors open first, the legs swing into their wells, and on the
  // way up the doors close behind them
  setGear(root, gearPos) {
    if (root.userData.gearPos === gearPos) return;
    root.userData.gearPos = gearPos;
    const legs = clamp((gearPos - 0.15) / 0.85, 0, 1), eased = legs * legs * (3 - 2 * legs);
    const doors = clamp(gearPos / 0.2, 0, 1);
    for (const g of root.userData.gear) {
      g.o.quaternion.copy(g.rest).multiply(FOLD.setFromAxisAngle(X_AXIS, g.angle * (1 - (g.door ? doors : eased))));
      if (!g.door) g.o.visible = gearPos > 0.001;
    }
  }
  // The model is drawn standing on its wheels (the shock absorbers half in). In the air the legs hang at full
  // stretch; coming down the wheels touch first and the struts take the jet's sink rate, overshoot and settle;
  // rolling, the wheels turn with the ground and runway joints jiggle the springs; the nose wheel steers.
  // Returns how far the body sits below the flight model's height (m) - the caller lowers the jet by that.
  setWheels(root, ac, dt, terrain) {
    const model = root.userData.model, roll = model && model.userData.roll;
    if (!roll || dt <= 0) return 0;
    const fm = ac.fm, T = roll.T || 0.15, CS = 0.5;                // CS: the part of the stroke taken standing
    const s = root.userData.susp || (root.userData.susp = { k: CS, v: 0, ground: true, spin: 0, dist: 0, steer: 0 });
    const u = fm.vel.x * fm.forward.x + fm.vel.y * fm.forward.y + fm.vel.z * fm.forward.z;
    const w = 11;                                                  // ~1.75 Hz on the springs
    // (stiff springs: small steps, or a slow frame would throw them)
    const n = Math.min(40, Math.ceil(dt / 0.004)), h = dt / n;
    if (ac.onGround) {
      if (!s.ground) {
        // touchdown: the body keeps sinking onto the springs (at the carrier the deck is not in the terrain: the
        // wheels were still hanging, so they snap to standing)
        if (s.k < CS - 0.2) s.k = CS;
        // the oleos soak most of it up: the body keeps going down at a third of the sink rate, 0.75 m/s at most
        s.v = Math.min(0.3 * Math.max(s.v * T, fm.sinkRate || 0), 0.75) / T;
      }
      s.ground = true;
      if (Math.abs(u) > 2) s.v += (Math.random() - 0.5) * 9 * Math.min(1, Math.abs(u) / 45) * Math.min(dt, 0.05);
      for (let i = 0; i < n; i++) {
        s.v += (-w * w * (s.k - CS) - 2 * 0.3 * w * s.v) * h; s.k += s.v * h;
        if (s.k > 1) { s.k = 1; s.v = Math.min(s.v, -0.3 * s.v); }          // bottomed out
      }
      s.spin = u;
      const gs = Math.max(Math.abs(u), 0.1);
      const want = fm.groundPitch < 2 * DEG ? -clamp(ac.controls.yaw || 0, -1, 1) * 0.55 * Math.min(1, 9 / gs) : 0;
      s.steer += (want - s.steer) * Math.min(1, dt * 6);
    } else {
      s.ground = false;
      for (let i = 0; i < n; i++) { s.v += (-w * w * s.k - 2 * 0.8 * w * s.v) * h; s.k += s.v * h; }   // the legs stretch out
      // near the ground the hanging wheels touch before the flight model does: the struts give way
      const hh = ac.pos.z - terrain.height(ac.pos.x, ac.pos.y) - fm.gearHeight, touch = CS - hh / T;
      if (s.k < touch && touch < 1.2) { s.k = touch; s.v = Math.max(s.v, -fm.vel.z / T); }
      s.spin *= Math.exp(-dt * 0.6);                               // (the brakes stop them in the wells)
      s.steer *= Math.max(0, 1 - dt * 4);
    }
    s.k = clamp(s.k, 0, 1);
    s.dist += s.spin * dt;
    const d = (s.k - CS) * T;                                      // compression beyond standing (m)
    for (const o of roll.oleos) {
      o.o.position.copy(o.restPos).addScaledVector(o.dir, clamp(d, -CS * o.travel, (1 - CS) * o.travel));
      if (o.nose) o.o.quaternion.copy(o.rest).multiply(ROT.setFromAxisAngle(X_AXIS, s.steer));
    }
    for (const wh of roll.wheels) wh.o.quaternion.copy(wh.rest).multiply(ROT.setFromAxisAngle(X_AXIS, (-s.dist / wh.r) % (2 * Math.PI)));
    return s.ground ? d : 0;
  }
  missile(key) { const g = new THREE.Group(); g.add(STORE_MODELS.has(key) ? storeModel(key) : this.instance(missileModel(key))); return g; }
  // a missile for the glTF frame of a model (inside a weapons bay): no axis swap (a bomb: +Y nose -> -Z)
  bayMissile(key) {
    if (STORE_MODELS.has(key)) { const b = storeModel(key); b.rotation.x = -Math.PI / 2; return b; }
    const m = this.instance(missileModel(key)); m.rotation.x = 0; return m;
  }
  // F-22: doors open as far as the jet says, launchers out, the missiles riding on them
  // a heavy bomber's bay doors (bombers.js): 0 shut (nothing to see), 1 hanging open
  setBombBays(root, k) {
    const L = root.userData.model && root.userData.model.userData.bombBays;
    if (!L || root.userData.bayK === k) return;
    root.userData.bayK = k;
    for (const b of L) { b.hole.visible = k > 0.03; for (const d of b.doors) { d.h.visible = k > 0.03; d.h.rotation.y = d.s * k * 1.45; } }
  }
  setBays(root, ac) {
    const b = root.userData.bays, model = root.userData.model;
    if (!b || !b.doors.length) return;
    for (const d of b.doors) {
      const open = ac.bayOpen(d.group);
      d.o.quaternion.copy(d.rest).multiply(ROT.setFromAxisAngle(X_AXIS, d.angle * (1 - open)));
    }
    for (const st of ac.stations) {
      const r = b.racks[st.number], m = b.missiles && b.missiles[st.number];
      if (!r) continue;
      const out = ac.rackOut(st);
      if (r.slide) {
        r.o.position.copy(r.restPos).addScaledVector(r.slide, out);
        if (m) m.position.copy(b.stores[st.number]).addScaledVector(r.slide, out);
      } else {
        r.o.quaternion.copy(r.rest).multiply(ROT.setFromAxisAngle(X_AXIS, r.angle * out));
        // the trapeze keeps the missile level: its top rides on the end of the links
        if (m) {
          if (!r.attach) {
            const top = b.stores[st.number].clone().add(V3.set(0, 0.12, 0));
            r.attach = top.sub(r.restPos).applyQuaternion(r.rest.clone().invert());
          }
          m.position.copy(r.attach).applyQuaternion(r.o.quaternion).add(r.restPos).add(V3.set(0, -0.12, 0));
        }
      }
      if (m) m.visible = st.loaded;
    }
  }
  cockpitAircraft(livery) {
    const root = new THREE.Group();
    const add_ = (geo, mat) => { const m = new THREE.Mesh(geo, mat); root.add(m); return m; };
    add_(this.geo.skin, this.skin[livery]);
    add_(this.geo.plain, this.mat.plain);
    add_(this.geo.lights, this.mat.lights);
    add_(this.geo.cockpit, this.mat.cockpit);
    // the four displays (2 MFDs, DED, RWR scope) as separate quads with 0..1 UVs, for the live displays
    const screens = {}, sp = this.geo.screens.attributes.position, suv = this.geo.screens.attributes.uv;
    LEGACY_SCREENS.forEach((name, q) => {
      const pos = [], uv = [], us = [], vs = [];
      for (let i = q * 6; i < q * 6 + 6; i++) { us.push(suv.getX(i)); vs.push(suv.getY(i)); }
      const u0 = Math.min(...us), u1 = Math.max(...us), v0 = Math.min(...vs), v1 = Math.max(...vs);
      for (let i = q * 6; i < q * 6 + 6; i++) {
        pos.push(sp.getX(i), sp.getY(i), sp.getZ(i));
        uv.push((suv.getX(i) - u0) / (u1 - u0), (suv.getY(i) - v0) / (v1 - v0));
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      screens[name] = add_(g, this.mat.screens);
    });
    root.userData.screens = screens;
    const glass = add_(this.geo.glass, this.mat.glass);
    glass.renderOrder = 2;
    const parts = {};
    for (const p of this.parts) {
      const pivot = new THREE.Object3D();
      pivot.position.set(...p.pos);
      pivot.quaternion.set(p.quat[1], p.quat[2], p.quat[3], p.quat[0]);
      const surf = new THREE.Mesh(p.geo, this.skin[livery]);
      pivot.add(surf); root.add(pivot);
      parts[p.name] = { surf, sign: p.sign, angle: 0 };
    }
    root.userData.parts = parts;
    return root;
  }
  cockpitMissile(key) { return new THREE.Mesh(this.geo.missiles[key], this.mat.missile); }
  // The screen_* objects of a Blender model (thin boxes on the instrument panel): UVs projected onto the
  // screen face (u to the right, v up), so a canvas can be shown on them.  Returns {name: [meshes]}.
  modelScreens(model) {
    const out = {};
    model.traverse((o) => {
      if (!/^screen_/.test(o.name)) return;
      const meshes = [];
      o.traverse((m) => { if (m.isMesh) meshes.push(m); });
      for (const m of meshes) {
        const g = m.geometry;
        if (g.userData.screenUV) continue;
        const p = g.attributes.position, n = p.count;
        let x0 = Infinity, x1 = -Infinity, cy = 0, cz = 0;
        for (let i = 0; i < n; i++) { x0 = Math.min(x0, p.getX(i)); x1 = Math.max(x1, p.getX(i)); cy += p.getY(i) / n; cz += p.getZ(i) / n; }
        // the long axis of the screen in the (y, z) plane of the glTF frame is "up" on the display
        let syy = 0, szz = 0, syz = 0;
        for (let i = 0; i < n; i++) { const a = p.getY(i) - cy, b = p.getZ(i) - cz; syy += a * a; szz += b * b; syz += a * b; }
        const ang = 0.5 * Math.atan2(2 * syz, syy - szz);
        let uy = Math.cos(ang), uz = Math.sin(ang);
        if (uy < 0) { uy = -uy; uz = -uz; }
        const proj = (i) => (p.getY(i) - cy) * uy + (p.getZ(i) - cz) * uz;
        let v0 = Infinity, v1 = -Infinity;
        for (let i = 0; i < n; i++) { v0 = Math.min(v0, proj(i)); v1 = Math.max(v1, proj(i)); }
        const uv = new Float32Array(n * 2);
        for (let i = 0; i < n; i++) { uv[i * 2] = (p.getX(i) - x0) / (x1 - x0); uv[i * 2 + 1] = (proj(i) - v0) / (v1 - v0); }
        g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        g.userData.screenUV = true;
      }
      out[o.name] = meshes;
    });
    return out;
  }
}

// control surfaces like the flight controls move them (rate limited actuators).  Hinge convention of the
// Blender models: + = trailing edge down / leading edge down / rudder trailing edge right / brake open.
export function animateSurfaces(parts, dt, c, alphaDeg, flaps, brake, onGround) {
  const move = (name, target) => {
    const p = parts[name];
    if (!p) return;
    const step = 60 * dt;
    p.angle += clamp(target - p.angle, -step, step);
    p.surf.rotation.x = p.angle * p.sign * DEG;
  };
  const stab = -c.pitch * 16;
  move('stab_R', stab - c.roll * 5); move('stab_L', stab + c.roll * 5);
  // F-15 ACTIVE: the canards in front of the wing (hinge reversed: the same command lifts their leading edges)
  move('canard_R', stab); move('canard_L', stab);
  // F-22 two dimensional nozzles: both flaps turn with the pitch stick (nose up = exhaust up)
  move('vec_R', -c.pitch * 20); move('vec_L', -c.pitch * 20);
  move('sb_dorsal', brake * 45);                       // F-15: the big speed brake on the back
  if (parts.ail_L) {
    // Super Hornet: ailerons for roll, trailing edge flaps scheduled with AoA (and differential at low
    // speed), LEFs down to 34 degrees, two rudders.  The "speed brake" is the spoilers on the LEX plus the
    // rudders flared out and the ailerons up; on the runway the rudders toe in for the rotation.
    const tef = onGround ? flaps * 30 : flaps * 30 + clamp((alphaDeg - 4) * 0.8, 0, 12);
    move('flap_R', tef - c.roll * 8 * flaps); move('flap_L', tef + c.roll * 8 * flaps);
    const ailBrake = parts.sb_dorsal ? 0 : brake * 15;
    move('ail_R', -c.roll * 25 - ailBrake); move('ail_L', c.roll * 25 - ailBrake);
    const lef = onGround ? 0 : clamp(alphaDeg * 1.2 - 2, -3, 34);
    move('lef_R', lef); move('lef_L', lef);
    const toe = onGround && flaps > 0.5 && !parts.sb_dorsal ? 20 : 0, flare = parts.sb_dorsal ? 0 : brake * 25;
    move('rudder_L', c.yaw * 25 + toe - flare); move('rudder_R', c.yaw * 25 - toe + flare);
    move('rudder', c.yaw * 25);
    for (const n of ['sb_up_R', 'sb_up_L']) move(n, brake * 55);
    return;
  }
  move('flap_R', flaps * 20 - c.roll * 18); move('flap_L', flaps * 20 + c.roll * 18);
  const lef = onGround ? 0 : clamp(alphaDeg * 1.4 - 2, -2, 25);
  move('lef_R', lef); move('lef_L', lef);
  move('rudder', c.yaw * 25);
  for (const n of ['sb_up_R', 'sb_up_L', 'sb_lo_R', 'sb_lo_L']) move(n, brake * 60);
}

const TRACER = [1, 0.85, 0.35, 0.6, 0.25, 0.05], TRACER_COLS = new Map();
const MOTOR_HEAD = [1, 0.97, 0.88, 1], MOTOR_TAIL = [1, 0.5, 0.15, 0.6];
const BURN_HEAD = [1, 0.8, 0.4, 0.9], BURN_TAIL = [1, 0.35, 0.05, 0.5];
// the free pieces: kick (m/s away from the middle), spin (rad/s base + random), burn (s base + random), drag;
// the wings carry fuel and burn longest, the engine section burns hard, the tail surfaces mostly smoke
const PIECE = {
  nose: { kick: 12, spin: [1.2, 2.5], burn: [5, 4], drag: 0.07 },
  engine: { kick: 10, spin: [1, 2], burn: [9, 5], drag: 0.06 },
  wing: { kick: 24, spin: [3, 4], burn: [10, 6], drag: 0.17, flutter: true },
  stab: { kick: 20, spin: [4, 5], burn: [0.6, 1.5], drag: 0.22, flutter: true },
  fin: { kick: 16, spin: [3, 4], burn: [0.6, 1.5], drag: 0.2 },
};
const WRECK = [[0.42, 0.44, 0.46], [0.3, 0.31, 0.33], [0.2, 0.2, 0.21], [0.12, 0.12, 0.12]];

const CLOUDS = { low: 0, medium: 70, high: 120, ultra: 200 };   // cloud groups per quality
const TOWERS = { low: 0, medium: 10, high: 26, ultra: 40 };      // cumulus towers up to 4.2-5.6 km per quality

// --------------------------------------------------------------------- decals
// Rays against one model's triangles (in the model's own frame: +Y nose, +Z up), sorted into slices along its
// length so that a ray across the jet tests only the triangles near it.
class TriCast {
  constructor(root, meshes) {
    root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), m = new THREE.Matrix4(), v = new THREE.Vector3();
    let n = 0;
    for (const mesh of meshes) { const g = mesh.geometry; n += Math.floor((g.index ? g.index.count : g.attributes.position.count) / 3); }
    const t = this.t = new Float32Array(n * 9), owner = this.owner = new Uint16Array(n);
    const box = this.box = new THREE.Box3();
    let k = 0;
    meshes.forEach((mesh, mi) => {
      m.multiplyMatrices(inv, mesh.matrixWorld);
      const pos = mesh.geometry.attributes.position, idx = mesh.geometry.index, cnt = idx ? idx.count : pos.count;
      for (let i = 0; i + 2 < cnt; i += 3) {
        for (let j = 0; j < 3; j++) {
          v.fromBufferAttribute(pos, idx ? idx.getX(i + j) : i + j).applyMatrix4(m);
          t[k * 9 + j * 3] = v.x; t[k * 9 + j * 3 + 1] = v.y; t[k * 9 + j * 3 + 2] = v.z;
          box.expandByPoint(v);
        }
        owner[k++] = mi;
      }
    });
    this.n = k;
    const N = this.N = 64;
    this.y0 = box.min.y; this.dy = (box.max.y - box.min.y) / N || 1;
    this.slices = Array.from({ length: N }, () => []);
    const sl = (y) => clamp(Math.floor((y - this.y0) / this.dy), 0, N - 1);
    for (let i = 0; i < k; i++) {
      const a = t[i * 9 + 1], b = t[i * 9 + 4], c = t[i * 9 + 7];
      for (let s = sl(Math.min(a, b, c)); s <= sl(Math.max(a, b, c)); s++) this.slices[s].push(i);
    }
    this.stamp = new Uint32Array(k); this.tick = 0;
  }
  // the nearest hit of the ray o + d*t (d of unit length, 0 < t < far): { p, n (unit), mesh (index) } or null
  cast(o, d, far) {
    const t = this.t, y1 = o.y + d.y * far;
    const s0 = clamp(Math.floor((Math.min(o.y, y1) - 0.05 - this.y0) / this.dy), 0, this.N - 1);
    const s1 = clamp(Math.floor((Math.max(o.y, y1) + 0.05 - this.y0) / this.dy), 0, this.N - 1);
    const tick = ++this.tick;
    let best = far, hit = -1;
    for (let s = s0; s <= s1; s++) for (const i of this.slices[s]) {
      if (this.stamp[i] === tick) continue;
      this.stamp[i] = tick;
      const j = i * 9, ax = t[j], ay = t[j + 1], az = t[j + 2];
      const e1x = t[j + 3] - ax, e1y = t[j + 4] - ay, e1z = t[j + 5] - az, e2x = t[j + 6] - ax, e2y = t[j + 7] - ay, e2z = t[j + 8] - az;
      const px = d.y * e2z - d.z * e2y, py = d.z * e2x - d.x * e2z, pz = d.x * e2y - d.y * e2x;
      const det = e1x * px + e1y * py + e1z * pz;
      if (Math.abs(det) < 1e-12) continue;
      const id = 1 / det, sx = o.x - ax, sy = o.y - ay, sz = o.z - az;
      const u = (sx * px + sy * py + sz * pz) * id;
      if (u < 0 || u > 1) continue;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
      const w = (d.x * qx + d.y * qy + d.z * qz) * id;
      if (w < 0 || u + w > 1) continue;
      const tt = (e2x * qx + e2y * qy + e2z * qz) * id;
      if (tt > 1e-4 && tt < best) { best = tt; hit = i; }
    }
    if (hit < 0) return null;
    const j = hit * 9;
    const e1 = new THREE.Vector3(t[j + 3] - t[j], t[j + 4] - t[j + 1], t[j + 5] - t[j + 2]);
    const e2 = new THREE.Vector3(t[j + 6] - t[j], t[j + 7] - t[j + 1], t[j + 8] - t[j + 2]);
    return { p: o.clone().addScaledVector(d, best), n: e1.cross(e2).normalize(), mesh: this.owner[hit] };
  }
}
const DEC_UP = new THREE.Vector3(0, 0, 1);
// where the decals go on a model: [{ kind: 'num' | 'emblem' | 'code', mesh: index into paintedMeshes, geo }]
function decalLayout(root, meshes) {
  const tc = new TriCast(root, meshes), B = tc.box, len = B.max.y - B.min.y, span = B.max.x - B.min.x;
  if (!tc.n || len < 3) return null;
  const V = (x, y, z) => new THREE.Vector3(x, y, z), far = 80, out = [];
  // the nose: the fuselage's top and bottom on the centre line a fifth of the way back
  const yn = B.max.y - 0.2 * len;
  const top = tc.cast(V(0, yn, B.max.z + 5), V(0, 0, -1), far), bot = tc.cast(V(0, yn, B.min.z - 5), V(0, 0, 1), far);
  if (top && bot) {
    const zc = bot.p.z + 0.55 * (top.p.z - bot.p.z), h = clamp(0.042 * len, 0.35, 0.8);
    for (const sx of [1, -1]) out.push(decalSpot(tc, V(sx * (B.max.x + 5), yn, zc), V(-sx, 0, 0), h, 'num'));
  }
  // the fin (the outer one of two): its chord at two heights near the top, the decal ahead of the rudder
  const fin = B.max.z - (top ? top.p.z : B.min.z + (B.max.z - B.min.z) * 0.5);
  for (const [kind, f, h] of [['emblem', 0.32, clamp(0.058 * len, 0.45, 1.0)], ['code', 0.68, clamp(0.04 * len, 0.35, 0.72)]]) {
    const z = B.max.z - f * fin;
    for (const sx of [1, -1]) {
      // the longest run of fin along the row (a one-step gap, e.g. the rudder's hinge line, does not end it)
      const ys = [];
      const step = 0.55 * len / 48;
      for (let i = 0; i <= 48; i++) {
        const y = B.min.y + i * step, r = tc.cast(V(sx * (B.max.x + 5), y, z), V(-sx, 0, 0), far);
        ys.push(r && Math.abs(r.n.z) < 0.6 && Math.abs(r.p.x) < 0.3 * span ? y : null);
      }
      let ya = null, yb = null, best = 0;
      for (let i = 0; i < ys.length; i++) {
        if (ys[i] === null) continue;
        let j = i;
        while (j + 1 < ys.length && (ys[j + 1] !== null || (j + 2 < ys.length && ys[j + 2] !== null))) j += ys[j + 1] !== null ? 1 : 2;
        if (ys[j] - ys[i] + step > best) { best = ys[j] - ys[i] + step; ya = ys[i]; yb = ys[j]; }    // (the run's samples, each a step wide)
        i = j;
      }
      const w = h * DECAL_ASPECT[kind], hh = best >= w * 1.05 ? h : best >= w * 0.8 ? h * 0.75 : 0;    // a smaller decal on a narrow fin
      if (!hh) continue;
      out.push(decalSpot(tc, V(sx * (B.max.x + 5), ya + 0.6 * (yb - ya), z), V(-sx, 0, 0), hh, kind));
    }
  }
  return out.filter(Boolean).map((s) => ({ ...s, geo: decalGeo(s, meshes[s.mesh], root) }));
}
// one decal: its centre on the surface and its frame (up as near to the sky as the surface allows; right so that
// it reads from where it is seen), then a 7 x 4 grid laid onto the surface by rays along the normal
function decalSpot(tc, o, d, h, kind) {
  const hit = tc.cast(o, d, 80);
  if (!hit) return null;
  const n = hit.n.clone();
  if (n.dot(d) > 0) n.negate();
  const right = new THREE.Vector3().crossVectors(DEC_UP, n);
  if (right.lengthSq() < 1e-4) return null;
  right.normalize();
  const up = new THREE.Vector3().crossVectors(n, right).normalize(), w = h * DECAL_ASPECT[kind];
  const NX = 6, NY = 3, pos = [], uv = [], q = new THREE.Vector3(), back = n.clone().negate();
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
    q.copy(hit.p).addScaledVector(right, (i / NX - 0.5) * w).addScaledVector(up, (j / NY - 0.5) * h);
    const r = tc.cast(q.clone().addScaledVector(n, 0.35), back, 0.9);
    const p = r ? r.p.addScaledVector(n, 0.012) : q.clone().addScaledVector(n, 0.012);
    pos.push(p.x, p.y, p.z); uv.push(i / NX, j / NY);
  }
  return { kind, mesh: hit.mesh, pos, uv, NX, NY };
}
// the grid in the space of the part it hangs on
function decalGeo(s, host, root) {
  const toLocal = new THREE.Matrix4().copy(host.matrixWorld).invert().multiply(root.matrixWorld), v = new THREE.Vector3();
  const pos = new Float32Array(s.pos.length);
  for (let i = 0; i < s.pos.length; i += 3) { v.fromArray(s.pos, i).applyMatrix4(toLocal); pos[i] = v.x; pos[i + 1] = v.y; pos[i + 2] = v.z; }
  const idx = [];
  for (let j = 0; j < s.NY; j++) for (let i = 0; i < s.NX; i++) {
    const a = j * (s.NX + 1) + i, b = a + 1, c = a + s.NX + 1, d = c + 1;
    idx.push(a, b, d, a, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(s.uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// --------------------------------------------------------------------- scene
const PIP_SIZE = new THREE.Vector2(), PIP_LOOK = new THREE.Vector3();
export class SceneView {
  constructor(renderer, models, terrain, world) {
    this.renderer = renderer; this.models = models; this.terrain = terrain; this.world = world;
    const scene = this.scene = new THREE.Scene();
    scene.background = HORIZON.clone();
    scene.fog = new THREE.FogExp2(HORIZON.clone(), 1.9e-5);
    this.camera = new THREE.PerspectiveCamera(70, 16 / 9, 0.6, 160000);
    this.camera.up.set(0, 0, 1);
    const sun = this.sunLight = new THREE.DirectionalLight(0xfff4e0, 2.2);
    sun.position.copy(SUN_DIR).multiplyScalar(1000);
    scene.add(sun); scene.add(sun.target);
    // shadows of the aircraft (and the carrier's island) on the ground near the camera: the shadow box follows
    // the view (render()); size and resolution from the quality setting
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
    sun.shadow.camera.near = 10; sun.shadow.camera.far = 4000;
    const hemi = this.hemi = new THREE.HemisphereLight(0xbcd2f0, 0x4a5236, 0.95);
    hemi.position.set(0, 0, 1);
    scene.add(hemi);
    // own aircraft in cockpit view: layer 1, drawn in a second pass with a tiny near plane
    sun.layers.enable(1); hemi.layers.enable(1);
    this.cockpitCam = new THREE.PerspectiveCamera(70, 16 / 9, 0.03, 400);
    this.cockpitCam.up.set(0, 0, 1);
    this.cockpitCam.layers.set(1);
    this.glowTex = softTexture(64, 2.2);
    this.fx = new Effects(scene);                 // smoke, fire, tracers, sparks, debris, light flashes (fx.js)
    this.fx.terrain = terrain;
    this.smoke = this.fx.smoke; this.fire = this.fx.fire;
    this.wrecks = new Wrecks(scene, this.fx);      // the pieces of jets blown apart (wreck.js)
    this.chutes = [];                              // the pilots who got out of them
    this.visuals = new Map(); this.missileVis = new Map();
    this.post = new Post(renderer);               // HDR picture, bloom, colour grade (post.js)
    this.atmo = new Sky();                         // the sky shader, the fog's colour and haze (atmo.js)
    this.buildSky();
    this.envGen = new SkyEnvironment(renderer, this.atmo);
    this.atmo.set(TIMES.day, SUN_DIR);
    this.models.useEnv(this.envGen.capture());     // reflections of this sky on the jets, the canopy, the sea
    this.quality = 'high';                         // (before the clouds: their number goes by it)
    this.buildSea(); this.buildTerrain(); this.buildClouds(); this.buildAirfield();
    this.weather = 'clear';
    this.weatherFx = new WeatherFx(scene);         // rain, canopy drops, lightning in the clouds (weather.js)
    this.warmup = true;            // first update(): compile every shader once, so nothing stalls later
    this.time = 0; this.cockpitView = false; this.quality = 'high';
    this.setQuality('high');
    this.setTimeOfDay('day');
  }
  // graphics quality: low hides the clouds and the contrails (the pixel ratio is set by the game)
  setQuality(q) {
    const was = this.quality;
    this.quality = q;
    this.fx.setQuality(q);
    this.post.setQuality(q);
    this.weatherFx.set(this.weather, q);
    this.atmo.setCirrusQuality(q !== 'low');
    if (this.clouds && (this.cloudCount !== CLOUDS[q] || this.towerCount !== TOWERS[q])) { this.scene.remove(this.clouds); this.buildClouds(); if (this.timeOfDay) this.setTimeOfDay(this.timeOfDay); }
    if (this.clouds) this.clouds.visible = q !== 'low';
    const vol = this.vclouds.setQuality(q, this.post.enabled);   // volumetric clouds on high and ultra
    CLOUD_SHADOW.cK.value = q === 'low' ? 0 : 0.66;               // and the clouds' shadows from medium up
    if (this.cloudMesh) this.cloudMesh.visible = !vol;
    const sh = { high: [2048, 70], ultra: [4096, 130] }[q], sun = this.sunLight;
    sun.castShadow = !!sh;
    if (sh && sun.shadow.mapSize.x !== sh[0]) { sun.shadow.mapSize.set(sh[0], sh[0]); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
    if (sh) { const c = sun.shadow.camera; c.left = -sh[1]; c.right = sh[1]; c.top = sh[1]; c.bottom = -sh[1]; c.updateProjectionMatrix(); }
    this.shadowBox = sh ? sh[1] : 0;
    if (this.seaMat) { this.seaMat.normalMap = q === 'low' ? null : this.waterTex; this.seaMat.needsUpdate = true; }
    if (this.sunDir && was !== q) this.setTimeOfDay(this.timeOfDay);   // (the sun's glow depends on the bloom)
  }
  // the weather (weather.js): clear, rain, storm, fog - it changes the time of day's light and haze
  setWeather(key) {
    this.weather = WEATHER[key] ? key : 'clear';
    this.weatherFx.set(this.weather, this.quality);
    this.setTimeOfDay(this.timeOfDay || 'day');
  }
  // how far the eye reaches at this height through the drawn haze (m)
  visibility(alt) { return visibility(this.scene.fog.density, this.hazeH || 3200, alt); }
  setTimeOfDay(name) {
    const t = weatherTime(TIMES[name] || TIMES.day, this.weather);
    this.hazeH = t.haze || 3200;
    this.timeOfDay = TIMES[name] ? name : 'day';
    const dir = new THREE.Vector3(...t.sun).normalize();
    this.sunDir = dir;
    this.sunLight.position.copy(dir).multiplyScalar(1000);
    this.sunLight.color.setHex(t.sunCol); this.sunLight.intensity = t.sunI;
    this.hemi.color.setHex(t.sky); this.hemi.groundColor.setHex(t.ground); this.hemi.intensity = t.hemiI;
    const hor = new THREE.Color(...t.hor);
    this.scene.background = hor.clone();
    this.scene.fog.color.copy(hor); this.scene.fog.density = t.fog;
    this.paintSky(t, dir);
    this.sunSprite.visible = !!t.sprite;
    if (t.sprite) {
      // with bloom (post.js) the sun disc glows by itself: the painted glow is kept fainter
      this.sunSprite.material.color.setHex(t.sprite).multiplyScalar(this.post.enabled ? 0.55 : 1);
      this.sunSprite.scale.set(t.spriteS, t.spriteS, 1);
      this.sunSprite.position.copy(dir).multiplyScalar(900);
    }
    this.stars.visible = t.stars;
    // water barely scatters light itself: a dark body colour, and the sky's reflection (stronger at grazing
    // angles) gives the bright horizon and the blue near it
    this.seaMat.color.setHex(t.sea).multiplyScalar(0.42);
    this.seaMat.envMapIntensity = t.stars ? 0.6 : 1.0;
    for (const m of this.cloudMats) m.color.setHex(t.cloud);
    // the clouds' light: the sun's colour and the sky's, as tints around 1 (the cloud colour sets the level)
    const tintOf = (hex, k) => { const c = new THREE.Color(hex), m = Math.max(c.r, c.g, c.b, 1e-3); return c.multiplyScalar(1 / m).lerp(new THREE.Color(1, 1, 1), k); };
    CLOUD.sunCol.value.copy(tintOf(t.sunCol, 0.35));
    CLOUD.ambient.value.copy(tintOf(t.sky, 0.55));
    // the volume's light: the cloud colour (the weather greys it) times the sun's and the sky's tint
    const lvl = this.cloudMats[0].color;
    this.cloudLight = { sun: CLOUD.sunCol.value.clone().multiply(lvl).multiplyScalar(1.05), amb: CLOUD.ambient.value.clone().multiply(lvl).multiplyScalar(0.55) };
    this.post.setGrade(this.weather !== 'clear' && this.timeOfDay === 'day' ? 'overcast' : this.timeOfDay);
    this.weatherFx.setLight(hor);
    if (this.envGen) this.envGen.capture();        // the reflections follow the new sky
    this.renderer.toneMappingExposure = t.exposure;
  }
  // the sky shader's colours (atmo.js): the gradient from the horizon to the zenith, the glow around the sun,
  // the sun disc, the cirrus; the fog takes the same horizon colour and glow
  paintSky(t, dir) {
    this.atmo.set(t, dir);
  }

  buildSky() {
    this.sky = this.atmo.mesh();
    const sunMat = new THREE.SpriteMaterial({ map: softTexture(64, 2.5), color: 0xfff2cc, blending: THREE.AdditiveBlending, fog: false, depthTest: false, depthWrite: false });
    this.sunSprite = new THREE.Sprite(sunMat);
    this.sunSprite.renderOrder = -1001;            // (before the volumetric clouds, which then cover it)
    this.sunSprite.scale.set(120, 120, 1);
    this.sunSprite.position.copy(SUN_DIR).multiplyScalar(900);
    this.sky.add(this.sunSprite);
    // stars (night only)
    const sr = rng(11), sp = [];
    for (let i = 0; i < 1600; i++) {
      const z = Math.pow(sr(), 0.7), a = sr() * Math.PI * 2, rr = Math.sqrt(1 - z * z);
      sp.push(Math.cos(a) * rr * 950, Math.sin(a) * rr * 950, z * 950);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xdfe8ff, size: 1.6, sizeAttenuation: false, fog: false, depthTest: false, depthWrite: false, transparent: true, opacity: 0.85 }));
    this.stars.renderOrder = -1002; this.stars.visible = false;
    this.sky.add(this.stars);
    this.scene.add(this.sky);
  }
  buildSea() {
    const g = new THREE.PlaneGeometry(320000, 320000, 32, 32);
    // the sea: glossy, with moving wave normals reflecting the sky (env map) and the sun
    this.waterTex = waterNormals();
    this.waterTex.repeat.set(320000 / 140, 320000 / 140);
    this.seaMat = new THREE.MeshStandardMaterial({ color: 0x2b5674, roughness: 0.16, metalness: 0.05, normalMap: this.waterTex,
      normalScale: new THREE.Vector2(0.55, 0.55), envMap: this.models.env, envMapIntensity: 1.0 });
    this.seaMat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('vec3 mapN = texture2D( normalMap, vUv ).xyz * 2.0 - 1.0;', `
        vec3 mapN = texture2D( normalMap, vUv ).xyz * 2.0 - 1.0;
        float seaFar = smoothstep( 1500.0, 25000.0, length( vViewPosition ) );
        mapN = normalize( vec3( mapN.xy * mix( 1.0, 0.45, seaFar ), mapN.z ) );`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix( roughnessFactor, 0.3, smoothstep( 2500.0, 40000.0, length( vViewPosition ) ) );`);
    };
    this.seaMat.customProgramCacheKey = () => 'sea-3';
    const m = this.seaMesh = new THREE.Mesh(g, this.seaMat);
    m.position.z = -1.5;
    this.scene.add(m);
  }
  // another map (world.js): the terrain mesh, the air base and the clouds are built again, with the new
  // ground texture (a canvas)
  rebuildWorld(groundCanvas, far = null) {
    for (const k of ['terrainGroup', 'airfieldGroup', 'clouds', 'farMesh']) if (this[k]) { this.scene.remove(this[k]); this[k].traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
    if (this.groundTex && this.groundTex !== this.models.tex.terrain) this.groundTex.dispose();
    this.groundTex = groundCanvas ? new THREE.CanvasTexture(groundCanvas) : this.models.tex.terrain;
    this.buildTerrain(); this.buildClouds(); this.buildAirfield();
    this.farMesh = far ? this.buildFar(far) : null;
    if (!groundCanvas) this.setGeo(null);
    this.setQuality(this.quality);
    if (this.timeOfDay) this.setTimeOfDay(this.timeOfDay);
  }
  buildTerrain() {
    const t = this.terrain, n = t.n, cell = t.cell, half = t.half, grid = t.grid;
    const tex = this.groundTex || this.models.tex.terrain;
    tex.anisotropy = this.quality === "ultra" ? this.renderer.capabilities.getMaxAnisotropy() : 8; tex.encoding = THREE.sRGBEncoding;
    tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
    const mat = new THREE.MeshLambertMaterial({ map: tex });
    if (!this.detailTex) this.detailTex = detailTexture();
    addGroundDetail(mat, this.detailTex);
    // normals
    const nrm = new Float32Array(n * n * 3);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const hl = t.at(Math.max(i - 1, 0), j), hr = t.at(Math.min(i + 1, n - 1), j);
      const hd = t.at(i, Math.max(j - 1, 0)), hu = t.at(i, Math.min(j + 1, n - 1));
      const v = V(hl - hr, hd - hu, 2 * cell).normalize(), k = (j * n + i) * 3;
      nrm[k] = v.x; nrm[k + 1] = v.y; nrm[k + 2] = v.z;
    }
    const CH = 64, LODS = [[1, 0], [4, 9000], [16, 32000]], chunks = t.res / CH;
    const idxCache = {};
    const indices = (m) => {
      if (idxCache[m]) return idxCache[m];
      const w = m + 1, out = [];
      for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
        const a = j * w + i; out.push(a, a + 1, a + w + 1, a, a + w + 1, a + w);
      }
      const border = [];
      for (let k = 0; k < w; k++) border.push(k);
      for (let k = 1; k < w; k++) border.push(k * w + m);
      for (let k = m - 1; k >= 0; k--) border.push(m * w + k);
      for (let k = m - 1; k > 0; k--) border.push(k * w);
      border.push(0);
      const base = w * w;
      for (let k = 0; k < border.length - 1; k++) {
        const a = border[k], b = border[k + 1], la = base + k, lb = base + k + 1;
        out.push(a, la, lb, a, lb, b, a, lb, la, a, b, lb);
      }
      return (idxCache[m] = { idx: out, border });
    };
    this.terrainGroup = new THREE.Group();
    for (let cj = 0; cj < chunks; cj++) for (let ci = 0; ci < chunks; ci++) {
      const lod = new THREE.LOD();
      const cx = -half + (ci + 0.5) * CH * cell, cy = -half + (cj + 0.5) * CH * cell;
      const cz = t.at(ci * CH + CH / 2, cj * CH + CH / 2);
      lod.position.set(cx, cy, cz);
      for (const [step, dist] of LODS) {
        const m = CH / step, w = m + 1, { idx, border } = indices(m);
        const nv = w * w + border.length;
        const pos = new Float32Array(nv * 3), nn = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
        let v = 0;
        for (let j = 0; j <= CH; j += step) for (let i = 0; i <= CH; i += step) {
          const gi = ci * CH + i, gj = cj * CH + j, k = gj * n + gi;
          pos[v * 3] = -half + gi * cell - cx; pos[v * 3 + 1] = -half + gj * cell - cy; pos[v * 3 + 2] = grid[k] - cz;
          nn[v * 3] = nrm[k * 3]; nn[v * 3 + 1] = nrm[k * 3 + 1]; nn[v * 3 + 2] = nrm[k * 3 + 2];
          uv[v * 2] = gi / (n - 1); uv[v * 2 + 1] = gj / (n - 1);
          v++;
        }
        for (const b of border) {
          pos[v * 3] = pos[b * 3]; pos[v * 3 + 1] = pos[b * 3 + 1]; pos[v * 3 + 2] = pos[b * 3 + 2] - 80;
          nn[v * 3] = nn[b * 3]; nn[v * 3 + 1] = nn[b * 3 + 1]; nn[v * 3 + 2] = nn[b * 3 + 2];
          uv[v * 2] = uv[b * 2]; uv[v * 2 + 1] = uv[b * 2 + 1];
          v++;
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        g.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
        g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        g.setIndex(idx);
        g.computeBoundingSphere();
        const tm = new THREE.Mesh(g, mat);
        tm.receiveShadow = step === 1;
        lod.addLevel(tm, dist);
      }
      this.terrainGroup.add(lod);
    }
    this.scene.add(this.terrainGroup);
  }
  // the real world beyond the playing area, out to the horizon (coarse, only to look at): under the playing
  // area it is pushed down out of sight
  buildFar(f) {
    const n = f.res + 1, cell = f.size / f.res, half = f.size / 2, pos = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i, x = -half + i * cell, y = -half + j * cell;
      const inside = Math.abs(x) < f.inner - cell && Math.abs(y) < f.inner - cell;
      pos[k * 3] = x; pos[k * 3 + 1] = y; const h = f.grid[k];
      pos[k * 3 + 2] = (h > 0.5 ? h - 2 : Math.min(-8, Math.max(h, -60))) - (inside ? 400 : 0);
      uv[k * 2] = i / (n - 1); uv[k * 2 + 1] = j / (n - 1);
    }
    const idx = [];
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; idx.push(a, a + 1, a + n + 1, a, a + n + 1, a + n); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const tex = new THREE.CanvasTexture(f.canvas);
    tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 4;
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: tex }));
    this.scene.add(m);
    return m;
  }
  // Cumulus clouds (atmo.js cloudPuffMaterial).  Like a real cumulus field, they all start from the same height
  // (the condensation level, about 1.9 km) with a flat, darker base; small ones are a few hundred metres tall,
  // the towers (TOWERS) bubble up to 4.2-5.6 km.  Every cloud is a shell of puffs around a body of revolution
  // (cumulus), lit by that body's normal, with a few dark puffs inside that fill the gaps.  One draw call; the
  // puffs are drawn far to near, sorted again when the camera has moved 150 m (sortClouds).
  buildClouds() {
    const tex = this.puffTex || (this.puffTex = cloudPuffAtlas()), r = rng(5), lim = this.terrain.half * 0.95;
    const count = this.cloudCount = CLOUDS[this.quality] || 70, towers = this.towerCount = TOWERS[this.quality] || 0;
    if (this.cloudMesh) { this.cloudMesh.geometry.dispose(); this.cloudMesh.material.dispose(); }
    const C = { P: [], N: [], B: [], T: [] }, LCL = 1900;
    this.cloudBlobs = [];                            // their dense cores: what hides a jet from the eye (spot.js)
    for (let k = 0; k < count; k++) {
      const W = r.uniform(380, 1000);
      this.cumulus(C, r, r.uniform(-lim, lim), r.uniform(-lim, lim), LCL + r.uniform(-70, 70), W, W * r.uniform(0.7, 1.6), false);
    }
    const a = this.terrain.airfield, cl = (v) => Math.max(-lim, Math.min(lim, v));
    for (let k = 0; k < towers; k++) {
      // a third of them around the air base and the fighting area to its north, the rest anywhere
      const near = k < Math.ceil(towers * 0.35);
      const cx = near ? cl(a.x + r.uniform(-14000, 14000)) : r.uniform(-lim, lim), cy = near ? cl(a.y + r.uniform(-6000, 26000)) : r.uniform(-lim, lim);
      const base = LCL + r.uniform(-50, 50), H = r.uniform(4200, 5600) - base;
      this.cumulus(C, r, cx, cy, base, r.uniform(1300, 1900) * (H / 3000), H, true);
    }
    const n = C.P.length / 4, src = new THREE.PlaneGeometry(1, 1), geo = new THREE.InstancedBufferGeometry();
    geo.index = src.index; geo.setAttribute('position', src.attributes.position); geo.setAttribute('uv', src.attributes.uv);
    for (const k of ['P', 'N', 'B']) {
      const at = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
      at.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('a' + k, at);
    }
    geo.instanceCount = n;
    this.cloudSrc = { P: new Float32Array(C.P), N: new Float32Array(C.N), B: new Float32Array(C.B), keys: new Float64Array(n) };
    const mat = cloudPuffMaterial(tex);
    this.cloudMats = [mat];
    const mesh = this.cloudMesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false; mesh.renderOrder = 1;
    this.clouds = new THREE.Group();
    this.clouds.add(mesh);
    this.cloudSortAt = null;
    this.sortClouds(new THREE.Vector3(a.x, a.y, 1000));
    this.scene.add(this.clouds);
    // the same clouds as a volume (vclouds.js; high and ultra): the billboards then stay hidden
    if (!this.vclouds) { this.vclouds = new VolumeClouds(this.renderer, this.terrain.half); this.scene.add(this.vclouds.group); }
    this.vclouds.half = this.terrain.half;
    // (its map, ~0.1-0.3 s of work, also gives the shadows: not on low, nor before the quality is known; every
    // preset's first setQuality builds the clouds again)
    if (this.quality && this.quality !== 'low') this.vclouds.build(C.T, LCL);
    mesh.visible = !this.vclouds.enabled;
  }
  // one cumulus on (cx, cy, base), radius W, height H.  A tower is a cluster of turrets: the main column and two
  // to four lower ones leaning on it, each with its own bubbly head.
  cumulus(C, r, cx, cy, base, W, H, tower) {
    this.turret(C, r, cx, cy, base, W, H, tower);
    if (!tower) return;
    for (let i = 0, k = 2 + Math.floor(r() * 3), a0 = r() * Math.PI * 2; i < k; i++) {
      const ang = a0 + (i + r.uniform(-0.3, 0.3)) * Math.PI * 2 / k, d = W * r.uniform(0.45, 0.9);
      this.turret(C, r, cx + Math.cos(ang) * d, cy + Math.sin(ang) * d, base, W * r.uniform(0.45, 0.7), H * r.uniform(0.3, 0.8), true);
    }
  }
  // puffs on the outline of a body of revolution: radius W low down, a dome (small cloud) or a column with a
  // rounded head (tower) at base + H; the normals follow the outline
  turret(C, r, cx, cy, base, W, H, tower) {
    const top = base + H, TAU = Math.PI * 2;
    C.T.push({ x: cx, y: cy, w: W, h: H, tower });
    const R = tower
      ? (t) => W * (0.85 + 0.15 * Math.min(1, t / 0.12)) * (1 - 0.12 * t) * (t < 0.72 ? 1 : Math.sqrt(Math.max(0, 1 - ((t - 0.72) / 0.28) ** 2)))
      : (t) => W * (0.85 + 0.15 * Math.min(1, t / 0.15)) * Math.sqrt(Math.max(0, 1 - Math.pow(t, 2.2)));
    const add = (x, y, z, s, nx, ny, nz, e, op, cell) => {
      const l = Math.hypot(nx, ny, nz) || 1;
      C.P.push(x, y, z, s); C.N.push(nx / l, ny / l, nz / l, e); C.B.push(base, top, op, cell);
    };
    // a puff's quad against the local radius (its visible bubble is about 0.6 of the quad); opacity
    const rel = tower ? 1.6 : 1.8, op = tower ? 0.95 : 0.9;
    let t = 0.06, layer = 0;
    while (t < 0.93) {
      const rad = R(t), s0 = rad * rel, z = base + t * H;
      const dR = (R(Math.min(1, t + 0.02)) - R(Math.max(0, t - 0.02))) / (0.04 * H);   // slope of the outline
      const m = Math.max(4, Math.round(TAU * rad * 0.6 / (s0 * 0.42))), off = r() * TAU;
      for (let i = 0; i < m; i++) {
        const ang = off + (i + r.uniform(-0.3, 0.3)) * TAU / m, rr = rad * (layer === 0 ? r.uniform(0.3, 0.5) : r.uniform(0.45, 0.7)), c = Math.cos(ang), sn = Math.sin(ang);
        const cell = layer === 0 ? 2 : !tower && r() < 0.25 ? 3 : r() < 0.5 ? 0 : 1;
        add(cx + c * rr, cy + sn * rr, z + r.uniform(-0.1, 0.1) * s0, s0 * r.uniform(0.85, 1.2), c, sn, -dR - (layer === 0 ? 0.35 : 0), 1, op, cell);
      }
      // inside: one dark puff that fills the gaps between the shell's puffs
      add(cx + r.uniform(-0.15, 0.15) * rad, cy + r.uniform(-0.15, 0.15) * rad, z, rad * 2.0, 0, 0, 1, 0.25, 1, layer === 0 ? 2 : 0);
      if (layer % 2 === 0) this.cloudBlobs.push({ x: cx, y: cy, z, r: rad * 0.8 });   // (hides a jet from the eye, spot.js)
      t += s0 * 0.3 / H;
      layer++;
    }
    // the head: a cluster of bubbles
    const rt = tower ? W * 0.45 : Math.max(R(0.9), W * 0.3);
    for (let i = 0, nt = tower ? 5 : 2; i < nt; i++) {
      const ang = r() * TAU, e = Math.sqrt(r()) * rt * 0.7;
      add(cx + Math.cos(ang) * e, cy + Math.sin(ang) * e, top - rt * r.uniform(0.3, 0.5), rt * r.uniform(0.9, 1.3),
        Math.cos(ang) * e / rt, Math.sin(ang) * e / rt, 1.2, 1, op, r() < 0.5 ? 0 : 1);
    }
  }
  // far to near from where the camera is (again when it has moved 150 m): the puffs are blended, not depth-tested
  // against each other.  Keys pack the distance and the index into one number, so a plain typed-array sort does it.
  sortClouds(c) {
    if (this.cloudSortAt && this.cloudSortAt.distanceToSquared(c) < 150 * 150) return;
    this.cloudSortAt = c.clone();
    const S = this.cloudSrc, P = S.P, keys = S.keys, n = keys.length, geo = this.cloudMesh.geometry;
    for (let i = 0; i < n; i++) {
      const x = P[i * 4] - c.x, y = P[i * 4 + 1] - c.y, z = P[i * 4 + 2] - c.z;
      keys[i] = Math.floor((2e5 - Math.min(Math.sqrt(x * x + y * y + z * z), 2e5)) * 4) * 32768 + i;
    }
    keys.sort();
    const dP = geo.attributes.aP.array, dN = geo.attributes.aN.array, dB = geo.attributes.aB.array;
    for (let k = 0; k < n; k++) {
      const i = (keys[k] % 32768) * 4, o = k * 4;
      for (let j = 0; j < 4; j++) { dP[o + j] = P[i + j]; dN[o + j] = S.N[i + j]; dB[o + j] = S.B[i + j]; }
    }
    geo.attributes.aP.needsUpdate = geo.attributes.aN.needsUpdate = geo.attributes.aB.needsUpdate = true;
  }
  buildAirfield() {
    const a = this.terrain.airfield, g = new THREE.Group();
    g.position.set(a.x, a.y, a.elevation);
    // runway texture painted on a canvas
    const W = 256, H = 4096, c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');
    const mx = (m) => (m + RUNWAY_WIDTH / 2) / RUNWAY_WIDTH * W;            // metres across -> px
    const my = (m) => H - (m / RUNWAY_LENGTH) * H;                           // metres from south end -> px
    x.fillStyle = '#353638'; x.fillRect(0, 0, W, H);
    for (let k = 0; k < 4000; k++) {                                         // asphalt texture / tyre marks
      x.fillStyle = `rgba(${Math.random() < 0.5 ? '20,20,22' : '70,70,72'},${Math.random() * 0.25})`;
      x.fillRect(Math.random() * W, Math.random() * H, 2 + Math.random() * 4, 2 + Math.random() * 6);
    }
    x.fillStyle = '#ebebe6';
    x.fillRect(mx(-RUNWAY_WIDTH / 2), 0, mx(-RUNWAY_WIDTH / 2 + 0.9) - mx(-RUNWAY_WIDTH / 2), H);
    x.fillRect(mx(RUNWAY_WIDTH / 2 - 0.9), 0, mx(RUNWAY_WIDTH / 2) - mx(RUNWAY_WIDTH / 2 - 0.9), H);
    for (let y = 120; y < RUNWAY_LENGTH - 120; y += 50) x.fillRect(mx(-0.45), my(y + 30), mx(0.45) - mx(-0.45), my(y) - my(y + 30));
    const end = (base, dir) => {
      for (let k = 0; k < 8; k++) for (const s of [-1, 1]) {
        const off = 3 + k * 2.6, x0 = s * off, x1 = s * (off + 1.8);
        x.fillRect(mx(Math.min(x0, x1)), my(base + dir * 36), Math.abs(mx(x1) - mx(x0)), Math.abs(my(base + dir * 36) - my(base + dir * 6)));
      }
      for (const s of [-1, 1]) {
        const x0 = s * 5.5, x1 = s * 14.5;
        x.fillRect(mx(Math.min(x0, x1)), my(base + dir * (dir > 0 ? 445 : 400)), Math.abs(mx(x1) - mx(x0)), Math.abs(my(0) - my(45)));
        for (const [dist, bars] of [[150, 3], [300, 2], [600, 2], [750, 1]]) for (let b = 0; b < bars; b++) {
          const xb = s * (6 + b * 3), xe = s * (7.8 + b * 3);
          x.fillRect(mx(Math.min(xb, xe)), my(base + dir * (dist + (dir > 0 ? 22 : 0))), Math.abs(mx(xe) - mx(xb)), Math.abs(my(0) - my(22)));
        }
      }
    };
    end(0, 1); end(RUNWAY_LENGTH, -1);
    x.save(); x.font = 'bold 90px sans-serif'; x.textAlign = 'center';
    x.translate(W / 2, my(75)); x.scale(1, 2.2); x.fillText('36', 0, 30); x.restore();
    x.save(); x.font = 'bold 90px sans-serif'; x.textAlign = 'center';
    x.translate(W / 2, my(RUNWAY_LENGTH - 75)); x.rotate(Math.PI); x.scale(1, 2.2); x.fillText('18', 0, 30); x.restore();
    const rtex = new THREE.CanvasTexture(c);
    rtex.anisotropy = 16; rtex.encoding = THREE.sRGBEncoding;
    const rw = new THREE.Mesh(new THREE.PlaneGeometry(RUNWAY_WIDTH + 6, RUNWAY_LENGTH + 120, 1, 12),
      new THREE.MeshLambertMaterial({ map: rtex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
    rw.position.z = 0.08;
    g.add(rw);
    // concrete: slabs with joints and stains, seen from a walker's eye height as well as from the air
    const cc = document.createElement('canvas'); cc.width = cc.height = 256;
    const cx = cc.getContext('2d');
    cx.fillStyle = '#6f706c'; cx.fillRect(0, 0, 256, 256);
    for (let k = 0; k < 2600; k++) { cx.fillStyle = `rgba(${Math.random() < 0.5 ? '40,40,38' : '120,120,114'},${Math.random() * 0.22})`; cx.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 4, 1 + Math.random() * 4); }
    for (let k = 0; k < 14; k++) { cx.fillStyle = `rgba(25,22,18,${0.04 + Math.random() * 0.07})`; cx.beginPath(); cx.ellipse(Math.random() * 256, Math.random() * 256, 6 + Math.random() * 22, 3 + Math.random() * 9, Math.random() * 3, 0, 7); cx.fill(); }
    cx.strokeStyle = 'rgba(20,20,20,0.55)'; cx.lineWidth = 2; cx.strokeRect(0, 0, 256, 256);
    const concreteTex = new THREE.CanvasTexture(cc);
    concreteTex.wrapS = concreteTex.wrapT = THREE.RepeatWrapping; concreteTex.encoding = THREE.sRGBEncoding; concreteTex.anisotropy = 8;
    const slab = (x0, y0, x1, y1) => {
      const t = concreteTex.clone(); t.needsUpdate = true; t.repeat.set((x1 - x0) / 7.5, (y1 - y0) / 7.5);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0), new THREE.MeshLambertMaterial({ map: t, color: 0xb8b8b2, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
      m.position.set((x0 + x1) / 2, (y0 + y1) / 2, 0.05); g.add(m);
    };
    const hl = RUNWAY_LENGTH / 2, tx = TAXIWAY_OFFSET;
    slab(tx - TAXIWAY_WIDTH / 2, -hl, tx + TAXIWAY_WIDTH / 2, hl);
    for (const cy of [-hl + 60, 0, hl - 60]) slab(RUNWAY_WIDTH / 2 + 3, cy - TAXIWAY_WIDTH / 2, tx - TAXIWAY_WIDTH / 2, cy + TAXIWAY_WIDTH / 2);
    const [ax0, ax1, ay0, ay1] = APRON;
    slab(tx + TAXIWAY_WIDTH / 2, ay0, ax1, ay1);
    const yl = new THREE.Mesh(new THREE.PlaneGeometry(0.5, RUNWAY_LENGTH), new THREE.MeshBasicMaterial({ color: 0xd8b52e, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }));
    yl.position.set(tx, 0, 0.07); g.add(yl);
    // hardened aircraft shelters, tower, hangar, tanks
    const shelterMat = new THREE.MeshLambertMaterial({ color: 0x8c8a82 });
    const shelterGeo = new THREE.CylinderGeometry(13, 13, 36, 20, 1, true, -Math.PI / 2, Math.PI)
      .rotateZ(Math.PI / 2).scale(1, 1, 11 / 13);                      // half barrel along x, roof up
    const doorGeo = new THREE.CircleGeometry(12.6, 20, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).scale(1, 1, 11 / 13);
    const doorMat = new THREE.MeshLambertMaterial({ color: 0x4d4e4b, side: THREE.DoubleSide });
    for (let k = 0; k < 6; k++) {
      const s = new THREE.Group();
      s.add(new THREE.Mesh(shelterGeo, new THREE.MeshLambertMaterial({ color: 0x8c8a82, side: THREE.DoubleSide })));
      const door = new THREE.Mesh(doorGeo, doorMat); door.position.x = -17.9; s.add(door);
      const back = new THREE.Mesh(doorGeo, shelterMat); back.position.x = 17.9; s.add(back);
      s.position.set(ax1 - 40, ay0 + 60 + k * 115, 0);
      g.add(s);
    }
    const box = (w, d, h, color, px, py, pz) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, d, h), new THREE.MeshLambertMaterial({ color }));
      m.position.set(px, py, pz); g.add(m); return m;
    };
    box(10, 10, 24, 0x8f8f8a, tx + 80, ay0 - 60, 12);
    box(14, 14, 5, 0x2c4450, tx + 80, ay0 - 60, 26.5);
    box(15, 15, 1, 0x8f8f8a, tx + 80, ay0 - 60, 29.5);
    box(80, 60, 18, 0x737870, tx + 120, ay1 + 80, 9);
    for (let k = 0; k < 4; k++) {
      const tnk = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 9, 18).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xb4b4a8 }));
      tnk.position.set(ax1 + 60, ay0 + 40 + k * 22, 4.5); g.add(tnk);
    }
    // parked F-16s, Super Hornets, an Eagle and a Raptor
    this.parkedDecor = [];
    for (let k = 0; k < 6; k++) {
      const key = ['f16', 'f16', 'fa18', 'fa18', 'f15', 'f22'][k], ac = this.models.aircraft(key);
      ac.position.set(tx + TAXIWAY_WIDTH + 45, ay0 + 90 + k * 48, this.models.types[key].gearHeight);
      ac.rotation.z = Math.PI / 2;
      g.add(ac); this.parkedDecor.push(ac);
    }
    // runway edge, threshold and approach lights
    const lamp = (px, py, color, size) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false }));
      s.position.set(px, py, 0.6); s.scale.set(size, size, 1); g.add(s);
    };
    for (let y = -hl; y <= hl; y += 60) for (const s of [-1, 1]) lamp(s * (RUNWAY_WIDTH / 2 + 2), y, 0xfff2cc, 3);
    for (const s of [-1, 1]) for (let k = 0; k < 6; k++) { lamp(s * (3 + k * 3.5), -hl - 2, 0x4cff66, 3); lamp(s * (3 + k * 3.5), hl + 2, 0x4cff66, 3); }
    for (let d = 1; d <= 10; d++) for (let k = -3; k <= 3; k++) lamp(k * 3, -hl - d * 60, 0xffffe0, 2.5);
    this.airfieldGroup = g;
    g.traverse((o) => { if (o.isMesh) o.receiveShadow = true; });
    this.scene.add(g);
  }

  // ------------------------------------------------------------------- events
  rand3(s) { const r = this.world.rnd; return V(r.uniform(-s, s), r.uniform(-s, s), r.uniform(-s, s)); }
  handleEvent(kind, d) {
    const fx = this.fx, R = Math.random;
    if (kind === 'explosion' && d.ground && this.landmarks) this.landmarks.boom(d.pos, d.size || 1, d.kind);          // (the town: cityfx.js)
    if (kind === 'explosion') fx.explosion(d.pos, d.size || 1, { ground: d.ground, kind: d.kind, linger: d.smoke || (d.kind === 'crash' ? 24 : d.kind === 'strike' ? 15 : 0) });
    else if (kind === 'tankfire') {                    // a tank fires: a tongue of flame, the dust it kicks up, a drifting puff
      if (this.camera.position.distanceTo(d.pos) > 9000) return;
      const k = d.small ? 0.5 : 1;
      this.fire.spawn(d.pos, null, 0.1, [2.5 * k, 8 * k], [[1, 0.8, 0.45, 0.95], [1, 0.4, 0.12, 0]], 0, 0, { frame: FRAME.STAR, rot: R() * 6.28 });
      this.fire.spawn(add(d.pos, mul(d.dir, 3 * k)), mul(d.dir, 24), 0.12, [2 * k, 6 * k], [[1, 0.65, 0.3, 0.8], [0.9, 0.3, 0.1, 0]], 0, 0, { frame: FRAME.FIRE, rot: R() * 6.28 });
      for (let i = 0; i < (this.quality === 'low' ? 1 : 3); i++) this.smoke.spawn(add(d.pos, mul(d.dir, 2 + i * 2)), add(mul(d.dir, 9), this.rand3(2)), 3 + R() * 2, [2 * k, 9 * k], [[0.72, 0.7, 0.66, 0.55], [0.75, 0.73, 0.7, 0]], 1.4, 0.2, { grow: 1.6 });
    }
    else if (kind === 'kill') {
      // a jet blown up in the air (not one flown into the ground): a moment after the hit its fuel goes up
      const v = d.victim;
      // (a dead pilot, a lost wing or tail: the jet falls whole - or what is left of it - and burns on the ground)
      if (v && d.weapon !== 'crash' && !v.crashed && !['pilot', 'wing', 'tail'].includes(d.cause)) fx.later(0.1, () => { if (!v.crashed) this.breakAircraft(v); });
    } else if (kind === 'hit') {
      if (!d.missile) fx.hit(d.pos, d.target && d.target.vel);
      // a hole where it went in (damage.js / damagefx.js), on jets near enough to see it
      const v = d.at && d.target && this.visuals.get(d.target);
      if (v && !v.broken && this.camera.position.distanceTo(d.target.pos) < 2500) {
        const big = d.frag ? 0.6 : 0.85 + Math.min(0.4, ((d.shooter && d.shooter.gun && d.shooter.gun.spec.damage) || 9) / 45);
        addHole(v, d.at, d.dir || null, big);
      }
    }
    else if (kind === 'impact') fx.impact(d.pos);
    else if (kind === 'ghit') { fx.hit(d.pos, null); if (Math.random() < 0.3) fx.impact(d.pos); }
    else if (kind === 'chaff') for (let i = 0; i < 3; i++) this.smoke.spawn(d.chaff.pos, add(mul(d.chaff.vel, 0.2), this.rand3(4)), d.chaff.life, [2, 12], [[0.75, 0.78, 0.82, 0.35], [0.8, 0.82, 0.85, 0]], 1.5, 0, { frame: FRAME.WISP });
    else if (kind === 'launch' && d.missile && d.missile.ag) {
      // a rocket off its pod: a short flash and a puff of smoke
      const m = d.missile;
      this.fire.spawn(m.pos, m.vel, 0.08, [3, 7], [[1, 0.9, 0.7, 0.8], [1, 0.5, 0.2, 0]], 0, 0, { frame: FRAME.STAR, rot: R() * 6.28 });
      for (let i = 0; i < 3; i++) this.smoke.spawn(m.pos, add(mul(m.vel, 0.85), this.rand3(4)), 1.2 + R(), [1.5, 6], [[0.9, 0.9, 0.9, 0.55], [0.93, 0.93, 0.93, 0]], 2, 0.2, { grow: 1.5 });
    } else if (kind === 'launch') {
      const m = d.missile;
      this.fire.spawn(m.pos, m.vel, 0.12, [6, 16], [[1, 0.92, 0.72, 0.9], [1, 0.5, 0.2, 0]], 0, 0, { frame: FRAME.STAR, rot: R() * 6.28 });
      for (let i = 0; i < 9; i++) this.smoke.spawn(m.pos, add(mul(m.vel, 0.82), this.rand3(9)), 2 + 1.4 * R(), [3, 13], [[0.9, 0.9, 0.9, 0.7], [0.93, 0.93, 0.93, 0]], 2, 0.3, { grow: 1.6 });
    }
  }
  explosion(pos, size, ground) { this.fx.explosion(pos, size, { ground }); }
  // a jet blown apart: its model is cut into the nose, the engine section, the wings, the stabilisers and the
  // fin(s); the fuselage stays on the falling wreck (it keeps flying with the simulation), the rest tumble down
  // burning among a shower of shards; the fuel in the wings goes up a moment later; the pilot ejects
  breakAircraft(ac) {
    const fx = this.fx, v = this.visuals.get(ac), cam = this.camera.position;
    const far = Math.hypot(ac.pos.x - cam.x, ac.pos.y - cam.y, ac.pos.z - cam.z) > 7000;
    if (!v || v.broken || far) { fx.breakup(ac.pos, ac.vel, WRECK, true); return; }
    const root = v.root, p0 = root.position.clone(), q0 = root.quaternion.clone();
    const split = splitOf(v);
    v.broken = true; v.outside.visible = false;
    if (v.holes) v.holes.visible = false;
    const gone = new Set([...(v.lost || [])].flatMap((p) => PIECES[p] || []));
    const hulk = groupOf(split.center);
    hulk.traverse((o) => o.layers.set(v.layer));
    root.add(hulk); v.hulk = hulk;
    fx.breakup(p0, ac.vel, WRECK);
    const R = Math.random;
    for (const pc of split.pieces) {
      if (gone.has(pc.name)) continue;
      const kind = pc.name.replace(/[LR]$/, ''), P = PIECE[kind] || PIECE.fin;
      const at = pc.pivot.clone().applyQuaternion(q0).add(p0);
      const out = pc.pivot.clone().normalize().applyQuaternion(q0);
      const vel = ac.vel.clone().multiplyScalar(0.78 + 0.12 * R()).addScaledVector(out, P.kick + 16 * R()).add(V(0, 0, 4 + 10 * R()));
      // wings and stabilisers flutter about their span, the rest tumble any way
      const axis = P.flutter ? V(1, (R() - 0.5) * 0.6, (R() - 0.5) * 0.6).applyQuaternion(q0) : V(R() - 0.5, R() - 0.5, R() - 0.5);
      const w = this.wrecks.add(pc, at, q0, vel, axis, (P.spin[0] + P.spin[1] * R()) * (R() < 0.5 ? -1 : 1),
        { burn: P.burn[0] + P.burn[1] * R(), drag: P.drag });
      if (kind === 'wing') fx.later(0.12 + 0.25 * R(), () => fx.explosion(w.obj.position.clone(), 1.5, { kind: 'kill', trails: 2, debris: 5, colors: WRECK, vel: w.v }));
    }
    // the crew get out: a seat for each, fired up out of the cockpit, then the parachute (an airliner has no seats)
    if (!ac.ejected && v.type.eye && ac.spec.model !== 'liner') {
      for (const eye of [v.type.eye, v.type.eyeRear]) {
        if (!eye) continue;
        const up = V(0, 0, 1).applyQuaternion(q0), at = eye.clone().applyQuaternion(q0).add(p0).addScaledVector(up, 1.5);
        const c = new Parachute(this.scene, at, ac.vel.clone().multiplyScalar(0.55), up, ac.isPlayer ? ac.outfit : null);
        c.vel.z = Math.max(c.vel.z, 25);
        this.chutes.push(c);
        if (eye === v.type.eyeRear) c.t = -0.35;              // the back seat goes a moment later
      }
      while (this.chutes.length > 12) this.chutes.shift().dispose();
    }
  }
  // the damaged parts of a jet changed (damage.js): tear off what is lost, mend a repaired jet
  syncDamage(ac, v) {
    v.dmv = ac.dm.version;
    const P = ac.dm.parts, lost = v.lost || (v.lost = new Set());
    const anyLost = Object.values(P).some((p) => p.lost);
    if (!anyLost && lost.size) { mendAll(v); lost.clear(); }
    if (Object.values(P).every((p) => p.hp >= 1 && !p.fire)) clearHoles(v);
    if (v.broken) return;
    for (const name of Object.keys(PIECES)) {
      if (!P[name] || !P[name].lost || lost.has(name)) continue;
      lost.add(name);
      const far = this.camera.position.distanceTo(ac.pos) > 7000;
      const pieces = tearOff(v, name);
      if (far) continue;
      const q0 = v.root.quaternion.clone(), p0 = v.root.position.clone(), R = Math.random;
      for (const pc of pieces) {
        const kind = pc.name.replace(/[LR]$/, ''), Pc = PIECE[kind] || PIECE.fin;
        const at = pc.pivot.clone().applyQuaternion(q0).add(p0);
        const out = pc.pivot.clone().normalize().applyQuaternion(q0);
        // it falls behind at once (it lost its lift and has all the drag) and flutters about its span
        const vel = ac.vel.clone().multiplyScalar(0.85).addScaledVector(out, 6 + 6 * R()).add(V(0, 0, 3 * R()));
        const axis = Pc.flutter ? V(1, (R() - 0.5) * 0.6, (R() - 0.5) * 0.6).applyQuaternion(q0) : V(R() - 0.5, R() - 0.5, R() - 0.5);
        this.wrecks.add(pc, at, q0, vel, axis, (Pc.spin[0] + Pc.spin[1] * R()) * (R() < 0.5 ? -1 : 1), { burn: kind === 'wing' ? 4 + 4 * R() : 0.4, drag: Pc.drag * 1.6 });
        // where it tore: sparks, shards of skin and a puff of dark smoke (no fireball: nothing blew up)
        for (let i = 0; i < 3; i++) this.fx.hit(at.clone().addScaledVector(out, -1.5 - i), ac.vel, true);
      }
    }
  }
  // where a damaged part's smoke, fire and fuel mist come from, in the jet's frame
  partPoint(ac, v, part) {
    const t = v.type;
    if (part.startsWith('engine') && t.nozzles.length) {
      const ns = part === 'engineL' ? t.nozzles.filter((n) => n.x < 0) : part === 'engineR' ? t.nozzles.filter((n) => n.x >= 0) : t.nozzles;
      const list = ns.length ? ns : t.nozzles;
      return list.reduce((a, n) => a.add(n.clone().multiplyScalar(1 / list.length)), V()).add(V(0, 0.6, 0));
    }
    if ((part === 'wingL' || part === 'wingR') && t.wingtips && t.wingtips[0]) return t.wingtips[part === 'wingL' ? 0 : 1].clone().multiplyScalar(0.45);
    return partCentre(ac.spec, part);
  }
  // the seats and parachutes of crews that got out: a rocket ride up, the canopy, the drift down
  updateChutes(dt) {
    const keep = [];
    for (const c of this.chutes) {
      if (c.t < 0) { c.t += dt; c.group.visible = false; keep.push(c); continue; }
      c.group.visible = true;
      c.update(dt, this.terrain);
      if (c.t < 0.5) {                                          // the seat's rocket
        this.fire.spawn(c.pos, null, 0.08, [2.5, 1], [[1, 0.85, 0.5, 1], [1, 0.45, 0.1, 0]], 0, 0, { frame: FRAME.FIRE, rot: Math.random() * 6.28 });
        this.smoke.spawn(c.pos, null, 2.5, [1, 5], [[0.85, 0.85, 0.85, 0.6], [0.9, 0.9, 0.9, 0]], 0.5, 0.5, { frame: FRAME.WISP });
      }
      if (c.landed) c.down = (c.down || 0) + dt;
      if ((c.down || 0) > 20 || c.t > 240) { c.dispose(); continue; }
      keep.push(c);
    }
    this.chutes = keep;
  }

  // ------------------------------------------------------------------- update
  visualFor(ac) {
    let v = this.visuals.get(ac);
    if (v) return v;
    const type = this.models.types[ac.spec.model] || this.models.types.f16;
    const root = new THREE.Group(), outside = this.models.aircraft(type.key, ac.skin || null);
    root.add(outside);
    const stores = new Map(), bays = outside.userData.bays;
    if (type.spec.bays) {
      // F-22: the missiles hang inside the bays (glTF frame of the model) and ride out on their launchers
      bays.missiles = {};
      for (const st of ac.stations) {
        const m = this.models.bayMissile(st.spec.name);
        m.position.copy(bays.stores[st.number]); outside.userData.model.add(m);
        bays.missiles[st.number] = m; stores.set(st.number, m);
      }
    } else if (!type.spec.internal) {
      for (const st of ac.stations) {
        const m = this.models.missile(st.spec.name);
        m.position.copy(type.ref[`store_${st.number}`] || st.mount); outside.add(m); stores.set(st.number, m);
      }
    }
    // the afterburners: the flame (outer cone and hot core, stretched with the burner) and its shock diamonds
    const fp = type.flame || { r: 0.36 * (type.flameScale || 1), len: 10, col: 0xff8a3c, core: 0xfff0c8, diamonds: 4 };
    const [outerMat, coreMat] = this.models.flameMaterials(fp);
    const flames = type.nozzles.map((n) => {
      const flame = new THREE.Group(), body = new THREE.Group();
      body.add(new THREE.Mesh(this.models.flameGeo, outerMat), new THREE.Mesh(this.models.flameCoreGeo, coreMat));
      flame.add(body);
      const diamonds = [];
      for (let i = 0; i < fp.diamonds; i++) { const d = new THREE.Mesh(this.models.diamondGeo, this.models.diamondMat); flame.add(d); diamonds.push(d); }
      flame.userData = { body, diamonds, fp };
      flame.position.copy(n);
      root.add(flame);
      return flame;
    });
    const dark = !!ac.spec.drone, lamps = (dark ? [] : type.nav).map(([p, col]) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: col, blending: THREE.AdditiveBlending, depthWrite: false }));
      s.position.copy(p); s.scale.set(0.8, 0.8, 1); root.add(s); return s;
    });
    const strobes = (dark ? [] : type.strobes).map((p) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: 0xffffff, blending: THREE.AdditiveBlending, depthWrite: false }));
      s.position.copy(p); s.scale.set(1.3, 1.3, 1); root.add(s); return s;
    });
    this.scene.add(root);
    v = { root, outside, stores, flames, strobes, lamps, type, trail: 0, phase: Math.random() * 1.2, layer: 0 };
    if (type.eye && type.cockpit !== 'deck') {         // the crew under the canopy (seen from outside): the player in his own
      const env = this.models.env;                     // outfit and full detail, the others (and the back seaters) lighter
      v.pilot = buildPilot(ac.isPlayer ? ac.outfit : null, { env, low: !ac.isPlayer });
      v.pilot.position.copy(type.eye).add(type.cockpit === 'legacy' ? V(0, 1.12, -0.12) : V(0, -0.03, -0.04));      // the old F-16 model's eye is a little behind its seat
      root.add(v.pilot);
      if (type.eyeRear) {
        v.crew = buildPilot(null, { env, low: !ac.isPlayer });
        v.crew.position.copy(type.eyeRear).add(V(0, -0.03, -0.04));
        root.add(v.crew);
      }
    }
    this.visuals.set(ac, v);
    return v;
  }
  // the player's aircraft as the pilot sees it.  F-16: the old model with the detailed cockpit, shown only in
  // cockpit view; Super Hornet: its own model, cockpit included.  v.screens: the displays (mfd.js draws them).
  addInside(ac, v) {
    if (v.type.cockpit === 'self') { v.inside = null; v.screens = this.models.modelScreens(v.outside); return; }
    if (v.type.cockpit === 'deck') {                                     // a bomber's flight deck (flightdeck.js): its own model, the outside one is hidden
      const D = v.deck = buildDeck(v.type.key, this.models.env); v.inside = D.group; v.screens = this.models.modelScreens(D.group); D.group.visible = false; v.root.add(D.group); return;
    }
    const inside = this.models.cockpitAircraft(ac.livery);
    v.screens = {};
    for (const [k, m] of Object.entries(inside.userData.screens)) v.screens[k] = [m];
    v.insideStores = new Map();
    for (const st of ac.stations) {
      const m = this.models.cockpitMissile(st.key);
      m.position.set(...COCKPIT_STATIONS[st.number]); inside.add(m); v.insideStores.set(st.number, m);
    }
    inside.visible = false;
    v.root.add(inside);
    v.inside = inside;
  }
  // the parked jets (the base, the carrier deck) are drawn only when you are near them
  cullStatics() {
    const cp = this.camera.position, a = this.terrain.airfield;
    if (this.parkedDecor) {
      const near = Math.hypot(cp.x - a.x, cp.y - a.y) < 3200;
      for (const d of this.parkedDecor) d.visible = near && !d.userData.hide;
    }
    if (this.carrierParked) {
      if (!this._cvPos) this._cvPos = new THREE.Vector3();
      this.carrierParked.getWorldPosition(this._cvPos);
      this.carrierParked.visible = this.quality !== 'low' && Math.hypot(cp.x - this._cvPos.x, cp.y - this._cvPos.y) < 4500;
    }
  }
  update(dt, player) {
    this.time += dt; this.player = player;
    this.cullStatics();
    const w = this.world, present = new Set();
    for (const ac of w.aircraft) {
      present.add(ac);
      const v = this.visualFor(ac);
      const visible = !ac.crashed;
      v.root.visible = visible;
      if (!visible) continue;
      // beyond ~14 km a jet is one or two pixels: its 70-120 thousand triangles are not worth drawing
      const dist = ac === player ? 0 : Math.hypot(ac.pos.x - this.camera.position.x, ac.pos.y - this.camera.position.y, ac.pos.z - this.camera.position.z);
      if (dist > (ac.spec.bomber ? 26000 : 14000)) { v.root.visible = false; continue; }
      if (ac === player && !v.screens) this.addInside(ac, v);
      const inside = this.cockpitView && ac === player;
      const layer = inside ? 1 : 0;
      if (v.layer !== layer) {
        v.root.traverse((o) => o.layers.set(layer)); v.layer = layer;
        // the canopy glass seen from the pilot's seat: its tint and sky reflection lay a pale veil over the whole
        // view (a real canopy is clear from inside), so the glass is left out in the cockpit view
        v.root.traverse((o) => { if (o.isMesh && o.material && o.material.isMeshStandardMaterial && o.material.transparent) o.visible = !inside; });
      }
      v.outside.visible = !v.broken && (!inside || !v.inside);
      const crewed = ac.alive && !ac.ejected && dist < 900;          // (further off the crew is not worth drawing)
      if (v.pilot) v.pilot.visible = !inside && crewed;
      if (v.crew) v.crew.visible = crewed;                             // the back seater: the player sees him looking back
      if (v.inside) v.inside.visible = inside;
      if (v.deck && inside) v.deck.set(ac.controls, ac.fm.engine);
      v.root.position.copy(ac.pos); v.root.quaternion.copy(ac.quat);
      if (ac.dm && ac.dm.version !== v.dmv) this.syncDamage(ac, v);
      updateCut(v);
      for (const st of ac.stations) {
        const m = v.stores.get(st.number), mi = v.insideStores && v.insideStores.get(st.number);
        const hung = st.loaded || st.spec.ag === 'rocket';          // (an empty rocket pod stays on)
        if (m && !v.type.spec.bays) m.visible = hung;
        if (mi) mi.visible = hung;
      }
      this.models.setGear(v.outside, ac.fm.gearPos);
      const sag = ac.alive ? this.models.setWheels(v.outside, ac, dt, this.terrain) : 0;
      this.models.setCanopy(v.outside, ac, dt);
      if (!inside) v.root.position.z -= sag;                          // (in the cockpit the eye rides with the jet)
      if (v.type.spec.bays) this.models.setBays(v.outside, ac);
      else if (ac.spec.bomber) this.models.setBombBays(v.outside, ac.bayOpenAny || 0);
      const e = ac.engineSetting;
      const dmP = ac.dm ? ac.dm.parts : null;
      v.flames.forEach((flame, k) => {
        const n = v.type.nozzles[k], eng = dmP && (dmP.engine || (n && n.x < 0 ? dmP.engineL : dmP.engineR));
        if (ac.alive && e > 1 && !ac.spec.noAB && (!eng || eng.hp > 0)) {
          const { body, diamonds, fp } = flame.userData, sx = fp.sx || 1, sz = fp.sz || 1;
          const ab = clamp((e - 1) / 0.1, 0, 1), fl = 1 + 0.08 * Math.sin(this.time * 61 + k * 2.1) + 0.05 * Math.sin(this.time * 23 + k);
          const r = fp.r * (0.86 + 0.14 * ab), L = fp.r * fp.len * (0.45 + 0.55 * ab) * fl;
          flame.visible = true;
          body.scale.set(r / 0.46 * sx, L, r / 0.46 * sz);
          // the diamonds: about 1.2 nozzle diameters apart, fading down the flame; thin air (high up) washes them out
          const show = ab > 0.25 && ac.pos.z < 11000, gap = 2.4 * fp.r;
          diamonds.forEach((d, i) => {
            const y = (0.55 + i) * gap, f = 1 - y / (L * 0.9);
            d.visible = show && f > 0.05;
            if (!d.visible) return;
            const w = r * (0.34 - 0.12 * (i / diamonds.length)) * (0.9 + 0.1 * Math.sin(this.time * 47 + i * 1.7 + k)) * Math.min(1, f * 2.2);
            d.position.set(0, -y, 0); d.scale.set(w * sx, w * 1.5, w * sz);
          });
        } else flame.visible = false;
      });
      if (ac.alive) {
        for (const model of [v.outside, v.inside]) {
          if (model) animateSurfaces(model.userData.parts, dt, ac.controls, ac.fm.alpha / DEG, ac.fm.flaps, ac.controls.airbrake && !ac.onGround ? 1 : 0, ac.onGround);
        }
        const prop = v.outside.userData.model && v.outside.userData.model.userData.prop;
        if (prop) {                                                                       // T-6 propeller
          const turn = dt * (12 + 45 * Math.min(1, ac.engineSetting));
          if (prop.userData.glb) prop.rotateX(turn); else prop.rotation.y += turn;
        }
        const props = v.outside.userData.model && v.outside.userData.model.userData.props;
        if (props) for (const q of props) q.o.rotation.y += q.dir * dt * 38;                  // a bomber's contra-rotating pairs
        const rot = v.outside.userData.model && v.outside.userData.model.userData.rotors; if (rot) for (const q of rot) q.o.rotation.z += q.dir * dt * 27;          // helicopters
        const ph = (this.time + v.phase) % 1.2;
        for (const s of v.strobes) s.visible = ph < 0.06 || (ph > 0.18 && ph < 0.24);
      } else for (const s of v.strobes) s.visible = false;
      this.aircraftEffects(ac, v, dt);
    }
    for (const [ac, v] of [...this.visuals]) if (!present.has(ac)) { this.scene.remove(v.root); this.visuals.delete(ac); }

    const mp = new Set();
    for (const m of w.missiles) {
      mp.add(m);
      let mv = this.missileVis.get(m);
      if (!mv) { mv = { mesh: this.models.missile(m.spec.name), last: copy(m.pos) }; this.scene.add(mv.mesh); this.missileVis.set(m, mv); }
      mv.mesh.position.copy(m.pos);
      mv.mesh.quaternion.setFromUnitVectors(V(0, 1, 0), m.dir);
      if (m.burning) {
        // the motor: a white-hot flame streak with a glow, and a thick smoke trail that spreads and drifts
        const tail = add(m.pos, mul(m.dir, -m.spec.length / 2));
        this.fire.spawn(tail, m.vel, 0.05, [4.5, 3], [[1, 0.9, 0.72, 0.9], [1, 0.55, 0.25, 0]], 0, 0, { frame: FRAME.GLOW });
        this.fx.streaks.add(tail, add(tail, mul(m.dir, -7)), MOTOR_HEAD, MOTOR_TAIL, 0.55, 2.4);
        const step = mv.last.distanceTo(tail), k = m.spec.smoke;
        if (step > 5) {
          const n = Math.min(Math.floor(step / 5), 24);
          for (let j = 0; j < n; j++) {
            const p = mv.last.clone().lerp(tail, (j + 1) / n);
            this.smoke.spawn(p, add(this.rand3(1.2), V(0, 0, 0.3)), 7 + 4 * Math.random(), [1.6, 8 + 6 * Math.random()],
              [[0.96, 0.96, 0.96, 0.78 * k, 0], [0.93, 0.93, 0.93, 0.5 * k, 0.3], [0.95, 0.95, 0.95, 0, 1]], 0.5, 0.12, { grow: 1.7 });
          }
          mv.last = copy(tail);
        }
      }
    }
    for (const [m, mv] of [...this.missileVis]) if (!mp.has(m)) { this.scene.remove(mv.mesh); this.missileVis.delete(m); }
    // the ground targets (strike, test flight): built when the world gets them, drawn at the world's time (replay too)
    if (w.ground !== this.groundSrc) {
      if (this.groundView) this.groundView.dispose();
      this.groundView = w.ground ? new GroundView(w.ground, this.scene, this.terrain, this) : null; this.groundSrc = w.ground;
    }
    if (this.landmarks) this.landmarks.update(this.camera.position, this.quality === 'low', this.stars.visible, w.time, this.camera, this.quality, w.ground);
    if (this.groundView) this.groundView.update(w.time, this.lodPoint || this.camera.position);          // (lodPoint: what the targeting camera looks at)

    for (const f of w.flares) {
      const k = f.intensity / f.peak;
      this.fire.spawn(f.pos, null, 0.06, [7 * k + 1.5, 5 * k + 1], [[1, 0.97, 0.88, 1], [1, 0.72, 0.42, 0.6]]);
      if (Math.random() < 0.3) this.fire.spawn(f.pos, null, 0.05, [9 * k + 2, 6 * k + 2], [[1, 0.9, 0.7, 0.6], [1, 0.6, 0.3, 0]], 0, 0, { frame: FRAME.STAR, rot: Math.random() * 6.28 });
      if (Math.random() < 0.5) this.smoke.spawn(f.pos, null, 2.5, [1, 5], [[0.95, 0.95, 0.95, 0.4], [1, 1, 1, 0]], 0, 0.2, { frame: FRAME.WISP });
    }
    // tracers: thick glowing streaks, white-hot at the head
    const st = this.fx.streaks;
    for (const b of w.bullets) {
      if (!b.tracer) continue;
      const tc = (b.owner && b.owner.tracerColor) || TRACER;
      let c = TRACER_COLS.get(tc);
      if (!c) { c = [[tc[0], tc[1], tc[2], 1], [tc[3], tc[4], tc[5], 0.75]]; TRACER_COLS.set(tc, c); }
      st.add(b.pos, add(b.pos, mul(b.vel, -0.024)), c[0], c[1], 0.42, 2.1);
    }
    this.wrecks.update(dt, this.terrain);
    this.updateChutes(dt);
    this.fx.update(dt, this.renderer.domElement.height / (2 * Math.tan(this.camera.fov * DEG / 2)));
    this.sky.position.copy(this.camera.position);
  }
  // Shaders are compiled the first time a material is drawn. The afterburner flame, missiles in the air and
  // the cockpit pass would otherwise compile in the middle of the game and freeze it for a moment.
  compileAll() {
    const shown = [];
    this.scene.traverse((o) => { if (!o.visible) { shown.push(o); o.visible = true; } });
    for (const layer of [0, 1]) { this.camera.layers.enable(layer); }
    this.renderer.compile(this.scene, this.camera);
    this.camera.layers.set(0);
    for (const o of shown) o.visible = false;
  }
  // a real-world map (world.js info) - with a Google key, the photorealistic 3D tiles over it
  setGeo(info) {
    if (this.landmarks) { this.landmarks.dispose(); this.landmarks = null; }
    if (info && !this.googleKey) this.landmarks = new Landmarks(this.scene, this.terrain, info, this.groundTex && this.groundTex.image, this);          // (Google's 3D cities have their own)
    if (this.gtiles) { this.gtiles.dispose(); this.gtiles = null; }
    this.geo = info;
    if (info && this.googleKey) this.gtiles = new GoogleTiles(this, this.googleKey, info, this.quality);
  }
  setGoogleKey(key) {
    if (key === this.googleKey) return;
    this.googleKey = key;
    if (this.geo) this.setGeo(this.geo);
  }
  render() {
    const r = this.renderer, cam = this.camera;
    // post-processing on: the scene goes into the linear HDR picture; three.js (r149) would apply the tone
    // curve there too, so it is switched off for the scene and applied once at the end (post.js)
    const post = this.post.begin(), tm = r.toneMapping;
    if (post) r.toneMapping = THREE.NoToneMapping;
    if (this.warmup) { this.warmup = false; this.compileAll(); }
    const now = performance.now(), dt = Math.min(0.1, (now - (this.lastRender || now)) / 1000);
    this.lastRender = now;
    if (this.gtiles) this.gtiles.update(dt, cam, r);
    this.time += 0;                                    // (the waves move with the wall clock)
    if (this.waterTex) this.waterTex.offset.set((now * 0.0000035) % 1, (now * 0.0000021) % 1);
    this.atmo.update(cam, now / 1000);
    FOG.cam.x = cam.position.x; FOG.cam.y = cam.position.y; FOG.cam.z = cam.position.z;
    CLOUD.cam.value.copy(cam.position);
    if (this.cloudMesh && this.clouds.visible && this.cloudMesh.visible) this.sortClouds(cam.position);
    const sd = this.sunDir || SUN_DIR;
    CLOUD.sunWorld.value.copy(sd); CLOUD_SHADOW.cSun.value.copy(sd);
    CLOUD.sunView.value.copy(sd).transformDirection(cam.matrixWorldInverse);
    if (this.shadowBox) {                              // the shadow box: around the point 40 % of the way into it
      const f = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion).multiplyScalar(this.shadowBox * 0.4).add(cam.position);
      const s = this.sunLight, step = this.shadowBox * 2 / s.shadow.mapSize.x;
      f.set(Math.round(f.x / step) * step, Math.round(f.y / step) * step, Math.round(f.z / step) * step);
      s.target.position.copy(f); s.position.copy(this.sunDir || SUN_DIR).multiplyScalar(1500).add(f);
      s.target.updateMatrixWorld();
    }
    this.weatherFx.update(dt, cam, this.clouds && this.clouds.visible ? this.cloudBlobs : null, this.cockpitView);
    if (this.vclouds.group.visible) this.vclouds.update(cam, sd, this.cloudLight.sun, this.cloudLight.amb, CLOUD.flash.value, CLOUD.flashR.value, now / 1000);
    r.autoClear = true;
    r.render(this.scene, cam);
    if (this.cockpitView) this.renderCockpit(r, cam);
    if (this.pip) {                                    // (no volumetric clouds in the hit camera's little picture)
      const vg = this.vclouds.group, vv = vg.visible;
      vg.visible = false; this.weatherFx.hide(true); this.renderPip(r, post); this.weatherFx.hide(false); vg.visible = vv;
    }
    if (post) { r.toneMapping = tm; this.post.end(); }
  }
  // The hit camera: a small picture of the jet the player has just hit (game.js sets this.pip, hud.js draws the
  // frame round it). It goes into the same HDR picture as the scene, so it gets the same shaders (nothing new
  // to compile mid-game), the same bloom and grade; without post-processing straight onto the screen.
  renderPip(r, post) {
    const p = this.pip, ac = p.target, v = ac && this.visuals.get(ac), rc = p.rect;
    if (!v || ac.crashed || !rc) return;
    const cam = this.pipCam || (this.pipCam = new THREE.PerspectiveCamera(30, 1.6, 0.5, this.camera.far));
    const L = layoutOf(ac.spec), size = Math.max(8, L.len, L.span * 0.9), d = size * 1.75;
    // a rear quarter on the side the player shot from, turning slowly towards the beam
    const f = new THREE.Vector3(0, 1, 0).applyQuaternion(ac.quat);
    const a = Math.atan2(f.y, f.x) + Math.PI - p.side * (0.75 + 0.18 * Math.min(p.age, 4)), e = 0.3;
    cam.position.set(Math.cos(e) * Math.cos(a), Math.cos(e) * Math.sin(a), Math.sin(e)).multiplyScalar(d).add(ac.pos);
    cam.up.set(0, 0, 1); cam.lookAt(PIP_LOOK.set(0, 0, -0.2 * size).add(ac.pos));   // (a little below it: the jet sits above the text)
    cam.aspect = rc.w / rc.h; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    // the world's camera-bound uniforms follow this camera for the pass
    const keep = { fx: FOG.cam.x, fy: FOG.cam.y, fz: FOG.cam.z, cl: CLOUD.cam.value.clone(), sv: CLOUD.sunView.value.clone(),
      sky: this.sky.position.clone(), sp: this.atmo.uniforms.skyP.value.y, vis: v.root.visible, pil: v.pilot && v.pilot.visible };
    FOG.cam.x = cam.position.x; FOG.cam.y = cam.position.y; FOG.cam.z = cam.position.z;
    CLOUD.cam.value.copy(cam.position);
    CLOUD.sunView.value.copy(this.sunDir || SUN_DIR).transformDirection(cam.matrixWorldInverse);
    this.sky.position.copy(cam.position); this.atmo.uniforms.skyP.value.y = cam.position.z;
    v.root.visible = true;
    if (v.pilot) v.pilot.visible = ac.alive && !ac.ejected;
    const auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    const css = r.getSize(PIP_SIZE), tgt = post ? this.post.hdr : null;
    if (tgt) {
      const k = tgt.width / css.x, x = Math.round(rc.x * k), y = Math.round((css.y - rc.y - rc.h) * k), w = Math.round(rc.w * k), h = Math.round(rc.h * k);
      tgt.viewport.set(x, y, w, h); tgt.scissor.set(x, y, w, h); tgt.scissorTest = true;
      r.setRenderTarget(tgt);
      r.render(this.scene, cam);
      tgt.viewport.set(0, 0, tgt.width, tgt.height); tgt.scissor.set(0, 0, tgt.width, tgt.height); tgt.scissorTest = false;
      r.setRenderTarget(tgt);
    } else {
      const y = css.y - rc.y - rc.h;
      r.setViewport(rc.x, y, rc.w, rc.h); r.setScissor(rc.x, y, rc.w, rc.h); r.setScissorTest(true);
      r.render(this.scene, cam);
      r.setScissorTest(false); r.setViewport(0, 0, css.x, css.y);
    }
    r.shadowMap.autoUpdate = auto;
    FOG.cam.x = keep.fx; FOG.cam.y = keep.fy; FOG.cam.z = keep.fz;
    CLOUD.cam.value.copy(keep.cl); CLOUD.sunView.value.copy(keep.sv);
    this.sky.position.copy(keep.sky); this.atmo.uniforms.skyP.value.y = keep.sp;
    v.root.visible = keep.vis;
    if (v.pilot) v.pilot.visible = keep.pil;
  }
  // the own jet in the cockpit view: a second pass on layer 1 with a tiny near plane
  renderCockpit(r, cam) {
    const cc = this.cockpitCam;
    cc.position.copy(cam.position); cc.quaternion.copy(cam.quaternion);
    const vw = cam.view && cam.view.enabled ? cam.view : null;
    if (cc.fov !== cam.fov || cc.aspect !== cam.aspect || (vw ? !cc.view || cc.view.offsetY !== vw.offsetY : cc.view && cc.view.enabled)) {
      cc.fov = cam.fov; cc.aspect = cam.aspect;
      if (vw) cc.setViewOffset(vw.fullWidth, vw.fullHeight, vw.offsetX, vw.offsetY, vw.width, vw.height);
      else cc.clearViewOffset();
      cc.updateProjectionMatrix();
    }
    cc.updateMatrixWorld();
    const bg = this.scene.background;
    this.scene.background = null;              // a colour background would force a clear of pass 1
    r.autoClear = false;
    r.clearDepth();
    r.render(this.scene, cc);
    r.autoClear = true;
    this.scene.background = bg;
  }
  aircraftEffects(ac, v, dt) {
    if (ac.crashed) return;
    const q = ac.quat;
    // the fires burn where the damaged part is (damage.js); a burning wreck without one burns at the tail
    const P = ac.dm ? ac.dm.parts : null, firePts = [];
    if (P) for (const [n, p] of Object.entries(P)) if (p.fire && !p.lost) firePts.push(this.partPoint(ac, v, n));
    if (ac.burning && !firePts.length) firePts.push(v.type.tail);
    for (const lp of firePts) {                        // the flames licking back from the fire
      const at = add(ac.pos, xform(q, lp));
      this.fx.streaks.add(at, add(at, mul(ac.vel, -0.05)), BURN_HEAD, BURN_TAIL, 2.2, 3);
    }
    v.trail -= dt;
    if (v.trail <= 0) {
      v.trail = 0.04;
      const R = Math.random, last = v.lastFire || (v.lastFire = []);
      firePts.forEach((lp, i) => {
        const at = add(ac.pos, xform(q, lp));
        // (orange, not near-white: overlapping puffs and the bloom would wash a pale yellow out; smaller on
        // the player's own jet, whose fire streams straight at the chase camera)
        const k = ac === this.player ? 0.7 : 1;
        along(last[i], at, 5, 3, (p) => this.fire.spawn(p, mul(ac.vel, 0.7), 0.38 + 0.18 * R(), [3.8 * k, (8 + 3 * R()) * k], [[1, 0.68, 0.3, 0.9], [0.95, 0.36, 0.07, 0.7, 0.4], [0.35, 0.08, 0.02, 0]], 3, 0,
          { frame: FRAME.FIRE, grow: 1.5, rot: R() * 6.28, spin: (R() - 0.5) * 3 }));
        along(last[i], at, 7, 4, (p) => this.smoke.spawn(p, mul(ac.vel, 0.5), 8 + 3 * R(), [5, 26 + 8 * R()], [[0.1, 0.09, 0.09, 0.85], [0.22, 0.21, 0.2, 0.5, 0.4], [0.32, 0.32, 0.32, 0]], 2, 0.4, { grow: 1.4 }));
        last[i] = at;
      });
      last.length = firePts.length;
      let smoked = firePts.length > 0;
      if (P) {
        for (const [n, p] of Object.entries(P)) {
          if (p.lost || p.fire) continue;
          // a shot-up engine smokes, darker the worse it is; a dead one trails a thin dark wisp
          if (n.startsWith('engine') && p.hp < 0.6) {
            const k = 1 - p.hp / 0.6, at = add(ac.pos, xform(q, this.partPoint(ac, v, n))), c = 0.42 - 0.25 * k;
            this.smoke.spawn(at, mul(ac.vel, 0.5), 3 + 3 * k, [1.5, 7 + 7 * k], [[c, c, c, 0.35 + 0.4 * k], [c + 0.15, c + 0.15, c + 0.15, 0]], 2, 0.2, { grow: 1.3 });
            smoked = true;
          }
          // a leaking tank: a thin white mist of fuel streaming back
          if (p.leak > 0.25) {
            const at = add(ac.pos, xform(q, this.partPoint(ac, v, n)));
            this.smoke.spawn(at, mul(ac.vel, 0.75), 1.6 + Math.min(2, p.leak * 0.25), [0.5, 2.5 + Math.min(4, p.leak * 0.5)], [[0.92, 0.93, 0.95, Math.min(0.45, 0.12 + p.leak * 0.05)], [0.95, 0.95, 0.96, 0]], 1.5, 0, { frame: FRAME.WISP });
          }
        }
      }
      if (!smoked && ac.damaged) this.smoke.spawn(add(ac.pos, xform(q, v.type.tail)), mul(ac.vel, 0.5), 3.5, [2, 10], [[0.45, 0.45, 0.45, 0.5], [0.6, 0.6, 0.6, 0]], 2);
    }
    if (!ac.alive) return;
    // contrails high up, from every engine
    if (this.quality !== 'low' && ac.pos.z > 7200 && ac.speed > 140) {
      v.contrail = (v.contrail || 0) - dt;
      if (v.contrail <= 0) {
        v.contrail = 0.07;
        const k = Math.min(1, (ac.pos.z - 7200) / 1500) * 0.5;
        for (const n of v.type.nozzles) this.smoke.spawn(add(ac.pos, xform(q, add(n, V(0, -5, 0)))), mul(ac.vel, 0.05), 7, [1.4, 8], [[1, 1, 1, k], [1, 1, 1, 0]]);
      }
    }
    // vapour cone right at the speed of sound in denser air
    const M = ac.fm.mach;
    if (M > 0.965 && M < 1.035 && ac.pos.z < 9000) {
      const a = 0.4 * (1 - Math.abs(M - 1) / 0.035), mid = add(ac.pos, mul(ac.forward, -1.5));
      for (let i = 0; i < 4; i++) {
        const ang = this.world.rnd() * Math.PI * 2;
        const pp = add(mid, add(mul(ac.fm.right, Math.cos(ang) * 3.4), mul(ac.fm.up, Math.sin(ang) * 2.6)));
        this.smoke.spawn(pp, mul(ac.vel, 0.97), 0.16, [2.4, 4.2], [[1, 1, 1, a], [1, 1, 1, 0]]);
      }
    }
    const alpha = ac.fm.alpha / DEG;
    if (alpha > 13 && ac.speed > 70) {
      const a = 0.38 * Math.min(1, (alpha - 13) / 9);
      for (const s of v.type.vapor) this.smoke.spawn(add(ac.pos, xform(q, s)), mul(ac.vel, 0.9), 0.45, [0.7, 2.8], [[1, 1, 1, a], [1, 1, 1, 0]], 1.5);
    }
    if (ac.fm.gLoad > 5.5 && ac.speed > 120) {
      const a = Math.min(0.45, (ac.fm.gLoad - 5.5) * 0.12);
      for (const t of v.type.wingtips) this.smoke.spawn(add(ac.pos, xform(q, t)), mul(ac.vel, 0.85), 0.7, [0.5, 1.4], [[1, 1, 1, a], [1, 1, 1, 0]], 2);
    }
    if (ac.gun.firing) {                               // muzzle flash: a flickering star, a glow and gun smoke
      const gp = add(ac.pos, xform(q, add(v.type.gun, V(0, 0.6, 0)))), R = Math.random;
      this.fire.spawn(gp, ac.vel, 0.045, [2.4 + 1.6 * R(), 4.5], [[1, 0.93, 0.66, 1], [1, 0.55, 0.15, 0]], 0, 0, { frame: FRAME.STAR, rot: R() * 6.28 });
      this.fire.spawn(gp, ac.vel, 0.06, [5, 7], [[1, 0.75, 0.4, 0.35], [1, 0.45, 0.1, 0]]);
      v.gunSmoke = (v.gunSmoke || 0) - dt;
      if (v.gunSmoke <= 0) { v.gunSmoke = 0.04; this.smoke.spawn(gp, mul(ac.vel, 0.8), 1.3, [0.8, 5], [[0.85, 0.85, 0.85, 0.28], [0.9, 0.9, 0.9, 0]], 2.5, 0, { frame: FRAME.WISP }); }
    }
  }
}
