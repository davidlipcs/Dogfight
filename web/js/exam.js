// Check rides that feel like check rides.
//  * Grader: every manoeuvre is scored the moment it is flown (the take-off, each ring, the G turn, the
//    touchdown, the radio calls, how an emergency was handled), with a popup on the HUD; at the end a grade sheet
//    with the Hungarian school grade (5 jeles ... 1 elégtelen) and the best result kept as a record.
//  * Incident: the unexpected - a bird strike, an engine fire, a gear that will not lock, a go-around ordered by
//    the tower (another aircraft on the runway), a wave-off at the carrier, a chip light in the back seat.  Each
//    one is something to DO (declare MAYDAY, throttle to idle, pull G to shake the gear down, go around), and the
//    Grader scores how fast and how well.  The career sorties use the same incidents on the way home.
import { V, add, mul, sub, len, clamp, DEG } from './util.js';
import { Aircraft } from './sim.js';
import { TRAINERS, BANDITS } from './specs.js';
import { InstructorPilot } from './autopilot.js';

export const GRADES = [
  { min: 90, n: 5, name: 'Jeles', en: 'EXCELLENT' },
  { min: 75, n: 4, name: 'Jó', en: 'GOOD' },
  { min: 60, n: 3, name: 'Közepes', en: 'FAIR' },
  { min: 45, n: 2, name: 'Elégséges', en: 'PASS' },
  { min: -1, n: 1, name: 'Elégtelen', en: 'UNSAT' },
];
export const gradeOf = (pct) => GRADES.find((g) => pct >= g.min);
// 1 inside [a, b], falling to 0 over `soft` outside it
export const band = (x, a, b, soft) => (x < a ? clamp(1 - (a - x) / soft, 0, 1) : x > b ? clamp(1 - (x - b) / soft, 0, 1) : 1);

// ------------------------------------------------------------------ what the manoeuvres are worth
// the take-off: the speed the wheels left the ground at (to the jet's rotation speed), the distance off the centre line
export function scoreTakeoff({ ias, vRot, offset }) {
  const r = ias / vRot;
  return [
    { label: 'ELEMELKEDÉS', pts: 30 * band(r, 1.0, 1.4, 0.35), max: 30, note: `${Math.round(ias * 3.6)} km/h (ideális ${Math.round(vRot * 3.6)}–${Math.round(vRot * 1.4 * 3.6)})` },
    { label: 'TENGELYEN', pts: 20 * band(Math.abs(offset), 0, 6, 16), max: 20, note: `${Math.abs(offset).toFixed(1)} m a pálya közepétől` },
  ];
}
// a ring: how close to its middle (R: its radius)
export const scoreRing = (off, R) => Math.round(10 * band(off / R, 0, 0.3, 0.7));
// the touchdown: sink rate, where on the runway (m past the threshold), off the centre line, speed to the approach speed
export function scoreLanding({ sink, along, offset, ias, vApp }) {
  const s = sink <= 1.5 ? 40 : sink <= 2.5 ? 32 : sink <= 3.5 ? 22 : sink <= 5 ? 10 : 0;
  return [
    { label: sink <= 1.5 ? 'VAJPUHA LANDOLÁS' : sink <= 3.5 ? 'LANDOLÁS' : 'KEMÉNY LANDOLÁS', pts: s, max: 40, note: `süllyedés ${sink.toFixed(1)} m/s` },
    { label: along < 0 ? 'RÖVID' : along > 1300 ? 'HOSSZÚ' : 'FÖLDETÉRÉSI ZÓNA', pts: 20 * band(along, 120, 900, 600), max: 20, note: `${Math.round(along)} m a küszöb után` },
    { label: 'TENGELYEN', pts: 15 * band(Math.abs(offset), 0, 5, 12), max: 15, note: `${Math.abs(offset).toFixed(1)} m oldalt` },
    { label: 'SEBESSÉG', pts: 15 * band(ias / vApp, 0.78, 1.05, 0.2), max: 15, note: `${Math.round(ias * 3.6)} km/h (ideális ${Math.round(vApp * 0.78 * 3.6)}–${Math.round(vApp * 1.05 * 3.6)})` },
  ];
}
// a radio answer: how many seconds after the question (hinted: the instructor had to tell you the words)
export const scoreReply = (sec, hinted) => (hinted ? 3 : sec <= 6 ? 15 : sec <= 12 ? 11 : sec <= 20 ? 7 : 4);

export class Grader {
  constructor(game, title) { this.g = game; this.title = title; this.items = []; }
  // a scored item: pts of max (max 0: a bonus or, negative, a fault); the popup's colour follows the share
  add(label, pts, max, note = '') {
    pts = Math.round(pts);
    this.items.push({ label, pts, max, note });
    const k = max > 0 ? pts / max : pts >= 0 ? 1 : 0;
    const col = pts < 0 ? 'rgba(255,90,70,0.95)' : k >= 0.85 ? 'rgba(107,255,133,0.95)' : k >= 0.5 ? 'rgba(255,200,64,0.95)' : 'rgba(255,140,90,0.95)';
    const g = this.g;
    if (g && g.hud) {
      g.hud.popup(`${label}  ${pts >= 0 ? '+' : ''}${pts}${max > 0 ? ` / ${max}` : ''}${max > 0 && k >= 0.95 ? '  ★' : ''}`, col);
      if (g.sounds) g.sounds.play(pts < 0 ? 'caution' : 'splash', pts < 0 ? 0.3 : k >= 0.95 ? 0.45 : 0.25);
    }
    return pts;
  }
  addAll(list) { for (const i of list) this.add(i.label, i.pts, i.max, i.note); }
  bonus(label, pts, note = '') { return this.add(label, pts, 0, note); }
  fault(label, pts, note = '') { return this.add(label, -Math.abs(pts), 0, note); }
  get total() { return this.items.reduce((s, i) => s + i.pts, 0); }
  get max() { return this.items.reduce((s, i) => s + i.max, 0); }
  get pct() { return this.max ? clamp(this.total / this.max * 100, 0, 100) : 0; }
  get grade() { return gradeOf(this.pct); }
  // the live line in the lesson panel
  line() {
    if (!this.max) return 'VIZSGAPONT: még nincs pontozott elem';
    const gr = this.grade;
    return `VIZSGAPONT ${Math.max(0, this.total)} / ${this.max} · ${Math.round(this.pct)}% · most: ${gr.name} (${gr.n})`;
  }
  result() { return { title: this.title, pct: Math.round(this.pct), grade: this.grade.n, gradeName: this.grade.name, total: this.total, max: this.max, items: this.items.slice() }; }
}
// the grade sheet (careermode.js shows it after the course): every scored line, the total, the grade, the record
export function sheetHtml(r, best) {
  const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const rows = r.items.map((i) => `<tr class="${i.pts < 0 ? 'bad' : i.max && i.pts >= i.max * 0.95 ? 'top' : ''}"><td>${esc(i.label)}</td><td>${esc(i.note || '')}</td><td>${i.pts >= 0 && !i.max ? '+' : ''}${i.pts}${i.max ? ` / ${i.max}` : ''}</td></tr>`).join('');
  const rec = best === null || best === undefined ? 'első vizsga' : r.pct > best ? `ÚJ REKORD! (eddig ${best}%)` : `rekord: ${best}%`;
  return `<div class="ex-sheet"><div class="ex-grade g${r.grade}"><b>${r.grade}</b><span>${r.gradeName}</span></div>
    <div class="ex-sum"><div class="ex-pct">${r.pct}%</div><div class="hint">${r.total} / ${r.max} pont · ${rec}</div></div></div>
    <table class="ex-table"><tbody>${rows}</tbody></table>`;
}

// ------------------------------------------------------------------ the unexpected
const SAY = {
  bird: 'MADÁRÜTÉS! A hajtómű teljesítménye leesett. Jelents vészhelyzetet (MAYDAY), és térj vissza leszállni!',
  fire: 'TŰZ A HAJTÓMŰBEN! Gázt azonnal alapjáratra (Z), amíg a tűz kialszik – aztán MAYDAY, és vissza a bázisra!',
  gear: 'A FUTÓMŰ NEM ZÁRT! Húzz legalább +2,5 G-t, hogy kiessen és bereteszeljen (pozitív G).',
  goaround: 'ÁTSTARTOLÁS! Gép a pályán – teljes gáz, emelkedj!',
  waveoff: 'WAVE OFF! A jelzőtiszt elküldött – teljes gáz, emelkedj!',
  chip: 'Kigyulladt a CHIP lámpa (fémforgács az olajban). Jelents vészhelyzetet a toronynak: MAYDAY!',
  leak: 'ÜZEMANYAG-SZIVÁRGÁS! Nem jutsz messzire: MAYDAY, és a legrövidebb úton haza!',
};
export const INCIDENT_NAME = { bird: 'madárütés', fire: 'hajtóműtűz', gear: 'beragadt futómű', goaround: 'átstartolás', waveoff: 'wave-off', chip: 'chip lámpa', leak: 'üzemanyag-szivárgás' };

export class Incident {
  // kind: see SAY; opts: grader (scores it), who ('tower' or 'instructor' speaks the Hungarian line), onChange (the
  // panel should redraw), field (the runway for the go-around), carrier (the deck for the wave-off)
  constructor(game, kind, opts = {}) {
    this.g = game; this.kind = kind; this.o = opts; this.grader = opts.grader || null;
    this.t = 0; this.active = false; this.armed = false; this.done = false; this.mayday = false; this.note = '';
  }
  get p() { return this.g.player; }
  // the declaration-type incidents start at once; the gear and the go-around wait for their moment (armed)
  start() {
    const g = this.g, p = this.p, k = this.kind;
    this.t = 0;
    if (k === 'gear' || k === 'goaround' || k === 'waveoff') { this.armed = true; return this; }
    this.active = true;
    const P = p.dm.parts, eng = p.dm.engines;
    if (k === 'bird') {
      for (const n of eng) { P[n].hp = Math.min(P[n].hp, eng.length > 1 && n !== eng[0] ? 0.8 : 0.02); }
      p.dm.applyToFlight(); p.dm.version++;
      g.sounds.play('clank', 0.9); g.sounds.play('boom', 0.5, 1.6); g.cam.kick = Math.max(g.cam.kick || 0, 0.7);
      g.world.emit('hit', { target: p, pos: add(p.pos, mul(p.forward, 7)), shooter: null, frag: true });       // the bird: at the nose
    } else if (k === 'fire') {
      const n = eng[0];
      P[n].fire = true; P[n].hp = Math.min(P[n].hp, 0.7); p.dm.applyToFlight(); p.dm.version++;
      g.sounds.play('boom', 0.35, 1.3);
    } else if (k === 'leak') {
      P.fuel.leak = 9; p.fm.fuel = Math.min(p.fm.fuel, p.spec.internalFuel * 0.35); p.dm.version++;
    }
    this.alarm();
    return this;
  }
  alarm() {
    const g = this.g;
    g.hud.message(SAY[this.kind], 'bad', 7, 'incident');
    g.sounds.play('caution', 0.6); setTimeout(() => g.sounds.play('caution', 0.6), 500);
    if (this.o.who === 'instructor') g.radio.say('instructor', SAY[this.kind], 0, false);
    if (this.o.onChange) this.o.onChange();
  }
  // the panel's line for this incident
  status() {
    const k = this.kind, p = this.p;
    if (!this.active) return '';
    if (k === 'fire') return this.out ? `Tűz kialudt · ${this.mayday ? 'MAYDAY ✓' : 'MAYDAY (I)!'} · vissza a bázisra` : `TŰZ! Gáz alapjáratra (Z) · gáz most ${Math.round(p.controls.throttle * 100)}%`;
    if (k === 'gear') return this.freed ? 'Futómű kint és zárva ✓' : `FUTÓMŰ NEM ZÁRT · húzz +2,5 G-t (most ${p.fm.gLoad.toFixed(1)} G)`;
    if (k === 'goaround' || k === 'waveoff') return this.climbed ? 'Átstartolás ✓ · új megközelítés' : 'TELJES GÁZ, EMELKEDJ!';
    return `${INCIDENT_NAME[k].toUpperCase()} · ${this.mayday ? 'MAYDAY ✓' : 'MAYDAY (I)!'} · szállj le a bázison`;
  }
  heard(call) {
    if (call.id !== 'emergency' || this.mayday || !this.active || !['bird', 'fire', 'leak', 'chip'].includes(this.kind)) return;
    this.mayday = true;
    const s = this.t, gr = this.grader;
    if (gr) gr.add('MAYDAY', s <= 20 ? 20 : s <= 40 ? 12 : 5, 20, `${Math.round(s)} s a vészhelyzet után`);
    if (this.kind === 'chip') this.done = true;
    if (this.o.onChange) this.o.onChange();
  }
  update(dt) {
    const g = this.g, p = this.p;
    if (!p || !p.alive) return;
    const k = this.kind;
    if (this.armed) {
      if (k === 'gear' && p.fm.gearDown) { this.armed = false; this.active = true; this.stuckT = 0; this.alarm(); }
      if (k === 'goaround' && this.onFinal()) { this.armed = false; this.active = true; this.blocker = blockRunway(g, this.o.field); this.goT = 0; g.radio.say('tower', `${g.radio.callsign}, GO AROUND, GO AROUND! Aircraft on the runway!`, 200); this.alarm(); }
      if (k === 'waveoff' && this.onBall()) { this.armed = false; this.active = true; g.radio.say('tower', 'Wave off, wave off! Foul deck.', 100); this.alarm(); }
      return;
    }
    if (!this.active || this.done) return;
    this.t += dt;
    const gr = this.grader;
    if (k === 'fire') {
      const P = p.dm.parts, n = p.dm.engines[0];
      if (!this.out) {
        if (p.controls.throttle <= 0.16 && this.idleAt === undefined) { this.idleAt = this.t; if (gr) gr.add('GÁZ ALAPJÁRATRA', this.t <= 5 ? 20 : this.t <= 10 ? 12 : 5, 20, `${this.t.toFixed(1)} s alatt`); }
        const idleFor = this.idleAt !== undefined && p.controls.throttle <= 0.3 ? this.t - this.idleAt : 0;
        if (idleFor > 3 || this.t > 22 || !P[n].fire) {
          this.out = true; P[n].fire = false;
          if (this.idleAt === undefined && gr) gr.fault('KÉSŐI REAKCIÓ', 15, 'a tűzoltó palack magától oltott');
          P[n].hp = p.dm.engines.length > 1 ? 0 : Math.min(P[n].hp, 0.25); p.dm.applyToFlight(); p.dm.version++;
          g.hud.message(p.dm.engines.length > 1 ? 'A TŰZ KIALUDT – a hajtómű leállítva, egy hajtóművel mész haza' : 'A TŰZ KIALUDT – a hajtómű csökkentett teljesítménnyel jár', 'good', 5, 'incident');
          if (this.o.onChange) this.o.onChange();
        }
      }
    } else if (k === 'gear') {
      if (!this.freed) {
        p.fm.gearPos = Math.min(p.fm.gearPos, 0.45);
        this.stuckT = p.fm.gLoad >= 2.5 ? (this.stuckT || 0) + dt : Math.max(0, (this.stuckT || 0) - dt);
        if (this.stuckT > 1) {
          this.freed = true; this.done = true;
          if (gr) gr.add('FUTÓMŰ KIRÁZVA', this.t <= 25 ? 20 : this.t <= 50 ? 12 : 6, 20, `${Math.round(this.t)} s alatt`);
          g.hud.message('HÁROM ZÖLD – a futómű kint és bereteszelt!', 'good', 4, 'incident');
          g.sounds.play('clank', 0.5);
          if (this.o.onChange) this.o.onChange();
        }
      }
    } else if (k === 'goaround' || k === 'waveoff') {
      if (!this.climbed) {
        const agl = p.pos.z - (this.o.carrier ? 19 : g.terrain.height(p.pos.x, p.pos.y));
        if (p.fm.vel.z > 2.5 && p.controls.throttle >= 0.95 && agl > 30) {
          this.climbed = true;
          if (gr) gr.add('ÁTSTARTOLÁS', this.t <= 4 ? 25 : this.t <= 8 ? 16 : 8, 25, `${this.t.toFixed(1)} s alatt`);
          if (this.o.onChange) this.o.onChange();
        }
      } else if (!this.done && this.t > 18) {
        this.done = true;
        if (this.blocker) { g.world.aircraft = g.world.aircraft.filter((a) => a !== this.blocker); this.blocker = null; }
        if (k === 'goaround') g.radio.say('tower', `${g.radio.callsign}, runway is clear now. Re-enter the pattern, report gear down.`, 300);
        if (this.o.onClear) this.o.onClear();
        if (this.o.onChange) this.o.onChange();
      }
    }
  }
  // a touchdown happened: landing instead of going around is a fault
  touchdown() {
    if ((this.kind === 'goaround' || this.kind === 'waveoff') && this.active && !this.climbed && this.grader) this.grader.fault('LESZÁLLTÁL ÁTSTARTOLÁS HELYETT', 40);
    if (['bird', 'fire', 'leak'].includes(this.kind) && this.active && !this.landedOk) {
      this.landedOk = true;
      if (this.grader) { if (!this.mayday) this.grader.fault('NEM JELENTETTÉL VÉSZHELYZETET', 10); this.grader.add('VÉSZLESZÁLLÁS', 30, 30, 'épen hazahoztad a gépet'); }
    }
  }
  // short final to the island's runway: gear down, low, close, coming down
  onFinal() {
    const p = this.p, f = this.o.field || this.g.terrain.airfield, thr = f.y - 1500;
    const before = thr - p.pos.y, agl = p.pos.z - f.elevation;
    return p.fm.gearDown && !p.onGround && before > 400 && before < 3200 && Math.abs(p.pos.x - f.x) < 400 && agl < 220 && agl > 25 && p.fm.vel.z < 0;
  }
  // in close at the carrier: gear down, low, within 1.6 km of the deck
  onBall() {
    const p = this.p, cv = this.o.carrier || this.g.carrier;
    return p.fm.gearDown && !p.onGround && Math.hypot(cv.x - p.pos.x, cv.y - p.pos.y) < 1600 && p.pos.z < 140 && p.fm.vel.z < 0;
  }
  dispose() { if (this.blocker) { this.g.world.aircraft = this.g.world.aircraft.filter((a) => a !== this.blocker); this.blocker = null; } }
}

// another aircraft sitting on the runway, 500 m past the threshold (a trainer that has not cleared it): the reason
// of the go-around, and the player sees it there
export function blockRunway(game, field) {
  const f = field || game.terrain.airfield, x = f.x + 4, y = f.y - 1500 + 520, z = game.terrain.height(x, y);
  const spec = TRAINERS.t6 || BANDITS.f16;
  const ac = new Aircraft(spec, 'Texan 3-1 (a pályán)', 'blue', V(x, y, z), 0, 0, {});
  ac.fm.placeOnGround(x, y, z, 0); ac.controls.throttle = 0.05; ac.fm.parkBrake = true;
  new InstructorPilot(ac, f);                                   // it holds on the brakes ('hold')
  ac.tag = 'GÉP A PÁLYÁN';
  game.world.addAircraft(ac);
  return ac;
}
void sub; void len; void DEG;
