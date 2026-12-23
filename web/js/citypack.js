// The cities' buildings made in Blender (tools/blender/build_city.py): assets/city/<id>.bin holds the models of a city, sheet.jpg
// the facades all of them share, sheet_e.jpg the windows that are lit at night.  One material draws a whole town.
//   loadPack(id)   -> Promise of { kind: { geo, far, r } }, or null when the browser or the network cannot give it
//   citySheet(which)  -> the two pictures: 'sheet' (landmarks), 'blocks' (houses.js)
//   cityMaterial({ flood })  a material; .userData.night(0..1) switches its windows and floodlights on
const url = (name) => (window.DOGFIGHT_ASSETS && window.DOGFIGHT_ASSETS[name]) || `assets/${name}`;
const packs = {};
// the fires of the town (cityfx.js): x, y, z, strength; they light the walls near them
export const FIRES = { list: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, 0)) };
export function loadPack(id) {
  if (packs[id]) return packs[id]; if (typeof DecompressionStream === 'undefined') return Promise.resolve(null);
  return (packs[id] = (async () => {
    try {
      const r = await fetch(url(`city/${id}.bin`)); if (!r.ok) throw new Error(r.status);
      const b = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), n = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), out = {}; let o = 4 + n;
      for (const h of head) {
        const N = h.n, p = new Int16Array(b, o, N * 4), nn = new Int8Array(b, o + N * 8, N * 4), u = new Int16Array(b, o + N * 12, N * 2), c = new Uint8Array(b, o + N * 16, N * 4), I = new Uint32Array(b, o + N * 20, h.i); o += N * 20 + h.i * 4;
        const P = new Float32Array(N * 3), U = new Float32Array(N * 2), k = h.s / 32767; let r2 = 0, zt = 0; const bx = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < N; i++) { const x = P[i * 3] = p[i * 4] * k, y = P[i * 3 + 1] = p[i * 4 + 1] * k, z = P[i * 3 + 2] = p[i * 4 + 2] * k; U[i * 2] = u[i * 2] * h.us / 32767; U[i * 2 + 1] = u[i * 2 + 1] / 32767; r2 = Math.max(r2, x * x + y * y + z * z); if (z > zt) zt = z; if (x < bx[0]) bx[0] = x; if (y < bx[1]) bx[1] = y; if (x > bx[2]) bx[2] = x; if (y > bx[3]) bx[3] = y; }
        const make = (count) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', A.P); g.setAttribute('normal', A.N); g.setAttribute('uv', A.U); g.setAttribute('color', A.C); g.setIndex(A.I); g.setDrawRange(0, count); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Math.sqrt(r2)); return g; };
        const A = { P: new THREE.BufferAttribute(P, 3), N: new THREE.BufferAttribute(new Int8Array(nn), 4, true), U: new THREE.BufferAttribute(U, 2), C: new THREE.BufferAttribute(new Uint8Array(c), 4, true), I: new THREE.BufferAttribute(N < 65536 ? new Uint16Array(I) : new Uint32Array(I), 1) };
        out[h.k] = { geo: make(h.i), far: make(h.far), low: make(h.low || h.far), r: Math.sqrt(r2), top: zt, box: bx, n: h.i };
      }
      return out;
    } catch (e) { delete packs[id]; console.warn('city pack', id, String(e && e.message || e)); return null; }
  })());
}

const sheets = {};
export function citySheet(which = 'sheet') {
  if (sheets[which]) return sheets[which]; const wait = []; const grey = (v) => { const c = document.createElement('canvas'); c.width = c.height = 2; const g = c.getContext('2d'); g.fillStyle = v; g.fillRect(0, 0, 2, 2); return c; };
  const tex = (name, col) => { const t = new THREE.Texture(grey(col)); t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; t.needsUpdate = true; const im = new Image(); wait.push(new Promise((ok) => { im.onload = () => { t.dispose(); t.image = im; t.needsUpdate = true; ok(); }; im.onerror = ok; })); im.src = url(`city/${name}`); return t; };
  return (sheets[which] = { map: tex(`${which}.jpg`, '#a09a8e'), lit: tex(`${which}_e.jpg`, '#000'), ready: Promise.all(wait) });
}

// flood: lamps at the foot of the building light its walls at night (landmarks); without it only the windows shine
// bite: a hole blown in it (landmarks.js breakAt): [kind, x, y, size, height] kind 1 a crater from above, 2 a bridge cut in two, 3 its top gone
export function cityMaterial({ flood = 0, soot = false, sheet = 'sheet', bite = null } = {}) {
  const S = citySheet(sheet), m = new THREE.MeshLambertMaterial({ map: S.map, vertexColors: true, emissiveMap: S.lit, emissive: 0x000000, side: THREE.DoubleSide }), U = { uNight: { value: 0 }, uFlood: { value: flood }, uSoot: { value: soot ? 1 : 0 }, uWin: { value: 1 }, uFire: { value: FIRES.list }, uBite: { value: new THREE.Vector4(...(bite || [0, 0, 0, 0]).slice(0, 4)) }, uBiteH: { value: bite ? bite[4] || 0 : 0 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vCp; varying vec3 vCn; varying vec3 vCw;\nvoid main() {').replace('#include <begin_vertex>', '#include <begin_vertex>\n vCp = position; vCn = normal;\n#ifdef USE_INSTANCING\n vCw = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;\n#else\n vCw = (modelMatrix * vec4(position, 1.0)).xyz;\n#endif');
    s.fragmentShader = s.fragmentShader.replace('void main() {', `uniform float uNight, uFlood, uSoot, uWin, uBiteH; uniform vec4 uFire[6]; uniform vec4 uBite; varying vec3 vCp; varying vec3 vCn; varying vec3 vCw;
void main() {
 if (uBite.x > 0.0) { float w = 4.0 * sin(vCp.x * 0.31 + 1.0) * sin(vCp.y * 0.27) + 3.0 * sin(vCp.x * 0.83 + vCp.y * 0.71) + 1.6 * sin(vCp.x * 1.9 - vCp.y * 2.3); float d = distance(vCp.xy, uBite.yz);
  if (uBite.x < 1.5) { if (vCp.z > 2.5 + max(0.0, d + w - uBite.w * 0.4) * 1.5 + w * 0.3) discard; } else if (uBite.x < 2.5) { if (abs(vCp.y - uBite.z) + w * 0.6 < uBite.w && vCp.z > -6.0) discard; } else if (vCp.z > uBiteH + w * 1.4 + (vCp.x - uBite.y) * 0.35) discard; }`)
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.rgb * 2.0;\n if (uSoot > 0.0) { float q = sin(vCp.x * 0.23 + 1.7) * sin(vCp.y * 0.19) + 0.6 * sin(vCp.z * 0.31 + vCp.x * 0.11); diffuseColor.rgb *= mix(vec3(0.30, 0.28, 0.27), vec3(0.62, 0.58, 0.55), smoothstep(-0.6, 0.9, q)); }')
      .replace('#include <emissivemap_fragment>', `if (uNight > 0.0) {
        vec3 w = texture2D(emissiveMap, vUv).rgb; totalEmissiveRadiance = w * uNight * uWin * (uSoot > 0.0 ? 0.06 : 1.0);
        if (uFlood < 0.0) totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.62, 0.3) * uNight * uWin * (0.34 * exp(-max(vCp.z, 0.0) / 7.0) + 0.02);          // (the glow of the street lamps)
        if (uFlood > 0.0) { vec3 n = normalize(vCn); float h = clamp(vCp.z / 90.0, 0.0, 1.0), k = (0.62 + 0.24 * n.x + 0.16 * n.y - 0.34 * max(n.z, 0.0)) * (1.12 - 0.5 * h); totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.72, 0.42) * k * uFlood * uNight * uWin; }
      }
      for (int i = 0; i < 6; i++) if (uFire[i].w > 0.0) { vec3 q = uFire[i].xyz - vCw; float r = length(q); totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.42, 0.13) * uFire[i].w * (0.25 + 0.75 * uNight) * exp(-r / 42.0); }`);
  };
  m.customProgramCacheKey = () => 'city'; m.userData.night = (v) => { U.uNight.value = v; m.emissiveIntensity = 1; }; m.userData.lights = (v) => { U.uWin.value = v; }; return m;
}
