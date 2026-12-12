// Replay (stage 2 of docs/TERV_WAR_THUNDER.md).
// Recording: 15 times a second every jet's and missile's state goes into small Float32Arrays, and the world's
// events (hits, kills, explosions, launches, flares, damage) are kept as they happen; the last 10 minutes stay.
// Playback: nothing is simulated. The jets are puppets - real Aircraft objects, so the renderer draws them
// with everything it knows (surfaces, gear, flames, damage) - set from the recording and interpolated; the
// events go to the renderer and the sounds again; tracers, flares and chaff are thrown again from the record.
import { THREE, V, G, add, mul, xform } from './util.js';
import { Aircraft } from './sim.js';
import { Flare, Chaff } from './weapons.js';
import { AIRCRAFT, BANDITS, MISSILES, BANDIT_MISSILES } from './specs.js';

const HZ = 15, KEEP = 600;
// one jet in one frame: [id, pos 3, quat 4, vel 3, pitch, roll, yaw, engine, throttle, gear, alpha, flaps,
// flags, bay, hp, mach, loaded stations (bits)]
const AK = 24;
const F_ALIVE = 1, F_CRASHED = 2, F_EJECTED = 4, F_GROUND = 8, F_BURNING = 16, F_FIRING = 32, F_AIRBRAKE = 64;
// one missile: [id, pos 3, dir 3, vel 3, burning]
const MK = 11;
const arr = (v) => [v.x, v.y, v.z];

export class Recorder {
  constructor() { this.reset(); }
  reset() {
    this.frames = []; this.events = []; this.acs = []; this.ids = new Map(); this.mis = new Map();
    this.next = -1; this.paused = false;
  }
  get length() { return this.frames.length < 2 ? 0 : this.frames[this.frames.length - 1].t - this.frames[0].t; }
  get start() { return this.frames.length ? this.frames[0].t : 0; }
  get end() { return this.frames.length ? this.frames[this.frames.length - 1].t : 0; }
  idOf(ac) {
    let i = this.ids.get(ac);
    if (i === undefined) {
      i = this.acs.length; this.ids.set(ac, i);
      this.acs.push({ ac, spec: ac.spec, name: ac.name, team: ac.team, isPlayer: ac.isPlayer, livery: ac.livery, skin: ac.skin,
        outfit: ac.outfit, tracerColor: ac.tracerColor, loadout: ac.loadout, missiles: ac.missiles, belt: ac.gun && ac.gun.belt, dmv: -1 });
    }
    return i;
  }
  sample(world) {
    if (this.paused) return;
    const t = world.time;
    if (t < this.next) return;
    this.next = t + 1 / HZ;
    const list = world.aircraft, a = new Float32Array(list.length * AK);
    list.forEach((ac, k) => {
      const o = k * AK, fm = ac.fm, c = ac.controls, q = ac.quat, id = this.idOf(ac), info = this.acs[id];
      a[o] = id; a[o + 1] = ac.pos.x; a[o + 2] = ac.pos.y; a[o + 3] = ac.pos.z;
      a[o + 4] = q.x; a[o + 5] = q.y; a[o + 6] = q.z; a[o + 7] = q.w;
      a[o + 8] = fm.vel.x; a[o + 9] = fm.vel.y; a[o + 10] = fm.vel.z;
      a[o + 11] = c.pitch; a[o + 12] = c.roll; a[o + 13] = c.yaw; a[o + 14] = fm.engine; a[o + 15] = c.throttle;
      a[o + 16] = fm.gearPos ?? 1; a[o + 17] = fm.alpha; a[o + 18] = fm.flaps || 0;
      a[o + 19] = (ac.alive ? F_ALIVE : 0) | (ac.crashed ? F_CRASHED : 0) | (ac.ejected ? F_EJECTED : 0) | (fm.onGround ? F_GROUND : 0) |
        (ac.burning ? F_BURNING : 0) | (ac.gun && ac.gun.firing ? F_FIRING : 0) | (c.airbrake ? F_AIRBRAKE : 0);
      a[o + 20] = ac.spec.bays ? ac.bayOpenAny : 0; a[o + 21] = ac.hp; a[o + 22] = fm.mach;
      let bits = 0;
      ac.stations.forEach((s, i) => { if (s.loaded && i < 24) bits |= 1 << i; });
      a[o + 23] = bits;
      // the damage state: whenever it changes (damage.js toNet: a few characters)
      if (ac.dm && ac.dm.version !== info.dmv) { info.dmv = ac.dm.version; this.events.push({ t, k: 'dm', id, net: ac.dm.toNet() }); }
    });
    const ms = world.missiles, m = new Float32Array(ms.length * MK);
    ms.forEach((mi, k) => {
      const o = k * MK;
      if (!this.mis.has(mi.id)) this.mis.set(mi.id, { spec: mi.spec, shooter: mi.shooter && mi.shooter.fm ? this.idOf(mi.shooter) : -1 });
      m[o] = mi.id; m[o + 1] = mi.pos.x; m[o + 2] = mi.pos.y; m[o + 3] = mi.pos.z;
      m[o + 4] = mi.dir.x; m[o + 5] = mi.dir.y; m[o + 6] = mi.dir.z;
      m[o + 7] = mi.vel.x; m[o + 8] = mi.vel.y; m[o + 9] = mi.vel.z; m[o + 10] = mi.burning ? 1 : 0;
    });
    this.frames.push({ t, a, m });
    // keep the last KEEP seconds (cut in 30-second steps; the damage state at the cut is kept)
    if (t - this.frames[0].t > KEEP + 30) this.trim(t - KEEP);
  }
  trim(from) {
    const k = this.frames.findIndex((f) => f.t >= from);
    if (k <= 0) return;
    this.frames.splice(0, k);
    const t0 = this.frames[0].t, last = new Map(), keep = [];
    for (const e of this.events) {
      if (e.t >= t0) keep.push(e);
      else if (e.k === 'dm') last.set(e.id, { ...e, t: t0 });
    }
    this.events = [...last.values(), ...keep];
  }
  // a world event, with its objects turned into ids and its vectors into plain numbers
  event(kind, d, world) {
    if (this.paused || !this.frames.length) return;
    const t = world.time, id = (ac) => (ac && ac.fm ? this.idOf(ac) : -1);
    let e = null;
    if (kind === 'explosion') e = { pos: arr(d.pos), size: d.size, ground: d.ground, kind: d.kind };
    else if (kind === 'kill') e = { victim: id(d.victim), killer: id(d.killer), weapon: d.weapon, cause: d.cause };
    else if (kind === 'hit') e = { target: id(d.target), shooter: id(d.shooter), pos: d.pos ? arr(d.pos) : null, at: d.at ? arr(d.at) : null,
      dir: d.dir ? arr(d.dir) : null, frag: !!d.frag, missile: !!d.missile };
    else if (kind === 'impact') e = { pos: arr(d.pos) };
    else if (kind === 'launch' && d.missile) e = { missile: d.missile.id, shooter: id(d.shooter), pos: arr(d.missile.pos), vel: arr(d.missile.vel) };
    else if (kind === 'flare' && d.flare) e = { pos: arr(d.flare.pos), vel: arr(d.flare.vel), life: d.flare.life, peak: d.flare.peak };
    else if (kind === 'chaff' && d.chaff) e = { pos: arr(d.chaff.pos), vel: arr(d.chaff.vel), life: d.chaff.life };
    if (e) { e.t = t; e.k = kind; this.events.push(e); }
  }
}

// ------------------------------------------------------------------ the replay as a file (.dfreplay)
// For sending a flight to a friend: a small JSON header (the jets, missiles, events) and the frames' Float32
// data in one gzip. Specs go by name (they are code, not data); the same game version opens it.
const FILE_MAGIC = 'DFREPLAY1';
const nameOf = (table, obj) => { for (const k in table) if (table[k] === obj) return k; return null; };
const plain = (o) => { try { return JSON.parse(JSON.stringify(o)); } catch (e) { return undefined; } };
const specKey = (sp) => { let k = nameOf(AIRCRAFT, sp); if (k) return 'a:' + k; k = nameOf(BANDITS, sp); return k ? 'b:' + k : 'a:f16'; };
const specOf = (key) => { const [t, k] = String(key).split(':'); return (t === 'b' ? BANDITS[k] : AIRCRAFT[k]) || AIRCRAFT.f16; };
const missKey = (tbl) => (tbl === BANDIT_MISSILES ? 'b' : 'p');
const missTable = (k) => (k === 'b' ? BANDIT_MISSILES : MISSILES);
const misSpecKey = (sp) => { let k = nameOf(MISSILES, sp); if (k) return 'p:' + k; k = nameOf(BANDIT_MISSILES, sp); return k ? 'b:' + k : null; };

const gz = async (bytes, mode) => {
  const s = new Blob([bytes]).stream().pipeThrough(mode === 'c' ? new CompressionStream('gzip') : new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(s).arrayBuffer());
};
export const replayFileOk = () => typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';

export async function packReplay(rec) {
  const head = {
    m: FILE_MAGIC,
    acs: rec.acs.map((a) => ({ spec: specKey(a.spec), name: a.name, team: a.team, isPlayer: !!a.isPlayer, livery: plain(a.livery), skin: plain(a.skin),
      outfit: plain(a.outfit), tracerColor: a.tracerColor, loadout: plain(a.loadout), missiles: missKey(a.missiles), belt: plain(a.belt) })),
    mis: [...rec.mis].map(([id, m]) => [id, { spec: misSpecKey(m.spec) || m.spec.name, shooter: m.shooter }]),
    events: rec.events,
    frames: rec.frames.map((f) => [f.t, f.a.length, f.m.length]),
  };
  const hb = new TextEncoder().encode(JSON.stringify(head));
  let n = 0; for (const f of rec.frames) n += f.a.length + f.m.length;
  const buf = new ArrayBuffer(4 + hb.length + (4 - ((4 + hb.length) % 4)) % 4 + n * 4);
  const dv = new DataView(buf); dv.setUint32(0, hb.length, true);
  new Uint8Array(buf, 4, hb.length).set(hb);
  const off = 4 + hb.length + (4 - ((4 + hb.length) % 4)) % 4, fl = new Float32Array(buf, off, n);
  let o = 0; for (const f of rec.frames) { fl.set(f.a, o); o += f.a.length; fl.set(f.m, o); o += f.m.length; }
  return new Blob([await gz(new Uint8Array(buf), 'c')], { type: 'application/octet-stream' });
}

export async function unpackReplay(blob) {
  const bytes = await gz(new Uint8Array(await blob.arrayBuffer()), 'd');
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), hl = dv.getUint32(0, true);
  if (hl <= 0 || hl > bytes.length - 4) throw new Error('nem visszajátszás-fájl');
  const head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + hl)));
  if (!head || head.m !== FILE_MAGIC || !Array.isArray(head.frames) || !Array.isArray(head.acs)) throw new Error('nem visszajátszás-fájl');
  const off = 4 + hl + (4 - ((4 + hl) % 4)) % 4, rec = new Recorder();
  const fl = new Float32Array(bytes.buffer.slice(bytes.byteOffset + off, bytes.byteOffset + bytes.byteLength));
  let o = 0;
  for (const [t, na, nm] of head.frames) {
    if (o + na + nm > fl.length) throw new Error('sérült fájl');
    rec.frames.push({ t, a: fl.slice(o, o + na), m: fl.slice(o + na, o + na + nm) }); o += na + nm;
  }
  rec.acs = head.acs.map((a) => ({ ...a, spec: specOf(a.spec), missiles: missTable(a.missiles), dmv: -1 }));
  for (const [id, m] of head.mis) {
    const [t, k] = String(m.spec).split(':'), spec = (t === 'b' ? BANDIT_MISSILES : MISSILES)[k] || MISSILES['AIM-9M'];
    rec.mis.set(id, { spec, shooter: m.shooter });
  }
  rec.events = head.events || [];
  rec.paused = true;
  return rec;
}

// ------------------------------------------------------------------ playback
const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion();
const CAM_FIX = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
export const CAMS = [['follow', 'Követő'], ['cockpit', 'Kabin'], ['free', 'Szabad'], ['cinema', 'Mozi']];

export class Replay {
  constructor(rec, view, sounds) {
    this.rec = rec; this.view = view; this.sounds = sounds;
    this.t = rec.start; this.speed = 1; this.playing = true;
    this.world = { aircraft: [], missiles: [], bullets: [], flares: [], chaff: [], rnd: Math.random, time: 0, terrain: view.terrain };
    this.puppets = new Map(); this.mproxies = new Map();
    this.ei = 0;                                  // the next event to play
    this.cam = 'follow'; this.target = null; this.killfeed = [];
    this.free = { pos: new THREE.Vector3(), yaw: 0, pitch: 0, fov: 60 };
    this.cine = { t: 0, shot: 'chase', fixed: null, cut: 0, side: 1, az: 0 };
    this.smooth = null;
    this.freeCam = new FreeCam();
    // cinema: a kill cuts to the jet going down, a launch sometimes to the one who fired
    this.onKill = (d) => { if (this.cam === 'cinema' && d.victim && this.cine.cut <= 0) { this.followId = d.victim.replayId; this.cine.t = 0; this.cine.cut = 6; } };
    this.onLaunch = (d) => { if (this.cam === 'cinema' && d.shooter && this.cine.cut <= 0 && Math.random() < 0.5) { this.followId = d.shooter.replayId; this.cine.t = 0; this.cine.cut = 6; } };
    // the player's jet is the first one followed
    const me = rec.acs.findIndex((a) => a.isPlayer);
    this.followId = me >= 0 ? me : 0;
    this.seek(rec.start, true);
  }
  puppet(id) {
    let p = this.puppets.get(id);
    if (p) return p;
    const a = this.rec.acs[id];
    p = new Aircraft(a.spec, a.name, a.team, V(0, 0, 1000), 0, 100, { isPlayer: false, livery: a.livery, skin: a.skin, outfit: a.outfit,
      tracerColor: a.tracerColor, loadout: a.loadout, missiles: a.missiles });
    p.replayId = id; p.wasPlayer = a.isPlayer; p.pilot = null;
    p.bayLevel = 0; p.bayOpen = () => p.bayLevel;
    Object.defineProperty(p, 'bayOpenAny', { get: () => p.bayLevel });
    p.gunAcc = 0; if (a.belt) p.gun.belt = a.belt;
    this.puppets.set(id, p);
    return p;
  }
  get duration() { return this.rec.end - this.rec.start; }
  frameIndex(t) {
    const F = this.rec.frames;
    let lo = 0, hi = F.length - 1;
    if (t <= F[0].t) return 0;
    if (t >= F[hi].t) return hi;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (F[mid].t <= t) lo = mid; else hi = mid; }
    return lo;
  }
  // set every puppet to time t (between two recorded frames)
  pose(t) {
    const F = this.rec.frames, i = this.frameIndex(t), A = F[i], B = F[Math.min(i + 1, F.length - 1)];
    const k = B.t > A.t ? Math.min(1, Math.max(0, (t - A.t) / (B.t - A.t))) : 0;
    const nb = B.a.length / AK, bAt = new Map();
    for (let j = 0; j < nb; j++) bAt.set(B.a[j * AK], j * AK);
    const list = [];
    for (let j = 0; j < A.a.length / AK; j++) {
      const o = j * AK, a = A.a, id = a[o], p = this.puppet(id), ob = bAt.get(id), b = ob === undefined ? a : B.a, ok = ob === undefined ? o : ob;
      const fm = p.fm, L = (n) => a[o + n] + (b[ok + n] - a[o + n]) * k;
      fm.pos.set(L(1), L(2), L(3));
      Q0.set(a[o + 4], a[o + 5], a[o + 6], a[o + 7]); Q1.set(b[ok + 4], b[ok + 5], b[ok + 6], b[ok + 7]);
      fm.quat.copy(Q0).slerp(Q1, k);
      fm.vel.set(L(8), L(9), L(10));
      const c = p.controls;
      c.pitch = L(11); c.roll = L(12); c.yaw = L(13); fm.engine = L(14); c.throttle = a[o + 15];
      fm.gearPos = L(16); fm.alpha = L(17); fm.flaps = L(18);
      const fl = a[o + 19];
      p.alive = !!(fl & F_ALIVE); p.crashed = !!(fl & F_CRASHED); p.ejected = !!(fl & F_EJECTED); fm.onGround = !!(fl & F_GROUND);
      p.burning = !!(fl & F_BURNING); p.firing = !!(fl & F_FIRING); c.airbrake = !!(fl & F_AIRBRAKE);
      p.bayLevel = L(20); p.hp = a[o + 21]; fm.mach = L(22);
      const bits = a[o + 23];
      p.stations.forEach((s, n) => { s.loaded = n < 24 ? !!(bits & (1 << n)) : s.loaded; });
      p.gun.firing = p.firing;
      list.push(p);
    }
    this.world.aircraft = list;
    // missiles
    const mb = new Map();
    for (let j = 0; j < B.m.length / MK; j++) mb.set(B.m[j * MK], j * MK);
    const ms = [];
    for (let j = 0; j < A.m.length / MK; j++) {
      const o = j * MK, a = A.m, id = a[o], info = this.rec.mis.get(id);
      if (!info) continue;
      let m = this.mproxies.get(id);
      if (!m) { m = { id, spec: info.spec, pos: V(), dir: V(0, 1, 0), vel: V(), burning: false, alive: true }; this.mproxies.set(id, m); }
      const ob = mb.get(id), b = ob === undefined ? a : B.m, ok = ob === undefined ? o : ob, L = (n) => a[o + n] + (b[ok + n] - a[o + n]) * k;
      m.pos.set(L(1), L(2), L(3)); m.dir.set(L(4), L(5), L(6)).normalize(); m.vel.set(L(7), L(8), L(9)); m.burning = a[o + 10] > 0;
      ms.push(m);
    }
    this.world.missiles = ms;
    this.world.time = t;
  }
  // jump to time t: the effects in the air are cleared, the damage state is set from the record
  seek(t, first = false) {
    const r = this.rec;
    this.t = Math.max(r.start, Math.min(r.end, t));
    const v = this.view;
    v.fx.clear(); v.wrecks.clear();
    for (const c of v.chutes) c.dispose();
    v.chutes = [];
    this.world.bullets = []; this.world.flares = []; this.world.chaff = [];
    // the damage of each jet: the last record before t
    const last = new Map();
    let i = 0;
    for (; i < r.events.length && r.events[i].t <= this.t; i++) if (r.events[i].k === 'dm') last.set(r.events[i].id, r.events[i]);
    this.ei = i;
    for (const [id, e] of last) { const p = this.puppet(id); p.dm.fromNet(e.net); p.dm.version++; }
    if (!first) {
      // jets that were already shot down: whole visuals again, then the renderer breaks them up as it would
      for (const [ac, vis] of [...v.visuals]) { v.scene.remove(vis.root); v.visuals.delete(ac); }
    }
    this.pose(this.t);
    this.killfeed = [];
  }
  // the recorded events between the last time and now, to the renderer and the sounds
  playEvents(listener) {
    const r = this.rec, P = (id) => (id >= 0 ? this.puppet(id) : null);
    while (this.ei < r.events.length && r.events[this.ei].t <= this.t) {
      const e = r.events[this.ei++];
      let d = null;
      switch (e.k) {
        case 'dm': { const p = P(e.id); p.dm.fromNet(e.net); p.dm.version++; continue; }
        case 'explosion': d = { pos: v3(e.pos), size: e.size, ground: e.ground, kind: e.kind }; break;
        case 'kill': d = { victim: P(e.victim), killer: P(e.killer), weapon: e.weapon, cause: e.cause };
          this.killfeed.push({ text: d.killer && d.killer !== d.victim ? `${d.killer.name} → ${d.victim.name}` : `${d.victim.name} lezuhant`, t: 6 });
          this.onKill && this.onKill(d);
          break;
        case 'hit': d = { target: P(e.target), shooter: P(e.shooter), pos: e.pos ? v3(e.pos) : null, at: e.at ? v3(e.at) : null,
          dir: e.dir ? v3(e.dir) : null, frag: e.frag, missile: e.missile };
          if (d.target && !d.pos) d.pos = d.target.pos.clone();
          break;
        case 'impact': d = { pos: v3(e.pos) }; break;
        case 'launch': {
          const m = { id: e.missile, pos: v3(e.pos), vel: v3(e.vel) };
          d = { missile: m, shooter: P(e.shooter) };
          this.onLaunch && this.onLaunch(d);
          break;
        }
        case 'flare': { const f = new Flare(v3(e.pos), v3(e.vel), { flareLife: e.life, flareIntensity: e.peak }); this.world.flares.push(f); d = { flare: f }; break; }
        case 'chaff': { const c = new Chaff(v3(e.pos), v3(e.vel).multiplyScalar(1 / 0.3), { chaffLife: e.life }); this.world.chaff.push(c); d = { chaff: c }; break; }
        default: continue;
      }
      this.view.handleEvent(e.k, d);
      if (this.sounds && listener) this.sounds.handleEvent(e.k, d, listener);
    }
  }
  // the guns: tracers thrown again from the recorded trigger (the hits themselves are recorded events)
  guns(dt) {
    const W = this.world;
    for (const p of W.aircraft) {
      if (!p.firing || !p.alive) { p.gunAcc = 0; continue; }
      const sp = p.gun.spec;
      p.gunAcc += dt * sp.rateRpm / 60;
      const n = Math.floor(p.gunAcc);
      p.gunAcc -= n;
      const muzzle = add(p.pos, xform(p.quat, p.spec.gunPos ? V(...p.spec.gunPos) : V(0, 4, 0)));
      for (let i = 0; i < n; i++) {
        p.gun.count = (p.gun.count || 0) + 1;
        const tr = p.gun.belt ? p.gun.belt.tracer : 2;
        if (!tr || p.gun.count % tr) continue;            // only the tracers are seen
        const vel = add(p.vel, mul(p.forward, sp.muzzle));
        W.bullets.push({ pos: add(muzzle, mul(vel, dt * i / Math.max(1, n))), vel, age: 0, owner: p, alive: true, tracer: true, spec: sp });
      }
    }
    for (const b of W.bullets) {
      b.age += dt; b.vel.z -= G * dt; b.pos.addScaledVector(b.vel, dt);
      if (b.age > 2.2) b.alive = false;
    }
    W.bullets = W.bullets.filter((b) => b.alive);
    for (const f of W.flares) f.update(dt);
    for (const c of W.chaff) c.update(dt);
    W.flares = W.flares.filter((f) => f.alive); W.chaff = W.chaff.filter((c) => c.alive);
  }
  // one frame of playback (dt: wall-clock seconds)
  update(dt) {
    const r = this.rec;
    if (this.playing) {
      const pdt = dt * this.speed;
      this.t += pdt;
      if (this.t >= r.end) { this.t = r.end; this.playing = false; }
      this.pose(this.t);
      this.guns(pdt);
    } else this.pose(this.t);
    this.cine.cut -= dt;
    for (const k of this.killfeed) k.t -= dt;
    this.killfeed = this.killfeed.filter((k) => k.t > 0).slice(-5);
    // the followed jet: the chosen one, or the next one alive in the frame
    let tgt = this.world.aircraft.find((p) => p.replayId === this.followId);
    if (!tgt && this.world.aircraft.length) tgt = this.world.aircraft[0];
    this.target = tgt || null;
  }
  // ---------------------------------------------------------------- cameras
  // follow: behind the jet (its attitude smoothed); cockpit: the pilot's eye; free: flown with the mouse and
  // WASD; cinema: shots that change by themselves (chase, orbit, fly-by, wingman, over the shoulder)
  placeCamera(dt, cam, input) {
    const p = this.target, view = this.view;
    view.cockpitView = false;
    if (this.cam === 'free') { this.freeCam.update(dt, cam, input, view.terrain); return; }
    if (!p) return;
    const L = Math.max(10, p.spec.length || 15), type = view.models.types[p.spec.model] || view.models.types.f16;
    let mode = this.cam === 'cinema' ? this.cineShot(dt, p) : this.cam;
    if (mode === 'cockpit' && (!p.alive || p.ejected || !type.eye)) mode = 'follow';
    const sm = this.smooth || (this.smooth = p.quat.clone());
    sm.slerp(p.quat, 1 - Math.exp(-5 * dt));
    let pos, look = p.pos, up = V(0, 0, 1), fov = 62;
    const fwd = V(0, 1, 0).applyQuaternion(sm), upJ = V(0, 0, 1).applyQuaternion(sm), right = V(1, 0, 0).applyQuaternion(sm);
    if (mode === 'cockpit') {
      pos = add(p.pos, xform(p.quat, type.eye));
      cam.position.copy(pos); cam.quaternion.copy(p.quat).multiply(CAM_FIX);
      view.cockpitView = true; this.setFov(cam, 72, dt); cam.updateMatrixWorld();
      return;
    }
    const c = this.cine;
    if (mode === 'follow' || mode === 'chase') {
      const d = p.alive ? 1.7 * L + 8 : 75;
      pos = add(add(p.pos, mul(fwd, -d)), mul(upJ, 0.3 * L + 2)); look = add(p.pos, mul(fwd, L)); up = upJ;
    } else if (mode === 'orbit') {
      c.az += dt * 0.35;
      pos = add(p.pos, V(Math.cos(c.az) * Math.cos(0.3), Math.sin(c.az) * Math.cos(0.3), Math.sin(0.3)).multiplyScalar(2.6 * L));
    } else if (mode === 'flyby') {
      if (!c.fixed) {
        const v = p.vel.length() > 30 ? p.vel.clone().normalize() : fwd;
        c.fixed = add(add(add(p.pos, mul(v, Math.min(900, p.speed * 2.2 + 40))), mul(right, (Math.random() < 0.5 ? -1 : 1) * 1.6 * L)), V(0, 0, 0.5 * L));
      }
      pos = c.fixed; fov = 40;
    } else if (mode === 'wingman') {
      pos = add(add(add(p.pos, mul(right, c.side * 2.4 * L)), mul(upJ, 0.4 * L)), mul(fwd, -0.6 * L)); up = upJ;
    } else if (mode === 'pov') {
      const foe = this.nearestFoe(p);
      const to = foe ? foe.pos.clone().sub(p.pos).normalize() : fwd;
      pos = add(add(p.pos, mul(to, -1.9 * L)), V(0, 0, 0.55 * L)); look = foe ? foe.pos : add(p.pos, mul(fwd, 200));
      fov = 55;
    }
    const ground = view.terrain.height(pos.x, pos.y);
    if (pos.z < ground + 3) pos = V(pos.x, pos.y, ground + 3);
    cam.position.copy(pos); cam.up.copy(up); cam.lookAt(look);
    this.setFov(cam, fov, dt);
    cam.updateMatrixWorld();
  }
  setFov(cam, fov, dt) {
    if (cam.view && cam.view.enabled) cam.clearViewOffset();
    const f = cam.fov + (fov - cam.fov) * Math.min(1, dt * 6);
    if (Math.abs(f - cam.fov) > 0.01) { cam.fov = f; cam.updateProjectionMatrix(); }
  }
  nearestFoe(p) {
    let best = null, bd = 1e12;
    for (const o of this.world.aircraft) {
      if (o === p || o.team === p.team || !o.alive) continue;
      const d = o.pos.distanceToSquared(p.pos);
      if (d < bd) { bd = d; best = o; }
    }
    return best && bd < 8000 * 8000 ? best : null;
  }
  // cinema: a new shot every 4-7 s (never the same twice); a kill nearby cuts to the falling jet
  cineShot(dt, p) {
    const c = this.cine;
    c.t -= dt;
    if (c.t <= 0 || c.for !== p) {
      const shots = ['chase', 'orbit', 'flyby', 'wingman', 'pov'].filter((s) => s !== c.shot && (s !== 'pov' || this.nearestFoe(p)));
      c.shot = shots[Math.floor(Math.random() * shots.length)];
      c.t = 4 + 3 * Math.random(); c.fixed = null; c.for = p; c.side = Math.random() < 0.5 ? -1 : 1;
      c.az = Math.atan2(-p.vel.y, -p.vel.x) + (Math.random() - 0.5) * 2;
    }
    return c.shot;
  }
  // the next / previous jet in the frame
  cycle(dir) {
    const L = this.world.aircraft;
    if (!L.length) return;
    const i = L.findIndex((p) => p.replayId === this.followId);
    this.followId = L[((i < 0 ? 0 : i + dir) % L.length + L.length) % L.length].replayId;
    this.smooth = null;
  }
}

// A free camera: drag with the left mouse button (or move it with the pointer locked) to look, W/S forward and
// back, A/D sideways, E/Q up and down, Shift faster, the wheel zooms. Used in the replay and in photo mode.
export class FreeCam {
  constructor() { this.pos = new THREE.Vector3(); this.yaw = 0; this.pitch = 0; this.fov = 60; this.ready = false; }
  // start where the camera is now, looking where it looks
  from(cam) {
    this.pos.copy(cam.position);
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    this.yaw = Math.atan2(f.x, f.y); this.pitch = Math.asin(Math.max(-1, Math.min(1, f.z))); this.fov = cam.fov; this.ready = true;
  }
  zoom(s) { this.fov = Math.max(12, Math.min(100, this.fov * (s > 0 ? 1.12 : 1 / 1.12))); }
  update(dt, cam, input, terrain) {
    if (!this.ready) this.from(cam);
    const [dx, dy] = input.takeDelta();
    if (input.mouse[0] || input.touchLook || document.pointerLockElement) { this.yaw += dx * 0.0035; this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch - dy * 0.0035)); }
    const f = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch));
    const r = new THREE.Vector3(Math.cos(this.yaw), -Math.sin(this.yaw), 0);
    const k = input.key('shift') ? 160 : 40, m = new THREE.Vector3();
    if (input.key('w')) m.add(f); if (input.key('s')) m.sub(f);
    if (input.key('d')) m.add(r); if (input.key('a')) m.sub(r);
    if (input.key('e')) m.z += 1; if (input.key('q')) m.z -= 1;
    this.pos.addScaledVector(m, k * dt);
    if (input.takePan) {                                  // two fingers on a touch screen
      const [px, py] = input.takePan();
      this.pos.addScaledVector(f, -py * 0.25).addScaledVector(r, px * 0.25);
    }
    const g = terrain.height(this.pos.x, this.pos.y) + 2;
    if (this.pos.z < g) this.pos.z = g;
    cam.position.copy(this.pos); cam.up.set(0, 0, 1); cam.lookAt(this.pos.clone().add(f));
    if (cam.view && cam.view.enabled) cam.clearViewOffset();
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  }
}
