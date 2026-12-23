// Combat tasks (War Thunder plan, stage 5.1).
//  * daily tasks: three new ones every day (an easy, a medium and a hard one), picked from the date, so
//    everybody who flies on the same day has the same three; the progress is kept in this browser
//  * challenges in the match: now and then a short task with a time limit ("2 kills in 2:30")
// Rewards: research points (KP, research.js); the hard daily task also unlocks the next emblem or paint scheme
// of the paint shop (REWARDS).  Only real matches count: the game does not report the tutorial, the benchmark,
// the test flight or the walk around the base.
const KEY = 'dogfight-tasks';

export const TIERS = [
  { id: 'easy', name: 'Könnyű', kp: 100 },
  { id: 'medium', name: 'Közepes', kp: 200 },
  { id: 'hard', name: 'Nehéz', kp: 300 },
];
// what the hard tasks unlock, one after the other; after the last one they pay KP_EXTRA more
export const REWARDS = [
  { kind: 'emblem', id: 'wings', name: 'Pilótaszárny embléma' },
  { kind: 'paint', id: 'ace-black', name: 'Fekete ász festés' },
  { kind: 'emblem', id: 'eagle', name: 'Sas embléma' },
  { kind: 'paint', id: 'arctic', name: 'Sarkvidéki agresszor festés' },
  { kind: 'emblem', id: 'crown', name: 'Korona embléma' },
  { kind: 'emblem', id: 'target', name: 'Mesterlövész embléma' },
];
const KP_EXTRA = 150;
export const LOCKED_EMBLEMS = REWARDS.filter((r) => r.kind === 'emblem').map((r) => r.id);
export const LOCKED_PAINTS = REWARDS.filter((r) => r.kind === 'paint').map((r) => r.id);

const STEALTH = ['f22', 'f35', 'su57', 'j20'];
// ev: the game event that moves a task on ('kill', 'ground', 'evade', 'rearm', 'duel', 'wave', 'time');
// ok(e): does this event count; add(e): how much it adds (default 1); set(e): progress = the best value so far;
// n: the goal; unit 's': seconds (shown in minutes when long); group: at most one 'ground' task a day
const DAILY = {
  easy: [
    { id: 'kills3', text: 'Lőj le 3 ellenséges gépet', ev: 'kill', n: 3 },
    { id: 'fox2', text: 'Lőj le egy gépet hőkövető rakétával', ev: 'kill', n: 1, ok: (e) => e.weapon === 'AIM-9M' },
    { id: 'evade1', text: 'Kerülj ki egy rád kilőtt rakétát', ev: 'evade', n: 1 },
    { id: 'fly10', text: 'Repülj 10 percet (bármelyik módban)', ev: 'time', n: 600, unit: 's', add: (e) => e.dt },
    { id: 'home', text: 'Szállj le a bázison, és fegyverezz újra', ev: 'rearm', n: 1 },
    { id: 'ground3', text: 'Semmisíts meg 3 földi célt (Csapásmérés)', ev: 'ground', n: 3, group: 'ground' },
    { id: 'wave2', text: 'Érd el a 2. hullámot', ev: 'wave', n: 2, set: (e) => e.wave },
  ],
  medium: [
    { id: 'gun3', text: 'Lőj le 3 gépet gépágyúval', ev: 'kill', n: 3, ok: (e) => e.gun },
    { id: 'fox3x2', text: 'Lőj le 2 gépet radaros rakétával', ev: 'kill', n: 2, ok: (e) => e.weapon === 'AIM-120A' },
    { id: 'radar', text: 'Bombázz le egy radarállomást (Csapásmérés)', ev: 'ground', n: 1, ok: (e) => e.kind === 'radar', group: 'ground' },
    { id: 'sam2', text: 'Semmisíts meg 2 légvédelmi állást (Csapásmérés)', ev: 'ground', n: 2, ok: (e) => e.kind === 'sam' || e.kind === 'aaa', group: 'ground' },
    { id: 'super60', text: 'Repülj 60 másodpercet hangsebesség felett', ev: 'time', n: 60, unit: 's', add: (e) => (e.mach >= 1 ? e.dt : 0) },
    { id: 'low30', text: 'Repülj 30 másodpercet 150 m alatt, 600 km/h felett', ev: 'time', n: 30, unit: 's', add: (e) => (e.agl < 150 && e.kmh > 600 ? e.dt : 0) },
    { id: 'duel1', text: 'Nyerj meg egy párbajt (Párbaj 1v1)', ev: 'duel', n: 1 },
    { id: 'evade3', text: 'Kerülj ki 3 rád kilőtt rakétát', ev: 'evade', n: 3 },
    { id: 'kills5', text: 'Lőj le 5 ellenséges gépet', ev: 'kill', n: 5 },
  ],
  hard: [
    { id: 'streak3', text: 'Lőj le 3 gépet egyetlen életen belül', ev: 'kill', n: 3, set: (e) => e.streak },
    { id: 'kills10', text: 'Lőj le 10 ellenséges gépet', ev: 'kill', n: 10 },
    { id: 'gun5', text: 'Lőj le 5 gépet gépágyúval', ev: 'kill', n: 5, ok: (e) => e.gun },
    { id: 'stealth', text: 'Lőj le egy lopakodó gépet (F-22, F-35, Szu-57 vagy J-20)', ev: 'kill', n: 1, ok: (e) => STEALTH.includes(e.victim) },
    { id: 'hardkill', text: 'Lőj le 3 gépet Nehéz vagy Ász fokozaton', ev: 'kill', n: 3, ok: (e) => e.diff === 'hard' || e.diff === 'ace' },
    { id: 'wave4', text: 'Érd el a 4. hullámot Túlélés módban', ev: 'wave', n: 4, ok: (e) => e.scen === 'survival', set: (e) => e.wave },
    { id: 'ground8', text: 'Semmisíts meg 8 földi célt (Csapásmérés)', ev: 'ground', n: 8, group: 'ground' },
  ],
};
export const ALL_DAILY = [...DAILY.easy, ...DAILY.medium, ...DAILY.hard];

// the day in this browser's time zone, e.g. 2026-12-12
export function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
// the three tasks of a day: the same for every player (a hash of the date picks them)
export function dailyIds(day) {
  let h = 2166136261;
  for (const ch of `dogfight-${day}`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  const next = () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  const out = [];
  for (const tier of ['easy', 'medium', 'hard']) {
    const list = DAILY[tier].filter((t) => !(t.group && out.some((o) => o.group === t.group)));
    out.push(list[Math.floor(next() * list.length)]);
  }
  return out.map((t) => t.id);
}
const def = (id) => ALL_DAILY.find((t) => t.id === id);
// "4:10" for seconds, the count otherwise
export function amount(t, v) {
  if (t.unit !== 's') return String(Math.floor(v));
  const s = Math.floor(v);
  return t.n >= 120 ? `${Math.floor(s / 60)}/${t.n / 60} perc` : `${s}/${t.n} mp`;
}
export const progressText = (t, have) => (t.unit === 's' ? amount(t, Math.min(have, t.n)) : `${Math.min(Math.floor(have), t.n)}/${t.n}`);

const FRESH = () => ({ day: '', ids: [], prog: [0, 0, 0], done: [false, false, false], unlocked: [], total: 0 });

export class Tasks {
  constructor() {
    this.data = FRESH();
    try { Object.assign(this.data, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* private mode */ }
    if (!Array.isArray(this.data.unlocked)) this.data.unlocked = [];
    this.listeners = []; this.dirtyT = 0;
    this.roll();
  }
  save() {
    this.dirtyT = 0;
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) { /* private mode, full */ }
    for (const f of this.listeners) f();
  }
  onChange(f) { this.listeners.push(f); }
  // a new day: three new tasks (the rewards stay)
  roll() {
    const day = dayKey();
    if (this.data.day === day && this.data.ids.length === 3 && this.data.ids.every(def)) return;
    Object.assign(this.data, { day, ids: dailyIds(day), prog: [0, 0, 0], done: [false, false, false] });
    this.save();
  }
  // today's tasks for the menu
  today() {
    this.roll();
    return this.data.ids.map((id, i) => ({ ...def(id), tier: TIERS[i], have: this.data.prog[i], done: this.data.done[i] }));
  }
  unlocked(id) { return this.data.unlocked.includes(id); }
  grant(id) { if (this.unlocked(id)) return false; this.data.unlocked.push(id); this.save(); return true; }
  nextReward() { return REWARDS.find((r) => !this.unlocked(r.id)) || null; }
  // time until the next day's tasks, e.g. "7 ó 12 p"
  static untilTomorrow(now = new Date()) {
    const t = new Date(now); t.setHours(24, 0, 0, 0);
    const m = Math.max(1, Math.round((t - now) / 60000));
    return m >= 60 ? `${Math.floor(m / 60)} ó ${m % 60} p` : `${m} p`;
  }
  // a game event: moves today's tasks on; returns what the player should see
  // ([{ kind: 'prog' | 'done', text, have, n, kp, reward, tier }])
  note(ev, e = {}) {
    this.roll();
    const out = [], d = this.data;
    d.ids.forEach((id, i) => {
      const t = def(id);
      if (d.done[i] || t.ev !== ev || (t.ok && !t.ok(e))) return;
      const before = d.prog[i];
      if (t.set) d.prog[i] = Math.max(before, Number(t.set(e)) || 0);
      else d.prog[i] = before + (t.add ? Math.max(0, Number(t.add(e)) || 0) : 1);
      if (d.prog[i] === before) return;
      if (d.prog[i] >= t.n) {
        d.done[i] = true; d.total = (d.total || 0) + 1;
        let kp = TIERS[i].kp, reward = null;
        if (i === 2) { reward = this.nextReward(); if (reward) d.unlocked.push(reward.id); else kp += KP_EXTRA; }
        out.push({ kind: 'done', text: t.text, kp, reward, tier: TIERS[i] });
        this.save();
      } else if (!t.add) {                           // counted things say so; time tasks only when done
        out.push({ kind: 'prog', text: t.text, have: d.prog[i], n: t.n });
        this.save();
      } else if ((this.dirtyT += e.dt || 0) > 5) this.save();
    });
    return out;
  }
}
// one store for the whole page (the menu, the paint shop and the game share it)
let store = null;
export function taskStore() { return store || (store = new Tasks()); }

// ---------------------------------------------------------------- challenges in the match
// need: 'air' (enemy jets in the air) or 'ground' (ground targets standing); t: seconds to do it
const LIVE = [
  { id: 'two', text: 'Lőj le 2 gépet', ev: 'kill', n: 2, t: 150, kp: 100, need: 'air' },
  { id: 'gun', text: 'Lőj le egy gépet gépágyúval', ev: 'kill', n: 1, t: 120, kp: 100, need: 'air', ok: (e) => e.gun },
  { id: 'fox2', text: 'Lőj le egy gépet hőkövető rakétával', ev: 'kill', n: 1, t: 120, kp: 80, need: 'air', ok: (e) => e.weapon === 'AIM-9M' },
  { id: 'evade', text: 'Kerüld ki a következő rád kilőtt rakétát', ev: 'evade', n: 1, t: 180, kp: 80, need: 'air', failOn: 'missilehit' },
  { id: 'gnd3', text: 'Semmisíts meg 3 földi célt', ev: 'ground', n: 3, t: 150, kp: 100, need: 'ground' },
  { id: 'aaa', text: 'Hallgattass el egy légvédelmi állást', ev: 'ground', n: 1, t: 150, kp: 100, need: 'ground', ok: (e) => e.kind === 'sam' || e.kind === 'aaa' },
];
export const LIVE_FIRST = 45, LIVE_GAP = 100;

export class LiveChallenges {
  constructor(rnd = Math.random) { this.rnd = rnd; this.cur = null; this.wait = LIVE_FIRST; this.last = null; this.won = 0; }
  // ctx: { air, ground, flying } - what the match has now; returns an event for the game or null
  step(dt, ctx) {
    const c = this.cur;
    if (c) {
      // nothing to shoot (between two waves): the clock waits; for long, the challenge is called off
      if ((c.need === 'air' && !ctx.air) || (c.need === 'ground' && !ctx.ground)) {
        c.idle = (c.idle || 0) + dt;
        if (c.idle > 25) { this.cur = null; this.wait = LIVE_GAP; return { kind: 'cancel', text: c.text }; }
        return null;
      }
      c.idle = 0; c.left -= dt;
      if (c.left <= 0) { this.cur = null; this.wait = LIVE_GAP; return { kind: 'fail', text: c.text, why: 'time' }; }
      return null;
    }
    if (!ctx.flying) return null;
    this.wait -= dt;
    if (this.wait > 0) return null;
    const pool = LIVE.filter((x) => x.id !== this.last && ((x.need === 'air' && ctx.air) || (x.need === 'ground' && ctx.ground)));
    if (!pool.length) { this.wait = 10; return null; }
    const x = pool[Math.floor(this.rnd() * pool.length)];
    this.cur = { ...x, have: 0, left: x.t };
    this.last = x.id;
    return { kind: 'start', text: x.text, n: x.n, t: x.t, kp: x.kp };
  }
  note(ev, e = {}) {
    const c = this.cur;
    if (!c) return null;
    if (c.failOn === ev) { this.cur = null; this.wait = LIVE_GAP; return { kind: 'fail', text: c.text, why: 'hit' }; }
    if (c.ev !== ev || (c.ok && !c.ok(e))) return null;
    c.have++;
    if (c.have < c.n) return { kind: 'lprog', text: c.text, have: c.have, n: c.n };
    this.cur = null; this.wait = LIVE_GAP; this.won++;
    return { kind: 'win', text: c.text, kp: c.kp, score: 150 + 50 * c.n };
  }
  // for the HUD: the task, how far, the time left
  info() { const c = this.cur; return c ? { text: c.text, have: c.have, n: c.n, left: Math.max(0, c.left), t: c.t } : null; }
}
