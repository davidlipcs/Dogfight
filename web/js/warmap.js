// The war map: a table with the real world on it.  The land is a relief (NASA's Blue Marble picture, elevation and
// sea depth from the AWS terrain tiles, tools/build_warmap.py), the countries carry the colour of the power that
// holds them, a glowing line shows where the armies stand against each other, and the units of the war board
// (warboard.js) stand on it as painted miniatures (miniatures.js).
// This file is only the view: the camera, the picture, picking, the animation of a day.  What a click opens (the
// mission card, the tabs) is in warui.js.  x = longitude, z = -latitude, y = up; 1 unit = 1 degree.
import { opStep } from './ops.js';
import { POWERS, FRONTS, atWar } from './campaign.js';
import { GEO, loadGeo, boardOf, asset, GW, GH, CELL, LAT0, LAT1, PNAME, PIDX, DISPUTED, ownerIdx, cellOf, dlon, distDeg, sideRel, unitOf } from './warboard.js';
import { FIGURES, stand, merge } from './miniatures.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ease = (t) => t * t * (3 - 2 * t);
const EUROPE = [-26, 62, 72, 30], ASIA = [100, 150, 54, 4];           // the detail pictures: lon0, lon1, lat1, lat0
const HK = 0.3, HP = 0.85;                                            // relief: HK * (km ^ HP)
const lin = (hex) => new THREE.Color(hex).convertSRGBToLinear();
export const FRONT_VIEW = {                                           // where the camera goes for a front: lon, lat, distance
  baltic: [25.2, 57.2, 21], poland: [22.8, 52.6, 17], blacksea: [32.6, 43.9, 24], arctic: [23.5, 68.8, 30], hungary: [22.3, 48.0, 15], alaska: [-168.5, 63.6, 27], taiwan: [121.0, 24.0, 19],
  scs: [115.4, 14.0, 26], japan: [135.4, 40.0, 26], siberia: [133.2, 47.6, 24], atlantic: [-16, 61.4, 31], india: [78.8, 34.6, 18],
};
const CARRIER = /USS|Gaulle|HMS|Cavour|Fucsien|Santung|Liaoning|Juan Carlos|Trieszt|Nahimov/;
const loadImg = (src) => new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error(`nem tölthető be: ${String(src).slice(0, 60)}`)); i.src = src; });

export class WarMap {
  // host: the element it fills; o: { war, quality, onPick(sel), onHover(sel) }
  constructor(host, o) {
    this.host = host; this.o = o; this.w = o.war; this.q = o.quality || 'high'; this.low = this.q === 'low';
    this.canvas = document.createElement('canvas'); this.canvas.className = 'wm-gl';
    this.marks = document.createElement('div'); this.marks.className = 'wm-marks';
    host.append(this.canvas, this.marks);
    this.view = { x: 24, z: -47, dist: 150, yaw: 0, pitch: 1.0 }; this.goal = { ...this.view };
    this.tok = new Map(); this.sel = null; this.hov = null; this.time = 0; this.dirty = true; this.anims = []; this.parts = []; this.ribbons = []; this.labels = new Map(); this.dead = false;
  }
  get b() { return this.w.board; }
  // everything the map needs; progress 0..1
  async load(progress = () => {}) {
    let n = 0; const step = (p) => p.then((x) => { progress(++n / 4); return x; });
    const [world, height] = await Promise.all([step(loadImg(asset('war/world.jpg'))), step(loadImg(asset('war/height.png'))), step(loadGeo())]);
    if (this.dead) return;
    boardOf(this.w);                                        // (a new war's board is laid out on the map's own ground)
    this.initGl();
    this.readHeight(height);
    this.buildTable(); this.buildTerrain(world); this.buildBorders(); this.buildTokens(); if (!this.low) this.buildClouds();
    this.bind();
    this.refresh();
    progress(1);
    this.last = performance.now();
    const loop = (t) => { if (this.dead) return; this.raf = requestAnimationFrame(loop); this.frame(t); };
    this.raf = requestAnimationFrame(loop);
    // the detail pictures come after the first look at the map
    if (!this.low) for (const [k, f] of [['tEu', 'europe'], ['tAs', 'asia']]) loadImg(asset(`war/${f}.jpg`)).then((im) => { if (!this.dead) { this.uni[k].value = this.texture(im); this.fade = this.fade || {}; this.fade[k === 'tEu' ? 'uEu' : 'uAs'] = 1; this.dirty = true; } }).catch(() => {});
  }
  dispose() {
    this.dead = true; cancelAnimationFrame(this.raf); if (this.ro) this.ro.disconnect();
    if (this.scene) this.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); const m = o.material; if (m) for (const x of Array.isArray(m) ? m : [m]) { for (const v of Object.values(x)) if (v && v.isTexture) v.dispose(); x.dispose(); } });
    if (this.uni) for (const u of Object.values(this.uni)) if (u.value && u.value.isTexture) u.value.dispose();
    if (this.gl) { this.gl.dispose(); if (this.gl.forceContextLoss) this.gl.forceContextLoss(); }
    this.canvas.remove(); this.marks.remove();
  }
  // ------------------------------------------------------------------ the scene
  initGl() {
    const r = this.gl = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: !this.low, powerPreference: 'high-performance' });
    this.pr = Math.min({ low: 1, medium: 1.5, high: 2, ultra: 2 }[this.q] || 1.5, window.devicePixelRatio || 1);
    r.setPixelRatio(this.pr); r.outputEncoding = THREE.sRGBEncoding; r.setClearColor(0x070b0f);
    r.shadowMap.enabled = !this.low; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = false;
    const s = this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(36, 1, 0.5, 900);
    s.add(new THREE.HemisphereLight(0xdfeaff, 0x3a3f34, 0.62));
    const sun = this.sun = new THREE.DirectionalLight(0xfff0d6, 0.86); sun.castShadow = !this.low;
    sun.shadow.mapSize.set(this.q === 'medium' ? 1024 : 2048, this.q === 'medium' ? 1024 : 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
    s.add(sun, sun.target);
    const size = () => { const w = this.host.clientWidth, h = this.host.clientHeight; if (!w || !h) return; r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.vw = w; this.vh = h; this.dirty = true; };
    this.ro = new ResizeObserver(size); this.ro.observe(this.host); size();
  }
  texture(img, enc = true) {
    const t = new THREE.Texture(img); if (enc) t.encoding = THREE.sRGBEncoding;
    t.anisotropy = Math.min(8, this.gl.capabilities.getMaxAnisotropy()); t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true;
    return t;
  }
  readHeight(img) {
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data, h = this.hgt = new Float32Array(c.width * c.height);
    for (let i = 0; i < h.length; i++) { const v = d[i * 4] / 255; h[i] = v <= 0.02 ? 0 : HK * Math.pow(8 * Math.pow(v, 1 / 0.6), HP); }
    this.hw = c.width; this.hh = c.height;
  }
  // the relief at a place (units)
  hAt(lon, lat) {
    const x = clamp((((lon + 180) % 360 + 360) % 360) / 360 * this.hw - 0.5, 0, this.hw - 1.001), y = clamp((LAT1 - lat) / (LAT1 - LAT0) * this.hh - 0.5, 0, this.hh - 1.001);
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, k = j * this.hw + i, h = this.hgt;
    return (h[k] * (1 - fx) + h[k + 1] * fx) * (1 - fy) + (h[k + this.hw] * (1 - fx) + h[k + this.hw + 1] * fx) * fy;
  }
  // thin clouds drifting high over the map (seen from far; they part when you look closer)
  buildClouds() {
    const N = 512, c = document.createElement('canvas'); c.width = c.height = N;
    const g = c.getContext('2d'), im = g.createImageData(N, N), d = im.data, P = 6, oct = [];
    for (let o = 0; o < 5; o++) { const n = P << o, v = new Float32Array(n * n); for (let i = 0; i < v.length; i++) v[i] = Math.random(); oct.push([n, v]); }
    const at = ([n, v], x, y) => { const fx = x * n, fy = y * n, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, w = fy - j, a = u * u * (3 - 2 * u), b = w * w * (3 - 2 * w), q = (p, r) => v[((r % n + n) % n) * n + ((p % n + n) % n)]; return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b; };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let f = 0, k = 0.5; for (const o of oct) { f += at(o, x / N, y / N) * k; k *= 0.5; }
      const a = clamp((f - 0.53) * 4.2, 0, 1), i = (y * N + x) * 4; d[i] = d[i + 1] = d[i + 2] = 226 + a * 26; d[i + 3] = a * a * (3 - 2 * a) * 215;
    }
    g.putImageData(im, 0, 0);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 2); t.encoding = THREE.sRGBEncoding;
    const m = this.clouds = new THREE.Mesh(new THREE.PlaneGeometry(360, LAT1 - LAT0), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(0, 4.2, -(LAT1 + LAT0) / 2); m.renderOrder = 7; this.scene.add(m);
  }
  // the table the map lies on: a dark frame with a brass line, the room around it falls into the dark
  buildTable() {
    const g = document.createElement('canvas'); g.width = 512; g.height = 64;
    const x = g.getContext('2d'); x.fillStyle = '#241a13'; x.fillRect(0, 0, 512, 64);
    for (let i = 0; i < 220; i++) { x.strokeStyle = `rgba(${Math.random() < 0.5 ? '10,6,3' : '90,62,40'},${Math.random() * 0.22})`; x.beginPath(); const y = Math.random() * 64; x.moveTo(0, y); x.bezierCurveTo(170, y + Math.random() * 6 - 3, 340, y + Math.random() * 6 - 3, 512, y); x.stroke(); }
    const t = new THREE.CanvasTexture(g); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 1); t.encoding = THREE.sRGBEncoding;
    const wood = new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, metalness: 0.05 }), brass = new THREE.MeshStandardMaterial({ color: lin('#8d6f35'), roughness: 0.35, metalness: 0.7 });
    const W = 360, H = LAT1 - LAT0, cz = -(LAT1 + LAT0) / 2, add = (w, h, d, m, X, Y, Z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(X, Y, Z); o.receiveShadow = true; this.scene.add(o); };
    for (const s of [-1, 1]) {
      add(W + 22, 5, 8, wood, 0, -1.4, cz + s * (H / 2 + 5)); add(8, 5, H + 2, wood, s * (W / 2 + 5), -1.4, cz);
      add(W + 2.4, 0.5, 0.7, brass, 0, 0.35, cz + s * (H / 2 + 0.7)); add(0.7, 0.5, H + 2.4, brass, s * (W / 2 + 0.7), 0.35, cz);
    }
    const f = new THREE.Mesh(new THREE.PlaneGeometry(1400, 900), new THREE.MeshBasicMaterial({ color: lin('#070b0f') })); f.rotation.x = -Math.PI / 2; f.position.y = -30; this.scene.add(f);
  }
  buildTerrain(img) {
    // grid lines: fine where the war is, coarse elsewhere
    const lines = (a, b, step, fine) => { const out = []; for (let x = a; x < b - 1e-6;) { out.push(x); const z = fine.find(([p, q]) => x >= p && x < q); x += z ? z[2] : step; } out.push(b); return out; };
    const k = this.low ? 2 : 1, X = lines(-180, 180, 1.1 * k, [[-26, 48, 0.42 * k], [72, 88, 0.5 * k], [98, 148, 0.55 * k], [-180, -140, 0.8 * k]]), Y = lines(LAT0, LAT1, 1.1 * k, [[30, 72, 0.42 * k], [2, 30, 0.7 * k]]);
    const nx = X.length, ny = Y.length, pos = new Float32Array(nx * ny * 3), nor = new Float32Array(nx * ny * 3), uv = new Float32Array(nx * ny * 2), idx = new Uint32Array((nx - 1) * (ny - 1) * 6);
    for (let j = 0, p = 0, u = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const lon = X[i], lat = Y[j], e = 0.22, h = this.hAt(lon, lat);
      const dx = (this.hAt(lon + e, lat) - this.hAt(lon - e, lat)) / (2 * e), dz = (this.hAt(lon, lat - e) - this.hAt(lon, lat + e)) / (2 * e), l = Math.hypot(dx, 1, dz);
      pos[p] = lon; pos[p + 1] = h; pos[p + 2] = -lat; nor[p] = -dx / l; nor[p + 1] = 1 / l; nor[p + 2] = -dz / l; p += 3;
      uv[u++] = (lon + 180) / 360; uv[u++] = (lat - LAT0) / (LAT1 - LAT0);
    }
    for (let j = 0, q = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; idx[q++] = a; idx[q++] = b; idx[q++] = c; idx[q++] = b; idx[q++] = d; idx[q++] = c; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.ovc = document.createElement('canvas'); this.ovc.width = this.low ? 2048 : 4096; this.ovc.height = Math.round(this.ovc.width * (LAT1 - LAT0) / 360);
    this.ov = new THREE.CanvasTexture(this.ovc); this.ov.encoding = THREE.sRGBEncoding; this.ov.anisotropy = 4; this.ov.premultiplyAlpha = true;
    const px = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); px.needsUpdate = true;
    const U = this.uni = { tEu: { value: px }, tAs: { value: px }, tOv: { value: this.ov }, uEu: { value: 0 }, uAs: { value: 0 } };
    const box = ([a, b, t, l]) => `vec2((ll.x - ${a.toFixed(1)}) / ${(b - a).toFixed(1)}, (ll.y - ${l.toFixed(1)}) / ${(t - l).toFixed(1)})`;
    const m = new THREE.MeshStandardMaterial({ map: this.texture(img), roughness: 0.95, metalness: 0, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform sampler2D tEu, tAs, tOv; uniform float uEu, uAs; float wmSea;
        float wmIn(vec2 p) { vec2 a = smoothstep(vec2(0.0), vec2(0.05), p) * smoothstep(vec2(1.0), vec2(0.95), p); return a.x * a.y; }`)
        .replace('#include <map_fragment>', `
        vec2 ll = vec2(vUv.x * 360.0 - 180.0, vUv.y * ${(LAT1 - LAT0).toFixed(1)} + ${LAT0.toFixed(1)});
        vec2 pe = ${box(EUROPE)}, pa = ${box(ASIA)};
        vec3 wc = texture2D(map, vUv).rgb, we = texture2D(tEu, clamp(pe, 0.0, 1.0)).rgb, wa = texture2D(tAs, clamp(pa, 0.0, 1.0)).rgb;
        wc = mix(wc, we, wmIn(pe) * uEu); wc = mix(wc, wa, wmIn(pa) * uAs);
        wmSea = smoothstep(0.012, 0.05, wc.b - wc.r * 1.05);
        vec4 ov = texture2D(tOv, vUv);
        float lum = dot(wc, vec3(0.3, 0.55, 0.15));
        wc = wc * (1.0 - 0.8 * ov.a) + ov.rgb * (0.2 + 2.3 * lum);
        diffuseColor.rgb *= wc;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.8, wmSea);');
    };
    this.ground = new THREE.Mesh(g, m); this.ground.receiveShadow = true; this.scene.add(this.ground);
  }
  // the borders of the countries as thin lines on the relief
  buildBorders() {
    const p = [];
    GEO.arcs.forEach((a, i) => {
      if (GEO.arcUse[i].length < 2) return;
      const k = this.low ? 3 : 1;
      let q = null;
      for (let n = 0; n < a.length; n += (n + k < a.length || n === a.length - 1 ? k : a.length - 1 - n)) {
        const [x, y] = a[n];
        if (y > LAT0 && y < LAT1) { const v = [x, this.hAt(x, y) + 0.012, -y]; if (q && Math.abs(q[0] - x) < 20) p.push(...q, ...v); q = v; }
        if (n === a.length - 1) break;
      }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    this.borders = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x0a0f0a, transparent: true, opacity: 0.5, depthWrite: false })); this.scene.add(this.borders);
  }
  // ------------------------------------------------------------------ who holds what (the overlay texture)
  paintOverlay() {
    const c = this.ovc, W = c.width, H = c.height, g = c.getContext('2d'), X = (l) => (l + 180) / 360 * W, Y = (l) => (LAT1 - l) / (LAT1 - LAT0) * H, w = this.w;
    const path = (q, poly) => { for (const r of poly.rings) for (const o of poly.box[1] > 180 || poly.box[0] < -180 ? [-360, 0, 360] : [0]) { r.forEach(([x, y], i) => (i ? q.lineTo(X(x + o), Y(y)) : q.moveTo(X(x + o), Y(y)))); q.closePath(); } };
    const col = (s) => (w.powers[s].out ? '#8b8f93' : POWERS[s].colour), rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${a})`; };
    g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H);
    for (const s of Object.keys(POWERS)) {
      g.beginPath(); for (const k of GEO.countries) if (k.power === s) for (const p of k.polys) if (!p.disputed) path(g, p);
      g.fillStyle = rgba(col(s), 0.55); g.fill('evenodd');
    }
    // disputed land: hatched
    if (!this.hatch) { const h = document.createElement('canvas'); h.width = h.height = 12; const q = h.getContext('2d'); q.strokeStyle = 'rgba(235,235,235,0.55)'; q.lineWidth = 2.4; for (const d of [-12, 0, 12]) { q.beginPath(); q.moveTo(d, 12); q.lineTo(d + 12, 0); q.stroke(); } this.hatch = h; }
    g.beginPath(); for (const k of GEO.countries) for (const p of k.polys) if (p.disputed) path(g, p); g.fillStyle = g.createPattern(this.hatch, 'repeat'); g.fill('evenodd');
    // the borders of the blocs and their coasts
    const stroke = (test, colour, lw) => { g.beginPath(); GEO.arcs.forEach((a, i) => { if (!test(GEO.arcUse[i])) return; let px = null; for (const [x, y] of a) { if (px === null || Math.abs(x - px) > 180) g.moveTo(X(x), Y(y)); else g.lineTo(X(x), Y(y)); px = x; } }); g.strokeStyle = colour; g.lineWidth = lw * W / 4096; g.lineJoin = 'round'; g.stroke(); };
    for (const s of Object.keys(POWERS)) {
      stroke((u) => u.length === 1 && u[0] === s, rgba(col(s), 0.35), 3);
      stroke((u) => u.length > 1 && u.includes(s) && u.some((x) => x !== s), rgba(col(s), 0.75), 5);
    }
    // what the armies took: painted over, smooth at the edges, only on land
    const caps = Object.entries(this.b.cap);
    if (caps.length) {
      if (!this.landMask) {
        const m = this.landMask = document.createElement('canvas'); m.width = W / 2; m.height = Math.round(H / 2);
        const q = m.getContext('2d'); q.scale(0.5, 0.5); q.beginPath(); for (const k of GEO.countries) for (const p of k.polys) path(q, p); q.fillStyle = '#fff'; q.fill('evenodd');
        this.capc = document.createElement('canvas'); this.capc.width = m.width; this.capc.height = m.height; this.small = document.createElement('canvas'); this.small.width = GW; this.small.height = GH;
      }
      const q = this.capc.getContext('2d'), sm = this.small.getContext('2d');
      for (let s = 1; s <= 4; s++) {
        const im = sm.createImageData(GW, GH); let n = 0;
        for (const [i, o] of caps) if (o === s) { im.data[i * 4 + 3] = 255; n++; }
        if (!n) continue;
        sm.putImageData(im, 0, 0);
        q.globalCompositeOperation = 'source-over'; q.clearRect(0, 0, q.canvas.width, q.canvas.height); q.imageSmoothingEnabled = true; q.imageSmoothingQuality = 'high';
        for (let k = 0; k < 3; k++) q.drawImage(this.small, 0, 0, q.canvas.width, q.canvas.height);
        q.globalCompositeOperation = 'destination-in'; q.drawImage(this.landMask, 0, 0);
        g.globalCompositeOperation = 'destination-out'; g.drawImage(this.capc, 0, 0, W, H);
        q.globalCompositeOperation = 'source-in'; q.fillStyle = rgba(col(PNAME[s]), 0.66); q.fillRect(0, 0, q.canvas.width, q.canvas.height);
        g.globalCompositeOperation = 'source-over'; g.drawImage(this.capc, 0, 0, W, H);
      }
    }
    this.ov.needsUpdate = true; this.dirty = true;
  }
  // the lines where hostile ground meets, near the armies: chains of cell edges, smoothed
  frontLines() {
    const b = this.b, w = this.w, out = [], arm = b.units.filter((u) => u.kind === 'army' && !w.powers[u.side].out), edges = new Map(), seen = new Set();
    const link = (p, q) => { for (const [a, c] of [[p, q], [q, p]]) { const l = edges.get(a); if (l) l.push(c); else edges.set(a, [c]); } };
    const foe = (i, j) => { const a = PNAME[ownerIdx(b, i)], c = PNAME[ownerIdx(b, j)]; return a && c && a !== c && atWar(w, a, c); };
    for (const u of arm) {
      if (!arm.some((v) => atWar(w, u.side, v.side) && distDeg(u, v) < 6)) continue;
      const rad = 3, k = Math.max(0.2, Math.cos(u.lat * Math.PI / 180)), r0 = Math.floor((LAT1 - u.lat - rad) / CELL), r1 = Math.floor((LAT1 - u.lat + rad) / CELL), c0 = Math.floor((u.lon - rad / k + 180) / CELL), c1 = Math.floor((u.lon + rad / k + 180) / CELL);
      for (let r = Math.max(1, r0); r <= Math.min(GH - 2, r1); r++) for (let c = Math.max(1, c0); c <= Math.min(GW - 2, c1); c++) {
        const i = r * GW + c;
        if (seen.has(i)) continue;
        seen.add(i);
        if (foe(i, i + 1)) link(r * 1000 + c + 1, (r + 1) * 1000 + c + 1);
        if (foe(i, i + GW)) link((r + 1) * 1000 + c, (r + 1) * 1000 + c + 1);
      }
    }
    const used = new Set(), key = (a, c) => (a < c ? `${a}|${c}` : `${c}|${a}`);
    const walk = (p) => { const ch = [p]; for (;;) { const n = (edges.get(p) || []).find((q) => !used.has(key(p, q))); if (n === undefined) break; used.add(key(p, n)); ch.push(n); p = n; } return ch; };
    const starts = [...edges.keys()].sort((a, c) => (edges.get(a).length === 1 ? 0 : 1) - (edges.get(c).length === 1 ? 0 : 1));
    for (const s of starts) for (;;) {
      const ch = walk(s);
      if (ch.length < 2) break;
      if (ch.length < 4) continue;
      let p = ch.map((k) => [(k % 1000) * CELL - 180, LAT1 - Math.floor(k / 1000) * CELL]);
      for (let n = 0; n < 5; n++) p = p.map((q, i) => (i && i < p.length - 1 ? [(p[i - 1][0] + q[0] * 2 + p[i + 1][0]) / 4, (p[i - 1][1] + q[1] * 2 + p[i + 1][1]) / 4] : q));
      out.push(p);
    }
    return out;
  }
  // a ribbon lying on the map (or flying over it: pts with a third value) whose pattern runs along it; its width
  // follows the zoom (this.wU), its ends fade out
  ribbon(pts, width, colour, o = {}) {
    const n = pts.length, pos = new Float32Array(n * 6), side = new Float32Array(n * 6), uv = new Float32Array(n * 4), idx = [];
    let len = 0;
    for (let i = 0; i < n; i++) {
      const [x, y, hh] = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], k = Math.max(0.2, Math.cos(y * Math.PI / 180));
      let tx = (b[0] - a[0]) * k, tz = -(b[1] - a[1]); const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
      if (i) len += Math.hypot((x - pts[i - 1][0]) * k, y - pts[i - 1][1]);
      const h = hh === undefined ? this.hAt(x, y) + (o.lift || 0.03) : hh;
      for (const s of [0, 1]) { const q = i * 6 + s * 3, e = (s ? 0.5 : -0.5); pos[q] = x; pos[q + 1] = h; pos[q + 2] = -y; side[q] = -tz * e; side[q + 2] = tx * e; uv[i * 4 + s * 2] = len; uv[i * 4 + s * 2 + 1] = s; }
      if (i) { const v = i * 2; idx.push(v - 2, v - 1, v, v - 1, v + 1, v); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('side', new THREE.BufferAttribute(side, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    const c = new THREE.Color(colour), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { t: this.tU || (this.tU = { value: 0 }), wd: this.wU || (this.wU = { value: 1 }), w0: { value: width }, len: { value: len }, c: { value: c }, a: { value: o.alpha ?? 1 }, f: { value: o.freq || 3 }, d: { value: o.dash ? 1 : 0 }, sp: { value: o.speed ?? 1 } },
      vertexShader: 'attribute vec3 side; uniform float wd, w0; varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position + side * wd * w0, 1.0); }',
      fragmentShader: `uniform float t, a, f, d, sp, len, wd; uniform vec3 c; varying vec2 v; void main() { float e = abs(v.y - 0.5) * 2.0, core = smoothstep(0.42, 0.24, e), glow = pow(max(0.0, 1.0 - e), 1.7) * 0.42, w = v.x * f / wd - t * sp;
        float on = d > 0.5 ? smoothstep(0.2, 0.28, abs(fract(w) - 0.5)) : 1.0, p = 0.5 + 0.5 * sin(w * 6.283), z = min(len * 0.3, 0.9), fade = smoothstep(0.0, z, v.x) * smoothstep(len, len - z, v.x);
        vec3 k = mix(c, vec3(1.0, 0.93, 0.78), core * (d > 0.5 ? 0.25 : 0.2 + 0.35 * p)); gl_FragColor = vec4(k, max(core * on, glow * (0.4 + 0.6 * on)) * a * fade); }` });
    const r = new THREE.Mesh(g, m); r.renderOrder = o.order || 3; r.frustumCulled = false; this.scene.add(r); this.ribbons.push(r);
    return r;
  }
  dropRibbons() { for (const r of this.ribbons) { this.scene.remove(r); r.geometry.dispose(); r.material.dispose(); } this.ribbons = []; }
  // ------------------------------------------------------------------ the miniatures
  buildTokens() {
    this.kinds = {};
    const mat = this.figMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.46, metalness: 0.18 });
    const mk = (geo, n, m = mat) => { const o = new THREE.InstancedMesh(geo, m, n); o.count = 0; o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.setColorAt(0, new THREE.Color(1, 1, 1)); this.scene.add(o); return o; };
    for (const k of Object.keys(FIGURES)) this.kinds[k] = mk(FIGURES[k](), k === 'airbase' ? 60 : 40);
    this.stands = mk(stand(), 160);
    // strength bars: a dark plate and a coloured one, facing the camera
    const bar = new THREE.PlaneGeometry(1, 1), bm = () => new THREE.MeshBasicMaterial({ depthTest: false, transparent: true });
    this.barBg = mk(bar, 160, bm()); this.barFg = mk(bar.clone(), 160, bm()); this.barBg.castShadow = this.barFg.castShadow = this.barBg.receiveShadow = this.barFg.receiveShadow = false; this.barBg.renderOrder = 8; this.barFg.renderOrder = 9;
    // the ring under the selected one and its light
    const gl = document.createElement('canvas'); gl.width = gl.height = 128; const q = gl.getContext('2d'), rg = q.createRadialGradient(64, 64, 22, 64, 64, 64); rg.addColorStop(0, 'rgba(255,214,120,0)'); rg.addColorStop(0.42, 'rgba(255,214,120,0.05)'); rg.addColorStop(0.6, 'rgba(255,222,140,0.95)'); rg.addColorStop(0.68, 'rgba(255,214,120,0.5)'); rg.addColorStop(1, 'rgba(255,200,90,0)'); q.fillStyle = rg; q.fillRect(0, 0, 128, 128);
    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(gl), transparent: true, depthWrite: false })); this.ring.rotation.x = -Math.PI / 2; this.ring.renderOrder = 4; this.ring.visible = false; this.scene.add(this.ring);
    // smoke, flashes: soft points
    const N = 420, pg = this.pg = new THREE.BufferGeometry(); for (const [k, s] of [['position', 3], ['pc', 4], ['ps', 1]]) pg.setAttribute(k, new THREE.BufferAttribute(new Float32Array(N * s), s).setUsage(THREE.DynamicDrawUsage)); pg.setDrawRange(0, 0);
    this.puffs = new THREE.Points(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { k: { value: 1 } },
      vertexShader: 'attribute vec4 pc; attribute float ps; uniform float k; varying vec4 c; void main() { c = pc; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_PointSize = clamp(ps * k / -p.z, 1.0, 180.0); gl_Position = projectionMatrix * p; }',
      fragmentShader: 'varying vec4 c; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(c.rgb, c.a * smoothstep(1.0, 0.15, d)); }' })); this.puffs.frustumCulled = false; this.puffs.renderOrder = 6; this.scene.add(this.puffs);
  }
  figKind(u) { return u.kind === 'fleet' ? (CARRIER.test(u.name) ? 'carrier' : 'fleet') : u.kind; }
  // the board changed (or the map opens): the tokens take their places, the ground is painted again
  refresh(paint = true) {
    const seen = new Set();
    for (const u of this.b.units) {
      seen.add(u.id);
      let t = this.tok.get(u.id);
      if (!t) { t = { id: u.id, u, lon: u.lon, lat: u.lat, hp: u.hp, pop: 0, ox: 0, oz: 0 }; this.tok.set(u.id, t); }
      t.u = u; t.kind = this.figKind(u); t.lon = u.lon; t.lat = u.lat; t.hp = u.hp;
      const foes = u.kind === 'army' || u.kind === 'fleet' ? this.b.units.filter((v) => v.kind === u.kind && atWar(this.w, u.side, v.side)) : [], f = foes.length ? foes.reduce((a, v) => (distDeg(u, v) < distDeg(u, a) ? v : a)) : null;
      t.rot = f && distDeg(u, f) < 12 ? Math.atan2(f.lat - u.lat, dlon(f.lon, u.lon) * Math.cos(u.lat * Math.PI / 180)) : u.kind === 'sam' ? 0.5 : -0.35;
    }
    for (const id of [...this.tok.keys()]) if (!seen.has(id)) this.tok.delete(id);
    if (paint) { this.paintOverlay(); this.lines(); }
    this.syncMarks(); this.place(true); this.dirty = true;
  }
  lines() {
    this.dropRibbons();
    for (const p of this.frontLines()) this.ribbon(p, 0.34, '#ff4a26', { freq: 0.8, speed: 0.55 });
    for (const r of this.b.raids) this.raidLine(r);
  }
  // the way of a raid: an arc from its base to the target
  arc(r, k) { const x = r.from.lon + dlon(r.to.lon, r.from.lon) * k, y = r.from.lat + (r.to.lat - r.from.lat) * k, d = distDeg(r.from, r.to); return [x, y, this.hAt(x, y) + 0.15 + Math.sin(Math.PI * clamp(k, 0, 1)) * Math.min(7, 0.7 + d * 0.13)]; }
  raidLine(r) { const p = []; for (let i = 0; i <= 48; i++) p.push(this.arc(r, i / 48)); this.ribbon(p, 0.4, POWERS[r.side].colour, { dash: true, freq: 0.55, speed: 1.1, alpha: 0.9, order: 5 }); }
  raidK(r) { return clamp(Math.hypot(dlon(r.lon, r.from.lon), r.lat - r.from.lat) / Math.max(0.01, Math.hypot(dlon(r.to.lon, r.from.lon), r.to.lat - r.from.lat)), 0.06, 0.95); }
  // the size of a miniature follows the zoom, so it stays about as big on the screen; close ones step aside
  get figScale() { return clamp(this.view.dist * 0.0165, 0.24, 2.1); }
  shown(t) { const d = this.view.dist; return d < (t.u.kind === 'awacs' ? 60 : 75) || t.u.kind === 'army' || t.u.kind === 'fleet' || ((t.u.kind === 'airbase' || t.u.kind === 'city') && d < 130) || (this.sel && this.sel.unit === t.id); }
  spread() {
    const s = this.figScale, T = [...this.tok.values()].filter((t) => this.shown(t)), min = 2.05 * s;
    for (const t of T) { t.ox = t.oz = 0; t.k = Math.max(0.3, Math.cos(t.lat * Math.PI / 180)); }
    for (let n = 0; n < 14; n++) {
      let moved = false;
      for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) {
        const a = T[i], b = T[j], dx = dlon(b.lon, a.lon) + b.ox - a.ox, dz = -(b.lat - a.lat) + b.oz - a.oz;
        if (Math.abs(dx) > min || Math.abs(dz) > min) continue;
        const d = Math.hypot(dx, dz) || 0.01;
        if (d >= min) continue;
        const m = (min - d) * 0.5, ux = d > 0.02 ? dx / d : Math.cos(i), uz = d > 0.02 ? dz / d : Math.sin(i);
        a.ox -= ux * m; a.oz -= uz * m; b.ox += ux * m; b.oz += uz * m; moved = true;
      }
      if (!moved) break;
    }
  }
  xyz(t) { const x = t.lon + (t.sx || 0), z = -t.lat + (t.sz || 0); return [x, this.hAt(x, -z), z]; }
  place(full = false) {
    if (!this.kinds) return;
    const s = this.figScale;
    if (full || Math.abs(s - (this.lastS || 0)) > 0.008) { this.spread(); this.lastS = s; }
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color(), n = {}, bills = this.cam.quaternion;
    let k = 0;
    for (const x of Object.keys(this.kinds)) n[x] = 0;
    for (const t of this.tok.values()) {
      if (!this.shown(t)) continue;
      t.sx = t.sx === undefined || full === 'snap' ? t.ox : t.sx + (t.ox - t.sx) * 0.25; t.sz = t.sz === undefined || full === 'snap' ? t.oz : t.sz + (t.oz - t.sz) * 0.25;
      const [x, y, z] = this.xyz(t), pop = t.pop < 1 ? 0.2 + 0.8 * ease(t.pop) : 1, f = s * pop * (this.hov && this.hov.unit === t.id ? 1.08 : 1), lift = (t.lift || 0) * s;
      c.copy(this.colour(t.u.side)); if (t.u.hp <= 30 && (t.u.kind === 'airbase' || t.u.kind === 'sam' || t.u.kind === 'factory')) c.multiplyScalar(0.35);
      m.compose(p.set(x, y + 0.01 + lift, z), q.identity(), sc.set(f, f, f)); this.stands.setMatrixAt(k, m); this.stands.setColorAt(k, c);
      const o = this.kinds[t.kind]; m.compose(p.set(x, y + (t.kind === 'awacs' ? 0.78 : 0.155) * f + lift, z), q.setFromAxisAngle(up, t.rot), sc.set(f * 0.98, f * 0.98, f * 0.98)); o.setMatrixAt(n[t.kind], m); o.setColorAt(n[t.kind], c); n[t.kind]++;
      // the bar under it
      const w = 1.7 * f, hp = clamp(t.hp / 100, 0.02, 1), by = y + 0.1 * f + lift, off = 1.32 * f;
      p.set(0, -off * 0.62, off * 0.9).applyQuaternion(bills); p.y = Math.max(p.y, 0); const ox = p.x, oy = p.y, oz = p.z;
      m.compose(p.set(x + ox, by + oy, z + oz), bills, sc.set(w + 0.1 * f, 0.25 * f, 1)); this.barBg.setMatrixAt(k, m); this.barBg.setColorAt(k, c.setRGB(0.01, 0.014, 0.02));
      p.set(-w * (1 - hp) / 2, 0, 0).applyQuaternion(bills); m.compose(p.set(x + ox + p.x, by + oy + p.y, z + oz + p.z), bills, sc.set(w * hp, 0.15 * f, 1)); this.barFg.setMatrixAt(k, m);
      this.barFg.setColorAt(k, hp > 0.6 ? c.setRGB(0.18, 0.75, 0.24) : hp > 0.3 ? c.setRGB(0.95, 0.55, 0.05) : c.setRGB(0.85, 0.07, 0.04));
      k++;
    }
    // the raids on their way
    for (const r of this.b.raids) {
      const K = r.k === undefined ? this.raidK(r) : r.k, a = this.arc(r, K), b = this.arc(r, Math.min(1, K + 0.02)), kind = this.kinds[r.type] ? r.type : 'tu95', o = this.kinds[kind], f = s * 1.25;
      r.at = a; const yaw = Math.atan2(b[1] - a[1], (b[0] - a[0]) * Math.max(0.3, Math.cos(a[1] * Math.PI / 180))), climb = Math.atan2(b[2] - a[2], Math.hypot(b[0] - a[0], b[1] - a[1]) + 1e-6) * 0.7;
      q.setFromEuler(new THREE.Euler(0, yaw, climb, 'YXZ')); m.compose(p.set(a[0], a[2] + 0.35 * s, -a[1]), q, sc.set(f, f, f)); o.setMatrixAt(n[kind], m); o.setColorAt(n[kind], c.copy(this.colour(r.side))); n[kind]++;
    }
    for (const [x, o] of Object.entries(this.kinds)) { o.count = n[x]; o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; }
    for (const o of [this.stands, this.barBg, this.barFg]) { o.count = k; o.instanceMatrix.needsUpdate = true; o.instanceColor.needsUpdate = true; }
    this.gl.shadowMap.needsUpdate = true;
  }
  colour(side) { this.cols = this.cols || {}; return this.cols[side] || (this.cols[side] = lin(POWERS[side].colour).lerp(new THREE.Color(1, 1, 1), 0.06)); }
  // ------------------------------------------------------------------ marks over the map (HTML)
  mark(id, cls, html, at, o = {}) {
    let e = this.labels.get(id);
    if (!e) { const d = document.createElement('div'); d.className = `wm-mark ${cls}`; this.marks.appendChild(d); e = { d }; this.labels.set(id, e); if (o.click) d.onclick = (ev) => { ev.stopPropagation(); o.click(); }; }
    if (e.html !== html) { e.d.innerHTML = html; e.html = html; }
    e.at = at; e.show = o.show || null; e.keep = true;
    return e;
  }
  unmark(id) { const e = this.labels.get(id); if (e) { e.d.remove(); this.labels.delete(id); } }
  syncMarks() {
    const b = this.b, w = this.w;
    for (const e of this.labels.values()) e.keep = false;
    if (this.o.frontMark) for (const f of FRONTS) { const v = FRONT_VIEW[f.id], html = this.o.frontMark(f); if (html) this.mark(`f:${f.id}`, 'wm-front', html, () => [v[0], 1.6, -v[1]], { click: () => this.o.onPick({ front: f.id }), show: () => this.view.dist > 62 }); }
    if (b.order && !b.order.done) { const o = b.order; this.mark('order', 'wm-order', '<i>★</i><b>PARANCS</b>', () => this.orderAt(o), { click: () => this.o.onPick(o.unit ? { unit: o.unit } : o.raid ? { raid: o.raid } : { front: o.front }) }); }
    { const o = opStep(b); if (o) this.mark('op', 'wm-order wm-opm', `<i>◆</i><b>HADMŰVELET ${b.op.i + 1}/${b.op.steps.length}</b>`, () => this.orderAt(o), { click: () => this.o.onPick(o.unit ? { unit: o.unit } : { front: o.front }) }); }
    if (this.o.duels) for (const q of this.o.duels()) this.mark(`d:${q.side}`, 'wm-order wm-duel', `<i>⚔</i><b>PÁRBAJ</b>`, () => [q.D.at[1], this.hAt(q.D.at[1], q.D.at[0]) + 1.4 * this.figScale, -q.D.at[0]], { click: () => this.o.onPick({ duel: q.side }) });
    for (const r of b.raids) { const own = r.tside === w.player, rel = sideRel(w, r.side); this.mark(`r:${r.id}`, `wm-raid ${rel}${own ? ' own' : ''}`, `<b>${own ? '⚠ ' : ''}${{ tu95: 'Tu–95', tu22m: 'Tu–22M3', tu160: 'Tu–160', h6: 'H–6K', h20: 'H–20', b52: 'B–52', b1b: 'B–1B', b2: 'B–2', b21: 'B–21', tornado: 'Tornado', vulcan: 'Vulcan', strike: 'Csapásmérők', geran: 'Drónraj', kh101: 'Robotrepülők', cj20: 'Robotrepülők', il76: 'Légideszant', y20: 'Légideszant', hunters: 'AWACS-támadás', iskander: 'Iszkander-indítók', df17: 'DF–17 indítók' }[r.type]}</b>`, () => (r.at ? [r.at[0], r.at[2] + 1.6 * this.figScale, -r.at[1]] : null), { click: () => this.o.onPick({ raid: r.id }), show: () => this.view.dist < 95 || own }); }
    for (const [id, e] of [...this.labels]) if (!e.keep && !id.startsWith('n:') && id !== 'tip') this.unmark(id);
  }
  orderAt(o) {
    if (o.unit) { const t = this.tok.get(o.unit); if (!t) return null; const [x, y, z] = this.xyz(t); return [x, y + 1.9 * this.figScale, z]; }
    if (o.raid) { const r = this.b.raids.find((q) => q.id === o.raid); return r && r.at ? [r.at[0], r.at[2] + 2.6 * this.figScale, -r.at[1]] : null; }
    const v = FRONT_VIEW[o.front]; return [v[0], Math.min(3.2, 0.5 + 1.6 * this.figScale), -v[1]];          // (near the ground when the camera is near)
  }
  // names over the miniatures when the camera is near
  nameTags() {
    const near = this.view.dist < 34, want = new Set();
    for (const t of this.tok.values()) {
      const pick = (this.sel && this.sel.unit === t.id) || (this.hov && this.hov.unit === t.id);
      if (!pick && !((near || (t.u.kind === 'city' && this.view.dist < 62)) && this.shown(t))) continue;
      want.add(`n:${t.id}`);
      const e = this.mark(`n:${t.id}`, 'wm-name', `<span style="--c:${POWERS[t.u.side].colour}">${t.u.kind === 'city' ? '★ ' : ''}${t.u.name}</span>`, () => { const [x, y, z] = this.xyz(t); return [x, y + 1.45 * this.figScale, z]; });
      e.d.classList.toggle('on', !!pick);
    }
    for (const id of [...this.labels.keys()]) if (id.startsWith('n:') && !want.has(id)) this.unmark(id);
  }
  project(p) { const v = this.tmp || (this.tmp = new THREE.Vector3()); v.set(p[0], p[1], p[2]).project(this.cam); return v.z > 1 ? null : [(v.x * 0.5 + 0.5) * this.vw, (-v.y * 0.5 + 0.5) * this.vh]; }
  drawMarks() {
    this.nameTags();
    const boxes = [];                                     // names do not lie on top of each other: the picked one first, then armies, fleets, bases
    const rank = (id) => { if (!id.startsWith('n:')) return 0; const t = this.tok.get(Number(id.slice(2))); return !t ? 9 : (this.sel && this.sel.unit === t.id) || (this.hov && this.hov.unit === t.id) ? 1 : { city: 1.5, army: 2, fleet: 2, airbase: 3, factory: 4 }[t.u.kind] || 5; };
    for (const [id, e] of [...this.labels].sort((x, y) => rank(x[0]) - rank(y[0]))) {
      const vis = !e.show || e.show(), a = vis && e.at(), s = a && this.project(a);
      let on = !!s && s[0] > -60 && s[0] < this.vw + 60 && s[1] > -40 && s[1] < this.vh + 40;
      if (on && id.startsWith('n:')) {
        const w = (e.w || (e.w = e.d.textContent.length * 6.1 + 6)) / 2, b = [s[0] - w, s[1] - 17, s[0] + w, s[1]];
        if (boxes.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]) && rank(id) > 1) on = false; else boxes.push(b);
      }
      if (on !== e.on) { e.on = on; e.d.style.display = on ? '' : 'none'; }
      if (on) e.d.style.transform = `translate(${s[0].toFixed(1)}px,${s[1].toFixed(1)}px) translate(-50%,-100%)`;
    }
  }
  // a line of text that rises from a place and fades (damage, captured...)
  toast(at, text, cls = '') { const d = document.createElement('div'); d.className = `wm-float ${cls}`; d.innerHTML = text; this.marks.appendChild(d); const t0 = this.time; this.anims.push((t) => { const k = (t - t0) / 2.6, s = this.project([at.lon, this.hAt(at.lon, at.lat) + 1.2 * this.figScale + k * 1.6 * this.figScale, -at.lat]); if (k >= 1) { d.remove(); return false; } if (s) { d.style.transform = `translate(${s[0].toFixed(1)}px,${s[1].toFixed(1)}px) translate(-50%,-100%)`; d.style.opacity = k < 0.1 ? k * 10 : k > 0.7 ? (1 - k) / 0.3 : 1; } return true; }); }
  // ------------------------------------------------------------------ smoke and fire
  puff(lon, lat, o) { if (this.parts.length < 420) this.parts.push({ x: lon, y: this.hAt(lon, lat) + (o.y || 0.1), z: -lat, vx: o.vx || 0, vy: o.vy ?? 0.25, vz: o.vz || 0, s: o.s || 0.3, g: o.g ?? 0.5, c: o.c || [0.2, 0.2, 0.2], a: o.a ?? 0.5, l: o.l || 2, t: 0 }); }
  explode(at, k = 1) {
    const s = this.figScale * k, R = () => Math.random() - 0.5;
    for (let i = 0; i < 9; i++) this.puff(at.lon + R() * s * 0.7, at.lat + R() * s * 0.5, { s: (0.7 + Math.random() * 0.6) * s, g: 1.2 * s, vy: (0.4 + Math.random()) * s, c: i % 2 ? [1, 0.55, 0.16] : [0.95, 0.34, 0.08], a: 0.9, l: 0.55 + Math.random() * 0.35 });
    for (let i = 0; i < 12; i++) this.puff(at.lon + R() * s, at.lat + R() * s * 0.7, { s: 0.6 * s, g: 1.1 * s, vy: (0.35 + Math.random() * 0.5) * s, vx: R() * 0.3 * s, c: [0.1, 0.095, 0.09], a: 0.5, l: 1.8 + Math.random() * 1.2 });
  }
  stepPuffs(dt) {
    const s = this.figScale;
    // where they fight: flashes and smoke
    this.spark = (this.spark || 0) - dt;
    if (this.spark <= 0) {
      this.spark = 0.09;
      const F = [...this.tok.values()].filter((t) => t.u.st === 'fight' && this.shown(t)), D = [...this.tok.values()].filter((t) => t.u.hp <= 30 && this.shown(t));
      if (F.length && this.view.dist < 60 && this.time - (this.boomT || 0) > 0.9 + Math.random() * 1.6) { this.boomT = this.time; if (this.o.onBoom) this.o.onBoom(clamp(1.15 - this.view.dist / 60, 0.1, 1)); }          // (the guns are heard when you look closer)
      if (F.length) { const t = F[Math.floor(Math.random() * F.length)], [x, , z] = this.xyz(t), a = t.rot + (Math.random() - 0.5) * 1.4, r = (1.2 + Math.random() * 0.8) * s; if (Math.random() < 0.45) this.puff(x + Math.cos(a) * r, -z + Math.sin(a) * r, { s: 0.42 * s, g: 0.3 * s, vy: 0, c: [1, 0.72, 0.3], a: 0.85, l: 0.16, y: 0.16 * s }); else this.puff(x + Math.cos(a) * r, -z + Math.sin(a) * r, { s: 0.3 * s, g: 0.5 * s, vy: 0.24 * s, vx: 0.08 * s, c: [0.16, 0.15, 0.14], a: 0.3, l: 2.6 }); }
      if (D.length && Math.random() < 0.7) { const t = D[Math.floor(Math.random() * D.length)], [x, , z] = this.xyz(t); this.puff(x + (Math.random() - 0.5) * 0.5 * s, -z, { s: 0.35 * s, g: 0.6 * s, vy: 0.45 * s, vx: 0.1 * s, c: [0.07, 0.065, 0.06], a: 0.45, l: 3, y: 0.3 * s }); }
    }
    const P = this.parts, pos = this.pg.attributes.position.array, col = this.pg.attributes.pc.array, sz = this.pg.attributes.ps.array;
    let n = 0;
    for (const p of P) {
      p.t += dt; if (p.t >= p.l) continue;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.s += p.g * dt;
      const k = p.t / p.l; pos[n * 3] = p.x; pos[n * 3 + 1] = p.y; pos[n * 3 + 2] = p.z; col[n * 4] = p.c[0]; col[n * 4 + 1] = p.c[1]; col[n * 4 + 2] = p.c[2]; col[n * 4 + 3] = p.a * (k < 0.12 ? k / 0.12 : 1 - (k - 0.12) / 0.88); sz[n] = p.s; n++;
      if (n >= 420) break;
    }
    this.parts = P.filter((p) => p.t < p.l); this.pg.setDrawRange(0, n);
    for (const a of Object.values(this.pg.attributes)) a.needsUpdate = true;
    this.puffs.material.uniforms.k.value = this.canvas.height / (2 * Math.tan(this.cam.fov * Math.PI / 360)) * 1.0;
  }
  // ------------------------------------------------------------------ camera and hands
  flyTo(lon, lat, dist = this.goal.dist, pitch = null) { const g = this.goal; g.x = lon; g.z = -lat; g.dist = clamp(dist, 7, 235); if (pitch !== null) g.pitch = pitch; this.glide = 2.6; }
  jump(lon, lat, dist) { this.flyTo(lon, lat, dist); Object.assign(this.view, this.goal); }
  fitGoal() { const g = this.goal; g.dist = clamp(g.dist, 7, 235); g.x = clamp(g.x, -176, 176); g.z = clamp(g.z, -80, 54); g.pitch = clamp(g.pitch, 0.42, 1.45); }
  bind() {
    const cv = this.canvas, ptr = new Map(); let moved = 0, two = null;
    const on = (e, f, o) => cv.addEventListener(e, f, o);
    on('contextmenu', (e) => e.preventDefault());
    on('pointerdown', (e) => { try { cv.setPointerCapture(e.pointerId); } catch (x) { /* a synthetic pointer */ } ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button, alt: e.ctrlKey || e.shiftKey }); if (ptr.size === 1) moved = 0; two = null; this.glide = 9; });
    on('pointermove', (e) => {
      const p = ptr.get(e.pointerId);
      if (!p) { if (e.pointerType === 'mouse') this.hoverAt(e); return; }
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
      if (ptr.size === 2) {                                   // pinch: zoom, and twist to turn
        const [a, b] = [...ptr.values()], d = Math.hypot(a.x - b.x, a.y - b.y), an = Math.atan2(b.y - a.y, b.x - a.x), my = (a.y + b.y) / 2;
        if (two) { this.goal.dist *= two.d / Math.max(20, d); let da = an - two.an; da = Math.atan2(Math.sin(da), Math.cos(da)); this.goal.yaw += da; this.goal.pitch -= (my - two.my) * 0.003; this.fitGoal(); }
        two = { d, an, my }; return;
      }
      if (p.b === 2 || p.alt) { this.goal.yaw -= dx * 0.005; this.goal.pitch += dy * 0.004; } else this.pan(dx, dy);
      this.fitGoal();
    });
    const up = (e) => { const had = ptr.get(e.pointerId); ptr.delete(e.pointerId); two = null; if (had && moved < 7 && !ptr.size && e.type === 'pointerup' && had.b === 0) this.pick(e); };
    on('pointerup', up); on('pointercancel', up);
    on('wheel', (e) => { e.preventDefault(); const g = this.goal, k = Math.exp(clamp(e.deltaY, -240, 240) * 0.0016), at = this.groundAt(e), d0 = g.dist; g.dist = clamp(g.dist * k, 7, 235); if (at && k < 1) { const f = 1 - g.dist / d0; g.x += (at.x - g.x) * f; g.z += (at.z - g.z) * f; } this.fitGoal(); this.glide = 9; }, { passive: false });
    on('pointerleave', () => { if (this.hov) { this.hov = null; cv.style.cursor = ''; this.place(); } });
  }
  pan(dx, dy) { const g = this.goal, k = g.dist * 2 * Math.tan(this.cam.fov * Math.PI / 360) / Math.max(200, this.vh), c = Math.cos(g.yaw), s = Math.sin(g.yaw), fy = dy / Math.max(0.5, Math.sin(g.pitch)); g.x -= (dx * c + fy * s) * k; g.z -= (-dx * s + fy * c) * k; }
  ray(e) { const r = this.canvas.getBoundingClientRect(), q = this.rc || (this.rc = new THREE.Raycaster()); q.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.cam); return q; }
  groundAt(e) { const p = new THREE.Vector3(); return this.ray(e).ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p) ? p : null; }
  // what is under the pointer: the nearest miniature on the screen
  at(e) {
    const r = this.canvas.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, s = this.figScale;
    let best = null, bd = 1e9;
    const px = this.vh / (2 * Math.tan(this.cam.fov * Math.PI / 360)) / this.view.dist, rad = Math.max(e.pointerType === 'touch' ? 26 : 16, 1.05 * s * px);
    for (const t of this.tok.values()) { if (!this.shown(t)) continue; const [x, y, z] = this.xyz(t), q = this.project([x, y + 0.45 * s, z]); if (!q) continue; const d = Math.hypot(q[0] - mx, q[1] - my); if (d < rad && d < bd) { bd = d; best = { unit: t.id }; } }
    for (const k of this.b.raids) { if (!k.at) continue; const q = this.project([k.at[0], k.at[2] + 0.35 * s, -k.at[1]]); if (!q) continue; const d = Math.hypot(q[0] - mx, q[1] - my); if (d < rad * 1.2 && d < bd) { bd = d; best = { raid: k.id }; } }
    return best;
  }
  hoverAt(e) {
    const now = performance.now(); if (now - (this.hovT || 0) < 45) return; this.hovT = now;
    const h = this.at(e), k = JSON.stringify(h);
    if (k !== this.hovK) { this.hovK = k; this.hov = h; this.canvas.style.cursor = h ? 'pointer' : ''; this.dirty = true; this.place(); }
  }
  pick(e) {
    const h = this.at(e);
    if (h) { this.o.onPick(h); return; }
    const p = this.groundAt(e); if (!p) return;
    const lon = p.x, lat = -p.z, f = FRONTS.map((x) => { const v = FRONT_VIEW[x.id]; return { id: x.id, d: distDeg({ lon, lat }, { lon: v[0], lat: v[1] }) }; }).sort((a, b) => a.d - b.d)[0];
    this.o.onPick(f.d < 5.5 && this.view.dist > 40 ? { front: f.id } : null, { lon, lat });
  }
  select(sel) {
    this.sel = sel; this.dirty = true;
    this.place();
  }
  focus(sel) {
    if (!sel) return;
    const wide = this.vw > 820, side = (d) => (wide ? d * 0.16 : 0), tall = !wide && this.vh > this.vw, low = (d) => (tall ? -d * 0.19 : 0);        // leave room for the card at the right (on a phone: below)
    if (sel.unit) { const u = unitOf(this.b, sel.unit); if (u) { const d = Math.min(this.goal.dist, 26); this.flyTo(u.lon + side(d), u.lat + low(d), d); } } else if (sel.raid) { const r = this.b.raids.find((x) => x.id === sel.raid); if (r) { const d = clamp(distDeg(r.from, r.to) * 1.7, 26, 110); this.flyTo((r.from.lon + r.to.lon) / 2 + side(d), (r.from.lat + r.to.lat) / 2 + low(d), d); } } else if (sel.front) { const v = FRONT_VIEW[sel.front]; const d = v[2] * (tall ? 1.6 : 1.15); this.flyTo(v[0] + side(d), v[1] + low(d), d); }
  }
  // the tokens as they stood before (until playDay moves them)
  hold(from) { for (const t of this.tok.values()) { const f = from.get(t.id); if (f) { t.lon = f.lon; t.lat = f.lat; t.hp = f.hp; } } this.place(true); }
  // ------------------------------------------------------------------ a day passes (or several): from the old places to the new ones
  // from: Map id -> {lon, lat, hp} before the day; done when the animation is over
  playDay(from, news = [], secs = 1.6) {
    return new Promise((ok) => {
      const T = [];
      for (const t of this.tok.values()) { const f = from.get(t.id); if (f) T.push({ t, f, lon: t.u.lon, lat: t.u.lat, hp: t.u.hp }); else { t.pop = 0; T.push({ t, f: null }); } }
      for (const x of T) if (x.f) { x.t.lon = x.f.lon; x.t.lat = x.f.lat; x.t.hp = x.f.hp; }
      const R = this.b.raids.map((r) => ({ r, k1: this.raidK(r), k0: r.lk ?? 0.04 }));
      for (const x of R) x.r.k = x.k0;
      const t0 = this.time, q = news.filter((n) => n.lon !== undefined).slice(0, 7); let shown = 0;
      this.anims.push((t) => {
        const k = clamp((t - t0) / secs, 0, 1), e = ease(k);
        for (const x of T) if (x.f) { x.t.lon = x.f.lon + dlon(x.lon, x.f.lon) * e; x.t.lat = x.f.lat + (x.lat - x.f.lat) * e; x.t.hp = x.f.hp + (x.hp - x.f.hp) * e; } else x.t.pop = e;
        for (const x of R) x.r.k = x.k0 + (x.k1 - x.k0) * e;
        while (shown < q.length && k > (shown + 0.5) / (q.length + 1)) { const n = q[shown++]; this.newsFx(n); }
        this.place(k >= 1);
        if (k < 1) return true;
        for (const x of R) { x.r.lk = x.k1; delete x.r.k; }
        ok(); return false;
      });
    });
  }
  newsFx(n) {
    const c = { bombed: ['💥', 'bad'], sunk: ['⚓ ELSÜLLYEDT', 'bad'], destroyed: ['✖ MEGSEMMISÜLT', 'bad'], captured: ['⚑ ELESETT', 'warn'], offensive: ['⚔ OFFENZÍVA', 'warn'], raidstop: ['🛡 ELHÁRÍTVA', 'good'], arrive: ['＋ ERŐSÍTÉS', ''], advance: ['▲ ELŐRETÖRÉS', 'warn'], lost: ['✖', 'bad'] }[n.kind];
    if (['bombed', 'sunk', 'destroyed', 'lost'].includes(n.kind)) this.explode(n, n.kind === 'bombed' ? 1 : 1.3);
    if (c) this.toast(n, c[0], c[1]);
    if (this.o.onFx) this.o.onFx(n);
  }
  // ------------------------------------------------------------------ the loop
  frame(t) {
    const dt = clamp((t - this.last) / 1000, 0, 0.1), g = this.goal, v = this.view;
    const moving = Math.abs(g.x - v.x) + Math.abs(g.z - v.z) + Math.abs(g.dist - v.dist) * 0.3 + Math.abs(g.yaw - v.yaw) * 20 + Math.abs(g.pitch - v.pitch) * 20 > 0.004;
    if (!moving && !this.anims.length && !this.dirty && t - this.last < 40) return;       // nothing moves: 25 pictures a second are enough
    this.last = t; this.time += dt;
    if (this.fade) for (const k of Object.keys(this.fade)) { this.uni[k].value = Math.min(1, this.uni[k].value + dt * 1.4); if (this.uni[k].value >= 1) delete this.fade[k]; }
    const a = 1 - Math.exp(-dt * (this.glide || 5));
    let dy = g.yaw - v.yaw; v.x += (g.x - v.x) * a; v.z += (g.z - v.z) * a; v.dist *= Math.pow(g.dist / v.dist, a); v.yaw += dy * a; v.pitch += (g.pitch - v.pitch) * a;
    const c = this.cam, y0 = this.hAt(v.x, -v.z) * 0.6, cp = Math.cos(v.pitch), sp = Math.sin(v.pitch);
    c.position.set(v.x + Math.sin(v.yaw) * cp * v.dist, y0 + sp * v.dist, v.z + Math.cos(v.yaw) * cp * v.dist); c.lookAt(v.x, y0, v.z);
    c.near = Math.max(0.3, v.dist * 0.12); c.far = v.dist * 6 + 160; c.updateProjectionMatrix(); c.updateMatrixWorld();
    if (this.tU) { this.tU.value = this.time; this.wU.value = clamp(v.dist / 45, 0.42, 2.2); }
    this.anims = this.anims.filter((f) => f(this.time));
    // the light falls from the north west; the shadow map follows the view
    const L = Math.min(100, v.dist * 0.62 + 3), S = this.sun; S.target.position.set(v.x, 0, v.z - v.dist * 0.05); S.position.set(v.x - L * 0.9, L * 1.25, v.z - L * 0.75);
    const sc = S.shadow.camera; sc.left = -L; sc.right = L; sc.top = L; sc.bottom = -L; sc.near = 1; sc.far = L * 4; sc.updateProjectionMatrix();
    let settle = false; for (const o of this.tok.values()) { if (o.pop < 1 && !this.anims.length) { o.pop = Math.min(1, o.pop + dt * 2.4); settle = true; } if (Math.abs((o.sx || 0) - o.ox) + Math.abs((o.sz || 0) - o.oz) > 0.003) settle = true; }
    if (moving || settle || this.dirty) this.place();
    this.stepPuffs(dt);
    const sel = this.sel && (this.sel.unit ? this.tok.get(this.sel.unit) : null);
    this.ring.visible = !!sel;
    if (sel) { const [x, y, z] = this.xyz(sel), s = this.figScale * (1 + 0.05 * Math.sin(this.time * 4)); this.ring.position.set(x, y + 0.03, z); this.ring.scale.set(s, s, 1); }
    this.borders.material.opacity = clamp(0.75 - v.dist * 0.0032, 0.22, 0.62);
    if (this.clouds) { const q = this.clouds.material; q.map.offset.x = this.time * 0.0011; q.map.offset.y = Math.sin(this.time * 0.02) * 0.01; q.opacity = clamp((v.dist - 34) / 90, 0, 1) * 0.5; this.clouds.visible = q.opacity > 0.01; }
    this.gl.render(this.scene, c);
    this.drawMarks();
    this.dirty = false;
  }
}
void merge; void PIDX; void DISPUTED; void cellOf;
