// The hunt for ballistic missile launchers (war map: a raid of the type 'iskander' or 'df17').  Four launcher trucks stand
// scattered in the country behind the front; one after the other raises its missile and fires it at one of your bases.  Find
// them and bomb them before they do.  BallisticShot: the missile going up on its pillar of smoke (only to look at).
import { THREE, V, add, mul, norm, clamp } from './util.js';
import { StrikeMission } from './strike.js';
import { FRAME } from './fx.js';
import { missileGeo } from './groundmodels.js';

const RAISE = 26, WARN = 62;                                 // seconds it takes to stand up, and how long before the launch it begins
const mmss = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;

export class BallisticShot {
  constructor(view, pos, to, foe) {
    this.v = view; this.p = pos.clone(); this.t = 0; this.last = pos.clone(); this.flat = norm(V(to.x - pos.x, to.y - pos.y, 0), V(0, 1, 0)); this.dir = V(0, 0, 1); this.sp = 6; this.done = false;
    this.mesh = new THREE.Mesh(missileGeo(foe), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })); view.scene.add(this.mesh); this.pad = pos.clone();
  }
  update(dt) {
    if (this.done) return; this.t += dt; const v = this.v, R = Math.random, low = v.quality === 'low';
    this.sp += (this.t < 1.2 ? 14 : 34) * dt; const k = clamp((this.t - 3) / 14, 0, 1) * 0.62; this.dir = norm(V(this.flat.x * k, this.flat.y * k, 1)); this.p = add(this.p, mul(this.dir, this.sp * dt));
    this.mesh.position.copy(this.p); this.mesh.quaternion.setFromUnitVectors(V(0, 1, 0), this.dir);
    if (this.p.z > this.pad.z + 15000 || this.t > 40) { this.dispose(); return; }
    const tail = add(this.p, mul(this.dir, -3.9)), vel = mul(this.dir, this.sp);
    v.fire.spawn(tail, vel, 0.06, [7.5, 4.5], [[1, 0.88, 0.66, 0.85], [1, 0.5, 0.2, 0]], 0, 0, { frame: FRAME.GLOW }); v.fx.streaks.add(tail, add(tail, mul(this.dir, -15)), [1, 0.82, 0.5, 0.9], [1, 0.45, 0.12, 0], 1.3, 3.2);
    // the smoke: a broad cloud over the ground at first, then the pillar
    if (this.t < 3.4) for (let i = 0; i < (low ? 2 : 5); i++) { const a = R() * 6.28, s = 4 + 24 * R() * R(); v.smoke.spawn(V(this.pad.x + Math.cos(a) * 3, this.pad.y + Math.sin(a) * 3, this.pad.z - 6 + 4 * R()), V(Math.cos(a) * s, Math.sin(a) * s, 1 + 8 * R() * R()), 11 + 8 * R(), [5, 15 + 18 * R()], [[0.8, 0.77, 0.71, 0.8], [0.84, 0.82, 0.78, 0.5, 0.35], [0.88, 0.87, 0.85, 0]], 0.7, 0.02, { grow: 1.5 }); }
    const step = this.last.distanceTo(tail), gap = low ? 11 : 4.2; if (step > gap) { const n = Math.min(low ? 8 : 24, Math.floor(step / gap)); for (let j = 0; j < n; j++) { const q = this.last.clone().lerp(tail, (j + 1) / n); v.smoke.spawn(q, V((R() - 0.5) * 3, (R() - 0.5) * 3, -1), 17 + 9 * R(), [low ? 11 : 6.5, 24 + 12 * R()], [[0.95, 0.94, 0.92, 0.82, 0], [0.92, 0.92, 0.91, 0.55, 0.35], [0.94, 0.94, 0.94, 0, 1]], 0.4, 0.08, { grow: 1.6 }); } this.last.copy(tail); }
  }
  dispose() { if (this.done) return; this.done = true; this.v.scene.remove(this.mesh); this.mesh.material.dispose(); }
}

export class ScudMission extends StrikeMission {
  constructor(g, m, onEnd) {
    super(g, m, onEnd);
    const skill = { easy: 60, normal: 25, hard: 0, ace: -20 }[m.skill] ?? 20; this.first = 205 + skill; this.gap = 52 + skill * 0.3; this.shots = []; this.launched = 0; this.killed = 0;
    this.tels = this.goal.slice().sort(() => Math.random() - 0.5); this.tels.forEach((u, i) => { u.goAt = this.first + i * this.gap; u.aimPitch = 0; u.aimYaw = u.yaw; });
    this.need = Math.max(1, this.total - 1); this.render();
  }
  get clock() { return this.airT === null ? 0 : this.t - this.airT; }
  next() { return this.tels.filter((u) => u.deadAt === null && !u.spent).sort((a, b) => a.goAt - b.goAt)[0] || null; }
  update(dt) { super.update(dt); for (const s of this.shots) s.update(dt); this.shots = this.shots.filter((s) => !s.done); }
  endStep(dt) {
    const g = this.g, p = this.p, d = Math.hypot(p.pos.x - this.site.x, p.pos.y - this.site.y), cs = g.radio.callsign;
    if (this.airT === null && !p.onGround) this.airT = this.t;
    if (this.phase === 'ingress' && d < 13000) this.phase = 'merge'; if (this.inT === null && d < 9000) this.inT = this.t;
    if (this.firstHit === null && this.site.hit) this.firstHit = this.t - (this.airT || 0);
    const c = this.clock;
    for (const u of this.tels) {
      if (u.deadAt !== null || u.spent) continue; const left = u.goAt - c; if (left < WARN) {
        if (!u.warned) { u.warned = true; this.say('awacs', `${cs}, Magic: a launcher is raising its missile! One minute!`, 200); g.hud.message('EGY INDÍTÓ FELÁLLÍTJA A RAKÉTÁJÁT – egy perce van!', 'bad', 5, 'scud'); }
        u.aimPitch = clamp((WARN - left) / RAISE, 0, 1) * 1.3;
      }
      if (left <= 0) this.fire(u);
    }
    const got = this.tels.filter((u) => u.deadAt !== null && !u.spent).length; this.left = this.tels.filter((u) => u.deadAt === null && !u.spent).length;
    if (got !== this.killed) { this.killed = got; g.hud.splash('INDÍTÓ MEGSEMMISÍTVE', this.left ? `még ${this.left} van hátra` : 'több nem maradt', 1.8); g.sounds.play('medal', 0.4); this.render(); }
    this.met = got >= this.need;
    if (this.left === 0) { this.doneT = this.doneT ?? this.t; if (this.t - this.doneT > (this.launched && !this.met ? 9 : 4)) { this.say('awacs', this.launched === 0 ? `${cs}, Magic: all launchers destroyed, not one missile in the air. Outstanding!` : this.met ? `${cs}, Magic: launchers destroyed. One got away, our Patriots will try to stop it. RTB.` : `${cs}, Magic: the missiles are in the air. RTB.`, 200); this.finish(this.met); return true; } return false; }
    if (this.inT !== null && d > 21000 && this.bombsLeft() === 0 && !p.onGround) { this.finish(this.met, 'winchester'); return true; }
    if (this.t > 17 * 60) { this.finish(this.met, 'timeout'); return true; }
    if (Math.floor(this.t) !== Math.floor(this.t - dt)) this.render();
    return false;
  }
  fire(u) {
    const g = this.g; u.spent = true; u.firedAt = this.gf.time; this.launched++; const f = V(Math.sin(u.yaw), Math.cos(u.yaw), 0), at = add(u.pos, add(mul(f, -4.4), V(0, 0, 6))); this.shots.push(new BallisticShot(g.view, at, this.home, this.m.foe)); g.world.emit('explosion', { pos: add(u.pos, mul(f, -5)), size: 1.1, ground: true, kind: 'launch' });
    this.say('awacs', `${g.radio.callsign}, Magic: missile launch, missile launch! It is on its way to our base!`, 200); g.hud.message(`RAKÉTAINDÍTÁS! (${this.launched}) – a többit még megállíthatod`, 'bad', 6, 'scud'); this.render();
  }
  briefLine() { return `${this.g.radio.callsign}, Magic: ballistic missile launchers are getting ready behind the front. ${this.total || 4} trucks, spread out. Find them before they fire!`; }
  leave() { for (const s of this.shots || []) s.dispose(); this.shots = []; return super.leave(); }
  extra() { return { ...super.extra(), strike: 'scud', targets: this.total, destroyed: this.killed, bombers: this.total, bombersThrough: this.launched, scuds: this.killed }; }
  render() {
    if (this.quiet || !this.panel || !this.tels) return; const n = this.next(), left = n ? n.goAt - this.clock : 0, def = this.guards.filter((u) => u.deadAt === null).length, reds = this.red.filter((a) => a.alive).length;
    this.panel.innerHTML = `<div class="tut-head"><span>${this.m.title || 'Bevetés'}</span></div><h3>Rakétavadászat</h3><p>Négy indítójármű áll szétszórva. Amelyik felállítja a rakétáját, egy percen belül lő – azzal kezdd! A piros jelek mutatják őket.</p>
      <div class="tut-task ${this.over || (this.met && !this.left) ? 'done' : n && left < WARN ? 'alarm' : ''}"><b>${this.over ? (this.result && this.result.won ? 'KÉSZ' : 'VÉGE') : 'FELADAT'}</b>${n ? `Következő indítás: <b>${this.airT === null ? mmss(this.first) : mmss(left)}</b> · még <b>${this.left}</b> indító` : this.launched ? 'Nincs több indító' : 'Mindet megállítottátok!'}</div>
      <div class="tut-foot">Megsemmisítve: ${this.killed} · elindult: ${this.launched} · légvédelem: ${def}${reds ? ` · vadászok: ${reds}` : ''}</div>`;
  }
}
