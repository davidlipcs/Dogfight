// The strikes of the war flown by a room together (front.js runs it when the script has a ground part).
// Every machine builds the same target: the same map, the same place, the same dice (the seed comes from the host), so a unit is
// named by its number.  What somebody's bombs do to a unit is told to the others ('gd') and everybody takes it off; the
// target's guns and missiles shoot on every machine at its own player only.  The battle of the tanks (cas) counts on the host.
import { V, norm, clamp, DEG } from './util.js';
import { GroundForces } from './ground.js';
import { pickSite, buildTarget, startBattle, SURFACE } from './sites.js';
import { room } from './net.js';

export const GROUND = {
  army: { name: 'CSAPÁS A HADOSZLOPRA', sub: 'harckocsik és teherautók az úton', need: 0.6 },
  cas: { name: 'CSAPATTÁMOGATÁS', sub: 'a kék jelek a mieink: állítsátok meg a piros tankokat', need: 0.75 },
  airbase: { name: 'LÉGIBÁZIS TÁMADÁSA', sub: 'parkoló gépek, hangárok, üzemanyag', need: 0.5 },
  sead: { name: 'LÉGVÉDELEM LEROMBOLÁSA', sub: 'elsőnek a radart: anélkül az indítók vakok', need: 0.6 },
  factory: { name: 'GYÁRBOMBÁZÁS', sub: 'a nagy csarnokokhoz több bomba kell', need: 0.5 },
};
const GOAL = { sead: (u) => u.kind === 'fcr' || u.kind === 'lsam' || u.kind === 'radar', cas: (u) => u.def.armour, factory: (u) => u.kind === 'plant' || u.kind === 'fuel' || u.kind === 'fighter' || u.kind === 'hangar' };
const LIMIT = 720, MORE = 75, SKILL = { easy: 0.25, normal: 0.5, hard: 0.75, ace: 0.95 };

// what the host sends is checked before use
export function cleanGround(o) {
  if (!o || typeof o !== 'object' || !GROUND[o.k]) return null; const int = (v, a, b) => (Number.isFinite(v) ? clamp(Math.round(v), a, b) : a);
  return { k: o.k, s: int(o.s, 1, 1e9), z: int(o.z, 0, 3), m: int(o.m, 0, 2), foe: o.foe === 'cn' ? 'cn' : 'ru', b: Number.isFinite(o.b) ? o.b : 0, jets: (Array.isArray(o.jets) ? o.jets : []).filter((t) => typeof t === 'string' && /^[a-z0-9]{2,8}$/.test(t)).slice(0, 5), r: typeof o.r === 'string' && /^[a-z0-9]{2,6}$/.test(o.r) ? o.r : null };
}
// where the target stands on this map: world.js has put it there when it built the map
export function targetSpot(g, q) {
  const T = g.terrain, f = T.airfield, made = g.worldInfo && g.worldInfo.site; if (made && made.kind === q.k) return made; const p = pickSite((x, y) => T.rawHeight(x, y), T.half, f, q.b, q.k); if (p) return p;
  const lim = T.half - 9000; return { x: clamp(f.x + Math.sin(q.b) * 26000, -lim, lim), y: clamp(f.y + Math.cos(q.b) * 26000, -lim, lim) };
}
// everybody starts here: 17 km before the target, side by side
export function strikeStart(g, slot = 0) {
  const q = cleanGround(g.opts.war && g.opts.war.ground); if (!q) return null; const f = g.terrain.airfield, p = targetSpot(g, q), d = norm(V(p.x - f.x, p.y - f.y, 0), V(0, 1, 0)), lim = g.terrain.half - 4000, o = (slot % 2 ? 1 : -1) * Math.ceil(slot / 2) * 260, x = clamp(p.x - d.x * 17000 + d.y * o, -lim, lim), y = clamp(p.y - d.y * 17000 - d.x * o, -lim, lim);
  let top = 0; for (let k = 0; k <= 10; k++) top = Math.max(top, g.terrain.height(x + (p.x - x) * k / 10, y + (p.y - y) * k / 10)); return { pos: V(x, y, Math.max(3200, top + 1900)), heading: Math.atan2(p.x - x, p.y - y) / DEG };
}

export class RoomStrike {
  constructor(F, q) {
    const g = this.g = F.g, T = g.terrain, f = T.airfield, p = targetSpot(g, q); this.F = F; this.q = q; this.host = !g.net.guest; this.over = null; this.met = null; this.by = new Map(); this.wait = new Map(); this.sendT = 0; this.mine = 0; this.mineKinds = {}; this.firstHit = null; this.dry = 0;
    const gf = this.gf = g.world.ground = new GroundForces(T, q.s, { skill: SKILL[g.opts.difficulty] ?? 0.4 }); gf.time = 0; this.dir = norm(V(p.x - f.x, p.y - f.y, 0), V(0, 1, 0));
    this.site = buildTarget(gf, q.k, p, { dir: this.dir, size: q.z, sams: q.m, foe: q.foe, raider: q.r, jets: q.jets }); const S = this.site; gf.time = g.world.time; if (S.route) S.route.t0 = g.world.time;
    this.goal = S.units.filter((u) => u.team === 'red' && (GOAL[q.k] || ((x) => x.def.primary))(u)); gf.goals = new Set(this.goal); this.total = this.goal.length; this.need = Math.max(1, Math.ceil(this.total * GROUND[q.k].need)); this.friends = S.units.filter((u) => u.team === 'blue' && u.kind === 'tank'); this.left = this.total;
    const own = this.hurt = gf.damage.bind(gf); gf.damage = (u, a, who, weapon, world) => {
      const me = who === g.player, ai = this.host && !(who && who.ghost); if (!me && !ai) return; if (u.deadAt !== null || a <= 0) return; if (g.net.active) { const i = gf.units.indexOf(u), w = this.wait.get(i) || [0, me ? 1 : 0]; w[0] += a; if (me) w[1] = 1; this.wait.set(i, w); } own(u, a, who, weapon, world); if (u.deadAt !== null) this.sendT = 0;
    };
    g.nav.zone = { x: S.x, y: S.y, r: 3000, engage: 12000, label: 'CÉLTERÜLET' };
  }
  get got() { return this.total - this.left; }
  // what another machine's bombs and guns did: [[number of the unit, damage, was it the player himself], ...]
  told(m, from) {
    if (!Array.isArray(m.u) || m.u.length > 60) return; const g = this.g, gf = this.gf, who = g.net.byId ? g.net.byId(from) : null;
    for (const x of m.u) { if (!Array.isArray(x) || !Number.isInteger(x[0]) || !Number.isFinite(x[1]) || x[1] <= 0 || x[1] > 1e5) continue; const u = gf.units[x[0]]; if (!u || u.deadAt !== null) continue; if (x[1] > 60) g.world.emit('explosion', { pos: V(u.pos.x, u.pos.y, u.pos.z + 1.5), size: 1.5, ground: true, kind: 'strike' }); this.hurt(u, x[1], x[2] ? who : null, 'bomb', g.world); if (u.deadAt !== null && x[2] && u.team === 'red') this.by.set(from, (this.by.get(from) || 0) + 1); }
  }
  flush(dt) { if ((this.sendT -= dt) > 0 || !this.wait.size) return; this.sendT = 0.2; const L = [...this.wait].map(([i, [a, me]]) => [i, Math.round(a * 10) / 10, me]); this.wait.clear(); for (let k = 0; k < L.length; k += 50) room.send({ t: 'gd', u: L.slice(k, k + 50) }); }
  onEvent(kind, d) {
    if (kind !== 'groundkill') return; const g = this.g, u = d.unit; if (this.firstHit === null) this.firstHit = this.F.t;
    if (u.team === 'red' && d.killer === g.player) { this.mine++; this.mineKinds[u.kind] = (this.mineKinds[u.kind] || 0) + 1; } if (u.kind === 'fcr' && u.team === 'red') g.hud.message('A TŰZVEZETŐ RADAR MEGSEMMISÜLT – az indítók vakok', 'good', 4, 'fcr');
  }
  // every machine: the count, the battle, new bombs far from the target
  step(dt) {
    const g = this.g, p = g.player, S = this.site, B = S.battle; this.flush(dt); const left = this.goal.filter((u) => u.deadAt === null).length;
    if (left !== this.left) { this.left = left; if (this.got < this.need) g.hud.message(`CÉL MEGSEMMISÍTVE – még ${this.need - this.got} kell a győzelemhez`, 'good', 2.5, 'gk'); else if (left > 0) g.hud.message(`CÉL MEGSEMMISÍTVE – ${left} maradt`, 'good', 2.5, 'gk'); }
    if (B && !B.on && this.F.t > 28) { startBattle(this.gf, S); g.hud.message('A CSATA ELKEZDŐDÖTT – kék = a mieink, piros = az ellenség', 'warn', 6, 'cas'); }
    if (!this.met && (this.got >= this.need || (B && B.over === 'won'))) { this.met = this.F.t; if (left > 0 && !B) { g.hud.splash('A CÉL TELJESÍTVE', 'pusztítsátok el a maradékot is', 2.2); g.sounds.play('medal', 0.5); } }
    if (p && p.alive && !p.ejected && !p.onGround) { const d = Math.hypot(p.pos.x - S.x, p.pos.y - S.y); this.dry = this.bombs(p) === 0 && d > 7000 ? this.dry + dt : 0; if (this.dry > 5) { this.dry = 0; p.rearm(); p.fm.fuel = Math.max(p.fm.fuel, p.spec.internalFuel * 0.7); g.hud.message('ÚJRATÖLTVE – vissza a célhoz!', 'good', 3, 'rearm'); g.sounds.play('medal', 0.3); } else if (this.dry === 0 && this.bombs(p) === 0 && d < 7000 && !((this.hintT = (this.hintT ?? 0) - dt) > 0)) { this.hintT = 14; g.hud.message('ELFOGYTAK A BOMBÁID – repülj 7 km-re a céltól, és újratöltünk', 'warn', 5, 'rearm'); } }
  }
  bombs(p) { return (p.stations || []).reduce((n, s) => n + (s.spec.ag && (s.loaded || s.rounds > 0) && !(s.spec.ag === 'rocket' && !s.rounds) ? Math.max(1, s.rounds || 1) : 0), 0) || ((p.stations || []).some((s) => s.spec.ag) ? 0 : 1); }
  // the host: is it decided?  1 won, 2 lost, 0 not yet
  decided() { const B = this.site.battle, t = this.F.t; if (B && B.over) { this.endT = this.endT ?? t; return t - this.endT > 5 ? (B.over === 'won' ? 1 : 2) : 0; } if (this.left === 0) return 1; if (this.met && !B && t - this.met > MORE) return 1; return t > LIMIT ? (this.met ? 1 : 2) : 0; }
  line() { const t = Math.max(0, this.met && !this.site.battle ? this.met + MORE - this.F.t : LIMIT - this.F.t); return `<b>${this.got}</b> / ${this.need} cél${this.friends.length ? ` · saját harckocsi: ${this.friends.filter((u) => u.deadAt === null).length} / ${this.friends.length}` : ''} · ${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`; }
  // the same numbers a strike of the career hands in (strike.js extra)
  result() { const S = this.site; return { strike: this.q.k, targets: this.total, destroyed: this.got, defences: S.units.filter((u) => u.team === 'red' && !this.goal.includes(u) && !u.def.primary && u.deadAt !== null).length, firstHit: this.firstHit, bombsLeft: 1, friendsLeft: this.friends.length ? this.friends.filter((u) => u.deadAt === null).length : undefined, groundKills: this.mine, mineKinds: this.mineKinds }; }
}
void SURFACE;
