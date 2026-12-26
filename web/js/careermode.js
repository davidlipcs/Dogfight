// Career mode: from the recruiting office to command in World War 3.
//   enlist -> kit and centrifuge -> radio class 1 (the tower) -> the back seat of a T-6 (the instructor flies,
//   you talk to the tower) -> primary training on the T-6 (you fly, with clearances) -> radio class 2 (the
//   flight, the fight) -> Air Force or Navy -> T-38C / T-45C -> radio class 3 (AWACS, orders) -> fighter
//   conversion (a dogfight) -> wings -> air policing as a wingman, then as a flight lead -> World War 3.
// In the war: missions at real places (world map), your own flights and the other powers' air forces
// (campaign.js), the pilots you command (roster.js), awards and promotions; at the top, the politics.
import { GROUND } from './roomstrike.js';
import { AIRCRAFT } from './specs.js';
import { CALLS, recognise } from './radio.js';
import { V, DEG } from './util.js';
import { School, gearUp } from './school.js';
import { InstructorPilot } from './autopilot.js';
import { Sortie } from './sortie.js';
import { FLAGS, RAIDER, isSwarm, isDrop, watched, pickRaider, boardOf, stepBoard, applySortie, resolveRaid, raidOnPlayer, unitOf, nearFront, coastNear, isLandAt, loadGeo, optionsFor, isBallistic } from './warboard.js';
import { WarUI, warDate } from './warui.js';
import { OPS, OP_KP, opDay, opSortie } from './ops.js';
import { MISSIONS, isStrike, starsOf, threatOf, weatherOf, textOf, swarmGoals, cityGoals } from './warmissions.js';
import { POWERS, FRONTS, QUALITY, NATION_NAMES, newWar, loadWar, saveWar, trustOf, alliedWith, atWar,
  proposeAlliance, proposeCeasefire, answerOffer, simulateDay, aiDiplomacy, applyMission, pickTypes, frontEnemies, changeTrust, COST } from './campaign.js';
import { makeRoster, rating, afterSortie, restDay, portraitUrl, HELMETS, RANKS, STATUS_HU } from './roster.js';
import { Grader, Incident, sheetHtml, scoreReply, gradeOf, INCIDENT_NAME } from './exam.js';
import { story, drawPaper, loadImg, savePaper } from './newspaper.js';
import { cityNear } from './landmarks.js';
import { duelOf, RIVAL_DUEL } from './duel.js';
import { taskStore } from './challenges.js';
import { RIVAL, RIVALS, TAUNT, pickLine } from './aces.js';

const $ = (id) => document.getElementById(id);
const KEY = 'dogfight-career2', ROSTER_KEY = 'dogfight-roster';
const asset = (p) => (window.DOGFIGHT_ASSETS && window.DOGFIGHT_ASSETS[p]) || `assets/${p}`;
const person = (n) => asset(`people/${n}.png`);

const STAGES = [
  { id: 'enlist', name: 'Jelentkezés a légierőhöz' },
  { id: 'gear', name: 'Felszerelés és centrifuga (7 G)' },
  { id: 'class1', name: 'Rádióóra 1 – beszélgetés a toronnyal', lessons: ['radio1', 'radio2'] },
  { id: 'backseat', name: 'Hátsó ülés – T-6A: az oktató repül, te rádiózol' },
  { id: 't6', name: 'Alapképzés – T-6A Texan II: te repülsz' },
  { id: 'class2', name: 'Rádióóra 2 – kötelék és légiharc', lessons: ['radio3', 'radio4'] },
  { id: 'branch', name: 'Fegyvernem: Air Force vagy Navy' },
  { id: 'adv', name: 'Haladó képzés – T-38C Talon / T-45C Goshawk' },
  { id: 'class3', name: 'Rádióóra 3 – AWACS, üzemanyag, parancsok, az idegen gép kikérdezése', lessons: ['radio5', 'radio6', 'radio7'] },
  { id: 'bfm', name: 'Vadászgép-átképzés: légiharc egy oktató ellen' },
  { id: 'wings', name: 'Szárnyavatás – hadnagy' },
  { id: 'qra', name: 'Légtérrendészet (Baltikum, Navy: Atlanti-óceán) – 3 bevetés kísérőként (2-es)' },
  { id: 'qralead', name: 'Kötelékvezető – 2 bevetés vezérként' },
  { id: 'ww3', name: 'A 3. világháború' },
];
const QUIZ = {
  radio_check: 'Beültél, és ellenőriznéd, hall-e a torony.', request_taxi: 'Állsz a parkolóban, gurulni szeretnél a pályához.',
  ready_takeoff: 'A pálya elején állsz, mindennel készen.', airborne: 'Most emelkedtél el a pályáról.', inbound: 'Visszatérsz a bázisra, le akarsz szállni.',
  gear_down: 'A végső egyenesen kiengedted a futóművet – jelentsd.', clear_runway: 'Leszálltál, és lehajtottál a pályáról.', emergency: 'Leállt a hajtómű – vészhelyzet!',
  ack: 'A vezér parancsot adott – nyugtázd (2-esként a válasz: „TWO”).', visual: 'Látod a vezér gépét.', blind: 'Elvesztetted szem elől a vezért.',
  tally: 'Meglátod az ellenséges gépet.', no_joy: 'Nem látod az ellenséget, amit mutatnak.', fox2: 'Hőkövető rakétát indítasz.', fox3: 'Aktív radaros rakétát (AMRAAM) indítasz.',
  guns: 'Gépágyúval tüzelsz.', splash: 'Lelőtted az ellenfelet.', defending: 'Rakéta jön rád, kitérsz.', bingo: 'Annyi üzemanyagod maradt, amennyi a hazaúthoz kell.',
  winchester: 'Elfogyott minden fegyvered.', rtb: 'Hazaindulsz a bázisra.', engage: 'A kísérőd támadja meg az ellenséget.', cover: 'A kísérőd védje a hátadat.',
  rejoin: 'A kísérőd jöjjön vissza alakzatba.', break: 'Rakéta jön a kísérődre – figyelmeztesd, hogy törjön ki.', picture: 'Az AWACS-tól kérdezed, hol az ellenség.',
  checking_in: 'Bejelentkezel az AWACS-nál.',
  interrogate: 'Egy ismeretlen gép sodródik a határ felé: kikérdezed, ki ő.', follow_me: 'Utasítod az idegen gépet, hogy kövessen a bázisra.',
  weapons_free_req: 'Az idegen gép rád lőtt: tűzengedélyt kérsz az AWACS-tól.',
};

// the world outside, a little more tense at every stage: two headlines on the career screen (the second one is
// the latest thing that happened to you, s.news)
const NEWS = {
  enlist: ['Orosz hadgyakorlat a balti határ közelében – „csak rutin”, mondja Moszkva', 'A légierő pilótákat keres: rekordszámú jelentkező'],
  gear: ['Kínai flotta a Tajvani-szorosban: a legnagyobb hadgyakorlat évek óta', 'A NATO megerősíti a balti légtérrendészetet'],
  class1: ['Feltörték egy észt erőmű rendszerét – a nyomok keletre vezetnek', 'Lengyelország új F-35-öseit hozza el az óceánon át'],
  backseat: ['Azonosítatlan drónok egy finn repülőtér felett', 'Washington: „figyeljük a helyzetet”'],
  t6: ['Orosz bombázók repültek a norvég partok mentén – vadászok kísérték őket', 'A Fekete-tengeren egymás mellett manővereznek a flották'],
  class2: ['Szuvalki-folyosó: csapatösszevonások mindkét oldalon', 'Kínai vadászgépek sértették meg a tajvani légteret – 34 gép egy nap alatt'],
  branch: ['Az USA két repülőgép-hordozót küld Európába', 'Kalinyingrádba újabb légvédelmi ütegek érkeztek'],
  adv: ['Kibertámadás a balti bankok ellen – a NATO rendkívüli ülést tart', 'A Navy megkettőzi az atlanti járőrözést'],
  class3: ['„Egy fekete Szu-35 zaklatja a gépeinket” – észt pilóták a balti légtérről', 'Moszkva visszahívta a nagyköveteit három NATO-országból'],
  bfm: ['A határ mentén elrendelték a teljes készültséget', 'A Fekete Kobra hívójelű orosz ász a balti határon repked – az újságok tele vannak vele'],
  wings: ['Riadókészültség a balti bázisokon: a gépek a kifutó mellett, élesítve várnak', 'Diplomaták: „még van idő a tárgyalásra”'],
  qra: ['Napi három határsértés a Baltikumban – egyre közelebb jönnek', 'A NATO légtérrendészete minden napra kap riasztást'],
  qralead: ['Hadseregek a határon – a diplomáciai csatornák elnémultak', '„Nem gyakorlat”: a laktanyákból kivonultak a csapatok'],
  ww3: ['HÁBORÚ – mindenki mindenki ellen', 'Európa egyetlen légierőként harcol'],
};

export class CareerMode {
  constructor(launch) {
    this.launch = launch;                       // (opts, place) -> Promise<game>: starts a flight
    this.load();
    this.root = $('career-screen');
  }
  load() {
    try { this.s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { this.s = null; }
    try { this.roster = JSON.parse(localStorage.getItem(ROSTER_KEY) || 'null'); } catch (e) { this.roster = null; }
    this.war = loadWar();
  }
  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.s));
      if (this.roster) localStorage.setItem(ROSTER_KEY, JSON.stringify(this.roster));
    } catch (e) { /* private mode */ }
    if (this.war) saveWar(this.war);
  }
  // your side in the war, a new war for it, and the names of the decorations (hungary.js has its own)
  get side() { return (this.war && this.war.player) || 'us'; }
  freshWar() { return newWar('us'); }
  medalName(n) { return n; }
  endText(won) { return won ? 'Az utolsó ellenség is letette a fegyvert: elhallgattak a fegyverek.' : 'Az országunk nem bírta tovább: letettük a fegyvert.'; }
  get stage() { return this.s ? STAGES.find((x) => x.id === this.s.stage) : STAGES[0]; }
  next() {
    const i = STAGES.findIndex((x) => x.id === this.s.stage);
    this.s.stage = STAGES[Math.min(STAGES.length - 1, i + 1)].id;
    this.save();
  }
  // (the air policing lesson came with class 3: older saves that finished it get it too)
  unlockedSet() { const l = new Set(this.s ? this.s.lessons : []); if (l.has('radio6')) l.add('radio7'); return l; }
  // a flight: only the radio calls taught so far, your callsign; back here (paused) when it ends
  async go(opts, place) {
    this.root.hidden = true;
    if (this.map) this.map.close();                       // the war map gives its memory back while you fly
    const g = await this.launch({ radioUnlocked: this.unlockedSet(), callsign: `${this.s.callsign} 1-1`, ...opts }, place);
    if (!g) { this.root.hidden = false; this.render(); }
    return g;
  }
  stopFlight() {
    const g = window.game;
    if (!g) return;
    g.inMenu = true; g.pause(); g.showOverlay(null);
    if (g.player) g.player.autopilot = null;
    const t = document.getElementById('tutorial'); if (t) t.hidden = true;
  }
  // ------------------------------------------------------------------ screens
  open() { $('menu').hidden = true; const q = $('quick'); if (q) q.hidden = true; this.root.hidden = false; this.render(); }
  close() { this.root.hidden = true; if (this.map) this.map.close(); if (this.onClose) this.onClose(); else $('menu').hidden = false; }
  frame(inner, eyebrow = 'Karrier') {
    this.root.hidden = false;
    this.root.innerHTML = `<div class="card cr-card"><div class="cr-top"><div class="eyebrow">${eyebrow}</div><button type="button" class="small" id="cr-close">✕ Főmenü</button></div>${inner}</div>`;
    $('cr-close').onclick = () => this.close();
  }
  render() {
    if (!this.s) { this.enlist(); return; }
    if (!this.s.alive) { this.memorial(); return; }
    if (this.s.stage === 'ww3' && this.war && this.war.started) { this.warRoom(); return; }
    const cur = STAGES.findIndex((x) => x.id === this.s.stage);
    const rows = STAGES.map((st, i) => `<li class="${i < cur ? 'done' : i === cur ? 'now' : ''}">${i < cur ? '✓' : i === cur ? '▶' : '·'} ${st.name}</li>`).join('');
    this.frame(`<div class="cr-head"><img src="${portraitUrl({ nation: this.s.nation || 'us', portrait: this.s.portrait || 0 })}" alt="">
        <div><h1>${this.s.name} „${this.s.callsign}”</h1><div class="hint">${this.rankName()} · ${this.s.branch ? (this.s.branch === 'navy' ? 'US Navy' : 'US Air Force') : 'pilótanövendék'} · ${this.s.permadeath ? 'valódi halál: BE' : 'valódi halál: ki'}</div>
        <div class="hint">Bevetések: ${this.s.sorties || 0} · lelövések: ${this.s.kills || 0} · rádiófegyelem: ${this.s.radioAvg || '-'}% · kitüntetések: ${(this.s.awards || []).length}</div></div></div>
      ${this.newsHtml()}
      <ol class="cr-stages">${rows}</ol>
      <div class="buttons"><button type="button" class="primary" id="cr-go">▶ ${this.stage.name}</button>
      <button type="button" class="small" id="cr-calls">Megtanult rádióhívások (${this.s.lessons.length ? CALLS.filter((c) => this.unlockedSet().has(c.lesson)).length : 0})</button>
      <button type="button" class="small" id="cr-logb">Repülési napló (${(this.s.logbook || []).length})</button>
      <button type="button" class="small" id="cr-reset">Új karrier</button></div>`);
    $('cr-logb').onclick = () => this.logbookScreen();
    $('cr-go').onclick = () => this.play();
    $('cr-calls').onclick = () => this.callsList();
    $('cr-reset').onclick = () => { if (confirm('Biztosan új karriert kezdesz? A mostani elveszik.')) { this.s = null; this.war = null; this.roster = null; localStorage.removeItem(KEY); localStorage.removeItem(ROSTER_KEY); this.render(); } };
  }
  // the headlines: the stage's own, and the latest thing that happened to you
  newsHtml() {
    const base = NEWS[this.s.stage] || [], mine = (this.s.news || [])[0];
    const lines = [base[0], mine || base[1]].filter(Boolean);
    return lines.length ? `<div class="cr-news"><b>📰 HÍREK</b>${lines.map((l) => `<span>${l}</span>`).join('')}</div>` : '';
  }
  addNews(text) { (this.s.news = this.s.news || []).unshift(text); this.s.news = this.s.news.slice(0, 10); this.save(); }
  // the rival (aces.js RIVAL): first a cheeky intruder in peacetime, then the enemy ace who keeps coming back
  rival(side = 'ru') { const k = side === 'cn' ? 'rival2' : 'rival'; if (!this.s[k]) this.s[k] = { met: 0, downs: 0, wins: 0, out: false, type: RIVALS[side].jets[0] }; return this.s[k]; }
  // twice shot down (or met often enough) he wants to settle it: the duels open on the map (duel.js)
  duelsOpen() {
    const w = this.war, out = []; if (!w || w.over) return out;
    for (const side of ['ru', 'cn']) { const rv = this.s[side === 'cn' ? 'rival2' : 'rival']; if (!rv || rv.out || !atWar(w, w.player, side) || w.powers[side].out) continue; if (!rv.duel && (rv.downs >= 2 || rv.met >= 6)) rv.duel = w.day + 1; if (rv.duel && w.day >= rv.duel) out.push({ side, rv, A: RIVALS[side], D: duelOf(RIVAL_DUEL[side]), front: side === 'cn' ? 'taiwan' : 'hungary' }); }
    return out;
  }
  duelOver(r, side, extra) {
    const A = RIVALS[side], rv = this.rival(side), w = this.war; rv.met++;
    if (r.won) {
      rv.downs++; rv.out = true; rv.duel = null; this.award(`Nemezis: a ${A.name} legyőzve`); if (r.duel.honor) this.award('Lovagi párbaj'); if (window.game && window.game.research) window.game.research.add(400); w.powers[side].morale = Math.max(1, (w.powers[side].morale ?? 100) - 9);
      extra.push(`Párbajban legyőzted a ${A.acc}! Kiugrott, elfogták – és azt üzente: „Te vagy a jobb pilóta.” +400 KP, az ellenség harci kedve megroppant.`); if (taskStore().grant(`ace:${A.id}`)) extra.push(`JUTALOM: a ${A.name} festése mostantól a te gépeden is lehet (hangár → festés).`);
      this.addNews(`Legyőzték a „${A.acc}” – a párbajt egy ${this.s.nation === 'hu' ? 'magyar' : 'amerikai'} pilóta nyerte`);
    } else { rv.wins++; rv.duel = w.day + 5; rv.asked = null; extra.push(r.status === 'ok' ? `A ${A.name} dolga elintézetlen maradt. Öt nap múlva újra vár rád.` : `A ${A.name} nyerte ezt a párbajt. Öt nap múlva újra vár – addig gyógyulj meg, és tanulj belőle!`); this.addNews(`Párbaj a frontok felett: ezúttal a „${A.name}” győzött`); }
  }
  rivalGroup(line = undefined, side = 'ru') {
    const rv = this.rival(side), A = RIVALS[side];
    return { type: rv.type, n: 1, power: side, ace: A, aceLine: line === undefined ? (rv.met ? pickLine(TAUNT.back) : A.hello) : line, toughness: 1.35 + 0.15 * rv.downs };
  }
  // the squadron mate you race for kills (the lead of your first QRA): his tally against yours
  mate() { const m = this.s.mate && this.pilot(this.s.mate.id); return m ? { p: m, ...this.s.mate } : null; }
  raceLine() {
    const m = this.mate();
    if (!m) return '';
    const me = this.s.kills || 0, he = m.kills, dead = m.p.status === 'kia';
    return `<div class="cr-race"><img src="${portraitUrl(m.p)}" alt=""><div><b>🏆 Verseny a században</b><span>Te: <b>${me}</b> győzelem · ${m.p.callsign}: <b>${he}</b>${dead ? ' (hősi halott)' : ''}</span>
      <small>${dead ? 'A versenyt már egyedül folytatod – érte is.' : me > he ? `Vezetsz! ${m.p.callsign} a sarkadban van.` : me === he ? 'Fej fej mellett!' : `${m.p.callsign} vezet – hozd be!`}</small></div></div>`;
  }
  rankName() {
    if (!this.s.rank && !this.s.wings) return 'pilótanövendék';
    return RANKS[this.s.rank || 0];
  }
  enlist() {
    const pick = (i) => `<label class="cr-face"><input type="radio" name="cr-face" value="${i}" ${i === 0 ? 'checked' : ''}><img src="${portraitUrl({ nation: 'us', portrait: i })}" alt=""><b>${HELMETS[i][0]}</b><small>${HELMETS[i][1]}</small></label>`;
    this.frame(`<div class="cr-recruit"><img src="${person('general')}" alt="" class="cr-big"><div>
      <h1>Jelentkezés</h1><p>„Szóval vadászpilóta akarsz lenni? Hosszú út: felszerelés, centrifuga, rádió, T-6, aztán a sugárhajtású gyakorló, és csak utána a vadászgép.
      Közben a világ egyre feszültebb… ha kitör a háború, rád is szükség lesz.”</p>
      <div class="opts"><div class="row"><label class="label" for="cr-name">Neved</label><input id="cr-name" type="text" value="${['Kovács Bence', 'John Carter'][0]}"></div>
      <div class="row"><label class="label" for="cr-cs">Hívójeled</label><input id="cr-cs" type="text" value="Viper" maxlength="12"></div>
      <div class="row"><span class="label">Sisak</span><div class="cr-faces">${[0, 1, 2, 3].map(pick).join('')}</div></div>
      <div class="row"><span class="label">Halál</span><label class="hint"><input type="checkbox" id="cr-perma"> <b>Valódi halál</b>: ha lelőnek és nem katapultálsz (Ctrl+E kétszer), a karriered véget ér. Kikapcsolva: kórház, kimaradsz néhány bevetésből.</label></div></div>
      <div class="buttons"><button type="button" class="primary" id="cr-sign">Aláírom ▶</button></div></div></div>`, 'Karrier · toborzóiroda');
    $('cr-sign').onclick = () => {
      const face = Number(document.querySelector('input[name=cr-face]:checked').value);
      this.s = { stage: 'gear', name: $('cr-name').value.trim() || 'Pilóta', callsign: ($('cr-cs').value.trim() || 'Viper').toUpperCase(), permadeath: $('cr-perma').checked,
        nation: 'us', portrait: face, lessons: [], rank: 0, wings: false, branch: null, sorties: 0, kills: 0, awards: [], alive: true, qra: 0, radio: [] };
      this.save(); this.render();
    };
  }
  callsList() {
    const known = CALLS.filter((c) => this.unlockedSet().has(c.lesson));
    this.frame(`<h2>Megtanult rádióhívások</h2><p class="hint">Repülés közben: <kbd>I</kbd> röviden = lista és beírás, <kbd>I</kbd> nyomva tartva = mondd ki (angolul). A hívójel elhagyható.</p>
      <div class="cr-calls">${known.length ? known.map((c) => `<div><b>${c.say}</b> <span>${c.hu}</span> <i>${c.alt.slice(0, 3).join(' · ')}</i></div>`).join('') : '<p>Még egyet sem – a rádióórákon tanulod meg őket.</p>'}</div>
      <div class="buttons"><button type="button" id="cr-back">Vissza</button></div>`);
    $('cr-back').onclick = () => this.render();
  }
  memorial() {
    this.frame(`<div class="cr-recruit"><img src="${person('general')}" alt="" class="cr-big"><div><h1>Hősi halált halt</h1>
      <p>${RANKS[this.s.rank || 0]} ${this.s.name} „${this.s.callsign}” – ${this.s.sorties} bevetés, ${this.s.kills} légi győzelem.</p>
      <p class="hint">${(this.s.awards || []).join(' · ') || ''}</p><p>„Nem katapultált. A szolgálatát sosem felejtjük el.”</p>
      <div class="buttons"><button type="button" class="primary" id="cr-new">Új karrier</button></div></div></div>`, 'Karrier vége');
    $('cr-new').onclick = () => { this.s = null; this.war = null; this.roster = null; localStorage.removeItem(KEY); localStorage.removeItem(ROSTER_KEY); this.render(); };
  }
  // ------------------------------------------------------------------ the stages
  play() {
    const id = this.s.stage;
    if (id === 'gear') { this.root.hidden = true; gearUp((ok) => { if (ok) { this.next(); this.award('Repülőorvosi alkalmasság (7 G)'); } this.root.hidden = false; this.render(); }, null, { portrait: portraitUrl({ nation: this.s.nation || 'us', portrait: this.s.portrait || 0 }), fitter: person('instructor') }); return; }
    if (id.startsWith('class')) { this.classroom(this.stage); return; }
    if (id === 'backseat') { this.backSeat(); return; }
    if (id === 't6') { this.course('t6', 't6'); return; }
    if (id === 'branch') { this.branch(); return; }
    if (id === 'adv') { this.course(this.s.branch === 'navy' ? 't45' : 't38', this.s.branch === 'navy' ? 't45' : 't38'); return; }
    if (id === 'bfm') { this.fly({ kind: 'bfm', role: 'lead', wingman: false, playerType: this.fleetJet(), red: [{ type: this.fleetJet(), n: 1, power: 'us' }], skill: 'easy', title: 'Légiharc-gyakorlat', bearing: 0 }, this.homePlace(), (r) => this.bfmDone(r)); return; }
    if (id === 'wings') { this.wings(); return; }
    if (id === 'qra' || id === 'qralead') { this.qra(id === 'qralead' ? 'lead' : 'wing'); return; }
    if (id === 'ww3') { this.warStart(); return; }
  }
  // the Navy flies over the sea: its fronts are the maritime ones, and training and home flights go to an island base
  myFronts(w, me) { return FRONTS.filter((f) => f.sides.includes(me) && frontEnemies(w, f.id).length && (this.s.branch !== 'navy' || f.sea)); }
  homePlace() { return this.s.branch === 'navy' ? { lat: 21.45, lon: -157.95, name: 'Hawaii – Oahu (a Csendes-óceán közepén)' } : null; }
  fleetJet() { return this.s.jet || (this.s.branch === 'navy' ? 'fa18' : 'f16'); }
  // ---- the classroom: the instructor explains the calls, then a test (type or say them)
  classroom(stage) {
    const calls = CALLS.filter((c) => stage.lessons.includes(c.lesson));
    const navy = this.s.branch === 'navy';
    this.frame(`<div class="cr-recruit"><img src="${person(navy ? 'navy_instructor' : 'instructor')}" alt="" class="cr-big"><div>
      <h1>${stage.name}</h1><p>„A rádión röviden, pontosan, angolul beszélünk – mindenki ugyanazt a pár szót használja, így a zajban, rakéták között is értjük egymást.
      Először a hívójel (kinek szólsz), aztán a sajátod, aztán az üzenet. Ezeket kell tudnod:”</p></div></div>
      <div class="cr-calls">${calls.map((c) => `<div><b>${c.say}</b> <span>${c.hu}</span> <i>${c.alt.slice(0, 3).join(' · ')}</i></div>`).join('')}</div>
      <div class="buttons"><button type="button" class="primary" id="cr-test">Vizsga ▶</button><button type="button" id="cr-back">Vissza</button></div>`, 'Karrier · rádióóra');
    $('cr-back').onclick = () => this.render();
    $('cr-test').onclick = () => this.quiz(stage, calls);
  }
  // the radio exam: the situations one after the other, a clock on each (12 s), points for speed, a bonus for a
  // run of right answers, a grade and a record at the end; 70 % right answers pass
  quiz(stage, calls) {
    const qs = calls.filter((c) => QUIZ[c.id]).sort(() => Math.random() - 0.5).slice(0, 6);
    const LIMIT = 12, MAXQ = 14;
    let i = 0, good = 0, streak = 0, bestStreak = 0, fastest = null, timer = 0;
    const grader = new Grader(null, stage.name);
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const stop = () => { clearInterval(timer); timer = 0; };
    const ask = () => {
      stop();
      if (i >= qs.length) {
        const pass = good >= Math.ceil(qs.length * 0.7), ex = grader.result();
        const ex0 = (this.s.exams = this.s.exams || {})[stage.id] || null, best = ex0 ? ex0.best : null;
        this.s.exams[stage.id] = { best: Math.max(best || 0, ex.pct), grade: Math.max(ex0 ? ex0.grade : 0, ex.grade), tries: (ex0 ? ex0.tries : 0) + 1 };
        this.save();
        this.frame(`<h2>${pass ? 'Sikeres rádióvizsga!' : 'Ez most nem sikerült'}</h2>
          <p>${good} / ${qs.length} helyes válasz · leghosszabb sorozat: ${bestStreak}${fastest !== null ? ` · leggyorsabb válasz: ${fastest.toFixed(1)} s` : ''}</p>
          ${sheetHtml(ex, best)}${pass ? '' : '<p class="hint">A továbbjutáshoz a válaszok 70%-a kell.</p>'}
          <div class="buttons"><button type="button" class="primary" id="cr-ok">${pass ? 'Tovább ▶' : '↻ Újra'}</button>${pass ? '<button type="button" id="cr-again">↻ Még egyszer (rekordért)</button>' : ''}</div>`, 'Karrier · rádióvizsga');
        $('cr-ok').onclick = () => {
          if (pass) { for (const l of stage.lessons) if (!this.s.lessons.includes(l)) this.s.lessons.push(l); if (this.s.stage === stage.id) this.next(); this.render(); }
          else this.quiz(stage, calls);
        };
        if ($('cr-again')) $('cr-again').onclick = () => { for (const l of stage.lessons) if (!this.s.lessons.includes(l)) this.s.lessons.push(l); if (this.s.stage === stage.id) this.next(); this.quiz(stage, calls); };
        return;
      }
      const q = qs[i], t0 = performance.now();
      let answered = false;
      this.frame(`<div class="qz-top"><h2>${i + 1}. kérdés / ${qs.length}</h2><div class="qz-streak">${streak > 1 ? `SOROZAT ×${streak}` : ''}</div><div class="qz-pts">${Math.max(0, grader.total)} pont</div></div>
        <div class="ex-timer"><i id="qz-bar"></i></div>
        <p class="cr-q">${QUIZ[q.id]}</p><p class="hint">Mit mondasz a rádióba? Írd be angolul${SR ? ', vagy nyomd a 🎙 gombot és mondd ki' : ''}. Minél gyorsabban, annál több pont.</p>
        <div class="row"><input id="cr-ans" type="text" autocomplete="off" style="flex:1;text-transform:uppercase"> ${SR ? '<button type="button" class="small" id="cr-mic">🎙</button>' : ''}
        <button type="button" class="primary" id="cr-send">Küld</button></div><p id="cr-fb" class="hint"></p>
        <div class="buttons"><button type="button" class="small" id="cr-quit">Kilépés a vizsgából</button></div>`, 'Karrier · rádióvizsga');
      const check = (text) => {
        if (answered) return;
        answered = true; stop();
        const sec = (performance.now() - t0) / 1000, c = text ? recognise(text, CALLS) : null, ok = !!c && c.id === q.id && sec <= LIMIT + 0.3;
        let pts = 0;
        if (ok) {
          good++; streak++; bestStreak = Math.max(bestStreak, streak); fastest = fastest === null ? sec : Math.min(fastest, sec);
          pts = (sec <= 3 ? 10 : sec <= 6 ? 8 : 6) + Math.min(streak - 1, 2) * 2;
        } else streak = 0;
        grader.items.push({ label: q.say, pts, max: MAXQ, note: ok ? `${sec.toFixed(1)} s` : text ? `rossz: ${String(text).toUpperCase().slice(0, 30)}` : 'lejárt az idő' });
        $('cr-fb').innerHTML = ok ? `✓ <b>Helyes!</b> +${pts} pont${sec <= 3 ? ' · VILLÁMGYORS' : ''}${streak > 1 ? ` · SOROZAT ×${streak}` : ''}` : `✗ ${text ? '' : 'Lejárt az idő! '}A helyes: <b>${q.say}</b> (${q.hu})`;
        $('cr-fb').className = ok ? 'qz-ok' : 'qz-bad';
        $('cr-send').disabled = true;
        setTimeout(() => { i++; ask(); }, ok ? 1100 : 2800);
      };
      timer = setInterval(() => {
        const left = LIMIT - (performance.now() - t0) / 1000, bar = $('qz-bar');
        if (!bar) { stop(); return; }
        bar.style.width = `${Math.max(0, left / LIMIT * 100)}%`;
        bar.className = left < 4 ? 'low' : '';
        if (left <= 0) check(null);
      }, 100);
      const box = $('cr-ans');
      box.focus();
      box.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') check(box.value); };
      $('cr-send').onclick = () => check(box.value);
      $('cr-quit').onclick = () => { stop(); this.render(); };
      if (SR) $('cr-mic').onclick = () => {
        const r = new SR(); r.lang = 'en-US'; r.maxAlternatives = 5;
        r.onresult = (e) => { const alts = [...e.results[0]].map((a) => a.transcript); box.value = alts.find((a) => recognise(a, CALLS)) || alts[0]; check(box.value); };
        r.onerror = () => { $('cr-fb').textContent = 'A mikrofon nem elérhető – írd be.'; };
        try { r.start(); $('cr-fb').textContent = '🎙 Beszélj…'; } catch (e) { /* ignore */ }
      };
    };
    ask();
  }
  // ---- the back seat: the instructor flies the T-6 round the circuit; you make the tower calls on time
  async backSeat() {
    const steps = [
      { phase: 'hold', call: 'request_taxi', say: 'Rendben, kérj gurulási engedélyt a toronytól.' },
      { phase: 'hold', call: 'ready_takeoff', say: 'A pálya elején vagyunk. Mondd, hogy készen állunk a felszállásra.', then: (ap) => setTimeout(() => ap.release(), 2500) },
      { phase: 'climb', call: 'airborne', say: 'Fent vagyunk – jelentsd, hogy a levegőben vagyunk.' },
      { phase: 'downwind', call: 'inbound', say: 'Hátszélben vagyunk, hamarosan leszállunk. Jelentkezz be leszállásra.' },
      { phase: 'base', call: 'gear_down', say: 'Futómű kint, három zöld. Jelentsd a toronynak.', when: (ap) => ap.ac.fm.gearPos > 0.97 },
      { phase: 'stopped', call: 'clear_runway', say: 'Megálltunk. Szólj, hogy elhagytuk a pályát.' },
    ];
    const game = await this.go({ callsign: 'TEXAN 2-1', aircraft: 't6', airStart: false, scenario: 'waves', tutorial: false, wingman: 0, activity: (g) => new BackSeat(g, steps, this.unlockedSet(), (res) => this.afterBackSeat(res)) }, null);
    if (!game) this.render();
  }
  afterBackSeat(res) {
    this.stopFlight();
    $('menu').hidden = true; this.root.hidden = false;
    this.s.radio.push(res.score); this.radioAvg();
    const ex = res.exam, ex0 = (this.s.exams = this.s.exams || {}).backseat || null, best = ex0 ? ex0.best : null;
    const pass = res.done && ex.grade >= 2;
    this.s.exams.backseat = { best: Math.max(best || 0, ex.pct), grade: Math.max(ex0 ? ex0.grade : 0, ex.grade), tries: (ex0 ? ex0.tries : 0) + 1 };
    if (pass && this.s.stage === 'backseat') this.next();
    this.save();
    const text = !res.done ? 'Megszakadt a repülés.' : pass ? '„Szép munka a rádión – és a botot is jól fogtad. Legközelebb egyedül mész.”' : '„A rádión még bizonytalan vagy. Holnap újra.”';
    this.frame(`<h1>Hátsó ülés – T-6A: ${pass ? 'SIKERES' : 'NEM SIKERÜLT'}</h1>${sheetHtml(ex, best)}<p><i>${text}</i></p>
      <div class="buttons"><button type="button" class="primary" id="cr-cont">${pass ? 'Tovább ▶' : '↻ Újra'}</button>${pass ? '<button type="button" id="cr-again">↻ Még egyszer (jobb jegyért)</button>' : ''}</div>`, 'Karrier · vizsgalap');
    $('cr-cont').onclick = () => (pass ? this.render() : this.backSeat());
    if ($('cr-again')) $('cr-again').onclick = () => this.backSeat();
  }
  // a course (T-6, T-38, T-45): flown as a check ride - every manoeuvre scored, and something always goes wrong
  // (pickIncident).  The first T-6 flight is the first solo: it gets its own moment before and after.
  async course(key) {
    if (key === 't6' && !this.s.soloDone && !this.soloSeen) { this.soloCard(() => { this.soloSeen = true; this.course(key); }); return; }
    const incidents = this.pickIncident(key);
    await this.go({ aircraft: key, airStart: false, scenario: 'waves', tutorial: false, wingman: 0,
      activity: (g) => new School(g, key, (k, res) => this.examDone(k, res), { radio: true, incidents, firstSolo: key === 't6' && !this.s.soloDone }) }, null);
  }
  // one incident per check ride, never the same as the last time
  pickIncident(key) {
    const pool = { t6: [{ kind: 'bird', when: 'rings', at: 3 }, { kind: 'gear', when: 'land' }, { kind: 'goaround', when: 'land' }],
      t38: [{ kind: 'fire', when: 'rings', at: 4 }, { kind: 'gear', when: 'land' }, { kind: 'goaround', when: 'land' }],
      t45: [{ kind: 'bird', when: 'rings', at: 4 }, { kind: 'waveoff', when: 'trap' }] }[key] || [];
    const last = (this.s.lastIncident || {})[key], list = pool.filter((x) => x.kind !== last);
    const pick = (list.length ? list : pool)[Math.floor(Math.random() * (list.length || pool.length))];
    if (!pick) return [];
    (this.s.lastIncident = this.s.lastIncident || {})[key] = pick.kind; this.save();
    return [{ ...pick }];
  }
  soloCard(go) {
    this.frame(`<div class="cr-recruit"><img src="${person('instructor')}" alt="" class="cr-big"><div><h1>Az első egyedüli repülés</h1>
      <p>„Eddig ott ültem mögötted. Ma nem.” – az oktatód leveszi a sisakját, és hátralép a géptől. „A hátsó ülés üres. Ha valami
      nem úgy megy, ahogy kell, nincs, aki átvegye. Hívd a tornyot, gondolkodj, és hozd haza a gépet.”</p>
      <p>Ez a vizsgarepülésed is: <b>minden manővert pontoznak</b> – a felszállást, minden gyűrűt, a fordulót, a földetérést, a rádiót. A végén jegyet kapsz.</p>
      <p class="hint">És számíts a váratlanra: a valódi vizsgán sem minden megy terv szerint.</p>
      <div class="buttons"><button type="button" class="primary" id="cr-solo">Beszállok ▶</button><button type="button" id="cr-back">Vissza</button></div></div></div>`, 'Karrier · első egyedüli repülés');
    $('cr-solo').onclick = go;
    $('cr-back').onclick = () => this.render();
  }
  // the fighter conversion's dogfight, graded: the win, how quickly, how much of the jet came home
  bfmDone(r) {
    this.stopFlight();
    $('menu').hidden = true; this.root.hidden = false;
    const gr = new Grader(null, 'Vadászgép-átképzés (BFM)'), t = r.time || 0, hp = r.hpLeft ?? (r.status === 'ok' ? 1 : 0);
    gr.items.push({ label: 'GYŐZELEM AZ OKTATÓ ELLEN', pts: r.won ? 60 : 0, max: 60, note: r.won ? 'lelőtted' : 'nem sikerült' });
    if (r.won) gr.items.push({ label: 'IDŐ', pts: t <= 120 ? 20 : t <= 240 ? 14 : 8, max: 20, note: `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, '0')}` });
    gr.items.push({ label: 'ÉPEN HAZA', pts: Math.round(20 * hp), max: 20, note: `a gép ${Math.round(hp * 100)}%-on` });
    const ex = gr.result(), ex0 = (this.s.exams = this.s.exams || {}).bfm || null, best = ex0 ? ex0.best : null, pass = r.won && ex.grade >= 2;
    this.s.exams.bfm = { best: Math.max(best || 0, ex.pct), grade: Math.max(ex0 ? ex0.grade : 0, ex.grade), tries: (ex0 ? ex0.tries : 0) + 1 };
    if (pass && this.s.stage === 'bfm') { this.next(); this.award('BFM-vizsga'); }
    if (ex.grade === 5) this.award('Jeles vizsga (BFM)');
    this.save();
    this.frame(`<h1>Légiharc-vizsga: ${pass ? 'SIKERES' : 'NEM SIKERÜLT'}</h1>${sheetHtml(ex, best)}
      <p><i>${!r.won ? '„Ő maradt a levegőben, nem te. Holnap újra.”' : ex.grade === 5 ? '„Ezt nem tanítani kell – ez belőled jön. Vadászpilóta leszel.”' : '„Megvan. De gyorsabban és tisztábban is lehetett volna.”'}</i></p>
      <div class="buttons"><button type="button" class="primary" id="cr-cont">${pass ? 'Tovább ▶' : '↻ Újra'}</button>${pass ? '<button type="button" id="cr-again">↻ Javítóvizsga</button>' : ''}</div>`, 'Karrier · vizsgalap');
    $('cr-cont').onclick = () => (pass ? this.render() : this.play());
    if ($('cr-again')) $('cr-again').onclick = () => { this.fly({ kind: 'bfm', role: 'lead', wingman: false, playerType: this.fleetJet(), red: [{ type: this.fleetJet(), n: 1, power: 'us' }], skill: 'easy', title: 'Légiharc-gyakorlat', bearing: 0 }, this.homePlace(), (r2) => this.bfmDone(r2)); };
  }
  // the grade sheet after a course: pass (2 or better) moves the career on; a better grade can be flown for later
  examDone(k, res) {
    this.stopFlight();
    $('menu').hidden = true; this.root.hidden = false;
    const ex = res.exam, ex0 = (this.s.exams = this.s.exams || {})[k] || null, best = ex0 ? ex0.best : null;
    const pass = ex.grade >= 2, stageOf = { t6: 't6', t38: 'adv', t45: 'adv' };
    this.s.exams[k] = { best: Math.max(best || 0, ex.pct), grade: Math.max(ex0 ? ex0.grade : 0, ex.grade), tries: (ex0 ? ex0.tries : 0) + 1 };
    if (res.radio !== undefined) { this.s.radio.push(res.radio); this.radioAvg(); }
    let extra = '';
    if (pass && this.s.stage === stageOf[k]) {
      this.next(); this.award(k === 't6' ? 'Alapképzés (T-6A)' : k === 't45' ? 'Haladó képzés + hordozós minősítés (T-45C)' : 'Haladó képzés (T-38C)');
    }
    if (pass && k === 't6' && !this.s.soloDone) {
      this.s.soloDone = true; this.award('Első egyedüli repülés');
      extra = `<p class="cr-award">💦 A hagyomány szerint a társaid a kifutó mellett vártak – és bedobtak a bázis medencéjébe (solo dunk). Csuromvizesen, de büszkén: a neved felkerült a század falára.</p>`;
    }
    if (ex.grade === 5) this.award(`Jeles vizsga (${{ t6: 'T-6A', t38: 'T-38C', t45: 'T-45C' }[k]})`);
    this.save();
    const inc = (res.incidents || []).map((x) => INCIDENT_NAME[x]).join(', ');
    const comment = !pass ? '„Ez most nem lett meg. Nézd át a lapot, és holnap újra felszállsz.”' : ex.grade === 5 ? '„Ilyet ritkán látok. Így kell!”' : ex.grade === 4 ? '„Szép munka – egy-két apróság, és hibátlan lett volna.”' : '„Átmentél. De ennél többet tudsz – nézd meg, hol csúszott el.”';
    this.frame(`<h1>${{ t6: 'T-6A Texan II', t38: 'T-38C Talon', t45: 'T-45C Goshawk' }[k] || k}: ${pass ? 'SIKERES VIZSGA' : 'NEM SIKERÜLT'}</h1>
      ${inc ? `<p>Váratlan helyzet a vizsgán: <b>${inc}</b>.</p>` : ''}${sheetHtml(ex, best)}
      <p><i>${comment}</i></p>${extra}
      <div class="buttons"><button type="button" class="primary" id="cr-cont">${pass ? 'Tovább ▶' : '↻ Újravizsga'}</button>
        ${pass ? '<button type="button" id="cr-again">↻ Javítóvizsga (jobb jegyért)</button>' : '<button type="button" id="cr-back">Vissza</button>'}</div>`, 'Karrier · vizsgalap');
    $('cr-cont').onclick = () => (pass ? this.render() : this.course(k));
    if ($('cr-again')) $('cr-again').onclick = () => this.course(k);
    if ($('cr-back')) $('cr-back').onclick = () => this.render();
  }
  branch() {
    this.frame(`<h1>Air Force vagy Navy?</h1><p>Az alapképzés közös. Innen a két fegyvernem útja elválik.</p>
      <div class="cr-branch"><button type="button" class="cr-pick" id="cr-af"><b>US Air Force</b><span>T-38C Talon (szuperszonikus) → F-16C Viper vagy F-35A. Szárazföldi bázisok.</span></button>
      <button type="button" class="cr-pick" id="cr-navy"><b>US Navy</b><span>T-45C Goshawk, leszállás anyahajóra → F/A-18E Super Hornet. Katapult, fékezőkötél.</span></button></div>`, 'Karrier · fegyvernem');
    $('cr-af').onclick = () => { this.s.branch = 'af'; this.s.jet = 'f16'; this.next(); this.render(); };
    $('cr-navy').onclick = () => { this.s.branch = 'navy'; this.s.jet = 'fa18'; this.next(); this.render(); };
  }
  wings() {
    const af = this.s.branch !== 'navy';
    this.frame(`<div class="cr-recruit"><img src="${person('general')}" alt="" class="cr-big"><div><h1>Szárnyavatás</h1>
      <p>„${this.s.name}, a mai naptól ${af ? 'az Egyesült Államok Légierejének' : 'az Egyesült Államok Haditengerészetének'} pilótája vagy. Gratulálok, <b>hadnagy</b>!”</p>
      ${af ? '<p>Melyik gépre kérsz beosztást?</p><div class="cr-branch"><button type="button" class="cr-pick" data-jet="f16"><b>F-16C Viper</b><span>fürge, sokoldalú, a világ legtöbbet gyártott vadásza</span></button><button type="button" class="cr-pick" data-jet="f35"><b>F-35A Lightning II</b><span>lopakodó, a legjobb érzékelők – a jövő gépe</span></button><button type="button" class="cr-pick" data-jet="f15"><b>F-15EX Eagle II</b><span>nagy, gyors, sok rakéta</span></button></div>' : '<div class="buttons"><button type="button" class="primary" data-jet="fa18">Irány a század (F/A-18E) ▶</button></div>'}</div></div>`, 'Karrier · szárnyak');
    for (const b of this.root.querySelectorAll('[data-jet]')) b.onclick = () => { this.s.jet = b.dataset.jet; this.s.wings = true; this.s.rank = 0; this.award('Pilótajelvény (Wings)'); this.next(); this.render(); };
  }
  // air policing: five sorties that get bolder - the Cobra as a cheeky intruder, an airliner in trouble, one that
  // attacks, the Cobra locking you up - and the last one is the morning the war breaks out.  A failed sortie is
  // flown again (the same story).
  qra(role) {
    const n = role === 'wing' ? 3 : 2, done = this.s.qra || 0;
    this.ensureRoster();
    const idx = (role === 'wing' ? 0 : 3) + done;
    const plan = [{ scn: 'ident', rival: true }, { scn: 'liner' }, { scn: 'hostile' }, { scn: 'hostile', rival: true }, { scn: 'outbreak', rival: true }][idx] || { scn: 'ident' };
    const scn = plan.scn;
    const red = scn === 'liner' ? { type: 'liner', n: 1, power: 'civ' } : plan.rival ? { ...this.rivalGroup(''), type: 'su35' } : { type: ['su35', 'mig31', 'mig29'][Math.floor(Math.random() * 3)], n: 1, power: 'ru' };
    const m = { kind: 'intercept', scenario: scn, role, playerType: this.fleetJet(), title: scn === 'outbreak' ? 'Légtérrendészet – egy szokásos reggel' : `Légtérrendészet ${done + 1}. / ${n}`, bearing: 70 * Math.PI / 180,
      red: [red], callsign: `${this.s.callsign} 1-${role === 'wing' ? 2 : 1}`, scramble: true, tod: scn === 'outbreak' ? 'sunset' : 'day' };
    const flight = this.autoFlight(role);
    if (!this.s.mate && flight.leadId) this.s.mate = { id: flight.leadId, kills: 0 };      // your rival in the squadron
    this.applyFlight(m, flight);
    if (plan.rival) m.portraits.ace = portraitUrl(RIVAL.portrait);
    this.fly(m, this.s.branch === 'navy' ? { lat: 63.98, lon: -22.6, name: 'Izland – az Atlanti-óceán felett' } : { lat: 57.6, lon: 24.6, name: 'Baltikum (Észtország)' }, (r) => {
      this.s.sorties++; this.s.radio.push(r.radio); this.radioAvg();
      const fl = this.flightFates(flight, r);
      const rv = this.rival(), extra = [];
      if (plan.rival) { rv.met++; if (r.rivalDown) { rv.downs++; rv.type = 'su57'; extra.push('A Fekete Kobrát lelőttétek – katapultált. Ez a név még visszatér.'); } }
      if (scn === 'outbreak' && r.status !== 'shot_down') {
        // the war broke out while you were up there: the career moves on whatever the result
        this.s.qra = 0; this.s.warByOutbreak = true; this.next();
        this.addNews('Hajnalban kitört a háború – a balti légtérben az elsők között harcoltál');
      } else if (r.won) {
        this.s.qra = done + 1;
        if (this.s.qra >= n) { this.s.qra = 0; this.next(); if (role === 'wing') { this.s.rank = 1; this.award('Előléptetés: főhadnagy'); } }
        this.addNews({ ident: plan.rival ? 'Észt lap: amerikai vadász kísérte ki a „Fekete Kobrát” a légtérből' : 'Amerikai vadász kísért ki egy orosz gépet a balti légtérből',
          liner: 'Vadászgép vezette le a bajba jutott utasszállítót – 142 utas épségben', hostile: 'Lövés a balti égen: a NATO-gépek viszonozták a tüzet', outbreak: '' }[scn] || '');
      }
      if (r.why === 'shot_intruder') { this.s.court = (this.s.court || 0) + 1; }
      this.save();
      const text = r.why === 'outbreak' ? 'Miközben a Kobra mellett repültél, átlépték a határt. A háború kitört – és te már a levegőben voltál.'
        : scn === 'outbreak' ? 'A háború kitört, miközben a levegőben voltál.'
          : r.why === 'landed' ? 'A személyszállító gép biztonságban leszállt. Száznegyvenkét utas köszöni.' : r.why === 'neutralised' ? 'A támadó gépet semlegesítettétek: ő lőtt először, ti csak viszonoztátok.' : r.why === 'escaped' ? 'A célpont elhagyta a légterünket, mielőtt odaértél. Legközelebb gyorsabban a levegőbe!' : r.why === 'intruder_lost' ? 'A célpont magától lezuhant – a feladatot nem lehetett befejezni, de ez nem a te hibád.' : r.why === 'shot_intruder' ? 'Lelőtted az idegen gépet békeidőben: hadbírósági eljárás indul ellened.'
            : plan.rival && scn === 'ident' ? 'A fekete Szu-35 pilótája „Fekete Kobrának” nevezte magát. Valami azt súgja, még találkoztok.' : '';
      this.debrief({ ...r, title: m.title, text, extra: extra.map((e) => `<p class="cr-award">🎖 ${e}</p>`).join('') + fl });
    });
  }
  // ---- the people you fly with: pilots of the roster (portrait, call sign, skills)
  ensureRoster() { if (!this.roster) this.roster = makeRoster('us', 240, Math.floor(Math.random() * 1e6)); this.save(); }
  pilot(id) { return (this.roster || []).find((p) => p.id === id); }
  // the squadron assigns them: a good pilot to lead you, a steady one to follow you
  autoFlight(role, n = 1) {
    const ready = (this.roster || []).filter((p) => p.status === 'ready').sort(() => Math.random() - 0.5);
    if (role === 'wing') return { leadId: (ready.sort((a, b) => b.rank - a.rank || rating(b) - rating(a))[0] || {}).id, wingIds: [] };
    return { leadId: null, wingIds: ready.slice(0, n).map((p) => p.id) };
  }
  applyFlight(m, fl) {
    m.flight = fl; m.portraits = {};
    const lead = this.pilot(fl.leadId), wings = (fl.wingIds || []).map((id) => this.pilot(id)).filter(Boolean);
    if (lead) { m.leadName = `${lead.callsign}`; m.leadType = lead.type; m.portraits.lead = portraitUrl(lead); }
    if (wings[0]) { m.wingName = wings[0].callsign; m.wingType = wings[0].type; m.portraits.wing = portraitUrl(wings[0]); m.allySkill = this.skillOf(wings); }
    m.blue = (m.blue || []).filter((b) => !b.pilotId);
    wings.slice(1).forEach((p) => m.blue.push({ type: p.type, n: 1, power: this.side, label: p.callsign, pilotId: p.id }));
    if (!wings.length && !lead) m.wingman = false;
  }
  skillOf(pilots) { const a = pilots.reduce((x, p) => x + rating(p), 0) / Math.max(1, pilots.length); return a > 78 ? 'ace' : a > 66 ? 'hard' : 'normal'; }
  // after the sortie: experience and fate of the pilots who flew with you
  flightFates(fl, r) {
    const ids = [fl.leadId, ...(fl.wingIds || [])].filter(Boolean), out = [];
    const lost = Math.max(0, (r.blueLost || []).length - (r.status === 'ok' ? 0 : 1));
    const others = Math.max(0, (r.redLost || []).length - (r.kills || 0));
    ids.forEach((id, i) => {
      const p = this.pilot(id); if (!p) return;
      let fate = afterSortie(p, { kills: i < others ? 1 : 0, shotDown: i < lost, overEnemy: r.overEnemy });
      if (i === 0 && i < lost && r.csar) {                       // the one you covered (or could not)
        if (r.csar === 'rescued') { p.status = 'wounded'; p.away = 3; fate = 'rescued'; } else { p.status = 'pow'; p.away = 8; fate = 'pow'; }
      }
      if (this.s.mate && this.s.mate.id === id && i < others) this.s.mate.kills += 1;
      const txt = { ok: 'épségben hazatért', kia: '<b>HŐSI HALOTT</b>', pow: 'hadifogságba esett', rescued: 'katapultált, kimentették (sebesült)' }[fate];
      out.push(`<div class="cr-pilot"><img src="${portraitUrl(p)}" alt=""><div><b>${RANKS[p.rank]} ${p.name} „${p.callsign}”</b><span>${txt}</span></div></div>`);
    });
    this.save();
    return out.length ? `<h3>A köteléked</h3><div class="cr-roster">${out.join('')}</div>` : '';
  }
  // ---- launching a flight and the debriefing after it
  async fly(m, place, after) {
    const quickLog = (this.s.logbook || []).length > 0;          // after the first handwritten log: the quick one is offered
    await this.go({ callsign: m.callsign || `${this.s.callsign} 1-1`, aircraft: m.playerType, airStart: false, carrierStart: this.s.branch === 'navy' && !m.drill && !m.heavy, jetSkins: this.jetSkins || null, agLoad: m.kind === 'strike' ? m.strike : false, scenario: 'waves', tutorial: false, wingman: 0, weather: m.weather || null, tod: m.tod || 'day',
      portraits: m.portraits || {},
      activity: (g) => new Sortie(g, { ...m, quickLog, permadeath: this.s.permadeath }, (r) => {
        if (!r.quick && !r.scramble && r.log) this.s.fullSorties = (this.s.fullSorties || 0) + 1;     // the whole ritual flown once: the shortcut opens
        this.handleFate(r); this.saveLog(m, r); after(r);
      }) }, place);
  }
  // the same mission with the friends in the open room: air battles, and raids that come at something of ours
  roomKind(o) { const r = o.raid && this.war.board.raids.find((x) => x.id === o.raid); return this.s.branch !== 'navy' && (o.type === 'air' || !!GROUND[o.type] || (o.type === 'intercept' && !!r && r.type !== 'hunters' && !isBallistic(r.type))); }
  roomCan(o) { const R = window.dogfightRoomWar; return R && this.roomKind(o) ? R.count() : 0; }
  roomFly(o, x = {}) {
    const ord = this.makeOrder(o, x), m = this.missionOf(ord, o, x), p = this.placeOf(o), rank = this.s.rank || 0, fair = m.red.map((r) => r.type).filter((t) => t !== undefined), raid = m.raid && !GROUND[o.type] ? [[m.raid.type, m.raid.n, m.raid.type === 'geran' ? 2 : 1]] : [], ace = m.red.some((r) => r.ace) ? [ord.foe] : [];
    if (m.over) { p.lat = m.over[0]; p.lon = m.over[1]; } this.root.hidden = true; if (this.map) this.map.close(); if (x.alert) m.alert = true;
    const G = GROUND[o.type], ground = G ? { k: o.type, s: 1 + Math.floor(Math.random() * 1e9), z: Math.min(3, (m.size ?? 1) + (window.dogfightRoomWar.count() > 2 ? 1 : 0)), m: m.sam || 0, foe: ord.foe, b: ord.bearing, jets: m.parked, r: m.raider || null } : null, sub = G ? G.sub : raid.length ? 'állítsátok meg őket, mielőtt célba érnek' : 'szerezzétek meg a légi fölényt';
    window.dogfightRoomWar.fly({ place: { id: `war-${o.type}`, name: m.title, lat: p.lat, lon: p.lon, tod: m.tod || 'day', ...(ground && p.site ? { site: p.site } : {}) }, jet: m.playerType, difficulty: ['easy', 'easy', 'normal', 'normal', 'hard', 'hard', 'ace'][rank], war: { name: m.title.toUpperCase().slice(0, 40), sub, raid, f: Math.min(6, ace.length ? fair.length - 1 : fair.length), types: fair, ace, dir: ord.bearing, ...(ground ? { ground } : {}) } }, (r) => {
      this.s.radio.push(100); this.handleFate(r); r.withRoom = true; this.afterWarMission(m, ord.foe, r, null);
    });
  }
  // the hand written log goes into the pilot's log book
  saveLog(m, r) {
    if (!r.log) return;
    (this.s.logbook = this.s.logbook || []).unshift({ n: this.s.sorties + 1, day: this.war && this.war.started ? this.war.day : null, title: m.title, won: !!r.won, kills: r.kills || 0, status: r.status, scramble: !!r.scramble, text: r.log });
    this.s.logbook = this.s.logbook.slice(0, 200);
    this.save();
  }
  logbookScreen(back) {
    const L = this.s.logbook || [];
    this.frame(`<h2>Repülési napló</h2><p class="hint">A saját kezű jelentéseid, a legutóbbi elöl.</p>
      ${L.length ? L.map((e) => `<div class="logrow"><b>${e.n}. bevetés – ${e.title}</b><span>${e.day ? `${e.day}. nap · ` : ''}${e.scramble ? 'riadó · ' : ''}${e.won ? 'siker' : 'nem sikerült'} · lelövés: ${e.kills}${e.status && e.status !== 'ok' ? ` · ${e.status === 'ejected' ? 'katapultált' : 'lelőtték'}` : ''}</span><p>${String(e.text).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))}</p></div>`).join('') : '<p>Még üres: minden bevetés után be kell adnod a jelentésed.</p>'}
      <div class="buttons"><button type="button" id="cr-back">Vissza</button></div>`, 'Karrier · napló');
    $('cr-back').onclick = () => (back ? back() : this.render());
  }
  handleFate(r) {
    if (r.status === 'shot_down' && this.s.permadeath) { this.s.alive = false; }
    if (r.status === 'shot_down' && !this.s.permadeath) { this.s.hospital = 2; this.award('Purple Heart'); }
    if (r.status === 'ejected') { this.s.ejections = (this.s.ejections || 0) + 1; if (r.overEnemy && Math.random() < 0.4) { this.s.pow = 3; this.award('POW Medal'); } }
    this.s.kills += r.kills || 0;
    this.save();
  }
  radioAvg() { const a = this.s.radio.filter((x) => x !== undefined); this.s.radioAvg = a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null; this.save(); }
  award(name) { name = this.medalName(name); if (!this.s.awards.includes(name)) { this.s.awards.push(name); this.save(); } }
  debrief(r) {
    this.stopFlight();
    $('menu').hidden = true; this.root.hidden = false;
    const fate = !this.s.alive ? '<p><b>Nem katapultáltál – hősi halált haltál.</b></p>'
      : r.status === 'ejected' ? `<p>Katapultáltál – életben vagy, a gép elveszett.${this.s.pow ? ' Ellenséges terület felett értél földet: <b>hadifogságba estél</b> (3 bevetésből kimaradsz).' : ' A mentőhelikopter kimentett.'}</p>`
        : r.status === 'shot_down' ? '<p>Lelőttek – kórházba kerültél (2 bevetésből kimaradsz).</p>' : '';
    this.frame(`<h1>${r.title || 'Jelentés'} – ${r.won ? 'SIKER' : 'nem sikerült'}</h1>${fate}${r.text ? `<p>${r.text}</p>` : ''}
      <div class="stats"><div class="stat"><b>${r.kills || 0}</b><span>lelövés</span></div><div class="stat"><b>${r.radio ?? '-'}%</b><span>rádiófegyelem</span></div>
      <div class="stat"><b>${(r.blueLost || []).length}</b><span>saját veszteség</span></div><div class="stat"><b>${(r.redLost || []).length}</b><span>ellenséges veszteség</span></div></div>
      ${r.extra || ''}<div class="buttons"><button type="button" class="primary" id="cr-cont">Tovább ▶</button></div>`, 'Karrier · jelentés');
    $('cr-cont').onclick = () => this.render();
  }
  // ------------------------------------------------------------------ World War 3
  warStart() {
    if (!this.war) this.war = this.freshWar();
    if (!this.roster) this.roster = makeRoster(this.side, 240, Math.floor(Math.random() * 1e6));
    this.war.started = true;
    this.save();
    this.frame(`<div class="cr-recruit"><img src="${person('general')}" alt="" class="cr-big"><div><h1>Kitört a háború</h1>
      ${this.s.warByOutbreak ? '<p><b>„Te már láttad, hogyan kezdődött: a Kobra mellett repültél, amikor átlépték a határt.</b> Azóta egy nap telt el.”</p>' : ''}
      <p>„Hajnalban minden megváltozott. Nincsenek szövetségek: Oroszország, Kína és mi is mindenki mindenki ellen áll. Csak Európa légiereje harcol együtt.
      A bizalmat ki kell érdemelni – ha segítünk nekik, talán mellénk állnak.”</p>
      <p>„Minden nagyhatalomnak megvan a gépszáma. A miénket pontosan ismerjük, a többiekét csak becsüljük. Az nyer, akinek a végén még van légiereje.
      Te most a frontra mész – ${RANKS[this.s.rank || 0]}ként még parancsot kapsz. Ha előléptetnek, te döntesz: hova, kivel, mikor.”</p>
      <div class="buttons"><button type="button" class="primary" id="cr-war">A hadműveleti központba ▶</button></div></div></div>`, 'Karrier · 3. világháború');
    $('cr-war').onclick = () => this.warRoom();
  }
  // the operations room is the war map (warui.js); the other screens open over it
  warRoom() {
    const w = this.war;
    if (w.over) { if (this.map) this.map.close(); this.warEnd(); return; }
    w.navy = this.s.branch === 'navy';
    $('menu').hidden = true; this.root.hidden = true;
    if (!this.map) this.map = new WarUI(this);
    this.map.open();
  }
  // days go by: the air forces, the troops on the map (warboard.js), diplomacy, the pilots' rest.  What happened is
  // kept (this.replay) for the map to play when it is seen next.
  passDays(n) {
    const w = this.war, b = boardOf(w), from = new Map(b.units.map((u) => [u.id, { lon: u.lon, lat: u.lat, hp: u.hp }])), top = b.news[0] || null, news = [];
    for (let i = 0; i < n; i++) { simulateDay(w); stepBoard(w); opDay(w); if (w.day % 4 === 0) aiDiplomacy(w); if (this.roster) restDay(this.roster); }
    for (const x of b.news) { if (x === top) break; news.unshift(x); }
    const p = this.replay;
    this.replay = { from: p ? p.from : from, news: (p ? p.news : []).concat(news), days: (p ? p.days : 0) + n, fx: p ? p.fx : null };
    this.raidAlert(); this.rollAlert(n); this.save();
  }
  // enemy bombers on their way to your side's bases, ships or troops: the klaxon, you scramble to stop them
  raidAlert() {
    const w = this.war;
    if (!w || !w.started || w.over || this.s.alert || this.s.hospital || this.s.pow || !this.s.alive) return;
    const r = raidOnPlayer(w), t = r && unitOf(w.board, r.target);
    if (!t || (this.s.branch === 'navy' && !this.nearSea(t))) return;
    r.pending = true; r.pendingDay = w.day;
    this.s.alert = { front: r.front || nearFront(t), raid: r.id, foe: r.side, drill: false };
  }
  // the enemy may strike without warning, too: some alarms are only readiness exercises (nobody says so)
  rollAlert(n) {
    const w = this.war;
    if (!w || !w.started || w.over || this.s.alert || this.s.hospital || this.s.pow || !this.s.alive) return;
    if (Math.random() >= 1 - Math.pow(0.965, n)) return;
    const fronts = this.myFronts(w, w.player).filter((f) => !w.guard || w.guard.includes(f.id));
    if (!fronts.length) return;
    this.s.alert = { front: fronts[Math.floor(Math.random() * fronts.length)].id, drill: Math.random() < 0.5 };
  }
  // you run: to the base (or the ship) under attack; `late` = the seconds you waited before you ran
  fireAlert(a) {
    const w = this.war, b = boardOf(w), r = a.raid ? b.raids.find((x) => x.id === a.raid) : null, e = frontEnemies(w, a.front);
    const o = r ? { type: 'intercept', raid: r.id, front: a.front, foe: r.side } : { type: 'air', front: a.front, foe: a.foe || e[Math.floor(Math.random() * e.length)] || 'ru' };
    this.flyWar(o, { scramble: true, alert: true, drill: a.drill, late: a.late || 0, tod: Math.random() < 0.7 ? 'day' : 'night' });
  }
  // nobody went up: the bombers do what they came for
  skipAlert(a) {
    const w = this.war;
    if (a.raid) resolveRaid(w, a.raid, 1);
    else if (!a.drill) { const P = w.powers[w.player]; P.damage = Math.min(0.8, (P.damage || 0) + 0.06); w.log.unshift({ day: w.day, text: 'A riadóra senki nem szállt fel: a támadás kárt tett a bázison' }); }
    this.save();
  }
  afterAlert(m, o, r) {
    if (r.why === 'drill') {
      this.s.sorties++; this.s.radio.push(r.radio); this.radioAvg();
      const t = r.scrambleSec, grade = t <= 60 ? 'kiváló' : t <= 100 ? 'jó' : t <= 150 ? 'megfelelő' : 'lassú';
      this.debrief({ ...r, title: 'Készenléti gyakorlat', text: `Nem éles riasztás volt, hanem gyakorlat: a gépedig és a gurulásig ${t} másodperc telt el a hangjelzéstől – ${grade} reakció.` });
      return;
    }
    // a slow reaction costs: the attackers did damage at the base
    if (r.scrambleSec > 150 && !m.war.raid) { const P = this.war.powers[this.war.player]; P.damage = Math.min(0.8, (P.damage || 0) + 0.1); this.war.log.unshift({ day: this.war.day, text: 'A lassú reakció miatt a támadás kárt tett a bázison (a gyártás −10 %)' }); }
    this.afterWarMission(m, o.foe, r, o.flight);
  }
  nearSea(p) { for (let a = 0; a < 12; a++) for (const d of [0.5, 1, 1.4]) if (!isLandAt(p.lon + Math.cos(a * Math.PI / 6) * d / Math.max(0.2, Math.cos(p.lat * DEG)), p.lat + Math.sin(a * Math.PI / 6) * d)) return true; return false; }
  // where it is flown: the real place on the Earth (world.js builds it).  The Air Force needs land for its base:
  // against ships at sea it flies from the nearest coast.
  placeOf(o) {
    if (o.type === 'duel') { const [lat, lon, name] = duelOf(o.ace).at; return { lat, lon, name, site: null }; }
    const b = this.war.board, f = FRONTS.find((x) => x.id === o.front), r = o.raid ? b.raids.find((x) => x.id === o.raid) : null, u = o.unit ? unitOf(b, o.unit) : r ? unitOf(b, r.target) : null;
    let p = r && o.type === 'scud' ? { lon: r.from.lon, lat: r.from.lat } : u ? { lon: u.lon, lat: u.lat } : { lon: f.lon, lat: f.lat };
    if (u && (u.kind === 'fleet' || (u.kind === 'awacs' && !isLandAt(u.lon, u.lat))) && this.s.branch !== 'navy') p = coastNear(p.lon, p.lat) || p;
    // what stands there: the map is built with a fitting place for it, on the enemy's side (world.js, sites.js)
    const kind = isStrike(o.type) ? o.type : o.type === 'escort' && u ? { airbase: 'airbase', factory: 'factory', fleet: 'naval', army: 'army', sam: 'sead' }[u.kind] || 'army' : null;
    return { lat: Math.round(p.lat * 1000) / 1000, lon: Math.round(p.lon * 1000) / 1000, name: u ? u.name : f.name, site: kind ? { kind, bearing: this.bearingOf(o), navy: this.s.branch === 'navy' } : null };
  }
  // where the enemy is, seen from your side (radians from north): from the nearest troops or base of yours to the target;
  // for the air battles from your side's middle of the front to the enemy's
  bearingOf(o) {
    const b = this.war.board, w = this.war, me = w.player, us = (v) => v.side === me || alliedWith(w, me, v.side), r = o.raid ? b.raids.find((x) => x.id === o.raid) : null;
    const to = (a, c) => Math.atan2((((c.lon - a.lon) % 360 + 540) % 360 - 180) * Math.cos(a.lat * DEG), c.lat - a.lat);
    if (r && o.type === 'scud') { const t = unitOf(b, r.target); if (t) return to(t, r.from); }
    if (r) { const t = unitOf(b, r.target); if (t) return o.type === 'escort' ? to(r.from, t) : to(t, r.from); }
    const u = o.unit ? unitOf(b, o.unit) : null, d = (x, y) => Math.hypot((((x.lon - y.lon) % 360 + 540) % 360 - 180) * Math.cos(x.lat * DEG), x.lat - y.lat);
    if (u) { const own = b.units.filter((v) => us(v) && d(v, u) > 0.15).sort((x, y) => d(x, u) - d(y, u))[0]; if (own && d(own, u) < 25) return to(own, u); }
    const mid = (L) => (L.length ? { lon: L.reduce((s, v) => s + v.lon, 0) / L.length, lat: L.reduce((s, v) => s + v.lat, 0) / L.length } : null), F = b.units.filter((v) => v.front === o.front);
    const A = mid(F.filter(us)), B = mid(F.filter((v) => v.side === o.foe));
    return A && B ? to(A, B) : Math.random() * Math.PI * 2;
  }
  // the pilots with you: from captain on the ones you picked in the crew tab, else the squadron decides
  planFlight(role) {
    if (role === 'lead' && (this.s.rank || 0) >= 2) { const ids = (this.s.wingPick || []).filter((id) => (this.pilot(id) || {}).status === 'ready'); if (ids.length) return { leadId: null, wingIds: ids.slice(0, 3) }; }
    return this.autoFlight(role, (this.s.rank || 0) >= 5 ? 3 : (this.s.rank || 0) >= 4 ? 2 : 1);
  }
  toggleWing(id) {
    const L = this.s.wingPick || []; this.s.wingPick = L.includes(id) ? L.filter((x) => x !== id) : [...L, id].slice(-3);
    this.s.wings2 = this.s.wingPick.join(); this.save();
  }
  // a mission of the war map: o = { type, unit, raid, front, foe }; x = { quick, jet, tod, flight, scramble, alert, drill, late, order }
  flyWar(o, x = {}) {
    const ord = this.makeOrder(o, x), m = this.missionOf(ord, o, x);
    m.quick = (!!x.quick || m.heavy) && !x.scramble;
    if (x.alert) { m.alert = true; m.drill = !!x.drill; m.late = x.late || 0; m.title = x.drill || !o.raid ? 'RIADÓ' : `Riadó! ${m.raid && isSwarm(m.raid.type) ? (m.raid.type === 'geran' ? 'Drónraj' : 'Robotrepülők') : m.raid && isDrop(m.raid.type) ? 'Ejtőernyősök' : 'Bombázók'} a célpont felé: ${(unitOf(this.war.board, (this.war.board.raids.find((r) => r.id === o.raid) || {}).target) || { name: 'a bázis' }).name}`; }
    const place = x.alert && !o.raid ? this.homePlace() : this.placeOf(o);
    this.fly(m, place, (r) => (x.alert ? this.afterAlert(m, ord, r) : this.afterWarMission(m, ord.foe, r, ord.flight)));
  }
  // who is there: the enemy by his real fleet, your flight and help, sized by rank
  makeOrder(o, x = {}) {
    const w = this.war, b = boardOf(w), rank = this.s.rank || 0, foe = o.foe, f = FRONTS.find((q) => q.id === o.front), R = (n) => Math.floor(Math.random() * n), strike = isStrike(o.type);
    this.ensureRoster();
    const heavy = strike && !!(AIRCRAFT[x.jet] || {}).heavy;                    // a bomber: more fighters on both sides, a bigger target
    const jets = (n) => pickTypes(w.powers[foe].fleet, n).map((t) => ({ type: t, n: 1, power: foe })), big = Math.random() < 0.35 + rank * 0.05, nRed = big ? 4 + R(3) : 2 + R(2);
    const raid = o.raid ? b.raids.find((q) => q.id === o.raid) : null;
    // a strike's target has fighters over it (none for a beginner's first ones, more at a base), a raid its escort
    const guard = strike ? Math.min(3, (rank < 1 ? (Math.random() < 0.4 ? 1 : 0) : rank < 3 ? 1 + R(2) : 2 + R(2)) + (o.type === 'airbase' && rank >= 1 ? 1 : 0) + (heavy ? 1 : 0)) : 0;
    const red = o.type === 'tank' || o.type === 'duel' ? [] : o.type === 'intercept' && raid && isSwarm(raid.type) ? (rank >= 3 ? jets(1) : []) : o.type === 'intercept' && raid && raid.type === 'hunters' ? jets([3, 4, 5, 6, 7, 8, 8][rank]) : o.type === 'intercept' ? jets(rank >= 3 ? 3 : rank >= 1 ? 2 : 1) : o.type === 'escort' ? jets(3 + Math.min(3, rank)) : o.type === 'awacs' ? jets(rank < 1 ? 1 : rank < 3 ? 2 : 3) : strike ? (guard ? jets(guard) : []) : jets(nRed + (watched(b, o.front, foe) ? 1 : 0));          // (their radar plane sends one more)
    // the Cobra comes back (a Russian front, from the second day): last in the list, so he may come with the reinforcements
    const rv = RIVALS[foe] ? this.rival(foe) : null, withRival = o.type === 'air' && !!rv && !rv.out && !rv.duel && w.day >= 2 && Math.random() < (rv.met ? 0.3 : 0.55);
    if (withRival) red.push(this.rivalGroup(undefined, foe));
    // the plan changes in the air now and then (mission.js twists), and the way home is not always quiet
    const twist = o.type !== 'air' || x.scramble ? null : Math.random() < 0.42 ? (Math.random() < 0.5 ? 'bombers' : 'csar') : null;
    const rtbIncident = Math.random() < 0.22 ? ['fire', 'bird', 'leak'][R(3)] : null;
    const blue = [], nBlue = o.type === 'tank' || o.type === 'duel' ? 0 : heavy ? 2 + (guard >= 3 ? 1 : 0) : strike ? (rank >= 1 ? 1 : 0) + (guard >= 3 ? 1 : 0) : o.type === 'escort' ? 1 + (rank >= 2 ? 1 : 0) : o.type === 'awacs' ? (rank >= 1 ? 1 : 0) : raid && raid.type === 'hunters' ? 1 + (rank >= 2 ? 1 : 0) + (rank >= 4 ? 1 : 0) : Math.max(0, nRed - 2 + (rank >= 2 ? 0 : 1));
    const me = w.player; for (const t of pickTypes(w.powers[me].fleet, nBlue)) blue.push({ type: t === 'f22' && Math.random() < 0.5 ? 'f15' : t, n: 1, power: me, label: me === 'us' ? 'USAF' : 'NATO' });
    for (const id of Object.keys(POWERS)) if (id !== me && alliedWith(w, me, id) && f.sides.includes(id)) for (const t of pickTypes(w.powers[id].fleet, me === 'eu' ? 1 + R(2) : trustOf(w, me, id) >= 85 ? 4 : trustOf(w, me, id) >= 70 ? 3 : 2)) blue.push({ type: t, n: 1, power: id, label: POWERS[id].short });
    const role = rank < 1 ? 'wing' : 'lead';
    return { front: o.front, foe, role, red, blue, rank, skill: ['normal', 'normal', 'hard', 'hard', 'ace', 'ace', 'ace'][rank], minutes: 8, bearing: this.bearingOf(o) + (strike || o.type === 'escort' || o.type === 'awacs' ? 0 : (Math.random() - 0.5) * 0.7), raid: raid ? { type: raid.type, n: raid.n, city: isBallistic(raid.type) ? null : (unitOf(b, raid.target) || {}).city || null } : null,
      kind: strike ? 'strike' : o.type === 'escort' ? 'escort' : o.type === 'intercept' ? 'raid' : o.type === 'awacs' ? 'hunt' : o.type === 'tank' ? 'tank' : o.type === 'duel' ? 'duel' : Math.random() < 0.3 ? 'cap' : 'sweep', jet: x.jet || this.fleetJet(), tod: x.tod || 'day', twist, rtbIncident, rival: withRival, heavy,
      scramble: !!x.scramble, flight: o.type === 'duel' ? { leadId: null, wingIds: [] } : x.flight || this.planFlight(role) };
  }
  missionOf(ord, o, x = {}) {
    const b = this.war.board, u = o.unit ? unitOf(b, o.unit) : null, f = FRONTS.find((q) => q.id === o.front), sams = u ? b.units.filter((v) => v.kind === 'sam' && v.side === ord.foe && v !== u && v.hp > 30 && Math.hypot(v.lon - u.lon, (v.lat - u.lat) * 1.6) < 3.4).length : 0;
    const m = { kind: ord.kind, role: ord.role, playerType: ord.jet, red: ord.red, blue: ord.blue.map((q) => ({ ...q })), skill: ord.skill, minutes: ord.minutes, bearing: ord.bearing, front: o.front, foe: ord.foe,
      war: { ...o, order: !!x.order }, strike: isStrike(o.type) ? o.type : null, sam: ord.rank < 1 && o.type !== 'sead' ? 0 : Math.min(2, sams), raid: ord.raid, heavy: !!ord.heavy, airborne: !!ord.heavy && !x.ground, size: ord.heavy ? 2 : Math.min(2, ord.rank < 1 ? 0 : ord.rank < 3 ? 1 : 2), raider: pickRaider(ord.foe, Math.random(), (RAIDER[ord.foe] || ['tu95']).filter((k) => k !== 'strike')),
      parked: pickTypes(this.war.powers[ord.foe].fleet, 5), flattop: !!(u && u.kind === 'fleet' && /kötelék/i.test(u.name)),
      target: o.type === 'escort' ? (this.placeOf(o).site || {}).kind : null, title: ord.raid && ord.raid.city ? textOf(this.war, o).name : `${u ? u.name : f.name}: ${textOf(this.war, o).name}`,
      callsign: `${this.s.callsign} 1-${ord.role === 'wing' ? 2 : 1}`, scramble: ord.scramble, tod: ord.tod, twist: ord.twist, rtbIncident: ord.rtbIncident, weather: weatherOf(this.war, o.front) };
    if (o.type === 'air' && !x.alert) { const c = cityNear(f.lat, f.lon, 20); if (c) m.over = [c.lat, c.lon]; }          // (the battle is over the capital)
    this.applyFlight(m, ord.flight);
    if (o.type === 'duel') { const D = duelOf(o.ace); m.duel = D.id; m.role = 'lead'; m.blue = []; m.wingman = false; m.size = 0; m.airborne = true; m.tod = D.tod; m.weather = null; m.title = `Párbaj: ${D.ace.name}`; m.rtbIncident = null; if (D.ace.portrait) m.portraits.ace = portraitUrl(D.ace.portrait); }
    if (ord.rival) m.portraits.ace = portraitUrl((RIVALS[ord.foe] || RIVAL).portrait);
    return m;
  }
  afterWarMission(m, foe, r, flight) {
    const w = this.war, W = m.war || {};
    const me = w.player, losses = { [foe]: {}, [me]: {} };
    for (const t of r.redLost || []) if ((w.powers[foe].fleet[t] || 0) > 0) losses[foe][t] = (losses[foe][t] || 0) + 1;     // (bombers, tanks and ships are not in the fighter fleets)
    for (const t of r.blueLost || []) losses[me][t] = (losses[me][t] || 0) + 1;
    const trust = {};
    for (const b of m.blue) if (b.power !== me) trust[b.power] = (trust[b.power] || 0) + (r.won ? 4 : 1);
    if (me === 'us' && !m.blue.some((b) => b.power === 'eu') && FRONTS.find((f) => f.id === m.front).sides.includes('eu') && r.won) trust.eu = 3;   // you helped Europe's front
    // the board: what the sortie did there (the map shows it when it opens again), the stars, the reward
    const eff = applySortie(w, m, r), st = starsOf(W.type || 'air', r), b = w.board, sk = `${W.type || 'air'}:${m.front}`;
    b.stars[sk] = Math.max(b.stars[sk] || 0, st.n);
    const op = opSortie(w, { ...W, front: m.front }, !!r.won); if (op) { eff.lines.push(...op.lines); if (op.fx) Object.assign(eff.fx, op.fx, { dmg: 60 }); }          // (a step of an operation: ops.js)
    const kp = Math.round(80 * st.n * (W.order ? 1.5 : 1)) + (op && op.done ? OP_KP : 0);
    if (kp && window.game && window.game.research) window.game.research.add(kp);
    this.replay = { from: null, news: [], days: 0, fx: eff.fx };
    applyMission(w, { losses, front: m.front, won: r.won, trust, trustWhy: 'közös harc a fronton', intel: 0.02 });
    // whoever you fight trusts you less: every enemy jet you shoot down costs trust with its country, and a little
    // with the countries allied to it (they saw it, too)
    const trustLines = [];
    {
      const b0 = trustOf(w, w.player, foe), shot = Object.values(losses[foe]).reduce((x, y) => x + y, 0), d = 3 + 1.2 * shot;
      changeTrust(w, w.player, foe, -d, `harcoltatok egymás ellen (${shot} lelőtt gép)`);
      for (const o of Object.keys(POWERS)) if (o !== w.player && o !== foe && alliedWith(w, foe, o)) changeTrust(w, w.player, o, -d * 0.4, `megtámadtátok a szövetségesét (${POWERS[foe].short})`);
      trustLines.push(`Bizalom ${POWERS[foe].short}: ${Math.round(b0)} → ${Math.round(trustOf(w, w.player, foe))} (harc ellenük)`);
    }
    { const fx = this.replay.fx; this.replay = null; this.passDays(DAYS); this.replay.fx = fx; }
    this.s.sorties++; this.s.radio.push(r.radio); this.radioAvg();
    // awards and promotions
    const extra = [];
    if (r.kills >= 3) { this.award('Silver Star'); extra.push(`${this.medalName('Silver Star')} – 3 légi győzelem egy bevetésen`); }
    if (r.kills >= 5) { this.award('Medal of Honor'); extra.push(`${this.medalName('Medal of Honor')} – 5 győzelem egy bevetésen!`); }
    if (this.s.kills >= 5 && !this.s.awards.includes('ÁSZ')) { this.award('ÁSZ'); extra.push('ÁSZ – 5 légi győzelem'); }
    if (this.s.sorties % 5 === 0) { this.award(`Air Medal (${this.s.sorties} bevetés)`); }
    if (r.won && m.red.length >= 8) { this.award('Distinguished Flying Cross'); extra.push(`${this.medalName('Distinguished Flying Cross')} – győzelem túlerő ellen`); }
    const promoteAt = [0, 3, 8, 14, 22, 32, 45];
    const score = this.s.sorties + this.s.kills * 2;
    while ((this.s.rank || 0) < 6 && score >= promoteAt[(this.s.rank || 0) + 1]) { this.s.rank = (this.s.rank || 0) + 1; extra.push(`ELŐLÉPTETÉS: ${RANKS[this.s.rank]}${this.s.rank === 2 ? ' – mostantól te választod a kísérőidet' : this.s.rank === 3 ? ' – mostantól te választod a helyet, az időpontot és a gépet' : this.s.rank === 4 ? ' – pilótákat küldhetsz ki' : this.s.rank === 5 ? ' – politikai döntések' : ''}`); }
    this.save();
    if (r.withRoom && (r.room || []).length) extra.push(`Veled repült a szobából: ${r.room.map((n) => String(n).replace(/[<>&"]/g, '')).join(', ')}.`);
    if (r.duel) this.duelOver(r, RIVALS[foe] ? foe : 'ru', extra);
    else if (r.rivalMet) {
      const side = RIVALS[foe] ? foe : 'ru', A = RIVALS[side], rv = this.rival(side); rv.met++;
      if (r.rivalDown) {
        rv.downs++;
        if (rv.downs === 2) { rv.duel = this.war.day + 2; rv.type = A.jets[1]; extra.push(`${r.rivalBy === 'you' ? 'Másodszor is lelőtted' : 'A köteléked másodszor is lelőtte'} a ${A.acc}. Ejtőernyőről, rádión üzent: „Legközelebb csak te és én.” Két nap múlva párbajra hív – figyeld a térképet!`); this.addNews(`A „${A.name}” bosszút esküdött: párbajra hívja legyőzőjét`); }
        else if (rv.downs >= 3) { rv.out = true; this.award(`Nemezis: a ${A.name} legyőzve`); extra.push(`A ${A.acc} harmadszor is lelőtték – ezúttal a földön elfogták. Vége a párharcotoknak.`); this.addNews(`Elfogták a „${A.acc}” – az ${A.from} ász hadifogságba került`.replace('az kínai', 'a kínai')); }
        else { rv.type = A.jets[1]; extra.push(r.rivalBy === 'you' ? `Lelőtted a ${A.acc} (${rv.downs}. alkalommal)! Katapultált – és vissza fog jönni.` : `A köteléked lelőtte a ${A.acc}. Katapultált.`); this.addNews(`Ismét lelőtték a „${A.acc}” (${rv.downs}. alkalommal)`); }
        if (r.rivalBy === 'you') this.award(A.award);
      } else if (r.rivalWon) { rv.wins++; extra.push(`A ${A.name} lelőtt. Ezt nem hagyhatod annyiban!`); this.addNews(`A „${A.name}” újabb amerikai gépet lőtt le`); }
      else extra.push(`A ${A.name} is ott volt – ezúttal elkerültétek egymást.`);
    }
    if (r.twist === 'bombers') {
      if (r.bombersThrough) { const P = this.war.powers[this.war.player]; P.damage = Math.min(0.8, (P.damage || 0) + 0.05 * r.bombersThrough); extra.push(`${r.bombersThrough} bombázó átjutott – a bázis megsérült (a gyártás csökken).`); }
      else if (r.bombersDown) { extra.push('Minden bombázót feltartóztattál – a bázis épen maradt!'); this.award('Bázisvédő'); this.addNews('Bombatámadás a légibázis ellen – a vadászok egyetlen bombázót sem engedtek át'); }
    }
    if (r.csar === 'rescued') { extra.push('Fedezted a lelőtt társadat, amíg a mentőhelikopter fel nem vette.'); this.award('Mentőangyal (CSAR)'); }
    else if (r.csar === 'captured') extra.push('A lelőtt társadat elfogták – túl messzire kerültél tőle.');
    if (r.incident) {
      extra.push(`Vészhelyzet hazafelé (${INCIDENT_NAME[r.incident.kind]}): ${r.incident.ok ? `${r.incident.mayday ? 'MAYDAY, ' : ''}épségben leszálltál.` : 'a gépet nem sikerült megmenteni.'}`);
      if (r.incident.ok) this.award('Hideg fej (vészleszállás)');
    }
    // the squadron mate who flies other sorties meanwhile also scores now and then
    if (this.s.mate) { const mp = this.pilot(this.s.mate.id); if (mp && mp.status === 'ready' && !(flight && [flight.leadId, ...(flight.wingIds || [])].includes(mp.id)) && Math.random() < 0.4) this.s.mate.kills++; }
    for (const l of trustLines) extra.push(l);
    if (r.scramble && r.scrambleSec != null) extra.push(r.scrambleSec <= 150 ? `Riadó → felszállás: ${r.scrambleSec} s – gyors reakció!` : `Riadó → felszállás: ${r.scrambleSec} s – lassú volt.`);
    if (op && op.done) { this.s.ops = (this.s.ops || 0) + 1; this.award(`Hadműveleti érem: ${op.name}`); extra.push(`HADMŰVELETI ÉREM: „${op.name}” (+${OP_KP} KP)`); this.addNews(`Fordulat a háborúban: sikerült a „${op.name}” hadművelet`); }
    this.tallyUp(m, r, st, extra);
    const fates = flight ? this.flightFates(flight, r) : '';
    this.save();
    const G = r.city && W.type === 'intercept' ? cityGoals(m.raid.type) : m.raid && W.type === 'intercept' && (isSwarm(m.raid.type) || isDrop(m.raid.type) || m.raid.type === 'hunters') ? swarmGoals(m.raid.type) : MISSIONS[W.type || 'air'].goals;
    const stars = `<div class="wm-result"><div class="big">${[0, 1, 2].map((i) => `<i class="${i < st.n ? 'on' : ''}">★</i>`).join('')}</div><ul>${G.map((g, i) => `<li class="${st.ok[i] ? 'got' : ''}">${st.ok[i] ? '✔' : '✖'} ${g}</li>`).join('')}</ul>${kp ? `<p><b>+${kp} KP</b>${W.order ? ' (a parancsért másfélszeres)' : ''}</p>` : ''}</div>`;
    const effect = eff.lines.length ? `<div class="cr-news"><b>🗺 HATÁSA A TÉRKÉPEN</b>${eff.lines.map((l) => `<span>${l}</span>`).join('')}</div>` : '';
    const rankNow = this.s.rank || 0, lastAward = extra.find((e) => /^KITÜNTETÉS|Rend|Star|Medal|Kereszt|kereszt/.test(e)) || '';
    const S = r.withRoom && window.dogfightWarShare ? window.dogfightWarShare.report(this, m, r, st.n, eff.lines) : null, crew = S ? window.dogfightWarShare.rowsHtml({ rows: S.rows, up: S.up, l: [] }) : '';
    this.debrief({ ...r, title: m.title, extra: stars + crew + effect + extra.map((e) => `<p class="cr-award">🎖 ${e}</p>`).join('') + fates + this.raceLine() });
    if (r.won && (st.n === 3 || (r.kills || 0) >= 3 || (op && op.done))) this.showPaper(m, r, { op: op && op.done ? op.name : null, award: lastAward, rank: rankNow }).catch((e) => console.warn('paper', e));
  }
  // an outstanding sortie: the next morning's front page (newspaper.js) under the report, with a button to save it
  async showPaper(m, r, o = {}) {
    const W = m.war || {}, b = this.war.board, u = W.unit ? unitOf(b, W.unit) : null, s = this.s, jet = (AIRCRAFT[m.playerType] || {}).name || String(m.playerType).toUpperCase(), hu = s.nation === 'hu';
    const T = story({ type: W.type || 'air', raid: m.raid && m.raid.type, front: m.front, unit: u ? u.name : m.title.split(':')[0], r, op: o.op, name: s.name, rank: o.rank ?? s.rank, callsign: s.callsign, jet, sorties: s.sorties || 1, kills: s.kills || 0, award: (o.award || '').replace(/^KITÜNTETÉS: /, '').split(' – ')[0] });
    if (!o.quiet) { (s.papers = s.papers || []).unshift({ day: this.war.day, head: T.head }); s.papers = s.papers.slice(0, 30); this.save(); }
    const pic = `war/m_${m.strike || (W.type === 'intercept' ? 'intercept' : W.type) || 'air'}.jpg`, asset = (p) => (window.DOGFIGHT_ASSETS && window.DOGFIGHT_ASSETS[p]) || `assets/${p}`;
    const [face, alt] = await Promise.all([loadImg(portraitUrl({ nation: s.nation || 'us', portrait: s.portrait || 0 })), r.photo ? null : loadImg(asset(pic))]), card = this.root.querySelector('.cr-card .buttons'); if (!card || this.root.hidden) return;
    const c = drawPaper({ paper: hu ? 'MAGYAR ÉGBOLT' : 'FRONTÚJSÁG', date: warDate(this.war.day), day: this.war.day, ...T, photo: r.photo || alt, caption: r.photo ? `${s.name} ${RANKS[s.rank || 0]} ${jet} gépe a bevetésen. – Haditudósítónk felvétele` : 'Archív felvétel', news: b.news.filter((n) => !/bizalom/i.test(n.text)).slice(0, 6).map((n) => n.text), face, who: `${s.name} „${s.callsign}”`, about: `${RANKS[s.rank || 0]}, ${s.sorties || 1} bevetés, ${s.kills || 0} légi győzelem. ${(s.awards || []).length ? `Kitüntetései: ${s.awards.slice(-3).join(', ')}.` : 'Az első kitüntetésére vár.'}` });
    const top = this.root.querySelector('.cr-card .wm-result'), box = document.createElement('div'); box.className = 'np'; box.innerHTML = '<div class="np-top"><b>📰 CÍMLAPON VAGY!</b><button type="button" class="small">Mentés képként</button></div>'; c.className = 'np-page'; c.title = 'Kattints a nagyításhoz'; box.appendChild(c); if (top) top.after(box); else card.parentNode.insertBefore(box, card);
    box.querySelector('button').onclick = () => savePaper(c, `cimlap-${this.war.day}-nap`); c.onclick = () => box.classList.toggle('big');
  }
  // what you hit in the war, counted over the whole career - and the decorations for it
  tallyUp(m, r, st, extra) {
    const T = this.s.tally = { armour: 0, ships: 0, flak: 0, parked: 0, halls: 0, bombers: 0, cas: 0, shield: 0, three: 0, strikes: 0, drones: 0, awacs: 0, helos: 0, lifts: 0, ...(this.s.tally || {}) }, K = r.mineKinds || {}, n = (...k) => k.reduce((s, x) => s + (K[x] || 0), 0);
    T.armour += n('tank', 'ifv'); T.ships += n('ship', 'destroyer', 'flattop'); T.flak += n('sam', 'lsam', 'fcr', 'aaa', 'radar'); T.parked += n('bomber', 'fighter'); T.halls += n('plant', 'hangar', 'fuel');
    T.bombers += (r.killTypes || []).filter((x) => /^(Tu-|H-6|B-|Bomb)/.test(x)).length;
    T.helos += (r.killTypes || []).filter((x) => /^(Ka-52|Z-10)/.test(x)).length; T.lifts += (r.killTypes || []).filter((x) => /^(Il-76|Y-20)/.test(x)).length;
    T.drones += r.dronesMine || 0; if (r.awacs) T.awacs++; if (r.dronesDown) extra.push(`${r.dronesDown} ${m.raid && m.raid.type === 'geran' ? 'drónt' : 'robotrepülőt'} lőttetek le, ebből ${r.dronesMine || 0} a tiéd${r.bombersThrough ? ` – ${r.bombersThrough} átjutott` : ''}.`);
    if (r.won && m.strike) T.strikes++;
    if (r.won && m.strike === 'cas') T.cas++;
    if (m.kind === 'raid' && r.won && !r.bombersThrough) T.shield++; if (r.scuds) { T.scuds = (T.scuds || 0) + r.scuds; } if (r.tanked) { T.tanked = (T.tanked || 0) + 1; extra.push('Hazafelé a levegőben tankoltál a KC–135-ösről.'); if (!this.s.awards.includes('Égi töltőállomás (légi utántöltés)')) { this.award('Égi töltőállomás (légi utántöltés)'); extra.push('KITÜNTETÉS: Égi töltőállomás (légi utántöltés)'); } } if (r.guard) { T.guards = (T.guards || 0) + 1; extra.push(`Az E–3 ${Math.round(r.guard * 100)}% épségben tért vissza${r.fled ? ` – ${r.fled} támadó üzemanyag híján visszafordult` : ''}.`); }
    if (r.city && r.won && !r.city.hit.length) { T.cities = (T.cities || 0) + 1; const a = `${r.city.name} védelmezője`; if (!this.s.awards.includes(a)) { this.award(a); extra.push(`KITÜNTETÉS: ${a}`); } }
    if (st.n === 3) T.three++;
    const give = (ok, name) => { if (ok && !this.s.awards.includes(name)) { this.award(name); extra.push(`KITÜNTETÉS: ${name}`); } };
    give(T.armour >= 10, 'Tankvadász (10 páncélos)'); give(T.armour >= 40, 'Páncélosok réme (40 páncélos)'); give(T.ships >= 3, 'Hajóvadász (3 hajó)'); give(n('flattop') > 0, 'Hordozó-gyilkos');
    give(T.flak >= 10, 'Vad Menyét (10 légvédelmi állás)'); give(T.bombers >= 5, 'Bombázóvadász (5 bombázó)'); give(T.cas >= 3, 'A gyalogság őrangyala (3 csapattámogatás)');
    give(T.drones >= 10, 'Drónvadász (10 drón vagy robotrepülő)'); give(T.drones >= 40, 'Az ég tisztítója (40 drón vagy robotrepülő)'); give(T.helos >= 5, 'Helikoptervadász (5 harci helikopter)'); give(T.lifts >= 4, 'Égi zár (4 szállítógép)'); give((T.scuds || 0) >= 6, 'Rakétavadász (6 indítójármű)'); give((T.guards || 0) >= 2, 'Magic testőre (2 megvédett AWACS)'); give(!!r.awacsByMe, 'Vak óriás (AWACS lelőve)');
    give(T.shield >= 3, 'Égi pajzs (3 visszavert bombázó-támadás)'); give(T.three >= 10, 'Ezüst Csillag (10 háromcsillagos bevetés)'); give(T.strikes >= 15, 'Repülő Kereszt (15 sikeres csapás)');
  }
  // ---- a commander sends his pilots on a mission of the map (warui.js): who goes, how likely it works, what came of it
  crewFor(o) {
    const kind = isStrike(o.type) ? 'strike' : { intercept: 'intercept', escort: 'escort', awacs: 'intercept' }[o.type] || 'sweep';
    this.ensureRoster();
    const ok = (p) => p && p.status === 'ready', pick = (this.s.wingPick || []).map((id) => this.pilot(id)).filter(ok);
    const rest = this.roster.filter((p) => ok(p) && !pick.includes(p) && p.fatigue < 0.75).sort((a, b) => rating(b, kind) - rating(a, kind)), pilots = [...pick, ...rest].slice(0, 4);
    const avg = pilots.length ? pilots.reduce((s, p) => s + rating(p, kind), 0) / pilots.length : 0, t = threatOf(this.war, o);
    return { kind, pilots, t, p: Math.min(0.92, Math.max(0.08, 0.3 + (avg - 60) / 85 + pilots.length * 0.05 - (t - 2) * 0.1)) };
  }
  sendCrew(o, C = this.crewFor(o)) {
    const w = this.war, b = boardOf(w), R = Math.random, won = R() < C.p, frac = won ? 0.55 + R() * 0.45 : R() * 0.45, foe = o.foe, me = w.player, losses = { [foe]: {}, [me]: {} }, out = [], raid = o.raid ? b.raids.find((x) => x.id === o.raid) : null;
    let red = 0;
    if (!isStrike(o.type)) for (const t of pickTypes(w.powers[foe].fleet, 2 + Math.floor(R() * 3))) if (R() < (won ? 0.75 : 0.35)) { losses[foe][t] = (losses[foe][t] || 0) + 1; red++; }
    for (const p of C.pilots) {
      const shot = R() < (0.03 + C.t * 0.035) * (won ? 0.7 : 1.5) * (1.45 - rating(p, C.kind) / 120), kills = red > 0 && R() < 0.5 ? (red--, 1) : 0;
      if (shot) losses[me][p.type] = (losses[me][p.type] || 0) + 1;
      out.push({ p, kills, fate: afterSortie(p, { kills, shotDown: shot, overEnemy: R() < 0.6 }) });
    }
    const n = raid ? raid.n : 3, r = { won, status: 'ok', targets: 10, destroyed: Math.round(frac * 10), bombers: n, bombersThrough: won ? Math.floor(R() * 0.45 * n) : Math.ceil((0.5 + R() * 0.5) * n), bombersLost: won ? (R() < 0.3 ? 1 : 0) : Math.ceil(R() * n) };
    if (o.type === 'escort') r.bombersThrough = n - r.bombersLost;
    const eff = applySortie(w, { war: o, front: o.front, foe }, r); { const op = opSortie(w, o, won); if (op) eff.lines.push(...op.lines); }
    applyMission(w, { losses, front: o.front, won });
    this.passDays(1); this.replay.fx = eff.fx; this.save();
    return { won, lines: eff.lines, pilots: out };
  }
  // ---- the pilots: pick who flies a mission you do not fly yourself
  rosterScreen(frontId) {
    const R = this.roster, kind = 'sweep';
    const ready = R.filter((p) => p.status === 'ready').sort((a, b) => rating(b, kind) - rating(a, kind));
    this.picked = this.picked || new Set();
    const row = (p) => `<label class="cr-pilot${this.picked.has(p.id) ? ' sel' : ''}"><input type="checkbox" data-pid="${p.id}" ${this.picked.has(p.id) ? 'checked' : ''}>
      <img src="${portraitUrl(p)}" alt=""><div><b>${RANKS[p.rank]} ${p.name} „${p.callsign}”</b><span>${NATION_NAMES[p.nation]} · ${p.type.toUpperCase()} · ${p.sorties} bevetés · ${p.kills} győzelem</span>
      <span>közelharc ${p.dogfight} · rakétás ${p.bvr} · idegek ${p.nerve} · fáradtság ${Math.round(p.fatigue * 100)}% · <b>${rating(p, kind)}</b></span></div></label>`;
    const lost = R.filter((p) => p.status !== 'ready');
    this.frame(`<h2>Pilóták – kiküldés: ${(FRONTS.find((f) => f.id === frontId) || {}).name}</h2>
      <p class="hint">Válassz ki 2–8 pilótát. A pontszám a légtérfölény-bevetéshez való alkalmasságuk (a fáradtság rontja). ${this.picked.size} kiválasztva.</p>
      <div class="buttons"><button type="button" class="primary" id="cr-send" ${this.picked.size < 2 ? 'disabled' : ''}>Kiküldöm őket ▶</button><button type="button" id="cr-best">A 4 legjobb</button><button type="button" id="cr-back">Vissza</button></div>
      <div class="cr-roster">${ready.slice(0, 60).map(row).join('')}</div>
      <p class="hint">Nem bevethető: ${lost.length} (${['wounded', 'pow', 'kia'].map((s) => `${STATUS_HU[s]}: ${lost.filter((p) => p.status === s).length}`).join(', ')})</p>`, 'Karrier · pilóták');
    for (const c of this.root.querySelectorAll('[data-pid]')) c.onchange = () => { const id = Number(c.dataset.pid); if (c.checked) this.picked.add(id); else this.picked.delete(id); this.rosterScreen(frontId); };
    $('cr-best').onclick = () => { this.picked = new Set(ready.slice(0, 4).map((p) => p.id)); this.rosterScreen(frontId); };
    $('cr-back').onclick = () => this.warRoom();
    $('cr-send').onclick = () => this.sendFlight(frontId, R.filter((p) => this.picked.has(p.id)));
  }
  // a mission flown by the AI pilots: their ratings against the enemy's quality decide it
  sendFlight(frontId, pilots) {
    const w = this.war, enemies = frontEnemies(w, frontId), foe = enemies[Math.floor(Math.random() * enemies.length)];
    const nRed = Math.max(2, pilots.length + Math.floor(Math.random() * 3) - 1);
    const reds = pickTypes(w.powers[foe].fleet, nRed);
    const ours = pilots.reduce((s, p) => s + rating(p) * (QUALITY[p.type] || 6), 0);
    const theirs = reds.reduce((s, t) => s + (QUALITY[t] || 6) * 55 * POWERS[foe].skill, 0);
    const p = ours / (ours + theirs), out = [];
    let redLost = 0, blueLost = 0;
    const me = w.player, losses = { [foe]: {}, [me]: {} };
    for (const t of reds) if (Math.random() < p * 0.75) { redLost++; losses[foe][t] = (losses[foe][t] || 0) + 1; }
    for (const pl of pilots) {
      const kills = redLost > 0 && Math.random() < p ? 1 : 0;
      const shotDown = Math.random() < (1 - p) * 0.45;
      if (shotDown) { blueLost++; losses[me][pl.type] = (losses[me][pl.type] || 0) + 1; }
      const fate = afterSortie(pl, { kills, shotDown, overEnemy: Math.random() < 0.5 });
      out.push(`<div class="cr-pilot"><img src="${portraitUrl(pl)}" alt=""><div><b>${pl.name} „${pl.callsign}”</b><span>${kills ? `${kills} győzelem · ` : ''}${{ ok: 'épségben hazatért', kia: 'HŐSI HALOTT', pow: 'hadifogságba esett', rescued: 'katapultált, kimentették (sebesült)' }[fate]}</span></div></div>`);
    }
    applyMission(w, { losses, front: frontId, won: redLost > blueLost });
    this.passDays(DAYS);
    this.picked = new Set();
    this.save();
    this.frame(`<h2>Jelentés – ${(FRONTS.find((f) => f.id === frontId) || {}).name}</h2>
      <p>${pilots.length} gépünk ${reds.length} ${POWERS[foe].short} vadász ellen: <b>${redLost}</b> ellenséges és <b>${blueLost}</b> saját gép veszett oda.</p>
      <div class="cr-roster">${out.join('')}</div><div class="buttons"><button type="button" class="primary" id="cr-back">Vissza a központba</button></div>`, 'Karrier · jelentés');
    $('cr-back').onclick = () => this.warRoom();
  }
  // ---- politics (colonel and above): alliances, ceasefires, strikes on the factories
  politics() {
    const w = this.war, me = w.player;
    const others = Object.keys(POWERS).filter((id) => id !== me && !w.powers[id].out);
    const offers = w.offers || [];
    this.frame(`<h2>Politika és stratégia</h2><p class="hint">Ezredesként már te is ott ülsz, ahol a döntések születnek. A szövetséghez legalább 60-as bizalom kell. Az országok a bizalom szerint döntenek: szövetséget bontanak, tűzszünetet mondanak fel, gyárat bombáznak, segítenek egymásnak.</p>
      ${offers.length ? `<h3>Ajánlatok</h3>${offers.map((o, i) => `<div class="cr-power" style="--c:${POWERS[o.from].colour}"><b>${POWERS[o.from].name}: ${o.type === 'alliance' ? 'szövetséget ajánl' : 'tűzszünetet ajánl'}</b><small>${w.day - o.day}. napja · bizalom ${Math.round(trustOf(w, me, o.from))}</small>
        <div class="buttons"><button type="button" class="small primary" data-offer="${i}" data-yes="1">Elfogadom</button><button type="button" class="small" data-offer="${i}" data-yes="0">Elutasítom</button></div></div>`).join('')}` : ''}
      ${others.map((id) => `<div class="cr-power" style="--c:${POWERS[id].colour}"><b>${POWERS[id].name}</b><small>bizalom: ${Math.round(trustOf(w, me, id))} · ${alliedWith(w, me, id) ? 'SZÖVETSÉGES' : atWar(w, me, id) ? 'háborúban' : 'tűzszünet'}</small>
        <div class="buttons">${!alliedWith(w, me, id) ? `<button type="button" class="small" data-ally="${id}">Szövetség ajánlása</button>` : ''}
        ${atWar(w, me, id) ? `<button type="button" class="small" data-cease="${id}">Tűzszünet</button><button type="button" class="small" data-strike="${id}">Csapás a repülőgépgyárakra</button>` : ''}
        ${!atWar(w, me, id) && !alliedWith(w, me, id) ? `<button type="button" class="small" data-aid="${id}">Segítség küldése (+bizalom)</button>` : ''}</div></div>`).join('')}
      <h3>Gyártás és költségvetés</h3>
      <p class="hint">A gyárak csak annyit építenek, amennyit a keret kifizet (egy gép ára alább). Melyik gyártósor kapja a pénzt először? Most: <b>${((w.policy.production || {})[me] || 'egyenlően').toString().toUpperCase()}</b></p>
      <div class="buttons">${Object.keys(POWERS[me].production).map((k) => `<button type="button" class="small" data-prod="${k}">${k.toUpperCase()} · ${COST[k]} M$/db · max ${POWERS[me].production[k]}/hó</button>`).join('')}</div>
      <p id="cr-pmsg" class="cr-award"></p><div class="buttons"><button type="button" id="cr-back">Vissza</button></div>`, 'Karrier · politika');
    for (const b of this.root.querySelectorAll('[data-prod]')) b.onclick = () => { (w.policy.production = w.policy.production || {})[me] = b.dataset.prod; this.save(); this.politics(); };
    const msg = (t) => { $('cr-pmsg').textContent = t; this.save(); };
    for (const b of this.root.querySelectorAll('[data-offer]')) b.onclick = () => { msg(answerOffer(w, Number(b.dataset.offer), b.dataset.yes === '1').text); setTimeout(() => this.politics(), 1500); };
    for (const b of this.root.querySelectorAll('[data-ally]')) b.onclick = () => { msg(proposeAlliance(w, me, b.dataset.ally).text); setTimeout(() => this.politics(), 1600); };
    for (const b of this.root.querySelectorAll('[data-cease]')) b.onclick = () => { msg(proposeCeasefire(w, me, b.dataset.cease).text); setTimeout(() => this.politics(), 1600); };
    for (const b of this.root.querySelectorAll('[data-aid]')) b.onclick = () => { changeTrust(w, me, b.dataset.aid, 8, 'segítséget küldtünk'); w.powers[me].fleet.f16 = Math.max(0, (w.powers[me].fleet.f16 || 0) - 6); msg('6 F-16-ot átadtunk – nő a bizalom.'); setTimeout(() => this.politics(), 1600); };
    for (const b of this.root.querySelectorAll('[data-strike]')) b.onclick = () => {
      const id = b.dataset.strike, cost = 4 + Math.floor(Math.random() * 6);
      { const F = w.powers[me].fleet, k = Object.keys(F).sort((x, y) => F[y] - F[x])[0]; F[k] = Math.max(0, F[k] - cost); }
      applyMission(w, { strike: id, losses: {} }); msg(`A csapás sikerült: ${POWERS[id].name} gyártása visszaesett – ${cost} gépünk nem tért vissza.`); setTimeout(() => this.politics(), 1800);
    };
    $('cr-back').onclick = () => this.warRoom();
  }
  // the war is over: how it ended, what you did in it
  warEnd() {
    const w = this.war, won = w.over.player, s = this.s, b = w.board || {}, T = s.tally || {}, stars = Object.values(b.stars || {}).reduce((x, y) => x + y, 0), pic = (n) => (window.DOGFIGHT_ASSETS && window.DOGFIGHT_ASSETS[`war/${n}.jpg`]) || `assets/war/${n}.jpg`;
    if (won) this.award('Győzelem a 3. világháborúban');
    const falls = w.log.filter((l) => /letette a fegyvert|kiesett|elfogyott|megadta/i.test(l.text)).slice(0, 6).reverse(), hits = [[T.armour, 'páncélos'], [T.ships, 'hajó'], [T.flak, 'légvédelmi állás'], [T.parked, 'gép a földön'], [T.bombers, 'bombázó']].filter((x) => x[0] > 0);
    this.frame(`<div class="we-hero ${won ? 'we-win' : 'we-lost'}"><img src="${pic(won ? 'm_escort' : 'm_airbase')}" alt=""><div><h1>${won ? 'GYŐZELEM' : 'VERESÉG'}</h1>
      <p>A háború ${w.over.day}. napja. ${this.endText(won)}</p></div></div>
      <div class="wm-stats"><div><b>${s.sorties}</b>bevetés</div><div><b>${s.kills}</b>légi győzelem</div><div><b>★ ${stars}</b>csillag</div><div><b>${b.done || 0}</b>sikeres küldetés</div><div><b>${w.over.day}</b>nap</div></div>
      ${hits.length ? `<div class="wm-tally">${hits.map(([n, t]) => `<span><b>${n}</b> ${t}</span>`).join('')}</div>` : ''}
      ${falls.length ? `<h3>Így dőlt el</h3><div class="we-time">${falls.map((l) => `<div><b>${l.day}. nap</b><span>${l.text}</span></div>`).join('')}</div>` : ''}
      <h3>${RANKS[s.rank || 0]} ${s.name} „${s.callsign}”</h3><p>${s.awards.map((a) => `<span class="wm-med">🎖 ${a}</span>`).join(' ')}</p>
      <p class="hint">${won ? 'Egy új háborúban ugyanezzel a pilótával, a rangoddal és a kitüntetéseiddel folytathatod.' : 'A rangod és a kitüntetéseid megmaradnak: egy új háborúban visszavághatsz.'}</p>
      <div class="buttons"><button type="button" class="primary" id="cr-new">Új háború</button></div>`, 'Karrier · a háború vége');
    $('cr-new').onclick = () => { this.war = this.freshWar(); this.war.started = true; if (this.map) { this.map.close(); this.map = null; } this.replay = null; this.save(); this.warRoom(); };
  }
}
const DAYS = 2;
FLAGS.escort = true;                       // the escort of our own bombers can be flown (raid.js)

// ------------------------------------------------------------------ the back seat flight
// The instructor flies the T-6 round the circuit, you talk to the tower - and it is an exam: every answer is
// scored by how quickly it came.  After the climb a chip light comes on (declare MAYDAY); then the instructor
// hands you the jet ("YOU HAVE CONTROL") for the crosswind and downwind legs - hold 450 m and fly to the marks -
// and takes it back for the landing.  Fly badly and he takes it back at once.
const CONTROL_ALT = 450;
class BackSeat {
  constructor(game, steps, unlocked, onEnd) {
    this.g = game; this.steps = steps; this.i = 0; this.onEnd = onEnd; this.wait = 0; this.made = 0; this.late = 0; this.hinted = false;
    game.radio.unlocked = unlocked; game.radio.callsign = 'TEXAN 2-1';
    const p = game.player;
    this.ap = new InstructorPilot(p, game.terrain.airfield, { onPhase: () => this.prompt() });
    this.ap.instructorWarp = true;                    // the time may run faster while he flies the circuit (timewarp.js)
    p.autopilot = this.ap;
    game.cam.cockpit = true;
    this.grader = new Grader(game, 'Hátsó ülés – T-6A');
    this.chip = null; this.control = null; this.wrongAt = -1;
    this.off = game.radio.onCall((call) => this.heard(call));
    this.panel = document.getElementById('tutorial'); this.panel.hidden = false;
    this.prompt();
  }
  get step() { return this.steps[this.i]; }
  say(text) { this.g.radio.say('instructor', text, 300, false); }
  prompt() {
    const s = this.step;
    if (this.chip && !this.chipClosed) return;                          // first the emergency
    if (!s || this.ap.phase !== s.phase || this.asked === this.i || (s.when && !s.when(this.ap))) return;
    this.asked = this.i; this.wait = 0; this.hinted = false;
    this.g.radio.say('instructor', s.say, 600, false);
    this.render();
  }
  heard(call) {
    if (this.chip && this.chip.active && !this.chip.done && call.id === 'emergency') { this.chip.heard(call); this.chipDone(true); return; }
    const s = this.step;
    if (!s) return;
    if (call.id === s.call && this.ap.phase === s.phase && this.asked === this.i) {
      this.made++;
      const c = CALLS.find((x) => x.id === s.call);
      this.grader.add(`RÁDIÓ: ${c ? c.say : s.call}`, scoreReply(this.wait, this.hinted), 15, `${this.wait.toFixed(1)} s${this.hinted ? ' (súgással)' : ''}`);
      if (s.then) s.then(this.ap);
      this.i++;
      if (this.i >= this.steps.length) { setTimeout(() => this.end(true), 3000); this.render(); return; }
      this.prompt();
      this.render();
    } else if (this.ap.phase === s.phase || this.control) {
      if (this.wrongAt !== this.i) { this.wrongAt = this.i; this.grader.fault('ROSSZ HÍVÁS', 3, call.say || call.id); }
      this.say('Nem ezt kell most mondani – gondold át!');
    }
  }
  // the chip light after the climb: MAYDAY to the tower (the instructor says what it is and waits)
  startChip() {
    this.chip = new Incident(this.g, 'chip', { grader: this.grader, who: 'instructor', onChange: () => this.render() }).start();
    this.chipT = 0;
  }
  chipDone(byStudent) {
    if (this.chipClosed) return;
    this.chipClosed = true;
    if (!byStudent) { this.grader.fault('A MAYDAY-T AZ OKTATÓ MONDTA', 10); this.g.radio.say('you', 'TOWER, TEXAN 2-1, MAYDAY, chip light, request immediate landing.'); this.g.radio.say('tower', 'Texan 2-1, roger your mayday, runway 36 is yours.', 1500); }
    this.chip.done = true;
    setTimeout(() => this.say(byStudent ? 'Jó reakció! Óvatosságból leszállunk, de előbb a körön maradunk. ÁTADOM A GÉPET – YOU HAVE CONTROL! Repülj a zöld jelekhez, tartsd a 450 métert.'
      : 'Legközelebb te mondod! Most átadom a gépet – YOU HAVE CONTROL. Repülj a zöld jelekhez, tartsd a 450 métert.'), 1800);
    this.handT = 4.5;
  }
  // you fly: the student's leg of the circuit (crosswind and downwind), the instructor's waypoints as marks
  beginControl() {
    const g = this.g, p = g.player;
    p.pilot = g.pilot; p.autopilot = null;
    g.cam.reset(p); if (g.pilot) { g.pilot.aim = p.forward.clone(); g.pilot.pitch = g.pilot.roll = g.pilot.yaw = null; }
    this.control = { wp: Math.max(1, this.ap.wp), inBox: 0, total: 0 };
    g.hud.message('TE REPÜLSZ! Tartsd a 450 m-t, és repülj a zöld jelekhez', 'good', 5, 'bs');
    this.render();
  }
  endControl(ok) {
    const g = this.g, p = g.player, c = this.control;
    this.control = null; g.guide = null;
    this.grader.add('KÉZI REPÜLÉS A KÖRÖN', 40 * (c.total > 0 ? c.inBox / c.total : 0), 40, `${Math.round(100 * c.inBox / Math.max(1, c.total))}% a sávban`);
    if (!ok) this.grader.fault('AZ OKTATÓ VISSZAVETTE A GÉPET', 15);
    p.pilot = this.ap; p.autopilot = this.ap;
    if (c.wp >= 3 || ok) { this.ap.wp = 3; this.ap.set('base'); if (!p.fm.gearDown) p.toggleGear(); }
    else this.ap.wp = c.wp;
    this.say(ok ? 'I HAVE CONTROL – visszaveszem. Nagyon szép volt! Most leszállunk.' : 'I HAVE CONTROL! Ez veszélyes volt – visszaveszem a gépet.');
    this.render();
    this.prompt();
  }
  controlStep(dt) {
    const g = this.g, p = g.player, c = this.control, f = g.terrain.airfield, pts = this.ap.pattern();
    const tgt = pts[Math.min(c.wp, pts.length - 1)];
    g.guide = { c: V(tgt.x, tgt.y, f.elevation + CONTROL_ALT), label: c.wp >= 2 ? 'HÁTSZÉL VÉGE' : 'FORDULÓPONT' };
    const agl = p.pos.z - f.elevation, to = V(tgt.x - p.pos.x, tgt.y - p.pos.y, 0), d = Math.hypot(to.x, to.y);
    const hdgErr = Math.abs(Math.atan2(to.x, to.y) - Math.atan2(p.forward.x, p.forward.y));
    const err = Math.min(hdgErr, 2 * Math.PI - hdgErr);
    c.total += dt;
    if (Math.abs(agl - CONTROL_ALT) < 60 && err < 25 * DEG) c.inBox += dt;
    c.altErr = agl - CONTROL_ALT;
    if (d < 700) {
      c.wp++;
      if (c.wp === 2) { this.ap.set('downwind'); this.g.sounds.play('splash', 0.3); }
      if (c.wp >= 3) { this.endControl(true); return; }
    }
    // the instructor takes it back only when it gets really dangerous: too low, upside down near the ground, or
    // slow enough to stall (a few seconds of grace after the hand-over)
    const bank = Math.abs(Math.atan2(-p.fm.right.z, p.fm.up.z));
    if (c.total > 3 && (agl < 150 || (bank > 110 * DEG && agl < 350) || p.fm.ias < (p.spec.rotateIas || 60) * 0.95)) this.endControl(false);
  }
  update(dt) {
    const g = this.g;
    if (this.chip && !this.chipClosed) {
      this.chip.update(dt); this.chipT += dt;
      if (this.chipT > 22 && !this.chipHint) { this.chipHint = true; this.say('Segítek: azt mondd, hogy „MAYDAY”. (I gomb)'); }
      if (this.chipT > 45) this.chipDone(false);
    }
    if (this.handT > 0) { this.handT -= dt; if (this.handT <= 0 && ['climb', 'crosswind', 'downwind'].includes(this.ap.phase)) this.beginControl(); }
    if (this.control) { this.controlStep(dt); if (this.panelT === undefined || (this.panelT -= dt) <= 0) { this.panelT = 0.3; this.renderControl(); } }
    // the chip light comes on after the climb-out call
    if (!this.chip && this.step && this.step.call === 'inbound' && ['climb', 'crosswind'].includes(this.ap.phase) && g.player.pos.z - g.terrain.airfield.elevation > 250) this.startChip();
    if (!this.step) return;
    if (this.ap.phase !== this.step.phase) return;
    this.prompt();
    if (this.asked !== this.i) return;          // the instructor has not asked yet
    this.wait += dt;
    if (this.wait > 25 && !this.hinted) {
      this.hinted = true; this.late++;
      const c = CALLS.find((x) => x.id === this.step.call);
      this.g.radio.say('instructor', `Segítek: azt mondd, hogy „${c.say}”. (I gomb)`, 0, false);
    }
    if (this.step.phase === 'hold' && this.wait > 60 && this.step.call === 'ready_takeoff') { this.heard({ id: 'ready_takeoff' }); }
  }
  // time compression: only while the instructor flies a quiet part of the circuit and nothing is asked
  warpBlock() {
    if (this.control) return 'te repülsz – valós időben';
    if (this.chip && !this.chipClosed) return 'vészhelyzet – válaszolj';
    if (this.step && this.asked === this.i) return 'az oktató választ vár';
    if (['hold', 'roll', 'final', 'flare', 'rollout', 'stopped'].includes(this.ap.phase)) return 'felszállás / leszállás – valós időben';
    return '';
  }
  onEvent() {}
  enter() {}
  respawn() { this.end(false); }
  end(done) {
    if (this.ended) return;
    this.ended = true;
    if (this.off) this.off();
    this.panel.hidden = true; this.g.guide = null;
    const p = this.g.player;
    if (p.pilot !== this.g.pilot) p.pilot = this.g.pilot;
    p.autopilot = null; this.g.tutorial = null;
    const score = Math.round(100 * this.made / Math.max(1, this.made + this.late));
    this.onEnd({ done, score, exam: this.grader.result() });
  }
  renderControl() {
    const el = this.panel.querySelector('.tut-status'), c = this.control;
    if (el && c) el.textContent = `TE REPÜLSZ · magasság ${c.altErr >= 0 ? '+' : ''}${Math.round(c.altErr)} m · a sávban ${Math.round(100 * c.inBox / Math.max(1, c.total))}%`;
    const sc = this.panel.querySelector('.tut-score');
    if (sc) sc.textContent = this.grader.line();
  }
  render() {
    const s = this.step, chipOn = this.chip && !this.chipClosed;
    const task = this.control ? 'YOU HAVE CONTROL: tartsd a 450 m-t (±60), és repülj a zöld jelhez. A hátszélben kérj leszállást: INBOUND FOR LANDING.'
      : chipOn ? 'Vészhelyzet! Mondd a toronynak: <b>MAYDAY</b> (I)'
        : s ? `Várj az oktató kérésére (most: ${{ hold: 'a földön', roll: 'nekifutás', climb: 'emelkedés', crosswind: 'keresztszél', downwind: 'hátszél', base: 'bázisforduló', final: 'végső egyenes', flare: 'kilebegtetés', rollout: 'kifutás', stopped: 'megállva' }[this.ap.phase] || this.ap.phase})` : 'Szép munka!';
    this.panel.innerHTML = `<div class="tut-head"><span>Hátsó ülés · ${Math.min(this.i + 1, this.steps.length)} / ${this.steps.length}</span></div>
      <h3>${this.control ? 'Te repülsz – az oktató figyel' : 'Te rádiózol, az oktató repül'}</h3><p>Hallgasd az oktatót, és amikor kéri, szólj a toronynak: <kbd>I</kbd> röviden = lista / beírás, nyomva tartva = mondd ki. Minden választ pontoznak: minél gyorsabban, annál több.</p>
      ${chipOn ? '<div class="tut-task alarm"><b>VÉSZHELYZET</b>CHIP lámpa – fémforgács az olajban</div>' : ''}
      <div class="tut-task ${s ? '' : 'done'}"><b>${s ? 'FELADAT' : 'KÉSZ'}</b>${task}</div>
      <div class="tut-status"></div><div class="tut-score">${this.grader.line()}</div>
      <div class="tut-foot">${this.control ? 'Kabinban az egér a botkormány · V = külső nézet (ott az egér a célkereszt) · Shift / Z = gáz' : '4 = időgyorsítás, amikor az oktató csak repül'}</div>`;
  }
}
