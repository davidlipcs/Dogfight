// The player's heavy bomber (specs.js BOMBERS) and the targeting camera that every jet with guided bombs has.
//   BombRun     while the release button is held the bombs go one after the other: iron bombs as a stick, guided ones
//               each to the next target of the area.  The bay doors open first and shut when it is over
//   TargetPod   the targeting camera (key 6, on a bomber the view key too): a steady, zoomed black and white picture of
//               the place the bombs go to; it stays on it until they hit
//   gunner      the man in the tail of the Tu-95 and the Tu-22M3 shoots by himself
import { V, add, sub, mul, len, norm, clamp, DEG, qlook, xform } from './util.js';
import { impactPoint, roundOf, guidedReach } from './ground.js';
import { BomberPilot } from './strikeai.js';
import { hotUnits } from './groundmodels.js';
import { hotBombers } from './bombers.js';

const fmtKm = (d) => `${(d / 1000).toFixed(d < 10000 ? 1 : 0)} km`;
// how much farther the outside camera stands than behind a fighter
export const viewScale = (spec) => (spec.bomber ? clamp(Math.max(spec.length, spec.wingSpan * 0.72) / 16, 1, 2.7) : 1);
// can this store go to this unit?
const fits = (sp, u, team) => u.deadAt === null && u.team !== team && !(sp.guided === 'radar' && !u.def.emits) && !(sp.guided === 'ship' && !u.def.ship);
const wants = (sp, u) => Math.max(1, Math.min(4, Math.ceil(u.def.hp / Math.max(200, sp.blast.damage * 0.8))));

export class BombRun {
  constructor(g) { this.g = g; this.reset(); }
  reset() { this.want = 0; this.t = 0; this.n = 0; this.first = null; this.busy = false; this.gun = null; }
  // the release button went down: true when the bomber takes it
  press() {
    const p = this.g.player, sp = p && p.selectedSpec;
    if (!p || !p.spec.heavy || !sp || !sp.ag || p.onGround || !p.missileCount(p.selected)) return false;
    if (sp.guided && !(p.agTarget && p.agTarget.deadAt === null)) return false;              // (the jet's own message says what is missing)
    this.want = 1; this.t = 0; this.n = 0; this.busy = true; this.first = sp.guided ? p.agTarget.pos.clone() : null; this.key = p.selected; this.u = p.agTarget;
    return true;
  }
  // stores under the wing need no doors
  outside(p) { const s = p.stations.find((q) => q.key === p.selected && q.loaded); return !!s && Math.abs(s.mount.x) > 3.4; }
  step(dt, held) {
    const g = this.g, p = g.player;
    if (!p || !p.spec.heavy) { this.busy = false; return; }
    const sp = p.selectedSpec;
    if (this.busy && (!p.alive || !sp || !sp.ag || p.onGround || this.key !== p.selected)) this.busy = false;
    if (this.busy) {
      this.t -= dt;
      const out = this.outside(p); if (!out) p.doorT = 2.2;
      if (this.t <= 0 && (out || (p.doors || 0) > 0.85)) {
        if (this.want > 0 || held) {
          let ok = true;
          if (sp.guided) {
            const u = this.want > 0 && this.u && this.u.deadAt === null ? this.u : this.next(sp, p);
            if (u) p.agTarget = u; else ok = false;
          }
          const left = p.missileCount(p.selected);
          if (ok && left > 0 && p.fireMissile(g.world)) {
            this.n++; this.want = 0; this.t = sp.guided ? (sp.ag === 'missile' ? 0.8 : 0.42) : 0.13; if (g.pod) g.pod.dropped(sp, p);
            g.hud.message(sp.guided ? `${sp.short} #${this.n} → ${(p.agTarget && (p.agTarget.name || (p.agTarget.def && p.agTarget.def.name)) || 'cél').toUpperCase()}` : `BOMBASOROZAT: ${this.n}`, 'info', 1.2, 'run');
            if (left <= 1) this.end();
          } else { if (!ok) g.hud.message(this.n ? `MINDEN CÉLRA MEGY BOMBA (${this.n})` : 'NINCS CÉL A KÖZELBEN', 'good', 2.4, 'run'); this.end(); }
        } else this.end();
      }
    }
    // the bay doors
    p.doorT = Math.max(0, (p.doorT || 0) - dt); p.doors = clamp((p.doors || 0) + (p.doorT > 0 ? dt / 0.7 : -dt / 0.9), 0, 1);
    if (p.spec.gunTail && p.alive && !p.onGround) {
      if (!this.gun || this.gun.ac !== p) this.gun = Object.assign(Object.create(BomberPilot.prototype), { ac: p, rnd: p.rnd, o: { skill: 0.75 }, gun: { acc: 0, burst: 0, pause: 1 } });
      this.gun.tailGun(dt, g.world);
    }
  }
  end() { this.busy = false; this.want = 0; }
  // the next target of a guided salvo: the nearest one to the first that has not enough bombs on the way yet
  next(sp, p) {
    const w = this.g.world, gf = w.ground, c = this.first || (p.agTarget && p.agTarget.pos); if (!gf || !c) return null;
    const fly = new Map(); for (const m of w.missiles) if (m.gt && m.alive) fly.set(m.gt, (fly.get(m.gt) || 0) + 1);
    let best = null, bs = 1700;
    for (const u of gf.units) {
      if (!fits(sp, u, p.team) || (fly.get(u) || 0) >= wants(sp, u)) continue;
      const d = Math.hypot(u.pos.x - c.x, u.pos.y - c.y) * 0.6 + ((gf.goals ? gf.goals.has(u) : u.def.primary) ? 0 : 520);
      if (d < bs) { bs = d; best = u; }
    }
    return best;
  }
}

// ------------------------------------------------------------------ the targeting camera
export class TargetPod {
  constructor(g) { this.g = g; this.on = false; this.at = null; this.keep = 0; this.zoom = 0; this.view = null; this.fov = 6; this.last = null; }
  // is there anything on this jet the camera is good for?
  fitted(p = this.g.player) { return !!p && (p.spec.heavy || p.stations.some((s) => s.spec.ag && s.spec.guided)); }
  // the key: on, nearer, nearer still, off
  cycle() { if (!this.on) return this.toggle(true); if (this.zoom < 2) { this.zoom++; this.g.hud.message(`CÉLZÓKAMERA ${['1×', '3×', '6×'][this.zoom]}`, 'info', 1, 'pod'); return true; } return this.toggle(false); }
  wheel(s) { this.zoom = clamp(this.zoom + (s < 0 ? 1 : -1), 0, 2); }
  toggle(on = !this.on) {
    const g = this.g;
    if (on && !this.fitted()) { g.hud.message('Célzókamera: csak irányított bombákkal', 'info', 2, 'pod'); return false; }
    this.on = on; this.at = null; this.zoom = 0; if (on) { g.cam.cockpit = false; g.cam.panelLook = false; }
    this.look(on); if (!on) g.view.lodPoint = null;
    document.body.classList.toggle('pod-on', on);                    // (the briefing panel steps back)
    g.hud.message(on ? `CÉLZÓKAMERA – ${g.touchOn() ? 'CÉLKAMERA gomb' : 'görgő vagy 6'}: közelítés${g.player && g.player.spec.heavy ? ' · V: pilótafülke' : ''}` : 'KÜLSŐ NÉZET', 'info', 1.8, 'pod');
    return true;
  }
  // black and white like a real one: the browser does it on the finished picture
  look(on) { this.gain = 0.62; this.gainT = 0; this.g.renderer.domElement.style.filter = on ? this.css() : ''; hotUnits(on); hotBombers(on); }
  css() { return `grayscale(1) brightness(${this.gain.toFixed(2)}) contrast(1.3)`; }
  // its automatic gain: twice a second a tiny copy of the finished picture says how bright it is (snow, sea, night)
  rendered(dt) {
    if (!this.on) return;
    this.gainT -= dt; if (this.gainT > 0) return; this.gainT = 0.45;
    try {
      const c = this.eyeC || (this.eyeC = document.createElement('canvas')); c.width = 16; c.height = 9; const x = this.eyeX || (this.eyeX = c.getContext('2d', { willReadFrequently: true })); x.drawImage(this.g.renderer.domElement, 0, 0, 16, 9);
      const d = x.getImageData(0, 0, 16, 9).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
      const m = s / (d.length / 4); if (m < 2) return;
      this.gain += (clamp(98 / m, 0.35, 2.2) - this.gain) * 0.7; this.g.renderer.domElement.style.filter = this.css();
    } catch (e) { /* no readback: the fixed gain stays */ }
  }
  // a bomb left: the camera stays on the place until it is there
  dropped(sp, p) {
    if (sp.guided && p.agTarget) { const d = len(sub(p.agTarget.pos, p.pos)); this.keep = d / (sp.ag === 'missile' ? 260 : 215) + 4; this.last = p.agTarget.pos.clone(); }
    else if (!sp.guided) { const ip = impactPoint(roundOf(sp), p.pos, sub(p.vel, mul(p.fm.up, 3)), this.g.world.terrain, 60); if (ip) { this.keep = ip.t + 3.5; this.last = ip.pos.clone(); } }
  }
  // where it looks now
  aim(p, dt) {
    const g = this.g, T = g.world.terrain, sp = p.selectedSpec; this.keep = Math.max(0, this.keep - dt);
    if (sp && sp.guided && p.agTarget && (p.agLock || this.keep <= 0 || g.bombRun.busy)) return p.agTarget.pos;
    if (this.keep > 0 && this.last) return this.last;
    if (sp && sp.ag === 'bomb' && !sp.guided) { this.ipT = (this.ipT || 0) - dt; if (this.ipT <= 0 || !this.ip) { this.ipT = 0.1; const i = impactPoint(roundOf(sp), p.pos, sub(p.vel, mul(p.fm.up, 3)), T, 60); this.ip = i && i.pos; } if (this.ip) return this.ip; }
    const f = norm(V(p.forward.x, p.forward.y, Math.min(-0.12, p.forward.z - 0.06)));
    for (let s = 1500; s < 26000; s += 500) { const x = p.pos.x + f.x * s, y = p.pos.y + f.y * s, h = T.height(x, y); if (p.pos.z + f.z * s <= h) return V(x, y, h); }
    return V(p.pos.x + f.x * 14000, p.pos.y + f.y * 14000, T.height(p.pos.x + f.x * 14000, p.pos.y + f.y * 14000));
  }
  update(dt) {
    const g = this.g, p = g.player;
    if (!this.on) return;
    if (!p || !p.alive || p.ejected || g.walking || g.inMenu || g.replay || !this.fitted(p)) { this.toggle(false); return; }
    const want = this.aim(p, dt);
    if (!this.at || len(sub(this.at, want)) > 6000) this.at = want.clone();
    this.at.lerp(want, Math.min(1, dt * 5));
    const eye = add(p.pos, xform(p.quat, V(0, p.spec.length * 0.2, -2.6))), d = Math.max(200, len(sub(this.at, eye)));
    this.eye = eye; this.d = d; this.dir = norm(sub(this.at, eye));
    const wide = [430, 170, 75][this.zoom], fov = clamp(2 * Math.atan(wide / d) / DEG, 0.35, 34);
    this.fov += (fov - this.fov) * Math.min(1, dt * 7);
    // what is near the target is drawn although it is far from the jet; the air is a little clearer in the infrared
    g.view.lodPoint = add(this.at, mul(this.dir, -Math.min(d, 1400)));
  }
  // the camera: called from FlightCamera.update; true when it placed it
  place(cam) {
    if (!this.on || !this.eye) return false;
    cam.position.copy(this.eye); this.view = qlook(this.dir); return true;
  }
  // the overlay: a cross, what it looks at, how far, what the bomb says
  draw(h, cam) {
    const p = this.g.player, sp = p.selectedSpec, u = h.u, cx = h.w / 2, cy = h.h / 2, W = 'rgba(255,255,255,0.92)', D = 'rgba(255,255,255,0.6)', gap = 26 * u, L = 120 * u, t = p.agTarget;
    h.line(cx - L, cy, cx - gap, cy, W); h.line(cx + gap, cy, cx + L, cy, W); h.line(cx, cy - L, cx, cy - gap, W); h.line(cx, cy + gap, cx, cy + L, W);
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const x = cx + sx * 250 * u, y = cy + sy * 190 * u; h.line(x, y, x - sx * 34 * u, y, D); h.line(x, y, x, y - sy * 34 * u, D); }
    // every target with bombs on the way: how many, and when the first is there
    const fly = new Map(); for (const m of this.g.world.missiles) if (m.gt && m.alive && m.shooter === p) { const e = fly.get(m.gt) || { n: 0, t: 1e9 }; e.n++; e.t = Math.min(e.t, len(sub(m.gt.pos, m.pos)) / Math.max(60, len(m.vel))); fly.set(m.gt, e); }
    for (const [q, e] of fly) { const s = h.project(cam, V(q.pos.x, q.pos.y, q.pos.z + 2)); if (s) { h.circle(s[0], s[1], 11 * u, W); h.text(`${e.n > 1 ? `${e.n}× · ` : ''}${Math.ceil(e.t)} s`, s[0] + 15 * u, s[1] + 4 * u, W, 11 * u + 2); } }
    if (t && t.deadAt === null && sp && sp.guided) { const s = h.project(cam, V(t.pos.x, t.pos.y, t.pos.z + 2)); if (s) { const r = 17 * u; h.poly([[s[0], s[1] - r], [s[0] + r, s[1]], [s[0], s[1] + r], [s[0] - r, s[1]]], W); if (p.agLock) h.circle(s[0], s[1], r * 1.45, W); } }
    const y0 = cy + 215 * u, reach = sp && sp.guided ? guidedReach(sp, p.pos.z - this.at.z, p.speed) : 0, flat = Math.hypot(this.at.x - p.pos.x, this.at.y - p.pos.y);
    h.text('CÉLZÓKAMERA', cx - 250 * u, cy - 200 * u, W, 13 * u + 3); h.text(`${['1×', '3×', '6×'][this.zoom]} (${h.touchLayout ? 'CÉLKAMERA' : 'görgő'})`, cx + 250 * u, cy - 200 * u, W, 12 * u + 3, 'right');
    h.text(`${fmtKm(this.d)} · ${Math.round(p.pos.z)} m · ${Math.round(p.speed * 3.6)} km/h`, cx - 250 * u, y0, W, 12 * u + 3);
    if (sp && sp.ag) h.text(`${sp.short} ×${p.missileCount(p.selected)}`, cx + 250 * u, y0, W, 12 * u + 3, 'right');
    let line = '';
    if (sp && sp.guided) line = !t ? 'NINCS CÉL – fordulj egy cél felé' : flat > reach ? `még ${fmtKm(flat - reach)} a dobásig` : h.touchLayout ? 'OLDJ! (BOMBA – tartsd: mind más célra)' : 'OLDJ! (Szóköz – tartsd: minden bomba más célra)';
    else if (sp && sp.ag === 'bomb') line = h.touchLayout ? 'IDE HULLIK · BOMBA – tartsd: sorozat' : 'IDE HULLIK · Szóköz: egy bomba – tartsd: sorozat';
    if (line) h.text(line, cx, y0 + 24 * u, W, 13 * u + 3, 'center');
    if (t && sp && sp.guided) h.text((t.name || t.def.name).toUpperCase(), cx, cy - 200 * u, W, 13 * u + 3, 'center');
  }
}
