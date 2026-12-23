// The war's strikes (career, from the war map): a real target on the ground or at sea, with everything a sortie has
// (mission.js: your flight, the radio, fighters that guard it, REQUEST BACKUP).
//   army     a column on the march with its flak            airbase  parked bombers and fighters, hangars, fuel
//   cas      your company holds against a tank battalion    factory  the halls of an aircraft plant
//   naval    a carrier group or transports, at sea          sead     a long range battery: radars and launchers
// Won when enough of it is destroyed (`need`); after that you may go home or finish the rest: the more, the better
// for the war (warboard.js applySortie takes destroyed / targets).
import { V, norm, len, sub, mul, clamp, DEG } from './util.js';
import { Mission } from './mission.js';
import { AIPilot } from './ai.js';
import { GroundForces } from './ground.js';
import { pickSite, buildTarget, startBattle, SURFACE } from './sites.js';
import { WingStriker, FlightStriker, WingBomber } from './strikeai.js';
import { HeloPilot } from './helo.js';
import { AG_WEAPONS, BANDITS } from './specs.js';

export const STRIKE_KINDS = {
  army: ['Csapás a hadoszlopra', 'Harckocsik és teherautók az úton: ha megtámadod, megállnak és szétszóródnak. Számíts gépágyúkra.', 'A HADOSZLOP'],
  cas: ['Csapataink támogatása', 'A kék jelek a mieink! A piros harckocsik rohamoznak: üsd ki őket, mielőtt áttörnek.', 'A HARCMEZŐ'],
  airbase: ['Légibázis támadása', 'Bombázók, vadászgépek, hangárok, üzemanyag. A radaros rakéták elől bukj le a dombok mögé.', 'A LÉGIBÁZIS'],
  naval: ['Tengeri csapás', 'A rombolók rakétái messzire érnek: alacsonyan, a víz felett közelíts. Az AGM–84 messziről is indítható.', 'A HAJÓK'],
  sead: ['Légvédelem lerombolása (SEAD)', 'A HARM rakéta a radarokra repül. Ha a tűzvezető radar megvan, az indítók vakok.', 'AZ ÜTEG'],
  scud: ['Rakétavadászat', 'Négy indítójármű áll szétszórva: találd meg őket, mielőtt lőnek.', 'AZ INDÍTÓK'],
  factory: ['Gyárbombázás', 'A nagy csarnokokhoz több bomba kell. Erős légvédelem körben.', 'A GYÁR'],
};
const GOAL = { sead: (u) => u.kind === 'fcr' || u.kind === 'lsam' || u.kind === 'radar', cas: (u) => u.def.armour, scud: (u) => u.kind === 'tel', factory: (u) => u.kind === 'plant' || u.kind === 'fuel' || u.kind === 'fighter' || u.kind === 'hangar' };
const NEED = { army: 0.6, cas: 0.75, airbase: 0.5, naval: 0.5, sead: 0.6, factory: 0.5, scud: 0.7 };

export class StrikeMission extends Mission {
  constructor(g, m, onEnd) {
    super(g, { ...m, kind: 'strike' }, onEnd);
    this.mergeAt = 17000; this.transit = { r: m.heavy ? 27000 : 13500, z: Math.max(m.heavy ? 8200 : 4200, g.terrain.height(this.P.x, this.P.y) + 3400), name: 'A CÉL FELÉ' };
    g.nav.zone = { x: this.site.x, y: this.site.y, r: this.type === 'cas' ? 3600 : 3000, engage: 12000, label: 'CÉLTERÜLET' };
    this.area = { x: this.P.x, y: this.P.y, r: 12000, engage: 30000 };
    this.goal = this.site.units.filter((u) => u.team === 'red' && (GOAL[this.type] || ((q) => q.def.primary))(u));
    this.gf.goals = new Set(this.goal);                                    // (what a bomber's salvo takes first: heavy.js, ground.js pickTarget)
    this.total = this.left = this.goal.length; this.need = Math.max(1, Math.ceil(this.total * (NEED[this.type] + (m.heavy ? 0.1 : 0))));
    this.guards = this.site.units.filter((u) => u.team === 'red' && !this.goal.includes(u) && !u.def.primary);
    this.friends = this.site.units.filter((u) => u.team === 'blue' && u.kind === 'tank');
    this.firstHit = null; this.airT = null; this.inT = null; this.met = false; this.groundKills = [];
    g.radio.names.jtac = g.radio.names.jtac || 'JTAC';
    if (m.heavy && m.pair !== false) this.secondBomber();
    this.render();
  }
  // attack helicopters: theirs behind their tanks, two Apaches behind ours (a battle), or over a column on the march
  helicopters() {
    const g = this.g, T = g.terrain, S = this.site, B = S.battle, m = this.m, rank = m.size ?? 1, d = B ? V(B.dir.x, B.dir.y, 0) : norm(V(this.dir.x, this.dir.y, 0)), red = m.foe === 'cn' ? 'z10' : 'ka52';
    const put = (key, team, n, toFoe, acc, name) => {
      const spec = BANDITS[key], L = [], home = V(S.x - toFoe.x * 9000, S.y - toFoe.y * 9000, 0), r = V(toFoe.y, -toFoe.x, 0);
      for (let i = 0; i < n; i++) {
        const x = S.x - toFoe.x * (B ? 4200 : 1500) + r.x * (i * 500 - 250), y = S.y - toFoe.y * (B ? 4200 : 1500) + r.y * (i * 500 - 250);
        const a = this.mk(spec, team, V(x, y, Math.max(0, T.height(x, y)) + 50), Math.atan2(toFoe.x, toFoe.y), name ? `${name} ${i + 1}` : `${spec.short} ${i + 1}`); a.fm.vel = V(toFoe.x * 60, toFoe.y * 60, 0); a.power = team === 'red' ? m.foe : 'us'; a.flares = 16; a.chaff = 0; if (team === 'blue') { a.tag = 'APACHE'; a.helo = true; }
        new HeloPilot(a, { site: S, home, dir: toFoe, acc }); L.push(a);
      }
      return L;
    };
    this.helos = put(red, 'red', rank < 1 ? 1 : rank < 2 ? 2 : 3, mul(d, -1), 0.5); for (const a of this.helos) this.red.push(a);
    this.apaches = B && rank > 0 ? put('ah64', 'blue', 2, d, 0.5, 'Apache') : [];
  }
  // bombers go in pairs: the second one of the same type keeps its place beside you (strikeai.js WingBomber)
  secondBomber() {
    const g = this.g, p = this.p, spec = BANDITS[p.spec.id]; if (!spec) return;
    const hdg = Math.atan2(this.dir.x, this.dir.y), rt = V(this.dir.y, -this.dir.x, 0), b0 = Math.max(p.spec.wingSpan, p.spec.length), slot = V(b0 * 1.7, -b0 * 0.95, b0 * 0.2), up = p.onGround;
    const at = up ? V(p.pos.x + this.dir.x * 4500 + rt.x * 900, p.pos.y + this.dir.y * 4500 + rt.y * 900, p.pos.z + 2200) : V(p.pos.x + rt.x * slot.x + this.dir.x * slot.y, p.pos.y + rt.y * slot.x + this.dir.y * slot.y, p.pos.z + slot.z);
    const store = AG_WEAPONS[p.spec.id === 'b52' || p.spec.id === 'b1b' || p.spec.nation === 'usa' ? 'GBU-31' : 'GBU-54'] || AG_WEAPONS['GBU-54'];
    const b = this.two = this.mk(spec, 'blue', at, hdg, `Kettes (${spec.short || spec.name})`);
    new WingBomber(b, { lead: p, site: this.site, gf: this.gf, goal: () => this.goal, slot, bombs: 5, store, alt: at.z, onDrop: () => this.say('wing', 'Two, bombs away.', 200) });
    this.blue.push(b); if (!g.wingman) g.wingman = null;
  }
  // the target goes up first: the fight is there.  (the map was built with a fitting place for it: world.js)
  fightAt(f, dir, lim) {
    const g = this.g, m = this.m, T = g.terrain, kind = this.type = STRIKE_KINDS[m.strike] ? m.strike : 'army', skill = { easy: 0.25, normal: 0.55, hard: 0.8, ace: 1 }[m.skill] ?? 0.55;
    const gf = this.gf = g.world.ground = new GroundForces(T, Math.floor(Math.random() * 1e9), { skill }); gf.time = g.world.time;
    const made = g.worldInfo && g.worldInfo.site && g.worldInfo.site.kind === kind ? g.worldInfo.site : null;
    let p = made || pickSite((x, y) => T.rawHeight(x, y), T.half, f, m.bearing ?? 1, kind);
    if (!p) { const x = clamp(f.x + dir.x * 26000, -lim, lim), y = clamp(f.y + dir.y * 26000, -lim, lim), q = SURFACE[kind] === 'sea' ? gf.findSea(x, y, 16000) : gf.findLand(x, y, 9000); p = { x: q[0], y: q[1] }; }
    const jets = (m.red || []).map((r) => r.type).filter((t) => t !== 'bomber');
    this.site = buildTarget(gf, kind, p, { dir: norm(V(p.x - f.x, p.y - f.y, 0), dir), size: m.size ?? 1, sams: m.sam || 0, foe: m.foe, raider: m.raider || null, jets: m.parked || jets, carrier: !!m.flattop });
    this.guardArea = { x: this.site.x, y: this.site.y, r: 8000, engage: 17000 };
    return V(this.site.x, this.site.y, 0);
  }
  briefLine() {
    const cs = this.g.radio.callsign, B = String(Math.round(((Math.atan2(this.P.x - this.g.player.pos.x, this.P.y - this.g.player.pos.y) / DEG) + 360) % 360)).padStart(3, '0'), km = Math.round(len(sub(this.P, V(this.g.player.pos.x, this.g.player.pos.y, 0))) / 1852);
    if (this.m.brief) return this.m.brief;
    const what = { army: 'enemy column on the move', cas: 'troops in contact, they need you now', airbase: 'enemy airfield, aircraft in the open', naval: 'enemy ships', sead: 'surface to air battery', factory: 'aircraft plant' }[this.type];
    return `${cs}, Magic: your target, ${what}, bearing ${B}, ${km} miles.${this.red.length ? ` ${this.red.length} fighter${this.red.length > 1 ? 's' : ''} guarding it.` : ''} Fence in.`;
  }
  // the guards fly a patrol over their target and leave you alone until you come near
  guardAt(k) { const a = k * 2.1 + 0.6, r = 4500 + k * 900, T = this.g.terrain; const x = this.P.x + Math.sin(a) * r, y = this.P.y + Math.cos(a) * r; return { x, y, z: Math.max(3800 + k * 500, T.height(x, y) + 2600) }; }
  pilotFor(a, kind) {
    const p = this.p, o = { site: this.site, gf: this.gf, bombs: this.m.heavy ? 0 : this.type === 'sead' || this.type === 'cas' ? 2 : 3, sead: this.type === 'sead', goal: () => this.goal, near: kind === 'wing' ? (this.type === 'naval' ? 30000 : this.type === 'sead' ? 24000 : 12000) : 0, onDrop: (ac, spec) => this.dropCall(ac, spec, kind) };
    if (kind === 'wing') new WingStriker(a, p).arm(o);
    else new FlightStriker(a, kind === 'lead' ? 'wing' : this.m.allySkill || 'normal', { x: this.P.x, y: this.P.y, r: 6000, engage: 26000 }).arm(o);
  }
  dropCall(ac, spec, kind) { if (this.t - (this.callT || -99) < 9) return; this.callT = this.t; this.say(kind === 'wing' ? 'wing' : kind === 'lead' ? 'lead' : 'awacs', `${kind === 'wing' ? 'Two' : kind === 'lead' ? 'Lead' : ac.name.split(' ')[0]}, ${spec.guided === 'radar' ? 'magnum!' : 'weapon away.'}`, 100); }
  onEvent(kind, d) {
    super.onEvent(kind, d);
    if (kind !== 'groundkill') return;
    const u = d.unit;
    if (u.team === 'red') {
      this.groundKills.push(u.kind);
      if (d.killer === this.p) { this.mine = (this.mine || 0) + 1; (this.mineKinds = this.mineKinds || {})[u.kind] = (this.mineKinds[u.kind] || 0) + 1; if (this.type === 'cas' && this.mine === 2) this.say('jtac', 'Good hits, good hits! Keep it coming!', 900); }
      if (u.kind === 'fcr' && this.site.units.some((q) => q.kind === 'lsam' && q.deadAt === null)) { this.say('awacs', `${this.g.radio.callsign}, Magic, their radar is off the air. The launchers are blind!`, 700); this.g.hud.message('A TŰZVEZETŐ RADAR MEGSEMMISÜLT – az indítók vakok', 'good', 4, 'fcr'); }
    } else if (u.site === this.site && u.kind === 'tank') {
      const n = this.friends.filter((q) => q.deadAt === null).length;
      if (n > 0 && n <= 4 && !this.cry) { this.cry = true; this.say('jtac', 'We are losing vehicles down here! We need those bombs now!', 500); this.g.hud.message(`A CSAPATAINK BAJBAN – már csak ${n} harckocsi`, 'bad', 4, 'cas'); }
    }
  }
  // the ground side of the sortie; the air side (guards, flight, radio) runs in Mission.update
  endStep(dt, reds) {
    const g = this.g, p = this.p, d = Math.hypot(p.pos.x - this.site.x, p.pos.y - this.site.y), B = this.site.battle;
    if (this.airT === null && !p.onGround) this.airT = this.t;
    if (this.phase === 'ingress' && d < 13000) this.phase = 'merge';
    if (this.inT === null && d < 9000) this.inT = this.t;
    if (this.firstHit === null && this.site.hit) this.firstHit = this.t - (this.airT || 0);
    if (B && !B.on && (d < 15500 || (this.airT !== null && this.t - this.airT > 150))) {
      startBattle(this.gf, this.site);
      this.say('jtac', `${g.radio.callsign}, Axeman One One: troops in contact! Enemy armour two kilometres in front of our line. Friendlies are marked blue. You are cleared hot!`, 300);
      g.hud.message('A CSATA ELKEZDŐDÖTT – kék = a mieink, piros = az ellenség', 'warn', 6, 'cas');
      this.heloT = this.t + 14;
    }
    if (this.type === 'army' && this.heloT === undefined && (this.m.size ?? 1) > 1 && !this.m.heavy) this.heloT = this.t + 3;
    if (this.heloT !== undefined && !this.helos && this.t > this.heloT && !(B && B.over)) {
      this.helicopters();
      if (B) { this.say('jtac', `Attack helicopters behind their tanks! ${this.apaches.length ? 'Our Apaches are engaging. ' : ''}Get those helos off us!`, 300); g.hud.message(`HARCI HELIKOPTEREK! ${this.helos.length} db ${this.helos[0].spec.short} lövi a tankjainkat – lődd le őket (rakéta vagy ágyú)`, 'bad', 7, 'helo'); }
    }
    if (this.helos && B && B.over && !this.heloOut) { this.heloOut = true; for (const a of [...this.helos, ...this.apaches]) if (a.alive) { a.pilot.o.leave = true; a.pilot.stay = 0; } }
    const left = this.goal.filter((u) => u.deadAt === null).length;
    if (left !== this.left) {
      this.left = left;
      const got = this.total - left;
      if (got < this.need) g.hud.message(`CÉL MEGSEMMISÍTVE – még ${this.need - got} kell a győzelemhez`, 'good', 2.5, 'gk'); else if (left > 0 && this.met) g.hud.message(`CÉL MEGSEMMISÍTVE – ${left} maradt`, 'good', 2.5, 'gk');
      this.render();
    }
    const got = this.total - this.left;
    if (!this.met && (got >= this.need || (B && B.over === 'won'))) {
      this.met = true;
      if (this.left > 0 && !(B && B.over)) {
        g.hud.splash('A CÉL TELJESÍTVE', 'hazamehetsz – vagy pusztítsd el a maradékot is (Enter: vége)', 2.4); g.sounds.play('medal', 0.5);
        this.say('awacs', `${g.radio.callsign}, Magic, good effect on target. You are cleared home, or stay and finish the job.`, 700);
      }
      this.render();
    }
    if (B && B.over && !this.battleEnd) {
      this.battleEnd = this.t;
      if (B.over === 'won') { this.say('jtac', 'They are pulling back! Outstanding work, we owe you one!', 400); g.hud.splash('VISSZAVERTÉTEK!', 'az ellenség visszavonul', 2.2); g.sounds.play('medal', 0.6); }
      else { this.say('jtac', 'We are being overrun... falling back...', 300); g.hud.message('A CSAPATAINKAT LEGYŐZTÉK – elkéstünk', 'bad', 6, 'cas'); }
    }
    if (B && this.battleEnd && this.t - this.battleEnd > 3.5) { this.finish(B.over === 'won'); return true; }
    if (!B && this.left === 0) { this.say('awacs', `${g.radio.callsign}, Magic, target destroyed. RTB.`, 300); this.finish(true); return true; }
    if (!B && this.met && d > 15000) { this.finish(true); return true; }
    // out of bombs and on the way home without having done it: the sortie is over
    if (!this.met && !B && this.inT !== null && d > 21000 && this.bombsLeft() === 0 && !p.onGround) { this.finish(false, 'winchester'); return true; }
    if (this.m.heavy && !this.met && !B && !p.onGround && this.bombsLeft() === 0 && d > 6000 && !g.world.missiles.some((q) => q.alive && q.ag && q.shooter === p)) { this.finish(false, 'winchester'); return true; }          // (a bomber turns away long before the target)
    if (this.t > 17 * 60) { this.finish(this.met, this.met ? null : 'timeout'); return true; }
    void dt; void reds;
    return false;
  }
  bombsLeft() { return this.p.stations ? this.p.stations.reduce((n, s) => n + (s.loaded && s.spec.ag && s.spec.ag !== 'rocket' ? s.rounds || 1 : 0), 0) : 0; }
  // (Enter once it is met: over)
  enter() { if (this.over) this.leave(); else if (this.met && !this.site.battle) this.finish(true); }
  // help for a strike: when fighters outnumber you or the job is big - a pair with bombs
  backup() {
    const g = this.g, p = this.p, cs = g.radio.callsign, say = (t) => g.radio.say('awacs', t, 1200);
    const reds = this.red.filter((a) => a.alive).length + this.reserveRed.length, blues = this.blue.filter((a) => a.alive).length + (p.alive ? 1 : 0);
    if (this.backupSent) { say(`${cs}, Magic, negative, all assets committed. You are on your own.`); return; }
    if (reds <= blues && this.left < 4) { say(`${cs}, Magic, negative. You can handle what is left.`); return; }
    this.backupSent = true;
    const n = Math.min(4, Math.max(2, reds - blues + 1)), spec = this.blueSpec(this.m.heavy ? 'f15' : this.m.playerType), back = norm(V(-p.forward.x, -p.forward.y, 0), V(0, -1, 0));
    for (let i = 0; i < n; i++) {
      const s = (i - (n - 1) / 2) * 900, x = p.pos.x + back.x * (9000 + i * 400) + back.y * s, y = p.pos.y + back.y * (9000 + i * 400) - back.x * s;
      const ac = this.mk(spec, 'blue', V(x, y, Math.max(p.pos.z, g.terrain.height(x, y) + 2000)), Math.atan2(-back.x, -back.y), `Erősítés ${i + 1} (${spec.short})`);
      this.pilotFor(ac, 'ally'); this.blue.push(ac);
    }
    say(`${cs}, Magic, copy. ${['Two', 'Three', 'Four'][n - 2]} ${spec.short} with bombs on the way, one minute out.`);
    g.hud.message(`ERŐSÍTÉS ÚTON: ${n} ${spec.short} bombákkal`, 'good', 5, 'backup');
  }
  extra() {
    const got = this.total - this.goal.filter((u) => u.deadAt === null).length;
    return { strike: this.type, targets: this.total, destroyed: got, defences: this.guards.filter((u) => u.deadAt !== null).length, firstHit: this.firstHit, bombsLeft: this.bombsLeft(),
      friendsLeft: this.friends.length ? this.friends.filter((u) => u.deadAt === null).length : undefined, time: this.t - (this.airT || 0), groundKills: this.mine || 0, mineKinds: this.mineKinds || {} };
  }
  render() {
    if (this.quiet || !this.panel || !this.goal) return;
    const [name, what] = STRIKE_KINDS[this.type], got = this.total - this.left, B = this.site.battle, helos = (this.helos || []).filter((a) => a.alive).length, reds = this.red.filter((a) => a.alive && !a.spec.helo).length, m = this.m;
    const task = this.met ? (B ? 'Az ellenség visszavonul' : `Kész! Hazamehetsz, vagy a maradék ${this.left} célt is pusztítsd el`) : `Célok: ${got} / ${this.need} kell · összesen ${this.total}`;
    const def = this.guards.filter((u) => u.deadAt === null).length;
    this.panel.innerHTML = `<div class="tut-head"><span>${m.title || 'Bevetés'}</span></div><h3>${name}</h3><p>${what}</p>
      <div class="tut-task ${this.over || this.met ? 'done' : ''}"><b>${this.over ? (this.result && this.result.won ? 'KÉSZ' : 'VÉGE') : this.met ? 'TELJESÍTVE' : 'FELADAT'}</b>${task}${this.friends.length ? ` · saját harckocsi: ${this.friends.filter((u) => u.deadAt === null).length} / ${this.friends.length}` : ''}</div>
      <div class="tut-foot">${this.met && !B && !this.over ? '<kbd>Enter</kbd> = vége, irány haza · ' : ''}Légvédelem: ${def}${reds ? ` · vadászok: ${reds}` : ''}${helos ? ` · <b>helikopterek: ${helos}</b>` : ''} · ${this.m.heavy ? '<kbd>V</kbd> célzókamera, <kbd>görgő</kbd> fegyver, <kbd>T</kbd> cél rögzítése, <kbd>Szóköz</kbd> tartva: sorozat – minden bomba más célra' : '<kbd>3</kbd> földi fegyver, <kbd>T</kbd> cél rögzítése, <kbd>6</kbd> célzókamera, <kbd>Szóköz</kbd> oldás'}</div>`;
  }
}
void AIPilot;
