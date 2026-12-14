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
let WORLD = null;       // real coastlines (Natural Earth 110m): { land: rings, borders: rings }, loaded by loadWorld()
export async function loadWorld() {
  if (WORLD) return WORLD;
  try {
    const j = await (await fetch('assets/world.json')).json();
    for (const k of ['land', 'borders']) j[k] = j[k].map((ring) => { let wrap = false; for (let i = 1; i < ring.length; i++) if (Math.abs(ring[i][0] - ring[i - 1][0]) > 180) wrap = true; if (wrap) { let off = 0; ring = ring.map(([x, y], i, A) => { if (i && Math.abs(x - A[i - 1][0]) > 180) off += x < A[i - 1][0] ? 360 : -360; return [x + off, y]; }); } let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const [x, y] of ring) { if (x < a) a = x; if (x > b) b = x; if (y < c) c = y; if (y > d) d = y; } return { ring, wrap, box: [a, b, c, d] }; });
    WORLD = j; GRID = null;
  } catch (e) { /* offline build without the file: the coarse outlines below stay */ }
  return WORLD;
}
const isLandAt = (x, y) => {
  if (WORLD) { let o = false; for (const { ring, box, wrap } of WORLD.land) { if (y < box[2] || y > box[3]) continue; let hit = false; for (const xs of wrap ? [x, x + 360, x - 360] : [x]) if (xs >= box[0] && xs <= box[1] && inPoly(ring, xs, y)) hit = true; if (hit) o = !o; } return o; }
  return LAND.some((p) => inPoly(p, x, y)) && !SEAS.some((p) => inPoly(p, x, y));
};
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
  raidStep(w, b);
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
// bomber raids: a power's airbase sends bombers at an enemy airbase / army / fleet of the same front. They fly for two
// days; on arrival the target loses strength unless the raid was stopped. A raid at the player's side is held until the
// player's scramble decides it (`pending`, set by the career: careermode.js).
function raidStep(w, b) {
  b.raids = b.raids || [];
  const powers = Object.keys(POWERS).filter((s) => !(w.powers[s] || {}).out);
  for (const s of powers) {
    if (b.raids.length >= 6 || rnd(w) > 0.28) continue;
    const bases = b.units.filter((u) => u.side === s && u.kind === 'airbase');
    if (!bases.length) continue;
    const from = bases[Math.floor(rnd(w) * bases.length)];
    const targets = b.units.filter((u) => u.front === from.front && atWar(w, s, u.side) && (u.kind === 'airbase' || u.kind === 'army' || u.kind === 'fleet'));
    if (!targets.length) continue;
    const t = targets[Math.floor(rnd(w) * targets.length)];
    b.raids.push({ id: b.nextId++, side: s, kind: 'bomber', from: { c: from.c, r: from.r }, to: { c: t.c, r: t.r }, target: t.id, tside: t.side, front: from.front, eta: 2, n: 3, lon: hexLon(from.c, from.r), lat: hexLat(from.r) });
  }
  for (const r of b.raids) {
    if (r.pending) { if (w.day - (r.pendingDay ?? w.day) > 2) raidHits(w, b, r); continue; }      // an alarm never answered
    r.eta--;
    const k = Math.max(0, Math.min(1, 1 - r.eta / 2));
    r.lon = hexLon(r.from.c, r.from.r) + (hexLon(r.to.c, r.to.r) - hexLon(r.from.c, r.from.r)) * (0.35 + 0.65 * k);
    r.lat = hexLat(r.from.r) + (hexLat(r.to.r) - hexLat(r.from.r)) * (0.35 + 0.65 * k);
    if (r.eta <= 0) raidHits(w, b, r);
  }
  b.raids = b.raids.filter((r) => !r.done);
}
function raidHits(w, b, r) {
  r.done = true;
  const t = b.units.find((u) => u.id === r.target);
  if (!t) return;
  t.n -= 2;
  const f = FRONTS.find((x) => x.id === r.front);
  if (t.side === w.player || alliedWith(w, w.player, t.side)) w.log.unshift({ day: w.day, text: `${POWERS[r.side].short} bombázók találták el: ${kindName(t.kind).toLowerCase()} (${f ? f.name : ''})` });
  b.units = b.units.filter((u) => u.n > 0);
}
// the player's interception decides a raid: stopped = it turns back, otherwise it hits now
export function resolveRaid(w, id, stopped) {
  const b = w.board; if (!b || !b.raids) return;
  const r = b.raids.find((x) => x.id === id); if (!r) return;
  if (stopped) { r.done = true; w.log.unshift({ day: w.day, text: `Elfogtuk a ${POWERS[r.side].short} bombázókat, a támadás elmaradt` }); }
  else raidHits(w, b, r);
  b.raids = b.raids.filter((x) => !x.done);
}
// a fresh raid at the player's own units (the career sounds the klaxon for it)
export function raidOnPlayer(w) {
  const b = w.board; if (!b || !b.raids) return null;
  return b.raids.find((r) => !r.pending && !r.done && r.tside === w.player && atWar(w, w.player, r.side)) || null;
}
export const samNear = (w, h) => (w.board ? w.board.units.filter((u) => u.kind === 'sam' && atWar(w, w.player, u.side) && dist(u, h) < 2.6).length : 0);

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

// a strike on the map: the hit hex loses strength in proportion to what the player destroyed
export function strikeBoard(w, hex, won, destroyed, targets) {
  const b = w.board; if (!b || !hex) return;
  const frac = targets ? destroyed / targets : won ? 1 : 0, dmg = won ? Math.max(2, Math.round(frac * 3)) : frac > 0.4 ? 1 : 0;
  for (const u of b.units) if (u.c === hex.c && u.r === hex.r && atWar(w, w.player, u.side)) u.n -= dmg;
  b.units = b.units.filter((u) => u.n > 0);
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
      <div class="hw-side"><div class="hw-info"><h3>Világtérkép</h3><p>Kattints egy helyre vagy egy figurára. Egér: forgatás (bal gomb), mozgatás (jobb gomb), görgő: zoom.</p></div></div>`;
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
    this.view = { x: 5, z: -14, dist: 215, yaw: 0, pitch: 1.05 };
    s.add(new THREE.HemisphereLight(0xcfe3ff, 0x2a3a2a, 0.9));
    const sun = new THREE.DirectionalLight(0xfff1d8, 1.1); sun.position.set(-80, 140, 60); s.add(sun);
    // table
    const t = new THREE.Mesh(new THREE.BoxGeometry(372, 4, 156), new THREE.MeshStandardMaterial({ color: 0x1b1410, roughness: 0.8 }));
    t.position.set(0, -3, -12); s.add(t);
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
  rebuild() {   // the map is one picture: real coastlines and borders, the held ground tinted by the owner
    const own = this.own = this.owners();
    const PPD = 8, Wp = 360 * PPD, Hp = 144 * PPD;     // lon -180..180, lat 84..-60
    const X = (lon) => (lon + 180) * PPD, Y = (lat) => (84 - lat) * PPD;
    const mk = () => { const c = document.createElement('canvas'); c.width = Wp; c.height = Hp; return c; };
    const trace = (g, rings) => { g.beginPath(); for (const { ring, wrap } of rings) for (const off of wrap ? [-360, 0, 360] : [0]) { ring.forEach(([x, y], i) => (i ? g.lineTo(X(x + off), Y(y)) : g.moveTo(X(x + off), Y(y)))); g.closePath(); } };
    const cv = mk(), g = cv.getContext('2d');
    const sea = g.createLinearGradient(0, 0, 0, Hp); sea.addColorStop(0, '#16385a'); sea.addColorStop(0.5, '#10304f'); sea.addColorStop(1, '#0d2a48');
    g.fillStyle = sea; g.fillRect(0, 0, Wp, Hp);
    g.strokeStyle = 'rgba(160,200,235,0.07)'; g.lineWidth = 1;     // graticule
    for (let lo = -180; lo <= 180; lo += 15) { g.beginPath(); g.moveTo(X(lo), 0); g.lineTo(X(lo), Hp); g.stroke(); }
    for (let la = -60; la <= 80; la += 15) { g.beginPath(); g.moveTo(0, Y(la)); g.lineTo(Wp, Y(la)); g.stroke(); }
    const land = WORLD ? WORLD.land : LAND.map((ring) => ({ ring }));
    // coast shadow + shallow water halo
    trace(g, land); g.lineJoin = 'round';
    g.strokeStyle = 'rgba(70,130,175,0.22)'; g.lineWidth = 10; g.stroke();
    g.strokeStyle = 'rgba(70,130,175,0.14)'; g.lineWidth = 22; g.stroke();
    // land: earthy, latitude-dependent (desert band, green, tundra), with soft noise
    const lc = mk(), lg = lc.getContext('2d');
    const grad = lg.createLinearGradient(0, 0, 0, Hp);
    for (const [la, col] of [[84, '#c9d2d6'], [66, '#8a9a7a'], [52, '#5f7f4c'], [38, '#78864f'], [26, '#b39b6a'], [12, '#6f8a45'], [0, '#3f7040'], [-14, '#6f8a45'], [-26, '#a99a67'], [-40, '#5f7f4c'], [-60, '#cfd6d8']]) grad.addColorStop((84 - la) / 144, col);
    lg.fillStyle = grad; lg.fillRect(0, 0, Wp, Hp);
    let sd = 7; const rn = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    for (let i = 0; i < 2600; i++) { const x = rn() * Wp, y = rn() * Hp, r = 12 + rn() * 46; const rg = lg.createRadialGradient(x, y, 0, x, y, r); const l = rn() < 0.5; rg.addColorStop(0, l ? 'rgba(255,255,230,0.09)' : 'rgba(20,30,10,0.10)'); rg.addColorStop(1, 'rgba(0,0,0,0)'); lg.fillStyle = rg; lg.fillRect(x - r, y - r, r * 2, r * 2); }
    // who holds what: soft colour pools around the troops, land and sea
    const us = this.w.board.units;
    for (const u of us) {
      const lon = hexLon(u.c, u.r), lat = hexLat(u.r), col = POWERS[u.side].colour, rad = (u.kind === 'army' ? 5.6 : u.kind === 'fleet' ? 4.2 : 3.2) * PPD;
      for (const [ctx, a] of [[lg, 0.5], [g, 0.0]]) {
        if (!a) continue;
        const rg = ctx.createRadialGradient(X(lon), Y(lat), 0, X(lon), Y(lat), rad); rg.addColorStop(0, col + '99'); rg.addColorStop(0.6, col + '55'); rg.addColorStop(1, col + '00');
        ctx.fillStyle = rg; ctx.fillRect(X(lon) - rad, Y(lat) - rad, rad * 2, rad * 2);
      }
    }
    const sc = mk(), sg = sc.getContext('2d');      // sea tint of fleets
    for (const u of us) if (u.kind === 'fleet') { const lon = hexLon(u.c, u.r), lat = hexLat(u.r), rad = 5 * PPD, col = POWERS[u.side].colour; const rg = sg.createRadialGradient(X(lon), Y(lat), 0, X(lon), Y(lat), rad); rg.addColorStop(0, col + '66'); rg.addColorStop(1, col + '00'); sg.fillStyle = rg; sg.fillRect(X(lon) - rad, Y(lat) - rad, rad * 2, rad * 2); }
    g.drawImage(sc, 0, 0);
    g.save(); trace(g, land); g.clip('evenodd'); g.drawImage(lc, 0, 0); g.restore();
    // borders and coast line
    if (WORLD) { g.strokeStyle = 'rgba(20,25,15,0.55)'; g.lineWidth = 1.2; trace(g, WORLD.borders); g.stroke(); }
    trace(g, land); g.strokeStyle = 'rgba(15,25,20,0.8)'; g.lineWidth = 1.8; g.stroke();
    const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 8; if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.map.dispose(); this.mesh.material.dispose(); }
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(360, 144), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, metalness: 0 }));
    this.mesh.rotation.x = -Math.PI / 2; this.mesh.position.set(0, 0.5, -12);
    this.scene.add(this.mesh);
    this.buildTokens();
  }
  buildTokens() {
    while (this.tokens.children.length) { const o = this.tokens.children.pop(); o.traverse && o.traverse((x) => { if (x.geometry) x.geometry.dispose(); }); }
    const me = this.w.player;
    for (const u of this.w.board.units) {
      const f = figure(u.kind, new THREE.Color(POWERS[u.side].colour));
      const y = 0.5;
      f.position.set(hexLon(u.c, u.r), y, -hexLat(u.r));
      f.userData.unit = u;
      f.rotation.y = (u.side === me || alliedWith(this.w, me, u.side)) ? 0 : Math.PI;
      for (let i = 0; i < u.n; i++) {   // strength pips
        const pip = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        pip.position.set((i - (u.n - 1) / 2) * 0.75, 3.6, 1.4); f.add(pip);
      }
      this.tokens.add(f);
    }
    for (const r of this.w.board.raids || []) {
      const f = figure('bomber', new THREE.Color(POWERS[r.side].colour));
      f.position.set(r.lon, 4.5, -r.lat); f.userData.raid = r;
      f.rotation.y = Math.atan2(hexLon(r.to.c, r.to.r) - r.lon, hexLat(r.to.r) - r.lat) - Math.PI / 2;
      this.tokens.add(f);
      const pts = [new THREE.Vector3(r.lon, 4.4, -r.lat), new THREE.Vector3(hexLon(r.to.c, r.to.r), 1.2, -hexLat(r.to.r))];
      const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: POWERS[r.side].colour, dashSize: 1.2, gapSize: 0.8 }));
      ln.computeLineDistances(); this.tokens.add(ln);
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
    v.x = clamp(v.x, -180, 180); v.z = clamp(v.z, -84, 60);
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
    this.ring.visible = true; this.ring.position.set(hexLon(h.c, h.r), 0.9, -hexLat(h.r));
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
    const canFly = !!f && !w.over;
    const foes = here.filter((u) => atWar(w, me, u.side)), mine = here.filter((u) => u.side === me || alliedWith(w, me, u.side));
    const opts = [];
    const KIND_STRIKE = { army: 'army', airbase: 'airbase', fleet: 'naval', sam: 'sead' };
    const seen = new Set();
    const raids = (w.board.raids || []).filter((r) => { const rh = hexAt(r.lon, r.lat); return rh && dist(rh, h) < 1.3; });
    for (const r of raids) if (atWar(w, me, r.side)) opts.push({ intercept: r.id, side: r.side, label: `🛩 ${POWERS[r.side].short} bombázók elfogása` });
    for (const u of foes) { const k = KIND_STRIKE[u.kind]; if (k && !seen.has(k)) { seen.add(k); opts.push({ strike: k, label: STRIKE_LABEL[k] }); } }
    if (!foes.length && mine.some((u) => u.kind === 'army' || u.kind === 'fleet')) opts.push({ strike: 'army', label: 'Légi támogatás a saját csapatnak' });
    this.info.innerHTML = `<h3>${f ? f.name : (land ? 'Szárazföld' : 'Nyílt víz')}</h3>
      <p class="hw-sub">${land ? 'szárazföld' : 'tenger'}${own ? ' · ' + POWERS[own].name + ' területe' : ' · gazdátlan'}</p>
      ${f ? `<p>${f.why}</p>` : ''}${raids.map((r) => `<div class="hw-unit" style="--c:${POWERS[r.side].colour}"><b>Bombázó-raj</b><span>${POWERS[r.side].name} · ${rel(r.side)} · célba ér: ${r.pending ? 'riadó!' : r.eta + ' nap'}</span></div>`).join('')}${units || (raids.length ? '' : '<p class="hw-sub">Itt nincs csapat.</p>')}
      ${canFly ? opts.map((o, i) => `<button type="button" class="primary hw-go" data-o="${i}">${o.label}</button>`).join('') : ''}
      <button type="button" class="${opts.length ? '' : 'primary '}hw-go" data-o="air" ${canFly ? '' : 'disabled'}>${canFly ? (opts.length ? 'Légi csata a fronton' : 'Küldetés indítása') : 'Itt nincs front'}</button>`;
    for (const go of this.info.querySelectorAll('.hw-go')) if (canFly) go.onclick = () => { const cb = this.opts.onMission, o = go.dataset.o === 'air' ? null : opts[Number(go.dataset.o)]; this.close(); if (cb) cb(f, h, o); };
  }
  frame(t) {
    const v = this.view, c = this.cam;
    c.position.set(v.x + Math.sin(v.yaw) * Math.cos(v.pitch) * v.dist, Math.sin(v.pitch) * v.dist, v.z + Math.cos(v.yaw) * Math.cos(v.pitch) * v.dist);
    c.lookAt(v.x, 0, v.z);
    const s = 1 + Math.sin(t * 0.006) * 0.08; this.ring.scale.set(s, s, s);
    this.renderer.render(this.scene, c);
  }
}
const STRIKE_LABEL = { army: '💥 Csapás a csapatokra', airbase: '💥 Légibázis támadása', naval: '💥 Tengeri csapás', sead: '💥 Légvédelem lerombolása (SEAD)' };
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
