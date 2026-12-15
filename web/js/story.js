// Story mode: eight missions of one short war, one after the other.  Each chapter has a briefing (a few lines of
// story, the orders, and the main menu's film plays behind it as the cut scene), the flight itself (a Mission of
// mission.js: the flight lead or your wingman, the radio, the enemy), and a debrief with one to three stars:
//   1 star  the mission is won
//   2 stars won, and you and your jet came home (no ejection, not shot down)
//   3 stars won, came home, and none of your flight was lost
// The next chapter opens with the first star.  Stars and the first-time KP reward are saved (localStorage).
import { DEG } from './util.js';
import { Mission } from './mission.js';

const KEY = 'dogfight-story';
const $ = (id) => document.getElementById(id);
const KP = [0, 20, 40, 70];                      // the KP for the best result of a chapter (paid once per extra star)
const TOTAL = (id) => `story-${id}`;

// the Red Ace of chapter 7 (aces.js): his own paint, a tougher jet, the best pilot, and the voice on the radio
const RED_ACE = { id: 'redace', name: 'Vörös Ász', en: 'Red Ace', hello: 'This is the Red Ace. Who wants to die today?', paint: { base: 0x8f1410, pattern: 'flame', pc: 0x121212 } };
// the story is made up: the "Keleti Szövetség" (Eastern Alliance) attacks the Baltic allies
export const CHAPTERS = [
  { id: 1, title: 'Első szárnyak', scene: 'takeoff', kind: 'bfm', role: 'wing', jet: 'f16', tod: 'day', bearing: 80, skill: 'normal', minutes: 8,
    red: [{ type: 'f16', n: 1, power: 'ru' }], wingman: false,
    story: 'A hadgyakorlat utolsó napja. A századparancsnok személyesen vezet: „Kadét, ma nem céltáblát lősz, hanem egy valódi ellenféllel játszunk. Ágyú és hőkeresős rakéta, semmi más.”',
    orders: 'Győzd le a gyakorló ellenfelet. A vezéred a szárnyadon repül.', brief: 'Viper, fight is on. Guns and heaters only. Show me what you got.' },
  { id: 2, title: 'Határsértő', scene: 'pass', kind: 'intercept', role: 'wing', jet: 'f16', tod: 'day', bearing: 20, skill: 'normal', minutes: 10,
    red: [{ type: 'mig29', n: 1, power: 'ru' }], scenario: 'ident',
    story: 'Hajnal a keleti határon. A radar ismeretlen gépet mutat a tengerparti légtér felett. Még béke van: nem lőhetsz, amíg ő nem lő először.',
    orders: 'Azonosítsd az idegen gépet (maradj 600 m alatt mellette 8 másodpercig), és kísérd ki a légtérből. Fegyver tilos!' },
  { id: 3, title: 'Háború első napja', scene: 'missile', kind: 'sweep', role: 'wing', jet: 'f16', tod: 'day', bearing: 60, skill: 'normal', minutes: 10,
    red: [{ type: 'mig29', n: 2, power: 'ru' }, { type: 'su35', n: 1, power: 'ru' }],
    story: 'A Keleti Szövetség átlépte a határt, a békének vége. A szövetséges légierő minden gépe levegőben van, és te is köztük.',
    orders: 'Tisztítsd meg az eget: az összes ellenséges gépet le kell lőni.' },
  { id: 4, title: 'A konvoj', scene: 'flares', kind: 'cap', role: 'lead', jet: 'fa18', tod: 'overcast', bearing: 100, skill: 'normal', minutes: 6, twist: 'bombers',
    red: [{ type: 'su35', n: 3, power: 'ru' }, { type: 'mig29', n: 2, power: 'ru' }],
    story: 'Mentőkonvoj indul a kikötőből. Ha a bombázók átjutnak, nem lesz mit megvédeni. Mától te vezeted a párost: a kísérőd követi a parancsaidat.',
    orders: 'Tartsd a légteret 6 percig. Aki átjön, azt le kell lőni.' },
  { id: 5, title: 'Éjszakai járőr', scene: 'catapult', kind: 'sweep', role: 'lead', jet: 'f15', tod: 'night', bearing: 130, skill: 'hard', minutes: 10,
    red: [{ type: 'su35', n: 3, power: 'ru' }, { type: 'mig31', n: 1, power: 'ru' }],
    story: 'Éjszaka jön a támadás: a MiG-31-esek nagy magasságból, nagy távolságból lőnek. A radarod az egyetlen szemed.',
    orders: 'Vedd fel a harcot a radarral. A MiG-31 a legveszélyesebb: előbb őt.' },
  { id: 6, title: 'Napnyugta', scene: 'pass', kind: 'cap', role: 'lead', jet: 'f35', tod: 'sunset', bearing: 40, skill: 'hard', minutes: 8, twist: 'csar',
    red: [{ type: 'su35', n: 4, power: 'ru' }, { type: 'su57', n: 1, power: 'ru' }],
    story: 'Az ellenség tartalékot dob be: ötödik generációs Szu-57-es is van köztük. A napnyugta fénye elvakít, a harc pedig nem szünetel.',
    orders: 'Tartsd a légteret 8 percig. A Szu-57 nehezen észrevehető, figyeld a radart.' },
  { id: 7, title: 'Vörös Ász', scene: 'guns', kind: 'sweep', role: 'lead', jet: 'f22', tod: 'day', bearing: 70, skill: 'ace', minutes: 12,
    red: [{ type: 'su57', n: 1, power: 'ru', ace: RED_ACE }, { type: 'su57', n: 1, power: 'ru' }, { type: 'j20', n: 1, power: 'cn' }, { type: 'su35', n: 2, power: 'ru' }],
    story: 'Az ellenség legjobb pilótái jönnek. A rádióban csak egy hangot hallani: „Itt a Vörös Ász. Ki akar ma meghalni?”',
    orders: 'Győzd le az ász századát. Ez a legnehezebb eddig.' },
  { id: 8, title: 'Végső csapás', scene: 'missile', kind: 'sweep', role: 'lead', jet: 'f22', tod: 'overcast', bearing: 110, skill: 'ace', minutes: 14,
    red: [{ type: 'su57', n: 3, power: 'ru' }, { type: 'j20', n: 2, power: 'cn' }, { type: 'su35', n: 3, power: 'ru' }, { type: 'mig31', n: 1, power: 'ru' }],
    story: 'Az utolsó nagy légicsata. Ha ma megtöröd az ellenség légierejét, vége a háborúnak.',
    orders: 'Minden ellenséges gépet le kell lőni. Sok sikert, vezér!' },
];

// (a flight mate shot down but rescued while you covered him counts as come home)
export const starsOf = (r) => (!r || !r.won ? 0 : r.status !== 'ok' ? 1 : (r.blueLost || []).length - (r.csar === 'rescued' ? 1 : 0) > 0 ? 2 : 3);

export class Story {
  // launch: (opts, place) -> Promise<game> (game.js); research: the KP store; onClose: back to the main menu
  constructor({ launch, research, onClose }) {
    this.launch = launch; this.research = research; this.onClose = onClose;
    this.root = $('story-screen');
    this.load();
  }
  load() {
    try { this.s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { this.s = null; }
    if (!this.s || typeof this.s.stars !== 'object') this.s = { stars: {}, paid: {} };
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch (e) { /* private mode */ } }
  stars(id) { return this.s.stars[id] || 0; }
  unlocked(c) { return c.id === 1 || this.stars(c.id - 1) >= 1; }
  total() { return CHAPTERS.reduce((n, c) => n + this.stars(c.id), 0); }
  // the film behind the briefing: the chapter's own scene
  pin(scene) {
    const g = window.game, c = g && g.cinema;
    if (c) { c.pinned = scene || null; if (scene) c.clear(); }
  }
  frame(inner, eyebrow = 'Történet') {
    this.root.classList.toggle('solid', eyebrow.endsWith('jelentés'));       // the debrief hides the flight behind it
    this.root.innerHTML = `<div class="card cr-card st-card"><div class="cr-top"><div class="eyebrow">${eyebrow}</div><button type="button" class="small" id="st-close">✕ Főmenü</button></div>${inner}</div>`;
    $('st-close').onclick = () => this.close();
  }
  open() { $('menu').hidden = true; $('quick').hidden = true; this.root.hidden = false; this.list(); }
  close() { this.pin(null); this.root.hidden = true; if (this.onClose) this.onClose(); else $('menu').hidden = false; }
  starRow(n) { return `<span class="st-stars" aria-label="${n} csillag">${[1, 2, 3].map((i) => `<i class="${i <= n ? 'on' : ''}">★</i>`).join('')}</span>`; }
  list() {
    this.pin(null);
    const next = CHAPTERS.find((c) => this.unlocked(c) && this.stars(c.id) === 0);
    this.frame(`<h1>Egy rövid háború</h1><p class="hint">Nyolc bevetés egymás után. Az elsőtől egy csillag kell a következőhöz. Összesen ${this.total()} / ${CHAPTERS.length * 3} ★</p>
      <div class="st-list">${CHAPTERS.map((c) => {
    const ok = this.unlocked(c);
    return `<button type="button" class="st-ch${c === next ? ' next' : ''}" data-ch="${c.id}" ${ok ? '' : 'disabled'}>
          <b>${c.id}. ${ok ? c.title : '???'}</b>${ok ? this.starRow(this.stars(c.id)) : '<span class="st-lock">🔒 zárva</span>'}
          <small>${ok ? c.jet.toUpperCase() + ' · ' + { bfm: 'légiharc-gyakorlat', intercept: 'légtérrendészet', sweep: 'légtérfölény', cap: 'légtérvédelem' }[c.kind] : 'az előző bevetés után'}</small></button>`;
  }).join('')}</div>`);
    for (const b of this.root.querySelectorAll('[data-ch]')) b.onclick = () => this.briefing(CHAPTERS.find((c) => c.id === +b.dataset.ch));
  }
  briefing(c) {
    this.pin(c.scene);
    this.frame(`<h1>${c.id}. ${c.title}</h1><p class="st-story">${c.story}</p><h3>Parancs</h3><p>${c.orders}</p>
      <div class="stats"><div class="stat"><b>${c.jet.toUpperCase()}</b><span>a géped</span></div><div class="stat"><b>${c.red.reduce((n, g) => n + g.n, 0)}</b><span>ellenséges gép</span></div>
      <div class="stat"><b>${c.role === 'wing' ? 'kísérő' : 'vezér'}</b><span>a szereped</span></div><div class="stat">${this.starRow(this.stars(c.id))}<span>eddigi legjobb</span></div></div>
      <p class="hint">★ siker · ★★ a géppel hazajössz · ★★★ a társaid sem esnek el</p>
      <div class="buttons"><button type="button" class="primary" id="st-go">▶ Felszállás</button><button type="button" id="st-back">◀ Vissza</button></div>`, `Történet · ${c.id}. bevetés`);
    $('st-go').onclick = () => this.fly(c);
    $('st-back').onclick = () => this.list();
  }
  missionOf(c) {
    return { kind: c.kind, role: c.role, playerType: c.jet, red: c.red.map((r) => ({ ...r })), blue: [], skill: c.skill, minutes: c.minutes, bearing: c.bearing * DEG,
      title: `${c.id}. ${c.title}`, callsign: 'VIPER 1-1', tod: c.tod, scenario: c.scenario, wingman: c.wingman, brief: c.brief, story: true, twist: c.twist || null };
  }
  async fly(c) {
    this.pin(null); this.root.hidden = true;
    const m = this.missionOf(c);
    const g = await this.launch({ callsign: m.callsign, aircraft: c.jet, airStart: false, scenario: 'waves', tutorial: false, wingman: 0, tod: c.tod,
      activity: (game) => new Mission(game, m, (r) => this.after(c, r)) }, null);
    if (!g) { this.root.hidden = false; this.list(); }
  }
  after(c, r) {
    const g = window.game;
    if (g) { g.inMenu = true; g.pause(); g.showOverlay(null); if (g.player) g.player.autopilot = null; }
    const t = $('tutorial'); if (t) t.hidden = true;
    const n = starsOf(r), was = this.stars(c.id);
    let kp = 0;
    if (n > was) {                                  // KP for every new star (once)
      this.s.stars[c.id] = n; kp = KP[n] - KP[was];
      if (kp > 0 && this.research) this.research.add(kp);
      this.save();
    }
    const nextC = CHAPTERS.find((x) => x.id === c.id + 1);
    const fate = r.status === 'ejected' ? 'Katapultáltál – a mentők kihoztak.' : r.status === 'shot_down' ? 'Lelőttek.' : '';
    const verdict = !r.won ? 'A bevetés nem sikerült.' : n === 3 ? 'Hibátlan bevetés!' : n === 2 ? 'Sikerült, de a társaid közül veszítettetek.' : 'Sikerült, bár a géped nem épült haza.';
    this.root.hidden = false;
    this.frame(`<h1>${c.id}. ${c.title}: ${r.won ? 'SIKER' : 'nem sikerült'}</h1>
      <div class="st-big">${this.starRow(n)}</div><p>${verdict} ${fate}</p>
      <div class="stats"><div class="stat"><b>${r.kills || 0}</b><span>lelövés</span></div><div class="stat"><b>${r.radio ?? '-'}%</b><span>rádiófegyelem</span></div>
      <div class="stat"><b>${(r.blueLost || []).length}</b><span>saját veszteség</span></div><div class="stat"><b>${kp ? '+' + kp : '0'}</b><span>KP</span></div></div>
      <div class="buttons">${r.won && nextC ? '<button type="button" class="primary" id="st-next">Következő bevetés ▶</button>' : ''}<button type="button" id="st-again">↻ Újra</button><button type="button" id="st-list">Fejezetek</button></div>`, 'Történet · jelentés');
    // back to the lobby (the film plays again behind the chapter list)
    const home = async (then) => { this.root.hidden = true; if (window.dogfightLobby) await window.dogfightLobby(); this.open(); if (then) then(); };
    $('st-list').onclick = () => home();
    $('st-again').onclick = () => home(() => this.briefing(c));
    if ($('st-next')) $('st-next').onclick = () => home(() => this.briefing(nextC));
  }
}
