// The flight decks of the heavy bombers, seen from the left seat (the V key): the instrument panel with its live
// displays (mfd.js draws them: glass panels in the modern ones, round dials in the B-52, the Tu-95, the Tu-22M3 and the
// Vulcan), the glare shield, the windscreen's posts, overhead panel, throttle levers and yokes or sticks that move with
// your hands, and the other pilot in the right seat.  Aircraft frame: +Y forward, +Z up, metres.
import { THREE, V } from './util.js';
import { fuse, boxAt } from './bombers.js';
import { buildPilot } from './pilotmodel.js';

const PI = Math.PI;
// eye: the pilot's eye; w: half the width of the cabin; glass: displays instead of dials; yoke / stick; n: throttle levers
export const DECKS = {
  b2: { eye: [-0.62, 5.2, 1.75], w: 1.24, glass: true, n: 4, col: 0x2a2e31 }, b21: { eye: [-0.6, 4.2, 1.75], w: 1.2, glass: true, n: 2, col: 0x26292c }, h20: { eye: [-0.6, 4.9, 1.75], w: 1.2, glass: true, n: 4, col: 0x34403f },
  b1b: { eye: [-0.56, 14.9, 1.02], w: 1.12, glass: true, n: 4, col: 0x2b2f32 }, b52: { eye: [-0.56, 19.5, 1.25], w: 1.2, yoke: true, n: 8, col: 0x3a3d3c },
  tu160: { eye: [-0.55, 21.9, 0.85], w: 1.12, glass: true, n: 4, col: 0x47706d }, tu95: { eye: [-0.52, 19.2, 0.95], w: 1.15, yoke: true, n: 4, col: 0x4c7571 }, tu22m: { eye: [-0.46, 13.3, 0.95], w: 1.0, yoke: true, n: 2, col: 0x4a7370 },
  h6: { eye: [-0.52, 13.2, 0.92], w: 1.05, yoke: true, glass: true, n: 2, col: 0x41555a }, vulcan: { eye: [-0.42, 12.0, 1.62], w: 0.92, n: 4, col: 0x1d1f20 }, tornado: { eye: [0, 4.35, 1.02], w: 0.56, single: true, n: 2, col: 0x2a2d2f },
};
export const deckEye = (k) => { const d = DECKS[k]; return d ? V(...d.eye) : null; };
export const deckPanel = (k) => { const d = DECKS[k]; return d ? V(d.eye[0], d.eye[1] + 0.74, d.eye[2] - 0.56) : null; };

let mats = null;
function materials(env) {
  if (!mats) mats = {
    body: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.05, side: THREE.DoubleSide, envMapIntensity: 0.15 }),
    lamp: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), screen: new THREE.MeshBasicMaterial({ color: 0x07110b }),
  };
  if (env && mats.body.envMap !== env) { mats.body.envMap = env; mats.body.needsUpdate = true; }
  return mats;
}
// a bar from a to b with a square section (window posts, rails)
function bar(a, b, w, h = w) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(), g = new THREE.BoxGeometry(w, L, h);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  return g;
}

// { group, set(controls, throttle) }
export function buildDeck(key, env) {
  const D = DECKS[key], m = materials(env), [ex, ey, ez] = D.eye, W = D.w, G = new THREE.Group(), P = [], L = [], C = D.col, dk = 0x141618, md = 0x24272a, sw = 0x8f9498;
  const add = (g, c) => P.push([g, null, c]), lamp = (g, c) => L.push([g, null, c]), box = (w, l, h, x, y, z, c) => add(boxAt(w, l, h, x, y, z), c);
  const single = !!D.single, seats = single ? [ex] : [ex, -ex];
  // ---- the panel under its glare shield, tilted towards the pilots
  const tilt = 0.26, py = ey + 0.72, pz = ez - 0.6, face = (g, x, z, out = 0) => { g.rotateX(PI / 2 - tilt); g.translate(x, py - out + (z - pz) * Math.tan(tilt), z); return g; };
  add(face(new THREE.BoxGeometry(W * 2 - 0.04, 0.62, 0.05), 0, pz, -0.03), C);
  box(W * 2, 0.42, 0.045, 0, py + 0.16, ez - 0.275, dk); box(W * 2, 0.05, 0.09, 0, py - 0.05, ez - 0.3, dk); box(W * 2, 0.7, 0.05, 0, py + 0.72, ez - 0.36, dk);
  const screen = (name, x, z, w, h, frame = 0.035) => {
    add(face(new THREE.BoxGeometry(w + frame, h + frame, 0.025), x, z, 0.004), dk);
    const s = new THREE.Mesh(face(new THREE.PlaneGeometry(w, h), x, z, 0.021), m.screen); s.name = name; G.add(s);
    // the keys round a display
    if (D.glass) for (const k of [-0.36, -0.12, 0.12, 0.36]) { add(face(new THREE.BoxGeometry(0.02, 0.012, 0.012), x + k * w, z + h / 2 + 0.012, 0.018), sw); add(face(new THREE.BoxGeometry(0.02, 0.012, 0.012), x + k * w, z - h / 2 - 0.012, 0.018), sw); }
  };
  if (single) { screen('screen_d1', -0.17, pz + 0.1, 0.22, 0.22); screen('screen_d4', 0.17, pz + 0.1, 0.22, 0.22); screen('screen_d3', 0, pz - 0.15, 0.2, 0.2); }
  else if (D.glass) {
    const q = 0.255; screen('screen_d1', ex - 0.29, pz + 0.05, q, q); screen('screen_d2', ex, pz + 0.05, q, q); screen('screen_d4', ex + 0.29, pz + 0.05, q, q);
    screen('screen_d3', 0.04, pz + 0.05, q, q); screen('screen_d5', -ex - 0.2, pz + 0.05, q, q); screen('screen_d6', -ex + 0.1, pz + 0.05, q, q);
  } else {
    screen('screen_dials', ex, pz + 0.11, 0.6, 0.3); screen('screen_dials_eng', 0.02, pz + 0.11, 0.44, 0.22); screen('screen_dials2', -ex + 0.02, pz + 0.11, 0.56, 0.28);
    screen('screen_vsd', ex - 0.14, pz - 0.18, 0.21, 0.21); screen('screen_sms', ex + 0.14, pz - 0.18, 0.21, 0.21); screen('screen_tews', 0.02, pz - 0.15, 0.17, 0.17);
    // small round gauges fill the rest of an old panel
    for (let i = 0; i < 9; i++) { const x = -W + 0.12 + i * (W * 2 - 0.24) / 8; if (Math.abs(x - ex) < 0.29 || Math.abs(x) < 0.13) continue; add(face(new THREE.CylinderGeometry(0.042, 0.042, 0.02, 18).rotateX(PI / 2), x, pz - 0.16, 0.01), dk); lamp(face(new THREE.PlaneGeometry(0.004, 0.034), x + 0.006, pz - 0.15, 0.024), 0xd8d2bf); lamp(face(new THREE.RingGeometry(0.033, 0.036, 20, 1, 0.6, 5), x, pz - 0.16, 0.0235), 0x8a8778); }
  }
  // the warning lights in a row under the shield
  for (let i = 0; i < 12; i++) { const x = -W * 0.62 + i * W * 1.24 / 11; add(face(new THREE.BoxGeometry(0.055, 0.02, 0.012), x, pz + 0.265, 0.008), dk); if (i % 5 === 2) lamp(face(new THREE.PlaneGeometry(0.045, 0.012), x, pz + 0.265, 0.016), 0x2f8f52); }
  // ---- the windscreen: raked posts, the rails, the side windows, the roof
  const y0 = ey + 1.16, y1 = ey + 0.52, z0 = ez - 0.3, z1 = ez + 0.4, wt = W * 0.84, F = 0x1b1e20;
  if (single) { for (const s of [-1, 1]) { add(bar([s * 0.5, ey + 0.75, ez - 0.3], [s * 0.2, ey + 0.5, ez + 0.3], 0.05), F); add(bar([s * 0.2, ey + 0.5, ez + 0.3], [0, ey + 0.47, ez + 0.36], 0.05), F); } }
  else {
    for (const x of [0, -W * 0.64, W * 0.64]) add(bar([x, y0, z0], [x * 0.86, y1, z1], x ? 0.075 : 0.06, 0.05), F);
    for (const s of [-1, 1]) {
      add(bar([s * W, ey + 0.86, z0 + 0.02], [s * wt, y1 - 0.06, z1], 0.09, 0.07), F); add(bar([s * W, ey + 0.2, z0], [s * wt, ey + 0.12, z1], 0.07, 0.07), F); add(bar([s * W, ey - 0.46, z0], [s * wt, ey - 0.46, z1], 0.09, 0.09), F);
      add(bar([s * W, ey + 1.1, z0], [s * W, ey - 1.3, z0], 0.06, 0.07), F); add(bar([s * wt, y1, z1], [s * wt, ey - 1.3, z1], 0.07, 0.06), F);
      box(0.05, 2.6, 1.15, s * (W + 0.02), ey - 0.1, z0 - 0.58, C); box(0.05, 1.0, 0.8, s * (W * 0.92), ey - 0.96, ez + 0.05, md);
      // the side console with its switches
      box(0.2, 1.3, 0.05, s * (W - 0.1), ey - 0.05, ez - 0.7, C); for (let i = 0; i < 9; i++) { box(0.014, 0.014, 0.034, s * (W - 0.06 - (i % 3) * 0.045), ey + 0.42 - Math.floor(i / 3) * 0.16, ez - 0.66, sw); } box(0.1, 0.16, 0.03, s * (W - 0.1), ey - 0.2, ez - 0.665, dk);
    }
    add(bar([-W, y0, z0], [W, y0, z0], 0.06, 0.07), F); add(bar([-wt, y1, z1], [wt, y1, z1], 0.09, 0.09), F);
    box(wt * 2, 1.9, 0.04, 0, ey - 0.44, z1 + 0.05, md);
    // the overhead panel
    box(0.62, 0.7, 0.05, 0, ey + 0.02, z1 + 0.005, C); for (let i = 0; i < 30; i++) box(0.012, 0.012, 0.03, -0.25 + (i % 6) * 0.1, ey + 0.28 - Math.floor(i / 6) * 0.12, z1 - 0.03, i % 11 === 4 ? 0xb03026 : sw); for (let i = 0; i < 5; i++) lamp(boxAt(0.03, 0.012, 0.004, -0.2 + i * 0.1, ey + 0.34, z1 - 0.022), i === 3 ? 0xd9a031 : 0x2f8f52);
    box(W * 2, 2.8, 0.05, 0, ey - 0.1, ez - 1.38, 0x222527); box(W * 2, 0.05, 1.9, 0, ey - 1.36, ez - 0.45, md);
  }
  // ---- the pedestal between the seats: levers that move with the throttle
  const px = single ? -0.4 : 0.0, pw = single ? 0.14 : 0.36, lev = new THREE.Group(), LP = [];
  box(pw, 0.62, 0.5, px, ey + 0.36, ez - 1.0, C); box(pw * 0.94, 0.5, 0.02, px, ey + 0.34, ez - 0.74, dk);
  for (let i = 0; i < D.n; i++) { const x = (i - (D.n - 1) / 2) * Math.min(0.055, (pw - 0.05) / D.n); LP.push([boxAt(0.012, 0.018, 0.15, x, 0, 0.075), null, sw], [boxAt(Math.min(0.036, (pw - 0.06) / D.n * 0.86), 0.04, 0.034, x, 0, 0.16), null, D.n > 4 ? 0xd9d6cb : 0x17191b]); }
  lev.add(new THREE.Mesh(fuse(LP), m.body)); lev.position.set(px, ey + 0.34, ez - 0.75); G.add(lev);
  // ---- yokes or sticks
  const hands = seats.map((x) => {
    const g = new THREE.Group(), H = []; g.position.set(x, ey + 0.42, ez - 1.25);
    if (D.yoke) { H.push([bar([0, 0, 0], [0, 0.02, 0.6], 0.05), null, dk]); const w = new THREE.Group(); w.position.set(0, -0.02, 0.6); const Y = [[bar([-0.15, 0, 0], [0.15, 0, 0], 0.045, 0.06), null, dk], [bar([-0.15, 0, 0], [-0.17, -0.01, 0.13], 0.034), null, dk], [bar([0.15, 0, 0], [0.17, -0.01, 0.13], 0.034), null, dk], [boxAt(0.07, 0.03, 0.05, 0, -0.03, 0), null, sw]]; w.add(new THREE.Mesh(fuse(Y), m.body)); g.add(w); g.userData.wheel = w; }
    else H.push([bar([0, 0, 0.1], [0, -0.03, 0.5], 0.026), null, dk], [boxAt(0.045, 0.05, 0.13, 0, -0.035, 0.55), null, dk], [boxAt(0.016, 0.02, 0.016, -0.012, -0.06, 0.6), null, 0xb03026]);
    g.add(new THREE.Mesh(fuse(H), m.body)); G.add(g); return g;
  });
  // ---- the seats, and who sits on the right
  for (const x of seats) { box(0.52, 0.14, 0.78, x, ey - 0.42, ez - 0.36, dk); box(0.4, 0.13, 0.24, x, ey - 0.4, ez + 0.1, dk); box(0.52, 0.5, 0.12, x, ey - 0.14, ez - 0.86, dk); }
  if (!single) { const c = buildPilot(null, { env }); c.position.set(-ex, ey - 0.03, ez - 0.04); G.add(c); }
  G.add(new THREE.Mesh(fuse(P), m.body)); if (L.length) G.add(new THREE.Mesh(fuse(L), m.lamp));
  G.userData.parts = {};
  return { group: G, set(c, engine) {
    lev.rotation.x = 0.5 - Math.min(1.1, c.throttle) * 0.95; void engine;
    for (const h of hands) { h.rotation.x = -c.pitch * 0.16; if (h.userData.wheel) h.userData.wheel.rotation.y = c.roll * 0.9; else h.rotation.y = c.roll * 0.2; }
  } };
}
