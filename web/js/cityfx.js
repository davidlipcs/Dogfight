// What a town goes through in the war (landmarks.js makes one for every city): bombs turn blocks into ruins and bite pieces
// out of the famous buildings, fires that light up the walls at night, the siren, the blackout, and the flak over the roofs.
//   boom(pos, size)      something blew up on the ground (render.js tells every explosion)
//   alarm(on, sounds)    the siren starts and the lights go out / the all-clear
//   flak(list, dt)       guns of the town at these aircraft: tracers and bursts (to look at; the real guns: ground.js)
//   update(dt, night, cam, quality)
import { V } from './util.js';

const R = Math.random, MAXF = 26;
let glowTex = null;
function glow() { if (glowTex) return glowTex; const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 64; const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,190,110,1)'); r.addColorStop(0.25, 'rgba(255,130,50,.55)'); r.addColorStop(0.6, 'rgba(200,70,20,.16)'); r.addColorStop(1, 'rgba(120,30,8,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return (glowTex = new THREE.CanvasTexture(c)); }

export class CityFx {
  constructor(view, L) { this.view = view; this.L = L; this.fires = []; this.dark = 0; this.want = 0; this.homes = 0; this.flakT = 0; this.mat = new THREE.SpriteMaterial({ map: glow(), color: 0xffa060, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false, opacity: 0 }); this.u = Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, 0)); }
  // ------------------------------------------------------------ hits
  boom(pos, size, kind) {
    if (size < 0.9 || kind === 'shell') return; const L = this.L; let hit = false;
    for (const i of L.items) { if (!i.fine || Math.hypot(i.x - pos.x, i.y - pos.y) > i.fine.r + 40) continue; const q = this.local(i, pos), b = i.fine.box; if (q.x < b[0] - 14 || q.x > b[2] + 14 || q.y < b[1] - 14 || q.y > b[3] + 14) continue; hit = true; i.hits = (i.hits || 0) + size; if (!i.char) L.burn(i); if (i.hits > 3.2 && !i.broken) L.breakAt(i, q); const e = i.broken && i.bite && i.bite[0] === 2 ? 34 * (q.y < i.bite[2] ? -1 : 1) - (q.y - i.bite[2]) : 0, a = i.m.rotation.z; this.fire(V(pos.x - Math.sin(a) * e, pos.y + Math.cos(a) * e, pos.z), 2.4, 200); break; }          // (a cut bridge burns at the broken end)
    if (!hit && L.houses) { const h = L.houses.bomb(pos.x, pos.y, 8 + 12 * size); if (h) { this.homes++; this.fire(V(h.x + (R() - 0.5) * 40, h.y + (R() - 0.5) * 30, h.z + (h.tower ? 60 * R() : 3)), 2.2 + R(), 150 + 120 * R()); } }
  }
  local(i, p) { const a = -i.m.rotation.z, dx = p.x - i.x, dy = p.y - i.y, c = Math.cos(a), s = Math.sin(a); return { x: (dx * c - dy * s) / i.s, y: (dx * s + dy * c) / i.s, z: (p.z - i.z) / i.s }; }
  fire(p, s, life) { const near = this.fires.find((f) => Math.hypot(f.p.x - p.x, f.p.y - p.y) < 45); if (near) { near.life = Math.max(near.life, near.age + life * 0.8); near.s = Math.min(4, near.s + 0.3); return; } if (this.fires.length >= MAXF) this.out(this.fires.shift()); const g = new THREE.Sprite(this.mat); g.position.set(p.x, p.y, p.z + 14); this.L.group.add(g); this.fires.push({ p: V(p.x, p.y, p.z), s, life, age: 0, f: 0, k: 0, g, w: R() * 9 }); }
  out(f) { this.L.group.remove(f.g); }
  // ------------------------------------------------------------ the siren and the lights
  alarm(on, sounds) { if (on === !!this.on) return; this.on = on; this.want = on ? 1 : 0; this.sounds = sounds || this.sounds; if (on) this.wail(); else this.hush(true); }
  wail() {
    const s = this.sounds, ctx = s && s.ctx; if (!ctx || this.tone) return; try { s.resume(); const g = ctx.createGain(), lp = ctx.createBiquadFilter(), lfo = ctx.createOscillator(), d = ctx.createGain(), O = [0, 1.5].map((x) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 372 + x * 3; d.connect(o.frequency); o.connect(lp); o.start(); return o; }); lp.type = 'lowpass'; lp.frequency.value = 950; lfo.type = 'sine'; lfo.frequency.value = 0.17; d.gain.value = 135; lfo.connect(d); lfo.start(); lp.connect(g); g.gain.value = 0; g.connect(s.master || ctx.destination); this.tone = { g, d, O, lfo, ctx }; } catch (e) { this.tone = null; }
  }
  // the long steady tone of the all-clear, then silence
  hush(clear) { const t = this.tone; if (!t) return; this.tone = null; const now = t.ctx.currentTime, end = clear ? 6 : 0.3; try { t.d.gain.setTargetAtTime(0, now, 0.4); t.g.gain.setTargetAtTime(0, now + end, 0.7); for (const o of [...t.O, t.lfo]) o.stop(now + end + 4); } catch (e) { /* no audio */ } }
  // ------------------------------------------------------------ the guns of the town
  flak(list, dt, guns, near) {
    this.flakT -= dt; if (this.flakT > 0 || !list.length || !guns.length) return; const fx = this.view.fx; this.flakT = 0.1 + 0.16 * R() / Math.max(0.35, fx.detail);
    const a = list[Math.floor(R() * list.length)], G = guns[Math.floor(R() * guns.length)], w = a.spec && a.spec.bomber ? 1 : 0.8, p = V(a.pos.x + a.vel.x * 0.4 + (R() - 0.5) * 420 * w, a.pos.y + a.vel.y * 0.4 + (R() - 0.5) * 420 * w, a.pos.z + (R() - 0.5) * 260 * w);
    if (a.pos.z - G.z > 1400) {          // heavy guns: black puffs round them
      fx.fire.spawn(p, null, 0.1, [9, 26], [[1, 0.7, 0.35, 0.6], [1, 0.4, 0.12, 0]], 0, 0, { rot: R() * 6.28 }); for (let i = 0; i < 2; i++) fx.smoke.spawn(p, V((R() - 0.5) * 9, (R() - 0.5) * 9, (R() - 0.5) * 6), 4 + 3 * R(), [9, 34 + 16 * R()], [[0.09, 0.085, 0.08, 0.85], [0.2, 0.2, 0.2, 0.5, 0.4], [0.32, 0.32, 0.33, 0]], 1.4, 0.2, { grow: 2 });
    }
    // a string of tracers from the roofs
    const d = V(p.x - G.x, p.y - G.y, p.z - G.z), l = Math.hypot(d.x, d.y, d.z) || 1, v = 780, life = Math.min(4.2, l / v); for (let i = 0; i < 4; i++) { const k = (v * (1 - i * 0.045)) / l; fx.streaks.spark(V(G.x, G.y, G.z + 16), V(d.x * k + (R() - 0.5) * 16, d.y * k + (R() - 0.5) * 16, d.z * k + 9.8 * life * 0.5), life, [1, 0.62, 0.28, 1], [1, 0.3, 0.08, 1], 0.7, 1.5, 0.045, 9.8, 0); } void near;
  }
  // ------------------------------------------------------------ every picture
  update(dt, night, cam) {
    this.dark += Math.max(-dt * 0.3, Math.min(dt * 0.22, this.want - this.dark)); const fx = this.view.fx, L = this.L, k = 1 - 0.93 * this.dark; if (night && k !== this.k) { this.k = k; L.lightsAt(k); } if (!night) this.k = null;
    this.still = dt > 0 ? 0 : (this.still || 0) + 1; if (this.tone) { const M = (L.houses && L.houses.mid) || [0, 0], d = Math.hypot(cam.x - M[0], cam.y - M[1], cam.z), v = this.still > 6 ? 0 : 0.16 * Math.max(0, 1 - d / 15000) ** 1.6; try { this.tone.g.gain.setTargetAtTime(v, this.tone.ctx.currentTime, 0.4); } catch (e) { /* */ } }
    this.mat.opacity = night ? 0.5 : 0.08; const m = night ? 0.42 : 1; let n = 0; for (const f of this.fires) {
      f.age += dt; const q = Math.min(1, (f.life - f.age) / (f.life * 0.3)), far = Math.hypot(f.p.x - cam.x, f.p.y - cam.y, f.p.z - cam.z); if (q <= 0) continue; const s = f.s; f.f -= dt; f.k -= dt; f.g.visible = far < 16000; f.g.scale.setScalar((44 + 24 * s) * q * (0.85 + 0.15 * Math.sin(f.age * 11 + f.w) * Math.sin(f.age * 7.3 + f.w * 2)));
      if (n < 6) { this.u[n].set(f.p.x, f.p.y, f.p.z + 12, q * (0.8 + 0.2 * Math.sin(f.age * 9 + f.w)) * 1.5); n++; }
      if (far > 14000) continue; const step = far > 5000 ? 2 : 1;
      if (f.f <= 0 && far < 6000) { f.f = 0.07 * step / fx.detail; fx.fire.spawn(V(f.p.x + (R() - 0.5) * 9 * s, f.p.y + (R() - 0.5) * 9 * s, f.p.z + 2 + R() * 5), V(0, 0, 7 + 7 * R()), 0.8 + 0.7 * R(), [(5 + 4 * R()) * s * q, 2.4 * s * q], [[1, 0.8, 0.42, 0.9], [1, 0.42, 0.1, 0.65, 0.45], [0.5, 0.1, 0.02, 0]], 0.4, 3, { rot: R() * 6.28 }); }
      if (f.k <= 0) { f.k = 0.34 * step / fx.detail; fx.smoke.spawn(V(f.p.x + (R() - 0.5) * 7 * s, f.p.y + (R() - 0.5) * 7 * s, f.p.z + 6 * s), V(1.5, 0.8, 9 + 5 * R()), 15 + 6 * R(), [7 * s, (38 + 26 * R()) * s], [[0.07 * m, 0.065 * m, 0.06 * m, 0.8 * q], [0.18 * m, 0.17 * m, 0.17 * m, 0.5 * q, 0.45], [0.32 * m, 0.32 * m, 0.33 * m, 0]], 0.2, 1.5, { grow: 1.3 }); }
    }
    for (let i = n; i < 6; i++) this.u[i].w = 0; const gone = this.fires.filter((f) => f.age >= f.life); for (const f of gone) this.out(f); if (gone.length) this.fires = this.fires.filter((f) => f.age < f.life);
  }
  heal() { for (const f of this.fires) this.out(f); this.fires = []; this.homes = 0; this.alarm(false); this.hush(false); this.dark = this.want = 0; this.k = null; }
  dispose() { this.heal(); this.mat.dispose(); }
}
