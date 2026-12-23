// Enemy paratroopers (the war map's 'drop' raids: warboard.js): Il-76s or Y-20s come in low with fighters beside them and
// let a battalion jump behind your front.  Stop them before the ramp opens.  Troops: the parachutes, one instanced mesh.
import { THREE, V, add, clamp } from './util.js';
import { RaidMission } from './raid.js';
import { BomberPilot } from './strikeai.js';
import { fuse, boxAt } from './bombers.js';

const PI = Math.PI;
let GEO = null;
function chuteGeo() {
  if (GEO) return GEO;
  const P = [], dome = new THREE.SphereGeometry(4.4, 14, 5, 0, PI * 2, 0, PI / 2); dome.rotateX(PI / 2); dome.scale(1, 1, 0.58); dome.translate(0, 0, 7.4); P.push([dome, null, 0x98a084]);
  for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2, x = Math.cos(a) * 4.2, y = Math.sin(a) * 4.2, L = Math.hypot(4.2, 7.0), g = new THREE.BoxGeometry(0.05, 0.05, L); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(x, y, 7.0).normalize())); g.translate(x / 2, y / 2, 3.9); P.push([g, null, 0xb9b7a6]); }
  P.push([boxAt(0.5, 0.36, 1.0, 0, 0, 0.1), null, 0x3f4634], [boxAt(0.42, 0.3, 0.8, 0, 0.04, -0.75), null, 0x363c2d], [boxAt(0.3, 0.3, 0.32, 0, 0, 0.78), null, 0x2c3127]);
  return (GEO = fuse(P));
}
export class Troops {
  constructor(scene, terrain, max = 120) {
    this.scene = scene; this.T = terrain; this.max = max; this.list = [];
    this.mesh = new THREE.InstancedMesh(chuteGeo(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), max); this.mesh.count = 0; this.mesh.frustumCulled = false; scene.add(this.mesh); if (scene.userData.troops) scene.userData.troops.dispose(); scene.userData.troops = this;
  }
  jump(pos, vel) { if (this.list.length < this.max) this.list.push({ p: pos.clone(), v: vel.clone(), t: 0, a: Math.random() * 6, g: 0 }); }
  update(dt) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), e = new THREE.Euler(); let n = 0;
    for (const o of this.list) {
      o.t += dt; const open = clamp((o.t - 0.8) / 1.3, 0, 1);
      if (!o.g) {
        const k = Math.min(1, dt * (0.4 + open * 2)); o.v.x += (2.5 - o.v.x) * k; o.v.y += (1 - o.v.y) * k; o.v.z += open > 0 ? (-6.8 - o.v.z) * Math.min(1, dt * 2.2 * open) : -9 * dt;
        o.p.addScaledVector(o.v, dt); const h = this.T.height(o.p.x, o.p.y); if (o.p.z < h + 1.2) { o.p.z = h + 1.2; o.g = 0.01; }
      } else o.g += dt;
      const fall = clamp(o.g / 1.6, 0, 1); if (o.g > 60) continue;
      e.set(Math.sin(o.t * 1.3 + o.a) * 0.13 * (1 - fall), Math.cos(o.t * 1.1 + o.a) * 0.13 * (1 - fall), o.a); q.setFromEuler(e); s.set(0.25 + 0.75 * open, 0.25 + 0.75 * open, (0.6 + 0.4 * open) * (1 - 0.86 * fall));
      m.compose(o.p, q, s); this.mesh.setMatrixAt(n++, m);
    }
    this.list = this.list.filter((o) => o.g <= 60); this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.scene.remove(this.mesh); this.mesh.material.dispose(); this.mesh.dispose(); if (this.scene.userData.troops === this) this.scene.userData.troops = null; }
}

// flies like a bomber, but over the field the men go out of it
export class DropPilot extends BomberPilot {
  constructor(ac, o) { super(ac, { ...o, hold: true }); this.left = 22; }
  get eta() { return this.phase !== 'in' ? null : Math.max(0, (Math.hypot(this.o.target.x - this.ac.pos.x, this.o.target.y - this.ac.pos.y) - 1100) / Math.max(90, this.ac.speed)); }
  think(world) {
    super.think(world);
    if (this.phase !== 'in') return; const d = Math.hypot(this.o.target.x - this.ac.pos.x, this.o.target.y - this.ac.pos.y);
    this.near = Math.min(this.near ?? 1e9, d); if (d < 1100 || (this.near < 3000 && d > this.near + 400)) { this.phase = 'drop'; if (this.o.onDrop) this.o.onDrop(this.ac, 'drop'); }
  }
  jettison() { this.left = 0; }
  release() { const ac = this.ac, side = this.left % 2 ? 1.6 : -1.6; if (this.o.onJump) this.o.onJump(add(ac.pos, add(ac.fm.right.clone().multiplyScalar(side), ac.forward.clone().multiplyScalar(-ac.spec.length * 0.42))), ac.vel); this.dropT = 0.28; }
}

export class ParaMission extends RaidMission {
  get Pilot() { return DropPilot; }
  get alt() { const p = this.base, T = this.g.terrain; return (p ? T.height(p.x, p.y) : 0) + 1300; }
  // where they want to land: open land between your base and the front
  aimAt(home) {
    const T = this.g.terrain, d = this.dir, s = V(d.y, -d.x, 0); let best = null, bs = 1e9;
    for (const [f, r] of [[8500, 0], [8500, 3000], [8500, -3000], [11000, 1500], [11000, -1500], [6500, 2500], [6500, -2500], [13000, 0]]) {
      const x = home.x + d.x * f + s.x * r, y = home.y + d.y * f + s.y * r; let lo = 1e9, hi = -1e9; for (let i = 0; i < 9; i++) { const h = T.rawHeight(x + (i % 3 - 1) * 500, y + (Math.floor(i / 3) - 1) * 500); lo = Math.min(lo, h); hi = Math.max(hi, h); }
      const q = lo < 2 ? 1e6 : hi - lo; if (q < bs) { bs = q; best = V(x, y, Math.max(0, lo)); }
    }
    return best;
  }
  constructor(g, m, onEnd) {
    super(g, m, onEnd);
    this.troops = new Troops(g.view.scene, g.terrain); this.landed = 0;
    this.lines = { none: 'all transports stopped. No troops on the ground, outstanding!', few: 'most of them stopped. Our infantry will round up the rest.', bad: 'enemy paratroopers are down behind our lines. RTB.' };
    g.nav.zone.label = 'SZÁLLÍTÓGÉPEK'; this.transit = { r: 8000, z: Math.max(3500, this.alt + 1500), name: 'A SZÁLLÍTÓGÉPEK FELÉ' }; this.render();
  }
  briefLine() { const b = String(Math.round(((Math.atan2(this.dir.x, this.dir.y) / Math.PI * 180) + 360) % 360)).padStart(3, '0'); return `${this.g.radio.callsign}, Magic: ${this.m.raid ? this.m.raid.n : 4} heavy transports inbound, bearing ${b}, low, with escort. They carry paratroopers. Stop them before they jump!`; }
  targets() { const d = this.dir, s = V(d.y, -d.x, 0); return [0, 420, -420, 840, -840].map((r) => V(this.base.x + s.x * r, this.base.y + s.y * r, this.base.z)); }
  jumped(pos, vel) { this.troops.jump(pos, vel); this.landed++; }
  letGo(a, why) {
    const g = this.g;
    if (why === 'drop') { this.dropped++; a.dropped = true; this.say('awacs', `${g.radio.callsign}, Magic, chutes in the air! They are jumping!`, 200); g.hud.message('EJTŐERNYŐSÖK UGRANAK EGY SZÁLLÍTÓGÉPBŐL!', 'bad', 5, 'raid'); }
    else { this.turned++; a.turned = true; g.hud.message('EGY SZÁLLÍTÓGÉP VISSZAFORDULT', 'good', 4, 'raid'); }
    this.render();
  }
  update(dt) { super.update(dt); if (this.troops) this.troops.update(dt); }
  event(kind, d) { super.event(kind, d); if (kind === 'kill' && this.bombs && this.bombs.includes(d.victim) && d.killer === this.p) this.g.hud.splash('SZÁLLÍTÓGÉP LELŐVE', `még ${this.active().length} jön`, 1.6); }
  leave() { if (this.troops) { this.troops.dispose(); this.troops = null; } return super.leave(); }
  render() {
    if (this.quiet || !this.panel || !this.bombs || this.landed === undefined) return;
    const m = this.m, e = this.eta(), act = this.launched ? this.active().length : this.n, reds = this.red.filter((a) => a.alive && !a.raider).length, mm = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
    this.panel.innerHTML = `<div class="tut-head"><span>${m.title || 'Bevetés'}</span></div><h3>Légideszant elfogása</h3>
      <p>${this.spec.name}: tele ejtőernyősökkel, alacsonyan jön. Az ugrás előtt kell lelőni – a megsérült gép visszafordul.${this.spec.gunTail ? ' A farkában lövész ül: oldalról támadd.' : ''}</p>
      <div class="tut-task ${this.over ? 'done' : act && e !== null && e < 60 ? 'alarm' : ''}"><b>${this.over ? (this.result && this.result.won ? 'KÉSZ' : 'VÉGE') : 'FELADAT'}</b>${act ? `<b>${act}</b> szállítógép jön · ugrás: <b>${mm(e ?? 0)}</b>` : this.dropped ? 'Leugrottak…' : 'Mindet megállítottátok!'}</div>
      <div class="tut-foot">Lelőve: ${this.down} · visszafordult: ${this.turned} · leugrott: ${this.dropped} gép · kísérők: ${reds}</div>`;
  }
}
