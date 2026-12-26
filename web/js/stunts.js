// Low over the town: the houses and the famous buildings are solid for your own jet, and flying under a bridge, through the
// Eiffel Tower's legs or the Arc de Triomphe earns points (each once in a match).
//   new Stunts(g); step(dt)     g.view.landmarks has the town
import { V } from './util.js';

// where you have to go through, in the building's own coordinates: a plane (across: 'x' or 'y'), the opening [from, to] along
// the other axis, and its heights; name: what the message says
const UNDER = { chain: 'a Lánchíd', erzsebet: 'az Erzsébet híd', szabadsag: 'a Szabadság híd', margit: 'a Margit híd', brooklyn: 'a Brooklyn híd', goldengate: 'a Golden Gate híd', rainbow: 'a Szivárvány híd', swieto: 'a Świętokrzyski híd', towerbridge: 'a Tower Bridge' };
const SPAN = { chain: 95, erzsebet: 138, szabadsag: 82, margit: 145, brooklyn: 235, goldengate: 620, rainbow: 270, swieto: 215, towerbridge: 118 };
const GATE = { eiffel: { ax: 'y', both: true, w: 30, z: [2, 50], text: 'ÁTREPÜLTÉL AZ EIFFEL-TORONY ALATT!', kp: 60 }, arc: { ax: 'y', w: 7, z: [1, 28], text: 'ÁTREPÜLTÉL A DIADALÍVEN!', kp: 150 }, frame: { ax: 'x', w: 35, z: [10, 139], text: 'ÁTREPÜLTÉL A DUBAI FRAME-EN!', kp: 60 }, towerbridge: { ax: 'x', w: 30, z: [2, 32], text: 'ÁTREPÜLTÉL A TOWER BRIDGE KÉT TORNYA KÖZÖTT!', kp: 80 }, chain: { ax: 'x', w: 90, z: [4, 21], text: '', kp: 0 } };

export class Stunts {
  constructor(g) { this.g = g; this.done = new Set(); this.prev = null; this.grids = new Map(); }
  local(i, p) { const a = -i.m.rotation.z, dx = p.x - i.x, dy = p.y - i.y, c = Math.cos(a), s = Math.sin(a); return V((dx * c - dy * s) / i.s, (dx * s + dy * c) / i.s, (p.z - i.z) / i.s); }
  step() {
    const g = this.g, L = g.view.landmarks, p = g.player; if (!L || !L.pack || !p || !p.alive || p.ejected || p.onGround || p.ghost) { this.prev = null; return; }
    const P = p.pos, o = this.prev; this.prev = V(P.x, P.y, P.z); if (!o || Math.hypot(P.x - o.x, P.y - o.y, P.z - o.z) > 120) return; if (P.z - g.terrain.height(P.x, P.y) > 900) return;
    for (const i of L.items) {
      if (!i.fine || !i.m) continue; const d = Math.hypot(P.x - i.x, P.y - i.y); if (d > i.fine.r + 60) continue; const a = this.local(i, o), b = this.local(i, P); this.gate(i, a, b);
      if (P.z > i.z + i.fine.top + 12) continue; if (this.touch(i, a, b, p)) { this.crash(p, `${i.name || 'a híd'}`); return; }
    }
    if (L.houses) { const h = L.houses.at(P.x, P.y); if (h > 0 && P.z < h - 0.5) this.crash(p, 'épület'); }
  }
  crash(p, what) { if (this.g.tutorial && this.g.tutorial.god) return; const r = this.g.race; if (r && r.air && this.g.opts.assist) { r.bump(what); return; }          // (easy controls: seconds, not the jet)
    p.crash(this.g.world, what === 'épület' ? 'nekirepültél egy épületnek' : `nekirepültél: ${what}`); this.prev = null; }
  gate(i, a, b) {
    const k = i.kind, g = this.g, half = SPAN[k]; if (this.done.has(i)) return;
    if (half && (a.x < 0) !== (b.x < 0)) { const t = a.x / (a.x - b.x), y = a.y + (b.y - a.y) * t, z = a.z + (b.z - a.z) * t; if (Math.abs(y) < half && z < -1.5) { this.win(i, `ÁTREPÜLTÉL ${UNDER[k].toUpperCase()} ALATT!`, k === 'chain' ? 'akárcsak Besenyei Péter' : 'ezt kevesen merik', k === 'chain' ? 100 : 60); return; } }
    const G = GATE[k]; if (!G || !G.kp) return; for (const ax of G.both ? ['x', 'y'] : [G.ax]) { const A = ax === 'x' ? [a.x, b.x, a.y, b.y] : [a.y, b.y, a.x, b.x]; if ((A[0] < 0) === (A[1] < 0)) continue; const t = A[0] / (A[0] - A[1]), w = A[2] + (A[3] - A[2]) * t, z = a.z + (b.z - a.z) * t; if (Math.abs(w) < G.w && z > G.z[0] && z < G.z[1]) { this.win(i, G.text, 'ezt kevesen merik', G.kp); return; } } void g;
  }
  win(i, text, sub, kp) { const g = this.g; this.done.add(i); this.count = (this.count || 0) + 1; if (!g.race) { g.hud.splash(text, `${sub} · +${kp} KP`, 2.6); g.sounds.play('medal', 0.7); } if (g.research) g.research.add(kp); if (g.addScore && !g.tutorial) g.addScore(kp * 2); if (g.medal) g.medal('stunt'); }
  // ------------------------------------------------------------ is the way from a to b through one of its walls?  (the middle and both wing tips)
  touch(i, a, b, p) {
    const q = p.fm.quat, w = (p.spec.span || 10) * 0.42, r = V(w, 0, 0).applyQuaternion(q), an = i.m.rotation.z, c = Math.cos(-an), s = Math.sin(-an), R = V((r.x * c - r.y * s) / i.s, (r.x * s + r.y * c) / i.s, r.z / i.s); const G = this.grid(i);
    for (const k of [0, 1, -1]) { const A = V(a.x + R.x * k, a.y + R.y * k, a.z + R.z * k), B = V(b.x + R.x * k, b.y + R.y * k, b.z + R.z * k); if (this.ray(i, G, A, B)) return true; } return false;
  }
  // its triangles in squares of 12 m
  grid(i) {
    const q = i.fine; if (this.grids.has(q)) return this.grids.get(q); const C = 12, P = q.geo.attributes.position.array, I = q.geo.index.array, M = new Map(); for (let t = 0; t < q.n; t += 3) { const u = I[t] * 3, v = I[t + 1] * 3, w = I[t + 2] * 3, x0 = Math.floor(Math.min(P[u], P[v], P[w]) / C), x1 = Math.floor(Math.max(P[u], P[v], P[w]) / C), y0 = Math.floor(Math.min(P[u + 1], P[v + 1], P[w + 1]) / C), y1 = Math.floor(Math.max(P[u + 1], P[v + 1], P[w + 1]) / C); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = x * 4096 + y; let l = M.get(k); if (!l) M.set(k, (l = [])); l.push(t); } }
    const G = { C, P, I, M }; this.grids.set(q, G); return G;
  }
  ray(i, G, A, B) {
    const { C, P, I, M } = G, dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z, x0 = Math.floor(Math.min(A.x, B.x) / C), x1 = Math.floor(Math.max(A.x, B.x) / C), y0 = Math.floor(Math.min(A.y, B.y) / C), y1 = Math.floor(Math.max(A.y, B.y) / C);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) for (const t of M.get(x * 4096 + y) || []) {
      const u = I[t] * 3, v = I[t + 1] * 3, w = I[t + 2] * 3, ex = P[v] - P[u], ey = P[v + 1] - P[u + 1], ez = P[v + 2] - P[u + 2], fx = P[w] - P[u], fy = P[w + 1] - P[u + 1], fz = P[w + 2] - P[u + 2], hx = dy * fz - dz * fy, hy = dz * fx - dx * fz, hz = dx * fy - dy * fx, det = ex * hx + ey * hy + ez * hz; if (Math.abs(det) < 1e-9) continue;
      const sx = A.x - P[u], sy = A.y - P[u + 1], sz = A.z - P[u + 2], U = (sx * hx + sy * hy + sz * hz) / det; if (U < 0 || U > 1) continue; const qx = sy * ez - sz * ey, qy = sz * ex - sx * ez, qz = sx * ey - sy * ex, W = (dx * qx + dy * qy + dz * qz) / det; if (W < 0 || U + W > 1) continue; const T = (fx * qx + fy * qy + fz * qz) / det; if (T < 0 || T > 1) continue;
      const z = A.z + dz * T; if (i.broken) { const X = A.x + dx * T, Y = A.y + dy * T, b = i.bite; if (b && (b[0] === 1 ? z > 3 + Math.max(0, Math.hypot(X - b[1], Y - b[2]) - b[3] * 0.4) * 1.5 : b[0] === 2 ? Math.abs(Y - b[2]) < b[3] : z > b[4])) continue; } return true;          // (nothing to hit in the hole a bomb made)
    } return false;
  }
}
