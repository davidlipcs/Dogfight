// Air refuelling: a KC-135 flies straight ahead, you come up behind it and the boom fills your tanks.
//   Refuel         the tanker, its boom, the help for the last metres and the flow of fuel (used by both below)
//   TankerMission  the exercise (single.js: "Légi utántöltés")
//   sortie.js      on the way home from a far target TEXACO waits near the base for who wants it
// The help: behind the tanker the throttle follows its speed by itself and the last metres pull softly to the right place,
// so the pilot only has to point the nose; far out nothing helps.
import { THREE, V, add, mul, sub, norm, len, dot, clamp } from './util.js';
import { Mission } from './mission.js';
import { BANDITS } from './specs.js';
import { steerTowards } from './ai.js';
import { fuse } from './bombers.js';

const V0 = 205, TAIL = [0, -17.4, -1.05], TIP = [0, -26.4, -7.2];
// straight on; at the edge of the map a wide turn back - but never while somebody is at the boom
class TankerPilot {
  constructor(ac, o) { this.ac = ac; this.o = o; this.dir = o.dir; this.busy = false; ac.pilot = this; ac.passive = true; }
  think() {}
  fly(dt, world) {
    const ac = this.ac, P = ac.pos, lim = world.terrain.half - (this.busy ? 3500 : 11000), f = norm(V(ac.vel.x, ac.vel.y, 0));
    if ((Math.abs(P.x) > lim && P.x * this.dir.x > 0) || (Math.abs(P.y) > lim && P.y * this.dir.y > 0)) this.dir = norm(V(-P.x + this.dir.y * 9000, -P.y - this.dir.x * 9000, 0));
    const a = clamp(Math.atan2(f.x * this.dir.y - f.y * this.dir.x, dot(f, this.dir)), -0.15, 0.15), ca = Math.cos(a), sa = Math.sin(a);
    steerTowards(ac.fm, norm(V(f.x * ca - f.y * sa, f.x * sa + f.y * ca, clamp((this.o.alt - P.z) / 1500, -0.09, 0.13))), ac.controls, 0.6, 0.5);
    ac.controls.throttle = clamp(0.62 + (V0 - ac.speed) * 0.05, 0.2, 1); ac.trigger = false;
  }
}
let BOOM = null;
function boomGeo() {
  if (BOOM) return BOOM;
  const tube = (r0, r1, L, y) => { const g = new THREE.CylinderGeometry(r1, r0, L, 14); g.translate(0, y, 0); return g; }, box = (w, l, h, x, y, z, a) => { const g = new THREE.BoxGeometry(w, l, h); if (a) g.rotateY(a); g.translate(x, y, z); return g; };
  BOOM = { out: fuse([[tube(0.24, 0.2, 7.6, 3.8), null, 0xaab2b6], [box(1.5, 0.75, 0.08, 0.72, 5.6, 0.3, -0.62), null, 0x8d979c], [box(1.5, 0.75, 0.08, -0.72, 5.6, 0.3, 0.62), null, 0x8d979c], [tube(0.27, 0.27, 0.5, 7.4), null, 0x3a4145]]), in: fuse([[tube(0.11, 0.11, 1, 0.5), null, 0xd4d9db], [tube(0.13, 0.09, 0.06, 0.985), null, 0xd8a21c]]) };
  return BOOM;
}

export class Refuel {
  // o: { at: V, dir: V, alt, fuelTo }
  constructor(g, o) {
    this.g = g; const T = g.terrain, spec = BANDITS.kc135, z = Math.max(o.alt, T.height(o.at.x, o.at.y) + 2500), h = Math.atan2(o.dir.x, o.dir.y);
    const ac = this.ac = o.mk(spec, 'blue', V(o.at.x, o.at.y, z), h, 'TEXACO (KC-135)'); ac.fm.vel = V(o.dir.x * V0, o.dir.y * V0, 0); ac.tag = 'TEXACO'; ac.invulnerable = true; ac.power = 'us';
    new TankerPilot(ac, { dir: norm(V(o.dir.x, o.dir.y, 0)), alt: z });
    const G = boomGeo(), m = new THREE.MeshLambertMaterial({ vertexColors: true }); this.out = new THREE.Mesh(G.out, m); this.in = new THREE.Mesh(G.in, m); this.root = new THREE.Group(); this.root.add(this.out); this.root.add(this.in); this.root.frustumCulled = false; g.view.scene.add(this.root); if (g.view.scene.userData.boom) g.view.scene.userData.boom.dispose(); g.view.scene.userData.boom = this;
    this.state = 'far'; this.contacts = 0; this.breaks = 0; this.hold = 0; this.took = 0; this.dirB = V(0, -0.86, -0.5); this.len = 9; this.end = V(); this.full = false; this.names();
    this.el = document.getElementById('pdl');
  }
  names() { this.g.radio.names.tanker = 'TEXACO'; }
  say(t, d = 0) { this.names(); this.g.radio.say('tanker', t, d); }
  // the tanker's own axes: right, forward, up (level: it hardly banks)
  frame() { const v = this.ac.vel, f = norm(V(v.x, v.y, 0), V(0, 1, 0)); return { f, r: V(f.y, -f.x, 0) }; }
  world(p, F = this.frame()) { const a = this.ac.pos; return V(a.x + F.r.x * p[0] + F.f.x * p[1], a.y + F.r.y * p[0] + F.f.y * p[1], a.z + p[2]); }
  // where the boom meets your jet: behind the cockpit, on the back
  port(p) { return add(p.pos, add(mul(p.forward, 0.6), mul(p.fm.up, 1.15))); }
  update(dt) {
    const g = this.g, p = g.player; if (!this.ac.alive) { this.show(false); return; }
    const F = this.frame(), tip = this.world(TIP, F), R = this.port(p), e = sub(R, tip), ex = dot(e, F.r), ey = dot(e, F.f), ez = e.z, d = len(e), rel = sub(p.vel, this.ac.vel), vy = dot(rel, F.f), vx = dot(rel, F.r), vz = rel.z, cap = p.spec.internalFuel, ok = p.alive && !p.ejected && !p.onGround;
    this.d = d; this.e = [ex, ey, ez]; this.ac.pilot.busy = d < 1500; const old = this.state;
    // ---- the help
    if (ok && d < 1600 && ey < 90 && Math.abs(ex) < 260 && !this.full) {
      const want = clamp(-ey * (ey > -20 ? 0.22 : 0.1), -9, 26), a = clamp((want - vy) * 2, -17, 13); p.controls.throttle = clamp(p.controls.throttle + clamp((want - vy) * 0.05, -0.4, 0.4) * dt, 0.15, 0.95); p.controls.airbrake = false; p.fm.vel = add(p.fm.vel, mul(F.f, a * dt)); this.tempo = true;
      if (d < 70) {
        const k = this.state === 'contact' ? 1 : clamp(1.25 - d / 70, 0.25, 1), s = clamp(-ex * 0.7, -5, 5) - vx, u = clamp(-ez * 0.9, -5, 5) - vz; p.fm.vel = add(p.fm.vel, add(mul(F.r, clamp(s * 3, -9, 9) * k * dt), V(0, 0, clamp(u * 4, -12, 12) * k * dt)));
        const A = p.pilot && p.pilot.aim; if (A && A.set) { const q = norm(add(A, mul(F.f, dt * 0.9 * k))); A.set(q.x, q.y, q.z); }
      }
    } else this.tempo = false;
    // ---- too close: the pilot flies into it
    const q = sub(p.pos, this.ac.pos), qx = Math.abs(dot(q, F.r)), qy = dot(q, F.f), wing = qy < 9 && qy > -11 && qx < 20;
    if (ok && Math.abs(q.z) < 2.6 && ((qx < 3 && Math.abs(qy) < 23) || (wing && Math.abs(q.z) < 1.6))) { p.takeDamage(9999, null, 'crash', g.world); g.hud.message('NEKIÜTKÖZTÉL A TARTÁLYGÉPNEK', 'bad', 5, 'tank'); }
    // ---- contact
    if (this.state !== 'contact') {
      this.state = !ok || this.full ? 'away' : d > 900 ? 'far' : d > 45 ? 'join' : 'pre';
      this.hold = ok && !this.full && d < 2.6 && len(rel) < 5 ? this.hold + dt : 0;
      if (this.hold > 0.45) { this.state = 'contact'; this.contacts++; this.say(this.contacts === 1 ? 'Contact! Fuel is flowing. Hold it right there.' : 'Contact again. Fuel is flowing.'); g.sounds.play('lock', 0.5); g.hud.message('KAPCSOLÓDVA – folyik az üzemanyag', 'good', 3, 'tank'); }
    } else {
      const add0 = Math.min(cap - p.fm.fuel, cap * 0.026 * dt); p.fm.fuel += add0; this.took += add0;
      if (!ok || d > 7) { this.state = 'pre'; this.breaks++; this.hold = 0; if (ok) { this.say('Disconnect! Back off a little and try again.'); g.hud.message('LEVÁLT A TÖLTŐRÚD – gyere vissza lassan', 'warn', 4, 'tank'); } }
      else if (p.fm.fuel >= cap * 0.995) { this.full = true; this.state = 'away'; this.say('You are full! Disconnect. Good hunting, see you next time.'); g.sounds.play('medal', 0.6); g.hud.message('TELE A TARTÁLY! Süllyedj le, és válj el', 'good', 5, 'tank'); }
    }
    if (old === 'far' && this.state === 'join') this.say(`${g.radio.callsign}, Texaco: I see you. Come in slowly, a little below me.`);
    if (old === 'join' && this.state === 'pre' && !this.preSaid) { this.preSaid = true; this.say('Boom is ready. Slowly forward... steady.'); }
    this.boom(dt, F, R, d); this.lights();
  }
  // the boom points at the jet when it is near, else it trails behind the tail
  boom(dt, F, R, d) {
    const P = this.world(TAIL, F), near = d < 26 && !this.full, to = near ? sub(R, P) : this.world(TIP, F).sub(P), L = len(to), want = norm(to), k = Math.min(1, dt * (this.state === 'contact' ? 20 : 2.2)), loc = V(dot(want, F.r), dot(want, F.f), want.z), D = this.dirB = norm(add(mul(this.dirB, 1 - k), mul(loc, k)));
    const target = near ? clamp(L, 8.4, 15) : 9; this.len += (target - this.len) * Math.min(1, dt * (this.state === 'contact' ? 20 : 2.5));
    const w = V(F.r.x * D.x + F.f.x * D.y, F.r.y * D.x + F.f.y * D.y, D.z), q = new THREE.Quaternion(), y = w, x = norm(V(y.y, -y.x, 0), V(1, 0, 0)), z = V().crossVectors(x, y); q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    this.root.position.set(P.x, P.y, P.z); this.root.quaternion.copy(q); this.in.position.set(0, 7.3, 0); this.in.scale.set(1, Math.max(0.2, this.len - 7.3), 1);
  }
  // the director: where to go for the boom (dot: sideways and up / down; the bar: how far still)
  lights() {
    const el = this.el, g = this.g; if (!el) return; const on = !this.full && this.d < 900 && !g.inMenu && !g.replay && !g.photo && g.player.alive; this.show(on); if (!on) return;
    const [ex, ey, ez] = this.e, s = (v) => clamp(v / (this.d > 60 ? 60 : 14), -1, 1), c = this.state === 'contact', far = Math.round(Math.max(0, -ey)), key = `${Math.round(s(ex) * 40)}|${Math.round(s(ez) * 40)}|${far}|${c}|${Math.round(g.player.fm.fuel / 40)}`; if (key === this.key) return; this.key = key;
    el.className = c ? 'on' : ''; el.innerHTML = `<div class="b"><i style="left:${50 + s(ex) * 42}%;top:${50 - s(ez) * 42}%"></i><u></u></div><div><b>${c ? 'TÖLTÉS' : this.d > 45 ? `${far} m a rúdig` : `${far} m · ${ey > 1.5 ? 'hátrább' : 'lassan előre'}`}</b><span>${c ? `üzemanyag <b>${Math.round(g.player.fm.fuel / g.player.spec.internalFuel * 100)}%</b>` : [ex > 2.5 ? '← balra' : ex < -2.5 ? 'jobbra →' : '', ez > 2.5 ? '↓ lejjebb' : ez < -2.5 ? '↑ feljebb' : ''].filter(Boolean).join(' · ') || 'jó vonalon vagy'}</span></div>`;
  }
  show(on) { if (this.el && this.el.hidden === on) this.el.hidden = !on; }
  dispose() { this.show(false); this.g.view.scene.remove(this.root); this.out.material.dispose(); if (this.g.view.scene.userData.boom === this) this.g.view.scene.userData.boom = null; }
}

// ------------------------------------------------------------------ the exercise
export class TankerMission extends Mission {
  constructor(g, m, onEnd) {
    super(g, { ...m, red: [], blue: [], kind: 'tank', role: 'lead', wingman: false }, onEnd);
    const p = this.p, P = this.P, d = this.dir, lim = g.terrain.half - 9000; g.nav.zone = { x: P.x, y: P.y, r: 3000, engage: 3000, label: 'TEXACO' };
    this.air = m.airborne; const at = m.airborne ? add(p.pos, mul(d, 2600)) : V(clamp(P.x, -lim, lim), clamp(P.y, -lim, lim), 0);
    this.R = new Refuel(g, { mk: this.mk, at, dir: d, alt: m.airborne ? p.pos.z + 60 : 6000 }); this.blue.push(this.R.ac); if (m.airborne) { p.fm.fuel = p.spec.internalFuel * 0.16; p.fm.vel = mul(d, 215); }
    this.transit = { r: 3500, z: 5700, name: 'A TARTÁLYGÉPHEZ' }; this.render();
  }
  // a long straight way across the map
  fightAt(f, dir, lim) { return V(clamp(f.x - dir.x * 9000, -lim, lim), clamp(f.y - dir.y * 9000, -lim, lim), 0); }
  briefLine() { return `${this.g.radio.callsign}, Magic: your tanker Texaco is on station. Fill up, then come home.`; }
  endStep(dt) {
    const R = this.R; if (!R) return false; R.update(dt); this.g.nav.zone.x = R.ac.pos.x; this.g.nav.zone.y = R.ac.pos.y;
    if (R.full) { this.doneT = this.doneT ?? this.t; if (this.t - this.doneT > 6) { this.finish(true); return true; } }
    if (this.t > 15 * 60) { this.finish(false, 'timeout'); return true; }
    if (Math.floor(this.t * 2) !== Math.floor((this.t - dt) * 2)) this.render(); return false;
  }
  leave() { if (this.R) { this.R.dispose(); } return super.leave(); }
  extra() { const R = this.R; return { tank: Math.round(this.p.fm.fuel / this.p.spec.internalFuel * 100), contacts: R.contacts, breaks: R.breaks, took: Math.round(R.took), time: this.t }; }
  render() {
    if (this.quiet || !this.panel || !this.R) return; const R = this.R, s = R.state, task = { far: `Repülj a tartálygép mögé · <b>${(Math.max(0, R.d || 0) / 1000).toFixed(1)} km</b>`, join: 'Közelíts mögötte, kicsit alatta – a tempót a gép magától tartja', pre: 'Lassan előre, a pontot tartsd középen', contact: `Tartsd így! · <b>${Math.round(this.p.fm.fuel / this.p.spec.internalFuel * 100)}%</b>`, away: R.full ? 'Tele a tartály – süllyedj, és válj el' : 'Gyere vissza a gép mögé' }[s];
    this.panel.innerHTML = `<div class="tut-head"><span>${this.m.title || 'Bevetés'}</span></div><h3>Légi utántöltés</h3><p>A KC–135-ös egyenesen repül előtted. A nézőke pontja mutatja, merre menj: ha középen van, jó helyen vagy.</p>
      <div class="tut-task ${R.full ? 'done' : ''}"><b>${this.over ? 'KÉSZ' : 'FELADAT'}</b>${task}</div><div class="tut-foot">Kapcsolódás: ${R.contacts} · leválás: ${R.breaks}</div>`;
  }
}
