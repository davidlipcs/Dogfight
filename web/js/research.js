// Research (War Thunder plan, stage 4.1): the jets you can fly.  Everybody picks two jets free (the first two
// you take off in become yours); the rest are bought with research points (KP), which come from flying: an air
// kill is 100 KP, so about ten kills buy a new jet.  Every jet you own can get a few small, realistic
// modifications (the kind real air forces fit: an engine upgrade, a newer radar, more countermeasures, a better
// G-suit), each bought once - nothing turns a jet into something it is not.
// The trainers (no weapons) are open to everybody; test flight lets you try any jet.
// Kept in this browser like the hangar; part of the save file (every 'dogfight-' key is).
import { AIRCRAFT, TRAINERS } from './specs.js';
const KEY = 'dogfight-research';

export const FREE_PICKS = 2;
export const KP_KILL = 100;
// ground targets (ground.js UNITS kinds)
export const KP_GROUND = { tank: 30, truck: 15, sam: 40, aaa: 30, radar: 30, hangar: 50 };
export const jetPrice = (k) => (TRAINERS[k] ? 0 : 1000);
// what a player who already flew before this update gets for it: his old points, two thirds (about what the
// same kills would give now)
const VETERAN_RATE = 0.6;

// the modifications: small steps, as on real jets; `apply` changes a copy of the spec
export const JET_MODS = [
  { id: 'engine', name: 'Hajtómű-modernizálás', desc: '+4% tolóerő (mint az F110 EFE vagy az F135 ECU csomag)', price: 400,
    apply: (s) => ({ ...s, thrustDry: s.thrustDry * 1.04, thrustAb: s.thrustAb * 1.04 }) },
  { id: 'radar', name: 'Radar-modernizálás', desc: '+12% felderítési és lock-távolság (új processzor vagy AESA antenna)', price: 400,
    apply: (s) => (s.radar ? { ...s, radar: { ...s.radar, searchRange: s.radar.searchRange * 1.12, lockRange: s.radar.lockRange * 1.12 } } : s) },
  { id: 'ew', name: 'Önvédelmi csomag', desc: '+50% flare és chaff (pót-szórók a szárnytőnél)', price: 250,
    apply: (s) => ({ ...s, cm: { ...s.cm, flares: Math.round(s.cm.flares * 1.5), chaff: Math.round(s.cm.chaff * 1.5) } }) },
  { id: 'gsuit', name: 'Új G-ruha', desc: '+0,5 G, mielőtt elszürkül a kép (teljes testes ruha, mint az ATAGS)', price: 250,
    apply: (s) => ({ ...s, gLocG: (s.gLocG ?? 8.2) + 0.5 }) },
];

const FRESH = () => ({ kp: 0, free: FREE_PICKS, owned: {}, mods: {}, seeded: false });

export class Research {
  // earned: the hangar's lifetime points (for the one-off credit of an old save)
  constructor(earned = 0) {
    this.data = FRESH();
    try { Object.assign(this.data, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* private mode */ }
    if (!this.data.seeded) {
      this.data.seeded = true;
      this.veteranKp = Math.round((earned || 0) * VETERAN_RATE);
      this.data.kp += this.veteranKp;
      this.save();
    }
    this.listeners = [];
  }
  save() {
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) { /* private mode */ }
    for (const f of this.listeners || []) f();
  }
  saveSoon() { clearTimeout(this.t); this.t = setTimeout(() => this.save(), 400); }
  onChange(f) { this.listeners.push(f); }
  get kp() { return this.data.kp; }
  get free() { return this.data.free; }
  owns(k) { return !!TRAINERS[k] || !!this.data.owned[k]; }
  ownedList() { return Object.keys(this.data.owned).filter((k) => AIRCRAFT[k]); }
  // what the menu shows for a jet: 'own', 'free' (one of the free picks is left) or 'locked'
  status(k) { return this.owns(k) ? 'own' : this.data.free > 0 ? 'free' : 'locked'; }
  add(n) { if (n > 0) { this.data.kp += Math.round(n); this.saveSoon(); } }
  // one of the two free jets
  pickFree(k) {
    if (this.owns(k) || this.data.free <= 0 || !(AIRCRAFT[k] || TRAINERS[k])) return false;
    this.data.owned[k] = true; this.data.free--; this.save(); return true;
  }
  buy(k) {
    const p = jetPrice(k);
    if (this.owns(k) || this.data.kp < p || !(AIRCRAFT[k] || TRAINERS[k])) return false;
    this.data.kp -= p; this.data.owned[k] = true; this.save(); return true;
  }
  hasMod(k, id) { return !!(this.data.mods[k] && this.data.mods[k][id]); }
  buyMod(k, id) {
    const m = JET_MODS.find((x) => x.id === id);
    if (!m || !this.owns(k) || this.hasMod(k, id) || this.data.kp < m.price) return false;
    this.data.kp -= m.price; (this.data.mods[k] || (this.data.mods[k] = {}))[id] = true; this.save(); return true;
  }
  // the jet with its modifications (a copy: the base spec stays as it is)
  apply(spec, k) {
    let s = spec;
    for (const m of JET_MODS) if (this.hasMod(k, m.id)) s = m.apply(s);
    return s;
  }
}
