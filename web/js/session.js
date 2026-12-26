// Playing together - the match side (the messages travel through net.js).  Every player is the authority of their
// own jet; the others see it as a "ghost" aircraft that follows its packets (NetPilot).  Ported from the Roblox
// room (roblox/src/shared/game/Net.luau):
//   * co-op waves: the room's host runs the enemy AI and sends its state 10 times a second, the others see the
//     enemies as ghosts and shoot at them,
//   * guns: the shooter's machine finds the hit and tells the victim's machine the damage ("dmg"); missiles: the
//     launch is sent ("launch") and every machine flies its own copy of the missile, but only the copy on the
//     victim's machine hurts it (flares and turns count where the jet really flies),
//   * a death is announced by the machine that owns the jet ("kill"),
//   * team fight (pvp): two teams of friends; on every machine the own team is "blue" and the other "red", the
//     host keeps the score,
//   * races and free flight: only the ghosts and the race progress ("prog").
import { V, copy } from './util.js';
import { AIRCRAFT, BANDITS, TRAINERS, IR, missilesFor, WEAPON_CLASS } from './specs.js';
import { Aircraft } from './sim.js';
import { Missile, STT, SEARCH, BELTS } from './weapons.js';
import { isGun } from './career.js';
import { room, NetPilot, snapshot } from './net.js';
import { paintSkin } from './paint.js';

// the matches a room plays together, and how far apart the jets start side by side (m)
export const NET_SCENS = new Set(['waves', 'front', 'pvp', 'race', 'canyon', 'tube', 'free']);
export const NET_SIDE = { race: 40, canyon: 25, tube: 35, free: 90, waves: 120, front: 120 };
const DRONE = /^(geran|kh101|cj20)$/;             // (no air victories)
const MAX_GUN_DAMAGE = 40;                       // the most one packet may hurt a jet

// what comes from the other machines is not trusted: a malformed or absurd packet is dropped
const isNum = (x, lo, hi) => typeof x === 'number' && x === x && x >= lo && x <= hi;
const isVec = (v, n, lim) => Array.isArray(v) && v.length === n && v.every((x) => isNum(x, -lim, lim));
const validSnap = (m) => !!m && isVec(m.p, 3, 2e5) && isVec(m.v, 3, 3000) && isVec(m.q, 4, 2) && isVec(m.c, 3, 2) && isNum(m.e, 0, 2) && isNum(m.hp, -1e4, 1e4);
const r1 = (v) => [Math.round(v.x * 10) / 10, Math.round(v.y * 10) / 10, Math.round(v.z * 10) / 10];
const r3 = (v) => [Math.round(v.x * 1000) / 1000, Math.round(v.y * 1000) / 1000, Math.round(v.z * 1000) / 1000];
const now = () => performance.now() / 1000;
// a gun round (not a missile of any nation - R-73, MICA... -, not a crash)
const gunHit = (w) => typeof w === 'string' && isGun(w) && !WEAPON_CLASS[w];

export class NetSession {
  constructor(game) {
    this.game = game; this.reset(); this.known = new Map();
    room.on('s', (m, f) => this.onSnap(m, f));
    room.on('en', (m, f) => this.onEnemies(m, f));
    room.on('st', (m, f) => this.onState(m, f));
    room.on('launch', (m, f) => this.onLaunch(m, f));
    room.on('dmg', (m, f) => this.onDamage(m, f));
    room.on('kill', (m, f) => this.onKill(m, f));
    room.on('gd', (m, f) => { const F = this.game.front; if (m && this.active && F && F.ground && !F.over) F.ground.told(m, f); });          // (a strike flown together: roomstrike.js)
    room.on('prog', (m, f) => { if (m && isNum(m.n, 0, 1e4) && isNum(m.total, 0, 1e4)) { this.prog.set(f, m); this.game.versus(); } });
    room.on('closed', () => { this.clear(); this.game.hud.message('A szoba bezárult (a nyitója kilépett) – egyedül repülsz tovább', 'warn', 5, 'net'); });
  }
  // a new match (a new world): the ghosts are made again from the packets
  reset() {
    this.humans = new Map(); this.enemies = new Map(); this.local = new Map(); this.nextEnemy = 1;
    this.t = { snap: 0, en: 0, st: 0 }; this.seq = 0; this.enSeq = 0; this.prog = new Map(); this.score = [0, 0];
    this.board = new Map();                        // the room's table: player id -> { k: kills, d: deaths } (every machine counts what it sees)
  }
  get world() { return this.game.world; }
  // this match is played together with the room
  get active() {
    const g = this.game, o = g.opts || {};
    return room.open && NET_SCENS.has(g.scenario) && !o.tutorial && !o.benchmark && !o.activity && !o.lobby;
  }
  get host() { return room.role === 'host'; }
  get coop() { return this.game.scenario === 'waves' || this.game.scenario === 'front'; }
  get pvp() { return this.game.scenario === 'pvp'; }
  get guest() { return this.active && this.coop && !this.host; }       // co-op guest: the enemies come from the host
  myTeam() { const me = room.me; return me ? me.tm : 0; }
  sideOf(mem) { return this.pvp && mem && mem.tm !== this.myTeam() ? 'red' : 'blue'; }
  // the host's own AI jets: they get ids when a message has to name them
  isMyAI(ac) { return this.host && this.coop && ac && !ac.ghost && !ac.isPlayer && ac.team !== 'blue'; }
  idOf(ac) {
    if (!ac) return null;
    if (ac === this.game.player) return room.myId;
    if (ac.netId) return ac.netId;
    if (this.isMyAI(ac)) { const id = 'e' + this.nextEnemy++; ac.netId = id; this.local.set(id, ac); return id; }
    return null;
  }
  byId(id) {
    if (typeof id !== 'string') return null;
    if (id === room.myId) return this.game.player;
    return this.humans.get(id) || this.enemies.get(id) || this.local.get(id) || null;
  }
  ghosts() { return [...this.humans.values(), ...this.enemies.values()]; }

  // ------------------------------------------------------------------ ghosts
  // paint: a friend's own paint scheme (paint.js, already checked by net.js), or null
  makeGhost(id, key, name, team, human, paint = null) {
    const spec = human ? AIRCRAFT[key] || TRAINERS[key] || AIRCRAFT.f16 : BANDITS[key];
    if (!spec) return null;
    const g = new Aircraft(spec, name, team, V(0, 0, -5000), 0, 0, { livery: 'viper', missiles: missilesFor(spec, !human), skin: human && paint ? paintSkin(paint) : null });
    g.paintKey = JSON.stringify(paint);
    new NetPilot(g);
    g.netId = id; g.human = human; g.specKey = key; g.lastSeen = now();
    if (human) g.tag = name.toUpperCase().slice(0, 14);
    g.gun.spec = { ...g.gun.spec, damage: 0 };     // its tracers are for the eye: the shooter's machine counts the hits
    g.takeDamage = (amount, source, weapon, _w, at) => this.ghostHit(g, amount, source, weapon, at);
    g.kill = () => {}; g.crash = () => {};
    this.world.addAircraft(g);
    return g;
  }
  drop(g) {
    g.alive = false; g.crashed = true; g.deathTime = this.world.time - 100;
    this.world.aircraft = this.world.aircraft.filter((a) => a !== g);
  }
  clear() {
    for (const g of this.ghosts()) this.drop(g);
    this.humans.clear(); this.enemies.clear(); this.board.clear();
  }
  // a packet applied to the ghost (the death itself comes with the "kill" message, which names the killer)
  applyState(g, m) {
    if (!g.pilot.receive(m)) return;
    g.lastSeen = now();
    g.hp = m.hp; g.burning = !!m.bn || !g.alive;
    g.dm.fromNet(m);                                                         // its damaged parts (for the eye)
    g.gunOn = !!m.gn && m.al === 1;
    g.gun.belt = BELTS[m.bt] || BELTS.mixed;
    const lk = typeof m.lk === 'string' ? this.byId(m.lk) : null;           // its radar lock (the RWR hears it)
    g.radar.mode = lk ? STT : SEARCH; g.radar.locked = lk;
    if (m.cr === 1 && !g.crashed) {
      g.crashed = true; g.alive = false; g.burning = true; g.fm.vel.set(0, 0, 0);
      g.deathTime = g.deathTime ?? this.world.time;
      this.world.emit('explosion', { pos: copy(g.pos), size: 2.5, ground: true, kind: 'crash' });
    }
  }
  ghostDies(g, killer, weapon, cause = null) {
    if (g.killSeen) return;
    g.deathCause = cause;
    g.killSeen = true;
    if (killer === this.game.player && g.team === killer.team) killer = null;          // a team mate: no credit for that
    if (g.alive) g.deathTime = this.world.time;
    g.alive = false; g.burning = true; g.hp = 0; g.gunOn = false;
    this.world.emit('kill', { victim: g, killer, weapon, cause });
  }
  // a ghost hit here: a gun hit by this machine's jet (or, on the host, by its AI) is told to the jet's owner;
  // missiles hurt nothing here, the copy on the owner's machine does
  ghostHit(g, amount, source, weapon, at = null) {
    if (!gunHit(weapon) || !g.alive || !source || !this.active) return;
    const k = source === this.game.player ? room.myId : this.isMyAI(source) && g.human ? this.idOf(source) : null;
    if (!k) return;
    const msg = { t: 'dmg', dst: g.human ? g.netId : 'p0', to: g.netId, a: Math.min(amount, MAX_GUN_DAMAGE), w: weapon, k };
    if (at) msg.lp = [Math.round(at.x * 100) / 100, Math.round(at.y * 100) / 100, Math.round(at.z * 100) / 100];    // where it struck (damage.js)
    room.send(msg);
  }

  // ------------------------------------------------------------------ incoming
  onSnap(m, from) {
    if (!this.active || !validSnap(m) || from === room.myId) return;
    const mem = room.members.get(from);
    if (!mem) return;
    let g = this.humans.get(from);
    // a new jet type, a wreck that was cleared away or a player back after respawning: a fresh ghost
    if (g && (g.specKey !== mem.a || g.paintKey !== JSON.stringify(mem.p || null) || !this.world.aircraft.includes(g) || (m.al === 1 && !g.alive))) { this.drop(g); this.humans.delete(from); g = null; }
    if (!g) {
      if (m.al !== 1) return;
      g = this.makeGhost(from, mem.a, mem.n, this.sideOf(mem), true, mem.p || null);
      if (!g) return;
      this.humans.set(from, g);
    }
    g.team = this.sideOf(mem); g.name = mem.n;
    this.applyState(g, m);
  }
  onEnemies(m, from) {
    if (!this.guest || from !== 'p0' || !m || !Array.isArray(m.list) || m.list.length > 40) return;
    const n = ++this.enSeq;
    for (const e of m.list) {
      if (!validSnap(e) || typeof e.id !== 'string' || e.id[0] !== 'e' || typeof e.a !== 'string') continue;
      let g = this.enemies.get(e.id);
      if (g && !this.world.aircraft.includes(g)) { this.enemies.delete(e.id); g = null; }
      if (!g) {
        if (e.cr === 1) continue;
        g = this.makeGhost(e.id, e.a, typeof e.nm === 'string' ? e.nm.slice(0, 40) : 'Bandita', 'red', false);
        if (!g) continue;
        if (e.al !== 1) { g.alive = false; g.burning = true; g.killSeen = true; g.deathTime = this.world.time; }
        this.enemies.set(e.id, g);
      }
      e.n = n;
      this.applyState(g, e);
    }
  }
  onState(m, from) {
    if (!this.active || this.host || from !== 'p0' || !m) return;
    const g = this.game, st = g.state;
    if (g.front) { if (isNum(m.wave, 0, 1e4)) g.front.fromHost(m); return; }          // (front.js: the stage and the base's strength)
    if (this.coop && isNum(m.wave, 0, 1e4)) {
      const was = st.waveActive, wave = m.wave;
      st.wave = wave; st.waveActive = !!m.active;
      if (!was && st.waveActive) g.hud.message(`${wave}. HULLÁM - a szoba közösen harcol`, 'warn', 4, 'netwave');
      if (was && !st.waveActive && wave > 0) {
        const bonus = 100 * wave;
        g.addScore(bonus); g.hud.popup(`+${bonus} HULLÁM`, 'rgba(255,200,64,0.95)');
        g.hud.message('HULLÁM TELJESÍTVE - a következő pár másodperc múlva jön', 'good', 4, 'netwave');
      }
    }
    if (this.pvp && Array.isArray(m.sc) && m.sc.length === 2 && m.sc.every((x) => isNum(x, 0, 1e5))) this.score = [m.sc[0], m.sc[1]];
  }
  onLaunch(m, from) {
    if (!this.active || !m || typeof m.s !== 'string' || typeof m.k !== 'string' || !isVec(m.p, 3, 2e5) || !isVec(m.v, 3, 3000) || !isVec(m.d, 3, 2)) return;
    const shooter = this.byId(m.s);
    if (!shooter || !shooter.ghost || !shooter.alive) return;              // only the ghosts' launches are copied
    if (shooter.human ? m.s !== from : from !== 'p0') return;             // nobody launches for somebody else
    const spec = shooter.missileSpec(m.k);
    if (!spec) return;
    const target = this.byId(m.tg);
    const mis = new Missile(spec, shooter, V(m.p[0], m.p[1], m.p[2]), V(m.v[0], m.v[1], m.v[2]), V(m.d[0], m.d[1], m.d[2]), this.world.rnd, target, null);
    mis.replicated = true;
    this.world.addMissile(mis);
  }
  onDamage(m, from) {
    if (!this.active || !m || typeof m.to !== 'string' || !isNum(m.a, 0, MAX_GUN_DAMAGE) || !gunHit(m.w)) return;
    const victim = m.to === room.myId ? this.game.player : this.host ? this.local.get(m.to) : null;
    if (!victim || !victim.alive || victim.ghost) return;
    let source = this.humans.get(from) || null;
    if (typeof m.k === 'string' && m.k[0] === 'e' && from === 'p0') source = this.enemies.get(m.k) || source;    // the host speaks for its AI
    if (source && source.team === victim.team) return;                    // no friendly fire with the gun
    const at = isVec(m.lp, 3, 60) ? V(m.lp[0], m.lp[1], m.lp[2]) : null;
    victim.takeDamage(m.a, source, m.w.slice(0, 24), this.world, at);
  }
  onKill(m, from) {
    if (!this.active || !m || typeof m.v !== 'string') return;
    const victim = this.byId(m.v), killer = this.byId(m.k);
    // only the jet's own machine (the host for its AI) may say it died
    const cause = ['pilot', 'wing', 'tail', 'fire'].includes(m.c) ? m.c : null;
    if (victim && victim.ghost && (victim.human ? m.v === from : from === 'p0')) this.ghostDies(victim, killer, typeof m.w === 'string' ? m.w.slice(0, 24) : 'crash', cause);
    if (m.v === from && typeof m.k !== 'object') this.bump(m.v, typeof m.k === 'string' ? m.k : null);     // (only the victim's own machine speaks for it)
    else if (this.coop && from === 'p0' && victim && !victim.human && victim !== this.game.player && !DRONE.test(victim.specKey) && typeof m.k === 'string') this.bump(m.v, m.k);          // (together against the enemy: his jets count)
    if (this.pvp && this.host && m.v === from) this.tally(m.v, m.k);
  }
  // the table: a death of a player, and who shot whom down (the enemy's jets count when the room fights together)
  bump(victimId, killerId) {
    const isH = (id) => typeof id === 'string' && (id === room.myId || room.members.has(id)); if (isH(victimId)) this.boardAt = performance.now();
    const row = (id) => { let r = this.board.get(id); if (!r) this.board.set(id, r = { k: 0, d: 0 }); return r; };
    if (isH(victimId)) row(victimId).d++;
    if (isH(killerId) && killerId !== victimId) row(killerId).k++;
  }
  // the rows of the table, the best first (kills, then fewer deaths); the first three carry a medal
  rows() {
    const me = room.myId, list = [];
    const add = (id, name, tm) => { const r = this.board.get(id) || { k: 0, d: 0 }; list.push({ id, name, k: r.k, d: r.d, me: id === me, tm }); };
    add(me, (room.members.get(me) || {}).n || 'Te', (room.members.get(me) || {}).tm);
    for (const m of room.members.values()) if (m.id !== me) add(m.id, m.n, m.tm);
    return list.sort((a, b) => b.k - a.k || a.d - b.d);
  }
  // team fight: a kill of the other team scores for the killer's team (the host counts, the others are told)
  tally(victimId, killerId) {
    const v = room.members.get(victimId), k = room.members.get(killerId);
    if (v && k && v.tm !== k.tm) { this.score[k.tm]++; this.t.st = 0; }
  }

  // ------------------------------------------------------------------ the world's events here
  onEvent(kind, d) {
    if (!this.active) return;
    const p = this.game.player;
    if (kind === 'launch') {
      const m = d.missile, s = m.shooter;
      if (m.ag || m.replicated || !s || s.ghost || !(s === p || this.isMyAI(s))) return;      // (bombs and rockets stay local)
      const sid = this.idOf(s), tg = m.guidedTarget || m.intended;
      if (!sid) return;
      const key = Object.keys(s.missiles || {}).find((k) => s.missiles[k] === m.spec) || (m.spec.guidance === IR ? 'AIM-9M' : 'AIM-120A');
      room.send({ t: 'launch', s: sid, k: key, p: r1(m.pos), v: r1(m.vel), d: r3(m.dir), tg: tg ? this.idOf(tg) : null });
    } else if (kind === 'kill') {
      const v = d.victim, k = d.killer;
      if (v !== p && !this.isMyAI(v)) return;
      const vid = this.idOf(v), kid = k ? this.idOf(k) : null;
      room.send({ t: 'kill', v: vid, k: kid, w: d.weapon, c: d.cause || null });
      if (v === p || (this.coop && kid && !DRONE.test(v.specKey))) this.bump(vid, kid);
      if (this.pvp && this.host) this.tally(vid, kid);
    }
  }

  // ------------------------------------------------------------------ every frame
  step(dt) {
    if (!this.active) { if (this.humans.size || this.enemies.size) this.clear(); return; }
    const g = this.game, p = g.player, T = this.t;
    for (const k in T) T[k] -= dt;
    this.members(g);
    // my jet: 15 packets a second while it flies or falls, 2 while it lies wrecked
    if (p && T.snap <= 0) {
      T.snap = p.crashed ? 0.5 : 1 / 15;
      const lk = p.alive && p.radar.mode === STT && p.radar.locked ? this.idOf(p.radar.locked) : null;
      room.sendFast(snapshot(p, ++this.seq, lk));
    }
    if (this.host && this.coop) {
      if (T.en <= 0) {
        T.en = 0.1;
        const list = [];
        for (const a of this.world.aircraft) {
          if (!this.isMyAI(a) || (a.crashed && !a.alive && this.world.time - a.deathTime > 1)) continue;
          const lk = a.alive && a.radar.mode === STT && a.radar.locked ? this.idOf(a.radar.locked) : null;
          const s = snapshot(a, 0, lk);
          s.id = this.idOf(a); s.a = a.specKey || 'f16'; s.nm = a.name; delete s.t; delete s.n;
          list.push(s);
        }
        room.sendFast({ t: 'en', list });
      }
      if (T.st <= 0) { T.st = 1; room.send({ t: 'st', wave: g.state.wave, active: !!g.state.waveActive, ...(g.front ? g.front.state() : null) }); }
    }
    if (this.host && this.pvp && T.st <= 0) { T.st = 1; room.send({ t: 'st', sc: this.score }); }
    // the ghosts: falling wrecks keep following their packets, firing guns show tracers
    const t = now();
    for (const gh of this.ghosts()) {
      if (!gh.alive && !gh.crashed) gh.pilot.fly(dt);
      if (gh.gunOn && gh.alive) { gh.gun.ammo = 500; gh.gun.update(dt, gh, true, this.world); } else gh.gun.firing = false;
    }
    // quiet ones are taken away (a player who left, an enemy the host no longer sends)
    for (const [id, gh] of this.humans) if (t - gh.lastSeen > 6) { this.drop(gh); this.humans.delete(id); }
    for (const [id, gh] of this.enemies) if (t - gh.lastSeen > 1.5) { this.drop(gh); this.enemies.delete(id); }
  }
  // who came and who went (the roster comes from the host)
  members(g) {
    const t = now(), seen = new Set();
    for (const m of room.members.values()) {
      if (m.id === room.myId) continue;
      seen.add(m.id);
      const k = this.known.get(m.id);
      if (!k) this.known.set(m.id, { at: t, told: false, n: m.n });
      else {
        k.n = m.n;
        if (!k.told && t - k.at > 1.2) { k.told = true; g.hud.message(`${m.n} beszállt a szobába`, 'good', 3, 'netjoin'); }
      }
    }
    for (const [id, k] of this.known) {
      if (seen.has(id)) continue;
      this.known.delete(id);
      if (k.told) g.hud.message(`${k.n} kilépett a szobából`, 'warn', 3, 'netjoin');
      const gh = this.humans.get(id);
      if (gh) { this.drop(gh); this.humans.delete(id); }
      this.prog.delete(id);
    }
  }
}
