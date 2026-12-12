// Procedural WebAudio sounds (port of dogfight/audio.py): engine, afterburner, gun, Sidewinder growl /
// lock tone, RWR tones, launch, hits and explosions.  Created on the first click (browser autoplay rules).
import { IR } from './specs.js';
import { len, sub, dot, norm } from './util.js';

const RATE = 22050;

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
    this.volume = volume;
  }
  resume() { if (this.ctx && this.ctx.state !== 'running') this.ctx.resume(); }
  setVolume(v) { this.volume = v; if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); }
  play(name, volume = 1, rate = 1) {
    if (!this.ctx) return;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = this.buffers[name]; s.playbackRate.value = rate; g.gain.value = volume;
    s.connect(g).connect(this.master); s.start();
  }
  loop(name, on, volume = 1, rate = 1) {
    if (!this.ctx) return;
    let l = this.loops[name];
    if (!l && !on) return;
    if (!l) {
      const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
      s.buffer = this.buffers[name]; s.loop = true; g.gain.value = 0;
      s.connect(g).connect(this.master); s.start();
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
  update(player, paused, world = null, listener = null) {
    if (!this.ctx) return;
    if (!player || !player.alive || paused) { this.stopAll(); return; }
    const e = player.fm.engine, e1 = Math.min(e, 1);
    this.loop('engine', true, 0.35 + 0.35 * e1, 0.6 + 0.6 * e1);
    this.loop('whine', true, 0.05 + 0.12 * e1, 0.7 + 0.45 * e1);
    this.loop('afterburner', e > 1.0, 0.55);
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
