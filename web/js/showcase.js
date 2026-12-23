// The main menu's showcase (the quick start screen): the pilot card (rank, kills, KP, medals) and the card of the
// chosen jet (country, generation, battle rating, five bars and the armament).  The 3D side of it is the lobby
// camera going round the jet on the flight line (base.js Walker.idle).  Plain HTML strings, no state here.
import { BR, fmtBR } from './specs.js';
import { ACHIEVEMENTS, formatTime } from './career.js';
import { levelOf } from './arcade.js';

const COUNTRY = {
  f16: 'USA', fa18: 'USA', f15: 'USA', f15a: 'USA (NASA)', f22: 'USA', f35: 'USA', t6: 'USA', t38: 'USA', t45: 'USA',
  su35: 'Oroszország', su57: 'Oroszország', mig29: 'Szovjetunió / Oroszország', mig31: 'Szovjetunió / Oroszország',
  gripen: 'Svédország', typhoon: 'Európa (UK, DE, IT, ES)', rafale: 'Franciaország', j20: 'Kína',
  b2: 'USA', b21: 'USA', b1b: 'USA', b52: 'USA', tu160: 'Oroszország', tu95: 'Oroszország', tu22m: 'Oroszország', h6: 'Kína', h20: 'Kína (feltételezett alak)', vulcan: 'Egyesült Királyság', tornado: 'Németország, Olaszország, UK',
};
const GEN = { f22: '5. generáció', f35: '5. generáció', su57: '5. generáció', j20: '5. generáció',
  f15: '4.5. generáció', su35: '4.5. generáció', gripen: '4.5. generáció', typhoon: '4.5. generáció', rafale: '4.5. generáció', fa18: '4.5. generáció' };
const ROLE = { b2: 'lopakodó nehézbombázó', b21: 'lopakodó bombázó', b1b: 'szuperszonikus bombázó', b52: 'nehézbombázó', tu160: 'szuperszonikus nehézbombázó', tu95: 'légcsavaros nehézbombázó', tu22m: 'szuperszonikus bombázó', h6: 'bombázó', h20: 'lopakodó bombázó', vulcan: 'deltaszárnyú bombázó (1956–1984)', tornado: 'csapásmérő',
  f22: 'légifölény-vadász', f35: 'lopakodó többcélú', su57: 'lopakodó többcélú', j20: 'lopakodó nehézvadász', mig31: 'elfogóvadász',
  f15: 'nehéz többcélú', su35: 'manőverező nehézvadász', f15a: 'kísérleti gép (tolóerő-vektorálás)', t6: 'légcsavaros gyakorlógép', t38: 'sugárhajtású gyakorlógép', t45: 'hordozós gyakorlógép' };

// ranks by air kills over every match
export const RANKS = [
  [0, 'Kadét', 0], [5, 'Hadnagy', 1], [15, 'Főhadnagy', 2], [30, 'Százados', 3], [60, 'Őrnagy', 4],
  [100, 'Alezredes', 5], [160, 'Ezredes', 6], [250, 'Tábornok', 7],
];
export function rankOf(kills) {
  let i = 0;
  while (i + 1 < RANKS.length && kills >= RANKS[i + 1][0]) i++;
  const next = RANKS[i + 1] || null, from = RANKS[i][0];
  return { name: RANKS[i][1], level: RANKS[i][2], next: next ? next[1] : null, need: next ? next[0] - kills : 0, frac: next ? (kills - from) / (next[0] - from) : 1 };
}
// the rank badge: chevrons for the lieutenants and the captain, a star for each step above
const badge = (lv) => {
  const chev = (y) => `<path d="M6 ${y} L20 ${y + 8} L34 ${y}" />`;
  const star = (x) => `<path d="M${x} 9 l2.4 5 5.4.6-4 3.7 1.1 5.4-4.9-2.8-4.9 2.8 1.1-5.4-4-3.7 5.4-.6z" />`;
  let inner;
  if (lv === 0) inner = '<circle cx="20" cy="20" r="6" />';
  else if (lv <= 3) inner = [8, 17, 26].slice(0, lv).map(chev).join('');
  else if (lv <= 6) inner = [[20], [13, 27], [8, 20, 32]][lv - 4].map(star).join('');
  else inner = `${star(20)}<path d="M6 30 h28" />`;
  return `<svg viewBox="0 0 40 40" class="sc-badge" aria-hidden="true"><rect x="1" y="1" width="38" height="38" rx="6" />${inner}</svg>`;
};

export function pilotCard({ name, career, kp, tasks }) {
  const d = career.data, r = rankOf(d.kills || 0);
  const medals = Object.keys(d.medals || {}).length;
  const today = tasks ? tasks.today() : [];
  const done = today.filter((t) => t.done).length;
  return `<div class="sc-pilot">
    ${badge(r.level)}
    <div class="sc-pid"><span class="sc-rank">${r.name}</span><b>${esc(name)}</b></div>
    <div class="sc-kp">${kp} <small>KP</small></div>
    <div class="sc-pbar"><i style="width:${Math.round(r.frac * 100)}%"></i></div>
    <div class="sc-pnext">${r.next ? `még ${r.need} lelövés: <b>${r.next}</b>` : 'a legmagasabb rang'}</div>
    ${(() => { const lv = levelOf(d.xp || 0); return `<div class="sc-level"><b>${lv.level}. szint</b> · ${lv.title}<div class="sc-xbar"><i style="width:${Math.round(lv.frac * 100)}%"></i></div><small>${lv.into} / ${lv.need} XP</small></div>`; })()}
    <div class="sc-stats">
      <div><b>${d.kills || 0}</b><span>lelövés</span></div>
      <div><b>${d.matches || 0}</b><span>bevetés</span></div>
      <div><b>${medals}/${ACHIEVEMENTS.length}</b><span>kitüntetés</span></div>
      <div><b>${done}/${today.length || 3}</b><span>mai feladat</span></div>
    </div>
    <div class="sc-time">repült idő: ${formatTime(d.flightTime || 0)}</div>
  </div>`;
}

const bar = (label, v, text) => `<div class="sc-bar"><span>${label}</span><div><i style="width:${Math.round(Math.max(0.04, Math.min(1, v)) * 100)}%"></i></div><b>${text}</b></div>`;
const lerp01 = (x, a, b) => (x - a) / (b - a);

export function jetCard(key, s, status) {
  const mass = s.emptyMass + s.internalFuel * 0.5 + 700, tw = (s.thrustAb || s.thrustDry) / (mass * 9.81);
  const radar = s.radar && s.radar.searchRange > 10 ? s.radar.searchRange / 1000 : 0;
  const rcs = s.rcsFront || 5, stealth = 1 - Math.log10(rcs / 0.0005) / Math.log10(20 / 0.0005);
  const load = Object.values((s.loadouts && s.loadouts.default) || {});
  const count = {};
  for (const m of load) { const r = /^(.*)x(\d+)$/.exec(m), k = r ? r[1] : m; count[k] = (count[k] || 0) + (r ? Number(r[2]) : 1); }          // (a rack counts its bombs)
  const arms = [s.gun && s.gun.name !== '-' && s.gun.ammo ? `${s.gun.name} gépágyú` : null, ...Object.entries(count).map(([m, n]) => `${n}× ${m}`)].filter(Boolean);
  const br = BR[key] !== undefined ? `<span class="sc-br" title="harcérték">BR ${fmtBR(key)}</span>` : '';
  const lock = status === 'locked' ? '<span class="sc-lock">🔒 kifejlesztendő</span>' : status === 'free' ? '<span class="sc-free">ingyen a tiéd</span>' : '';
  return `<div class="sc-jet">
    <div class="sc-eyebrow">${COUNTRY[key] || ''}${GEN[key] ? ` · ${GEN[key]}` : s.trainer || s.heavy ? '' : ' · 4. generáció'}</div>
    <div class="sc-name">${s.name}${br}</div>
    <div class="sc-role">${ROLE[key] || (s.trainer ? 'gyakorlógép' : 'többcélú vadászgép')} · „${s.callsign}”${lock}</div>
    ${bar('Tolóerő/tömeg', lerp01(tw, 0.35, 1.35), tw.toFixed(2))}
    ${bar('Terhelhetőség', lerp01(s.gMax, 4, 10), `${s.gMax} G`)}
    ${bar('Orsózás', lerp01(s.rollRate, 80, 300), `${s.rollRate}°/s`)}
    ${bar('Radar', lerp01(radar, 0, 170), radar ? `${Math.round(radar)} km` : '–')}
    ${bar('Lopakodás', stealth, rcs < 0.01 ? 'kiváló' : rcs < 0.6 ? 'jó' : rcs < 3 ? 'közepes' : 'gyenge')}
    <div class="sc-arms">${arms.length ? arms.join(' · ') : 'fegyvertelen'} · ${s.engines} hajtómű · ${s.length ? `${s.length.toFixed(1).replace('.', ',')} m hosszú` : ''}</div>
  </div>`;
}

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
