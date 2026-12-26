// Single missions of the war, without a career: pick a kind, a jet, a time of day and how hard it should be, and you are
// in the air on the way there (main menu: "Egyedi küldetés").  It borrows the career's machinery (careermode.js) with a
// war of its own in memory; only the stars are kept (dogfight-single).
import { CareerMode } from './careermode.js';
import { newWar, FRONTS } from './campaign.js';
import { loadGeo, boardOf, optionsFor } from './warboard.js';
import { MISSIONS, starsOf, HEAVY_US, textOf, swarmGoals, cityGoals, isStrike } from './warmissions.js';
import { AIRCRAFT } from './specs.js';
import { DUELS, duelOf } from './duel.js';
import { taskStore } from './challenges.js';
import { COURSES, MEDALS, raceStore } from './airrace.js';
import { fmtTime } from './race.js';

const KEY = 'dogfight-single', $ = (id) => document.getElementById(id), KP = 60;
// key: { name, icon, pic, type (warmissions.js), raid: [who, side, how many], text }
export const KINDS = [
  { key: 'air', name: 'Légi csata', icon: '✈', pic: 'air', type: 'air', text: 'Vadászok egymás ellen a front felett.' },
  { key: 'duel', name: 'Párbaj az ászokkal', icon: '⚔', pic: 'duel', type: 'duel', text: 'Nyolc név szerinti ász, sorban egyre erősebbek. Akit legyőzöl, annak a festése a tiéd.' },
  { key: 'geran', name: 'Drónraj', icon: '🛸', pic: 'geran', type: 'intercept', raid: ['geran', 'ru', 14], text: '14 drón és robotrepülő tart a bázisodra.' },
  { key: 'cruise', name: 'Robotrepülők', icon: '🚀', pic: 'kh101', type: 'intercept', raid: ['kh101', 'ru', 8], text: 'Száz méteren, gyorsan: vágj eléjük!' },
  { key: 'bombers', name: 'Bombázók elfogása', icon: '🚨', pic: 'intercept', type: 'intercept', raid: [null, null, 3], text: 'Állítsd meg őket, mielőtt ledobják a bombáikat.' },
  { key: 'city', name: 'Főváros védelme', icon: '🏙', pic: 'city', type: 'intercept', raid: [null, null, 3], text: 'Budapest, Varsó, Tajpej vagy Tokió felé tartanak: védd meg!' },
  { key: 'drop', name: 'Légideszant', icon: '🪂', pic: 'drop', type: 'intercept', raid: ['il76', 'ru', 4], text: 'Négy szállítógép tele ejtőernyősökkel.' },
  { key: 'awacs', name: 'AWACS-vadászat', icon: '🛰', pic: 'awacs', type: 'awacs', text: 'Lopakodj oda alacsonyan, és vakítsd el őket.' },
  { key: 'guard', name: 'AWACS védelme', icon: '🛰', pic: 'guard', type: 'intercept', raid: ['hunters', null, 5], text: 'Több hullámban jönnek az E–3-asodért: tartsd távol őket!' },
  { key: 'escort', name: 'Bombázók kísérése', icon: '🛡', pic: 'escort', type: 'escort', raid: ['own', 'us', 3], text: 'Hozd célba és haza a mieinket.' },
  { key: 'cas', name: 'Csapattámogatás', icon: '🛡', pic: 'cas', type: 'cas', text: 'Tankcsata helikopterekkel: segíts a mieinknek!' },
  { key: 'army', name: 'Csapás a hadoszlopra', icon: '💥', pic: 'army', type: 'army', text: 'Harckocsik és teherautók az úton.' },
  { key: 'airbase', name: 'Légibázis támadása', icon: '💥', pic: 'airbase', type: 'airbase', text: 'Parkoló bombázók, hangárok, erős légvédelem.' },
  { key: 'sead', name: 'Légvédelem lerombolása', icon: '📡', pic: 'sead', type: 'sead', text: 'HARM rakétával a radarok ellen.' },
  { key: 'scud', name: 'Rakétavadászat', icon: '🚀', pic: 'scud', type: 'scud', raid: ['iskander', null, 4], text: 'Iszkander-indítók készülnek: üsd ki őket, mielőtt lőnek.' },
  { key: 'factory', name: 'Gyárbombázás', icon: '🏭', pic: 'factory', type: 'factory', text: 'Nagy csarnokok mélyen a hátországban.' },
  { key: 'tank', name: 'Légi utántöltés', icon: '⛽', pic: 'tank', type: 'tank', text: 'Csatlakozz a KC–135-ös töltőrúdjára, és tankolj tele.' },
  { key: 'naval', name: 'Tengeri csapás', icon: '⚓', pic: 'naval', type: 'naval', text: 'Hordozóról egy ellenséges kötelék ellen.' },
];
const JETS = ['f16', 'fa18', 'f15', 'f22', 'f35', 'gripen', 'typhoon', 'rafale', 'su35', 'su57', 'mig29', 'j20'], TODS = [['day', '☀ nappal'], ['overcast', '☁ borult'], ['sunset', '🌅 alkony'], ['night', '🌙 éjjel']], HARD = [['könnyű', 0], ['közepes', 2], ['nehéz', 4]];
const CITY = [['budapest', 'Budapest'], ['warsaw', 'Varsó'], ['taipei', 'Tajpej'], ['tokyo', 'Tokió']], WHO = [['bombers', '✈ bombázók'], ['geran', '🛸 drónraj'], ['kh101', '🚀 robotrepülők'], ['mixed', '🔥 mind egyszerre']];
const acePic = (id) => { const p = `war/ace_${id}.jpg`; return (window.DOGFIGHT_ASSETS && window.DOGFIGHT_ASSETS[p]) || `assets/${p}`; };
const pic = (t) => { const p = `war/m_${t}.jpg`; return (window.DOGFIGHT_ASSETS && window.DOGFIGHT_ASSETS[p]) || `assets/${p}`; };

export class SingleMissions extends CareerMode {
  constructor(launch, o = {}) { super(launch); this.research = o.research; this.onClose = o.onClose; }
  // nothing of the real career is read or written
  load() { this.s = null; this.roster = null; this.war = null; this.pickd = { jet: 'f16', tod: 'day', hard: 2, ground: false }; try { const d = JSON.parse(localStorage.getItem(KEY) || '{}'); this.best = d.stars || {}; this.aces = d.aces || {}; Object.assign(this.pickd, d.pick || {}); } catch (e) { this.best = {}; this.aces = {}; } }
  save() {}
  keep() { try { localStorage.setItem(KEY, JSON.stringify({ stars: this.best, pick: this.pickd, aces: this.aces })); } catch (e) { /* private mode */ } }
  open() { $('menu').hidden = true; const q = $('quick'); if (q) q.hidden = true; this.list(); }
  render() { this.list(); }
  warRoom() { this.list(); }
  // the aces in order: the next one opens when the one before is beaten
  aceOpen(i) { return i === 0 || (this.aces[DUELS[i - 1].id] || 0) > 0; }
  aceTiles(id) { const hex = (n) => `#${n.toString(16).padStart(6, '0')}`; return `<h3>Ellenfél <small>${DUELS.filter((d) => this.aces[d.id]).length} / ${DUELS.length} legyőzve</small></h3><div class="sm-aces">${DUELS.map((d, i) => { const P = d.ace.paint, open = this.aceOpen(i); return `<button type="button" data-a="${d.id}" class="${d.id === id ? 'on' : ''}${open ? '' : ' lock'}"${open ? '' : ' disabled'}><img src="${acePic(d.id)}" alt="" onerror="this.remove()"><b>${open ? '' : '🔒 '}${d.ace.name}</b><small>${AIRCRAFT[d.jet].short || AIRCRAFT[d.jet].name} · ${d.at[2]}</small>${this.row(this.aces[d.id] || 0)}</button>`; }).join('')}</div>`; }
  row(n) { return `<span class="st-stars">${[1, 2, 3].map((i) => `<i class="${i <= n ? 'on' : ''}">★</i>`).join('')}</span>`; }
  // ------------------------------------------------------------------ the list, and one mission's card
  list() {
    this.kind = null; const sum = KINDS.reduce((n, k) => n + (this.best[k.key] || 0), 0);
    this.frame(`<h1>Egyedi küldetés</h1><p class="hint">A 3. világháború küldetései karrier nélkül: válassz egyet, és pár másodperc múlva a levegőben vagy. Összesen ${sum} / ${KINDS.length * 3} ★ · minden új csillag ${KP} KP.</p>
      <button type="button" class="sm-front" id="sm-front"><img src="${pic('drop')}" alt=""><b>🛡 Frontcsata</b><small>Tíz támadás egymás után a bázisod ellen: drónraj, bombázók, ejtőernyősök, ászok. Haverokkal is megy: nyiss szobát, és indítsd ott!</small></button>
      <button type="button" class="sm-front" id="sm-race"><img src="${pic('race')}" alt=""><b>🏁 Légiverseny</b><small>Kapuk között a Dunán, a pesti hidak alatt, három ász ellen. Budapest, London, Párizs és New York: ${COURSES.filter((c) => (raceStore()[c.id] || {}).medal === 0).length} / ${COURSES.length} arany. Haverokkal is megy.</small></button>
      <div class="sm-grid">${KINDS.map((k, i) => `<button type="button" data-k="${i}"><img src="${pic(k.pic)}" alt="" onerror="this.remove()"><b>${k.icon} ${k.name}</b><small>${k.text}</small>${this.row(this.best[k.key] || 0)}</button>`).join('')}</div>`, 'Egyedi küldetés');
    $('sm-front').onclick = () => { this.root.hidden = true; if (this.onFront) this.onFront(); };
    $('sm-race').onclick = () => this.races();
    for (const x of this.root.querySelectorAll('[data-k]')) x.onclick = () => this.card(KINDS[Number(x.dataset.k)]);
  }
  // the air races (airrace.js): the four courses with your best time and medal, the jet, the time of day
  races() {
    this.kind = null; const P = this.pickd, S = raceStore(), id = P.race || 'budapest', C = COURSES.find((c) => c.id === id) || COURSES[0], chip = (a, v, t, on) => `<button type="button" data-${a}="${v}" class="${on ? 'on' : ''}">${t}</button>`, easy = $('assist'), jet = JETS.includes(P.jet) ? P.jet : 'f16';
    this.frame(`<div class="sm-card"><div class="sm-hero"><img src="${pic('race')}" alt=""><h1>🏁 Légiverseny</h1></div><p>Oda-vissza a folyó felett: repülj a pilonok között, kerüld meg a szlalomoszlopot a jelölt oldalon, és bújj át a hidak alatt. Három ász versenyez veled, mindegyik egy érem idejével.</p>
      <ul class="sm-goals"><li>⏱ Pilont érsz vagy kapu mellett mész el: +3 s</li><li>🌉 Átbújsz egy híd alatt: −2 s</li><li>👻 A legjobb köröd szellemgépként veled repül</li></ul>
      <div class="sm-race">${COURSES.map((c) => { const s = S[c.id] || {}; return `<button type="button" data-r="${c.id}" class="${c.id === C.id ? 'on' : ''}"><img src="${pic(`race_${c.id}`)}" alt="" onerror="this.remove()"><b>${c.name}</b><i>${s.medal >= 0 ? MEDALS[s.medal][1] : ''}</i><small>${c.cup}</small><span>${s.best ? `legjobb: ${fmtTime(s.best)}` : 'még nem repültél'}</span></button>`; }).join('')}</div><p class="hint">${C.text}</p>
      <h3>Gép</h3><div class="sm-chips">${JETS.map((j) => chip('j', j, AIRCRAFT[j].short || AIRCRAFT[j].name, j === jet)).join('')}</div>
      <div class="sm-two"><div><h3>Napszak</h3><div class="sm-chips">${TODS.map(([v, t]) => chip('t', v, t, v === P.tod)).join('')}</div></div><div><h3>Irányítás</h3><div class="sm-chips">${chip('e', 1, 'könnyű: a pályán tart', easy.checked)}${chip('e', 0, 'magam repülök', !easy.checked)}</div></div></div>
      <div class="buttons sm-foot"><button type="button" class="primary" id="sm-go">▶ Rajt</button><button type="button" id="sm-back">◀ Másik küldetés</button></div></div>`, 'Légiverseny');
    const on = (a, f) => { for (const x of this.root.querySelectorAll(`[data-${a}]`)) x.onclick = () => { f(x.dataset[a]); this.keep(); const y = this.root.scrollTop; this.races(); this.root.scrollTop = y; }; };
    on('r', (v) => { P.race = v; }); on('j', (v) => { P.jet = v; }); on('t', (v) => { P.tod = v; }); on('e', (v) => { if (easy.checked !== (v === '1')) easy.click(); });
    $('sm-back').onclick = () => this.list(); $('sm-go').onclick = () => { this.keep(); this.root.hidden = true; if (this.onRace) this.onRace(C.id, P.tod, jet); };
  }
  card(k) {
    this.kind = k; const P = this.pickd, strike = isStrike(k.type), heavy = strike && !['naval', 'cas', 'scud'].includes(k.type) ? Object.keys(HEAVY_US) : [], jets = k.type === 'naval' ? ['fa18', 'f35'] : JETS;
    if (!jets.includes(P.jet) && !heavy.includes(P.jet)) P.jet = k.type === 'naval' ? 'fa18' : 'f16';
    const duel = k.key === 'duel'; if (duel && !(P.ace && this.aceOpen(DUELS.findIndex((d) => d.id === P.ace)))) { const i = DUELS.findIndex((d) => !this.aces[d.id]); P.ace = DUELS[i < 0 ? DUELS.length - 1 : i].id; }
    const M = k.key === 'city' ? { goals: cityGoals(this.pickd.who === 'bombers' || this.pickd.who === 'mixed' ? 'tu95' : this.pickd.who || 'tu95') } : k.raid && k.raid[0] && k.type === 'intercept' ? { goals: swarmGoals(k.raid[0]) } : MISSIONS[k.type], chip = (a, v, t, on) => `<button type="button" data-${a}="${v}" class="${on ? 'on' : ''}">${t}</button>`, big = !!HEAVY_US[P.jet];
    this.frame(`<div class="sm-card"><div class="sm-hero"><img src="${pic(k.pic)}" alt=""><h1>${k.icon} ${k.name}</h1></div><p>${k.text}</p>
      <ul class="sm-goals">${M.goals.map((g, i) => `<li class="${i < ((duel ? this.aces[P.ace] : this.best[k.key]) || 0) ? 'got' : ''}">★ ${g}</li>`).join('')}</ul>${duel ? this.aceTiles(P.ace) + `<p class="hint"><b>${duelOf(P.ace).ace.name}</b> (${duelOf(P.ace).pilot}, ${duelOf(P.ace).wins} légi győzelem): ${duelOf(P.ace).who}.<br><b>${duelOf(P.ace).move}:</b> ${duelOf(P.ace).known}. <b>Ellenszere:</b> ${duelOf(P.ace).tip}.</p>` : ''}
      ${k.key === 'city' ? `<div class="sm-two"><div><h3>Főváros</h3><div class="sm-chips">${CITY.map(([v, t]) => chip('c', v, t, v === (P.city || 'budapest'))).join('')}</div></div><div><h3>Támadók</h3><div class="sm-chips">${WHO.map(([v, t]) => chip('w', v, t, v === (P.who || 'bombers'))).join('')}</div></div></div>` : ''}
      <h3>Gép</h3><div class="sm-chips">${jets.map((j) => chip('j', j, AIRCRAFT[j].short || AIRCRAFT[j].name, j === P.jet)).join('')}</div>
      ${heavy.length ? `<h3>Vagy bombázó</h3><div class="sm-chips">${heavy.map((j) => chip('j', j, AIRCRAFT[j].name, j === P.jet)).join('')}</div>${big ? `<p class="hint">${HEAVY_US[P.jet]}</p>` : ''}` : ''}
      <div class="sm-two"><div><h3>Nehézség</h3><div class="sm-chips">${HARD.map(([t, v]) => chip('h', v, t, v === P.hard)).join('')}</div></div><div${duel ? ' hidden' : ''}><h3>Napszak</h3><div class="sm-chips">${TODS.map(([v, t]) => chip('t', v, t, v === P.tod)).join('')}</div></div></div>
      <div class="sm-chips"${duel ? ' hidden' : ''}>${chip('g', 0, 'a levegőben indulok', !P.ground)}${chip('g', 1, k.type === 'naval' ? 'katapulttal' : 'felszállással', P.ground)}</div>
      <div class="buttons sm-foot"><button type="button" class="primary" id="sm-go">▶ Indulás</button><button type="button" id="sm-back">◀ Másik küldetés</button></div></div>`, 'Egyedi küldetés');
    const on = (a, f) => { for (const x of this.root.querySelectorAll(`[data-${a}]`)) x.onclick = () => { f(x.dataset[a]); this.keep(); const y = this.root.scrollTop; this.card(k); this.root.scrollTop = y; }; };
    on('j', (v) => { P.jet = v; }); on('h', (v) => { P.hard = Number(v); }); on('t', (v) => { P.tod = v; }); on('a', (v) => { P.ace = v; }); on('c', (v) => { P.city = v; }); on('w', (v) => { P.who = v; }); on('g', (v) => { P.ground = v === '1'; });
    $('sm-back').onclick = () => this.list(); $('sm-go').onclick = () => this.start(k);
  }
  // ------------------------------------------------------------------ a war for one sortie
  async start(k) {
    const go = $('sm-go'); if (go) { go.disabled = true; go.textContent = 'Eligazítás…'; }
    try { await loadGeo(); } catch (e) { if (go) { go.disabled = false; go.textContent = '▶ Indulás'; } const q = document.createElement('p'); q.className = 'hint'; q.textContent = 'Nem sikerült betölteni a térkép adatait.'; this.root.querySelector('.card').appendChild(q); return; }
    const P = this.pickd, real = window.dogfightCareerMode && window.dogfightCareerMode.s, navy = k.type === 'naval';
    this.s = { name: (real && real.name) || 'Pilóta', callsign: (real && real.callsign) || 'VIPER', nation: 'us', branch: navy ? 'navy' : 'af', jet: navy ? 'fa18' : 'f16', rank: P.hard, sorties: 0, kills: 0, awards: [], alive: true, qra: 0, radio: [], lessons: ['radio1', 'radio2', 'radio3', 'radio4', 'radio5', 'radio6', 'radio7'], stage: 'ww3', logbook: [{}], fullSorties: 1, wings: true, portrait: (real && real.portrait) || 0 };
    this.war = newWar('us', Math.floor(Math.random() * 1e9)); this.war.started = true; this.war.day = 1; this.roster = null; const b = boardOf(this.war); this.ensureRoster();
    const o = this.option(k, b); if (!o) { this.list(); return; }
    this.kind = k; this.keep();
    this.flyWar(o, { quick: true, tod: P.tod, jet: P.jet, ground: P.ground && k.type !== 'duel' });
  }
  option(k, b) {
    const R = (L) => L[Math.floor(Math.random() * L.length)], me = 'us', foes = b.units.filter((u) => u.side === 'ru' || u.side === 'cn');
    if (k.type === 'air') { const f = R(['poland', 'baltic', 'arctic', 'blacksea', 'taiwan', 'scs']); return { type: 'air', front: f, foe: f === 'taiwan' || f === 'scs' ? 'cn' : 'ru' }; }
    if (k.type === 'duel') { const D = duelOf(this.pickd.ace); return { type: 'duel', ace: D.id, front: D.jet === 'j20' ? 'taiwan' : 'poland', foe: D.jet === 'j20' ? 'cn' : 'ru' }; }
    if (k.type === 'tank') return { type: 'tank', front: R(['poland', 'atlantic', 'japan', 'arctic']), foe: 'ru' };
    if (k.raid) {
      const own = k.type === 'escort', town = k.key === 'city' ? b.units.find((u) => u.city === (this.pickd.city || 'budapest')) : null, who = town && this.pickd.who && this.pickd.who !== 'bombers' ? (this.pickd.who === 'mixed' ? 'geran' : this.pickd.who) : null, side = town ? { taipei: 'cn', tokyo: R(['ru', 'cn']) }[town.city] || 'ru' : own ? me : k.raid[1] || R(['ru', 'cn']), t = town || R(b.units.filter((u) => u.kind === (k.key === 'guard' ? 'awacs' : 'airbase') && u.front && (own ? u.side === 'ru' : u.side === me && ((FRONTS.find((f) => f.id === u.front) || {}).sides || []).includes(side))));
      if (!t) return null; const from = b.units.filter((u) => u.kind === 'airbase' && u.side === side).sort((x, y) => Math.hypot(x.lon - t.lon, x.lat - t.lat) - Math.hypot(y.lon - t.lon, y.lat - t.lat))[0];
      const type = who ? (side === 'cn' ? 'cj20' : who) : own ? R(['b52', 'b1b', 'b2']) : k.raid[0] ? (side === 'cn' ? { geran: 'cj20', kh101: 'cj20', il76: 'y20', hunters: 'hunters', iskander: 'df17' }[k.raid[0]] : k.raid[0]) : side === 'cn' ? R(['h6', 'h20']) : R(['tu95', 'tu22m', 'tu160']);
      b.raids = [{ id: 9001, side, type, n: who === 'geran' && side === 'ru' ? 14 : who ? 8 : k.raid[2], from: { lon: from.lon, lat: from.lat, name: from.name }, to: { lon: t.lon, lat: t.lat }, target: t.id, tside: t.side, tname: t.name, front: t.front, eta: 1, total: 2, day: this.war.day, held: own }];
      return { type: k.type, raid: 9001, front: t.front, foe: own ? t.side : side };
    }
    const L = foes.flatMap((u) => optionsFor(this.war, u)).filter((x) => x.type === k.type); if (L.length) return R(L);
    // no company of ours stands near one of theirs: a battalion of theirs that comes at us
    if (k.type === 'cas') { const u = R(foes.filter((x) => x.kind === 'army')); return u ? { type: 'cas', unit: u.id, front: u.front, foe: u.side } : null; }
    return null;
  }
  missionOf(ord, o, x = {}) {
    const m = super.missionOf(ord, o, x); m.single = true; m.twist = null; m.rtbIncident = null; m.weather = null; if (m.raid && m.raid.city && this.pickd.who === 'mixed') m.raid.mixed = true;
    if (!x.ground && !m.heavy) { m.airborne = true; m.airDist = o.type === 'awacs' ? 37000 : m.kind === 'tank' ? 16000 : m.raid && m.raid.type === 'hunters' ? 12000 : m.kind === 'raid' || m.kind === 'hunt' ? 24000 : 27000; m.airAlt = o.type === 'awacs' ? 700 : m.kind === 'tank' ? 5600 : m.raid && m.raid.type === 'hunters' ? 7000 : o.type === 'cas' || o.type === 'army' ? 3200 : m.raid && textOf(this.war, o).icon === '🛸' ? 1600 : 4200; }
    return m;
  }
  handleFate() {} saveLog() {}
  afterWarMission(m, foe, r) {
    const k = this.kind, W = m.war || {}, st = starsOf(W.type || 'air', r), ace = r.duel ? r.duel.id : null, was = ace ? this.aces[ace] || 0 : this.best[k.key] || 0, up = Math.max(0, st.n - was), kp = up * KP; void foe;
    let prize = ''; if (ace && up) { this.aces[ace] = st.n; const n = DUELS.filter((d) => this.aces[d.id]).length; this.best.duel = n >= DUELS.length ? 3 : n >= 5 ? 2 : n >= 2 ? 1 : 0; this.keep(); if (this.research) this.research.add(kp); if (taskStore().grant(`ace:${ace}`)) prize = `<div class="sm-won"><img src="${acePic(ace)}" alt=""><p><b>🎁 ${r.duel.name} festése és emblémája mostantól a tiéd</b><br>(hangár → festés)</p></div>`; }
    if (up && !ace) { this.best[k.key] = st.n; this.keep(); if (this.research) this.research.add(kp); }
    this.stopFlight(); $('menu').hidden = true;
    const goals = r.city ? cityGoals(m.raid.type) : m.raid && k.raid && k.raid[0] && k.type === 'intercept' ? swarmGoals(m.raid.type) : MISSIONS[k.type].goals, fate = r.status === 'ejected' ? 'Katapultáltál, a mentők kihoztak.' : r.status === 'shot_down' ? 'Lelőttek.' : '', more = r.tank !== undefined ? `Üzemanyag: ${r.tank}% · felvettél ${r.took} kg-ot · leválás: ${r.breaks}.` : r.guard !== undefined ? `Az E–3 állapota: ${Math.round(r.guard * 100)}%.` : r.dronesDown ? `${r.dronesDown} támadót lőttetek le (te: ${r.dronesMine || 0}), ${r.bombersThrough || 0} jutott át.` : r.targets ? `Megsemmisített célok: ${r.destroyed} / ${r.targets}.` : r.bombers ? `${r.bombersThrough || 0} / ${r.bombers} jutott át.` : '', town = r.city && r.city.health !== undefined ? ` ${r.city.name} épsége: ${r.city.health}%${r.city.homes ? `, ${r.city.homes} háztömb romba dőlt` : ''}.` : '';
    this.frame(`<h1>${k.name}: ${r.won ? 'SIKER' : 'nem sikerült'}</h1><div class="st-big">${this.row(st.n)}</div>
      <ul class="sm-goals">${goals.map((g, i) => `<li class="${st.ok[i] ? 'got' : ''}">${st.ok[i] ? '✔' : '✖'} ${g}</li>`).join('')}</ul><p>${fate} ${more}${town}</p>${prize}
      <div class="stats"><div class="stat"><b>${r.kills || 0}</b><span>légi győzelem</span></div><div class="stat"><b>${(r.blueLost || []).length}</b><span>saját veszteség</span></div><div class="stat"><b>${kp ? `+${kp}` : '0'}</b><span>KP</span></div></div>
      <div class="buttons"><button type="button" class="primary" id="sm-again">↻ Újra</button><button type="button" id="sm-list">Másik küldetés</button></div>`, 'Egyedi küldetés · jelentés');
    if (st.n === 3 && r.photo) this.showPaper(m, { ...r }, { quiet: true, rank: this.pickd.hard }).catch((e) => console.warn('paper', e));
    const home = async (then) => { this.root.hidden = true; if (window.dogfightLobby) await window.dogfightLobby(); $('menu').hidden = true; const q = $('quick'); if (q) q.hidden = true; then(); };
    $('sm-again').onclick = () => home(() => { this.root.hidden = false; this.card(k); }); $('sm-list').onclick = () => home(() => { this.root.hidden = false; this.list(); });
  }
}
