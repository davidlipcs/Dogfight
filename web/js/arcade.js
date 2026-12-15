// Free play that pulls you in (waves, survival, the friends' co-op fight):
//  * feats: a kill can be more than a kill - first blood, revenge on the one who got you, saving a friend, a long
//    shot, a knife fight with the gun, a kill with a missile on your tail, low over the ground, with the last
//    missile, the bounty on an ace - each with its own name and points on the HUD
//  * the waves change: every fifth is a boss wave (a named ace, aces.js, with his escort and a bounty); in between,
//    now and then: bombers heading for the base, a stealth flight, an ambush from behind, a transport to escort,
//    a night raid
//  * the pilot level: every point scored is XP; a new level pays KP and has a title
//  * the summary at the end of a match: the numbers, the best moment, the XP bar filling up
import { V, add, mul, sub, len, norm, clamp } from './util.js';

// ------------------------------------------------------------------ the pilot level
export const LEVEL_TITLES = [[1, 'Újonc'], [3, 'Kadét'], [5, 'Szárnysegéd'], [8, 'Vadászpilóta'], [12, 'Rajparancsnok'], [16, 'Ász'],
  [21, 'Veterán'], [27, 'Légi lovag'], [34, 'Égi farkas'], [42, 'Legenda']];
export const xpNeed = (L) => 400 + 200 * (L - 1);              // the XP from level L to L + 1
export function titleOf(L) { let t = LEVEL_TITLES[0][1]; for (const [l, n] of LEVEL_TITLES) if (L >= l) t = n; return t; }
export function levelOf(xp) {
  let L = 1, left = Math.max(0, xp || 0);
  while (left >= xpNeed(L) && L < 99) { left -= xpNeed(L); L++; }
  return { level: L, into: left, need: xpNeed(L), frac: left / xpNeed(L), title: titleOf(L) };
}
export const levelReward = (L) => 20 + 10 * L;                 // the KP for reaching level L

// ------------------------------------------------------------------ feats
// c: what the game knows about the kill (game.js featContext)
export function feats(c) {
  const out = [], f = (id, name, pts) => out.push({ id, name, pts });
  if (c.ace) f('ace', c.ace, c.bounty || 500);
  if (c.revenge) f('revenge', 'BOSSZÚ', 150);
  if (c.first) f('first', 'ELSŐ VÉR', 100);
  if (c.save) f('save', 'MEGMENTŐ', 120);
  if (c.danger) f('danger', 'HAJSZÁLON', 120);
  if (c.long) f('long', `HOSSZÚ LÖVÉS · ${(c.dist / 1000).toFixed(1)} km`, 100);
  if (c.knife) f('knife', 'KÉSKÖZELBŐL', 80);
  if (c.low) f('low', 'FÖLD FELETT', 60);
  if (c.last) f('last', 'AZ UTOLSÓ RAKÉTÁVAL', 80);
  if (c.bomber) f('bomber', 'BOMBÁZÓ LELŐVE', 150);
  return out;
}

// ------------------------------------------------------------------ the wave modifiers
export const WAVE_MODS = {
  boss: { name: 'ÁSZ-HULLÁM', sub: 'egy névvel bíró ász és a kísérete – vérdíj a fején' },
  bombers: { name: 'BOMBÁZÓK A BÁZIS FELÉ', sub: 'lődd le őket, mielőtt odaérnek' },
  stealth: { name: 'LOPAKODÓ RAJ', sub: 'a radar csak közelről látja őket' },
  ambush: { name: 'LESBŐL TÁMADÁS', sub: 'hátulról jönnek – fordulj!' },
  escort: { name: 'KÍSÉRD A SZÁLLÍTÓGÉPET', sub: 'a szállító átrepül a harcon – ne lőjék le' },
  night: { name: 'ÉJSZAKAI ROHAM', sub: 'leszáll az éj – figyeld a radart' },
};
export const STEALTH_TYPES = ['su57', 'j20', 'f22', 'f35'];
// every fifth wave is the boss; from the second wave on, a bit less than every second one has a twist
export function pickWaveMod(wave, { net = false, rnd = Math.random, last = null } = {}) {
  if (wave >= 5 && wave % 5 === 0) return 'boss';
  if (wave < 2 || rnd() > 0.45) return null;
  const list = ['bombers', 'stealth', 'ambush', ...(net ? [] : ['escort', 'night'])].filter((k) => k !== last);
  return list[Math.floor(rnd() * list.length)];
}

// ------------------------------------------------------------------ the match's numbers
export class MatchStats {
  constructor() {
    this.t = 0; this.kills = 0; this.deaths = 0; this.gunShots = 0; this.gunHits = 0; this.msl = 0; this.mslHit = new Set();
    this.feats = {}; this.aces = 0; this.bestStreak = 0; this.xp = 0; this.best = null; this.levelUps = []; this.waves = 0; this.xp0 = 0;
  }
  feat(f) { this.feats[f.id] = (this.feats[f.id] || 0) + 1; }
  // the best moment: the kill with the most points (and what made it special)
  moment(pts, text) { if (!this.best || pts > this.best.pts) this.best = { pts, text }; }
  get gunAcc() { return this.gunShots ? Math.min(100, Math.round(100 * this.gunHits / this.gunShots)) : null; }
  get worth() { return this.kills > 0 || this.xp > 0 || this.t > 45; }
}

// ------------------------------------------------------------------ the summary at the end of a match
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const FEAT_NAMES = { ace: 'ász lelőve', revenge: 'bosszú', first: 'első vér', save: 'megmentő', danger: 'hajszálon', long: 'hosszú lövés', knife: 'késközelből', low: 'föld felett', last: 'utolsó rakéta', bomber: 'bombázó' };
// st: MatchStats, xp0 / xp1: the career XP before and after, score: the match's points, mode: its name
export function showSummary({ st, xp0, xp1, score, mode, onContinue, onAgain }) {
  let box = document.getElementById('summary');
  if (!box) { box = document.createElement('div'); box.id = 'summary'; box.className = 'screen dim'; document.body.appendChild(box); }
  const a = levelOf(xp0), b = levelOf(xp1), ups = b.level - a.level;
  const mm = Math.floor(st.t / 60), ss = String(Math.floor(st.t % 60)).padStart(2, '0');
  const featList = Object.entries(st.feats).sort((x, y) => y[1] - x[1]).map(([k, n]) => `<span>${FEAT_NAMES[k] || k}${n > 1 ? ` ×${n}` : ''}</span>`).join('');
  box.innerHTML = `<div class="card sm-card"><div class="eyebrow">Meccs vége · ${esc(mode)}</div>
    <h1>${st.kills >= 10 ? 'Elképesztő meccs!' : st.kills >= 5 ? 'Nagy meccs!' : st.kills >= 1 ? 'Szép munka!' : 'Jó repülés!'}</h1>
    <div class="sm-stats">
      <div><b>${score}</b><span>pont</span></div><div><b>${st.kills}</b><span>lelövés</span></div><div><b>${st.deaths}</b><span>halál</span></div>
      <div><b>${st.bestStreak}</b><span>legjobb sorozat</span></div><div><b>${st.gunAcc === null ? '–' : st.gunAcc + '%'}</b><span>ágyútalálat</span></div>
      <div><b>${st.mslHit.size}/${st.msl}</b><span>rakétatalálat</span></div>${st.aces ? `<div class="ace"><b>★ ${st.aces}</b><span>ász lelőve</span></div>` : ''}
      <div><b>${mm}:${ss}</b><span>repült idő</span></div></div>
    ${st.best ? `<div class="sm-best"><b>LEGJOBB PILLANAT</b><span>${esc(st.best.text)} · +${st.best.pts}</span></div>` : ''}
    ${featList ? `<div class="sm-feats">${featList}</div>` : ''}
    <div class="sm-level"><div class="sm-lv"><b id="sm-lvn">${a.level}</b><span id="sm-lvt">${a.title}</span></div>
      <div class="sm-xp"><div class="sm-bar"><i id="sm-bar" style="width:${Math.round(a.frac * 100)}%"></i></div>
      <div class="hint"><span id="sm-xptxt">${a.into} / ${a.need} XP</span> · +${xp1 - xp0} XP ebben a meccsben</div></div></div>
    ${ups ? `<p class="cr-award sm-up">▲ SZINTLÉPÉS: ${b.level}. szint – ${b.title}! ${st.levelUps.map((l) => `+${l.kp} KP`).join(' ')}</p>` : `<p class="hint">Még ${b.need - b.into} XP a(z) ${b.level + 1}. szintig.</p>`}
    <div class="buttons"><button type="button" class="primary" id="sm-again">↻ Még egy meccs</button><button type="button" id="sm-cont">Tovább a menübe ▶</button></div></div>`;
  box.hidden = false;
  // the XP bar fills up (over the level-ups, one by one), in 1.8 s whatever the frame rate
  let lv = a.level, t0 = 0;
  const bar = box.querySelector('#sm-bar'), lvn = box.querySelector('#sm-lvn'), lvt = box.querySelector('#sm-lvt'), txt = box.querySelector('#sm-xptxt');
  const step = (now) => {
    if (box.hidden) return;
    t0 = t0 || now;
    const k = Math.min(1, (now - t0) / 1800), xp = xp0 + (xp1 - xp0) * (1 - (1 - k) * (1 - k));
    const l = levelOf(xp);
    if (l.level !== lv) { lv = l.level; lvn.textContent = l.level; lvt.textContent = l.title; lvn.parentElement.classList.remove('pop'); void lvn.offsetWidth; lvn.parentElement.classList.add('pop'); }
    bar.style.width = `${Math.round(l.frac * 100)}%`; txt.textContent = `${Math.floor(l.into)} / ${l.need} XP`;
    if (k < 1) requestAnimationFrame(step);
  };
  setTimeout(() => requestAnimationFrame(step), 450);
  const close = () => { box.hidden = true; };
  box.querySelector('#sm-cont').onclick = (e) => { e.stopPropagation(); close(); if (onContinue) onContinue(); };
  box.querySelector('#sm-again').onclick = (e) => { e.stopPropagation(); close(); if (onAgain) onAgain(); };
  setTimeout(() => box.querySelector('#sm-again').focus(), 50);
}
void V; void add; void mul; void sub; void len; void norm; void clamp;
