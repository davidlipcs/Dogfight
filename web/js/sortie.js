// A sortie of the career, from the ready room to the paperwork:
//   kit        walk to the equipment container (helmet, G suit, harness)
//   walk       walk to your jet
//   preflight  in the cockpit: check the controls, the engine, the airbrake, the displays, the weapons, the radio
//   taxi       ask the tower for taxi and take-off clearance (the ground crew tows you to the runway)
//   takeoff    take off
//   fight      the mission itself (mission.js)
//   rtb        come home and land; the jet stops on the concrete
//   shutdown   engine off, climb out
//   walkback   walk to the operations building
//   log        write the flight log by hand - the sortie is not over until it is handed in
// An alert (scramble) sortie skips the kit, the walk across the apron and the checks: the klaxon sounds, you run
// the few metres to the jet that waits on the runway, hot, and go.
import { V, len, sub, norm, clamp, DEG } from './util.js';
import { Mission } from './mission.js';
import { StrikeMission } from './strike.js';
import { RaidMission } from './raid.js';
import { TOWNS } from './city.js';
import { DuelMission } from './duel.js';
import { SwarmMission, MixedMission, SWARM } from './swarm.js';
import { RIVALS } from './aces.js';
import { TankerMission, Refuel } from './tanker.js';
import { ScudMission } from './scud.js';
import { GuardMission } from './guard.js';
import { HuntMission } from './hunt.js';
import { ParaMission } from './para.js';
import { SPOTS } from './base.js';
import { Incident, INCIDENT_NAME } from './exam.js';
import { finalGate, carrierGate } from './timewarp.js';

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

export class Sortie {
  constructor(game, m, onEnd) {
    this.g = game; this.m = m; this.onEnd = onEnd; this.t = 0; this.phaseT = 0; this.result = null; this.mission = null;
    this.scramble = !!m.scramble; this.drill = !!m.drill; this.flags = {}; this.done = {}; this.ended = false;
    const b = this.b = game.base, p = game.player;
    b.build();
    b.jetsOnGround = [];
    this.radioOff = game.radio.onCall((c) => this.heard(c));
    this.panel = $('tutorial'); this.panel.hidden = false;
    game.state.subBanner = ''; game.state.banner = '';
    game.cam.cockpit = false;
    const w = b.walker;
    // the Navy flies from the carrier: the jet waits on the catapult, no walk, checks or tower (the take-off is the shot)
    this.carrier = !!(game.opts.carrierStart && game.carrier && game.carrier.active !== false && !this.drill);
    if (this.carrier && !m.airborne) {
      game.radio.cleared.takeoff = game.radio.cleared.taxi = true;
      this.panel.hidden = true;
      this.setPhase('takeoff'); this.startMission();
      game.state.subBanner = 'KATAPULT: adj teljes gázt (Shift tartva, 100%), és a katapult kilő az orr felé  ·  utána húzd az orrot (S), G = futómű';
    } else if (m.quick && m.airborne && !m.heavy) {          // (a single mission: single.js)
      game.radio.cleared.takeoff = game.radio.cleared.taxi = true; p.fm.parkBrake = false; this.startFight(); game.hud.message(m.kind === 'duel' ? 'Párbaj – csak ti ketten' : m.kind === 'tank' ? 'A tartálygép előtted repül – menj mögé!' : 'Úton a cél felé – jó vadászatot!', 'good', 4, 'tow');
    } else if (m.quick && m.airborne) {
      // a bomber's sortie begins on the way: high up, its escort beside it (it took off hours ago)
      game.radio.cleared.takeoff = game.radio.cleared.taxi = true; p.fm.parkBrake = false;
      this.startFight();
      game.hud.message(`Úton a cél felé – ${game.touchOn && game.touchOn() ? 'NÉZET' : 'V'}: célzókamera, a dobógombot tartva sorozatot oldasz`, 'good', 7, 'tow');
    } else if (m.quick) {
      // "straight to the runway" (after the first full sortie): kit, walk, checks and the tow are done off screen
      b.park(p, SPOTS.alertJet, 0, true);
      p.fm.parkBrake = false; p.controls.throttle = 0.3;
      game.radio.cleared.takeoff = game.radio.cleared.taxi = true;
      game.cam.cockpit = false;
      this.panel.hidden = false;
      this.setPhase('takeoff'); this.startMission();
      game.hud.message('A kifutón állsz, járó hajtóművel – a torony engedélyt adott. FELSZÁLLÁS!', 'good', 5, 'tow');
      game.radio.say('tower', `${game.radio.callsign}, wind calm, runway three six, cleared for takeoff.`, 900);
    } else if (this.scramble) {
      b.park(p, SPOTS.alertJet, 0, true);
      w.kit = true;
      w.enter([SPOTS.alertHut[0] + 4, SPOTS.alertHut[1] + 24], 270);
      game.radio.cleared.takeoff = game.radio.cleared.taxi = true;
      this.setPhase('walk');
      this.siren();
    } else {
      b.park(p, SPOTS.jet, SPOTS.jetHeading);
      b.jetsOnGround = [[b.field.x + SPOTS.jet[0], b.field.y + SPOTS.jet[1], SPOTS.jetHeading]];
      w.kit = false;
      w.enter([SPOTS.door[0] + 2, SPOTS.door[1] - 6], 270);
      this.setPhase('kit');
    }
    w.info = () => this.infoLine();
  }
  get p() { return this.g.player; }
  // ------------------------------------------------------------------ phases
  setPhase(ph) {
    if (this.fuel && ph !== 'rtb') { this.fuel.dispose(); this.fuel = null; }
    this.phase = ph; this.phaseT = 0;
    const b = this.b, w = b.walker, spec = this.p.spec;
    const jetRel = this.scramble ? SPOTS.alertJet : SPOTS.jet;
    if (ph === 'kit') {
      b.setPoints([
        { id: 'locker', x: SPOTS.locker[0], y: SPOTS.locker[1] - 3, r: 5, beacon: true, name: 'FELSZERELÉS', color: 0xffc840, enabled: () => !w.kit,
          label: 'Felszerelés felvétele: overál, G-ruha, hám, sisak', action: () => this.dress() },
      ]);
    } else if (ph === 'walk') {
      b.setPoints([
        { id: 'jet', x: jetRel[0], y: jetRel[1], r: 9, beacon: true, name: spec.short.toUpperCase(), color: 0x6bff85,
          label: () => (w.kit ? `Beszállás: <b>${spec.name}</b>` : 'Előbb vedd fel a felszerelést!'), action: () => (w.kit ? this.board() : this.g.hud.message('Előbb a felszerelés (sárga jelzés)!', 'warn', 2.5, 'kit')) },
        ...(w.kit ? [] : [{ id: 'locker', x: SPOTS.locker[0], y: SPOTS.locker[1] - 3, r: 5, beacon: true, name: 'FELSZERELÉS', color: 0xffc840, label: 'Felszerelés felvétele', action: () => this.dress() }]),
      ]);
    } else if (ph === 'walkback') {
      b.setPoints([{ id: 'door', x: SPOTS.door[0], y: SPOTS.door[1] - 3, r: 5, beacon: true, name: 'MŰVELETI ÉPÜLET', color: 0xffc840, label: 'Belépés: jelentés és napló', action: () => this.enterOps() }]);
    } else b.setPoints([]);
    this.render();
  }
  dress() {
    const w = this.b.walker;
    w.kit = true;
    this.g.hud.message('Felszerelés: overál, G-ruha, hám, sisak – felvéve', 'good', 3, 'kit');
    this.g.sounds && this.g.sounds.play && this.g.sounds.play('splash', 0.3);
    this.setPhase('walk');
  }
  board() {
    const g = this.g, w = this.b.walker;
    w.leave(); this.b.setPoints([]);
    g.cam.cockpit = true; g.cam.panelLook = false;
    this.p.fm.parkBrake = true;
    if (this.scramble) {
      this.boardT = this.t;
      this.p.fm.parkBrake = false; this.p.controls.throttle = 0.3;
      g.hud.message('GÁZT RÁ, FELSZÁLLÁS!', 'warn', 3, 'sc');
      this.setPhase('takeoff'); this.startMission();
    } else {
      this.pre = this.checklist();
      g.hud.message('Beültél. Ellenőrizd a gépet, mielőtt gurulásra kérsz engedélyt.', 'info', 4, 'pre');
      this.setPhase('preflight');
    }
  }
  // the checks in the cockpit, each of them something you do
  checklist() {
    const p = this.p, sel0 = p.selected, armed = p.weaponKeys().length > 0;
    const f = this.flags;
    const list = [
      { id: 'controls', text: 'Kormányfelületek: mozgasd a botot minden irányba (egér a kabinban, vagy W / S / A / D)', ok: () => f.pu && f.pd && f.rl && f.rr },
      { id: 'engine', text: 'Hajtómű: Shift = gáz 70% fölé, aztán Z = vissza alapjáratra', ok: () => f.thr && p.controls.throttle < 0.15 },
      { id: 'brake', text: 'Légfék és fék: tartsd lenyomva a B-t', ok: () => f.brk },
      { id: 'panel', text: 'Műszerek: nézz le a kijelzőkre (N)', ok: () => f.panelT > 1.2 },
    ];
    if (armed) list.push({ id: 'weapons', text: 'Fegyverzet: válassz fegyvert (1 vagy 2, vagy az egérgörgő)', ok: () => f.wpn || p.selected !== sel0 });
    list.push({ id: 'radio', text: 'Rádió: mondd, hogy RADIO CHECK (I gomb)', ok: () => f.radio });
    return list;
  }
  heard(call) {
    const f = this.flags;
    if (this.incident) this.incident.heard(call);
    if (call.id === 'radio_check') f.radio = true;
    if (this.phase === 'preflight' || this.phase === 'taxi') {
      if (call.id === 'request_taxi') { if (this.phase === 'preflight' && this.pre.every((c) => c.ok())) this.setPhase('taxi'); }
      else if (call.id === 'ready_takeoff' && this.phase === 'taxi' && this.g.radio.cleared.taxi) this.tow();
    }
    if (this.phase === 'rtb' && call.id === 'clear_runway') f.clear = true;
  }
  onKey(k) {
    const f = this.flags;
    if (this.phase === 'preflight' && (k === '1' || k === '2')) f.wpn = true;
    if (this.phase === 'shutdown' && k === 'e') { this.climbOut(); return true; }
    return false;
  }
  // after the checks and the clearances: the ground crew tows the jet to the runway, engine running
  tow() {
    const g = this.g, fade = $('fade');
    if (fade) fade.classList.add('on');
    setTimeout(() => {
      this.b.park(this.p, SPOTS.alertJet, 0, true);
      this.p.fm.parkBrake = false; this.p.controls.throttle = 0.3;
      g.cam.reset(this.p);
      if (fade) fade.classList.remove('on');
      g.hud.message('A földi személyzet a pálya elejére vontatott. FELSZÁLLÁS!', 'good', 4, 'tow');
      g.state.subBanner = '';
      this.setPhase('takeoff'); this.startMission();
    }, 1300);
    this.setPhase('towing');
  }
  // the mission (and with it the flight standing next to you) exists from the start of the take-off
  startMission() {
    if (this.mission || this.drill) return;                  // a drill has no enemy
    this.mission = new (this.m.kind === 'duel' ? DuelMission : this.m.kind === 'strike' && this.m.strike === 'scud' ? ScudMission : this.m.kind === 'strike' ? StrikeMission : this.m.kind === 'hunt' ? HuntMission : this.m.kind === 'tank' ? TankerMission : this.m.kind === 'raid' && this.m.raid && this.m.raid.mixed ? MixedMission : this.m.kind === 'raid' && this.m.raid && SWARM[this.m.raid.type] ? SwarmMission : this.m.kind === 'raid' && this.m.raid && /^(il76|y20)$/.test(this.m.raid.type) ? ParaMission : this.m.kind === 'raid' && this.m.raid && this.m.raid.type === 'hunters' ? GuardMission : this.m.kind === 'raid' || this.m.kind === 'escort' ? RaidMission : Mission)(this.g, { ...this.m, late: (this.m.late || 0) + (this.scramble ? this.t : 0), groundStart: !this.m.airborne, groundFlight: !this.carrier, embedded: true }, (r) => this.fightOver(r));          // (from the carrier: the flight is up already)
    this.mission.quiet = true;
  }
  startFight() {
    const g = this.g;
    this.airT = this.t;
    this.startMission();
    this.mission.quiet = false; this.mission.render();
    this.setPhase('fight');
  }
  fightOver(r) {
    this.result = { ...r, scrambleSec: this.scramble && this.airT ? Math.round(this.airT) : null };       // the time from the alarm to being airborne
    const g = this.g, p = this.p; if (r.won && this.m.war && p.alive && !p.ejected && !p.onGround) this.result.photo = g.snapPhoto(p);          // (for the front page: newspaper.js)
    if (this.m.single) { this.setPhase('over'); setTimeout(() => this.end(null), p.alive && !p.ejected ? 1800 : 600); return; }          // (no way home, no log)
    // the enemies are gone, the sky quietens
    g.world.aircraft = g.world.aircraft.filter((a) => a === p || a.team === 'blue' && a.alive);
    g.world.missiles = [];
    if (!p.alive || p.ejected) { this.setPhase('log'); this.openLog(); return; }
    g.radio.say('awacs', this.carrier ? `${g.radio.callsign}, vector ${g.radio.homeBearing()} for the boat, report inbound and call the ball.`
      : `${g.radio.callsign}, vector ${g.radio.homeBearing()} for home, runway three six, report inbound.`, 1200);
    this.setPhase('rtb'); this.offerFuel();
  }
  // a long way out and back: the tanker is on your way home, for who wants it (tanker.js)
  offerFuel() {
    const g = this.g, p = this.p, m = this.m, W = m.war || {}, h = this.mission.home; if (m.heavy || !this.mission.mk || !['factory', 'awacs', 'airbase', 'escort'].includes(W.type) || p.fm.fuel > p.spec.internalFuel * 0.85) return;
    const to = norm(V(h.x - p.pos.x, h.y - p.pos.y, 0), V(0, 1, 0)); if (Math.hypot(h.x - p.pos.x, h.y - p.pos.y) < 14000) return;
    this.fuel = new Refuel(g, { mk: this.mission.mk, at: V(p.pos.x + to.x * 2200, p.pos.y + to.y * 2200, 0), dir: to, alt: clamp(p.pos.z, 4500, 8000) });
    this.fuel.say(`${g.radio.callsign}, Texaco: we are on your way home, if you are thirsty. Come in behind us.`, 3800); g.hud.message('TEXACO (tartálygép) előtted repül – ha akarsz, tankolj a levegőben', 'info', 7, 'tank');
  }
  landed() {
    const p = this.p, f = this.b.field;
    if (this.carrier) return p.onGround && p.speed < 2.5 && this.g.carrier.onDeck(p.pos.x, p.pos.y);     // trapped on the deck
    return p.onGround && p.speed < 2.5 && f.onPaved(p.pos.x, p.pos.y) && !this.g.carrier.onDeck(p.pos.x, p.pos.y);
  }
  climbOut() {
    const g = this.g, b = this.b, p = this.p;
    // the engine winds down, a tow truck takes the jet to its place, you climb out
    g.world.aircraft = g.world.aircraft.filter((a) => a === p); g.wingman = null;
    b.park(p, SPOTS.jet, SPOTS.jetHeading);
    b.jetsOnGround = [[b.field.x + SPOTS.jet[0], b.field.y + SPOTS.jet[1], SPOTS.jetHeading]];
    p.controls.throttle = 0;
    g.cam.cockpit = false; g.cam.panelLook = false;
    g.state.subBanner = '';
    b.walker.enter([SPOTS.jet[0] + 11, SPOTS.jet[1] - 3], 90);
    g.hud.message('Kiszálltál. Menj a műveleti épületbe jelenteni.', 'info', 4, 'out');
    this.setPhase('walkback');
  }
  enterOps() {
    this.b.walker.leave(); this.b.setPoints([]);
    this.setPhase('log');
    this.openLog();
  }
  // ------------------------------------------------------------------ the loop
  update(dt) {
    this.t += dt; this.phaseT += dt;
    const g = this.g, p = this.p, f = this.flags;
    if (this.phase === 'fight') { this.mission.update(dt); return; }
    if (this.phase === 'takeoff' && this.mission) this.mission.update(dt);
    // a readiness exercise (nobody told you): the tower speaks only when the jet starts to roll
    if (this.drill && this.phase === 'takeoff' && !this.drillTold && p.speed > 8) {
      this.drillTold = true; this.drillSec = Math.round(this.t);
      g.radio.say('tower', `${g.radio.callsign}, tower: this is only a readiness exercise, I repeat, a readiness exercise. Abort the take-off, stop and return to the apron. Good time.`, 300);
      g.hud.message('GYAKORLAT – a torony szerint ez csak készenléti gyakorlat. Állj meg!', 'info', 6, 'drill');
      this.result = { won: true, why: 'drill', status: 'ok', kills: 0, blueLost: [], redLost: [], radio: 100, scrambleSec: this.drillSec };
      this.render();
    }
    if (this.drill && this.drillTold && this.phase === 'takeoff') {
      p.controls.throttle = Math.min(p.controls.throttle, 0.0); p.controls.brakes = true; p.fm.parkBrake = true;      // the ground crew's chocks
      if (p.speed < 1.5) { p.fm.parkBrake = true; this.setPhase('shutdown'); g.hud.message('Megálltál. E = hajtómű leállítása, kiszállás', 'good', 6, 'sd'); }
    }
    if (this.phase === 'preflight' || this.phase === 'taxi') {
      const pl = g.pilot;
      if (pl && pl.pitch !== null) { if (pl.pitch > 0.6) f.pu = true; if (pl.pitch < -0.6) f.pd = true; }
      if (pl && pl.roll !== null) { if (pl.roll > 0.6) f.rr = true; if (pl.roll < -0.6) f.rl = true; }
      if (p.controls.throttle > 0.7) f.thr = true;
      if (p.controls.airbrake || p.controls.brakes) f.brk = true;
      f.panelT = g.cam.panelLook ? (f.panelT || 0) + dt : f.panelT || 0;
      p.fm.parkBrake = true;
      if (this.phase === 'preflight' && this.pre.every((c) => c.ok()) && !f.allDone) {
        f.allDone = true; g.hud.message('Minden rendben. Kérj gurulási engedélyt: REQUEST TAXI (I)', 'good', 5, 'pre');
        g.radio.say('tower', `${g.radio.callsign}, tower, ready when you are.`, 800);
      }
      if (this.phaseT % 0.5 < dt) this.render();
    } else if (this.phase === 'takeoff') {
      const agl = p.pos.z - g.terrain.height(p.pos.x, p.pos.y);
      if (!p.onGround && agl > 30 && p.alive && this.drill) {                            // he took off anyway: the exercise ends in the air
        if (!this.result) this.result = { won: true, why: 'drill', status: 'ok', kills: 0, blueLost: [], redLost: [], radio: 100, scrambleSec: Math.round(this.t) };
        g.radio.say('tower', `${g.radio.callsign}, tower: it was an exercise. Come home and land.`, 300);
        this.setPhase('rtb');
      } else if (!p.onGround && agl > 30 && p.alive) this.startFight();
      if (!p.alive || p.ejected) { this.setPhase('log'); this.result = { won: false, why: 'crash', status: p.ejected ? 'ejected' : 'shot_down', kills: 0, blueLost: [this.m.playerType], redLost: [], radio: 0 }; this.openLog(); }
      if (this.phaseT % 1 < dt) this.render();
    } else if (this.phase === 'rtb') {
      if (this.fuel) { const was = this.fuel.full; this.fuel.update(dt); if (this.fuel.full && !was) { this.result.tanked = true; } }
      this.rtbIncident(dt);
      if (p.onGround && this.wasGround === false && this.incident) { this.incident.touchdown(); this.landedOk = true; }
      this.wasGround = p.onGround;
      if (this.carrier && this.landed()) {
        g.hud.message('Elkapta a fékezőkötél. Üdv a fedélzeten! Jelentés és napló.', 'good', 5, 'sd');
        this.panel.hidden = false; this.setPhase('log'); this.openLog();
      } else if (this.landed() && this.m.quick) { g.hud.message('Leszálltál – jelentés és napló.', 'good', 4, 'sd'); this.setPhase('log'); this.openLog(); }
      else if (this.landed()) { this.setPhase('shutdown'); g.hud.message('Megálltál. E = hajtómű leállítása, kiszállás', 'good', 6, 'sd'); }
      else if (!p.alive) { this.setPhase('log'); this.result.status = 'shot_down'; this.openLog(); }
      if (this.phaseT % 1 < dt) this.render();
    } else if (this.phase === 'kit' || this.phase === 'walk' || this.phase === 'walkback') {
      if (this.phaseT % 0.5 < dt) this.render();
    }
  }
  // the way home goes wrong now and then (careermode.js m.rtbIncident: an engine fire, a bird, a fuel leak): far
  // enough from home, a little after the fight
  rtbIncident(dt) {
    const p = this.p, g = this.g, kind = this.m.rtbIncident;
    if (this.incident) { this.incident.update(dt); if (this.phaseT % 0.5 < dt) this.render(); return; }
    if (!kind || p.onGround || this.phaseT < 10) return;
    const home = this.carrier ? g.carrier : this.b.field;
    if (Math.hypot(home.x - p.pos.x, home.y - p.pos.y) < 14000) return;
    if (g.transit) g.stopTransit('vészhelyzet!', 'warn');
    g.warp.set(1);
    this.incident = new Incident(g, kind, { who: 'tower', onChange: () => this.render() }).start();
    this.render();
  }
  // time compression (timewarp.js): never in an emergency, nor while covering a downed flight mate
  warpBlock() {
    if (this.incident && this.incident.active && !this.landedOk) return 'vészhelyzet – most te repülsz';
    if (this.mission && this.mission.csar && !this.mission.csar.done) return 'fedezd a társadat';
    return '';
  }
  // the transit autopilot (key 5): to the fight on the AWACS vector, home to the final approach (or the carrier)
  transitTarget() {
    const p = this.p, g = this.g;
    if (this.phase === 'fight' && this.mission && this.mission.phase === 'ingress') {
      const P = this.mission.P, tr = this.mission.transit || {};
      return { x: P.x, y: P.y, z: tr.z || Math.max(p.pos.z, 5000), r: tr.r || 26000, name: tr.name || (this.m.kind === 'intercept' ? 'A CÉLPONT FELÉ' : 'A HARC FELÉ') };
    }
    if (this.phase === 'rtb' && !(this.incident && this.incident.active)) {
      const gate = this.carrier ? carrierGate(g.carrier) : finalGate(this.b.field);
      return Math.hypot(gate.x - p.pos.x, gate.y - p.pos.y) > 6000 ? gate : null;
    }
    return null;
  }
  onEvent(kind, d) { if ((this.phase === 'fight' || this.phase === 'takeoff') && this.mission) this.mission.onEvent(kind, d); }
  enter() { if (this.phase === 'fight' && this.mission) this.mission.enter(); }
  respawn() {}
  infoLine() {
    const m = this.m, name = esc(m.title || 'Bevetés');
    return `${this.scramble && this.phase !== 'log' ? `⏱ ${Math.round(this.t)} s a riasztás óta · ` : ''}${name} · WASD = séta · Shift = futás · E = használ · I = rádió`;
  }
  // ------------------------------------------------------------------ the briefing panel
  render() {
    const m = this.m, ph = this.phase, spec = this.p.spec;
    const steps = this.scramble
      ? [['walk', 'Fuss a géphez!'], ['takeoff', 'Felszállás'], ['fight', 'Bevetés'], ['rtb', 'Leszállás'], ['shutdown', 'Kiszállás'], ['walkback', 'Jelentés'], ['log', 'Napló']]
      : [['kit', 'Felszerelés'], ['walk', 'Séta a géphez'], ['preflight', 'Ellenőrzés a kabinban'], ['taxi', 'Engedélyek'], ['takeoff', 'Felszállás'], ['fight', 'Bevetés'], ['rtb', 'Leszállás'], ['shutdown', 'Kiszállás'], ['walkback', 'Jelentés'], ['log', 'Napló']];
    const order = steps.map((s) => s[0]);
    const cur = ph === 'towing' ? order.indexOf('taxi') : order.indexOf(ph);
    const list = steps.map(([id, t], i) => `<li class="${i < cur ? 'done' : i === cur ? 'now' : ''}">${i < cur ? '✓' : i === cur ? '▶' : '·'} ${t}</li>`).join('');
    let body = '';
    if (ph === 'kit') body = '<p>Menj a <b>felszerelés-konténerhez</b> (sárga jelzés), és vedd fel a holmidat. Kitartott <kbd>Shift</kbd> = futás.</p>';
    else if (ph === 'walk') body = this.scramble
      ? `<p><b>RIADÓ!</b> Fuss a gépedhez (zöld jelzés)! <b>⏱ ${Math.round(this.t)} s</b></p>${m.kind === 'raid' ? `<div class="tut-task alarm"><b>BOMBÁZÓK</b>${Math.max(0, Math.round((m.arrive || 265) - (m.late || 0) - this.t))} s múlva ${m.raid && TOWNS[m.raid.city] ? TOWNS[m.raid.city].name : 'a bázis'} felett!</div>` : ''}`
      : `<p>Sétálj a gépedhez (zöld jelzés): <b>${spec.name}</b>.${this.b.walker.kit ? '' : ' <b>De előbb a felszerelés!</b>'}</p>`;
    else if (ph === 'preflight' || ph === 'taxi') {
      body = '<p>Ellenőrzés a pilótafülkéből:</p><ul class="pre">' + this.pre.map((c) => `<li class="${c.ok() ? 'ok' : ''}">${c.ok() ? '☑' : '☐'} ${c.text}</li>`).join('') + '</ul>';
      body += ph === 'taxi' ? '<p class="tut-task"><b>RÁDIÓ</b>mondd: <b>READY FOR TAKEOFF</b></p>'
        : this.flags.allDone ? '<p class="tut-task"><b>RÁDIÓ</b>mondd: <b>REQUEST TAXI</b> (I)</p>' : '';
    } else if (ph === 'towing') body = '<p>A földi személyzet a kifutóhoz vontat…</p>';
    else if (ph === 'takeoff') body = `<p>Teljes gáz (<kbd>Shift</kbd>), emeld az orrod felemelkedési sebességnél, futómű be (<kbd>G</kbd>).${this.scramble ? ` <b>⏱ ${Math.round(this.t)} s</b>` : ''}</p><p class="hint">A levegőben: <kbd>5</kbd> = robotpilóta a harcig (időgyorsítással).</p>`;
    else if (ph === 'rtb') {
      const inc = this.incident && this.incident.active && !this.landedOk;
      body = inc ? `<div class="tut-task alarm"><b>VÉSZHELYZET</b>${this.incident.status()}</div><p>Rádió: <b>MAYDAY</b> (I), aztán a legrövidebb úton haza, és szállj le.</p>`
        : '<p>A feladat kész. <b>Térj vissza a bázisra és szállj le</b> – a kifutó a HUD-on a cián négyzet. <kbd>5</kbd> = robotpilóta a végső egyenesig. Rádió: INBOUND FOR LANDING, GEAR DOWN, CLEAR OF RUNWAY.</p>';
    }
    else if (ph === 'shutdown') body = '<p>Megálltál a betonon. <kbd>E</kbd> = hajtómű leállítása és kiszállás.</p>';
    else if (ph === 'walkback') body = '<p>Sétálj a <b>műveleti épülethez</b> (sárga jelzés), és add le a jelentést.</p>';
    else if (ph === 'log') body = '<p>Töltsd ki a naplót.</p>';
    this.panel.innerHTML = `<div class="tut-head"><span>${esc(m.title || 'Bevetés')}</span></div><h3>${m.alert ? 'RIADÓ!' : this.scramble ? 'Riasztás – QRA' : 'Bevetés'}</h3>
      <ol class="cr-stages-mini">${list}</ol>${body}`;
    if (ph === 'fight') this.panel.hidden = false;
  }
  // ------------------------------------------------------------------ the handwritten flight log
  openLog() {
    const g = this.g, r = this.result || { won: false, status: 'abort', kills: 0, blueLost: [], redLost: [], radio: 0 }, m = this.m;
    this.panel.hidden = true;
    g.state.paused = true; g.lockWanted = false;
    if (document.pointerLockElement) document.exitPointerLock();
    g.base.walker.leave();
    const box = $('logbook');
    const outcome = r.status === 'ejected' ? 'katapultáltál' : r.status === 'shot_down' ? 'lelőttek' : r.won ? 'teljesítve' : 'nem teljesítve';
    const accident = r.status === 'ejected' || r.status === 'shot_down';
    box.innerHTML = `<div class="paper"><h2>${accident ? 'Baleseti jelentés' : 'Repülési napló'}</h2>
      <div class="hdr">${esc(m.title || 'Bevetés')} · ${esc(g.radio.callsign)} · ${esc(this.p.spec.name)}<br>
      Eredmény: ${outcome} · lelövés: ${r.kills || 0} · saját veszteség: ${(r.blueLost || []).length}${this.scramble && r.scrambleSec != null ? ` · riadó → felszállás: ${r.scrambleSec} s` : ''}</div>
      <p class="tips">Saját kezűleg, a saját szavaiddal: mi volt a feladat, mit láttál, mit csináltál jól, mit rontottál el, mit javasolsz legközelebb. Legalább pár mondat.</p>
      <textarea id="log-text" spellcheck="false" placeholder="Kezdd el írni…" maxlength="1500"></textarea>
      <div class="need" id="log-need"></div>
      <div class="row-btn"><span class="hint" style="color:#6c6652">A napló a pilótanaplóba kerül.</span>${m.quickLog ? '<button type="button" id="log-auto">⚡ Gyors napló</button>' : ''}<button type="button" id="log-ok" disabled>Beadom ▶</button></div></div>`;
    box.hidden = false;
    const ta = $('log-text'), ok = $('log-ok'), need = $('log-need');
    const stop = (e) => e.stopPropagation();
    ta.addEventListener('keydown', stop); ta.addEventListener('keyup', stop); ta.addEventListener('keypress', stop);
    const check = () => {
      const t = ta.value.trim(), words = t.split(/\s+/).filter((w) => w.length > 1), uniq = new Set(words.map((w) => w.toLowerCase())).size;
      const good = t.length >= 60 && words.length >= 10 && uniq >= 7;
      ok.disabled = !good;
      need.textContent = good ? '' : `Még kell: ${Math.max(0, 60 - t.length)} karakter, ${Math.max(0, 10 - words.length)} szó.`;
    };
    ta.addEventListener('input', check); check();
    const auto = $('log-auto');
    if (auto) auto.onclick = () => { ta.value = this.autoLog(r); check(); ta.focus(); };
    setTimeout(() => ta.focus(), 50);
    ok.onclick = () => {
      if (ok.disabled) return;
      box.hidden = true;
      this.end(ta.value.trim());
    };
  }
  // the quick log (after the first handwritten one): ready sentences from what happened, still editable
  autoLog(r) {
    const m = this.m, L = [], pick = (a) => a[Math.floor(Math.random() * a.length)];
    const kind = { sweep: 'légtérfölény', cap: 'légtérvédelmi járőr', intercept: 'légtérrendészet', bfm: 'gyakorló légiharc', raid: 'bombázók elfogása', escort: 'bombázóink kísérése' }[m.kind] || { cas: 'csapataink támogatása', army: 'csapás a hadoszlopra', airbase: 'légibázis támadása', naval: 'tengeri csapás', sead: 'légvédelem lerombolása', factory: 'gyárbombázás' }[m.strike] || (m.kind === 'strike' ? 'csapásmérés' : 'bevetés');
    L.push(`${m.title || 'Bevetés'} – ${kind}${this.scramble ? ', riasztásra' : ''}, ${this.p.spec.name} géppel.`);
    if (this.scramble && r.scrambleSec != null) L.push(`A riasztástól a felszállásig ${r.scrambleSec} másodperc telt el.`);
    if (r.why === 'outbreak') L.push('Az azonosítás közben kitört a háború: az AWACS fegyverszabadot adott, és harcba keveredtünk.');
    if (r.why === 'landed') L.push('A bajba jutott személyszállítót a pályáig kísértem, épségben leszállt.');
    if (r.why === 'escaped') L.push('A célpont elhagyta a légterünket, mielőtt odaértem.');
    if (r.kills) L.push(`${r.kills} légi győzelmet arattam (${(r.killTypes || []).join(', ')}).`);
    else if (m.kind !== 'intercept' && m.kind !== 'strike') L.push('Ezen a bevetésen nem lőttem le ellenséges gépet.');
    if (r.strike && r.targets) L.push(`A célterületen ${r.destroyed} célt semmisítettünk meg a ${r.targets}-ból${r.defences ? `, és ${r.defences} légvédelmi állást` : ''}.${r.groundKills ? ` Ebből ${r.groundKills} az enyém.` : ''}`);
    if (r.friendsLeft !== undefined) L.push(r.won ? `A csapataink kitartottak: ${r.friendsLeft} harckocsijuk maradt.` : 'A csapatainkat nem tudtuk megmenteni.');
    if (r.guard !== undefined) L.push(r.guard ? `Az E–3-as állapota a végén ${Math.round(r.guard * 100)}% volt: megvédtük.` : 'Az E–3-ast nem tudtuk megvédeni.');
    else if (r.city) L.push(r.bombersThrough ? `${r.bombers} támadó tartott ${r.city.name} felé, ${r.bombersThrough} átjutott.${r.city.hit.length ? ` Találat érte: ${r.city.hit.join(', ')}.` : ''}` : `${r.bombers} támadó tartott ${r.city.name} felé, egyik sem jutott át. A város épen maradt.`);
    else if (m.kind === 'raid') L.push(r.bombersThrough ? `${r.bombers} bombázó jött, ${r.bombersThrough} átjutott, és bombázta a bázist.` : `${r.bombers} bombázó jött, egyik sem jutott át.`);
    if (m.kind === 'escort') L.push(r.bombersLost ? `A bombázóinkat kísértük: ${r.bombersLost} odaveszett, ${r.bombersThrough} ledobta a bombáit.` : 'A bombázóinkat kísértük: mindegyik célba ért és hazafordult.');
    const ace = (RIVALS[m.foe] || RIVALS.ru).name;
    if (r.rivalMet) L.push(r.rivalDown ? `A ${ace} is ott volt – lelőttük, katapultált.` : r.rivalWon ? `A ${ace} lelőtt. Legközelebb nem hagyom.` : `A ${ace} is ott volt, de elkerültük egymást.`);
    if (r.twist === 'bombers') L.push(r.bombersThrough ? `Bombázók indultak a bázis ellen: ${r.bombersThrough} átjutott.` : 'Bombázók indultak a bázis ellen – mindet feltartóztattuk.');
    if (r.csar) L.push(r.csar === 'rescued' ? 'A társamat lelőtték, de fedeztem, amíg a mentőhelikopter fel nem vette.' : 'A társamat lelőtték, és nem tudtam megvédeni – fogságba esett.');
    if (this.incident) L.push(`Hazafelé ${INCIDENT_NAME[this.incident.kind]}: ${this.incident.mayday ? 'MAYDAY-t jelentettem, ' : ''}${this.landedOk ? 'és épségben leszálltam.' : 'a gépet nem tudtam megmenteni.'}`);
    const lost = (r.blueLost || []).length - (r.status === 'ok' ? 0 : 1);
    L.push(lost > 0 ? `${lost} saját gépet veszítettünk.` : 'A kötelékből mindenki hazatért.');
    if (r.status === 'ejected') L.push('Katapultálnom kellett.'); else if (r.status === 'shot_down') L.push('Lelőttek.');
    L.push(r.won ? 'A feladatot teljesítettük.' : 'A feladatot nem sikerült teljesíteni.');
    L.push(pick(['Tanulság: korábban kell lockolnom, és többször hátranéznem.', 'Tanulság: a rakéták elől korábban kell kitérni, több flare-rel.',
      'Javaslat: a kötelék maradjon szorosabban együtt.', 'Tanulság: az üzemanyagot jobban be kell osztani.', 'Javaslat: a radarfigyelmeztetésre azonnal reagálni.']));
    return L.join(' ');
  }
  end(text) {
    if (this.ended) return;
    this.ended = true; if (this.fuel) { this.fuel.dispose(); this.fuel = null; }
    if (this.radioOff) this.radioOff();
    const g = this.g;
    this.b.walker.leave(); this.b.setPoints([]);
    this.panel.hidden = true;
    g.tutorial = null;
    g.state.subBanner = ''; g.state.banner = '';
    const r = this.result || { won: false, status: 'abort', kills: 0, blueLost: [], redLost: [], radio: 0 };
    if (this.incident) this.incident.dispose();
    this.g.guide = null;
    const incident = this.incident ? { kind: this.incident.kind, mayday: this.incident.mayday, ok: !!this.landedOk && r.status === 'ok' } : null;
    this.onEnd({ ...r, log: text, scramble: this.scramble, quick: !!this.m.quick, incident });
  }
  // an air raid siren: three rising sweeps
  siren() {
    const s = this.g.sounds, ctx = s && s.ctx;
    if (!ctx) return;
    try {
      s.resume();
      const o = ctx.createOscillator(), gn = ctx.createGain(), t0 = ctx.currentTime;
      o.type = 'sawtooth'; gn.gain.value = 0.0;
      o.connect(gn); gn.connect(s.master || ctx.destination);
      for (let k = 0; k < 3; k++) { o.frequency.setValueAtTime(420, t0 + k * 1.1); o.frequency.linearRampToValueAtTime(900, t0 + k * 1.1 + 0.9); }
      gn.gain.setValueAtTime(0.0, t0); gn.gain.linearRampToValueAtTime(0.25, t0 + 0.1); gn.gain.setValueAtTime(0.25, t0 + 3.2); gn.gain.linearRampToValueAtTime(0, t0 + 3.5);
      o.start(t0); o.stop(t0 + 3.6);
    } catch (e) { /* no audio */ }
  }
}
void V; void len; void sub; void DEG;
