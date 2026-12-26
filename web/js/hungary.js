// The war as a Hungarian pilot: the Gripens of Kecskemét, Europe and the USA on one side (NATO), Russia on the other.  The
// same machinery as the career (careermode.js) from the first day of the war on, with a save of its own - the American
// career stays as it is.
import { CareerMode } from './careermode.js';
import { newWar } from './campaign.js';
import { boardOf, pickOrder } from './warboard.js';
import { makeRoster, portraitUrl, HELMETS } from './roster.js';

const K = { s: 'dogfight-hu-career', r: 'dogfight-hu-roster', w: 'dogfight-hu-war' }, $ = (id) => document.getElementById(id);
const pic = (n) => { const p = `war/${n}.jpg`; return (window.DOGFIGHT_ASSETS && window.DOGFIGHT_ASSETS[p]) || `assets/${p}`; };
// the decorations under their Hungarian names
const MEDALS = { 'Silver Star': 'Magyar Becsület Rend', 'Medal of Honor': 'Hősi Becsület Rend', 'Distinguished Flying Cross': 'Repülő Érdemkereszt', 'Purple Heart': 'Sebesülési Érem', 'POW Medal': 'Hadifogoly-emlékérem' };
// the jet of the base: grey, the red-white-green triangle on the fin (paint.js)
export const HU_PAINT = { on: true, base: 0x8b9399, pattern: 'none', finish: 'matte', num: '', code: '', emblem: 'hu', dc: 0x2f3a42 };

export class HungarianWar extends CareerMode {
  constructor(launch) { super(launch); this.s = this.s || null; }
  load() {
    const get = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
    this.s = get(K.s); this.roster = get(K.r); this.war = get(K.w);
  }
  save() { try { localStorage.setItem(K.s, JSON.stringify(this.s)); if (this.roster) localStorage.setItem(K.r, JSON.stringify(this.roster)); if (this.war) localStorage.setItem(K.w, JSON.stringify(this.war)); } catch (e) { /* private mode */ } }
  freshWar() {
    const w = newWar('eu', Math.floor(Math.random() * 1e9));
    // NATO: Europe and America fight side by side; the war is won when Russia gives up; China is not our war
    w.trust['eu-us'] = 78; w.allied['eu-us'] = true; w.war['eu-us'] = false; w.war['cn-eu'] = false; w.trust['cn-eu'] = -5; w.goal = 'ru'; w.home = 'hungary'; w.guard = ['hungary', 'poland', 'blacksea']; w.started = true;
    // Russia throws everything at us: it is stubborn, and in the Carpathians stronger than we are
    w.mod = { grit: { ru: 0.42, eu: 1.5 }, might: { ru: 1.2 }, home: { ru: 1.6 } };
    const b = boardOf(w), put = (side, kind, name, lon, lat, hp) => b.units.push({ id: b.nextId++, side, kind, name, lon, lat, hp, front: 'hungary', home: { lon, lat }, st: 'hold' });
    put('eu', 'army', '5. Bocskai István lövészdandár', 21.75, 47.45, 85); put('ru', 'army', '41. gárda-hadsereg', 24.15, 48.1, 90);
    pickOrder(w); return w;
  }
  // Kecskemét is our home: when it falls, it is over
  passDays(n) {
    super.passDays(n); this.homeLost(); const w = this.war, b = w.board, u = b && b.units.find((x) => x.name === 'Kecskemét'); if (w.over || !u) return;
    // how near they are: a warning now and then
    const L = b.units.filter((x) => x.side === 'ru' && x.kind === 'army' && x.front === 'hungary').map((x) => ({ x, km: Math.hypot((x.lon - u.lon) * 0.68, x.lat - u.lat) * 111 })).sort((p, q) => p.km - q.km)[0];
    if (L && L.km < 170 && w.day - (w.warned || -9) > 5) { w.warned = w.day; b.news.unshift({ day: w.day, kind: 'offensive', text: `VESZÉLYBEN KECSKEMÉT: az oroszok ${Math.round(L.km / 5) * 5} km-re vannak!`, lon: L.x.lon, lat: L.x.lat, side: 'ru' }); this.save(); }
  }
  endText(won) { return won ? 'Oroszország letette a fegyvert. A Kárpátok ormain újra béke van, a kecskeméti Gripenek hazatértek.' : this.war.board && (this.war.board.units.find((x) => x.name === 'Kecskemét') || {}).side !== 'eu' ? 'Elesett Kecskemét, a hazai bázisunk. Magyarország letette a fegyvert.' : 'Európa nem bírta tovább, és letette a fegyvert.'; }
  homeLost() {
    const w = this.war, u = w && w.board && w.board.units.find((x) => x.name === 'Kecskemét'); if (!w || w.over || !u || u.side === 'eu') return;
    w.over = { day: w.day, winners: ['ru'], player: false }; w.log.unshift({ day: w.day, text: 'ELESETT KECSKEMÉT – Magyarország letette a fegyvert' }); this.s.alert = null; this.save();
  }
  medalName(n) { return MEDALS[n] || n.replace(/^Air Medal/, 'Szolgálati Jel'); }
  homePlace() { return { lat: 46.917, lon: 19.75, name: 'Kecskemét – 59. Szentgyörgyi Dezső Repülőbázis' }; }
  get jetSkins() { return { gripen: HU_PAINT }; }
  ensureRoster() { if (!this.roster) this.roster = makeRoster('eu', 240, Math.floor(Math.random() * 1e6)); this.save(); }
  // the squadron: Hungarians on your wing first
  autoFlight(role, n = 1) {
    const L = (this.roster || []).filter((p) => p.status === 'ready' && p.nation === 'hu').sort(() => Math.random() - 0.5); if (L.length < n) return super.autoFlight(role, n);
    if (role === 'wing') return { leadId: L.sort((a, b) => b.rank - a.rank)[0].id, wingIds: [] };
    return { leadId: null, wingIds: L.slice(0, n).map((p) => p.id) };
  }
  reset() { this.s = this.war = this.roster = null; if (this.map) { this.map.close(); this.map = null; } for (const k of Object.values(K)) localStorage.removeItem(k); }
  enlist() {
    const face = (i) => `<label class="cr-face"><input type="radio" name="cr-face" value="${i}" ${i === 0 ? 'checked' : ''}><img src="${portraitUrl({ nation: 'hu', portrait: i })}" alt=""><b>${HELMETS[i][0]}</b><small>${HELMETS[i][1]}</small></label>`, real = window.dogfightCareerMode && window.dogfightCareerMode.s;
    this.frame(`<div class="we-hero hu-hero"><img src="${pic('hu_gripen')}" alt=""><div><h1><i class="hu-flag"></i> Magyar pilóta a háborúban</h1></div></div><div><div>
      <p>„Hajnali négykor az orosz csapatok átlépték a Kárpátokat. Kecskemét riadókészültségben: tizennégy Gripen védi az ország egét.
      Nem vagyunk egyedül – Európa és Amerika velünk harcol. De az első vonalban mi állunk.”</p>
      <p class="hint">Kiképzés nélkül, rögtön a hadi táblán kezdesz, JAS–39 Gripennel. A háborút Oroszország ellen vívod, a NATO oldalán – ha Kecskemét elesik, vége. Az amerikai karriered ettől független, megmarad.</p>
      <div class="opts"><div class="row"><label class="label" for="cr-name">Neved</label><input id="cr-name" type="text" value="${real && real.name ? String(real.name).replace(/["<>&]/g, '') : 'Kovács Bence'}"></div>
      <div class="row"><label class="label" for="cr-cs">Hívójeled</label><input id="cr-cs" type="text" value="Puma" maxlength="12"></div>
      <div class="row"><span class="label">Sisak</span><div class="cr-faces">${[0, 1, 2, 3].map(face).join('')}</div></div>
      <div class="row"><span class="label">Halál</span><label class="hint"><input type="checkbox" id="cr-perma"> <b>Valódi halál</b>: ha lelőnek és nem katapultálsz (Ctrl+E kétszer), a pályád véget ér.</label></div></div>
      <div class="buttons"><button type="button" class="primary" id="cr-sign">Szolgálatra jelentkezem ▶</button></div></div></div>`, 'Magyar Honvédség · 2027');
    $('cr-sign').onclick = () => {
      this.s = { stage: 'ww3', name: $('cr-name').value.trim() || 'Pilóta', callsign: ($('cr-cs').value.trim() || 'Puma').toUpperCase(), permadeath: $('cr-perma').checked, nation: 'hu', branch: 'af', jet: 'gripen', portrait: Number(document.querySelector('input[name=cr-face]:checked').value),
        lessons: ['radio1', 'radio2', 'radio3', 'radio4', 'radio5', 'radio6', 'radio7'], rank: 0, wings: true, fullSorties: 1, sorties: 0, kills: 0, awards: [], alive: true, qra: 0, radio: [], logbook: [{ n: 0, title: 'Szolgálatba léptem Kecskeméten', won: true, kills: 0, status: 'ok', text: '' }] };
      this.war = this.freshWar(); this.roster = null; this.ensureRoster(); this.save(); this.warRoom();
    };
  }
  memorial() { super.memorial(); const b = $('cr-new'); if (b) b.onclick = () => { this.reset(); this.render(); }; }
}
