// A sortie of the career: the jets of both sides over a real place, the flight lead (or your wingman), the
// radio, and the result for the war (campaign.js).
//  kinds:
//   'intercept' - peacetime air policing (Baltic QRA): a foreign jet near the border; get close, identify it
//                 (fly alongside under 600 m for 8 s), escort it out.  Weapons hold - shooting it ends the career.
//   'sweep'     - war: clear the sky of enemy fighters
//   'cap'       - war: hold the area for the time given (combat air patrol)
//   'bfm'       - fighter school: one against one, guns and IR missiles
//  role: 'wing' (an AI lead, you are number two) or 'lead' (you lead, an AI wingman follows your orders)
import { V, add, sub, mul, len, norm, dot, clamp, DEG, rng, qheading } from './util.js';
import { Aircraft } from './sim.js';
import { AIPilot, WingmanPilot, steerTowards } from './ai.js';
import { InstructorPilot } from './autopilot.js';
import { BANDITS, AIRCRAFT, buildLoadout, missilesFor } from './specs.js';
import { makeAce, TAUNT, pickLine } from './aces.js';
import { GroundForces } from './ground.js';
import { paintSkin } from './paint.js';
import { homeDefence, carrierGroup, buildTarget, startBattle } from './sites.js';

const $ = (id) => document.getElementById(id);

// an AI pilot that keeps its weapons quiet (peacetime): it flies its route, and only defends itself
export class TransitPilot extends AIPilot {
  constructor(ac, route, thr = 0.78) { super(ac, 'normal', null); this.route = route; this.leg = 0; this.waved = false; this.thr = thr; }
  think(world) { this.ac.trigger = false; const t = this.findThreat(world); if (t) { this.threat = t; this.state = 'defend'; this.defendTimer = 2; } else if ((this.defendTimer -= 0.1) <= 0) this.state = 'transit'; }
  fly(dt, world) {
    if (this.state === 'defend' && this.threat && this.threat.alive) { const [d, th, g] = this.defend(world); steerTowards(this.ac.fm, d, this.ac.controls, g, 0.8); this.ac.controls.throttle = th; return; }
    const tgt = this.route[Math.min(this.leg, this.route.length - 1)];
    if (len(V(tgt.x - this.ac.pos.x, tgt.y - this.ac.pos.y, 0)) < 2500 && this.leg < this.route.length - 1) this.leg++;
    steerTowards(this.ac.fm, norm(sub(tgt, this.ac.pos)), this.ac.controls, 0.4, 0.7);
    this.ac.controls.throttle = this.thr;
  }
}
// an airliner brought home.  Its own simple control law (a bank angle for the heading, the stick for the flight
// path angle): a gentle descent to a point 22 km out on the extended centre line of the runway, a straight-in
// approach on a 3 degree glide path, the flare, the landing roll and the brakes.
class LinerPilot {
  constructor(ac, field) { this.ac = ac; this.f = field; this.phase = 'iaf'; this.t = 0; ac.pilot = this; }
  think() {}
  fly(dt) {
    const ac = this.ac, fm = ac.fm, c = ac.controls, f = this.f, pos = ac.pos, y0 = f.y - 1500 + 250, G = Math.tan(3 * DEG);
    this.t += dt; c.airbrake = false; c.brakes = false; c.yaw = 0;
    const bank = Math.asin(clamp(-fm.right.z, -1, 1)), hdg = Math.atan2(ac.forward.x, ac.forward.y);
    const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    const turnTo = (want, maxBank = 22 * DEG) => { const phi = clamp(wrap(want - hdg) * 1.6, -maxBank, maxBank); c.roll = clamp((phi - bank) * 2.5, -1, 1); };
    const path = (gam) => { const g0 = Math.asin(clamp(fm.vel.z / Math.max(fm.speed, 30), -1, 1)); c.pitch = clamp((gam - g0) * 10, -1, 1); };
    const speed = (want) => { c.throttle = clamp(0.5 + (want - fm.ias) * 0.03, 0.04, 1); };
    if (this.phase === 'iaf') {
      const dx = f.x - pos.x, dy = (y0 - 22000) - pos.y, d = Math.hypot(dx, dy);
      const zWant = Math.min(pos.z, f.elevation + 1400 + Math.max(0, d - 4000) * 0.03);
      turnTo(Math.atan2(dx, dy)); path(clamp((zWant - pos.z) / Math.max(d, 3000), -0.07, 0.03)); speed(150);
      if (d < 3000) this.phase = 'intercept';
    } else if (this.phase === 'intercept') {
      const lat = f.x - pos.x, zWant = f.elevation + (y0 - pos.y) * G + 60;
      turnTo(Math.atan2(clamp(lat / 2500, -1, 1) * 0.8, 1)); path(clamp((zWant - pos.z) / 2500, -0.07, 0.03)); speed(125);
      if (y0 - pos.y < 9000 && Math.abs(lat) < 900) { this.phase = 'final'; if (!fm.gearDown) ac.toggleGear(); }
    } else if (this.phase === 'final') {
      const lat = f.x - pos.x, zWant = f.elevation + Math.max(0, y0 - pos.y) * G, vApp = (ac.spec.rotateIas || 78) * 1.45;
      turnTo(Math.atan2(clamp(lat / 1800, -0.3, 0.3), 1), 12 * DEG);
      path(-G + clamp((zWant - (pos.z - fm.gearHeight)) / 400, -0.04, 0.03)); speed(vApp);
      if (!fm.gearDown) ac.toggleGear();
      if (pos.z - f.elevation < fm.gearHeight + 14) this.phase = 'flare';
    } else if (this.phase === 'flare') {
      const h = pos.z - f.elevation - fm.gearHeight, sink = clamp(0.9 + h * 0.14, 0.9, 3);
      turnTo(Math.atan2(clamp((f.x - pos.x) / 1800, -0.1, 0.1), 1), 6 * DEG); path(-sink / Math.max(fm.speed, 40));
      c.throttle = clamp(0.2 + ((ac.spec.rotateIas || 78) * 1.3 - fm.ias) * 0.04, 0, 0.7);
      if (fm.onGround) { this.phase = 'rollout'; this.t = 0; }
    } else {
      c.throttle = 0; c.pitch = 0; c.roll = clamp(-bank * 2, -1, 1); c.brakes = this.t > 2;
      c.yaw = clamp(wrap(0 - hdg) * 4 - (pos.x - f.x) * 0.02, -1, 1);
    }
  }
}
// the AI flight lead: flies to the fight with you on its wing, fights, comes home
class LeadPilot extends AIPilot {
  constructor(ac, skill, area) { super(ac, skill, area); }
}

const MAX_ACTIVE_RED = 4, REINFORCE_GAP = 90;

export class Mission {
  // m: { kind, role, place, playerType, blue: [{type, n}], red: [{type, n, power}], skill, minutes, title, front, power, permadeath }
  constructor(game, m, onEnd) {
    this.g = game; this.m = m; this.onEnd = onEnd; this.t = 0; this.over = false; this.result = null;
    this.calls = { expected: 0, made: 0, late: 0 }; this.pending = null; this.idTime = 0; this.escortTime = 0; this.phase = 'ingress';
    this.kills = []; this.blueLost = []; this.redLost = [];
    const g = game, f = this.home = g.opts.carrierStart && g.carrier && g.carrier.active !== false && !m.drill ? { x: g.carrier.x, y: g.carrier.y, elevation: 20 } : g.terrain.airfield, r = this.rnd = rng(Math.floor(Math.random() * 1e9));
    // the fight: 25 km from the base, on the enemy's side of it
    const dir = norm(V(Math.sin(m.bearing ?? 60 * DEG), Math.cos(m.bearing ?? 60 * DEG), 0));
    const lim = g.terrain.half - 12000;
    const P = this.P = this.fightAt(f, dir, lim);
    this.dir = norm(sub(P, V(f.x, f.y, 0)), dir);
    if (m.war) { this.homeGuns(); if (m.war.type === 'air' && !m.over) this.battleBelow();          // (no tanks in the middle of a city)
      }
    this.area = { x: P.x, y: P.y, r: 20000, engage: 36000 };
    g.nav.zone = { ...this.area }; g.state.missionLine = (m.title || 'BEVETÉS').toUpperCase();   // the HUD's zone mark: the fight
    const p = g.player, far = m.airborne ? this.runIn(P, m.airDist || 46000) : 16000, start = add(P, mul(this.dir, -far));
    const z = m.airborne && m.airAlt ? Math.max(0, g.terrain.height(start.x, start.y), g.terrain.height(start.x + this.dir.x * 3000, start.y + this.dir.y * 3000)) + m.airAlt : m.airborne ? Math.max(8200, g.terrain.height(P.x, P.y) + 6500) : Math.max(5000, g.terrain.height(start.x, start.y) + 1800);
    const hdg = Math.atan2(this.dir.x, this.dir.y);
    if (m.kind !== 'scramble' && !m.groundStart) {      // air start: on the way to the fight
      const fm = p.fm;
      fm.onGround = false; fm.pos = V(start.x, start.y, z); fm.vel = mul(V(Math.sin(hdg), Math.cos(hdg), 0), 230);
      fm.quat = qheading(hdg / DEG, 0); fm.gearDown = false; fm.gearPos = 0; fm.groundZ = undefined;
      p.controls.throttle = 0.9; fm.engine = 0.9;
      g.cam.reset(p);
    }
    g.radio.callsign = m.callsign || 'VIPER 1-1';
    // your flight: the AI lead (you on its wing) or your AI wingman
    const side = V(this.dir.y, -this.dir.x, 0);
    // after a take-off the rest of the flight is already up ahead, on the way to the fight
    const ref = m.groundStart ? V(p.pos.x + this.dir.x * 3500, p.pos.y + this.dir.y * 3500, p.pos.z + 1600) : p.pos;
    const blueSpec = (t) => BANDITS[t] || BANDITS.f16;
    const mk = (spec, team, pos, heading, name) => {
      const loadout = spec.internal || spec.id === 'f16' ? 'default' : buildLoadout(spec, 2, 4).layout;
      const ac = new Aircraft(spec, name, team, pos, heading / DEG, 230, { livery: 'viper', missiles: missilesFor(spec, true), loadout, rnd: rng(Math.floor(r() * 1e9)) });
      if (team === 'blue' && g.opts.jetSkins && g.opts.jetSkins[spec.id]) { try { ac.skin = paintSkin(g.opts.jetSkins[spec.id]); } catch (e) { /* the factory paint */ } }          // (the squadron's markings)
      g.world.addAircraft(ac);
      return ac;
    };
    this.blue = []; this.mk = mk; this.blueSpec = blueSpec;
    // the flight on the runway next to you (a sortie from the base): lead / wingman and the allies stand in rows
    // behind the start line and take off one after the other; they are handed over to their fighting pilots in the air
    const field = g.terrain.airfield, onRunway = !!m.groundStart && m.groundFlight !== false;
    this.team = [];
    // the team stands AHEAD of you on the runway, in rows of three; the front row goes first, so you see them take off
    // and follow (the lead / wingman is in the front row)
    const hasFlightMate = m.role === 'wing' || m.wingman !== false;
    const nTeam = Math.min(9, (hasFlightMate ? 1 : 0) + (m.blue || []).reduce((n, grp) => n + grp.n, 0)), rows = Math.max(1, Math.ceil(nTeam / 3));
    const LANES = [-14, 14, 0];
    const onGround = (spec, name, kind) => {
      const i = this.team.length;
      if (i >= 9) return null;
      const row = rows - 1 - Math.floor(i / 3), lane = LANES[i % 3], x = field.x + lane, y = field.y - 1380 + 75 * (row + 1), z = g.terrain.height(x, y);
      const ac = mk(spec, 'blue', V(x, y, z), 0, name);
      ac.fm.placeOnGround(x, y, z, 0); ac.controls.throttle = 0; ac.fm.parkBrake = false;
      new InstructorPilot(ac, field, { circuits: 0, lane });
      ac.crew = { kind, delay: 6 + Math.floor(i / 3) * 6 + (i % 3) * 1.5, rolling: false, handed: false };
      this.team.push(ac); this.blue.push(ac);
      return ac;
    };
    if (m.role === 'wing') {
      const spec = blueSpec(m.leadType || m.playerType), nm = `${m.leadName || (m.callsign || 'VIPER 1-1').replace(/-\d$/, '-1')} (vezér)`;
      const lead = this.lead = onRunway ? onGround(spec, nm, 'lead') : mk(spec, 'blue', add(ref, add(mul(this.dir, 260), mul(side, -180))), hdg, nm);
      if (!onRunway) { lead.pos.z = ref.z + 20; this.pilotFor(lead, 'lead'); this.blue.push(lead); }
      lead.isLead = true;
      g.radio.callsign = (m.callsign || 'VIPER 1-1').replace(/-\d$/, '-2');
    } else if (m.wingman !== false) {
      const spec = blueSpec(m.wingType || (m.heavy ? 'f15' : m.playerType)), nm = `${m.wingName || 'Kísérő'} (2-es)`;
      let w;
      if (onRunway) w = onGround(spec, nm, 'wing');
      else { w = mk(spec, 'blue', add(ref, add(mul(this.dir, -260), mul(side, 170))), hdg, nm); this.pilotFor(w, 'wing'); this.blue.push(w); }
      if (w) g.wingman = w;
    }
    // more friendly flights (allies), on both sides of yours
    let k = 0;
    for (const grp of m.blue || []) for (let i = 0; i < grp.n; i++, k++) {
      const spec = blueSpec(grp.type), nm = `${grp.label || 'Szövetséges'} ${k + 1} (${spec.short})`;
      let ac = onRunway ? onGround(spec, nm, 'ally') : null;
      if (!ac) {                                                                       // no room on the runway: already in the air
        const pos = add(add(ref, mul(side, (k % 2 ? 1 : -1) * (2500 + 1200 * Math.floor(k / 2)))), mul(this.dir, -800 * Math.floor(k / 2)));
        ac = mk(spec, 'blue', pos, hdg, nm); this.pilotFor(ac, 'ally'); this.blue.push(ac);
      }
      ac.power = grp.power;
    }
    // air policing: weapons hold for everybody on your side, the lead and the wingman as well
    this.holdAll = m.kind === 'intercept';
    if (this.holdAll) for (const a of this.blue) if (a.pilot) a.pilot.holdFire = true;
    // the other side
    this.scn = m.scenario || 'ident';                    // air policing: 'ident' (a foreign fighter), 'liner' (an airliner in trouble), 'hostile' (it attacks)
    this.weaponsFree = false; this.hostileAct = false; this.answered = false;
    this.red = [];
    // the enemy comes in groups: at most 4 at once, the rest as reinforcements once the first group is thinned out
    const queue = [];
    for (const grp of m.red || []) for (let i = 0; i < grp.n; i++) queue.push(grp);
    this.reserveRed = queue.slice(MAX_ACTIVE_RED); this.reinfT = 0; this.redK = 0;
    this.spawnRed = (grp, back = 0) => {
      const k = this.redK++;
      const spec = BANDITS[grp.type] || BANDITS.su35;
      const at = grp.at || (this.guardAt ? this.guardAt(k, grp) : null), zone = grp.area || (this.guardAt && this.guardArea) || this.area;
      const pos = at ? V(at.x, at.y, 0) : add(add(P, mul(this.dir, 14000 + back + r() * 5000)), mul(side, ((k % 5) - 2) * 2600)), lim3 = g.terrain.half - 4000;
      pos.x = clamp(pos.x, -lim3, lim3); pos.y = clamp(pos.y, -lim3, lim3);
      pos.z = at && at.z ? at.z : Math.max(r() * 3000 + 4000, g.terrain.height(pos.x, pos.y) + 1500);
      const ac = mk(spec, 'red', pos, hdg + Math.PI, `${spec.short} ${k + 1}`);
      ac.power = grp.power;
      if (grp.ace) {                                     // the rival (careermode.js): his name, paint and voice
        makeAce(ac, grp.ace, { toughness: grp.toughness || 1.5 });
        g.radio.names.ace = `★ ${grp.ace.name.toUpperCase()}`;
        if (grp.aceLine !== '') this.say('ace', grp.aceLine || grp.ace.hello, 2500);
      }
      if (m.kind === 'intercept' && !this.warMode) {
        const lim2 = g.terrain.half - 6000, route = [add(P, mul(side, -30000)), add(P, mul(side, -60000))].map((q) => V(clamp(q.x, -lim2, lim2), clamp(q.y, -lim2, lim2), pos.z));
        ac.fm.pos = add(add(P, mul(side, 22000)), mul(this.dir, 3000)); ac.fm.pos.z = this.scn === 'liner' ? 3600 : 7000;
        new TransitPilot(ac, route, this.scn === 'liner' ? 0.55 : 0.78);
        ac.passive = true;
      } else if (spec.bomber) {             // bombers head for the base in a straight line; only their escorts fight
        const lim2 = g.terrain.half - 6000, route = [V(f.x, f.y, pos.z), add(V(f.x, f.y, 0), mul(this.dir, -40000))].map((q) => V(clamp(q.x, -lim2, lim2), clamp(q.y, -lim2, lim2), pos.z));
        new TransitPilot(ac, route, 0.7); ac.passive = true;
      } else new AIPilot(ac, grp.ace ? 'ace' : m.skill || 'normal', zone);
      this.red.push(ac);
      return ac;
    };
    for (const grp of queue.slice(0, MAX_ACTIVE_RED)) this.spawnRed(grp);
    this.radioOff = g.radio.onCall((call) => this.heard(call));
    this.panel = $('tutorial'); this.panel.hidden = false;
    this.embedded = !!m.embedded;                        // a Sortie (sortie.js) runs the rest: take-off, landing, the log
    this.say('lead', this.briefLine());
    if (m.role === 'wing') this.expect('ack', 10);
    this.render();
  }
  // how far back along the way in there is still map
  runIn(P, d) { const lim = this.g.terrain.half - 4500; while (d > 16000 && (Math.abs(P.x - this.dir.x * d) > lim || Math.abs(P.y - this.dir.y * d) > lim)) d -= 1000; return d; }
  // where it is fought: 24 km from the base on the enemy's side (strike.js: at its target; raid.js: on the bombers' way)
  fightAt(f, dir, lim) { const W = this.g.worldInfo, q = this.m.over && W && W.frame && W.frame.toLocal(...this.m.over); if (q && Math.hypot(q[0] - f.x, q[1] - f.y) > 9000) return V(clamp(q[0], -lim, lim), clamp(q[1], -lim, lim), 0);          // (over a city)
    return V(clamp(f.x + dir.x * 24000, -lim, lim), clamp(f.y + dir.y * 24000, -lim, lim), 0); }
  // the war: your own side's air defence stands around the base (or sails with the carrier)
  homeGuns() {
    const g = this.g, w = g.world, skill = { easy: 0.25, normal: 0.55, hard: 0.8, ace: 1 }[this.m.skill] ?? 0.55;
    if (!w.ground) w.ground = new GroundForces(g.terrain, Math.floor(Math.random() * 1e9), { skill });
    w.ground.time = w.time;
    if (w.ground.sites.some((s) => s.home)) return;
    if (g.opts.carrierStart && g.carrier && g.carrier.active !== false) carrierGroup(w.ground, g.carrier); else homeDefence(w.ground, g.terrain.airfield);
  }
  // an air battle over a land front: under it the troops fight (only to see: tank against tank, a little flak); it starts
  // when you come near
  battleBelow() {
    const g = this.g, T = g.terrain, P = this.P, gf = g.world.ground, m = this.m;
    if ((g.view && g.view.quality === 'low') || m.front === 'atlantic' || !gf) return;
    for (const [dx, dy] of [[0, 0], [3000, 0], [-3000, 0], [0, 3000], [0, -3000], [5000, 5000], [-5000, -5000]]) {
      const x = P.x + dx, y = P.y + dy; let lo = 1e9, hi = -1e9;
      for (let a = 0; a < 8; a++) for (const r of [700, 1900]) { const h = T.rawHeight(x + Math.cos(a * 0.785) * r, y + Math.sin(a * 0.785) * r); lo = Math.min(lo, h); hi = Math.max(hi, h); }
      if (lo < 4 || hi - lo > 420) continue;
      this.below = buildTarget(gf, 'cas', { x, y }, { dir: this.dir, size: 1, foe: m.foe, scenery: true });
      return;
    }
  }
  // who flies the jets of your flight once they are up (strike.js: pilots that also bomb)
  pilotFor(a, kind) {
    const m = this.m;
    if (kind === 'lead') new LeadPilot(a, 'wing', m.kind === 'intercept' ? null : this.area);
    else if (kind === 'wing') new WingmanPilot(a, this.p);
    else new AIPilot(a, m.allySkill || 'normal', this.area);
  }
  briefLine() {
    const m = this.m, cs = this.g.radio.callsign;
    if (m.brief) return m.brief;                          // the story's own words (story.js)
    if (m.kind === 'intercept') return `${cs}, Magic: unknown aircraft approaching the border, intercept and identify. Weapons hold!`;
    if (m.kind === 'bfm') return `${cs}, fight's on in thirty seconds. Guns and heaters only.`;
    return `${cs}, Magic: ${this.red.length} hostile${this.red.length > 1 ? 's' : ''}, bullseye ${String(Math.round(((Math.atan2(this.P.x, this.P.y) / DEG) + 360) % 360)).padStart(3, '0')}. ${m.kind === 'cap' ? 'Hold the CAP.' : 'Clear the sky.'} Fence in.`;
  }
  say(who, text, delay = 400) { this.g.radio.say(this.m.role === 'wing' && who === 'lead' ? 'lead' : who === 'lead' ? 'awacs' : who, text, delay); }
  // the lead asked something: the right answer within `secs` counts for radio discipline
  expect(id, secs) { this.pending = { id, t: secs }; this.calls.expected++; }
  heard(call) {
    if (this.pending && (call.id === this.pending.id || (this.pending.id === 'ack' && call.id === 'ack'))) { this.calls.made++; this.pending = null; }
    if (call.id === 'tally' && this.m.kind === 'intercept') this.tally = true;
    if (call.id === 'backup' && !this.over) { this.backup(); return; }
    if (this.m.kind !== 'intercept' || this.over || this.phase === 'war') return;
    const t = this.red[0], cs = this.g.radio.callsign;
    if (call.id === 'interrogate' && this.phase === 'contact' && !this.answered) { this.answered = true; this.interrogated(t); }
    else if (call.id === 'follow_me' && this.phase === 'signal') this.followMe(t);
    else if (call.id === 'weapons_free_req') {
      if (this.hostileAct) this.say('awacs', `${cs}, weapons free, weapons free!`, 900);
      else this.say('awacs', `${cs}, negative. Hold your fire: he has not committed a hostile act.`, 900);
    }
  }
  // the intruder answers the interrogation, as the scenario says
  interrogated(t) {
    const cs = this.g.radio.callsign;
    if (this.scn === 'liner') {
      this.say('intruder', 'Fighter, this is flight AB two one four: we have lost our navigation and half of our instruments. One hundred forty two passengers, fuel is low. Please help us!', 1500);
      this.say('awacs', `${cs}, copy. Take him home: tell him to follow you. Runway three six is clear for him.`, 6500);
      this.phase = 'signal'; this.expect('follow_me', 60);
    } else if (this.scn === 'hostile') {
      this.say('awacs', `${cs}, no reply. Stay with him, weapons hold.`, 1500);
      if (t.ace) this.say('intruder', 'You again? Go home, little bird.', 3500);
      this.phase = 'wait_hostile'; this.hostileT = this.t + 7;
    } else if (this.scn === 'outbreak') {
      // the last peacetime morning: he answers, and then the war begins
      this.say('intruder', 'Fighter, this is Black Cobra. Enjoy your last quiet morning.', 1500);
      this.phase = 'wait_war'; this.warT = this.t + 9;
    } else if (t.ace || this.rnd() < 0.6) {
      this.say('intruder', t.ace ? 'Fighter, this is Black Cobra. A small navigation error... I am turning back. For now. See you again.'
        : 'Fighter, this is Russian military flight four four one two: navigation error, turning back to the east.', 1500);
      this.beginEscort(t);
    } else {
      this.say('awacs', `${cs}, no answer. Show him the way out: tell him to follow you.`, 1500);
      this.phase = 'signal'; this.expect('follow_me', 45);
    }
  }
  followMe(t) {
    const cs = this.g.radio.callsign;
    if (this.scn === 'liner') {
      this.say('intruder', 'Roger, following you. Thank God.', 1200);
      t.pilot = new LinerPilot(t, this.g.terrain.airfield);
      this.phase = 'land'; this.landT0 = this.t;
      this.say('awacs', `${cs}, tower has him: stay with him until he is down.`, 3000);
    } else { this.say('intruder', 'Wilco, turning.', 1200); this.beginEscort(t); }
  }
  beginEscort(t) { this.phase = 'escort'; this.escortTime = 0; if (t.pilot) t.pilot.leg = 1; }
  // the war breaks out in the middle of an air policing sortie (the career's last peacetime flight): weapons free,
  // the intruder attacks, more of them come over the border
  outbreak(t) {
    if (this.phase === 'war') return;
    this.phase = 'war'; this.warMode = true;
    const g = this.g, cs = g.radio.callsign;
    this.say('awacs', `All stations, all stations, this is Magic. This is not a drill! Multiple hostile groups crossing the border. ${cs}, weapons free, weapons free!`, 300);
    g.hud.splash('KITÖRT A HÁBORÚ!', 'ez nem gyakorlat – fegyver szabad', 3);
    g.sounds.play('caution', 0.7); setTimeout(() => g.sounds.play('caution', 0.7), 600);
    this.hostileAct = this.weaponsFree = true;
    for (const a of this.blue) if (a.pilot) a.pilot.holdFire = false;
    if (t && t.alive) { t.pilot = new AIPilot(t, t.ace ? 'ace' : 'hard', this.area); t.passive = false; }
    for (const type of ['su35', 'mig29', 'su35']) this.spawnRed({ type, n: 1, power: 'ru' }, 3000);
    this.render();
  }
  // the hostile one turns on you
  turnHostile(t) {
    t.pilot = new AIPilot(t, t.ace ? 'ace' : 'normal', this.area); t.passive = false; this.phase = 'hostile';
    this.say('awacs', `${this.g.radio.callsign}, he is turning on you! Defend yourself. Weapons hold until he fires.`, 400);
  }
  // he fired: a hostile act, weapons free for everybody
  hostileActNow() {
    if (this.hostileAct) return;
    this.hostileAct = this.weaponsFree = true;
    for (const a of this.blue) if (a.pilot) a.pilot.holdFire = false;
    this.say('awacs', `${this.g.radio.callsign}, missile in the air! Weapons free, weapons free!`, 200);
    this.g.hud.message('HOSTILE ACT – FEGYVER SZABAD', 'warn', 4, 'wf');
  }
  get p() { return this.g.player; }
  // (the last kill of a fight is drained after the frame in which the fight was already over: the result follows it)
  onEvent(kind, d) {
    this.event(kind, d);
    if (kind === 'kill' && this.result) {
      const r = this.result;
      r.kills = this.kills.length; r.killTypes = this.kills.slice(); r.redLost = this.redLost;
      r.rivalDown = !!this.rivalDown; r.rivalBy = this.rivalBy || null; r.rivalWon = !!this.rivalWon;
      if (this.bombers) r.bombersDown = this.bombers.down;
    }
  }
  event(kind, d) {
    if (kind === 'launch' && this.m.kind === 'intercept' && d.missile && d.missile.shooter && d.missile.shooter.team === 'red') this.hostileActNow();
    if (kind !== 'kill') return;
    const v = d.victim;
    if (v.team === 'red') {
      this.redLost.push(v.spec.id || v.spec.model);
      if (d.killer === this.p) this.kills.push(v.spec.short);
      if (v.ace) {
        this.rivalDown = true; this.rivalBy = d.killer === this.p ? 'you' : 'flight';
        this.say('ace', pickLine(TAUNT.down), 700);
        if (d.killer === this.p) { this.g.hud.splash(`${v.ace.name.toUpperCase()} LELŐVE!`, 'a rivális katapultált – de még visszajöhet', 3); this.g.sounds.play('medal', 0.7); }
      }
      if (v.raider && this.bombers) { this.bombers.down++; if (this.bombers.down >= this.bombers.n) this.say('awacs', `${this.g.radio.callsign}, Magic, last bomber splashed. Home plate is safe!`, 900); }
      if (this.m.kind === 'intercept' && this.phase === 'war') return;
      if (this.m.kind === 'intercept') {
        // only a shot from your own side is a crime; if the intruder simply crashed, the job is lost, nobody is to blame
        if (d.killer && d.killer.team === 'blue') {
          if (this.weaponsFree) { this.say('awacs', `${this.g.radio.callsign}, splash. He started it. RTB.`, 600); this.finish(true, 'neutralised'); }
          else { this.failNote = 'Lelőtted a polgári/idegen gépet békeidőben – hadbíróság!'; this.finish(false, 'shot_intruder'); }
        }
        else { this.say('awacs', `${this.g.radio.callsign}, the target is down on its own. Mission over, RTB.`); this.finish(false, 'intruder_lost'); }
        return;
      }
      if (this.lead && this.lead.alive && d.killer === this.lead) this.say('lead', 'Splash one!', 200);
    } else if (v.team === 'blue') {
      if (v !== this.p) this.blueLost.push(v.spec.id || v.spec.model);
      if (v === this.lead && !(this.csar && this.csar.mate === v)) this.say('awacs', `${this.g.radio.callsign}, your lead is down! You have the flight.`, 600);
      if (v === this.p && d.killer && d.killer.ace) { this.rivalWon = true; this.say('ace', pickLine(TAUNT.win), 1200); }
    }
  }
  // the flight on the runway ahead of you: they roll one row after the other (the front row first), and fly their
  // own tasks once they are well up in the air
  updateTeam(dt) {
    if (!this.team.length) return;
    const p = this.p, g = this.g;
    if (!this.go) { this.go = true; this.goT = 0; }                         // the delays count from the start of the take-off
    for (const a of this.team) {
      const c = a.crew;
      if (!a.alive || c.handed) continue;
      if (this.go && !c.rolling && this.t - this.goT >= c.delay) {
        c.rolling = true; if (a.pilot && a.pilot.release) a.pilot.release();
        const nm = c.kind === 'lead' ? 'Lead' : c.kind === 'wing' ? 'Two' : a.name.split(' ')[0];
        this.say(c.kind === 'wing' ? 'wing' : c.kind === 'lead' ? 'lead' : 'awacs', `${nm}, rolling.`, 100);
      }
      if (c.rolling && a.pos.z - g.terrain.height(a.pos.x, a.pos.y) > 140) { c.handed = true; this.handOver(a); }
    }
  }
  handOver(a) {
    this.pilotFor(a, a.crew.kind);
    if (a.pilot && a.pilot.patrolAlt !== undefined) a.pilot.patrolAlt = Math.max(a.pilot.patrolAlt, this.g.terrain.height(this.P.x, this.P.y) + 4200 + (this.team.indexOf(a) % 3) * 350);          // (handed over just after take-off: up to a proper height)
    if (this.holdAll && !this.weaponsFree && a.pilot) a.pilot.holdFire = true;
  }
  update(dt) {
    if (this.over) return;
    this.t += dt;
    this.updateTeam(dt);
    const p = this.p, m = this.m;
    if (this.pending && (this.pending.t -= dt) <= 0) { this.calls.late++; this.pending = null; this.g.hud.message('A vezér választ várt a rádión (I)!', 'warn', 2.5, 'radio'); }
    // the lead's radio calls: tally, engage
    const reds = this.red.filter((a) => a.alive);
    const near = reds.length ? Math.min(...reds.map((a) => len(sub(a.pos, p.pos)))) : 1e9;
    if (this.phase === 'ingress' && near < (this.mergeAt || 32000)) {
      this.phase = 'merge';
      if (m.kind === 'intercept') { this.say('awacs', `${this.g.radio.callsign}, target bearing ${this.bearingTo(reds[0])}, ${Math.round(near / 1852)} miles. Call tally.`); this.expect('tally', 40); }
      else if (m.role === 'wing') { this.say('lead', `${this.g.radio.callsign.replace(/-\d$/, '-1')}, tally ${reds.length}, engage! Two, cover me.`); this.expect('ack', 8); }
      else this.say('awacs', `${this.g.radio.callsign}, ${reds.length} hostiles, ${Math.round(near / 1852)} miles, hot. Cleared to engage.`);
    }
    if (m.kind === 'intercept' && reds[0]) {
      const t = reds[0], d = len(sub(t.pos, p.pos)), cs = this.g.radio.callsign;
      this.g.radio.talkOk = d < 10000 && !this.over;                // the radio calls to the other aircraft work in range
      if (this.phase === 'ingress' || this.phase === 'merge') {
        this.idTime = d < 600 ? this.idTime + dt : Math.max(0, this.idTime - dt * 0.5);
        if (this.idTime > 8) {
          this.phase = 'contact'; this.contactT0 = this.t;
          this.say('you', `${cs}: identified, ${this.scn === 'liner' ? 'civil airliner, narrow body, no weapons' : `${t.spec.short}, no weapons visible`}.`);
          this.say('awacs', this.scn === 'liner' ? 'Civil airliner, no flight plan, no radio on guard. Interrogate him on guard frequency.' : 'Copy ID. He does not answer on guard. Interrogate him: ask who he is.', 1500);
          this.expect('interrogate', 60);
        }
      } else if (this.phase === 'contact' && (this.scn === 'hostile' || this.scn === 'outbreak') && this.t - this.contactT0 > 40) { this.answered = true; this.interrogated(t); }
      else if (this.phase === 'wait_hostile' && this.t > this.hostileT) this.turnHostile(t);
      else if (this.phase === 'wait_war' && this.t > this.warT) this.outbreak(t);
      else if (this.phase === 'hostile' && !this.hostileAct) {
        // hostile intent without a shot: a radar lock on you, his guns firing, or half a minute of attack manoeuvres
        this.hostileT2 = (this.hostileT2 || 0) + dt;
        if ((p.rwr && p.rwr.maxLevel >= 2) || (t.gun && t.gun.firing) || this.hostileT2 > 30) this.hostileActNow();
      } else if (this.phase === 'escort') {
        this.escortTime = d < 3500 ? this.escortTime + dt : this.escortTime;
        if (this.escortTime > 40) { this.phase = 'done'; this.say('awacs', `${cs}, good work, target left the area. RTB.`); this.finish(true); return; }
      } else if (this.phase === 'land') {
        if (t.onGround && t.speed < 25) { this.phase = 'done'; this.say('awacs', `${cs}, he is down safely. Good work, RTB.`); this.say('intruder', 'We are down. Thank you, fighter!', 800); this.finish(true, 'landed'); return; }
        if (this.t - this.landT0 > 900) { this.finish(false, 'intruder_lost'); return; }
      }
    }
    // the intruder flew on out of our airspace before you got to it
    if (m.kind === 'intercept' && reds[0] && ['ingress', 'merge', 'contact', 'signal', 'wait_hostile'].includes(this.phase) && reds[0].pilot.route
      && reds[0].pilot.leg >= reds[0].pilot.route.length - 1 && len(V(reds[0].pos.x - reds[0].pilot.route[1].x, reds[0].pos.y - reds[0].pilot.route[1].y, 0)) < 3500) {
      this.say('awacs', `${this.g.radio.callsign}, the target has left our airspace. Mission over, RTB.`); reds[0].alive = false; this.finish(false, 'escaped'); return;
    }
    if (this.reserveRed.length && this.phase !== 'ingress') {
      this.reinfT += dt;
      if (reds.length <= 1 || this.reinfT > REINFORCE_GAP) {
        const n = Math.min(this.reserveRed.length, 3), grp = this.reserveRed.splice(0, n);
        for (const gr of grp) reds.push(this.spawnRed(gr, 6000));          // (they count at once: the fight is not over)
        this.reinfT = 0;
        this.say('awacs', `${this.g.radio.callsign}, reinforcements: ${n} more hostile${n > 1 ? 's' : ''} inbound, bearing ${this.bearingTo(this.red[this.red.length - 1])}.`);
      }
    }
    if (this.below && !this.below.battle.on && Math.hypot(p.pos.x - this.below.x, p.pos.y - this.below.y) < 17000) startBattle(this.g.world.ground, this.below);
    this.twistStep(dt, reds);
    if (this.endStep(dt, reds)) return;
    if (!p.alive && !this.over) this.finish(false, 'killed');
    if (p.ejected && this.g.chute && this.g.chute.landed && !this.over) this.finish(false, 'ejected');
    if (this.t % 1 < dt) this.render();
  }
  // is the job done (or out of time)?  true: the mission is over (strike.js and raid.js have their own)
  endStep(dt, reds) {
    const m = this.m;
    if ((m.kind !== 'intercept' || this.phase === 'war') && !reds.length && this.red.length && !this.reserveRed.length && !(this.csar && !this.csar.done)) {
      this.say('awacs', `${this.g.radio.callsign}, picture clean. Good work, RTB.`); this.finish(true, this.phase === 'war' ? 'outbreak' : null); return true;
    }
    if (m.kind === 'cap' && this.t > (m.minutes || 8) * 60 && !(this.csar && !this.csar.done)) { this.say('awacs', 'CAP time complete, RTB.'); this.finish(true); return true; }
    if (this.t > (m.minutes || 12) * 60 + 300) { this.finish(m.kind === 'cap'); return true; }
    return false;
  }
  bearingTo(a) { return String(Math.round(((Math.atan2(a.pos.x - this.p.pos.x, a.pos.y - this.p.pos.y) / DEG) + 360) % 360)).padStart(3, '0'); }
  // REQUEST BACKUP: when the enemy outnumbers your side, AWACS sends a pair (more for a big gap), once per sortie
  backup() {
    const g = this.g, p = this.p, cs = g.radio.callsign, say = (t) => g.radio.say('awacs', t, 1200);
    const reds = this.red.filter((a) => a.alive).length + this.reserveRed.length, blues = this.blue.filter((a) => a.alive).length + (p.alive ? 1 : 0);
    if (this.m.kind === 'intercept' || this.m.kind === 'bfm') { say(`${cs}, Magic, negative, no assets for this task.`); return; }
    if (this.backupSent) { say(`${cs}, Magic, negative, all assets committed. You are on your own.`); return; }
    if (reds <= blues) { say(`${cs}, Magic, negative, you are not outnumbered. ${reds} hostiles, ${blues} friendlies.`); return; }
    this.backupSent = true;
    const n = Math.min(4, reds - blues + 1), spec = this.blueSpec(this.m.heavy ? 'f15' : this.m.playerType), back = norm(V(-p.forward.x, -p.forward.y, 0), V(0, -1, 0));
    for (let i = 0; i < n; i++) {
      const pos = add(p.pos, add(mul(back, 9000 + i * 400), V(back.y * (i - (n - 1) / 2) * 900, -back.x * (i - (n - 1) / 2) * 900, 0)));
      pos.z = Math.max(p.pos.z, g.terrain.height(pos.x, pos.y) + 1500);
      const ac = this.mk(spec, 'blue', pos, Math.atan2(-back.x, -back.y), `Erősítés ${i + 1} (${spec.short})`);
      new AIPilot(ac, this.m.allySkill || 'normal', this.area); this.blue.push(ac);
    }
    say(`${cs}, Magic, copy. ${n === 2 ? 'Two' : n === 3 ? 'Three' : 'Four'} ${spec.short} scrambled to your position, one minute out.`);
    g.hud.message(`ERŐSÍTÉS ÚTON: ${n} ${spec.short} jön a segítségedre`, 'good', 5, 'backup');
  }
  // time compression and the transit autopilot (timewarp.js) for a mission flown on its own (the story): the way
  // to the fight may be short; nothing while a downed mate is covered
  warpBlock() { return this.csar && !this.csar.done ? 'fedezd a társadat' : ''; }
  transitTarget() {
    if (this.embedded || this.over || this.phase !== 'ingress') return null;
    return { x: this.P.x, y: this.P.y, z: Math.max(this.p.pos.z, 5000), r: 26000, name: this.m.kind === 'intercept' ? 'A CÉLPONT FELÉ' : 'A HARC FELÉ' };
  }
  // ---------------------------------------------------------------- the twists (the plan changes in the air)
  // m.twist: 'bombers' (new tasking: bombers heading for home plate) or 'csar' (your flight mate is hit by a SAM
  // nobody saw, ejects, and you cover him until the rescue helicopter is there).  It comes a while into the fight.
  twistStep(dt, reds) {
    const m = this.m, g = this.g;
    if (m.twist && !this.twist && this.phase !== 'ingress' && !this.over && (this.kills.length >= 1 || this.t - (this.mergeT || (this.mergeT = this.t)) > 70)) {
      this.twist = { kind: m.twist };
      if (m.twist === 'bombers') this.twistBombers();
      else if (m.twist === 'csar' && !this.twistCsar()) this.twist = { kind: 'none' };
    }
    if (this.bombers) {
      const f = this.home;
      for (const a of this.red) {
        if (!a.raider || !a.alive || Math.hypot(a.pos.x - f.x, a.pos.y - f.y) > 4500) continue;
        // over the base: the bombs fall, the bomber turns for home (out of the picture)
        this.bombers.through++;
        g.world.emit('explosion', { pos: V(f.x + 300, f.y + 200, f.elevation), size: 3, ground: true, kind: 'strike' });
        g.world.aircraft = g.world.aircraft.filter((x) => x !== a); a.alive = false; a.crashed = true;
        g.hud.message('A BOMBÁZÓ ÁTJUTOTT – bombák a bázison!', 'bad', 5, 'twist');
        this.say('awacs', `${g.radio.callsign}, Magic, a bomber got through! Home plate is hit.`, 300);
      }
    }
    if (this.csar && !this.csar.done) this.csarStep(dt);
    void reds;
  }
  twistBombers() {
    const g = this.g, foe = ((this.m.red || [])[0] || {}).power || 'ru';
    this.bombers = { n: 2, down: 0, through: 0 };
    for (let i = 0; i < 2; i++) { const a = this.spawnRed({ type: 'bomber', n: 1, power: foe }, 2000 + i * 1500); a.raider = true; }
    const b = this.red[this.red.length - 1];
    this.say('awacs', `${g.radio.callsign}, Magic, new tasking! Two bombers, bearing ${this.bearingTo(b)}, heading for home plate. Intercept, intercept!`, 300);
    g.hud.message('ÚJ FELADAT: 2 BOMBÁZÓ TART A BÁZIS FELÉ – állítsd meg őket!', 'warn', 7, 'twist');
    g.sounds.play('caution', 0.6);
    this.render();
  }
  twistCsar() {
    const g = this.g, mate = [this.lead, g.wingman].find((a) => a && a.alive && !a.onGround && a.pos.z - g.terrain.height(a.pos.x, a.pos.y) > 300);
    if (!mate) return false;
    const at = mate.pos.clone(); at.z = g.terrain.height(at.x, at.y);
    this.csar = { mate, at, t: 0, cover: 0, away: 0, need: 90, done: false, who: mate === this.lead ? 'Lead' : 'Two' };
    g.world.emit('explosion', { pos: mate.pos.clone(), size: 1.3, kind: 'warhead' });
    mate.takeDamage(mate.hp + 999, null, 'SA-11', g.world);
    this.say('awacs', `${g.radio.callsign}, Magic, SAM launch! ${this.csar.who} is hit... good chute, good chute! Jolly Green is ninety seconds out. Cover him!`, 400);
    g.hud.message(`ÚJ FELADAT: ${mate === this.lead ? 'a vezéred' : 'a kísérőd'} katapultált – védd, amíg a mentőhelikopter odaér!`, 'warn', 7, 'twist');
    g.guide = { c: V(at.x, at.y, at.z + 400), label: 'KATAPULTÁLT PILÓTA' };
    // they saw the chute too: two of them come for him
    const foe = ((this.m.red || [])[0] || {}), type = foe.type && foe.type !== 'bomber' ? foe.type : 'su35';
    for (let i = 0; i < 2; i++) {
      const a = this.spawnRed({ type, n: 1, power: foe.power || 'ru' }, 1000);
      a.fm.pos = V(at.x + this.dir.x * (11000 + i * 1200) + i * 900, at.y + this.dir.y * (11000 + i * 1200), Math.max(at.z + 2500, 3500));
      if (a.pilot) a.pilot.area = { x: at.x, y: at.y, r: 7000, engage: 18000 };
    }
    this.render();
    return true;
  }
  csarStep(dt) {
    const c = this.csar, p = this.p, g = this.g;
    c.t += dt;
    const d = Math.hypot(p.pos.x - c.at.x, p.pos.y - c.at.y);
    if (d < 8000) { c.cover += dt; c.away = 0; } else c.away += dt;
    if (c.cover >= c.need) {
      c.done = true; c.result = 'rescued'; g.guide = null;
      this.say('awacs', `${g.radio.callsign}, Jolly Green has him! Good work, Sandy.`, 300);
      g.hud.splash('MEGMENTVE!', 'a mentőhelikopter felvette a társadat', 2); g.sounds.play('medal', 0.6);
    } else if (c.away > 35) {
      c.done = true; c.result = 'captured'; g.guide = null;
      this.say('awacs', `${g.radio.callsign}, Magic... we lost him. Enemy troops have reached the chute.`, 300);
      g.hud.message('A TÁRSADAT ELFOGTÁK – túl messzire mentél', 'bad', 6, 'twist');
    }
  }
  finish(won, why = null) {
    if (this.over) return;
    this.over = true;
    const p = this.p, f = this.home;
    const overEnemy = dot(sub(p.pos, V(f.x, f.y, 0)), this.dir) > 20000;
    const status = p.ejected ? 'ejected' : !p.alive ? 'shot_down' : 'ok';
    const lostOwn = p.ejected || !p.alive;
    this.result = {
      won, why, status, overEnemy, kills: this.kills.length, killTypes: this.kills.slice(), playerType: this.m.playerType,
      blueLost: this.blueLost.concat(lostOwn ? [this.m.playerType] : []), redLost: this.redLost,
      radio: this.calls.expected ? Math.round(100 * this.calls.made / this.calls.expected) : 100, time: this.t, hpLeft: p.alive ? Math.max(0, p.hp / p.spec.hp) : 0,
      rivalMet: this.red.some((a) => a.ace), rivalDown: !!this.rivalDown, rivalBy: this.rivalBy || null, rivalWon: !!this.rivalWon,
      twist: this.twist ? this.twist.kind : null, bombersThrough: this.bombers ? this.bombers.through : 0, bombersDown: this.bombers ? this.bombers.down : 0,
      csar: this.csar ? (this.csar.result || 'captured') : null, ...this.extra(),
    };
    if (this.csar && !this.csar.done) { this.csar.done = true; this.g.guide = null; }
    if (this.embedded) {
      this.g.hud.message(won ? 'KÜLDETÉS TELJESÍTVE – térj haza' : 'KÜLDETÉS VÉGE', won ? 'good' : 'warn', 6, 'mission');
      setTimeout(() => this.leave(), 800);
      return;
    }
    this.g.hud.message(won ? 'KÜLDETÉS TELJESÍTVE – Enter: jelentés' : 'KÜLDETÉS VÉGE – Enter: jelentés', won ? 'good' : 'warn', 6, 'mission');
    this.g.state.subBanner = 'Enter: jelentés (debriefing)';
    this.render();
  }
  extra() { return {}; }                               // what a strike or a raid adds to the result
  enter() { if (this.over) this.leave(); }
  respawn() { if (this.over || !this.p.alive) { if (!this.over) this.finish(false, 'killed'); this.leave(); } }
  leave() {
    if (this.closed) return;                             // (not `left`: a strike counts its targets with that)
    this.closed = true;
    if (this.radioOff) this.radioOff();
    this.g.radio.talkOk = false;
    if (!this.embedded) { this.panel.hidden = true; this.g.tutorial = null; this.g.state.banner = this.g.state.subBanner = ''; }
    if (this.onEnd) this.onEnd(this.result || { won: false, status: 'abort', kills: 0, blueLost: [], redLost: [], radio: 0 });
  }
  render() {
    if (this.quiet) return;                               // a Sortie shows its own panel until the fight starts
    const m = this.m, reds = this.red.filter((a) => a.alive).length;
    let task = '';
    if (m.kind === 'intercept') {
      const tk = { contact: 'Kérdezd ki rádión (I): UNKNOWN AIRCRAFT IDENTIFY · FEGYVER TILOS', signal: 'Utasítsd rádión (I): FOLLOW ME', wait_hostile: 'Maradj mellette · FEGYVER TILOS', hostile: 'Védekezz! Tűzengedély csak ha lőnek rád (REQUEST WEAPONS FREE)',
        land: 'Kísérd le a bázisra, amíg le nem száll · NE LŐJ', escort: `Kísérd ki: ${Math.round(this.escortTime)} / 40 s (3,5 km-en belül)` }[this.phase];
      task = this.weaponsFree && this.phase === 'hostile' ? 'FEGYVER SZABAD – semlegesítsd a támadót' : tk || `Repülj mellé 600 m-re és azonosítsd: ${this.idTime.toFixed(1)} / 8 s · FEGYVER TILOS`;
    }
    else if (m.kind === 'cap') task = `Tartsd a légteret: ${Math.max(0, Math.round((m.minutes || 8) * 60 - this.t))} s · ellenség: ${reds}`;
    else task = `Ellenséges gépek: ${reds}${this.reserveRed.length ? ` + ${this.reserveRed.length} erősítés úton` : ''} / ${this.red.length + this.reserveRed.length} · a te lelövéseid: ${this.kills.length}`;
    if (m.kind === 'intercept' && this.phase === 'war') task = `HÁBORÚ – FEGYVER SZABAD · ellenség: ${reds} · a te lelövéseid: ${this.kills.length}`;
    if (this.csar && !this.csar.done) task = `FEDEZD A TÁRSADAT: maradj 8 km-en belül · a helikopter ${Math.max(0, Math.ceil(this.csar.need - this.csar.cover))} s múlva ér oda · ${task}`;
    if (this.bombers && this.bombers.down + this.bombers.through < this.bombers.n) task = `BOMBÁZÓK: ${this.bombers.n - this.bombers.down - this.bombers.through} még úton a bázis felé · ${task}`;
    this.panel.innerHTML = `<div class="tut-head"><span>${m.title || 'Bevetés'}</span></div>
      <h3>${m.kind === 'intercept' ? 'Légtérrendészet (QRA)' : m.kind === 'cap' ? 'Légtérvédelmi járőr (CAP)' : m.kind === 'bfm' ? 'Légiharc-gyakorlat (BFM)' : 'Légtérfölény (sweep)'}</h3>
      <p>${m.role === 'wing' ? 'Te vagy a <b>2-es</b>: tartsd a vezér mellett a helyed, és válaszolj a rádión (<kbd>I</kbd>).' : 'Te vezeted a köteléket: a kísérődnek rádión adhatsz parancsot (<kbd>I</kbd>).'}</p>
      <div class="tut-task ${this.over ? 'done' : ''}"><b>${this.over ? (this.result && this.result.won ? 'KÉSZ' : 'VÉGE') : 'FELADAT'}</b>${task}</div>
      <div class="tut-foot">Rádiófegyelem: ${this.calls.made} / ${this.calls.expected} · Katapultálás: Ctrl+E kétszer</div>`;
  }
}
