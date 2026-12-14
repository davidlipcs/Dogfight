// Strike sortie (career, from the Hadi tábla): bomb a ground target the war map pointed at. It has the same face as
// Mission (quiet, update, onEvent, render, enter) so Sortie flies it like any other fight; the targets are GroundForces.
//   army    tank column with its air defence      airbase  bombers parked on the apron, hangars, SAM / AAA
//   naval   transports and destroyers at sea      sead     the SAM sites and radars only (the way is cleared)
import { V, add, mul, norm, clamp } from './util.js';
import { GroundForces } from './ground.js';

export const STRIKE_KINDS = {
  army: ['Csapásmérés a csapatokra', 'Harckocsioszlop és légvédelme: bombázd, ami a földön mozog.'],
  airbase: ['Légibázis támadása', 'A földön álló bombázók és hangárok: tüzelés előtt számolj a légvédelemmel.'],
  naval: ['Tengeri csapás', 'Szállítóhajók és rombolók a nyílt vízen: a rombolók rakétával védik a köteléket.'],
  sead: ['Légvédelem-lerombolás (SEAD)', 'Semmisítsd meg a rakétaállásokat és a radarokat, hogy utánad szabad legyen az ég.'],
};
const GOAL = { army: (u) => u.def.primary, airbase: (u) => u.def.primary, naval: (u) => u.def.primary, sead: (u) => u.kind === 'sam' || u.kind === 'radar' };

export class StrikeMission {
  constructor(g, m, onEnd) {
    this.g = g; this.m = m; this.onEnd = onEnd; this.t = 0; this.over = false; this.result = null; this.quiet = false;
    this.calls = { expected: 0, made: 0, late: 0 }; this.kills = []; this.blueLost = []; this.redLost = []; this.embedded = true;
    const f = g.terrain.airfield, b = m.bearing ?? 1, lim = g.terrain.half - 12000, dir = norm(V(Math.sin(b), Math.cos(b), 0));
    const P = this.P = V(clamp(f.x + dir.x * 26000, -lim, lim), clamp(f.y + dir.y * 26000, -lim, lim), 0);
    this.dir = norm(V(P.x - f.x, P.y - f.y, 0), dir);
    const skill = { easy: 0.25, normal: 0.55, hard: 0.8, ace: 1 }[m.skill] ?? 0.55;
    const gf = this.gf = g.world.ground = new GroundForces(g.terrain, Math.floor(Math.random() * 1e9), { skill });
    this.type = m.strike || 'army';
    this.site = this.build(gf, this.type, P);
    if (m.sam) this.extraSam(gf, this.site, Math.min(3, m.sam));
    g.nav.zone = { x: this.site.x, y: this.site.y, r: 3000, engage: 9000, label: 'CÉLTERÜLET' };
    g.state.missionLine = (m.title || 'CSAPÁSMÉRÉS').toUpperCase();
    this.goal = this.site.units.filter(GOAL[this.type]);
    this.total = this.goal.length;
    this.left = this.total;
    this.panel = document.getElementById('tutorial'); this.panel.hidden = false;
  }
  build(gf, type, P) {
    const r = gf.rnd, mkSite = (x, y, name) => { const s = { x, y, units: [], route: null, haltAt: null, name }; gf.sites.push(s); return s; };
    if (type === 'army') return gf.addStrikeArea(P.x, P.y, 1, { name: 'Harckocsioszlop' });
    let site;
    if (type === 'naval') {
      const [x, y] = gf.findSea(P.x, P.y, 14000);
      site = mkSite(x, y, 'Hadihajó-kötelék');
      const yaw = r() * 6.28;
      [['ship', 0, 0], ['ship', 160, -90], ['ship', -150, -160], ['destroyer', 320, 120], ['destroyer', -330, 90], ['destroyer', 40, 340]].forEach(([k, dx, dy], i) => gf.addUnit(k, site, x + dx * 1.6, y + dy * 1.6, yaw + i * 0.05));
    } else {
      const [x, y] = gf.findLand(P.x, P.y, 9000);
      site = mkSite(x, y, type === 'sead' ? 'Légvédelmi állások' : 'Légibázis');
      const yaw = r() * 6.28, side = V(Math.cos(yaw), -Math.sin(yaw), 0), fwd = V(Math.sin(yaw), Math.cos(yaw), 0);
      const at = (s, f) => [x + side.x * s + fwd.x * f, y + side.y * s + fwd.y * f];
      const put = (k, s, f, yw = yaw) => { const [px, py] = at(s, f); gf.addUnit(k, site, px, py, yw); };
      if (type === 'airbase') {
        for (let i = 0; i < 4; i++) put('bomber', -150 + i * 90, 0, yaw + 1.57);
        put('hangar', -300, 220, yaw); put('hangar', -180, 240, yaw); put('hangar', -60, 260, yaw);
        put('truck', 120, 160); put('truck', 200, 120);
        put('sam', 380, 260); put('sam', -520, 80); put('aaa', 260, -140); put('aaa', -330, -160); put('aaa', 30, 420); put('radar', 520, 360);
      } else {
        put('sam', 0, 0); put('sam', 420, 160); put('sam', -380, 220); put('sam', 120, 520);
        put('radar', 220, -140); put('radar', -200, -120); put('aaa', 320, -300); put('aaa', -260, 360); put('truck', 80, 90);
      }
    }
    for (const u of site.units) gf.place(u, gf.time);
    return site;
  }
  // the war map's SAM batteries around the target join its defence
  extraSam(gf, site, n) {
    for (let i = 0; i < n; i++) {
      const a = gf.rnd() * 6.28, d = 900 + gf.rnd() * 700, sea = this.type === 'naval';
      const [x, y] = sea ? gf.findSea(site.x + Math.cos(a) * d, site.y + Math.sin(a) * d, 500) : gf.findLand(site.x + Math.cos(a) * d, site.y + Math.sin(a) * d, 600);
      const u = gf.addUnit(sea ? 'destroyer' : 'sam', site, x, y, a); gf.place(u, gf.time);
    }
  }
  get p() { return this.g.player; }
  update(dt) {
    if (this.over) return;
    this.t += dt;
    const g = this.g, p = this.p, left = this.goal.filter((u) => u.deadAt === null).length;
    if (left !== this.left) {
      this.left = left;
      if (left > 0) g.hud.message(`CÉL MEGSEMMISÍTVE – még ${left}`, 'good', 2.5, 'gk');
      this.render();
    }
    if (!left) { this.finish(true); return; }
    if (!p.alive || p.ejected) { this.finish(false, 'killed'); return; }
    if (this.t > 16 * 60) { this.finish(false, 'timeout'); return; }
    if (Math.floor(this.t) % 2 === 0 && Math.floor((this.t - dt)) % 2 !== 0) this.render();
  }
  onEvent(kind, d) {
    if (kind === 'groundkill' && d.killer === this.p) this.kills.push(d.unit.def.name);
    if (kind === 'groundkill' && d.unit.def.primary) this.redLost.push(d.unit.kind);
  }
  finish(won, why = null) {
    if (this.over) return;
    this.over = true;
    const p = this.p, f = this.g.terrain.airfield;
    const lostOwn = p.ejected || !p.alive;
    this.result = { won, why, status: p.ejected ? 'ejected' : !p.alive ? 'shot_down' : 'ok', overEnemy: (this.P.x - f.x) * this.dir.x + (this.P.y - f.y) * this.dir.y > 20000 && true,
      kills: this.kills.length, killTypes: this.kills, playerType: this.m.playerType, blueLost: lostOwn ? [this.m.playerType] : [], redLost: this.redLost,
      radio: 100, time: this.t, strike: this.type, targets: this.total, destroyed: this.total - this.left };
    this.g.hud.message(won ? 'KÜLDETÉS TELJESÍTVE – térj haza' : 'KÜLDETÉS VÉGE', won ? 'good' : 'warn', 6, 'mission');
    this.render();
    setTimeout(() => this.leave(), 800);
  }
  enter() { if (this.over) this.leave(); }
  leave() {
    if (this.left_) return;
    this.left_ = true;
    if (this.onEnd) this.onEnd(this.result || { won: false, status: 'abort', kills: 0, blueLost: [], redLost: [], radio: 0 });
  }
  render() {
    if (this.quiet) return;
    const [name, what] = STRIKE_KINDS[this.type] || STRIKE_KINDS.army;
    this.panel.innerHTML = `<div class="tut-head"><span>${this.m.title || 'Bevetés'}</span></div><h3>${name}</h3><p>${what} Bomba: <kbd>3</kbd>, a célkereszt a HUD-on.</p>
      <div class="tut-task ${this.over ? 'done' : ''}"><b>${this.over ? (this.result && this.result.won ? 'KÉSZ' : 'VÉGE') : 'FELADAT'}</b>Célpont hátra: ${this.left} / ${this.total} · idő: ${Math.max(0, Math.round(16 * 60 - this.t))} s</div>`;
  }
}
