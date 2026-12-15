// Career: the road of a US military pilot, as the real one goes (sources: AETC / CNATRA):
//   1. kit and centrifuge - G-suit, harness, helmet, oxygen mask; then +7 G for 15 s with the anti-G straining
//      manoeuvre (AGSM), the NATO standard (AAMedP-1.13 / STANAG 3827)
//   2. primary training on the T-6 Texan II - the same for Air Force and Navy students
//   3. the choice: Air Force or Navy
//   4. advanced: Air Force on the T-38C Talon (supersonic), Navy on the T-45C Goshawk with carrier qualification
//   5. wings - and the fleet jet: F-16C Viper (Air Force) or F/A-18E Super Hornet (Navy)
//   6. World War 3 (ww3.js)
import { V, add, sub, mul, len, norm, qheading, qlook, DEG } from './util.js';
import { Race } from './race.js';
import { Grader, Incident, scoreTakeoff, scoreLanding, scoreRing } from './exam.js';
import { finalGate } from './timewarp.js';

const $ = (id) => document.getElementById(id);
const KEY = 'dogfight-path';
const k = (t) => `<kbd>${t}</kbd>`;

export function loadPath() {
  const p = { gear: false, t6: false, branch: null, adv: false, wings: false, ww3: 0 };
  try { Object.assign(p, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* private mode */ }
  return p;
}
export function savePath(p) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* private mode */ } }

// ------------------------------------------------------------------ lessons
// kind: what the Grader scores (school.js School): 'takeoff', 'rings', 'gturn', 'mach', 'land', 'trap', 'cat'
const takeoff = (extra = '') => ({
  kind: 'takeoff', title: 'Felszállás',
  text: `<p>A gép a kifutó elején áll. Tartsd a ${k('Shift')}-et (teljes gáz)${extra}, és amikor a sebesség eléri a felemelkedési
    sebességet, emeld az egeret (vagy ${k('S')}). 150 m felett húzd be a futóművet: ${k('G')}.</p>
    <p class="hint">Pontozás: elemelkedési sebesség, a pálya tengelye, futómű be időben. Farokütés = pontlevonás.</p>`,
  task: 'Szállj fel, és húzd be a futóművet',
  check: (s) => !s.p.onGround && s.agl > 150 && s.p.fm.gearPos < 0.1,
});
const rings = (n, text) => ({
  kind: 'rings', title: `Útvonal: ${n} gyűrű`, text: `<p>${text} A következő gyűrűt a borostyán kör mutatja a HUD-on.</p>
    <p class="hint">Minden gyűrű max. 10 pont: minél közelebb a közepéhez, annál több. A kihagyott gyűrű pontlevonás.</p>`,
  task: `Repülj át mind a ${n} gyűrűn`, setup: (s) => s.startRings(n), check: (s) => s.race && s.race.finished,
  status: (s) => (s.race ? `${s.race.next} / ${n} gyűrű` : ''),
});
const gturn = (g, secs) => ({
  kind: 'gturn', title: `${g} G-s forduló`, g,
  text: `<p>Dönts be 60–80°-ra, és húzd az egeret magad felé (vagy ${k('S')}). Tartsd a terhelést ${g} G felett ${secs} másodpercig –
    a G-ruha közben felfújódik a lábadon. Figyeld a HUD-on a ${k('G')} értéket.</p><p class="hint">Pontozás: milyen gyorsan sikerül. A gép G-határa fölött pontlevonás.</p>`,
  task: `Tarts ${g} G-t ${secs} másodpercig`,
  check: (s, dt) => { s.flags.g = s.p.fm.gLoad >= g ? (s.flags.g || 0) + dt : Math.max(0, (s.flags.g || 0) - dt * 2); return s.flags.g >= secs; },
  status: (s) => `G ${s.p.fm.gLoad.toFixed(1)} · ${Math.min(secs, s.flags.g || 0).toFixed(1)} / ${secs} s`,
});
const land = {
  kind: 'land', title: 'Leszállás a bázison',
  text: `<p>Repülj vissza a bázisra (cián négyzet a HUD-on). ${k('G')} = futómű ki, ~270 km/h, lassú süllyedés (4 m/s alatt), egyenes
    szárnyak. A földön ${k('B')} = fék. Messziről: ${k('5')} = robotpilóta a végső egyenesig.</p>
    <p class="hint">Pontozás: süllyedés a földetéréskor, a földetérés helye (120–900 m a küszöb után), a tengely, a sebesség.</p>`,
  task: 'Szállj le, és állj meg a betonon',
  check: (s) => s.p.onGround && s.p.speed < 4 && s.g.terrain.airfield.onPaved(s.p.pos.x, s.p.pos.y) && !s.g.carrier.onDeck(s.p.pos.x, s.p.pos.y),
};
const COURSES = {
  t6: {
    name: 'Alapképzés – T-6A Texan II', short: 'T-6A',
    intro: `A T-6A Texan II légcsavaros gyakorlógép: ezen tanul repülni az Air Force és a Navy minden pilótanövendéke. 1100 lóerős
      turbólégcsavaros hajtómű, ~520 km/h, +7 G. Lassú és kezes – itt tanulod meg az alapokat.`,
    steps: [takeoff(), rings(6, 'Egy rövid útvonal a bázis körül.'), gturn(4, 4), land],
  },
  t38: {
    name: 'Haladó képzés (Air Force) – T-38C Talon', short: 'T-38C',
    intro: `A T-38C Talon az Air Force szuperszonikus gyakorló sugárhajtású gépe: két J85-ös hajtómű utánégetővel, Mach 1,08,
      720°/s-os orsózás. Ezzel készülsz fel a vadászgépekre (most érkezik az utódja, a T-7A Red Hawk).`,
    steps: [takeoff(' – a 100% után még egy Shift = utánégető'), rings(8, 'Alacsony útvonal a dombok között.'),
      { kind: 'mach', title: 'Hangsebesség', text: `<p>Emelkedj 6–8 km-re, kapcsold be az utánégetőt, és enyhe zuhanásban gyorsíts át 1,0 Mach fölé. A HUD-on az ${k('M')} sor
        mutatja. Ez az első szuperszonikus repülésed!</p><p class="hint">Pontozás: mennyi idő alatt.</p>`, task: 'Érd el a Mach 1,0-t', check: (s) => s.p.fm.mach >= 1.0,
        status: (s) => `M ${s.p.fm.mach.toFixed(2)}` },
      gturn(5, 5), land],
  },
  t45: {
    name: 'Haladó képzés (Navy) – T-45C Goshawk', short: 'T-45C',
    intro: `A T-45C Goshawk a Navy hordozóképes gyakorlógépe (a brit Hawk alapján): megerősített futómű, fékezőhorog. A képzés
      csúcsa a hordozós minősítés (Carrier Qualification): leszállás a fékezőkötélre és katapultos felszállás.`,
    steps: [takeoff(), rings(8, 'Útvonal a tenger felé.'), gturn(5, 5),
      { kind: 'trap', title: 'Hordozós leszállás (CQ)', spawn: (s) => s.approach(),
        text: `<p>A hordozó mögött vagy, 6 km-re. A <b>MEATBALL</b> jelző (jobbra) mutatja a siklópályát: a sárga gömb a zöld vonal
          felett = túl magasan, alatta = túl alacsonyan. „BALRA / JOBBRA” = igazodj a ferde leszállófedélzethez (351°).</p>
          <p>Futómű kint, ~250 km/h, egyenletes süllyedés. A fedélzeten a fékezőhorog beakad a kötélbe (a 3. a legjobb). Ha nem
          akad be (BOLTER): teljes gáz és újra!</p><p class="hint">Pontozás: 3. kötél 60, 2. / 4. 40, 1. 25 pont; minden bolter −15.</p>`,
        task: 'Szállj le a hordozóra fékezőkötéllel', setup: (s) => s.approach(), check: (s) => s.flags.trap },
      { kind: 'cat', title: 'Katapultos felszállás', text: `<p>A fedélzeti személyzet a katapulthoz vontatott. Adj teljes gázt (${k('Shift')} tartva),
          és a katapult 2,5 másodperc alatt kilő. Utána húzd fel az orrot, és ${k('G')} = futómű be.</p>`,
        task: 'Indulj el a katapultról', check: (s) => s.flags.cat },
    ],
  },
};

// career (radio: true): before the take-off the tower has to clear you, and before the landing too
const clearance = {
  kind: 'clear', title: 'Engedély a toronytól',
  text: `<p>Mielőtt egy métert is gurulnál, a toronnyal beszélsz. Nyomd meg röviden az ${k('I')}-t (lista, beírás – vagy a szám),
    vagy tartsd nyomva, és mondd ki angolul:</p><ol><li><b>REQUEST TAXI</b> – gurulási engedély</li><li><b>READY FOR TAKEOFF</b> – a pálya elején, felszállási engedély</li></ol>
    <p>A torony válaszát a bal felső sarokban olvasod és hallod. Engedély nélkül felszállni szabálysértés!</p>`,
  task: 'Kérj gurulást, majd felszállási engedélyt',
  check: (s) => s.rf.taxi && s.rf.takeoff,
  status: (s) => `gurulás ${s.rf.taxi ? '✓' : '·'} · felszállás ${s.rf.takeoff ? '✓' : '·'}`,
};
const landRadio = {
  ...land,
  text: `${land.text}<p><b>Rádió:</b> a bázis felé jövet <b>INBOUND FOR LANDING</b>, a végső egyenesen futóművel <b>GEAR DOWN</b>
    (a torony így ad leszállási engedélyt), a földön megállva <b>CLEAR OF RUNWAY</b>.</p>`,
  task: 'Kérj leszállást, szállj le, állj meg, és jelentsd: CLEAR OF RUNWAY',
  check: (s) => land.check(s) && s.rf.clear,
  status: (s) => `INBOUND ${s.rf.inbound ? '✓' : '·'} · GEAR DOWN ${s.rf.land ? '✓' : '·'} · CLEAR ${s.rf.clear ? '✓' : '·'}`,
};
// an emergency (bird strike, engine fire): the rest of the exam is off, the jet has to come home
const emergencyLand = (radio) => ({
  ...(radio ? landRadio : land), kind: 'land', emergency: true, title: 'VÉSZHELYZET – vissza a bázisra!',
  text: `<p><b>A vizsga többi része elmarad: most az számít, hogyan hozod haza a gépet.</b></p>
    <ol><li>Rádión: <b>MAYDAY</b> (${k('I')}) – a torony szabaddá teszi a pályát, a tűzoltók készenlétben.</li>
    <li>Fordulj a bázis felé (cián négyzet), tartsd a sebességet – a hajtómű most kevesebbet tud.</li>
    <li>Futómű ki (${k('G')}), szállj le, állj meg${radio ? ', és jelentsd: <b>CLEAR OF RUNWAY</b>' : ''}.</li></ol>`,
  task: 'MAYDAY, vissza a bázisra, szállj le épségben',
});

export class School {
  // opts: radio (the career's course: clearances and calls), incidents (what goes wrong this time: [{kind, when}]),
  // firstSolo (the first flight alone: the moment is celebrated), title (the grade sheet's)
  constructor(game, course, onDone, { radio = false, incidents = [], firstSolo = false } = {}) {
    this.g = game; this.key = course; this.onDone = onDone; this.radioOn = radio;
    const c = COURSES[course];
    // the radio course: the tower clearance first, the landing with the calls; the jets start on the runway
    this.course = radio ? { ...c, steps: [clearance, ...c.steps.map((st) => (st === land ? landRadio : st))] } : { ...c, steps: c.steps.slice() };
    this.takeoffIdx = radio ? 1 : 0;
    this.grader = new Grader(game, c.name);
    this.plan = incidents.slice(); this.incident = null; this.firstSolo = firstSolo;
    this.rf = { taxi: false, takeoff: false, inbound: false, land: false, clear: false, made: 0, bad: 0 };
    if (radio) {
      this.off = game.radio.onCall((call) => {
        const p = this.p;
        if (this.incident) this.incident.heard(call);
        const once = (k, label) => { if (!this.rf[k]) { this.rf[k] = true; this.rf.made++; this.grader.add(`RÁDIÓ: ${label}`, 5, 5); } };
        if (call.id === 'request_taxi') once('taxi', 'REQUEST TAXI');
        else if (call.id === 'ready_takeoff') { if (this.rf.taxi) once('takeoff', 'READY FOR TAKEOFF'); else { this.rf.bad++; this.grader.fault('SORREND: előbb gurulás', 3); } }
        else if (call.id === 'inbound') once('inbound', 'INBOUND');
        else if (call.id === 'gear_down') { if (p.fm.gearPos > 0.9) once('land', 'GEAR DOWN'); else if (!this.rf.land) this.grader.fault('GEAR DOWN – de nincs kint', 3); }
        else if (call.id === 'clear_runway' && p.onGround && p.speed < 8) once('clear', 'CLEAR OF RUNWAY');
      });
    }
    this.panel = $('tutorial'); this.panel.hidden = false;
    this.race = null; this.flags = {}; this.deadTime = 0; this.t = 0;
    game.onTrap = (n) => {
      this.flags.trap = true;
      if (this.step.kind === 'trap' && !this.flags.trapScored) { this.flags.trapScored = true; this.grader.add(`${n}. FÉKEZŐKÖTÉL`, { 3: 60, 2: 40, 4: 40, 1: 25 }[n] || 25, 60); }
    };
    game.onBolter = () => { if (this.step.kind === 'trap') this.grader.fault('BOLTER', 15); };
    game.onCatapult = () => { this.flags.cat = true; if (this.step.kind === 'cat') this.grader.add('KATAPULT', 10, 10); };
    this.start(0);
  }
  get p() { return this.g.player; }
  get agl() { return this.p.pos.z - this.g.terrain.height(this.p.pos.x, this.p.pos.y); }
  get step() { return this.course.steps[this.i]; }
  start(i) {
    this.i = i; this.done = false; this.doneTime = 0; this.flags = {}; this.stepT = 0;
    if (this.race) { this.race.dispose(); this.race = null; }
    // after the take-off lesson every restart is in the air near the base
    if (i > this.takeoffIdx) this.g.opts.airStart = true;
    if (this.step.setup) this.step.setup(this);
    // the incidents that wait for this lesson: the gear and the go-around arm themselves on the landing
    for (const inc of this.plan) if (!inc.started && inc.when === this.step.kind && ['gear', 'goaround', 'waveoff'].includes(inc.kind)) this.trigger(inc);
    this.render();
  }
  // something goes wrong now
  trigger(inc) {
    inc.started = true;
    if (this.incident) this.incident.dispose();
    const g = this.g, f = g.terrain.airfield;
    this.incident = new Incident(g, inc.kind, { grader: this.grader, who: 'tower', field: f, carrier: g.carrier,
      onChange: () => this.render(), onClear: () => { if (inc.kind === 'waveoff') this.reattack(); } }).start();
    // a failure in the air: the rest of the exam is off, the jet has to come home
    if (inc.kind === 'bird' || inc.kind === 'fire') {
      if (this.race) { this.race.dispose(); this.race = null; }
      this.course = { ...this.course, steps: [...this.course.steps.slice(0, this.i + 1), emergencyLand(this.radioOn)] };
      this.done = false; this.doneTime = 0;
      this.next();
    }
  }
  // a ring course from where the jet is now, the way it is heading
  startRings(n) {
    const p = this.p, f = norm(V(p.forward.x, p.forward.y, 0), V(0, 1, 0)), field = this.g.terrain.airfield;
    const start = add(p.pos, mul(f, 800));
    const goal = this.key === 't45' ? V(this.g.carrier.x, this.g.carrier.y + 6000, 0) : V(field.x - 9000, field.y + 9000, 0);
    this.race = new Race(this.g.terrain, this.g.view.scene, start, Math.atan2(f.x, f.y), { rings: n, goal, record: false });
  }
  // 6 km behind the carrier on its landing line, 400 m high, gear down, on speed
  approach() {
    const cv = this.g.carrier, p = this.p, h = cv.landingHeading * DEG;
    const back = V(-Math.sin(h), -Math.cos(h), 0), l = cv.landStart, d = cv.landDir;
    const td = cv.world(l[0] + d[0] * 60, l[1] + d[1] * 60, 0);
    const pos = add(V(td.x, td.y, 0), mul(back, 6000)); pos.z = 19.5 + Math.tan(3.5 * DEG) * 6000 + 15;
    const fm = p.fm;
    fm.onGround = false; fm.pos = pos; fm.quat = qheading(cv.landingHeading, 0); fm.vel = mul(V(Math.sin(h), Math.cos(h), 0), 72);
    fm.gearDown = true; fm.gearPos = 1; fm.groundZ = undefined; fm.arrest = 0; fm.catapultAcc = 0; fm.parkBrake = false;
    p.controls.throttle = 0.62; fm.engine = 0.62;
    this.g.cam.reset(p);
  }
  // after a wave-off: the LSO brings you round again (the picture fades, you are back on the glide slope)
  reattack() {
    const fade = $('fade');
    if (fade) fade.classList.add('on');
    setTimeout(() => { this.approach(); if (fade) fade.classList.remove('on'); this.g.hud.message('ÚJRA A SIKLÓPÁLYÁN – most már tiszta a fedélzet', 'info', 4, 'incident'); }, 900);
  }
  // the game asks after a crash: back to the start of this lesson
  respawn() {
    const g = this.g;
    g.state.banner = g.state.subBanner = '';
    g.spawnPlayer();
    this.start(this.i);
    if (this.step.spawn) this.step.spawn(this);
    if (this.step.emergency && this.incident) this.incident.start();         // the emergency is not over
  }
  onEvent(kind, d) {
    if (kind === 'message' && d.to === this.p && d.text === 'FAROKÜTÉS!') this.grader.fault('FAROKÜTÉS', 20);
  }
  update(dt) {
    const s = this.step, p = this.p, g = this.g;
    this.t += dt; this.stepT += dt;
    if (!p.alive) {                       // crashed: a few seconds, then this lesson again
      if (!this.crashed) { this.crashed = true; this.grader.fault('LEZUHANTÁL', 25); }
      this.deadTime += dt;
      if (this.deadTime > 3) { this.deadTime = 0; this.crashed = false; this.respawn(); }
      return;
    }
    // taking off without clearance: the tower is not amused
    if (this.rf && this.off && !this.rf.takeoff && !p.onGround && !this.rf.warned) {
      this.rf.warned = true; this.rf.bad++; this.grader.fault('ENGEDÉLY NÉLKÜL SZÁLLTÁL FEL', 20);
      g.radio.say('tower', `${g.radio.callsign}, you departed without a clearance! Call me next time.`, 300);
    }
    this.scoreFlight(dt);
    if (this.incident) this.incident.update(dt);
    if (this.race) this.raceStep(dt);
    if (!this.done && s.check && s.check(this, dt)) {
      this.done = true; g.sounds.play('splash', 0.6); g.hud.message('FELADAT TELJESÍTVE', 'good', 2.5, 'school');
      this.scoreDone(s);
      this.render();
    }
    if (this.done) {
      this.doneTime += dt;
      if (this.doneTime > 2.2) this.next();
    } else if (s.status) {
      const el = this.panel.querySelector('.tut-status');
      if (el) el.textContent = s.status(this);
    }
    const sc = this.panel.querySelector('.tut-score');
    if (sc && this.stepT % 0.5 < dt) sc.textContent = this.grader.line();
    const ie = this.panel.querySelector('.tut-incident');
    if (ie && this.incident && this.stepT % 0.25 < dt) ie.textContent = this.incident.status();
    this.wasGround = p.onGround;
  }
  // the moments that are scored while flying: the lift-off, the gear, over-G, the touchdown (and a bounce)
  scoreFlight(dt) {
    const p = this.p, s = this.step, f = this.g.terrain.airfield, F = this.flags;
    if (s.kind === 'takeoff' && !F.lifted && !p.onGround && this.wasGround === true && this.agl > 2) {
      F.lifted = true; F.liftT = this.t;
      this.grader.addAll(scoreTakeoff({ ias: p.fm.ias, vRot: p.spec.rotateIas || 60, offset: p.pos.x - f.x }));
      if (this.firstSolo) {
        this.g.hud.splash('ELSŐ EGYEDÜLI REPÜLÉS!', 'a hátsó ülés üres – most minden rajtad múlik', 3);
        this.g.sounds.play('medal', 0.7);
        this.g.radio.say('tower', `${this.g.radio.callsign}, first solo. The sky is yours. Good luck!`, 1200);
      }
    }
    if (F.lifted && !F.gearScored && p.fm.gearPos < 0.1) { F.gearScored = true; const t = this.t - F.liftT; this.grader.add('FUTÓMŰ BE', t <= 15 ? 10 : t <= 30 ? 6 : 2, 10, `${Math.round(t)} s az elemelkedés után`); }
    if (s.kind === 'gturn' && !F.overG && p.fm.gLoad > p.spec.gMax * 1.02) { F.overG = true; this.grader.fault('TÚLTERHELÉS', 10, `${p.fm.gLoad.toFixed(1)} G`); }
    if (s.kind === 'land') {
      if (p.onGround && this.wasGround === false && !F.touched) {
        F.touched = true; F.touchT = this.t;
        if (this.incident) this.incident.touchdown();
        if (f.onPaved(p.pos.x, p.pos.y)) {
          const vApp = (p.spec.rotateIas || 60) * (p.spec.trainer && p.spec.noAB ? 1.28 : 1.42);
          this.grader.addAll(scoreLanding({ sink: p.fm.sinkRate || 0, along: p.pos.y - (f.y - 1500), offset: p.pos.x - f.x, ias: p.fm.ias, vApp }));
        } else this.grader.fault('A PÁLYÁN KÍVÜL', 30);
      }
      if (F.touched && !p.onGround && !F.bounce && this.agl > 1.5 && this.t - F.touchT < 6) { F.bounce = true; this.grader.fault('PATTANÁS', 10); }
    }
  }
  // a lesson done: what it was worth
  scoreDone(s) {
    const t = this.stepT;
    if (s.kind === 'gturn') this.grader.add(`${s.g} G FORDULÓ`, t <= 20 ? 20 : t <= 40 ? 14 : 8, 20, `${Math.round(t)} s alatt`);
    else if (s.kind === 'mach') this.grader.add('HANGSEBESSÉG', t <= 100 ? 20 : t <= 180 ? 14 : 8, 20, `${Math.round(t)} s alatt`);
    else if (s.kind === 'land') this.grader.add(s.emergency ? 'MEGÁLLTÁL – ÉPEN' : 'MEGÁLLTÁL A BETONON', 10, 10);
  }
  raceStep(dt) {
    const prev = this.prevPos || this.p.pos.clone();
    this.prevPos = this.p.pos.clone();
    const ev = this.race.update(dt, this.p, prev);
    if (ev === 'ring' || ev === 'finish') {
      const n = this.race.next, pts = scoreRing(this.race.lastOff || 0, this.race.R);
      this.grader.add(pts >= 10 ? `GYŰRŰ ${n} – TELITALÁLAT` : `GYŰRŰ ${n}`, pts, 10, `${Math.round(this.race.lastOff || 0)} m a közepétől`);
      // a bird strike waits for the middle of the course
      for (const inc of this.plan) if (!inc.started && inc.when === 'rings' && n >= (inc.at || 3) && ev === 'ring') { this.trigger(inc); return; }
    } else if (ev === 'miss') {
      const key = this.race.next;
      if (this.flags.missAt !== key) { this.flags.missAt = key; this.flags.misses = (this.flags.misses || 0) + 1; this.grader.fault('GYŰRŰ MELLETT', 5); }
      this.g.hud.message('MELLÉ! Fordulj vissza a gyűrűhöz', 'warn', 2, 'race');
    }
  }
  next() {
    if (this.i + 1 < this.course.steps.length) {
      // the carrier lessons follow each other on the deck; the others go on where the jet is
      this.start(this.i + 1);
      if (this.step.spawn && !this.flags.trap) this.step.spawn(this);
    } else this.finish();
  }
  enter() {}                                 // Enter does not skip: these are exams
  // time compression (timewarp.js): only on the way home, never while something is scored or burning
  warpBlock() {
    if (this.incident && this.incident.active && !this.incident.done) return 'vészhelyzet – most te repülsz';
    return this.step.kind === 'land' && !this.step.emergency ? '' : 'vizsga – valós időben';
  }
  // the transit autopilot: home to the final approach on the landing lesson, while the base is far
  transitTarget() {
    if (this.step.kind !== 'land' || this.step.emergency) return null;
    const gate = finalGate(this.g.terrain.airfield), p = this.p;
    return Math.hypot(gate.x - p.pos.x, gate.y - p.pos.y) > 6000 ? gate : null;
  }
  finish() {
    if (this.finished) return;
    this.finished = true;
    if (this.race) { this.race.dispose(); this.race = null; }
    if (this.incident) this.incident.dispose();
    if (this.off) this.off();
    this.panel.hidden = true;
    this.g.school = null; this.g.tutorial = null; this.g.onTrap = null; this.g.onCatapult = null; this.g.onBolter = null;
    const radio = this.off ? Math.round(100 * this.rf.made / Math.max(1, this.rf.made + this.rf.bad + (this.rf.inbound ? 0 : 1))) : undefined;
    const incidents = this.plan.filter((x) => x.started).map((x) => x.kind);
    if (this.onDone) this.onDone(this.key, { radio, exam: this.grader.result(), incidents });
  }
  render() {
    const s = this.step, n = this.course.steps.length;
    const inc = this.incident && this.incident.active && !this.incident.done;
    this.panel.innerHTML = `
      <div class="tut-head"><span>${this.course.short} · ${this.i + 1} / ${n}</span><span class="tut-bar"><i style="width:${(this.i + (this.done ? 1 : 0)) / n * 100}%"></i></span></div>
      <h3>${s.title}</h3>${this.i === 0 ? `<p><i>${this.course.intro}</i></p>` : ''}${s.text}
      ${inc ? `<div class="tut-task alarm"><b>VÉSZHELYZET</b><span class="tut-incident">${this.incident.status()}</span></div>` : ''}
      <div class="tut-task ${this.done ? 'done' : ''}"><b>${this.done ? 'KÉSZ' : 'FELADAT'}</b>${s.task}</div>
      <div class="tut-status"></div>
      <div class="tut-score">${this.grader.line()}</div>
      <div class="tut-foot">${this.course.name} · Esc = menü (a képzés innen folytatható)</div>`;
  }
}

// ------------------------------------------------------- kit and centrifuge
const KIT = [
  ['suit', 'Repülőoverál', 'Tűzálló Nomex anyag – ez van rajtad a pilótafülkében.'],
  ['gsuit', 'G-ruha (anti-G nadrág)', 'Felfújható kamrák a hason és a lábakon. Nagy G-nél levegőt kapnak, és nem hagyják a vért a lábakba szorulni – így nem sötétül el a kép. Kb. 1 G-vel többet bírsz vele.'],
  ['harness', 'Ejtőernyő-hám', 'Ezzel kapcsolódsz a katapultüléshez és az ejtőernyőhöz. Szorosra húzva!'],
  ['helmet', 'Sisak (HMD)', 'Védi a fejed, a sisakkijelzőn pedig ott vannak a célpontok – oda nézel, oda céloz a rakéta.'],
  ['mask', 'Oxigénmaszk', 'Nagy magasságban és nagy G-nél ezen át lélegzel; a G-ruhával együtt a nyomásos légzést is segíti.'],
];
export function gearUp(onDone, onMedal, { portrait = null, fitter = null } = {}) {
  const box = $('gearup');
  const on = { suit: true };
  // the picture: the life support technician hands out the kit; dressed, it is you in full gear
  const figure = () => {
    const all = KIT.every(([id]) => on[id]);
    const n = KIT.filter(([id]) => on[id]).length;
    const src = all || !fitter ? portrait : fitter;
    return src ? `<img class="pilot-img" src="${src}" alt="" style="filter:${all ? 'none' : `saturate(${0.4 + n * 0.12})`}">
      <p class="hint">${all ? 'Kész: így ülsz be a gépbe.' : 'A repülő-felszerelés szakember sorban adja a holmit.'}</p>` : '';
  };
  const render = () => {
    const all = KIT.every(([id]) => on[id]);
    box.innerHTML = `<div class="card wide"><div class="eyebrow">Karrier · 1. lépés · Felszerelés</div><h1 style="font-size:38px">Öltözz be!</h1>
      <div class="gear-grid"><div>${figure()}</div><div class="kit">${KIT.map(([id, name, d]) => `<div class="kit-item${on[id] ? ' on' : ''}"><b>${name}</b><span>${d}</span>
        ${on[id] ? '<em>✓ rajtad</em>' : `<button type="button" class="small primary" data-kit="${id}">Felveszem</button>`}</div>`).join('')}</div></div>
      <div class="buttons"><button type="button" class="primary" id="to-fuge" ${all ? '' : 'disabled'}>Irány a centrifuga ▶</button><button type="button" id="gear-back">Vissza</button></div></div>`;
    for (const b of box.querySelectorAll('[data-kit]')) b.onclick = () => { on[b.dataset.kit] = true; render(); };
    $('to-fuge').onclick = () => centrifuge(box, () => { box.hidden = true; if (onMedal) onMedal('gsuit'); onDone(true); }, render);
    $('gear-back').onclick = () => { box.hidden = true; onDone(false); };
  };
  box.hidden = false;
  render();
}
// +1 G to +7 G in 10 s, then 15 s at 7 G.  Every 2.5 s the instructor calls the straining cycle: press SPACE
// (or the button) inside the window - tense the legs and belly, quick breath.  Miss it and the picture greys.
function centrifuge(box, onPass, back) {
  box.innerHTML = `<div class="card wide"><div class="eyebrow">Karrier · 1. lépés · Centrifuga</div><h1 style="font-size:38px">Centrifuga: 7 G, 15 mp</h1>
    <p>A centrifuga felpörget 7 G-ig, és 15 másodpercig ott tart (NATO szabvány). A G-ruha magától felfújódik. Neked az <b>AGSM</b> a dolgod
    (anti-G feszítő manőver): amikor megjelenik a <b>FESZÍTS!</b> jel, nyomd meg a ${k('Szóköz')}-t vagy a gombot – megfeszíted a lábad és a hasad,
    és gyorsan levegőt veszel. Ha lemaradsz, beszűkül a látásod; ha teljesen elsötétül: G-LOC (eszméletvesztés).</p>
    <canvas id="fuge" width="640" height="300"></canvas>
    <div class="buttons"><button type="button" class="primary" id="agsm">FESZÍTÉS + LÉGZÉS (Szóköz)</button><button type="button" id="fuge-back">Vissza</button></div></div>`;
  const cv = $('fuge'), g = cv.getContext('2d');
  let t = 0, vision = 1, cue = null, nextCue = 2.0, last = performance.now(), done = false, msg = '', msgT = 0, raf = 0;
  const press = () => {
    if (done) return;
    if (cue && cue.t < 1.2) { vision = Math.min(1, vision + 0.22); msg = 'JÓ!'; cue = null; nextCue = t + 2.5; }
    else { vision -= 0.04; msg = 'Túl korán'; }
    msgT = 0.8;
  };
  const key = (e) => { if (e.code === 'Space') { e.preventDefault(); press(); } };
  addEventListener('keydown', key);
  const stop = () => { cancelAnimationFrame(raf); removeEventListener('keydown', key); };
  $('agsm').onclick = press;
  $('fuge-back').onclick = () => { stop(); back(); };
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    t += dt;
    const G = t < 10 ? 1 + 0.6 * t : t < 25 ? 7 : Math.max(1, 7 - (t - 25) * 2);
    if (t >= nextCue && !cue && t < 25) cue = { t: 0 };
    if (cue) { cue.t += dt; if (cue.t > 1.2) { vision -= 0.2; cue = null; nextCue = t + 2.5; msg = 'LEMARADTÁL!'; msgT = 0.8; } }
    vision -= Math.max(0, G - 4.5) * 0.045 * dt;
    msgT -= dt;
    // draw: the arm of the centrifuge from above, the G meter, the G-suit bladders, the vision tunnel
    const W = cv.width, H = cv.height;
    g.fillStyle = '#0b1016'; g.fillRect(0, 0, W, H);
    const ang = t * (0.6 + G * 0.35);
    g.save(); g.translate(150, 150); g.rotate(ang);
    g.strokeStyle = '#93a1ab'; g.lineWidth = 10; g.beginPath(); g.moveTo(0, 0); g.lineTo(110, 0); g.stroke();
    g.fillStyle = '#ffc840'; g.beginPath(); g.arc(118, 0, 18, 0, Math.PI * 2); g.fill(); g.restore();
    g.fillStyle = '#3a4652'; g.beginPath(); g.arc(150, 150, 14, 0, Math.PI * 2); g.fill();
    g.font = '600 46px Oswald, sans-serif'; g.fillStyle = G > 6 ? '#ff4d40' : '#6bff85'; g.textAlign = 'left';
    g.fillText(`${G.toFixed(1)} G`, 320, 70);
    g.font = '14px "JetBrains Mono", monospace'; g.fillStyle = '#93a1ab';
    g.fillText(t < 10 ? 'felpörgés' : t < 25 ? `7 G: még ${Math.max(0, 25 - t).toFixed(1)} s` : 'lassítás', 320, 94);
    g.fillText('G-ruha', 320, 130);
    for (let i = 0; i < 3; i++) { g.strokeStyle = '#556b4a'; g.strokeRect(320 + i * 40, 140, 30, 60); g.fillStyle = '#6bff85'; const f = Math.min(1, Math.max(0, (G - 1.5) / 5)); g.fillRect(320 + i * 40, 200 - 60 * f, 30, 60 * f); }
    g.fillText('látás', 460, 130); g.strokeStyle = '#93a1ab'; g.strokeRect(460, 140, 150, 18);
    g.fillStyle = vision > 0.5 ? '#6bff85' : vision > 0.25 ? '#ffc840' : '#ff4d40'; g.fillRect(460, 140, 150 * Math.max(0, vision), 18);
    if (cue) { g.font = '600 40px Oswald, sans-serif'; g.fillStyle = '#ffc840'; g.fillText('FESZÍTS!', 460, 215); }
    if (msgT > 0) { g.font = '600 22px Oswald, sans-serif'; g.fillStyle = '#dfe6ea'; g.fillText(msg, 460, 250); }
    // tunnel vision: the edge darkens as vision falls
    const v = Math.max(0, vision), grd = g.createRadialGradient(W / 2, H / 2, W * 0.1 + W * 0.5 * v, W / 2, H / 2, W * 0.75);
    grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(1, `rgba(0,0,0,${Math.min(0.97, 1.1 - v)})`);
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    if (vision <= 0) {
      done = true; stop();
      g.fillStyle = 'rgba(0,0,0,0.9)'; g.fillRect(0, 0, W, H);
      g.font = '600 34px Oswald, sans-serif'; g.fillStyle = '#ff4d40'; g.textAlign = 'center';
      g.fillText('G-LOC – elájultál', W / 2, H / 2 - 10);
      g.font = '15px Barlow, sans-serif'; g.fillStyle = '#dfe6ea'; g.fillText('Nyomd időben a Szóközt, amikor kiírja: FESZÍTS!', W / 2, H / 2 + 22);
      $('agsm').textContent = 'Újra'; $('agsm').onclick = () => centrifuge(box, onPass, back);
      return;
    }
    if (t >= 28) {
      done = true; stop();
      g.fillStyle = 'rgba(6,20,10,0.88)'; g.fillRect(0, 0, W, H);
      g.font = '600 34px Oswald, sans-serif'; g.fillStyle = '#6bff85'; g.textAlign = 'center';
      g.fillText('ÁTMENT – 7 G, 15 mp', W / 2, H / 2 - 10);
      g.font = '15px Barlow, sans-serif'; g.fillStyle = '#dfe6ea'; g.fillText('A repülőorvos aláírta: mehetsz repülni!', W / 2, H / 2 + 22);
      $('agsm').textContent = 'Tovább ▶'; $('agsm').onclick = onPass;
      return;
    }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
}

// ------------------------------------------------------------- the career screen
export const STAGES = [
  ['gear', 'Felvétel: felszerelés és centrifuga'],
  ['t6', 'Alapképzés – T-6A Texan II (Navy és Air Force közös)'],
  ['branch', 'Fegyvernem: Air Force vagy Navy'],
  ['adv', 'Haladó képzés – T-38C Talon (Air Force) / T-45C Goshawk (Navy)'],
  ['wings', 'Szárnyak: F-16C Viper / F/A-18E Super Hornet'],
  ['ww3', '3. világháború – 5 bevetés'],
];
export function nextStage(p) {
  if (!p.gear) return 'gear';
  if (!p.t6) return 't6';
  if (!p.branch) return 'branch';
  if (!p.adv) return 'adv';
  if (!p.wings) return 'wings';
  return 'ww3';
}
export function rank(p) {
  if (p.ww3 >= 5) return p.branch === 'navy' ? 'Korvettkapitány' : 'Őrnagy';
  if (p.wings) return p.branch === 'navy' ? 'Hadnagy (Naval Aviator)' : 'Hadnagy (pilóta)';
  if (p.t6) return 'Pilótanövendék (haladó)';
  return 'Pilótanövendék';
}
