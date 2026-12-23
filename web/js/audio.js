// Procedural WebAudio sounds (port of dogfight/audio.py): engine, afterburner, gun, Sidewinder growl /
// lock tone, RWR tones, launch, hits and explosions.  Created on the first click (browser autoplay rules).
import { IR } from './specs.js';
import { V, len, sub, mul, dot, norm } from './util.js';

const RATE = 22050;

// The engines of each jet (War Thunder plan, stage 5.4).  whine: the compressor / fan tone at full power (Hz);
// twin: two engines (their tones 2 Hz apart beat slowly, like a real twin); rumble: how deep the roar is (the
// smaller, the deeper); crackle: how much the afterburner pops and crackles; prop: a propeller's blade tone.
const ENGINES = {
  f16: { whine: 1050, rumble: 0.08, crackle: 0.5 },                    // F110: one big fan
  fa18: { whine: 1240, twin: true, rumble: 0.09, crackle: 0.4 },        // F414: the Hornet's howl
  f15: { whine: 950, twin: true, rumble: 0.065, crackle: 0.6 },
  f15a: { whine: 950, twin: true, rumble: 0.065, crackle: 0.6 },
  f22: { whine: 900, twin: true, rumble: 0.06, crackle: 0.6 },
  f35: { whine: 800, rumble: 0.05, crackle: 0.8 },                      // F135: the deepest single engine
  su35: { whine: 850, twin: true, rumble: 0.055, crackle: 0.9 },
  su57: { whine: 870, twin: true, rumble: 0.055, crackle: 0.8 },
  mig29: { whine: 1150, twin: true, rumble: 0.075, crackle: 1.0 },      // RD-33: rough and smoky
  mig31: { whine: 780, twin: true, rumble: 0.045, crackle: 1.0 },       // D-30F6: huge low-bypass engines
  gripen: { whine: 1100, rumble: 0.09, crackle: 0.4 },
  typhoon: { whine: 1000, twin: true, rumble: 0.075, crackle: 0.5 },
  rafale: { whine: 1080, twin: true, rumble: 0.08, crackle: 0.5 },
  j20: { whine: 880, twin: true, rumble: 0.055, crackle: 0.8 },
  t38: { whine: 1650, twin: true, rumble: 0.12, crackle: 0.3 },         // J85 turbojets: the high scream
  t45: { whine: 1350, rumble: 0.1, crackle: 0 },
  // the bombers: the Bear's eight-bladed propellers, the Olympus howl of the Vulcan, the hushed stealth ones
  geran: { whine: 420, rumble: 0.05, crackle: 0, prop: 105 }, ka52: { whine: 760, twin: true, rumble: 0.06, crackle: 0, prop: 22 }, z10: { whine: 820, twin: true, rumble: 0.06, crackle: 0, prop: 26 }, ah64: { whine: 790, twin: true, rumble: 0.06, crackle: 0, prop: 20 }, a50: { whine: 1050, twin: true, rumble: 0.05, crackle: 0.5 }, il76: { whine: 1050, twin: true, rumble: 0.05, crackle: 0.5 },
  b52: { whine: 1080, twin: true, rumble: 0.05, crackle: 0.5 }, b1b: { whine: 940, twin: true, rumble: 0.04, crackle: 1.0 }, b2: { whine: 860, twin: true, rumble: 0.055, crackle: 0.2 }, b21: { whine: 900, twin: true, rumble: 0.06, crackle: 0.15 },
  tu95: { whine: 610, twin: true, rumble: 0.07, crackle: 0, prop: 100 }, tu22m: { whine: 700, twin: true, rumble: 0.038, crackle: 1.1 }, tu160: { whine: 640, twin: true, rumble: 0.035, crackle: 1.1 },
  h6: { whine: 880, twin: true, rumble: 0.05, crackle: 0.5 }, h20: { whine: 850, twin: true, rumble: 0.055, crackle: 0.3 }, vulcan: { whine: 520, twin: true, rumble: 0.04, crackle: 0.9 }, tornado: { whine: 1010, twin: true, rumble: 0.055, crackle: 0.9 },
  t6: { whine: 1400, rumble: 0.1, crackle: 0, prop: 133 },              // PT-6 turboprop, 4 blades at 2000 rpm
};
// the sounds that come from the own jet: muffled in the cockpit (the canopy and the helmet), open outside
const CABIN = new Set(['engine', 'whine', 'afterburner', 'crackle', 'prop', 'wind']);

function buffer(ctx, seconds, fn) {
  const n = Math.floor(RATE * seconds), b = ctx.createBuffer(1, n, RATE), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.max(-1, Math.min(1, fn(i / RATE, i)));
  return b;
}

export class Sounds {
  constructor(volume = 0.7) {
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = AC ? new AC({ sampleRate: 44100 }) : null;
    this.loops = {};
    if (!this.ctx) return;
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = volume; this.master.connect(c.destination);
    let seed = 1;
    const noise = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; };
    // low-passed noise for engine / wind
    let lp = 0, lp2 = 0;
    const rumble = buffer(c, 2, () => { lp += (noise() - lp) * 0.08; return lp * 3.2; });
    const roar = buffer(c, 2, () => { lp2 += (noise() - lp2) * 0.35; return lp2 * 1.6; });
    const whine = buffer(c, 1, (t) => 0.18 * Math.sin(2 * Math.PI * 900 * t) + 0.08 * Math.sin(2 * Math.PI * 1830 * t) + 0.05 * noise());
    const gun = buffer(c, 0.5, (t) => { const ph = (t * 100) % 1; return (ph < 0.45 ? 1 : 0.35) * noise() * 0.9; });
    const growl = buffer(c, 1, (t) => 0.35 * (0.55 + 0.45 * Math.sin(2 * Math.PI * 20 * t)) *
      (Math.sin(2 * Math.PI * 400 * t) + 0.5 * Math.sin(2 * Math.PI * 800 * t) + 0.25 * Math.sin(2 * Math.PI * 1200 * t)));
    const lockTone = buffer(c, 1, (t) => 0.4 * Math.sin(2 * Math.PI * 1600 * t));
    const beeps = (f, hz, duty) => buffer(c, 1, (t) => ((t * hz) % 1 < duty ? 0.4 * Math.sin(2 * Math.PI * f * t) : 0));
    const warble = buffer(c, 1, (t) => 0.4 * Math.sin(2 * Math.PI * ((t * 12) % 1 < 0.5 ? 1100 : 1500) * t));
    this.buffers = {
      engine: rumble, afterburner: roar, whine, gun, growl, lock_tone: lockTone,
      rwr_lock: beeps(1000, 4, 0.5), rwr_launch: warble,
      rwr_new: buffer(c, 0.35, (t) => ((t * 10) % 1 < 0.5 ? 0.4 * Math.sin(2 * Math.PI * 1200 * t) : 0)),
      launch: buffer(c, 1.6, (t) => { lp2 += (noise() - lp2) * 0.25; return lp2 * 2.2 * Math.exp(-t * 1.6) * Math.min(1, t * 30); }),
      hit: buffer(c, 0.25, (t) => noise() * Math.exp(-t * 18)),
      // a round striking metal: a sharp click and a short, unharmonic ring
      clank: buffer(c, 0.3, (t) => 0.55 * noise() * Math.exp(-t * 140) +
        0.32 * (Math.sin(2 * Math.PI * 1870 * t) + 0.7 * Math.sin(2 * Math.PI * 2960 * t) + 0.45 * Math.sin(2 * Math.PI * 4410 * t + 1)) * Math.exp(-t * 26)),
      explosion: buffer(c, 2.5, (t) => { lp += (noise() - lp) * 0.05; return lp * 6 * Math.exp(-t * 1.5) * Math.min(1, t * 80); }),
      // added: wind and buffet, other jets flying by, missiles whooshing past, the sonic boom, chimes
      wind: buffer(c, 2, () => { lp2 += (noise() - lp2) * 0.12; return lp2 * 2.4; }),
      flyby: buffer(c, 2, () => { lp += (noise() - lp) * 0.2; return lp * 2.6; }),
      whoosh: buffer(c, 1, () => { lp2 += (noise() - lp2) * 0.5; return lp2 * 1.4; }),
      boom: buffer(c, 1.4, (t) => { lp += (noise() - lp) * 0.06; return (lp * 7 + 0.6 * Math.sin(2 * Math.PI * 38 * t)) * Math.exp(-t * 3.2) * Math.min(1, t * 400); }),
      splash: buffer(c, 0.7, (t) => 0.3 * Math.sin(2 * Math.PI * (t < 0.18 ? 880 : 1320) * t) * Math.exp(-((t < 0.18 ? t : t - 0.18)) * 5)),
      medal: buffer(c, 1.1, (t) => { const f = t < 0.15 ? 784 : t < 0.3 ? 988 : 1175; const t0 = t < 0.15 ? t : t < 0.3 ? t - 0.15 : t - 0.3;
        return 0.28 * (Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(4 * Math.PI * f * t)) * Math.exp(-t0 * 4); }),
    };
    // the cockpit sounds (stage 5.4): the warning tones, the radio's key click, hiss and squelch tail
    let hp = 0, hb = 0;
    const band = (k) => { hp += (noise() - hp) * 0.45; hb += (hp - hb) * 0.06; return (hp - hb) * k; };    // roughly 300-3000 Hz
    Object.assign(this.buffers, {
      caution: buffer(c, 0.42, (t) => (t < 0.14 || (t > 0.2 && t < 0.34) ? 0.3 * Math.sin(2 * Math.PI * (t < 0.17 ? 1040 : 820) * t) * Math.min(1, (t % 0.2) * 200) : 0)),
      hiss: buffer(c, 1, () => band(1.6)),
      rclick: buffer(c, 0.06, (t) => band(3) * Math.exp(-t * 90)),
      squelch: buffer(c, 0.3, (t) => band(2.4) * Math.exp(-t * 11) * Math.min(1, t * 300)),
      // afterburner crackle: sharp pops at random, some bigger than others
      crackle: (() => { let env = 0, amp = 0, l3 = 0; return buffer(c, 2, () => {
        if (Math.random() < 32 / RATE) { env = 1; amp = 0.4 + Math.random() * 0.9; }
        env *= 0.9965; l3 += (noise() - l3) * 0.5; return l3 * env * amp * 2.2; }); })(),
    });
    // the own jet's engine sounds go through the cabin filter
    this.cabin = c.createBiquadFilter(); this.cabin.type = 'lowpass'; this.cabin.frequency.value = 9000; this.cabin.Q.value = 0.5;
    this.cabin.connect(this.master);
    this.noise = noise; this.jetKey = null;
    this.volume = volume;
  }
  // the engine buffers of a jet (made once per type): its whine and its roar; a propeller's drone
  setJet(spec) {
    const key = (spec && (ENGINES[spec.id] ? spec.id : ENGINES[spec.model] ? spec.model : null)) || 'f16';
    if (key === this.jetKey || !this.ctx) return;
    this.jetKey = key;
    const e = ENGINES[key], c = this.ctx, noise = this.noise;
    this.engine = e;
    if (!this.buffers['whine_' + key]) {
      const f = Math.round(e.whine), f2 = f + 2, twin = e.twin;
      this.buffers['whine_' + key] = buffer(c, 1, (t) => {
        const a = Math.sin(2 * Math.PI * f * t) + 0.45 * Math.sin(2 * Math.PI * 2 * f * t) + 0.12 * Math.sin(2 * Math.PI * 3 * f * t + 1);
        const b = twin ? Math.sin(2 * Math.PI * f2 * t) + 0.45 * Math.sin(2 * Math.PI * 2 * f2 * t) : 0;
        return (twin ? 0.11 : 0.17) * (a + b) + 0.05 * noise();
      });
      let lp = 0, lp2 = 0;
      this.buffers['rumble_' + key] = buffer(c, 2, () => { lp += (noise() - lp) * e.rumble; lp2 += (lp - lp2) * 0.5; return lp2 * (3.3 / Math.sqrt(e.rumble / 0.08)); });
      if (e.prop) {
        const fp = e.prop;
        this.buffers['prop_' + key] = buffer(c, 1, (t) => {
          const ph = (t * fp) % 1;                           // a blade passing: a sharp pressure pulse
          return 0.5 * (Math.exp(-ph * 9) - 0.12) * (0.85 + 0.15 * Math.sin(2 * Math.PI * 3 * t)) + 0.04 * noise();
        });
      }
    }
    // the running loops of the old jet stop; the next update starts the new ones
    for (const n of ['engine', 'whine', 'prop']) {
      const l = this.loops[n];
      if (l) { try { l.s.stop(); } catch (err) { /* already stopped */ } delete this.loops[n]; }
    }
    this.buffers.engine = this.buffers['rumble_' + key];
    this.buffers.whine = this.buffers['whine_' + key];
    this.buffers.prop = this.buffers['prop_' + key] || null;
  }
  // a radio transmission: the key clicks, a faint hiss while it lasts, then the squelch tail
  radio(seconds) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), g = c.createGain();
    this.play('rclick', 0.5);
    s.buffer = this.buffers.hiss; s.loop = true; g.gain.value = 0;
    g.gain.setTargetAtTime(0.05, t + 0.03, 0.02); g.gain.setTargetAtTime(0, t + seconds, 0.02);
    s.connect(g).connect(this.master); s.start(t); s.stop(t + seconds + 0.3);
    this.play('squelch', 0.32, 1, seconds);
  }
  resume() { if (this.ctx && this.ctx.state !== 'running') this.ctx.resume(); }
  setVolume(v) { this.volume = v; if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); }
  play(name, volume = 1, rate = 1, delay = 0) {
    if (!this.ctx || !this.buffers[name]) return;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = this.buffers[name]; s.playbackRate.value = rate; g.gain.value = volume;
    s.connect(g).connect(this.master); s.start(this.ctx.currentTime + delay);
  }
  loop(name, on, volume = 1, rate = 1) {
    if (!this.ctx) return;
    let l = this.loops[name];
    if (!l && !on) return;
    if (!l) {
      if (!this.buffers[name]) return;
      const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
      s.buffer = this.buffers[name]; s.loop = true; g.gain.value = 0;
      s.connect(g).connect(CABIN.has(name) ? this.cabin : this.master); s.start();
      l = this.loops[name] = { s, g };
    }
    const t = this.ctx.currentTime;
    l.g.gain.setTargetAtTime(on ? volume : 0, t, 0.05);
    if (on) l.s.playbackRate.setTargetAtTime(rate, t, 0.1);
  }
  stopAll() { for (const k of Object.keys(this.loops)) this.loop(k, false); }
  handleEvent(kind, d, player) {
    if (!this.ctx || !player) return;
    if (kind === 'launch' && d.shooter === player) this.play('launch', d.missile && d.missile.ag ? 0.35 : 0.8);
    else if (kind === 'ghit' && d.shooter === player) this.play('hit', 0.3);
    else if (kind === 'explosion') {
      const dist = len(sub(d.pos, player.pos));
      if (dist < 12000) this.play('explosion', Math.max(0.15, 1 - dist / 12000), 0.8 + 0.3 * Math.random());
    } else if (kind === 'tankfire') {                    // the guns of a tank battle, a dull thump from far away
      const dist = len(sub(d.pos, player.pos)), now = performance.now();
      if (dist < 6000 && now - (this.thumpT || 0) > 110) { this.thumpT = now; this.play('explosion', 0.32 * (1 - dist / 6000) ** 1.5 * (d.small ? 0.5 : 1), 1.35 + 0.3 * Math.random()); }
    } else if (kind === 'kill' && d.weapon !== 'crash' && d.victim && !d.victim.crashed) {    // a jet blown apart
      const dist = len(sub(d.victim.pos, player.pos));
      if (dist < 12000) this.play('explosion', Math.max(0.2, 1 - dist / 12000), 0.7 + 0.2 * Math.random());
      if (d.killer === player && d.victim !== player) this.play('splash', 0.6);
    } else if (kind === 'hit' && (d.target === player || d.shooter === player)) {
      this.play('hit', d.missile ? 0.7 : 0.45);
      // gun rounds on metal: a clank (not more often than ~25 times a second)
      const now = performance.now();
      if (!d.missile && now - (this.clankT || 0) > 40) { this.clankT = now; this.play('clank', d.target === player ? 0.6 : 0.5, (d.target === player ? 0.75 : 0.95) + 0.2 * Math.random()); }
    }
    else if (kind === 'kill' && d.killer === player && d.victim !== player) this.play('splash', 0.6);         // (a crash: no blast in the air)
    else if (kind === 'medal') this.play('medal', 0.7);
  }
  // the main menu's film (cinema.js): the jet on screen is heard from the camera, quieter with distance, its pitch
  // shifted as it closes or goes away; other jets pass by, missiles whoosh.  Half as loud as a match.
  film(jet, world, ear, dt) {
    if (!this.ctx) return;
    const pe = this.filmEar || ear, ev = dt > 0 ? mul(sub(ear, pe), 1 / dt) : V();
    this.filmEar = ear.clone ? ear.clone() : V(ear.x, ear.y, ear.z);
    if (!jet || !jet.alive) { this.stopAll(); return; }
    this.setJet(jet.spec);
    this.cabin.frequency.setTargetAtTime(9000, this.ctx.currentTime, 0.08);
    const d = len(sub(jet.pos, ear)), k = 0.5 * Math.min(1, 70 / (d + 20)), los = norm(sub(jet.pos, ear), V(0, 1, 0));
    const dop = Math.max(0.6, Math.min(1.6, 1 + -dot(sub(jet.vel, ev), los) / 340));
    const e = jet.fm.engine, e1 = Math.min(e, 1), ab = e > 1.0, en = this.engine || ENGINES.f16;
    this.loop('engine', true, (0.35 + 0.35 * e1) * k, (0.6 + 0.6 * e1) * dop);
    this.loop('whine', true, (0.05 + 0.12 * e1) * k * (en.prop ? 0.6 : 1), (0.7 + 0.45 * e1) * dop);
    if (en.prop) this.loop('prop', true, (0.18 + 0.3 * e1) * k, (0.75 + 0.25 * e1) * dop); else this.loop('prop', false);
    this.loop('afterburner', ab, 0.55 * k, dop);
    this.loop('crackle', ab && en.crackle > 0, 0.3 * en.crackle * k);
    this.loop('gun', jet.gun.firing, 0.8 * k);
    let best = null, bd = 700;
    for (const a of world.aircraft) { if (a === jet || !a.alive || a.isPlayer) continue; const dd = len(sub(a.pos, ear)); if (dd < bd) { bd = dd; best = a; } }
    if (best) {
      const l2 = norm(sub(best.pos, ear)), closing = -dot(sub(best.vel, ev), l2), kk = 1 - bd / 700;
      this.loop('flyby', true, 0.4 * kk * kk * (best.trigger ? 1.3 : 1), Math.max(0.55, Math.min(1.7, 1 + closing / 420)));
      this.loop('gun', jet.gun.firing || (best.gun.firing && bd < 500), 0.8 * Math.max(k, best.gun.firing ? 0.5 * kk : 0));
    } else this.loop('flyby', false);
    let md = 500;
    for (const m of world.missiles) if (m.alive) md = Math.min(md, len(sub(m.pos, ear)));
    this.loop('whoosh', md < 500, 0.4 * (1 - md / 500) ** 2, 1.4);
    for (const n of ['growl', 'lock_tone', 'rwr_launch', 'rwr_lock', 'wind']) this.loop(n, false);
  }
  // the film's events: launches, hits and blasts heard from the camera
  filmEvent(kind, d, ear) {
    if (!this.ctx) return;
    const at = kind === 'launch' ? d.shooter && d.shooter.pos : kind === 'hit' ? d.target && d.target.pos : null;
    if (at) {
      const k = 0.5 * Math.min(1, 120 / (len(sub(at, ear)) + 40));
      if (kind === 'launch') this.play('launch', 0.9 * k);
      else if (!d.missile) { const now = performance.now(); if (now - (this.clankT || 0) > 40) { this.clankT = now; this.play('clank', k, 0.9 + 0.2 * Math.random()); } }
      return;
    }
    if (kind === 'explosion' || kind === 'kill') this.handleEvent(kind, kind === 'kill' ? { ...d, killer: null } : d, { pos: ear });
  }
  // inside: the camera is in the cockpit (the engine is muffled, the whine comes through the airframe)
  update(player, paused, world = null, listener = null, inside = false) {
    if (!this.ctx) return;
    if (!player || !player.alive || paused) { this.stopAll(); return; }
    this.setJet(player.spec);
    const t = this.ctx.currentTime;
    this.cabin.frequency.setTargetAtTime(inside ? 1800 : 9000, t, 0.08);
    const e = player.fm.engine, e1 = Math.min(e, 1), ab = e > 1.0, en = this.engine || ENGINES.f16;
    this.loop('engine', true, (0.35 + 0.35 * e1) * (inside ? 1.15 : 1), 0.6 + 0.6 * e1);
    this.loop('whine', true, (0.05 + 0.12 * e1) * (en.prop ? 0.6 : 1), 0.7 + 0.45 * e1);
    if (en.prop) this.loop('prop', true, 0.18 + 0.3 * e1, 0.75 + 0.25 * e1);
    this.loop('afterburner', ab, inside ? 0.45 : 0.55);
    this.loop('crackle', ab && en.crackle > 0, 0.3 * en.crackle * (inside ? 0.6 : 1));
    this.loop('gun', player.gun.firing, 0.8);
    const sp = player.selectedSpec, tone = sp && sp.guidance === IR ? player.irSeeker.tone() : 'none';
    this.loop('growl', tone === 'growl', 0.22);
    this.loop('lock_tone', tone === 'lock', 0.25);
    const level = player.rwr.maxLevel;
    // missile warning: the warble speeds up as the nearest missile closes in
    const near = player.rwr.incoming.length ? player.rwr.incoming[0].dist : 1e9;
    this.loop('rwr_launch', level >= 3, 0.45, 1 + 0.8 * Math.max(0, Math.min(1, (8000 - near) / 8000)));
    this.loop('rwr_lock', level === 2, 0.3);
    // wind over the canopy rises with the airspeed, and buffets at a high angle of attack
    const ias = player.fm.ias || 0, aoa = Math.abs(player.fm.alpha || 0) * 57.3;
    const wind = Math.min(1, Math.max(0, (ias - 50) / 320)) * 0.22 + Math.min(1, Math.max(0, (aoa - 14) / 16)) * 0.25 * Math.min(1, ias / 120);
    this.loop('wind', wind > 0.01, wind, 0.55 + Math.min(1, ias / 500) * 0.7);
    // sonic boom when the player goes through Mach 1 (either way), not more than once every few seconds
    const sup = player.fm.mach >= 1;
    if (this.prevSup !== undefined && sup !== this.prevSup && performance.now() - (this.boomT || 0) > 4000) { this.play('boom', 0.7); this.boomT = performance.now(); }
    this.prevSup = sup;
    if (world) {
      // other jets passing close: engine roar from where they are, pitch shifted by their closing speed (Doppler)
      const ear = listener || player.pos;
      let best = null, bd = 900;
      for (const a of world.aircraft) {
        if (a === player || !a.alive) continue;
        const d = len(sub(a.pos, ear));
        if (d < bd) { bd = d; best = a; }
      }
      if (best) {
        const los = norm(sub(best.pos, ear)), closing = -dot(sub(best.vel, player.vel), los);
        const k = 1 - bd / 900;
        this.loop('flyby', true, 0.75 * k * k * (0.5 + 0.5 * Math.min(1, best.engineSetting)), Math.max(0.55, Math.min(1.7, 1 + closing / 420)));
      } else this.loop('flyby', false);
      // a missile flying close by
      let md = 500;
      for (const m of world.missiles) if (m.alive && m.shooter !== player) md = Math.min(md, len(sub(m.pos, ear)));
      this.loop('whoosh', md < 500, 0.6 * (1 - md / 500) ** 2, 1.4);
    }
    if (player.rwr.newSearch && !this.prevNew) this.play('rwr_new', 0.3);
    this.prevNew = player.rwr.newSearch;
  }
}
