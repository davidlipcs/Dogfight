// "Frontcsata": the war as a quick game, alone or with friends in a room.  Ten attacks on the base come one after the other -
// fighters, a drone swarm, bombers, paratroopers, the two rival aces... - and everybody defends the same base: what gets
// through takes from its strength.  In a room the host runs it, the others get the stage and the base by session.js ('st').
import { V, clamp, DEG, rng } from './util.js';
import { Aircraft } from './sim.js';
import { AIPilot } from './ai.js';
import { BANDITS, missilesFor, buildLoadout } from './specs.js';
import { BomberPilot } from './strikeai.js';
import { SwarmPilot } from './swarm.js';
import { DropPilot, Troops } from './para.js';
import { GroundForces } from './ground.js';
import { homeDefence } from './sites.js';
import { RIVALS, makeAce } from './aces.js';

// raid: [type, how many, + per friend]; f: fighters; types: which; ace: the rivals who lead it
const RU = ['su35', 'mig29', 'su35', 'mig31'], CN = ['j20', 'su35'];
export const STAGES = [
  { name: 'VADÁSZTÁMADÁS', sub: 'a légi fölényt akarják a bázis felett', f: 3, types: RU },
  { name: 'DRÓNRAJ', sub: 'lassíts, és gépágyúval lődd őket', raid: [['geran', 10, 2]], f: 0, types: RU },
  { name: 'BOMBÁZÓK', sub: 'Tu–95-ösök kísérettel: ne érjék el a bázist', raid: [['tu95', 3, 1]], f: 2, types: RU },
  { name: 'LÉGIDESZANT', sub: 'szállítógépek ejtőernyősökkel', raid: [['il76', 3, 1]], f: 2, types: RU },
  { name: 'A FEKETE KOBRA', sub: 'az orosz ász és a kísérete', f: 2, types: ['su35'], ace: ['ru'] },
  { name: 'ROBOTREPÜLŐK', sub: 'alacsonyan és nagyon gyorsan: vágj eléjük', raid: [['kh101', 7, 1]], f: 1, types: RU },
  { name: 'HELIKOPTEREK', sub: 'Ka–52-esek lopakodnak a fák felett', raid: [['ka52', 4, 1]], f: 2, types: RU },
  { name: 'KÍNAI CSAPÁS', sub: 'H–20 lopakodó bombázók és J–20-asok', raid: [['h20', 2, 1]], f: 3, types: CN },
  { name: 'MINDEN IRÁNYBÓL', sub: 'drónok, robotrepülők és vadászok egyszerre', raid: [['geran', 8, 1], ['kh101', 4, 0]], f: 2, types: RU, wide: true },
  { name: 'A VÉGSŐ ROHAM', sub: 'mindkét rivális ász és a nehézbombázók', raid: [['tu160', 3, 1]], f: 2, types: ['su57', 'su35', 'j20'], ace: ['ru', 'cn'] },
];
const HURT = { geran: 4, kh101: 8, cj20: 8, ka52: 8, il76: 13, y20: 13 }, SLOW = { geran: [62, 15500, 330], kh101: [215, 27000, 95], ka52: [72, 13000, 70] };
const MAX_JETS = 5, PAUSE = 9, HOLD = 280;

export class FrontBattle {
  constructor(g) {
    this.g = g; this.hp = 100; this.shown = 100; this.phase = 'wait'; this.t = 0; this.wait = 6; this.queue = []; this.bombs = []; this.soon = [];
    const f = g.terrain.airfield, z = g.nav.zone; this.base = V(f.x, f.y, f.elevation); this.front = Math.atan2(z.x - f.x, z.y - f.y);
    this.area = { x: f.x + Math.sin(this.front) * 10000, y: f.y + Math.cos(this.front) * 10000, r: 9000, engage: 60000 }; g.nav.zone = { ...this.area, r: 9000, label: 'A FRONT' }; g.nav.base.r = 1; this.r = rng(Math.floor(Math.random() * 1e9));
    if (!g.net.guest) { const gf = g.world.ground || (g.world.ground = new GroundForces(g.terrain, 7, { skill: 0.4 })); gf.time = g.world.time; if (!gf.sites.some((s) => s.home)) homeDefence(gf, f); }
  }
  // in s seconds of the game (not while it is paused)
  later(s, f) { this.soon.push({ s, f }); }
  get stage() { return this.g.state.wave ? STAGES[(this.g.state.wave - 1) % STAGES.length] : null; }
  get round() { return Math.floor((this.g.state.wave - 1) / STAGES.length); }
  alive() { return this.g.world.aircraft.filter((a) => a.team !== 'blue' && a.alive); }
  line() { return `FRONTCSATA${this.round > 0 ? ` · ${this.round + 1}. kör` : ''} · bázis: ${Math.max(0, Math.round(this.hp))}%`; }
  // the bar at the top: the stage, the base's strength, who is still coming and when the first one is there
  bar() {
    const g = this.g, st = g.state, el = this.el || (this.el = document.getElementById('frontbar')); if (!el) return; const on = !g.inMenu && !g.replay && !g.photo && !(g.hud.big && g.hud.big.t < 2.6);
    if (el.hidden === on) el.hidden = !on; if (!on) return;
    const s = this.stage, A = this.alive(), B = this.base; let eta = 1e9, r = 0, j = 0;
    for (const a of A) { if (!a.spec.bomber) { j++; continue; } if (a.counted) continue; r++; const d = Math.hypot(a.pos.x - B.x, a.pos.y - B.y), v = Math.max(30, Math.hypot(a.vel.x, a.vel.y)); eta = Math.min(eta, d / v); }
    const hp = Math.max(0, Math.round(this.hp)), t = !st.waveActive ? (hp <= 0 ? 'a bázis elesett – mindjárt újra' : 'készülj, mindjárt jönnek') : `${r ? `<b>${r}</b> támadó${eta < 900 ? ` · <b>${Math.floor(eta / 60)}:${String(Math.floor(eta % 60)).padStart(2, '0')}</b> a bázisig` : ''}` : ''}${r && j ? ' · ' : ''}${j ? `${j} vadász` : ''}`;
    const html = `<div><b>${s && st.wave ? `${(st.wave - 1) % STAGES.length + 1}/${STAGES.length} ${s.name}` : 'FRONTCSATA'}</b><span>${t}</span></div><div class="fb"><small>BÁZIS</small><i class="${hp > 60 ? '' : hp > 30 ? 'mid' : 'low'}"><u style="width:${hp}%"></u></i><small>${hp}%</small></div>`;
    if (html !== this.html) { this.html = html; el.innerHTML = html; } el.classList.toggle('alarm', !!r && eta < 45);
  }
  // ------------------------------------------------------------------ the host (or you alone)
  step(dt) {
    const g = this.g, st = g.state; this.t += dt; if (this.troops) this.troops.update(dt);
    for (const x of this.soon) x.s -= dt; const due = this.soon.filter((x) => x.s <= 0); this.soon = this.soon.filter((x) => x.s > 0); for (const x of due) x.f();
    if ((this.barT = (this.barT || 0) - dt) <= 0) { this.barT = 0.25; this.bar(); }
    if (g.net.guest) return;
    if (this.phase === 'wait') { this.wait -= dt; if (this.wait <= 0) this.begin(); return; }
    if (this.phase === 'fallen') { this.wait -= dt; if (this.wait <= 0) { this.hp = 100; st.wave = 0; this.phase = 'wait'; this.wait = 3; } return; }
    const A = this.alive(), jets = A.filter((a) => !a.raider).length;
    if (this.queue.length && (jets < 2 || (this.t > 60 && jets < MAX_JETS))) this.jet(this.queue.shift());
    if (this.t > HOLD) for (const a of A) { a.alive = false; g.world.aircraft = g.world.aircraft.filter((x) => x !== a); }          // (whoever is left has no fuel)
    if (!this.queue.length && !this.soon.length && !this.alive().length) this.won();
  }
  begin() {
    const g = this.g, st = g.state, n = this.players(); st.wave++; st.waveActive = true; st.spawned = 0; this.phase = 'fight'; this.t = 0; this.bombs = [];
    const s = this.stage, k = this.round; this.dir = this.front + (this.r() - 0.5) * (s.wide ? 1.4 : 0.9);
    for (const [type, num, per] of s.raid || []) this.raid(type, num + per * (n - 1) + k, s.wide && type !== 'geran' ? 0.9 : 0);
    const q = []; for (const side of s.ace || []) q.push({ ace: side }); for (let i = 0; i < s.f + (n - 1) + k; i++) q.push({ type: s.types[Math.floor(this.r() * s.types.length)] });
    this.queue = q; while (this.queue.length && this.alive().filter((a) => !a.raider).length < Math.min(MAX_JETS, 3 + n)) this.jet(this.queue.shift());
    this.say(s); g.career.best('bestWave', st.wave);
  }
  players() { const N = this.g.net; return N.active ? 1 + N.humans.size : 1; }
  say(s) {
    const g = this.g; g.hud.splash(s.name, s.sub, 2); g.sounds.play('rwr_new', 0.35);
    g.radio.say('awacs', s.raid ? `${g.radio.callsign}, Magic: raid inbound for home plate. Stop them!` : `${g.radio.callsign}, Magic: fighters inbound. Defend the base!`, 1500);
  }
  spec(type) { return BANDITS[type] || BANDITS.su35; }
  put(type, x, y, z, hdg, v, name) {
    const g = this.g, sp = this.spec(type), lim = g.terrain.half - 3000; x = clamp(x, -lim, lim); y = clamp(y, -lim, lim); z = Math.max(z, g.terrain.height(x, y) + 40);
    const ac = new Aircraft(sp, name || `${sp.short} ${++g.state.spawned}`, 'red', V(x, y, z), hdg / DEG, v, { livery: 'viper', missiles: missilesFor(sp, true), loadout: sp.bomber || sp.internal || sp.id === 'f16' ? 'default' : buildLoadout(sp, 2, 4).layout, rnd: rng(Math.floor(this.r() * 1e9)) });
    ac.fm.vel = V(Math.sin(hdg) * v, Math.cos(hdg) * v, 0); ac.specKey = type; g.world.addAircraft(ac); return ac;
  }
  jet(q) {
    const g = this.g, s = this.stage, a = this.dir + (this.r() - 0.5) * 0.5, side = q.ace, type = side ? RIVALS[side].jets[side === 'ru' && this.round ? 1 : 0] : q.type, B = this.base, d = 24000 + this.r() * 3000;
    const ac = this.put(type, B.x + Math.sin(a) * d, B.y + Math.cos(a) * d, 4500 + this.r() * 2200, a + Math.PI, 250);
    new AIPilot(ac, side ? { easy: 'normal', normal: 'hard' }[g.opts.difficulty] || 'ace' : g.opts.difficulty || 'easy', this.area);
    if (side) { const A = RIVALS[side]; makeAce(ac, A, { toughness: 1.4 }); ac.bounty = 800; g.radio.names.ace = `★ ${A.name.toUpperCase()}`; g.radio.say('ace', A.hello, 3500); }

  }
  // bombers, transports, drones: they only want the base
  raid(type, n, turn = 0) {
    const g = this.g, B = this.base, dir = this.dir + turn * (this.r() < 0.5 ? -1 : 1), u = V(Math.sin(dir), Math.cos(dir), 0), s = V(u.y, -u.x, 0), slow = SLOW[type], T = g.terrain, sp = this.spec(type), fast = sp.bomber ? Math.min(250, 300 * (sp.mach || 0.75) * 0.92) : 230;
    const spots = [[205, 430], [0, 300], [240, 60], [0, -500], [300, 250], [120, -100]];
    for (let i = 0; i < n; i++) {
      const o = (i - (n - 1) / 2) * (type === 'geran' ? 330 : type === 'ka52' ? 420 : 620), back = (i % 3) * 450, d = (slow ? slow[1] : sp.transport ? 22000 : 31000) + back, [tx, ty] = spots[i % spots.length], t = V(B.x + tx, B.y + ty, B.z + 2);
      const x = B.x + u.x * d + s.x * o, y = B.y + u.y * d + s.y * o, alt = slow ? slow[2] : sp.transport ? B.z + 1400 : 5600, v = slow ? slow[0] : fast;
      const ac = this.put(type, x, y, slow ? Math.max(0, T.height(x, y)) + alt : alt, dir + Math.PI, v); ac.raider = true; this.bombs.push(ac);
      if (slow) { ac.flares = ac.chaff = 0; new SwarmPilot(ac, { target: t, agl: alt * (0.85 + this.r() * 0.4), speed: v * (0.95 + this.r() * 0.1), wobble: 0.25 + this.r() * 0.3, onHit: (a) => this.through(a, true) }); continue; }
      const lim = T.half - 3500, exit = V(clamp(B.x + u.x * 60000 + s.x * 30000, -lim, lim), clamp(B.y + u.y * 60000 + s.y * 30000, -lim, lim), 0), P = sp.transport ? DropPilot : BomberPilot;
      new P(ac, { target: t, alt, exit, skill: { easy: 0.15, normal: 0.4, hard: 0.65, ace: 0.85 }[g.opts.difficulty] ?? 0.3, spread: 70, onDrop: (a, why) => (why === 'drop' ? this.through(a, false) : null), onGone: (a) => this.gone(a), onJump: (p, vel) => { if (!this.troops) this.troops = new Troops(g.view.scene, T); this.troops.jump(p, vel); } });
    }
  }
  gone(a) { const w = this.g.world; w.aircraft = w.aircraft.filter((x) => x !== a); a.alive = false; a.crashed = true; }
  through(a, hit) {
    if (a.counted || !a.alive) return; a.counted = true; const d = HURT[a.specKey] || 15; if (hit) this.gone(a);
    // a bomber's bombs need a while to fall
    if (hit) this.damage(d); else this.later(a.spec.transport ? 6 : 24, () => this.damage(d));
    if (!hit) this.g.hud.message(a.spec.transport ? 'EJTŐERNYŐSÖK UGRANAK A BÁZISRA!' : 'EGY BOMBÁZÓ LEDOBTA A BOMBÁIT!', 'bad', 4, 'front');
    // it flies home, no longer a target of the stage
    if (!hit) this.later(22, () => { if (a.alive) this.gone(a); });
  }
  damage(d) {
    if (this.phase === 'fallen') return; this.hp = Math.max(0, this.hp - d); this.boom(); this.g.state.streak = 0;
    if (this.hp <= 0) this.fall(); else this.g.hud.message(`TALÁLAT A BÁZISON! –${d}% · maradt ${Math.round(this.hp)}%`, 'bad', 4, 'front');
  }
  boom() { const B = this.base, w = this.g.world, x = B.x + 60 + Math.random() * 260, y = B.y - 200 + Math.random() * 600; w.emit('explosion', { pos: V(x, y, this.g.terrain.height(x, y)), size: 2.6, ground: true, kind: 'strike' }); }
  won() {
    const g = this.g, st = g.state, last = st.wave % STAGES.length === 0, bonus = 100 * st.wave; st.waveActive = false; this.phase = 'wait'; this.wait = last ? 16 : PAUSE; this.hp = Math.min(100, this.hp + 10); this.reward(bonus, last);
  }
  reward(bonus, last) {
    const g = this.g; g.addScore(bonus); g.stats.waves++; g.hud.popup(`+${bonus} HULLÁM`, 'rgba(255,200,64,0.95)');
    if (last) { g.research.add(300); g.hud.splash('A FRONT KITARTOTT!', 'mind a tíz támadást visszavertétek · +300 KP', 3); g.sounds.play('medal', 0.8); g.radio.say('awacs', 'All flights, Magic: the attack is broken. Home plate is standing. Outstanding work!', 800); }
    else { g.hud.message('TÁMADÁS VISSZAVERVE – a bázist közben javítják (+10%)', 'good', 5, 'front'); g.radio.say('awacs', `${g.radio.callsign}, Magic, picture clean.`, 1500); }
    g.career.best('bestScore', g.state.score); g.career.save();
  }
  fall() {
    const g = this.g; this.phase = 'fallen'; this.wait = 11; this.queue = []; this.soon = []; for (const a of this.alive()) { a.alive = false; } g.world.aircraft = g.world.aircraft.filter((a) => a.team === 'blue'); g.state.waveActive = false; this.lost();
  }
  lost() { const g = this.g, n = g.state.wave; g.hud.splash('A BÁZIS ELESETT', `${n > 1 ? `${n - 1} támadást vertetek vissza` : 'legyetek gyorsabbak'} · mindjárt újra`, 2.4); g.radio.say('awacs', 'All flights, Magic: home plate is gone. Regroup, we will try again.', 600); }
  // ------------------------------------------------------------------ a guest: what the host tells
  state() { return { wave: this.g.state.wave, active: !!this.g.state.waveActive, b: Math.round(this.hp), f: this.phase === 'fallen' ? 1 : 0 }; }
  fromHost(m) {
    const st = this.g.state, was = st.wave, on = st.waveActive; if (typeof m.b === 'number' && m.b >= 0 && m.b <= 100) { if (m.b < this.hp - 0.5) { this.boom(); if (m.b > 0) this.g.hud.message(`TALÁLAT A BÁZISON! · maradt ${m.b}%`, 'bad', 4, 'front'); } this.hp = m.b; }
    st.wave = m.wave; st.waveActive = !!m.active; if (m.f && !this.down) { this.down = true; st.wave = was; this.lost(); st.wave = m.wave; } else if (!m.f) this.down = false;
    if (st.waveActive && (m.wave !== was || !on) && this.stage) this.say(this.stage);
    if (on && !st.waveActive && !m.f && m.wave > 0) this.reward(100 * m.wave, m.wave % STAGES.length === 0);
  }
  dispose() { const el = document.getElementById('frontbar'); if (el) el.hidden = true; if (this.troops) { this.troops.dispose(); this.troops = null; } this.g.nav.base.r = 14000; }
}
