// Aircraft + World (port of dogfight/sim/aircraft.py and world.py).
import { V, add, sub, mul, len, copy, norm, qheading, xform, rng, DEG } from './util.js';
import { toLocal } from './util.js';
import { FlightModel, Controls } from './flight.js';
import { AIM9M, IR, ARH, MISSILES, AG_WEAPONS } from './specs.js';
import { IRSeeker, Radar, RWR, Missile, Gun, Flare, Chaff, STT, updateBullets } from './weapons.js';
import { DamageModel, partAt, fragmentPoint, PART_NAME, vneOf } from './damage.js';
import { Ordnance, roundOf } from './ground.js';

const STORE_DRAG_AREA = 0.031;                     // m^2 of drag area per missile with its launcher
const ASSIST_IR_FOV = 10, ASSIST_IR_CONE = 30;     // player lock assist: seeker search cone / F-key cone (deg;
                                                   // a spec can widen them: irAssistFov / irAssistCone)
export const PHYS_DT = 1 / 100, SENSOR_DT = 1 / 30, AI_DT = 1 / 10;

export class Aircraft {
  constructor(spec, name, team, pos, headingDeg, speed, opts = {}) {
    this.spec = spec; this.name = name; this.team = team;
    this.isPlayer = !!opts.isPlayer; this.livery = opts.livery || 'viper';
    this.rnd = opts.rnd || rng(Math.floor(Math.random() * 1e9));
    const q = qheading(headingDeg, 0);
    speed = Math.min(speed, vneOf(spec) * 0.8);          // (the T-6 starts at its own cruise, not a jet's)
    this.fm = new FlightModel(spec, pos, mul(xform(q, V(0, 1, 0)), speed), q);
    this.fm.engine = 0.9;
    this.controls = new Controls(0.9);
    this.trigger = false;
    this.gun = new Gun(spec.gun, this.rnd);
    this.loadout = opts.loadout || 'default';
    this.stations = []; this.selected = null;
    this.radar = new Radar(spec.radar, this, this.rnd);
    this.missiles = opts.missiles || MISSILES;        // the player's and the enemies' missiles differ
    this.irSeeker = new IRSeeker(this.missiles['AIM-9M'] || AIM9M, this.rnd);
    this.rwr = new RWR(this);
    this.flares = spec.cm.flares; this.chaff = spec.cm.chaff; this.cmHold = false; this.cmTimer = 0;
    this.hp = spec.hp; this.alive = true; this.burning = false; this.crashed = false; this.deathTime = null;
    this.kills = 0; this.lastAttacker = null; this.lastHitTime = -1e9; this.pilot = null;
    this.lockAssist = !!opts.lockAssist; this.irAutoHold = 0;
    this.outfit = opts.outfit || null;               // the pilot's bought flight outfit (pilotmodel.js)
    this.skin = opts.skin || null; this.blastMult = opts.blastMult || 1; this.tracerColor = opts.tracerColor || null;   // hangar
    this.fm.extreme = !!spec.tvcAlways;              // the F-22's thrust vectoring is always on
    this.dm = new DamageModel(this);                 // damage by part (damage.js)
    this.rearm();
  }
  get pos() { return this.fm.pos; }
  get vel() { return this.fm.vel; }
  get quat() { return this.fm.quat; }
  get forward() { return this.fm.forward; }
  get speed() { return this.fm.speed; }
  get mach() { return this.fm.mach; }
  get engineSetting() { return this.alive ? this.fm.engine : 0; }
  get damaged() { return this.hp < this.spec.hp * 0.5; }
  get onGround() { return this.fm.onGround; }

  rearm() {
    // a loadout is a name from spec.loadouts or a {station: weapon} table (the menu's loadout editor)
    const layout = typeof this.loadout === 'object' ? this.loadout : this.spec.loadouts[this.loadout] || this.spec.loadouts.default;
    // (bombs and rocket pods go on any station: the strike loadout, specs.js agLoadout)
    this.stations = Object.keys(layout).map(Number).filter((n) => this.spec.stations[n] && (!this.spec.pylons[n] || this.spec.pylons[n].includes(layout[n]) || AG_WEAPONS[layout[n]]))
      .sort((a, b) => a - b)
      .map((n) => {
        const spec = this.missileSpec(layout[n]);
        return { number: n, key: layout[n], spec, mount: V(...this.spec.stations[n]), loaded: true, launch: null, rounds: spec.rounds || 0 };
      });
    this.gun.reload();
    this.flares = this.spec.cm.flares; this.chaff = this.spec.cm.chaff;
    if (!this.selected || this.missileCount(this.selected) === 0) this.selected = this.stations[0]?.key ?? null;
    this.updateStores();
  }
  updateStores() {
    // a rocket pod stays on its pylon when empty (its weight and drag with it); a bomb is bigger than a missile
    const hung = this.stations.filter((s) => s.loaded || s.spec.ag === 'rocket' || (s.spec.rounds && s.spec.podMass));
    this.fm.storeMass = hung.reduce((m, s) => m + (s.spec.rounds ? s.spec.podMass + (s.spec.mass - s.spec.podMass) * s.rounds / s.spec.rounds : s.spec.mass), 0);
    this.fm.storeCd = this.spec.bays ? 0 : STORE_DRAG_AREA * hung.reduce((n, s) => n + (s.spec.ag ? 1.8 : 1), 0) / this.spec.wingArea;     // F-22: all inside
  }
  missileCount(key) { return this.stations.reduce((n, s) => n + (s.loaded && !s.launch && s.key === key ? s.rounds || 1 : 0), 0); }
  weaponKeys() { return [...new Set(this.stations.map((s) => s.key))]; }
  missileSpec(key) { return this.missiles[key] || MISSILES[key] || AG_WEAPONS[key]; }
  get selectedSpec() { return this.selected ? this.missileSpec(this.selected) : null; }
  select(key) {
    if (!this.weaponKeys().includes(key)) return false;
    this.selected = key; this.irSeeker.reset(); return true;
  }
  toggleGear() { return this.fm.setGear(!this.fm.gearDown); }
  // F-16 extreme mode (thrust vectoring); false when the jet has none
  toggleExtreme() {
    if (!this.spec.tvc || this.spec.tvcAlways) return false;
    this.fm.extreme = !this.fm.extreme;
    return true;
  }
  get extreme() { return this.fm.extreme; }

  physicsStep(dt, world) {
    if (this.crashed || this.ghost) return;               // a friend's jet over the link (net.js) is moved by its NetPilot
    if (this.alive) {
      this.fm.step(dt, this.controls, world.terrain);
      const ev = this.fm.contactEvent;
      if (ev === 'crash') { this.crash(world, this.fm.crashReason); return; }
      if (ev === 'tailstrike') { world.emit('message', { to: this, text: 'FAROKÜTÉS!', level: 'bad' }); this.takeDamage(30, null, 'tailstrike', world); }
      else if (ev === 'touchdown' && this.fm.landNote) {
        world.emit('message', { to: this, text: this.fm.landNote, level: this.fm.landDamage ? 'bad' : 'warn' });
        if (this.fm.landDamage) this.takeDamage(this.fm.landDamage, null, 'landing', world);
      }
      this.damageStep(dt, world);
      if (!this.alive) return;
      this.stressStep(dt, world);
      if (!this.alive) return;
      this.gun.update(dt, this, this.trigger, world);
      if (this.spec.bays) this.updateLaunches(dt, world);
      this.cmTimer -= dt;
      if (this.cmHold) this.dispense(world);
    } else {
      // the falling wreck: a dead pilot's jet noses over and slides down, a broken one tumbles
      const wreck = new Controls(0);
      if (this.deathCause === 'pilot') { wreck.pitch = -0.12; wreck.roll = 0.12; wreck.throttle = this.fm.engine; }
      else { wreck.pitch = -0.3; wreck.roll = this.deathCause === 'wing' ? 0 : 0.9; }
      this.fm.step(dt, wreck, null);
      if (this.dm.burning) this.dm.step(dt, world);
      this.gun.firing = false;
      if (this.pos.z <= world.terrain.height(this.pos.x, this.pos.y) + 1.5) this.crash(world);
    }
  }

  sensorStep(dt, world) {
    if (!this.alive || this.ghost) return;
    const r = this.radar;
    r.update(dt, world);
    const msg = { locked: ['RADAR LOCK', 'good'], lost: ['LOCK LOST', 'warn'], decoyed: ['LOCK LOST - CHAFF', 'warn'] }[r.lastEvent];
    if (msg) world.emit('message', { to: this, text: msg[0], level: msg[1] });
    const sp = this.selectedSpec;
    if (sp && sp.guidance === IR) {
      if (this.irSeeker.spec !== sp) this.irSeeker = new IRSeeker(sp, this.rnd);
      this.irSeeker.acqFov = this.lockAssist ? this.spec.irAssistFov ?? ASSIST_IR_FOV : null;
      const slave = r.mode === STT && r.trackPos ? norm(sub(r.trackPos, this.pos)) : null;
      const res = this.irSeeker.update(dt, this.pos, this.forward, world.heatSources(), world.terrain, slave, this);
      if (res === 'lost') world.emit('message', { to: this, text: 'SEEKER LOST', level: 'warn' });
      else if (res === 'decoyed') world.emit('message', { to: this, text: 'SEEKER ON FLARE', level: 'warn' });
      if (slave && !this.irSeeker.locked && this.irSeeker.candidate === r.locked) this.irSeeker.lock();
      // lock assist: the seeker locks by itself onto an enemy in its (wide) search cone
      this.irAutoHold -= dt;
      const c = this.irSeeker.candidate;
      if (this.lockAssist && this.irAutoHold <= 0 && !this.irSeeker.locked && c && !c.isFlare && c.team !== this.team) {
        this.irSeeker.lock();
        world.emit('message', { to: this, text: 'SEEKER LOCK - Space: indítás', level: 'good' });
      }
    }
    this.rwr.update(world);
  }

  toggleIrLock(world = null) {
    const sp = this.selectedSpec;
    if (!sp || sp.guidance !== IR) return false;
    if (this.irSeeker.locked) { this.irSeeker.unlock(); this.irAutoHold = 3; return false; }
    if (this.lockAssist && world && !this.irSeeker.candidate) {
      // nothing in the seeker: look for the hottest enemy within a wide cone around the nose
      const s = this.irSeeker.bestInCone(this.pos, this.forward, world.heatSources(), (this.spec.irAssistCone ?? ASSIST_IR_CONE) * DEG, world.terrain, this);
      if (s && !s.isFlare && s.team !== this.team) this.irSeeker.candidate = s;
    }
    return this.irSeeker.lock();
  }

  fireMissile(world) {
    if (!this.alive || !this.selected) return null;
    if (this.selectedSpec && this.selectedSpec.ag) return this.fireAG(world);
    const byNum = new Map(this.stations.map((s) => [s.number, s]));
    const st = this.spec.firingOrder.map((n) => byNum.get(n)).find((s) => s && s.loaded && !s.launch && s.key === this.selected);
    if (!st) { world.emit('message', { to: this, text: `NINCS TÖBB ${this.selected}`, level: 'warn' }); return null; }
    const sp = st.spec;
    let target, axis = null;
    if (sp.guidance === IR) { target = this.irSeeker.target; axis = this.irSeeker.axis ? this.irSeeker.axis.clone() : null; }
    else target = this.radar.mode === STT ? this.radar.locked : null;
    if (this.spec.bays) {
      // internal bay: the door opens and the launcher swings the missile out first (updateLaunches)
      st.launch = { t: 0, target, axis, released: false, timing: this.spec.launch[st.key] };
      if (sp.guidance === IR) this.irSeeker.reset();
      this.afterLaunch();
      return { spec: sp, pending: true };
    }
    const m = this.release(st, target, axis, world, Math.abs(st.mount.x) > 4.5 ? 0 : 4);
    if (sp.guidance === IR) this.irSeeker.reset();
    this.afterLaunch();
    return m;
  }
  // bombs (one per press, outside in, the bay ones through the doors) and rockets (one from each loaded pod)
  fireAG(world) {
    const key = this.selected, sp = this.selectedSpec;
    if (sp.ag === 'rocket') {
      const pods = this.stations.filter((s) => s.key === key && s.loaded);
      if (!pods.length) { world.emit('message', { to: this, text: 'NINCS TÖBB RAKÉTA', level: 'warn' }); return null; }
      for (const st of pods) this.releaseAG(st, world);
      this.afterLaunch();
      return { spec: sp, ag: 'rocket', n: pods.length };
    }
    if (sp.guided && this.isPlayer && !(this.agTarget && this.agTarget.deadAt === null)) { world.emit('message', { to: this, text: sp.guided === 'radar' ? 'NINCS RADAR A NÉZÉSI IRÁNYBAN' : sp.guided === 'ship' ? 'NINCS HAJÓ A NÉZÉSI IRÁNYBAN' : 'NINCS FÖLDI CÉL A NÉZÉSI IRÁNYBAN', level: 'warn', key: 'agt' }); return null; }
    const order = [...this.spec.firingOrder, ...this.stations.map((s) => s.number).filter((n) => !this.spec.firingOrder.includes(n))];
    const byNum = new Map(this.stations.map((s) => [s.number, s]));
    const st = order.map((n) => byNum.get(n)).find((s) => s && s.loaded && !s.launch && s.key === key);
    if (!st) { world.emit('message', { to: this, text: 'NINCS TÖBB BOMBA', level: 'warn' }); return null; }
    if (this.spec.bays) {
      const L = this.spec.launch, timing = L[key] || L['AIM-120A'] || Object.values(L)[0];
      st.launch = { t: 0, target: null, axis: null, released: false, timing };
      this.afterLaunch();
      return { spec: sp, ag: 'bomb', pending: true };
    }
    this.releaseAG(st, world);
    this.afterLaunch();
    return { spec: sp, ag: 'bomb' };
  }
  releaseAG(st, world) {
    const q = this.quat, sp = st.spec, round = roundOf(sp), pos = add(this.pos, xform(q, st.mount));
    let o;
    if (sp.ag === 'rocket') {
      // the pods are boresighted to converge at 1200 m, each rocket a little off (4 mrad)
      const s = 0.004, dir = norm(add(add(this.forward, mul(this.fm.right, this.rnd.gauss(0, s) - st.mount.x / 1200)), mul(this.fm.up, this.rnd.gauss(0, s))));
      o = new Ordnance(round, this, add(pos, mul(dir, 1.2)), add(this.vel, mul(dir, 45)), dir);
      st.rounds--; st.loaded = st.rounds > 0;
    } else {
      o = new Ordnance(round, this, pos, sub(this.vel, mul(this.fm.up, sp.eject || 3)), this.forward, sp.guided ? this.agTarget : null);
      if (sp.rounds) { st.rounds--; st.loaded = st.rounds > 0; } else st.loaded = false;                // (a rack lets go of one at a time)
      this.agLock = false;
    }
    this.updateStores();
    world.addOrdnance(o);
    return o;
  }
  release(st, target, axis, world, eject) {
    if (st.spec.ag) return this.releaseAG(st, world);
    const q = this.quat;
    const pos = add(this.pos, xform(q, st.mount));
    const vel = sub(this.vel, mul(this.fm.up, eject));
    const m = new Missile(st.spec, this, pos, vel, this.forward, this.rnd, target, axis);
    st.loaded = false; this.updateStores();
    world.addMissile(m);
    return m;
  }
  afterLaunch() {
    if (this.missileCount(this.selected) === 0) {
      // out of bombs: the next ground weapon first (rockets after bombs), then the missiles
      const ag = !!this.selectedSpec?.ag, keys = this.weaponKeys().filter((k) => this.missileCount(k) > 0);
      const other = keys.find((k) => !!this.missileSpec(k).ag === ag) || keys[0];
      if (other) this.select(other);
    }
  }
  // F-22 launch sequences: door open -> launcher out -> release (the missile drops / fires off the rail) ->
  // launcher back -> door closed
  updateLaunches(dt, world) {
    for (const st of this.stations) {
      const L = st.launch;
      if (!L) continue;
      L.t += dt;
      const T = L.timing;
      if (!L.released && L.t >= T.release) {
        L.released = true;
        let target = L.target;
        if (st.spec.guidance === IR && this.irSeeker.locked) target = this.irSeeker.target;
        if (st.spec.guidance === ARH) target = this.radar.mode === STT ? this.radar.locked : L.target;
        this.release(st, target && target.alive !== false ? target : null, L.axis, world, T.eject);
      }
      if (L.t >= T.close[1]) st.launch = null;
    }
  }
  // 0..1: how far the launcher of station st is out; how open the doors of a bay group are
  rackOut(st) {
    const L = st.launch;
    if (!L) return 0;
    const T = L.timing, ramp = (a, b) => Math.min(1, Math.max(0, (L.t - a) / (b - a)));
    return L.t < T.back[0] ? ramp(T.out[0], T.out[1]) : 1 - ramp(T.back[0], T.back[1]);
  }
  bayOpen(group) {
    let open = 0;
    for (const st of this.stations) {
      const L = st.launch;
      if (!L || this.spec.bays[st.number] !== group) continue;
      const T = L.timing;
      const o = L.t < T.close[0] ? Math.min(1, L.t / T.open) : 1 - Math.min(1, (L.t - T.close[0]) / (T.close[1] - T.close[0]));
      open = Math.max(open, o);
    }
    return open;
  }
  get bayOpenAny() { return this.spec.bomber ? this.doors || 0 : this.spec.bays ? Math.max(0, ...[...new Set(Object.values(this.spec.bays))].map((g) => this.bayOpen(g))) : 0; }

  dispense(world) {
    if (this.cmTimer > 0 || (this.flares <= 0 && this.chaff <= 0)) return;
    this.cmTimer = this.spec.cm.interval;
    const down = mul(this.fm.up, -1);
    if (this.flares > 0) {
      this.flares--;
      const side = mul(this.fm.right, this.rnd.uniform(-12, 12));
      world.addFlare(new Flare(add(this.pos, mul(down, 1.5)), add(add(mul(this.vel, 0.96), mul(down, 22)), side), this.spec.cm));
    }
    if (this.chaff > 0) { this.chaff--; world.addChaff(new Chaff(add(this.pos, mul(down, 1.5)), this.vel, this.spec.cm)); }
  }

  // at: where it struck, in the jet's frame (gun rounds, warhead fragments); without it only the structure suffers
  takeDamage(amount, source, weapon, world, at = null, opts = {}) {
    if (!this.alive) return;
    if (this.invulnerable) { world.emit('shielded', { target: this, source, weapon }); return; }   // tutorial
    if (this.toughness) amount /= this.toughness;            // a named ace's jet takes more (aces.js)
    this.hp -= amount; this.lastAttacker = source; this.lastHitTime = world.time;
    if (at) {
      const part = partAt(this.spec, at);
      this.damageEvents(this.dm.hit(part, amount, world, opts), world, source, weapon);
      if (!this.alive) return;
    }
    if (this.hp < this.spec.hp * 0.15 && !this.burning) { this.burning = true; this.dm.parts.fuel.fire = true; this.dm.version++; }
    if (this.hp <= 0) this.kill(world, source, weapon);
  }
  // the fires and leaks of the damaged parts (every physics step)
  damageStep(dt, world) {
    if (!this.dm.burning && !this.dm.leak) return;
    const ev = this.dm.step(dt, world);
    this.burning = this.dm.burning;
    if (ev.length) this.damageEvents(ev, world, this.lastAttacker, 'fire');
    if (this.alive && this.hp <= 0) this.kill(world, this.lastAttacker, 'fire', 'fire');
  }
  // Structural limits. Pulling far past the jet's G limit (the flight control computer keeps it at the limit:
  // this matters without it) bends the wings and the tailplane; flying past the speed limit makes the tail
  // surfaces flutter. Both go on until a part fails, and a failed wing or tail is deadly (damageEvents).
  stressStep(dt, world) {
    const fm = this.fm, sp = this.spec;
    if (fm.onGround) { this.gSmooth = 1; return; }
    this.gSmooth = (this.gSmooth ?? 1) + (fm.gLoad - (this.gSmooth ?? 1)) * Math.min(1, dt / 0.15);
    const g = this.gSmooth, vne = vneOf(sp);
    const overG = g >= 1 ? g / (sp.gMax * 1.2) - 1 : g / (sp.gMin * 1.25) - 1, fast = fm.ias / vne - 1;
    this.stressWarn = (this.stressWarn || 0) - dt;
    if (this.stressWarn <= 0) {
      if (g > sp.gMax * 1.08 || g < sp.gMin * 1.08) { world.emit('message', { to: this, text: 'TÚLTERHELÉS! A SZÁRNY HAJLIK', level: 'bad', key: 'overg', time: 1.2 }); this.stressWarn = 1; }
      else if (fast > -0.04) { world.emit('message', { to: this, text: 'SEBESSÉGHATÁR! LASSÍTS', level: fast > 0 ? 'bad' : 'warn', key: 'vne', time: 1.2 }); this.stressWarn = 1; }
    }
    if (overG <= 0 && fast <= 0) return;
    // the strain builds up per part (one wing gives first: this jet's own bias) and is applied ten times a second
    const st = this.strainAcc || (this.strainAcc = {}), bias = this.strainBias ?? (this.strainBias = this.rnd.uniform(-1, 1));
    const add = (part, r) => { st[part] = (st[part] || 0) + r * dt; };
    if (overG > 0) {
      const r = 0.05 + 0.9 * overG;
      add('wingL', r * (1 + 0.3 * bias)); add('wingR', r * (1 - 0.3 * bias)); add('stabL', r * 0.45); add('stabR', r * 0.45);
    }
    if (fast > 0) {
      const r = 0.04 + 1.5 * fast;
      add('stabL', r * (1 + 0.25 * bias)); add('stabR', r * (1 - 0.25 * bias)); add('fin', r * 0.9); add('wingL', r * 0.35); add('wingR', r * 0.35);
    }
    this.strainT = (this.strainT || 0) - dt;
    if (this.strainT > 0) return;
    this.strainT = 0.1;
    const ev = [];
    for (const part of Object.keys(st)) { if (st[part] > 0.005) { ev.push(...this.dm.strain(part, st[part])); st[part] = 0; } }
    if (ev.length) this.damageEvents(ev, world, null, overG > 0 ? 'overg' : 'flutter');
  }
  // what a change of a part means: messages for the jet's pilot and the one who shot it, and the deadly ones
  damageEvents(ev, world, source, weapon) {
    for (const [part, what] of ev) {
      world.emit('crit', { target: this, source, part, what });
      const name = PART_NAME[part];
      const text = {
        fire: `TŰZ: ${name}`, leak: `SZIVÁROG: ${name}`, out: `A TŰZ KIALUDT (${name})`, damaged: `SÉRÜLT: ${name}`,
        dead: part === 'pilot' ? 'A PILÓTA MEGHALT' : `KIESETT: ${name}`, lost: `LESZAKADT: ${name}`, wounded: 'MEGSEBESÜLTÉL',
        explode: 'FELROBBANT AZ ÜZEMANYAG',
      }[what];
      if (text) world.emit('message', { to: this, text, level: what === 'out' ? 'good' : what === 'damaged' || what === 'leak' ? 'warn' : 'bad', key: 'dmg_' + part });
      if (what === 'fire' || what === 'explode') this.burning = true;
      if (part === 'nose' && what === 'dead' && this.radar.on) this.radar.togglePower();
      // the deadly ones: the pilot, a wing, the whole tail, the tanks going up
      if (!this.alive) continue;
      if (part === 'pilot' && what === 'dead') this.kill(world, source, weapon, 'pilot');
      else if ((part === 'wingL' || part === 'wingR') && what === 'lost') this.kill(world, source, weapon, 'wing');
      else if ((part === 'stabL' || part === 'stabR') && what === 'lost' && this.dm.lost('stabL') && this.dm.lost('stabR')) this.kill(world, source, weapon, 'tail');
      else if (what === 'explode') this.kill(world, source, weapon, 'fire');
    }
  }
  repair() {
    this.hp = this.spec.hp; this.burning = false; this.dm.reset();
  }
  kill(world, killer, weapon, cause = null) {
    if (!this.alive) return;
    this.alive = false; this.burning = cause !== 'pilot' || this.dm.burning; this.hp = Math.min(this.hp, 0); this.trigger = false; this.cmHold = false;
    this.deathTime = world.time; this.deathCause = cause;
    if (this.radar.on) this.radar.togglePower();
    if (killer && killer !== this) killer.kills++;
    world.emit('kill', { victim: this, killer, weapon, cause });
  }
  crash(world, reason = '') {
    if (this.crashed) return;
    if (this.alive) {
      const recent = world.time - this.lastHitTime < 30 ? this.lastAttacker : null;
      if (reason) world.emit('message', { to: this, text: 'BALESET: ' + reason, level: 'bad' });
      this.kill(world, recent, 'crash');
    }
    this.crashed = true; this.fm.vel = V();
    world.emit('explosion', { pos: copy(this.pos), size: 2.5, ground: true, kind: 'crash' });
  }
}

export class World {
  constructor(terrain, seed = 1) {
    this.terrain = terrain; this.rnd = rng(seed);
    this.aircraft = []; this.missiles = []; this.bullets = []; this.flares = []; this.chaff = []; this.events = [];
    this.ground = null;                               // ground targets (ground.js GroundForces): strike, test flight
    this.time = 0; this.acc = 0; this.sensorAcc = 0; this.aiAcc = 0;
  }
  emit(kind, data) { this.events.push([kind, data]); }
  drainEvents() { const e = this.events; this.events = []; return e; }
  addAircraft(a) { this.aircraft.push(a); return a; }
  addMissile(m) { this.missiles.push(m); this.emit('launch', { missile: m, shooter: m.shooter }); }
  // bombs and rockets fly with the missiles; a bomb makes no launch (no motor, no smoke, no "fox")
  addOrdnance(o) { this.missiles.push(o); this.emit(o.ag !== 'bomb' ? 'launch' : 'release', { missile: o, shooter: o.shooter }); }
  addFlare(f) { this.flares.push(f); this.emit('flare', { flare: f }); }
  addChaff(c) { this.chaff.push(c); this.emit('chaff', { chaff: c }); }
  heatSources() { return this.aircraft.filter((a) => a.alive || (a.burning && !a.crashed)).concat(this.flares); }
  enemiesOf(a) { return this.aircraft.filter((o) => o.team !== a.team && o.alive); }
  update(frameDt) {
    frameDt = Math.min(frameDt, 0.1);
    this.acc += frameDt;
    let steps = 0;
    while (this.acc >= PHYS_DT) {
      this.physics(PHYS_DT); this.acc -= PHYS_DT;
      if (++steps >= 12) { this.acc = 0; break; }
    }
    if (this.ground) this.ground.update(frameDt, this);
    updateBullets(this, frameDt);
    this.missiles = this.missiles.filter((m) => m.alive);
    this.flares = this.flares.filter((f) => f.alive);
    this.chaff = this.chaff.filter((c) => c.alive);
    this.aircraft = this.aircraft.filter((a) => a.isPlayer || !a.crashed || this.time - a.deathTime < 8);
  }
  physics(dt) {
    this.time += dt;
    for (const a of this.aircraft) if (a.pilot && a.alive) a.pilot.fly(dt, this);
    for (const a of this.aircraft) a.physicsStep(dt, this);
    for (const m of this.missiles) m.update(dt, this);
    for (const f of this.flares) f.update(dt);
    for (const c of this.chaff) c.update(dt);
    this.sensorAcc += dt;
    if (this.sensorAcc >= SENSOR_DT) { for (const a of this.aircraft) a.sensorStep(this.sensorAcc, this); this.sensorAcc = 0; }
    this.aiAcc += dt;
    if (this.aiAcc >= AI_DT) { for (const a of this.aircraft) if (a.pilot && a.alive) a.pilot.think(this); this.aiAcc = 0; }
  }
  detonate(m, pos, ground = false, selfDestruct = false) {
    if (!m.alive) return;
    m.alive = false;
    const sp = m.spec, k = (m.shooter && m.shooter.blastMult) || 1;          // hangar mod: bigger blast
    const rLethal = sp.lethalRadius * k, rDamage = sp.damageRadius * k;
    for (const ac of this.aircraft) {
      if (!ac.alive) continue;
      const d = len(sub(ac.pos, pos));
      if (d >= rDamage) continue;
      const dmg = d <= rLethal ? sp.damage : sp.damage * (1 - (d - rLethal) / (rDamage - rLethal));
      this.emit('hit', { target: ac, pos: copy(ac.pos), shooter: m.shooter, missile: m });
      if (d <= rLethal || dmg >= ac.hp) { ac.takeDamage(dmg, m.shooter, sp.name, this); continue; }
      // a near miss: the fragments strike the side of the jet facing the blast, each where it lands
      const from = toLocal(ac.quat, sub(pos, ac.pos)), n = Math.max(2, Math.min(14, Math.round(dmg / 9)));
      const R = () => this.rnd.uniform(0, 1);
      for (let i = 0; i < n && ac.alive; i++) {
        const at = fragmentPoint(ac.spec, from, R);
        this.emit('hit', { target: ac, pos: add(ac.pos, xform(ac.quat, at)), at, shooter: m.shooter, frag: true });
        ac.takeDamage(dmg / n, m.shooter, sp.name, this, at);
      }
    }
    if (ground && this.ground) this.ground.blast(pos, { lethal: rLethal, radius: rDamage, damage: sp.damage }, m.shooter, sp.name, this);
    this.emit('explosion', { pos: copy(pos), size: (selfDestruct ? 0.8 : (sp.damage >= 150 ? 1.6 : 1.2)) * (k > 1 ? 1.5 : 1), ground, kind: 'warhead' });
    this.emit('missile_end', { missile: m });
  }
}

export { DEG };
