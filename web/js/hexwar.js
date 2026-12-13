// Hadi tábla: the world war as a 3D tabletop. A hex grid over a coarse world map, the troops of every power as little
// figures standing on it, a right side panel with the picked hex and the mission button.
// The board model (makeBoard / stepBoard) is plain data saved inside the war (`w.board`); HexMap is only the view.
// The player does not command the troops: they fight on their own and the player's sorties tip the scale (nudgeBoard).
import { POWERS, FRONTS, atWar, alliedWith } from './campaign.js';

const R = 3;                     // hex circumradius in degrees
const W = Math.sqrt(3) * R;      // hex width
const COLS = Math.ceil(360 / W), ROWS = Math.floor(134 / (1.5 * R));
const hexLon = (c, r) => -180 + W * (c + 0.5 + 0.5 * (r & 1));
const hexLat = (r) => 80 - R - 1.5 * R * r;
export const hexAt = (lon, lat) => {      // nearest hex centre of a point
  let best = null, bd = 1e9;
  const r0 = Math.round((80 - R - lat) / (1.5 * R));
  for (let r = Math.max(0, r0 - 1); r <= Math.min(ROWS - 1, r0 + 1); r++) {
    const c0 = Math.round((lon + 180) / W - 0.5 - 0.5 * (r & 1));
    for (let c = c0 - 1; c <= c0 + 1; c++) {
      if (c < 0 || c >= COLS) continue;
      const d = (hexLon(c, r) - lon) ** 2 + (hexLat(r) - lat) ** 2;
      if (d < bd) { bd = d; best = { c, r }; }
    }
  }
  return best;
};
const NB = [[[1, 0], [0, -1], [-1, -1], [-1, 0], [-1, 1], [0, 1]], [[1, 0], [1, -1], [0, -1], [-1, 0], [0, 1], [1, 1]]];   // odd-r
export const neighbours = (c, r) => NB[r & 1].map(([dc, dr]) => ({ c: c + dc, r: r + dr })).filter((h) => h.c >= 0 && h.c < COLS && h.r >= 0 && h.r < ROWS);
const dist = (a, b) => Math.hypot(hexLon(a.c, a.r) - hexLon(b.c, b.r), (hexLat(a.r) - hexLat(b.r)) * 1.0) / W;   // in hex widths (~hex steps)

// ---- the land: coarse continent outlines [lon, lat]
const LAND = [
  [[-168, 66], [-162, 70], [-150, 71], [-128, 70], [-110, 68], [-95, 72], [-85, 69], [-82, 64], [-93, 59], [-94, 58], [-85, 55], [-80, 52], [-79, 56], [-77, 62], [-70, 60], [-62, 58], [-56, 52], [-60, 47], [-66, 44], [-70, 42], [-74, 40], [-76, 35], [-81, 31], [-80, 26], [-83, 29], [-90, 30], [-97, 27], [-97, 22], [-92, 18], [-88, 21], [-87, 16], [-83, 15], [-83, 10], [-78, 8], [-80, 7], [-85, 10], [-92, 14], [-105, 20], [-112, 28], [-115, 32], [-118, 34], [-122, 37], [-124, 42], [-124, 48], [-130, 54], [-138, 59], [-148, 60], [-155, 57], [-165, 55], [-162, 60], [-166, 63]],
  [[-73, 78], [-60, 82], [-30, 83], [-20, 80], [-20, 70], [-40, 62], [-50, 64], [-55, 70], [-68, 76]],
  [[-78, 8], [-72, 12], [-62, 10], [-52, 5], [-50, 0], [-40, -3], [-35, -7], [-39, -15], [-41, -22], [-48, -26], [-53, -34], [-58, -38], [-62, -40], [-65, -46], [-68, -52], [-72, -54], [-74, -48], [-73, -38], [-71, -30], [-70, -18], [-76, -14], [-81, -5], [-80, 0], [-77, 4]],
  [[-9, 37], [-9, 43], [-2, 44], [-4, 48], [2, 51], [8, 54], [8, 57], [10, 59], [5, 60], [5, 63], [14, 68], [20, 70], [30, 71], [41, 67], [44, 68], [60, 69], [70, 73], [80, 73], [100, 77], [112, 74], [130, 72], [142, 72], [160, 70], [170, 70], [180, 68], [180, 65], [178, 63], [163, 60], [156, 51], [155, 58], [150, 59], [140, 54], [142, 47], [135, 43], [130, 42], [129, 35], [126, 35], [126, 38], [121, 40], [122, 37], [119, 35], [122, 30], [120, 24], [117, 23], [110, 21], [108, 18], [106, 10], [104, 9], [100, 13], [100, 7], [103, 1], [98, 8], [98, 16], [94, 18], [92, 22], [87, 21], [80, 15], [78, 8], [73, 17], [72, 21], [68, 23], [62, 25], [57, 26], [56, 27], [50, 30], [48, 29], [51, 25], [56, 24], [59, 22], [52, 16], [43, 13], [39, 21], [35, 28], [34, 31], [36, 36], [27, 37], [24, 38], [22, 36], [20, 40], [19, 42], [14, 45], [18, 40], [16, 38], [12, 42], [8, 44], [3, 43], [-1, 37], [-6, 36]],
  [[-17, 21], [-10, 30], [-6, 36], [10, 37], [11, 33], [20, 31], [32, 31], [34, 28], [43, 12], [51, 12], [44, 0], [40, -10], [40, -16], [35, -24], [32, -29], [26, -34], [19, -35], [16, -28], [12, -17], [13, -8], [9, 3], [-8, 4], [-13, 8], [-17, 15]],
  [[114, -22], [122, -18], [130, -12], [136, -12], [142, -11], [146, -19], [153, -26], [150, -37], [141, -38], [135, -34], [130, -32], [115, -34], [113, -26]],
  [[-5, 50], [1, 51], [2, 53], [-1, 56], [-2, 58], [-5, 58.5], [-6, 56], [-3, 54], [-5, 52]],
  [[-24, 64], [-22, 66.5], [-14, 66], [-14, 64.5], [-19, 63.5]],
  [[130, 31], [135, 34], [141, 36], [142, 40], [142, 45], [140, 43], [137, 37], [131, 34]],
  [[44, -25], [50, -15], [49, -12], [44, -17]],
  [[95, 5], [98, 4], [106, -5], [104, -6], [100, -2]], [[109, 1], [117, 7], [119, 1], [116, -4], [110, -3]], [[131, -1], [141, -3], [150, -10], [141, -9], [135, -4]], [[120, 18], [122, 18], [126, 7], [122, 8]],
];
const SEAS = [   // inland seas cut out of the land
  [[28, 41.5], [41, 41], [41.5, 45], [38, 47], [35, 46.5], [31, 46.5], [28, 44]],
  [[47, 45], [53, 47], [54, 40], [50, 37], [49, 40]],
];
const inPoly = (p, x, y) => { let o = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, yi] = p[i], [xj, yj] = p[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) o = !o; } return o; };
const isLandAt = (x, y) => LAND.some((p) => inPoly(p, x, y)) && !SEAS.some((p) => inPoly(p, x, y));
let GRID = null;
function grid() {
  if (GRID) return GRID;
  const land = new Uint8Array(COLS * ROWS);
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const x = hexLon(c, r), y = hexLat(r), s = R * 0.5;
    let n = isLandAt(x, y) ? 1 : 0;
    for (const [dx, dy] of [[s, 0], [-s, 0], [0, s], [0, -s]]) if (isLandAt(x + dx, y + dy)) n++;
    land[r * COLS + c] = n >= 3 ? 1 : 0;
  }
  for (const f of FRONTS) { const h = hexAt(f.lon, f.lat); if (h) land[h.r * COLS + h.c] = f.sea ? 0 : 1; }
  GRID = { land };
  return GRID;
}
export const isLand = (c, r) => !!grid().land[r * COLS + c];

// ---- the board: the troops standing on the map
const KIND_HU = { army: 'Páncélos- és gyalogos hadtest', fleet: 'Hadihajó-kötelék', airbase: 'Légibázis', sam: 'Légvédelem', bomber: 'Bombázó-raj' };
export const kindName = (k) => KIND_HU[k] || k;
function nearestOf(c, r, wantLand, taken, maxRing = 6) {
  for (let ring = 0; ring <= maxRing; ring++) {
    const cand = [];
    for (let dr = -ring; dr <= ring; dr++) for (let dc = -ring; dc <= ring; dc++) {
      const cc = c + dc, rr = r + dr;
      if (cc < 0 || cc >= COLS || rr < 0 || rr >= ROWS || isLand(cc, rr) !== wantLand || taken.has(rr * COLS + cc)) continue;
      cand.push({ c: cc, r: rr, d: dist({ c, r }, { c: cc, r: rr }) });
    }
    cand.sort((a, b) => a.d - b.d);
    if (cand.length && cand[0].d <= ring + 1) return cand[0];
  }
  return null;
}
export function makeBoard(w) {
  const units = [], taken = new Set();
  let id = 1;
  const put = (side, kind, h, front, n) => { if (!h) return; taken.add(h.r * COLS + h.c); units.push({ id: id++, side, kind, c: h.c, r: h.r, n, front, home: { c: h.c, r: h.r } }); };
  for (const f of FRONTS) {
    const ctr = hexAt(f.lon, f.lat), ang0 = (f.lat * 7 + f.lon) % 6;
    f.sides.forEach((s, i) => {
      const a = (ang0 + i * (6 / f.sides.length)) * Math.PI / 3, rad = 2.2;
      const cc = Math.round(ctr.c + Math.cos(a) * rad), rr = Math.round(ctr.r + Math.sin(a) * rad * 0.9);
      const sea = !!f.sea;
      put(s, sea ? 'fleet' : 'army', nearestOf(cc, rr, !sea, taken), f.id, s === 'us' || s === 'cn' ? 4 : 3);
      const b = nearestOf(cc + (i % 2 ? 2 : -2), rr + 1, true, taken, 9);
      put(s, 'airbase', b, f.id, 3);
      if (!sea) put(s, 'sam', nearestOf(cc, rr + 1, true, taken), f.id, 2);
    });
  }
  return { units, nextId: id, day: w.day || 0 };
}
const rnd = (w) => { w.seed = (w.seed * 1664525 + 1013904223) % 4294967296; return w.seed / 4294967296; };
export function stepBoard(w) {
  const b = w.board || (w.board = makeBoard(w));
  b.day = w.day;
  const fighters = b.units.filter((u) => u.kind === 'army' || u.kind === 'fleet');
  const dead = new Set();
  for (const u of fighters) {
    if (dead.has(u.id)) continue;
    let foe = null, fd = 99;
    for (const v of fighters) if (v.side !== u.side && !dead.has(v.id) && v.kind === u.kind && atWar(w, u.side, v.side) && v.front === u.front) { const d = dist(u, v); if (d < fd) { fd = d; foe = v; } }
    if (!foe) continue;
    if (fd > 1.2) { const to = stepToward(u, foe, b); if (to) { u.c = to.c; u.r = to.r; } continue; }       // close in
    const pa = u.n * (0.7 + rnd(w) * 0.6) * (POWERS[u.side] ? 1 : 1), pb = foe.n * (0.7 + rnd(w) * 0.6);
    if (pa >= pb) foe.n -= 1; else u.n -= 1;
    for (const x of [u, foe]) if (x.n <= 0) dead.add(x.id);
  }
  // support units of a dead army go home; every 3rd day the survivors get stronger and the dead come back later
  b.units = b.units.filter((u) => !dead.has(u.id));
  if (w.day % 3 === 0) for (const u of b.units) if (u.n < 4 && !(w.powers[u.side] || {}).out) u.n += 1;
  if (w.day % 5 === 0) for (const f of FRONTS) for (const s of f.sides) {
    const kind = f.sea ? 'fleet' : 'army';
    if (!b.units.some((u) => u.front === f.id && u.side === s && u.kind === kind) && !(w.powers[s] || {}).out) {
      const home = b.units.find((u) => u.front === f.id && u.side === s && u.kind === 'airbase');
      const h = nearestOf(home ? home.c : hexAt(f.lon, f.lat).c, home ? home.r : hexAt(f.lon, f.lat).r, !f.sea, new Set(b.units.map((u) => u.r * COLS + u.c)), 5);
      if (h) b.units.push({ id: b.nextId++, side: s, kind, c: h.c, r: h.r, n: 2, front: f.id, home: { c: h.c, r: h.r } });
    }
  }
}
function stepToward(u, foe, b) {
  let best = null, bd = dist(u, foe);
  const occ = new Set(b.units.map((x) => x.r * COLS + x.c));
  for (const h of neighbours(u.c, u.r)) {
    if (isLand(h.c, h.r) !== (u.kind === 'army') || occ.has(h.r * COLS + h.c)) continue;
    const d = dist(h, foe);
    if (d < bd) { bd = d; best = h; }
  }
  return best;
}
// the player's sortie result tips the local fight: win = our troops hold and the enemy's weaken
export function nudgeBoard(w, frontId, won) {
  const b = w.board; if (!b) return;
  const me = w.player;
  for (const u of b.units) if (u.front === frontId && (u.kind === 'army' || u.kind === 'fleet')) {
    if (u.side === me || alliedWith(w, me, u.side)) { if (won) u.n = Math.min(5, u.n + 1); else u.n = Math.max(1, u.n - 1); }
    else if (atWar(w, me, u.side) && won) u.n = Math.max(1, u.n - 1);
  }
}

// ---- the 3D view
const hexColour = (owner, land) => { const base = new THREE.Color(land ? 0x66705a : 0x12304a); return owner ? base.lerp(new THREE.Color(POWERS[owner].colour), land ? 0.55 : 0.4) : base; };

export class HexMap {
  constructor(root, w, opts = {}) {
    this.w = w; this.opts = opts; this.sel = null;
    if (!w.board) w.board = makeBoard(w);
    const el = this.el = document.createElement('div');
    el.className = 'hexwar';
    el.innerHTML = `<canvas></canvas>
      <div class="hw-top"><b>🗺 Hadi tábla</b><span>${w.day}. nap</span><button type="button" class="hw-x">✕ Vissza</button></div>
      <div class="hw-side"><div class="hw-info"><h3>Világtérkép</h3><p>Kattints egy hexára vagy egy figurára. Egér: forgatás (bal gomb), mozgatás (jobb gomb), görgő: zoom.</p></div></div>`;
    root.appendChild(el);
    this.canvas = el.querySelector('canvas');
    el.querySelector('.hw-x').onclick = () => this.close();
    this.info = el.querySelector('.hw-info');
    this.initScene();
    this.rebuild();
    this.bind();
    this.running = true;
    this.t0 = performance.now();
    const loop = (t) => { if (!this.running) return; this.frame(t); this.raf = requestAnimationFrame(loop); };
    this.raf = requestAnimationFrame(loop);
  }
  close() { this.running = false; cancelAnimationFrame(this.raf); this.ro && this.ro.disconnect(); this.renderer.dispose(); this.el.remove(); if (this.opts.onClose) this.opts.onClose(); }
  initScene() {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
    r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    r.setClearColor(0x0a1622);
    const s = this.scene = new THREE.Scene();
    s.fog = new THREE.Fog(0x0a1622, 330, 900);
    this.cam = new THREE.PerspectiveCamera(42, 1, 1, 1500);
    this.view = { x: 5, z: -22, dist: 235, yaw: 0, pitch: 1.05 };
    s.add(new THREE.HemisphereLight(0xcfe3ff, 0x2a3a2a, 0.9));
    const sun = new THREE.DirectionalLight(0xfff1d8, 1.1); sun.position.set(-80, 140, 60); s.add(sun);
    // table
    const t = new THREE.Mesh(new THREE.BoxGeometry(420, 4, 190), new THREE.MeshStandardMaterial({ color: 0x1b1410, roughness: 0.8 }));
    t.position.set(0, -2.6, -2); s.add(t);
    this.tokens = new THREE.Group(); s.add(this.tokens);
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(R * 0.62, 0.22, 8, 28), new THREE.MeshBasicMaterial({ color: 0xffe08a }));
    this.ring.rotation.x = Math.PI / 2; this.ring.visible = false; s.add(this.ring);
    const resize = () => { const w = this.el.clientWidth, h = this.el.clientHeight; if (!w || !h) return; r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); };
    this.ro = new ResizeObserver(resize); this.ro.observe(this.el); resize();
  }
  owners() {   // who holds which hex: the nearest unit within reach (armies and fleets claim, bases claim a little)
    const own = new Array(COLS * ROWS).fill(null);
    const us = this.w.board.units;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const land = isLand(c, r);
      let bd = land ? 2.5 : 1.9, o = null;
      for (const u of us) {
        if (isLand(u.c, u.r) !== land) continue;
        const d = dist({ c, r }, u) - (u.kind === 'army' || u.kind === 'fleet' ? 0.4 * u.n * 0.5 : 0);
        if (d < bd) { bd = d; o = u.side; }
      }
      own[r * COLS + c] = o;
    }
    return own;
  }
  rebuild() {
    const g = this.grid || null;
    if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
    const geo = new THREE.CylinderGeometry(R * 0.97, R * 0.97, 1, 6);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.05 });
    const n = COLS * ROWS, mesh = this.mesh = new THREE.InstancedMesh(geo, mat, n);
    const own = this.own = this.owners(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3();
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c, land = isLand(c, r), h = land ? 1.8 : 0.5;
      p.set(hexLon(c, r), h / 2, -hexLat(r)); sc.set(1, h, 1);
      m.compose(p, q, sc); mesh.setMatrixAt(i, m);
      const col = hexColour(own[i], land);
      col.offsetHSL(0, 0, ((c * 7 + r * 13) % 5) * 0.004);
      mesh.setColorAt(i, col);
    }
    mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
    this.scene.add(mesh);
    this.buildTokens();
  }
  buildTokens() {
    while (this.tokens.children.length) { const o = this.tokens.children.pop(); o.traverse && o.traverse((x) => { if (x.geometry) x.geometry.dispose(); }); }
    const me = this.w.player;
    for (const u of this.w.board.units) {
      const f = figure(u.kind, new THREE.Color(POWERS[u.side].colour));
      const land = isLand(u.c, u.r), y = land ? 1.8 : 0.5;
      f.position.set(hexLon(u.c, u.r), y, -hexLat(u.r));
      f.userData.unit = u;
      f.rotation.y = (u.side === me || alliedWith(this.w, me, u.side)) ? 0 : Math.PI;
      for (let i = 0; i < u.n; i++) {   // strength pips
        const pip = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        pip.position.set((i - (u.n - 1) / 2) * 0.75, 3.6, 1.4); f.add(pip);
      }
      this.tokens.add(f);
    }
    this.select(this.sel, true);
  }
  bind() {
    const cv = this.canvas, v = this.view, ptr = new Map();
    let moved = 0, last = null;
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button, shift: e.shiftKey }); moved = 0; last = null; });
    cv.addEventListener('pointermove', (e) => {
      const p = ptr.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
      if (ptr.size === 2) {   // pinch
        const [a, b] = [...ptr.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (last) v.dist = clamp(v.dist * last / d, 25, 300);
        last = d; return;
      }
      if (p.b === 2 || p.shift || e.pointerType === 'touch') this.pan(dx, dy); else { v.yaw -= dx * 0.006; v.pitch = clamp(v.pitch + dy * 0.005, 0.25, 1.45); }
    });
    const up = (e) => { const had = ptr.get(e.pointerId); ptr.delete(e.pointerId); last = null; if (had && moved < 6 && ptr.size === 0) this.pick(e); };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', (e) => { ptr.delete(e.pointerId); });
    cv.addEventListener('wheel', (e) => { e.preventDefault(); v.dist = clamp(v.dist * (1 + Math.sign(e.deltaY) * 0.12), 25, 300); }, { passive: false });
  }
  pan(dx, dy) {
    const v = this.view, k = v.dist * 0.0016, cy = Math.cos(v.yaw), sy = Math.sin(v.yaw);
    v.x -= (dx * cy + dy * sy * Math.sin(v.pitch)) * k * 1.0; v.z -= (-dx * sy + dy * cy * Math.sin(v.pitch)) * k * 1.0;
    v.x = clamp(v.x, -190, 190); v.z = clamp(v.z, -100, 70);
  }
  pick(e) {
    const rc = this.canvas.getBoundingClientRect(), ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - rc.left) / rc.width) * 2 - 1, -((e.clientY - rc.top) / rc.height) * 2 + 1), this.cam);
    const hit = new THREE.Vector3();
    if (!ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.2), hit)) return;
    const h = hexAt(hit.x, -hit.z);
    if (h && Math.abs(hexLon(h.c, h.r) - hit.x) < W) this.select(h);
  }
  select(h, silent) {
    this.sel = h;
    if (!h) { this.ring.visible = false; return; }
    const land = isLand(h.c, h.r);
    this.ring.visible = true; this.ring.position.set(hexLon(h.c, h.r), (land ? 1.8 : 0.5) + 0.3, -hexLat(h.r));
    this.showInfo(h);
  }
  frontNear(h) {
    let best = null, bd = 6.5;
    for (const f of FRONTS) { const c = hexAt(f.lon, f.lat), d = dist(h, c); if (d < bd) { bd = d; best = f; } }
    return best;
  }
  showInfo(h) {
    const w = this.w, land = isLand(h.c, h.r), here = w.board.units.filter((u) => u.c === h.c && u.r === h.r), own = this.own[h.r * COLS + h.c];
    const f = this.frontNear(h), me = w.player;
    const rel = (s) => s === me ? 'saját' : alliedWith(w, me, s) ? 'szövetséges' : atWar(w, me, s) ? 'ellenség' : 'tűzszünet';
    const units = here.map((u) => `<div class="hw-unit" style="--c:${POWERS[u.side].colour}"><b>${kindName(u.kind)}</b><span>${POWERS[u.side].name} · ${rel(u.side)} · erő ${u.n}/5</span></div>`).join('');
    const canFly = f && !(w.over);
    this.info.innerHTML = `<h3>${f ? f.name : (land ? 'Szárazföld' : 'Nyílt víz')}</h3>
      <p class="hw-sub">${land ? 'szárazföld' : 'tenger'}${own ? ' · ' + POWERS[own].name + ' területe' : ' · gazdátlan'}</p>
      ${f ? `<p>${f.why}</p>` : ''}${units || '<p class="hw-sub">Itt nincs csapat.</p>'}
      <button type="button" class="primary hw-go" ${canFly ? '' : 'disabled'}>${canFly ? 'Küldetés indítása' : 'Itt nincs front'}</button>`;
    const go = this.info.querySelector('.hw-go');
    if (go && canFly) go.onclick = () => { const cb = this.opts.onMission; this.close(); if (cb) cb(f, h, here); };
  }
  frame(t) {
    const v = this.view, c = this.cam;
    c.position.set(v.x + Math.sin(v.yaw) * Math.cos(v.pitch) * v.dist, Math.sin(v.pitch) * v.dist, v.z + Math.cos(v.yaw) * Math.cos(v.pitch) * v.dist);
    c.lookAt(v.x, 0, v.z);
    const s = 1 + Math.sin(t * 0.006) * 0.08; this.ring.scale.set(s, s, s);
    this.renderer.render(this.scene, c);
  }
}
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// ---- the little figures
function figure(kind, col) {
  const g = new THREE.Group();
  const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, metalness: 0.2, ...o });
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m; };
  const body = M(col), dark = M(col.clone().multiplyScalar(0.55)), grey = M(0x7b8088);
  add(new THREE.CylinderGeometry(R * 0.55, R * 0.6, 0.4, 16), M(0x20262e), 0, 0.2, 0);          // base disc
  if (kind === 'army') {   // a tank
    add(new THREE.BoxGeometry(3.6, 0.9, 2.1), body, 0, 1.0, 0);
    add(new THREE.BoxGeometry(3.9, 0.5, 0.45), dark, 0, 0.75, 1.15); add(new THREE.BoxGeometry(3.9, 0.5, 0.45), dark, 0, 0.75, -1.15);
    add(new THREE.CylinderGeometry(0.85, 1.0, 0.7, 10), body, 0.1, 1.75, 0);
    add(new THREE.CylinderGeometry(0.16, 0.16, 2.4, 6), grey, 1.7, 1.8, 0, 0, 0, Math.PI / 2);
  } else if (kind === 'fleet') {   // a warship
    const hull = add(new THREE.BoxGeometry(5.2, 1.0, 1.5), body, 0, 0.9, 0);
    add(new THREE.CylinderGeometry(0.0, 0.75, 1.0, 4), body, 2.9, 0.9, 0, 0, Math.PI / 4, Math.PI / 2);
    add(new THREE.BoxGeometry(1.7, 1.0, 1.1), dark, -0.4, 1.8, 0); add(new THREE.BoxGeometry(0.8, 0.8, 0.8), body, -0.5, 2.6, 0);
    add(new THREE.CylinderGeometry(0.12, 0.12, 1.6, 6), grey, 1.4, 1.5, 0, 0, 0, Math.PI / 2);
    add(new THREE.CylinderGeometry(0.05, 0.05, 1.4, 4), grey, -0.5, 3.5, 0);
  } else if (kind === 'airbase') {
    add(new THREE.BoxGeometry(6, 0.25, 1.3), M(0x3a3d42), 0, 0.5, 0.5);
    add(new THREE.BoxGeometry(1.1, 1.3, 1.1), body, -1.8, 1.0, -1.3); add(new THREE.CylinderGeometry(0.5, 0.35, 0.5, 8), M(0x9ec7e6), -1.8, 1.9, -1.3);
    add(new THREE.BoxGeometry(1.6, 0.9, 1.0), dark, 1.5, 0.9, -1.3);
    add(new THREE.ConeGeometry(0.28, 1.4, 6), body, 0.4, 0.95, 0.5, 0, 0, -Math.PI / 2);        // a parked jet
    add(new THREE.BoxGeometry(0.2, 0.06, 1.4), body, 0.2, 0.95, 0.5);
  } else if (kind === 'sam') {
    add(new THREE.BoxGeometry(2.6, 0.7, 1.5), dark, 0, 0.8, 0);
    for (let i = -1; i <= 1; i += 2) add(new THREE.CylinderGeometry(0.2, 0.2, 2.4, 8), body, 0.2, 1.9, i * 0.45, 0, 0, 0.5);
    add(new THREE.CylinderGeometry(0.9, 0.9, 0.12, 14), grey, -0.8, 1.3, 0);
  } else {   // bomber
    add(new THREE.CylinderGeometry(0.4, 0.3, 4.6, 8), body, 0, 1.6, 0, 0, 0, Math.PI / 2);
    add(new THREE.BoxGeometry(1.4, 0.1, 5.6), body, 0, 1.6, 0); add(new THREE.BoxGeometry(0.9, 0.08, 2.0), dark, -2.0, 1.7, 0);
  }
  return g;
}
