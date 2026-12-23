// The duel: you against one named ace (aces.js), alone, over a wild landscape.  You meet head on and nobody fires before you
// have passed each other; then it is guns and heat seekers only.  He fights in stages: hurt, he runs through the valleys and
// lures you in; with somebody close behind him he stands his jet on its tail (the Cobra) and lets him fly past; at the end he
// attacks for the last time.  The war's rivals (careermode.js) are beaten for good only here; as a single mission all eight
// aces can be fought one after the other (single.js), and each leaves you his paint.
import { V, add, sub, mul, norm, len, dot, clamp, DEG, qheading } from './util.js';
import { Mission } from './mission.js';
import { AIPilot, steerTowards } from './ai.js';
import { BANDITS, AIRCRAFT } from './specs.js';
import { ACES, RIVAL, RIVAL_CN, makeAce, pickLine } from './aces.js';
import { DuelIntro } from './duelintro.js';

const byId = (id) => [...ACES, RIVAL, RIVAL_CN].find((a) => a.id === id);
// in the order they are fought; tough: what his jet takes, skill: the pilot (ai.js), trick: the Cobra now and then
// style: his own way to fight (DuelPilot mv_…); move, known, tip: how the game speaks of it
export const DUELS = [
  { id: 'hammer', jet: 'mig29', tough: 1.5, skill: 'normal', tod: 'day', at: [36.05, -5.5, 'Gibraltári-szoros'], who: 'faltörő kosként támad, a kitérés nem az ő műfaja', pilot: 'Orlov százados', wins: 9, style: 'ram', move: 'Frontális roham', known: 'eltávolodik, aztán teljes sebességgel szembejön', tip: 'térj ki oldalra, és amikor elhúz melletted, fordulj utána' },
  { id: 'wolf', jet: 'mig29', tough: 1.7, skill: 'hard', tod: 'overcast', at: [61.2, 6.9, 'Norvég fjordok'], who: 'a fjordok vadásza: a szakadékok között érzi otthon magát', pilot: 'Szergejev őrnagy', wins: 14, style: 'deep', move: 'Támadás a mélyből', known: 'eltűnik a völgyben, és alulról csap le', tip: 'ha lebukik, ne menj utána vakon: figyelj magad alá' },
  { id: 'baron', jet: 'su35', tough: 1.9, skill: 'hard', tod: 'sunset', at: [45.85, 6.85, 'Mont Blanc'], who: 'régi vágású lovag, sosem lő hátba', pilot: 'von Reiner ezredes', wins: 21, style: 'knight', move: 'Lovagi szünet', known: 'ha megsebesülsz, megvárja, amíg összeszeded magad', tip: 'a szünetben ne lőj rá, különben kegyetlen lesz' },
  { id: 'tiger', jet: 'su35', tough: 2.1, skill: 'hard', trick: 1, tod: 'day', at: [63.95, -19.4, 'Izland'], who: 'hidegvérű, a gépe táncol a légörvényeken', pilot: 'Belova százados', wins: 18, style: 'dance', move: 'Orsótánc', known: 'ha célba veszed, pörögve kicsúszik a célkeresztből', tip: 'várd ki a pörgés végét, és akkor lőj' },
  { id: 'dragon', jet: 'j20', tough: 2.3, skill: 'ace', tod: 'sunset', at: [35.4, 138.9, 'Fuji'], who: 'gyors, dühös, és mindig a Nap felől jön', pilot: 'Csao őrnagy', wins: 23, style: 'sun', move: 'Csapás a Napból', known: 'felkapaszkodik a Nap elé, és onnan zuhan rád', tip: 'nézz a Nap felé, és a zuhanás elől fordulj be alá' },
  { id: 'ghost', jet: 'su57', tough: 2.4, skill: 'ace', trick: 1, tod: 'night', at: [36.1, -112.15, 'Grand Canyon'], who: 'éjjel repül, a radarod alig látja', pilot: 'A nevét senki sem tudja', wins: 27, style: 'ghost', move: 'Köddé válás', known: 'másodpercekre eltűnik minden műszeredről, és mögéd kerül', tip: 'amikor eltűnik, azonnal fordulj élesen' },
  { id: 'jade', jet: 'j20', tough: 2.6, skill: 'ace', tod: 'sunset', at: [24.18, 121.45, 'Taroko-hegység, Tajvan'], who: 'a Csendes-óceán legjobbja', pilot: 'Lin ezredes', wins: 31, style: 'roll', move: 'Csúszó orsó', known: 'elenged maga mellett, és két rakétát küld utánad', tip: 'ne tapadj rá, és tarts készenlétben infracsapdát' },
  { id: 'cobra', jet: 'su57', tough: 2.8, skill: 'ace', trick: 1, tod: 'sunset', at: [49.17, 20.13, 'Magas-Tátra'], who: 'a mozdulat, amiről a nevét kapta, a kobra', pilot: 'Volkov őrnagy', wins: 38, style: 'cobra', move: 'Dupla kobra', known: 'megállítja a gépét a levegőben, akár kétszer egymás után', tip: 'hagyj legalább ötszáz métert magatok között' },
].map((d) => ({ ...d, ace: byId(d.id) }));
export const duelOf = (id) => DUELS.find((d) => d.id === id) || DUELS[0];
export const RIVAL_DUEL = { ru: 'cobra', cn: 'jade' };
const LINES = {
  start: ['No missiles from far away. Guns and heat seekers, like the old days. We fight when we pass.', 'Just you and me. After the pass, the fight is on.'],
  merge: ['Fight is on!', 'Now! Show me what you have!'],
  valley: ['Not bad... Follow me, if you dare!', 'You hit me. Come down here and do it again!'],
  trick: ['Too fast!', 'Where did I go?', 'Behind you, fighter.'],
  last: ['This jet has one more fight in it. So do I!', 'No more games!'],
  foul: ['So you have no honour. As you wish!'],
  help: ['Calling for help? This is between you and me.'],
  ram: ['Look me in the eyes!', 'Head on. No turning away!'],
  deep: ['Look down, little bird.', 'The valley is mine.'],
  knight: ['You are hurt. I will wait. Pull yourself together.'],
  betray: ['I gave you my word, and you shoot me? No more mercy.'],
  dance: ['Catch me if you can!', 'Do you like to dance?'],
  sun: ['The sun is on my side.', 'Look up!'],
  ghost: ['Now you see me...', 'I am already behind you.'],
  roll: ['Patience, fighter.', 'You are too eager.'],
  won: ['You are the better pilot. I will tell them your name.', 'Good fight... I am proud to lose to you.'],
};

export class DuelPilot extends AIPilot {
  constructor(ac, me, o) {
    super(ac, o.skill, null); this.me = me; this.o = o; this.stage = 'pass'; this.t = 0; this.stageT = 0; this.cool = 14; this.near = 1e9; this.trickT = 0; this.holdFire = true; this.head = null; this.missileTimer = 9; this.style = o.style || ''; this.move = null; this.moveCd = 13;
  }
  go(stage) { this.stage = stage; this.stageT = 0; this.holdFire = stage !== 'fight'; }
  // ------------------------------------------------------------ his own move (style): begin, one step (a direction and a throttle), the end
  begin(k) { this.move = { k, t: 0, ph: 0 }; if (this.o.onMove) this.o.onMove(k); }
  over(cd) { this.move = null; this.moveCd = cd; this.ac.cloak = false; this.holdFire = false; }
  think(world) {
    super.think(world); const ac = this.ac, m = this.move, me = this.me, d = len(sub(me.pos, ac.pos));
    // short bursts, some of them across your nose: you see his tracers
    if (!this.holdFire && d < 1350 && this.state === 'engage') { const a = this.angleTo(me); if (a < 2.4 || (a < 6 && d < 900)) ac.trigger = true; } if (ac.trigger) { this.burst = (this.burst || 0) + 0.1; if (this.burst > 0.9) { this.rest = 0.7 + this.rnd() * 0.7; this.burst = 0; } } else this.burst = Math.max(0, (this.burst || 0) - 0.05); if ((this.rest || 0) > 0) { this.rest -= 0.1; ac.trigger = false; } if (m && (m.k === 'ram' || m.k === 'sun') && m.ph === 1 && d < 1600 && !this.holdFire && this.angleTo(me) < 7) ac.trigger = true; if (m && (m.k === 'knight' || (m.k === 'ghost' && !m.ph))) ac.trigger = false;
  }
  angleTo(t) { const s = this.gunSolution(t); return Math.acos(clamp(dot(this.ac.forward, s), -1, 1)) / DEG; }
  pursue(t) { const m = this.move; if (m && this[`mv_${m.k}`]) { const r = this[`mv_${m.k}`](t, m); if (r) return r; } const [d, thr] = super.pursue(t), far = len(sub(t.pos, this.ac.pos)); return [far < 2500 ? this.track(t) : d, far > 1500 && this.ac.speed < 260 ? 1.1 : thr]; }
  // the gun on a turning target: the controls follow with a lag, so he aims ahead by what the line of the shot turns; o.sharp (0..1)
  // says how well, and his hand is never quite still
  track(t) {
    const g = this.gunSolution(t), now = this.t, q = this.gl; let out = g; if (q && now - q.t > 1e-4 && now - q.t < 0.25) { const dt = now - q.t, w = V((g.y * q.g.z - g.z * q.g.y) / -dt, (g.z * q.g.x - g.x * q.g.z) / -dt, (g.x * q.g.y - g.y * q.g.x) / -dt), k = Math.min(1, dt * 7), W = this.gw || (this.gw = V(0, 0, 0)); W.x += (w.x - W.x) * k; W.y += (w.y - W.y) * k; W.z += (w.z - W.z) * k; }
    if (!q || now - q.t > 1e-4) this.gl = { g, t: now }; const W = this.gw; if (W) { const s = 1.06 * (this.o.sharp ?? 0.9), wob = (1.15 - (this.o.sharp ?? 0.9)) * 0.05, l = Math.min(1, 0.62 / Math.max(1e-3, len(W) * s)); out = norm(add(g, V((W.y * g.z - W.z * g.y) * s * l + Math.sin(now * 1.7) * wob, (W.z * g.x - W.x * g.z) * s * l + Math.cos(now * 1.3) * wob, (W.x * g.y - W.y * g.x) * s * l + Math.sin(now * 2.1 + 1) * wob)), g); } return out;
  }
  // away from you, round, and head on with everything he has
  mv_ram(t, m) {
    const ac = this.ac, r = sub(t.pos, ac.pos), d = len(r); if (m.ph === 0) { if (d > 3900 || m.t > 15) { m.ph = 1; m.t = 0; } else return [norm(add(mul(norm(V(r.x, r.y, 0)), -1), V(0, 0, 0.12))), 1.1]; }
    m.near = Math.min(m.near ?? 1e9, d); if (m.t > 24 || (m.near < 900 && d > m.near + 120)) { this.over(17); return null; } return [d < 1700 ? this.track(t) : norm(add(r, mul(t.vel, Math.min(5, d / 620)))), 1.1];
  }
  // down out of sight, then up at you from below
  mv_deep(t, m) {
    const ac = this.ac, r = sub(t.pos, ac.pos), d = len(r), side = norm(V(r.y, -r.x, 0)); if (m.ph === 0) { if (m.t > 8.5) { m.ph = 1; m.t = 0; this.missileTimer = Math.min(this.missileTimer, 1.5); } else return [norm(add(mul(side, m.s || (m.s = dot(side, ac.vel) < 0 ? -1 : 1)), V(0, 0, -0.55))), 1]; }
    if (m.t > 15 || d < 420) { this.over(20); return null; } return [d < 1500 ? this.track(t) : norm(add(r, mul(t.vel, Math.min(5, d / 520)))), 1.1];
  }
  // up in front of the sun, then down on you
  mv_sun(t, m) {
    const ac = this.ac, S = this.o.sun || V(0.7, 0.5, 0.4), h = norm(V(S.x, S.y, 0), V(1, 0, 0)), at = add(t.pos, V(h.x * 2600, h.y * 2600, 2100)), r = sub(at, ac.pos), q = sub(t.pos, ac.pos), d = len(q); if (m.ph === 0) { if (len(r) < 1100 || m.t > 21 || ac.speed < 125) { m.ph = 1; m.t = 0; if (this.o.onDive) this.o.onDive(); } else return [norm(r), 1.1]; }
    m.near = Math.min(m.near ?? 1e9, d); if (m.t > 17 || (m.near < 800 && d > m.near + 150)) { this.over(15); return null; } return [d < 1800 ? this.track(t) : norm(add(q, mul(t.vel, Math.min(5, d / 560)))), 1];
  }
  // off every scope for a while, round to your tail
  mv_ghost(t, m) {
    const ac = this.ac; if (m.ph === 0) { ac.cloak = true; this.holdFire = true; const at = add(t.pos, add(mul(t.forward, -1300), V(0, 0, 120))), r = sub(at, ac.pos); if (m.t > 9.5 || (len(r) < 500 && m.t > 4)) { m.ph = 1; m.t = 0; ac.cloak = false; this.holdFire = false; this.missileTimer = Math.min(this.missileTimer, 2); if (this.o.onDive) this.o.onDive(); } else return [norm(r), 1]; }
    if (m.t > 9) { this.over(24); return null; } return null;
  }
  // he waits beside you until you have recovered
  mv_knight(t, m) {
    const ac = this.ac, f = norm(V(t.vel.x, t.vel.y, 0), V(0, 1, 0)), at = add(t.pos, add(mul(V(f.y, -f.x, 0), 190), add(mul(f, 260), V(0, 0, 40)))), r = sub(at, ac.pos); this.holdFire = true; if (m.t > 14) { this.over(1e9); if (this.o.onTruce) this.o.onTruce(); return null; } return [norm(add(r, mul(t.vel, 1.6))), clamp(0.75 + (t.speed - ac.speed) * 0.02 + len(r) * 0.0004, 0.4, 1.1)];
  }
  crippled() { return false; }                          // (he does not run)
  // the way through the valleys: the lowest ground ahead that does not lead back to you
  valley(world) {
    const ac = this.ac, T = world.terrain, P = ac.pos, h0 = Math.atan2(ac.vel.x, ac.vel.y), me = norm(V(this.me.pos.x - P.x, this.me.pos.y - P.y, 0), V(0, 1, 0)), lim = T.half - 9000; let best = h0, bc = 1e9;
    for (let k = -5; k <= 5; k++) { const h = h0 + k * 13 * DEG, dx = Math.sin(h), dy = Math.cos(h); let s = 0, hi = 0; for (const d of [900, 1900, 3100, 4600]) { const x = P.x + dx * d, y = P.y + dy * d, z = Math.max(0, T.height(x, y)); s += z / 4; hi = Math.max(hi, z); if (Math.abs(x) > lim || Math.abs(y) > lim) s += 4000; } const c = s + hi * 0.35 + Math.abs(k) * 22 + Math.max(0, dx * me.x + dy * me.y) * 260; if (c < bc) { bc = c; best = h; } }
    return best;
  }
  fly(dt, world) {
    const ac = this.ac, c = ac.controls, T = world.terrain, P = ac.pos, me = this.me, rel = sub(me.pos, P), d = len(rel); this.t += dt; this.stageT += dt; this.cool -= dt; c.airbrake = false; c.postStall = false; if (this.trickT <= 0 && ac.fm.extreme && !ac.spec.tvcAlways) ac.fm.extreme = false;
    if (this.stage === 'pass') {
      // head on, a little to the side
      const v = norm(V(ac.vel.x, ac.vel.y, 0), V(0, 1, 0)), side = V(v.y, -v.x, 0), to = add(me.pos, add(mul(side, 170), V(0, 0, 30))); this.near = Math.min(this.near, d);
      steerTowards(ac.fm, norm(sub(add(to, mul(me.vel, Math.min(6, d / 520) * 0.6)), P)), c, 0.6, 1); c.throttle = ac.speed < 235 ? 1 : 0.72;
      if (d < 650 || (this.near < 3500 && d > this.near + 140) || this.stageT > 75) this.o.onPass(d);
      return;
    }
    if (this.stage === 'valley') {
      if (this.head === null || (this.headT -= dt) <= 0) { this.head = this.valley(world); this.headT = 0.4; }
      const dx = Math.sin(this.head), dy = Math.cos(this.head), v = Math.max(150, ac.speed); let up = -0.34;
      // the steepest climb any hill ahead asks for (along the way he really goes, and the way he turns to)
      const f = norm(V(ac.vel.x, ac.vel.y, 0), V(dx, dy, 0)); for (const [ux, uy] of [[dx, dy], [f.x, f.y]]) for (const t of [0.6, 1.3, 2.2, 3.2, 4.4, 5.8, 7.4]) { const z = Math.max(0, T.height(P.x + ux * v * t, P.y + uy * v * t)) + 185; up = Math.max(up, (z - P.z) / (v * Math.max(t - 0.4, 0.5))); }
      up = clamp(up, -0.34, 1.6); steerTowards(ac.fm, norm(V(dx, dy, up)), c, up > 0.35 ? 1 : 0.85, 1); c.throttle = up > 0.3 ? 1.1 : ac.speed > 265 ? 0.7 : 1.1;
      if (this.threat && this.threat.alive && Math.random() < dt * 3) ac.dispense(world);
    } else super.fly(dt, world);
    // his own move now and then
    const m = this.move; this.moveCd -= dt; if (m) m.t += dt; const back = d < 1250 && dot(norm(rel), ac.forward) < -0.6 && dot(me.forward, norm(mul(rel, -1))) > 0.9;
    if (this.stage === 'fight' && !m && this.moveCd <= 0 && this.trickT <= 0) { const k = this.style; if ((k === 'ram' && d < 3200) || (k === 'deep' && P.z - T.height(P.x, P.y) > 900) || (k === 'sun' && P.z < me.pos.z + 1200) || (k === 'ghost' && d < 5200)) this.begin(k); else if (k === 'dance' && back) { this.begin('dance'); } else if (k === 'roll' && back && d < 800) this.begin('roll'); }
    if (this.stage !== 'fight' && m) this.over(12);
    if (m && m.k === 'dance') { c.roll = m.t < 1.5 ? 1 : -1; c.pitch = 0.42; c.throttle = 1.05; ac.trigger = false; if (m.t > 3) this.over(11); return; }
    if (m && m.k === 'roll') { c.roll = 1; c.pitch = 0.8; c.throttle = m.t < 1.7 ? 0.2 : 1.1; c.airbrake = m.t < 1.5; ac.trigger = false; if (m.t > 2.7) { this.over(19); this.missileTimer = 0.4; this.twin = 1; } return; }
    if (this.twin && this.missileTimer > 3) { this.twin = 0; this.missileTimer = 1.1; }          // (the second one of the pair)
    if (m) return;
    // somebody close behind: brake hard, let him fly past
    const behind = d < 750 && dot(norm(rel), ac.forward) < -0.72 && dot(me.forward, ac.forward) > 0.5;
    if (this.trickT <= 0 && behind && this.cool <= 0 && this.style !== 'roll' && P.z - T.height(P.x, P.y) > (this.o.trick ? 350 : 250) && ac.speed > 120) { this.trickT = this.o.trick ? 2.1 : 1.7; this.cool = this.style === 'cobra' ? (this.twice = !this.twice) ? 4.5 : 20 : this.o.trick ? 24 : 34; if (this.o.onTrick) this.o.onTrick(); }
    if (this.trickT > 0) { this.trickT -= dt; c.airbrake = true; c.throttle = this.trickT > 0.5 ? 0.15 : 1.1; ac.trigger = false; if (this.o.trick) { ac.fm.extreme = true; c.postStall = true; c.pitch = this.trickT > 0.6 ? 1 : -0.25; c.roll = 0; } else { c.pitch = 0.75; c.roll = this.trickT > 0.8 ? 1 : 0; } }
  }
}

export class DuelMission extends Mission {
  constructor(g, m, onEnd) {
    super(g, { ...m, red: [], blue: [], wingman: false, twist: null }, onEnd);
    const D = this.D = duelOf(m.duel), T = g.terrain, d = this.dir, P = this.P, p = this.p, ease = { easy: 0.72, normal: 0.85, hard: 1, ace: 1.15 }[m.skill] ?? 1; this.phase = 'duel'; this.mergeAt = -1; this.reserveRed = [];
    let top = 0; for (let k = -9; k <= 9; k++) top = Math.max(top, T.height(P.x + d.x * k * 1000, P.y + d.y * k * 1000)); const z = this.z = Math.max(3200, top + 1500), h = Math.atan2(d.x, d.y), a0 = add(V(P.x, P.y, 0), mul(d, -8200)), b0 = add(V(P.x, P.y, 0), mul(d, 8200));
    p.fm.onGround = false; p.fm.pos = V(a0.x, a0.y, z); p.fm.vel = mul(d, 235); p.fm.quat = qheading(h / DEG, 0); p.fm.gearDown = false; p.fm.gearPos = 0; p.fm.groundZ = undefined; p.controls.throttle = 0.85; p.fm.engine = 0.85; g.cam.reset(p);
    const base = BANDITS[D.jet], real = AIRCRAFT[D.jet], spec = D.trick && real && real.tvc ? { ...base, tvc: real.tvc } : base, e = this.foe = this.mk(spec, 'red', V(b0.x, b0.y, z + 60), h + Math.PI, D.ace.name); e.fm.vel = mul(d, -235); e.power = m.foe; makeAce(e, D.ace, { toughness: D.tough * ease * 1.25 });
    g.radio.names.ace = `★ ${D.ace.name.toUpperCase()}`; this.red.push(e);
    // guns and heat seekers only; he carries plenty of flares
    for (const ac of [p, e]) { for (const s of ac.stations || []) if (s.key === 'AIM-120A') s.loaded = false; if (ac.missileCount('AIM-9M')) ac.select('AIM-9M'); } e.flares = Math.max(e.flares, 44); this.spare = 3;          // (his ground crew hung more on him than it looks)
    const pilot = this.pilot = new DuelPilot(e, p, { skill: m.skill === 'easy' ? 'normal' : D.skill, trick: !!D.trick, style: D.style, sharp: { easy: 0.6, normal: 0.78, hard: 0.9, ace: 1 }[m.skill] ?? 0.85, sun: g.view.sunLight ? g.view.sunLight.position.clone().sub(g.view.sunLight.target.position).normalize() : null, onMove: (k) => this.moved(k), onDive: () => g.hud.message(D.style === 'ghost' ? 'MÖGÖTTED VAN! Fordulj!' : 'ZUHAN RÁD – fordulj be alá!', 'bad', 3, 'duel'), onTruce: () => { g.hud.message(`${D.ace.name.toUpperCase()}: VÉGE A SZÜNETNEK`, 'warn', 4, 'duel'); }, onPass: (q) => this.passed(q), onTrick: () => { this.tricks = (this.tricks || 0) + 1; g.hud.message(D.trick ? `${D.ace.name.toUpperCase()}: KOBRA! Vigyázz, mögéd kerül!` : 'HIRTELEN FÉKEZ – vigyázz, túlrepülsz rajta!', 'warn', 3, 'duel'); if (!this.trickSaid) { this.trickSaid = true; this.say('ace', pickLine(LINES.trick), 700); } } }); void pilot;
    // one lucky hit does not end it: every stage is fought
    const hurt = e.takeDamage.bind(e), full = e.spec.hp; this.gates = [0.6, 0.27]; e.takeDamage = (dmg, src, ...x) => { if (this.hardT && this.t < this.hardT) dmg *= 0.18; const tough = e.toughness || 1, gate = this.gates[0] ? this.gates[0] * full : 0, room = gate ? Math.max(0, e.hp - gate) + full * 0.03 : 1e9; hurt(Math.min(dmg, room * tough, full * 0.3 * tough), src, ...x); this.hitT = this.t; };
    // his hits hurt less on the lower levels: one good burst is a warning, not the end
    const soft = { easy: 0.26, normal: 0.4, hard: 0.58, ace: 0.85 }[m.skill] ?? 0.4, own = p.takeDamage.bind(p); p.takeDamage = (dmg, src, ...x) => own(src === e ? dmg * soft : dmg, src, ...x);
    this.area = { x: P.x, y: P.y, r: 14000, engage: 60000 }; g.nav.zone = { x: P.x, y: P.y, r: 60000, engage: 60000, label: 'PÁRBAJ' }; g.nav.base.r = 1; g.state.missionLine = `PÁRBAJ: ${D.ace.name.toUpperCase()}`; this.honor = true; this.fightT = null; this.transit = null;
    if (!m.noIntro) this.intro = new DuelIntro(g, { D, foe: e }); this.say('ace', D.ace.hello, 1500); this.say('ace', LINES.start[Math.floor(Math.random() * 2)], 6500); g.hud.message('SZEMBŐL TALÁLKOZTOK – fegyvert csak az első keresztezés után!', 'warn', 6, 'duel'); this.bar(); this.render();
  }
  // his own move begins: say it, once with what to do about it
  moved(k) {
    const g = this.g, D = this.D; this.moves = (this.moves || 0) + 1; g.hud.message(`${D.move.toUpperCase()} – ${D.tip}`, 'warn', this.moves < 3 ? 6 : 3.5, 'duel'); if (this.moves % 3 === 1 && LINES[k]) this.say('ace', pickLine(LINES[k]), 250);
    if (k === 'knight') { const p = this.p; this.truce = true; p.hp = Math.min(p.spec.hp, p.hp + p.spec.hp * 0.25); g.hud.splash('LOVAGI SZÜNET', 'a Báró megvárja, amíg összeszeded magad', 2.4); }
  }
  fightAt() { return V(0, 0, 0); }
  homeGuns() {}                                           // (nobody else takes part)
  battleBelow() {}
  briefLine() { return `${this.g.radio.callsign}, Magic: we will not interfere. This one is yours. Good luck.`; }
  backup() { this.say('ace', LINES.help[0], 300); this.g.hud.message('Párbaj: nincs erősítés', 'warn', 3, 'duel'); }
  transitTarget() { return null; }
  warpBlock() { return 'párbaj közben nincs időgyorsítás'; }
  passed(q) { if (this.pilot.stage !== 'pass') return; this.pilot.go('fight'); this.fightT = this.t; this.say('ace', pickLine(q > 3400 ? LINES.merge : LINES.merge), 200); this.g.hud.splash('HARC!', `${this.D.ace.name} ellen`, 1.3); this.g.hud.message('GÉPÁGYÚ ÉS HŐKÖVETŐ RAKÉTA – kerülj mögé!', 'good', 4, 'duel'); this.render(); }
  // he is alone up there: whatever brings him down is your work
  event(kind, d) {
    if (kind === 'hit' && d.target === this.p) this.hitT = this.t;
    if (kind !== 'kill' || d.victim !== this.foe) { super.event(kind, d); return; }
    this.redLost.push(this.foe.spec.id || this.foe.spec.model); this.kills.push(this.foe.spec.short); this.rivalDown = true; this.rivalBy = 'you'; this.g.hud.splash(`${this.D.ace.name.toUpperCase()} LEGYŐZVE!`, 'a pilóta kiugrott – a tiéd az ég', 3.2); this.g.sounds.play('medal', 0.8); this.render();
  }
  endStep(dt) {
    const g = this.g, e = this.foe, p = this.p, L = this.pilot, hp = e.hp / e.spec.hp; if ((this.barT = (this.barT || 0) - dt) <= 0) { this.barT = 0.15; this.bar(); }
    if (!e.alive) { this.wonT = this.wonT ?? this.t; if (!this.lastSaid) { this.lastSaid = true; this.say('ace', pickLine(LINES.won), 1500); } if (this.t - this.wonT > 6 && p.alive) { this.finish(true); return true; } return false; }
    if (!p.alive || p.ejected) return false;
    if (L.stage === 'pass' && this.honor && (p.gun.firing || g.world.missiles.some((x) => x.shooter === p && x.alive))) { this.honor = false; this.say('ace', LINES.foul[0], 200); g.hud.message('KORÁN LŐTTÉL – a párbajnak vége, most már minden mindegy!', 'bad', 4, 'duel'); this.passed(1e4); }
    if (this.intro && this.intro.active) { this.intro.step(dt); }
    // the Baron: a wounded enemy gets a breather, once - unless he uses it to shoot
    if (L.style === 'knight' && !this.truced && L.stage === 'fight' && p.hp < p.spec.hp * 0.45 && !L.move) { this.truced = true; L.begin('knight'); }
    if (this.truce) { if (!L.move || L.move.k !== 'knight') this.truce = false; else if (p.gun.firing || g.world.missiles.some((x) => x.shooter === p && x.alive)) { this.truce = false; this.honor = false; L.over(1e9); L.skill = { ...L.skill, missileCd: 6, gunCone: 2.6, precision: 1, g: 1 }; this.say('ace', LINES.betray[0], 200); g.hud.message('A SZÜNETBEN LŐTTÉL RÁ – nincs több kegyelem!', 'bad', 5, 'duel'); } }
    if (this.spare && e.missileCount('AIM-9M') < 1) { const s = (e.stations || []).find((x) => x.key === 'AIM-9M' && !x.loaded); if (s) { s.loaded = true; this.spare--; } else this.spare = 0; }
    const far0 = len(sub(e.pos, p.pos));
    // the stages
    if (this.gates.length && hp <= this.gates[0] + 0.035) {
      this.gates.shift(); const last = !this.gates.length; this.hardT = this.t + 7;          // (he shakes himself: for some seconds hardly anything hurts him)
      this.out = 0; if (!last) { L.go('valley'); this.valleyT = this.t; this.say('ace', pickLine(LINES.valley), 300); g.hud.splash('ELTALÁLTAD!', 'a völgyek közé menekül – kövesd!', 1.8); }
      else { L.go('fight'); L.skill = { ...L.skill, missileCd: 7, gunCone: 2.3 }; L.missileTimer = Math.min(L.missileTimer, 3); this.say('ace', pickLine(LINES.last), 300); g.hud.splash('AZ UTOLSÓ ROHAM', 'füstöl, de nem adja fel', 1.8); }
      this.render();
    }
    // round and round without a hit: he breaks out and comes back from another side
    if (L.stage === 'fight' && L.stageT > 40 && this.t - Math.max(this.hitT || 0, this.fightT) > 40 && far0 < 2500) { L.go('valley'); this.out = this.t; g.hud.message(`${this.D.ace.name.toUpperCase()} KISZÁLL A KÖRBŐL – utána!`, 'warn', 4, 'duel'); this.render(); }
    if (L.stage === 'valley' && this.out && L.stageT > 17) { this.out = 0; L.go('fight'); L.missileTimer = Math.min(L.missileTimer, 2); this.render(); }
    if (L.stage === 'valley' && (L.stageT > 38 || (L.stageT > 12 && len(sub(e.pos, p.pos)) > 6500))) { L.go('fight'); g.hud.message(`${this.D.ace.name.toUpperCase()} VISSZAFORDUL ELLENED!`, 'warn', 4, 'duel'); }
    // running away, or no fuel left
    const far = len(sub(e.pos, p.pos)); this.away = far > 22000 ? (this.away || 0) + dt : 0; if (this.away > 4 && this.away < 4 + dt * 1.5) g.hud.message('NE HAGYD ITT A PÁRBAJT – 25 másodperced van visszafordulni!', 'bad', 6, 'duel'); if (this.away > 29) { this.finish(false, 'fled'); return true; }
    if (this.fightT !== null && this.t - this.fightT > 14 * 60) { this.say('ace', 'I am out of fuel. We finish this another day.', 200); this.finish(false, 'timeout'); return true; }
    return false;
  }
  extra() { const D = this.D; return { duel: { id: D.id, name: D.ace.name, acc: D.ace.acc || null, left: Math.max(0, this.foe.hp / this.foe.spec.hp), honor: this.honor, time: this.fightT === null ? 0 : (this.wonT ?? this.t) - this.fightT, tricks: this.tricks || 0 } }; }
  // his name and what is left of him, at the top
  bar() {
    const g = this.g, el = this.el || (this.el = document.getElementById('frontbar')); if (!el) return; const on = !this.closed && !g.inMenu && !g.replay && !g.photo && !(g.hud.big && g.hud.big.t < 2.6); if (el.hidden === on) el.hidden = !on; if (!on) return;
    const D = this.D, hp = this.foe.alive ? Math.max(1, Math.round(this.foe.hp / this.foe.spec.hp * 100)) : 0, d = Math.round(len(sub(this.foe.pos, this.p.pos)) / 100) / 10;
    const html = `<div><b>⚔ ${D.ace.name.toUpperCase()}</b><span>${this.foe.spec.short}${this.foe.alive ? ` · <b>${this.foe.cloak ? '???' : String(d).replace('.', ',')}</b> km` : ' · lelőve'}</span></div><div class="fb"><small>ő</small><i class="${hp > 60 ? '' : hp > 27 ? 'mid' : 'low'}"><u style="width:${hp}%"></u></i><small>${hp}%</small></div>`; if (html !== this.html) { this.html = html; el.innerHTML = html; } el.classList.remove('alarm');
  }
  leave() { if (this.intro) this.intro.end(); const el = document.getElementById('frontbar'); if (el) el.hidden = true; this.g.nav.base.r = 14000; return super.leave(); }
  render() {
    if (this.quiet || !this.panel || !this.pilot) return; const D = this.D, L = this.pilot, e = this.foe, s = !e.alive ? 'Legyőzted! A pilóta kiugrott.' : L.stage === 'pass' ? 'Repülj szembe vele – <b>ne lőj</b>, amíg el nem haladtok egymás mellett' : L.stage === 'valley' ? 'A völgyek között menekül: <b>kövesd alacsonyan</b>, de vigyázz a hegyoldalra!' : !this.gates.length ? 'Sebzett és elszánt – <b>még egy jó sorozat</b>!' : 'Kerülj mögé: gépágyú 800 m-en belül, hőkövető rakéta';
    this.panel.innerHTML = `<div class="tut-head"><span>${this.m.title || 'Párbaj'}</span></div><h3>${D.ace.name}</h3><p><b>${D.move}:</b> ${D.known}. <b>Ellenszere:</b> ${D.tip}.${D.trick && D.style !== 'cobra' ? ' Szoros követésnél kobrázik is!' : ''}</p>
      <div class="tut-task ${this.over ? 'done' : ''}"><b>${this.over ? (this.result && this.result.won ? 'KÉSZ' : 'VÉGE') : 'FELADAT'}</b>${s}</div><div class="tut-foot">${D.at[2]} · nincs erősítés · radaros rakéta egyikőtöknél sincs</div>`;
  }
}
