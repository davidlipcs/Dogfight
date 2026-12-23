// The war board: World War 3 on the real map (warmap.js draws it).  Plain data saved inside the war (`w.board`):
//   * units standing at real places: armies, fleets, air bases with their real names, air defence batteries, aircraft
//     factories - each with a strength (hp 0..100)
//   * the ground every power holds: the countries (Natural Earth) as a half degree grid, and what the armies took
//   * bomber raids on their way, offensives, the news, the powers' will to fight (morale: at 0 they give up)
// Every day the armies and fleets fight on their own (stepBoard); the player does not command them, but every sortie
// tips the scale where it was flown (applySortie).  The units move in degrees; 1 degree of latitude = 111 km.
import { TOWNS } from './city.js';
import { POWERS, FRONTS, atWar, alliedWith, knockOut } from './campaign.js';
import { clamp } from './util.js';

const D2R = Math.PI / 180;
export const asset = (p) => (window.DOGFIGHT_ASSETS && window.DOGFIGHT_ASSETS[p]) || `assets/${p}`;
export const ADJ = { us: 'amerikai', eu: 'európai', ru: 'orosz', cn: 'kínai' };
export const FRONT_IN = { baltic: 'a Baltikumban', poland: 'a lengyel–belarusz határon', blacksea: 'a Fekete-tengeren', arctic: 'az Északi-foknál', hungary: 'a Kárpátokban',
  alaska: 'Alaszkánál', taiwan: 'a Tajvani-szorosban', scs: 'a Dél-kínai-tengeren', japan: 'a Japán-tengeren', siberia: 'az Amur mentén', atlantic: 'Izlandnál', india: 'a Himalájában' };
export const FLAGS = { escort: false };        // (the escort of our own bombers: mission.js)
const cap1 = (t) => t.charAt(0).toUpperCase() + t.slice(1);

// ------------------------------------------------------------------ geography
export const GW = 720, GH = 288, LAT1 = 84, LAT0 = -60, CELL = 0.5, SEA = 255, DISPUTED = 5;
export const PIDX = { us: 1, eu: 2, ru: 3, cn: 4 }, PNAME = [null, 'us', 'eu', 'ru', 'cn'];
// who stands with whom when the war begins (ISO numbers); everybody else is neutral
const BLOC = {
  us: ['840', '124', '352', '392', '410', '158', '608', '036', '554', '630', '316'],
  eu: ['040', '056', '100', '191', '196', '203', '208', '233', '246', '248', '250', '276', '300', '304', '348', '372', '380', '428', '440', '442', '470', '528', '578', '616', '620',
    '642', '703', '705', '724', '752', '804', '826', '833', '234', '498', '008', '499', '807'],
  ru: ['643', '112'], cn: ['156', '344', '446'],
};
export const GEO = { ready: false, countries: [], arcs: [], arcUse: [], base: null };
export const wrapLon = (l) => ((l + 180) % 360 + 360) % 360 - 180;
export const dlon = (a, b) => ((a - b + 540) % 360 + 360) % 360 - 180;
export const cellOf = (lon, lat) => {
  const r = Math.floor((LAT1 - lat) / CELL), c = Math.floor((wrapLon(lon) + 180) / CELL);
  return r < 0 || r >= GH ? -1 : r * GW + Math.min(GW - 1, c);
};
// distance in degrees of latitude
export const distDeg = (a, b) => Math.hypot(dlon(a.lon, b.lon) * Math.cos((a.lat + b.lat) / 2 * D2R), a.lat - b.lat);
export const isLandAt = (lon, lat) => { const i = cellOf(lon, lat); return i >= 0 && !!GEO.base && GEO.base[i] !== SEA; };

// the nearest coast of a place at sea: a point just off the shore, so a map of 100 km has land and sea (null: open ocean)
export function coastNear(lon, lat, max = 6) {
  for (let d = 0.25; d <= max; d += 0.25) for (let a = 0; a < 24; a++) {
    const t = a * Math.PI / 12, c = Math.max(0.2, Math.cos(lat * D2R)), x = lon + Math.cos(t) * d / c, y = lat + Math.sin(t) * d;
    if (isLandAt(x, y)) { const b = Math.max(0, d - 0.18); return { lon: wrapLon(lon + Math.cos(t) * b / c), lat: lat + Math.sin(t) * b }; }
  }
  return null;
}
// even-odd scanline fill of closed rings into the half degree grid (cell centres)
function fillRings(rings, value, out) {
  const rows = new Map();
  for (const p of rings) for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [x0, y0] = p[j], [x1, y1] = p[i];
    if (y0 === y1) continue;
    const lo = Math.min(y0, y1), hi = Math.max(y0, y1);
    for (let r = Math.max(0, Math.ceil((LAT1 - hi) / CELL - 0.5)); r < GH; r++) {
      const yc = LAT1 - (r + 0.5) * CELL;
      if (yc < lo) break;
      if (yc >= hi) continue;
      let a = rows.get(r);
      if (!a) rows.set(r, a = []);
      a.push(x0 + (x1 - x0) * (yc - y0) / (y1 - y0));
    }
  }
  for (const [r, xs] of rows) {
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const c0 = Math.ceil((xs[k] + 180) / CELL - 0.5), c1 = Math.floor((xs[k + 1] + 180) / CELL - 0.5);
      for (let c = c0; c <= c1; c++) out[r * GW + ((c % GW) + GW) % GW] = value;
    }
  }
}
// the countries: outlines, the power they stand with, and the grid of who owns what at the start
let loading = null;
export function loadGeo() {
  if (GEO.ready) return Promise.resolve(GEO);
  if (!loading) loading = (async () => {
    const j = await (await fetch(asset('war/countries.json'))).json();
    const { scale: [sx, sy], translate: [tx, ty] } = j.transform;
    const arcs = GEO.arcs = j.arcs.map((a) => { let x = 0, y = 0; return a.map(([dx, dy]) => { x += dx; y += dy; return [x * sx + tx, y * sy + ty]; }); });
    const ringOf = (ids) => {                      // the arcs of one outline, running on past the date line
      const p = [];
      for (const i of ids) { const a = i >= 0 ? arcs[i] : arcs[~i].slice().reverse(); for (let k = p.length ? 1 : 0; k < a.length; k++) p.push(a[k]); }
      let off = 0;
      return p.map(([x, y], i) => { if (i && Math.abs(x - p[i - 1][0]) > 180) off += x < p[i - 1][0] ? 360 : -360; return [x + off, y]; });
    };
    const side = {};
    for (const [s, ids] of Object.entries(BLOC)) for (const id of ids) side[id] = s;
    const base = new Uint8Array(GW * GH).fill(SEA);
    GEO.countries = [];
    GEO.arcUse = arcs.map(() => []);                 // which powers meet along an arc (one user: a coast)
    for (const g of j.countries) {
      if (g.id === '010') continue;                // Antarctica
      for (const poly of g.arcs) for (const r of poly) for (const i of r) GEO.arcUse[i >= 0 ? i : ~i].push(side[g.id] || '-');
      const polys = g.arcs.map((poly) => {
        const rings = poly.map(ringOf);
        let lo = 1e9, hi = -1e9, bo = 1e9, to = -1e9;
        for (const [x, y] of rings[0]) { lo = Math.min(lo, x); hi = Math.max(hi, x); bo = Math.min(bo, y); to = Math.max(to, y); }
        for (let k = 1; k < rings.length; k++) {   // a hole follows its outline over the date line
          const m = rings[k].reduce((s, q) => s + q[0], 0) / rings[k].length, o = [0, -360, 360].find((q) => m + q >= lo && m + q <= hi) || 0;
          if (o) rings[k] = rings[k].map(([x, y]) => [x + o, y]);
        }
        // the Crimea is disputed: nobody's colour, hatched on the map
        return { rings, box: [lo, hi, bo, to], disputed: lo > 32 && hi < 37 && bo > 44 && to < 46.6 };
      });
      const power = side[g.id] || null;
      GEO.countries.push({ id: g.id, name: g.name, power, polys });
      for (const p of polys) fillRings(p.rings, p.disputed ? DISPUTED : power ? PIDX[power] : 0, base);
    }
    GEO.base = base; GEO.ready = true;
    return GEO;
  })();
  return loading;
}

// ------------------------------------------------------------------ the order of battle
// air bases: [side, front, name, lon, lat, extra]; heavy = strategic bombers live there, pocket = the ground held around it (degrees)
const BASES = [
  ['us', 'baltic', 'Ämari', 24.21, 59.26, { pocket: 0.75 }], ['eu', 'baltic', 'Šiauliai', 23.39, 55.89], ['ru', 'baltic', 'Pszkov', 28.40, 57.78], ['ru', 'baltic', 'Kalinyingrád', 20.40, 54.77],
  ['us', 'poland', 'Łask', 19.18, 51.55, { pocket: 0.75 }], ['eu', 'poland', 'Mińsk Mazowiecki', 21.66, 52.20], ['ru', 'poland', 'Baranavicsi', 26.05, 53.10],
  ['us', 'blacksea', 'Kogălniceanu', 28.49, 44.36, { pocket: 0.7 }], ['eu', 'blacksea', 'Bezmer', 26.35, 42.46], ['ru', 'blacksea', 'Krimszk', 38.00, 44.97],
  ['us', 'arctic', 'Evenes', 16.68, 68.49, { pocket: 0.7 }], ['eu', 'arctic', 'Rovaniemi', 25.83, 66.56], ['ru', 'arctic', 'Olenya', 33.46, 68.15, { heavy: true }],
  ['eu', 'hungary', 'Kecskemét', 19.75, 46.92], ['ru', 'hungary', 'Kárpáti tábori repülőtér', 24.35, 48.75, { pocket: 0.8 }],
  ['us', 'alaska', 'Nome', -165.44, 64.51], ['us', 'alaska', 'Elmendorf', -149.80, 61.25], ['ru', 'alaska', 'Provigyenyija', -173.24, 64.40],
  ['us', 'taiwan', 'Hualien', 121.62, 24.02], ['us', 'taiwan', 'Kadena', 127.77, 26.36], ['cn', 'taiwan', 'Lungtien', 119.46, 25.57],
  ['us', 'scs', 'Clark', 120.56, 15.19], ['us', 'scs', 'Puerto Princesa', 118.76, 9.74], ['cn', 'scs', 'Lingshuj', 110.05, 18.49], ['cn', 'scs', 'Tüzes Kereszt-zátony', 112.89, 9.55],
  ['us', 'japan', 'Misawa', 141.37, 40.70], ['ru', 'japan', 'Knyevicsi', 132.15, 43.40], ['cn', 'japan', 'Jancsi', 129.45, 42.88],
  ['ru', 'siberia', 'Hurba', 136.93, 50.41], ['cn', 'siberia', 'Csiamusze', 130.47, 46.84],
  ['us', 'atlantic', 'Keflavík', -22.60, 63.98], ['eu', 'atlantic', 'Lossiemouth', -3.34, 57.71],
  ['us', 'india', 'Leh', 77.55, 34.14, { pocket: 0.9 }], ['cn', 'india', 'Hotan', 79.87, 37.04],
  // the homes of the strategic bombers, far behind the fronts
  ['ru', null, 'Engelsz-2', 46.21, 51.48, { heavy: true }], ['ru', null, 'Ukrajinka', 128.45, 51.17, { heavy: true }],
  ['cn', null, 'Nejhsziang', 111.88, 32.97, { heavy: true }], ['us', null, 'Andersen (Guam)', 144.93, 13.58, { heavy: true }], ['us', null, 'Minot', -101.36, 48.42, { heavy: true }],
  ['eu', null, 'Mont-de-Marsan', -0.51, 43.91, { heavy: true }],
];
// armies: [side, front, name, lon, lat, hp, extra]
const ARMIES = [
  ['eu', 'baltic', 'Balti hadtest', 26.55, 57.75, 80], ['eu', 'baltic', '45. páncélosdandár (DE)', 24.75, 55.10, 75], ['us', 'baltic', '82. légideszant-hadosztály', 25.60, 59.0, 80],
  ['ru', 'baltic', '6. hadsereg', 28.95, 57.55, 90], ['ru', 'baltic', '11. hadtest', 21.75, 54.72, 75],
  ['eu', 'poland', '18. gépesített hadosztály (PL)', 22.45, 53.0, 80], ['us', 'poland', '1. lovashadosztály', 20.1, 51.95, 85, { pocket: 0.8 }], ['ru', 'poland', '1. gárda-harckocsihadsereg', 24.85, 52.85, 95],
  ['ru', 'poland', '20. hadsereg', 25.1, 51.95, 75],
  ['eu', 'arctic', 'Északi dandár', 27.9, 69.05, 75], ['ru', 'arctic', '14. hadtest', 31.5, 69.0, 80],
  ['eu', 'hungary', '25. honvéd lövészdandár', 21.95, 48.05, 80], ['ru', 'hungary', '76. légideszant-hadosztály', 23.75, 48.42, 80, { pocket: 0.75 }],
  ['ru', 'siberia', '35. hadsereg', 134.9, 49.1, 80], ['ru', 'siberia', '5. hadsereg', 132.7, 44.7, 80], ['cn', 'siberia', '78. hadseregcsoport', 132.6, 47.0, 90], ['cn', 'siberia', '79. hadseregcsoport', 130.5, 45.2, 75],
  ['us', 'india', '10. hegyi hadosztály', 78.05, 33.75, 80, { pocket: 0.8 }], ['cn', 'india', '76. hadseregcsoport', 79.9, 34.35, 85],
  ['us', 'taiwan', '6. hadtest', 120.85, 24.35, 80], ['cn', 'taiwan', '73. hadseregcsoport', 118.75, 25.5, 85],
];
// fleets: [side, front, name, lon, lat, hp]
const FLEETS = [
  ['us', 'blacksea', 'USS Harry S. Truman kötelék', 31.0, 43.55, 85], ['eu', 'blacksea', 'Cavour-kötelék (IT)', 29.35, 42.75, 75], ['ru', 'blacksea', 'Fekete-tengeri Flotta', 36.4, 43.75, 85],
  ['us', 'arctic', 'USS Gerald R. Ford kötelék', 11.6, 69.4, 95], ['eu', 'arctic', 'HMS Prince of Wales kötelék', 19.8, 71.6, 80], ['ru', 'arctic', 'Északi Flotta', 35.5, 70.7, 90],
  ['us', 'alaska', 'USS Theodore Roosevelt kötelék', -169.2, 61.6, 90], ['ru', 'alaska', 'Csendes-óceáni Flotta (észak)', -176.4, 62.7, 75],
  ['us', 'taiwan', 'USS Ronald Reagan kötelék', 122.9, 22.5, 95], ['cn', 'taiwan', 'Fucsien-kötelék', 119.6, 23.3, 90],
  ['us', 'scs', 'USS Carl Vinson kötelék', 117.4, 13.4, 90], ['cn', 'scs', 'Santung-kötelék', 112.9, 15.3, 85],
  ['us', 'japan', 'USS George Washington kötelék', 137.0, 39.3, 95], ['ru', 'japan', 'Csendes-óceáni Flotta', 134.3, 41.9, 80], ['cn', 'japan', 'Liaoning-kötelék', 131.2, 39.2, 80],
  ['us', 'atlantic', 'USS Dogfight kötelék', -26.8, 61.6, 95], ['eu', 'atlantic', 'Charles de Gaulle kötelék', -14.2, 60.7, 85],
];
// long range air defence: [side, front, name, lon, lat]
const SAMS = [
  ['ru', 'baltic', 'Sz–400 üteg (Kalinyingrád)', 21.15, 54.45], ['ru', 'baltic', 'Sz–400 üteg (Pszkov)', 29.4, 58.35], ['eu', 'baltic', 'SAMP/T üteg', 22.6, 56.35],
  ['ru', 'poland', 'Sz–400 üteg (Belarusz)', 26.3, 52.35], ['eu', 'poland', 'Patriot-üteg (PL)', 21.5, 52.85], ['us', 'poland', 'Patriot-üteg (US)', 19.6, 52.4],
  ['ru', 'blacksea', 'Sz–400 üteg (Novorosszijszk)', 38.6, 44.5], ['us', 'blacksea', 'Aegis Ashore (Deveselu)', 24.4, 44.05],
  ['ru', 'arctic', 'Sz–400 üteg (Murmanszk)', 33.0, 69.0], ['eu', 'arctic', 'NASAMS üteg', 24.3, 67.4],
  ['ru', 'hungary', 'Tor-üteg', 24.6, 48.3], ['eu', 'hungary', 'NASAMS üteg (HU)', 20.6, 47.5],
  ['ru', 'alaska', 'Sz–300 üteg', -174.6, 64.9], ['us', 'alaska', 'Patriot-üteg (Nome)', -163.7, 64.9],
  ['cn', 'taiwan', 'HQ–9 üteg', 118.35, 24.7], ['us', 'taiwan', 'Patriot-üteg (Tajvan)', 120.5, 23.45],
  ['cn', 'scs', 'HQ–9 üteg (Woody-sziget)', 112.35, 16.84], ['us', 'scs', 'Patriot-üteg (Luzon)', 120.9, 16.4],
  ['ru', 'japan', 'Sz–400 üteg (Vlagyivosztok)', 132.7, 43.0], ['us', 'japan', 'Patriot-üteg (Komacu)', 136.5, 36.4],
  ['ru', 'siberia', 'Sz–400 üteg (Habarovszk)', 135.7, 48.6], ['cn', 'siberia', 'HQ–9 üteg', 131.3, 46.3],
  ['eu', 'atlantic', 'Sky Sabre üteg', -4.4, 57.5], ['cn', 'india', 'HQ–9 üteg (Ngari)', 80.05, 32.3],
];
// the enemy's radar planes, on station behind their front: [side, front, name, lon, lat]
const AWACS = [
  ['ru', 'baltic', 'A–50 (Baltikum)', 32.2, 56.5], ['ru', 'poland', 'A–50 (Belarusz)', 29.4, 53.6], ['ru', 'blacksea', 'A–50 (Fekete-tenger)', 41.2, 46.6], ['ru', 'arctic', 'A–50 (Kola-félsziget)', 37.4, 67.0],
  ['cn', 'taiwan', 'KJ–2000 (Fucsien)', 116.8, 27.0], ['cn', 'scs', 'KJ–2000 (Hajnan)', 108.6, 20.4],
];
// ... and our own (guard.js): the enemy sends fighters after them
const AWACS2 = [['us', 'poland', 'E–3 Sentry (Lengyelország)', 19.6, 51.6], ['eu', 'baltic', 'E–3 Sentry (NATO, Baltikum)', 21.4, 55.6], ['us', 'taiwan', 'E–3 Sentry (Tajvan)', 121.0, 23.7], ['us', 'japan', 'E–3 Sentry (Japán)', 140.2, 39.6]];
// the capitals near the fronts (city.js): the enemy bombs them to break the will to fight; own: whose they are in peace
const addCities = (b) => { b.ctx = 1; for (const [id, c] of Object.entries(TOWNS)) b.units.push({ id: b.nextId++, side: c.side, own: c.side, kind: 'city', city: id, name: c.name, lon: c.lon, lat: c.lat, hp: 100, front: c.front, home: { lon: c.lon, lat: c.lat }, st: 'hold' }); };
const addAwacs2 = (b) => { b.awx = 2; for (const [side, front, name, lon, lat] of AWACS2) b.units.push({ id: b.nextId++, side, kind: 'awacs', name, lon, lat, hp: 100, front, home: { lon, lat }, st: 'hold' }); };
const addAwacs = (b) => { b.awx = 1; for (const [side, front, name, lon, lat] of AWACS) b.units.push({ id: b.nextId++, side, kind: 'awacs', name, lon, lat, hp: 100, front, home: { lon, lat }, st: 'hold' }); };
// is one of theirs watching this front?
export const watched = (b, front, side) => b.units.some((u) => u.kind === 'awacs' && u.front === front && u.side === side);
// aircraft factories: [side, name, lon, lat]
const FACTORIES = [
  ['us', 'Fort Worth – F–35-gyár', -97.44, 32.77], ['eu', 'Warton – Eurofighter-gyár', -2.88, 53.75], ['eu', 'Mérignac – Rafale-gyár', -0.70, 44.83], ['eu', 'Linköping – Gripen-gyár', 15.68, 58.41],
  ['ru', 'Komszomolszk – Szuhoj-gyár', 137.08, 50.60], ['ru', 'Nyizsnyij Novgorod – MiG-gyár', 43.80, 56.32], ['cn', 'Csengtu – J–20-gyár', 103.95, 30.70], ['cn', 'Senjang – repülőgépgyár', 123.43, 41.86],
];
// new units that arrive later
const SPARE_ARMY = { us: ['101. légimozgékony hadosztály', '3. gyaloghadosztály', '25. gyaloghadosztály', '1. páncéloshadosztály', '2. Stryker-dandár'],
  eu: ['10. páncéloshadosztály (DE)', '7. páncélosdandár (FR)', '3. hadosztály (UK)', 'Folgore ejtőernyős-dandár (IT)', '11. lovashadosztály (PL)', '30. páncélozott lövészdandár (HU)'],
  ru: ['58. hadsereg', '2. gárdahadsereg', '98. légideszant-hadosztály', '49. hadsereg', '36. hadsereg'], cn: ['82. hadseregcsoport', '80. hadseregcsoport', '71. hadseregcsoport', '77. hadseregcsoport'] };
const SPARE_FLEET = { us: ['USS Dwight D. Eisenhower kötelék', 'USS Nimitz kötelék', 'USS John C. Stennis kötelék'], eu: ['HMS Queen Elizabeth kötelék', 'Juan Carlos I kötelék (ES)', 'Trieszt-kötelék (IT)'],
  ru: ['Balti-tengeri raj', 'Kaszpi-tengeri raj', 'Admiral Nahimov kötelék'], cn: ['75. partraszállító kötelék', 'Déli-tengeri Flotta', 'Keleti-tengeri Flotta'] };
export const KIND_HU = { army: 'Szárazföldi csapat', fleet: 'Hadihajó-kötelék', airbase: 'Légibázis', sam: 'Légvédelmi üteg', factory: 'Repülőgépgyár', awacs: 'Légtérellenőrző gép', city: 'Főváros' };

export const sideRel = (w, s) => (s === w.player ? 'own' : alliedWith(w, w.player, s) ? 'ally' : atWar(w, w.player, s) ? 'enemy' : 'truce');
export const REL_HU = { own: 'saját', ally: 'szövetséges', enemy: 'ellenséges', truce: 'tűzszünet' };
const frontOf = (id) => FRONTS.find((f) => f.id === id);
const rnd = (b) => { b.s = (b.s + 0x6D2B79F5) | 0; let t = Math.imul(b.s ^ (b.s >>> 15), 1 | b.s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export function newBoard(w) {
  const b = { v: 2, day: w.day || 0, s: (w.seed ^ 0x51ed) | 0, nextId: 1, units: [], cap: {}, support: {}, offensive: null, raids: [], news: [], stars: {}, spare: {}, queue: [], replay: null, order: null, done: 0 };
  const put = (side, front, kind, name, lon, lat, hp, x = {}) => {
    const u = { id: b.nextId++, side, kind, name, lon, lat, hp, front, home: { lon, lat }, st: 'hold' };
    if (x.heavy) u.heavy = true;
    b.units.push(u);
    if (x.pocket && GEO.ready) paint(b, lon, lat, x.pocket, side, () => true);
    return u;
  };
  for (const [s, f, n, lo, la, x] of BASES) put(s, f, 'airbase', n, lo, la, 100, x);
  for (const [s, f, n, lo, la, hp, x] of ARMIES) put(s, f, 'army', n, lo, la, hp, x);
  for (const [s, f, n, lo, la, hp] of FLEETS) put(s, f, 'fleet', n, lo, la, hp);
  for (const [s, f, n, lo, la] of SAMS) put(s, f, 'sam', n, lo, la, 100);
  for (const [s, n, lo, la] of FACTORIES) put(s, null, 'factory', n, lo, la, 100);
  addAwacs(b); addAwacs2(b); addCities(b);
  for (const id of Object.keys(POWERS)) if (w.powers[id].morale === undefined) w.powers[id].morale = 100;
  return b;
}
// the board of a war: made on first use; an older save's board (the hexagon one) is replaced
export function boardOf(w) {
  if (!w.board || w.board.v !== 2) { w.board = newBoard(w); if (w.started) pickOrder(w); }
  for (const id of Object.keys(POWERS)) if (w.powers[id].morale === undefined) w.powers[id].morale = 100;
  if (!w.board.awx) addAwacs(w.board); if (w.board.awx < 2) addAwacs2(w.board); if (!w.board.ctx) addCities(w.board);                                          // (a war begun before they came)
  if (w.board.owed && GEO.ready) { const n = Math.min(12, w.board.owed); w.board.owed = 0; for (let i = 0; i < n; i++) stepBoard(w); }
  return w.board;
}
export const unitOf = (b, id) => b.units.find((u) => u.id === id);
export const strengthWord = (hp) => (hp > 75 ? 'teljes erő' : hp > 45 ? 'megfogyatkozott' : hp > 15 ? 'súlyos veszteségek' : 'összeomlás szélén');
export const working = (u) => u.hp > 30 && !u.off;            // a base or a battery that still functions (once knocked out it stays off until it is rebuilt to 55 %)

// ------------------------------------------------------------------ the ground
export const ownerIdx = (b, i) => (i < 0 ? SEA : b.cap[i] !== undefined ? b.cap[i] : GEO.base ? GEO.base[i] : 0);
export const ownerAt = (b, lon, lat) => PNAME[ownerIdx(b, cellOf(lon, lat))] || null;
function setOwner(b, i, side) { const k = PIDX[side]; if (GEO.base[i] === k) delete b.cap[i]; else b.cap[i] = k; }
// give the land cells within `rad` degrees to a side (where `ok` says so); returns how many changed hands
function paint(b, lon, lat, rad, side, ok) {
  let n = 0;
  const c = Math.max(0.15, Math.cos(lat * D2R));
  for (let y = lat - rad; y <= lat + rad; y += CELL) for (let x = lon - rad / c; x <= lon + rad / c; x += CELL) {
    const i = cellOf(x, y);
    if (i < 0) continue;
    const cy = LAT1 - (Math.floor(i / GW) + 0.5) * CELL, cx = (i % GW + 0.5) * CELL - 180, o = ownerIdx(b, i);
    if (o === SEA || o === PIDX[side] || distDeg({ lon, lat }, { lon: cx, lat: cy }) > rad || !ok(o, cx, cy)) continue;
    setOwner(b, i, side); n++;
  }
  return n;
}

// ------------------------------------------------------------------ news and morale
function news(w, kind, text, at = null, side = null) {
  const b = w.board, n = { day: w.day, kind, text, side };
  if (at) { n.lon = Math.round(at.lon * 100) / 100; n.lat = Math.round(at.lat * 100) / 100; }
  b.news.unshift(n); if (b.news.length > 60) b.news.length = 60;
  w.log.unshift({ day: w.day, text }); if (w.log.length > 80) w.log.length = 80;
  return n;
}
// for the operations (ops.js): a line in the news; a blow at a unit; who has nothing left goes
export const opNews = (w, kind, text, at, side) => news(w, kind, text, at, side);
export function cutUnit(w, u, d) { u.hp -= d; if (u.kind !== 'army' && u.kind !== 'fleet') u.hp = Math.max(4, u.hp); if (u.kind === 'sam' && u.hp <= 30) u.off = true; }
export function gone(w) { const b = w.board; for (const u of b.units.filter((x) => (x.kind === 'army' || x.kind === 'fleet') && x.hp <= 0)) destroyed(w, u); b.units = b.units.filter((x) => (x.kind !== 'army' && x.kind !== 'fleet') || x.hp > 0); }
// (w.mod: a war may make a side stronger or stubborner: hungary.js)
const modOf = (w, k, side) => ((w.mod && w.mod[k]) || {})[side] ?? 1;
export function morale(w, side, d) { if (d < 0) d *= modOf(w, 'grit', side); const P = w.powers[side]; if (P && !P.out) P.morale = clamp((P.morale ?? 100) + d, 0, 100); }

// ------------------------------------------------------------------ a day of the war
const dirTo = (a, b) => { const c = Math.max(0.15, Math.cos(a.lat * D2R)), x = dlon(b.lon, a.lon) * c, y = b.lat - a.lat, d = Math.hypot(x, y) || 1; return { x: x / d, y: y / d, c }; };
const turnDir = (d, deg) => { const a = deg * D2R, s = Math.sin(a), k = Math.cos(a); return { x: d.x * k - d.y * s, y: d.x * s + d.y * k, c: d.c }; };
// a step of `dist` degrees, round obstacles (armies stay on land, fleets on water, nobody stands on top of another)
function stepUnit(b, u, dir, dist) {
  if (dist < 0.02) return false;
  for (const a of [0, 25, -25, 50, -50, 80, -80]) {
    const d = turnDir(dir, a), lon = wrapLon(u.lon + d.x * dist / d.c), lat = clamp(u.lat + d.y * dist, -56, 81), land = isLandAt(lon, lat);
    if (land !== (u.kind === 'army')) continue;
    if (u.kind === 'fleet' && !openSea(lon, lat)) continue;
    if (b.units.some((o) => o !== u && (o.kind === u.kind) && distDeg({ lon, lat }, o) < 0.62)) continue;
    u.lon = lon; u.lat = lat;
    return true;
  }
  return false;
}
const openSea = (lon, lat) => [[0.45, 0], [-0.45, 0], [0, 0.3], [0, -0.3]].every(([x, y]) => !isLandAt(lon + x / Math.max(0.2, Math.cos(lat * D2R)) * 0.6, lat + y));
const QUAL = { us: 1.1, eu: 1.0, ru: 1.0, cn: 1.0 };
const sup = (b, front, side) => { const s = b.support[`${front}:${side}`]; return s ? s.v : 0; };
export function addSupport(b, front, side, v, days) { b.support[`${front}:${side}`] = { v: clamp((sup(b, front, side) || 0) + v, -0.5, 0.8), t: days }; }
// how hard a unit hits today: its strength, the army's quality, the air support, an offensive, its supply base
function power(w, u) {
  const b = w.board, base = b.units.some((x) => x.kind === 'airbase' && x.side === u.side && x.front === u.front && working(x));
  const off = b.offensive && b.offensive.front === u.front && b.offensive.side === u.side ? 0.28 : 0;
  return Math.max(4, u.hp) * QUAL[u.side] * (u.front === w.home && w.day < 20 ? Math.min(1.2, modOf(w, 'home', u.side)) : modOf(w, u.front === w.home ? 'home' : 'might', u.side)) * (1 + sup(b, u.front, u.side) + off + (base ? 0.1 : -0.12));
}

export function stepBoard(w) {
  const b = w.board && w.board.v === 2 ? w.board : boardOf(w);
  if (!GEO.ready) { b.owed = (b.owed || 0) + 1; return; }         // the map is not loaded: made up for when it is
  b.day = w.day;
  if (!w.started || w.over) return;
  for (const k of Object.keys(b.support)) if (--b.support[k].t <= 0) delete b.support[k];
  // the units of a power that gave up or lost its air force go home
  const outs = b.units.filter((u) => w.powers[u.side].out);
  if (outs.length) { b.units = b.units.filter((u) => !w.powers[u.side].out); b.raids = b.raids.filter((r) => !w.powers[r.side].out && !w.powers[r.tside].out); }
  offensives(w);
  for (const u of b.units) if (u.kind === 'army' || u.kind === 'fleet') u.st = 'hold';
  landDay(w);
  seaDay(w);
  raidDay(w);
  basesDay(w);
  arrivals(w);
  for (const id of Object.keys(POWERS)) if (!w.powers[id].out) morale(w, id, 0.12);
  surrenders(w);
  if (!b.order || orderStale(w)) pickOrder(w);
}

// every week or so somebody starts an offensive
function offensives(w) {
  const b = w.board;
  if (b.offensive && (w.day > b.offensive.until || w.powers[b.offensive.side].out)) b.offensive = null;
  if (b.offensive || w.day < 2 || rnd(b) > 0.24) return;
  const cand = [];
  for (const f of FRONTS) for (const s of f.sides) {
    if (w.powers[s].out || s === w.player) continue;
    const kind = b.units.some((u) => u.front === f.id && u.side === s && u.kind === 'army') ? 'army' : 'fleet';
    const mine = b.units.filter((u) => u.front === f.id && u.side === s && u.kind === kind && u.hp > 45);
    const foes = b.units.filter((u) => u.front === f.id && u.kind === kind && atWar(w, s, u.side));
    if (mine.length && foes.length) cand.push({ front: f.id, side: s, kind });
  }
  if (!cand.length) return;
  const near = w.home && rnd(b) < 0.5 ? cand.filter((x) => x.front === w.home) : [], c = near[0] || cand[Math.floor(rnd(b) * cand.length)];
  b.offensive = { ...c, from: w.day, until: w.day + 4 + Math.floor(rnd(b) * 3) };
  const at = b.units.find((u) => u.front === c.front && u.side === c.side && u.kind === c.kind);
  news(w, 'offensive', `${cap1(ADJ[c.side])} nagyoffenzíva ${FRONT_IN[c.front]}!`, at, c.side);
}

function landDay(w) {
  const b = w.board, A = b.units.filter((u) => u.kind === 'army'), hit = new Map(), plan = new Map();
  const add = (u, d) => hit.set(u.id, (hit.get(u.id) || 0) + d);
  for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) {
    const u = A[i], v = A[j];
    if (!atWar(w, u.side, v.side)) continue;
    const d = distDeg(u, v);
    if (d > 3.1) continue;
    const near = clamp((3.1 - d) / 1.6, 0.25, 1), pu = power(w, u) * (0.75 + rnd(b) * 0.5), pv = power(w, v) * (0.75 + rnd(b) * 0.5), k = (pu - pv) / (pu + pv);
    // an army that pulls back out of the line loses little
    add(v, (v.back ? 1.5 : 5) * near * pu / (pu + pv)); add(u, (u.back ? 1.5 : 5) * near * pv / (pu + pv));
    u.st = v.st = 'fight';
    // the stronger one pushes: it goes forward, the other one gives ground
    const s = clamp(k * 0.75, -0.34, 0.34) * near, du = dirTo(u, v), dv = dirTo(v, u);
    const pl = (x, dir, m) => { const p = plan.get(x.id) || { x: 0, y: 0, c: dir.c }; p.x += dir.x * m; p.y += dir.y * m; plan.set(x.id, p); };
    pl(u, du, s > 0 && d < 0.95 ? s * 0.2 : s); pl(v, dv, s < 0 && d < 0.95 ? -s * 0.2 : -s);
  }
  for (const u of A) {
    const p = plan.get(u.id), base = b.units.find((x) => x.kind === 'airbase' && x.side === u.side && x.front === u.front && working(x));
    if (p) u.hp = Math.min(100, u.hp + (base ? 1.9 : 0.6));                    // supplies reach the line, too
    if (u.back && u.hp > 58) u.back = false; else if (u.hp < 28) u.back = true;     // beaten: out of the line until it is refitted
    if (u.back) {
      const foe = A.filter((v) => atWar(w, u.side, v.side)).sort((x, y) => distDeg(u, x) - distDeg(u, y))[0];
      if (foe && distDeg(u, foe) < 2.6) stepUnit(b, u, turnDir(dirTo(u, foe), 180), 0.34);
      u.hp = Math.min(100, u.hp + 2.2); u.st = 'retreat';
      continue;
    }
    if (p) {
      const m = Math.hypot(p.x, p.y);
      if (m > 0.02) { if (stepUnit(b, u, { x: p.x / m, y: p.y / m, c: p.c }, Math.min(0.36, m)) && m > 0.1) u.st = 'fight'; }
    } else {
      // nobody in the way: on to the nearest enemy base of the front, or back to the old line
      const goal = b.units.filter((x) => x.kind === 'airbase' && x.front === u.front && atWar(w, u.side, x.side)).sort((x, y) => distDeg(u, x) - distDeg(u, y))[0];
      if (goal && u.hp > 62 && distDeg(u, goal) < 6 && distDeg(u, goal) > 0.3) { if (stepUnit(b, u, dirTo(u, goal), 0.24)) u.st = 'advance'; }
      else if (!goal && distDeg(u, u.home) > 0.6) stepUnit(b, u, dirTo(u, u.home), 0.2);
      u.hp = Math.min(100, u.hp + 2.5);
    }
  }
  for (const u of A) u.hp -= (hit.get(u.id) || 0) + (u.para ? 4.5 : 0);          // (paratroopers get no supplies)
  // the ground: every cell near the fighting belongs to the nearest army
  const live = A.filter((u) => u.hp > 0), took = {};
  for (const u of live) {
    if (!live.some((v) => atWar(w, u.side, v.side) && distDeg(u, v) < 5) && u.st !== 'advance') continue;
    const others = live.filter((v) => v !== u && distDeg(u, v) < 4);
    const n = paint(b, u.lon, u.lat, 1.3, u.side, (o, x, y) => {
      if (o === 0) return false;                                        // neutral countries are left alone
      const os = PNAME[o];
      if (os && !atWar(w, u.side, os)) return false;
      const d = distDeg({ lon: x, lat: y }, u);
      return !others.some((v) => distDeg({ lon: x, lat: y }, v) < d + (v.side === u.side ? 0 : 0.14));
    });
    if (n) took[`${u.front}:${u.side}`] = (took[`${u.front}:${u.side}`] || 0) + n;
  }
  for (const [k, n] of Object.entries(took)) if (n >= 7) {
    const [f, s] = k.split(':'), u = live.find((x) => x.front === f && x.side === s);
    if (rnd(b) < 0.4) news(w, 'advance', `${cap1(ADJ[s])} előretörés ${FRONT_IN[f]}: ${Math.round(n * 0.7) * 1000} km² elfoglalva`, u, s);
  }
  for (const u of A) if (u.hp <= 0) destroyed(w, u);
  b.units = b.units.filter((u) => u.kind !== 'army' || u.hp > 0);
  // a base with enemy troops at the fence and nobody to defend it falls
  for (const x of b.units.filter((q) => q.kind === 'airbase' || q.kind === 'sam')) {
    const foe = b.units.find((u) => u.kind === 'army' && !u.para && atWar(w, u.side, x.side) && distDeg(u, x) < 0.55);
    if (!foe || b.units.some((u) => u.kind === 'army' && u.side === x.side && distDeg(u, x) < 0.8)) continue;
    x.hp -= 34;
    if (x.hp > 0) continue;
    if (x.kind === 'sam') { news(w, 'lost', `${cap1(ADJ[foe.side])} csapatok felszámolták: ${x.name}`, x, foe.side); morale(w, x.side, -2); continue; }
    const was = x.side;
    x.side = foe.side; x.hp = 40; x.heavy = false; x.off = true;
    paint(b, x.lon, x.lat, 0.8, foe.side, (o) => o !== 0);
    morale(w, was, -9); morale(w, foe.side, 4);
    news(w, 'captured', `ELESETT: ${x.name} légibázis – ${ADJ[foe.side]} kézen!`, x, foe.side);
  }
  // a capital with enemy troops in it and none of ours near falls slowly; it can be freed the same way
  for (const x of b.units) {
    if (x.kind !== 'city') continue; const foe = b.units.find((u) => u.kind === 'army' && !u.para && atWar(w, u.side, x.side) && distDeg(u, x) < 0.5); if (!foe || b.units.some((u) => u.kind === 'army' && (u.side === x.side || alliedWith(w, u.side, x.side)) && distDeg(u, x) < 0.8)) continue;
    x.hp -= 16; if (x.hp > 0) continue; const was = x.side, free = foe.side === x.own || alliedWith(w, foe.side, x.own); x.side = free ? x.own : foe.side; x.hp = 45; paint(b, x.lon, x.lat, 0.6, x.side, (o) => o !== 0); morale(w, was, free ? -7 : -14); morale(w, x.side, free ? 9 : 6);
    news(w, 'captured', free ? `FELSZABADULT: ${x.name}!` : `ELESETT ${x.name.toUpperCase()}! A város ${ADJ[foe.side]} kézen.`, x, x.side);
  }
  b.units = b.units.filter((u) => u.kind !== 'sam' || u.hp > 0);
}

function seaDay(w) {
  const b = w.board, F = b.units.filter((u) => u.kind === 'fleet'), hit = new Map();
  for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) {
    const u = F[i], v = F[j];
    if (!atWar(w, u.side, v.side)) continue;
    const d = distDeg(u, v);
    if (d > 6) continue;
    const near = clamp((6 - d) / 3.5, 0.2, 1), pu = power(w, u) * (0.7 + rnd(b) * 0.6), pv = power(w, v) * (0.7 + rnd(b) * 0.6);
    hit.set(v.id, (hit.get(v.id) || 0) + (v.back ? 1.2 : 4.6) * near * pu / (pu + pv)); hit.set(u.id, (hit.get(u.id) || 0) + (u.back ? 1.2 : 4.6) * near * pv / (pu + pv));
    u.st = v.st = 'fight';
    const s = clamp((pu - pv) / (pu + pv) * 1.1, -0.45, 0.45), strong = s > 0 ? u : v, weak = s > 0 ? v : u;
    if (d > 2.4 && !strong.back) stepUnit(b, strong, dirTo(strong, weak), Math.abs(s));
    if (d < 5) stepUnit(b, weak, turnDir(dirTo(weak, strong), 180), Math.abs(s) * 0.7);
  }
  for (const u of F) {
    const h = hit.get(u.id) || 0;
    u.hp -= h;
    if (u.hp <= 0) { destroyed(w, u); continue; }
    if (u.back && u.hp > 78) u.back = false; else if (u.hp < 34) u.back = true;
    if (u.back) {                                                // badly hit: out of the fight, repairs at sea
      const foe = F.filter((v) => atWar(w, u.side, v.side)).sort((x, y) => distDeg(u, x) - distDeg(u, y))[0];
      if (foe && distDeg(u, foe) < 5) stepUnit(b, u, turnDir(dirTo(u, foe), 180), 0.6);
      u.hp = Math.min(100, u.hp + 3.2); u.st = 'repair';
    } else { if (distDeg(u, u.home) > (h ? 3.5 : 0.7)) stepUnit(b, u, dirTo(u, u.home), 0.45); u.hp = Math.min(100, u.hp + (h ? 1.7 : 4)); }
  }
  b.units = b.units.filter((u) => u.kind !== 'fleet' || u.hp > 0);
}
// an army or a fleet is gone: the other side cheers, a new one is raised in a week or two
function destroyed(w, u, by = null) {
  const b = w.board;
  if (u.para) { morale(w, u.side, -1.5); const own = b.units.filter((x) => x.front === u.front && x !== u && atWar(w, x.side, u.side) && x.kind !== 'fleet').sort((x, y) => distDeg(x, u) - distDeg(y, u))[0]; if (own && GEO.ready) paint(b, u.lon, u.lat, 0.55, own.side, (o) => o === PIDX[u.side]); news(w, 'destroyed', `Felszámolva: ${u.name}`, u, u.side); return; }
  morale(w, u.side, u.kind === 'fleet' ? -6 : -5);
  news(w, u.kind === 'fleet' ? 'sunk' : 'destroyed', u.kind === 'fleet' ? `Elsüllyedt: ${u.name} (${ADJ[u.side]})${by ? ` – ${by}` : ''}` : `Megsemmisült: ${u.name} (${ADJ[u.side]})${by ? ` – ${by}` : ''}`, u, u.side);
  b.queue.push({ side: u.side, front: u.front, kind: u.kind, day: w.day + 8 + Math.floor(rnd(b) * 6), home: u.home });
}
function arrivals(w) {
  const b = w.board, keep = [];
  for (const q of b.queue) {
    if (q.day > w.day) { keep.push(q); continue; }
    if (w.powers[q.side].out) continue;
    if (q.kind === 'awacs') { const u = { id: b.nextId++, side: q.side, kind: 'awacs', name: q.name, lon: q.home.lon, lat: q.home.lat, hp: 100, front: q.front, home: { ...q.home }, st: 'hold' }; b.units.push(u); if (sideRel(w, q.side) === 'enemy') news(w, 'repaired', `Új légtérellenőrző gép járőrözik: ${u.name}`, u, q.side); continue; }
    if (q.kind === 'sam') {                                            // a new battery takes the old place, if it is still ours
      const o = ownerAt(b, q.home.lon, q.home.lat);
      if (o && atWar(w, o, q.side)) continue;
      const u = { id: b.nextId++, side: q.side, kind: 'sam', name: q.name, lon: q.home.lon, lat: q.home.lat, hp: 60, front: q.front, home: { ...q.home }, st: 'hold' };
      b.units.push(u);
      if (sideRel(w, q.side) === 'enemy') news(w, 'repaired', `Új légvédelmi üteg a helyén: ${u.name}`, u, q.side);
      continue;
    }
    const list = (q.kind === 'fleet' ? SPARE_FLEET : SPARE_ARMY)[q.side], k = `${q.side}${q.kind}`, n = b.spare[k] = (b.spare[k] || 0) + 1;
    // it assembles at the old position if that is still its own ground, else behind its nearest base
    let at = q.home;
    if (q.kind === 'army' && ownerAt(b, at.lon, at.lat) !== q.side) {
      const base = b.units.filter((u) => u.kind === 'airbase' && u.side === q.side && u.front === q.front)[0];
      if (!base) { keep.push({ ...q, day: w.day + 5 }); continue; }
      at = { lon: base.lon + 0.4, lat: base.lat + 0.2 };
    }
    if (b.units.some((u) => u.kind === q.kind && distDeg(u, at) < 0.6)) { keep.push({ ...q, day: w.day + 2 }); continue; }
    const u = { id: b.nextId++, side: q.side, kind: q.kind, name: list[(n - 1) % list.length], lon: at.lon, lat: at.lat, hp: 65, front: q.front, home: { ...q.home }, st: 'hold' };
    b.units.push(u);
    news(w, 'arrive', `Új ${ADJ[q.side]} ${q.kind === 'fleet' ? 'kötelék' : 'csapat'} érkezett ${FRONT_IN[q.front]}: ${u.name}`, u, q.side);
  }
  b.queue = keep;
}
function basesDay(w) {
  for (const u of w.board.units) {
    if (u.kind === 'awacs') { u.hp = 100; if (sup(w.board, u.front, u.side) < 0.1) addSupport(w.board, u.front, u.side, 0.1, 2); continue; }          // (it guides their jets and guns: a steady advantage)
    if (u.kind === 'city') { u.hp = Math.min(100, u.hp + 2.2); continue; }
    if (u.kind === 'airbase' || u.kind === 'sam' || u.kind === 'factory') {
      if (u.hp <= 30) u.off = true;
      const was = working(u);
      u.hp = Math.min(100, u.hp + (u.kind === 'factory' ? 1.5 : 2.6)); if (u.off && u.hp >= 55) u.off = false;
      u.st = working(u) ? 'hold' : 'out';
      if (!was && working(u) && sideRel(w, u.side) === 'enemy' && u.kind !== 'factory') news(w, 'repaired', `Újra működik: ${u.name} (${ADJ[u.side]})`, u, u.side);
    }
  }
  // bombed factories build less (campaign.js production)
  for (const id of Object.keys(POWERS)) {
    const F = w.board.units.filter((u) => u.kind === 'factory' && u.side === id);
    if (F.length) { const miss = F.reduce((s, u) => s + (100 - u.hp), 0) / F.length / 100; w.powers[id].damage = Math.max(w.powers[id].damage || 0, clamp(miss * 0.9, 0, 0.8)); }
  }
}
function surrenders(w) {
  for (const id of Object.keys(POWERS)) {
    const P = w.powers[id];
    if (P.out || (P.morale ?? 100) >= 1) continue;
    knockOut(w, id, `${POWERS[id].name} letette a fegyvert – kiesett a háborúból!`);
    w.board.news.unshift({ day: w.day, kind: 'surrender', side: id, text: `${POWERS[id].name.toUpperCase()} MEGADTA MAGÁT` });
    for (const o of Object.keys(POWERS)) if (o !== id && atWar(w, o, id)) morale(w, o, 12);
  }
}

// ------------------------------------------------------------------ bomber raids
// what a power sends: strategic bombers, or (Europe has none) strike fighters
// the bombers of each power and how often they come (the new stealth ones are few)
export const RAIDER = { ru: ['tu95', 'tu22m', 'tu160'], cn: ['h6', 'h20'], us: ['b52', 'b1b', 'b2', 'b21'], eu: ['tornado', 'strike', 'vulcan'] };
const RAID_K = { tu95: 3, tu22m: 3, tu160: 2, h6: 5, h20: 2, b52: 3, b1b: 3, b2: 2.4, b21: 1.6, tornado: 3, strike: 2, vulcan: 2 };
export const RAIDER_HU = { tu95: 'Tu–95MSZ', tu22m: 'Tu–22M3', tu160: 'Tu–160M', h6: 'H–6K', h20: 'H–20', b52: 'B–52H', b1b: 'B–1B', b2: 'B–2A Spirit', b21: 'B–21A Raider', tornado: 'Tornado IDS', strike: 'Rafale csapásmérők', vulcan: 'Avro Vulcan', hunters: 'vadászgép', iskander: 'Iszkander', df17: 'DF–17', geran: 'Geran–2 drón', kh101: 'H–101 robotrepülő', cj20: 'CJ–20 robotrepülő', il76: 'Il–76 szállítógép', y20: 'Y–20 szállítógép' };
// transports with paratroopers (para.js): what gets through is a new enemy unit behind the front
export const isDrop = (t) => t === 'il76' || t === 'y20';
// a swarm: drones or cruise missiles instead of bombers (swarm.js)
export const isSwarm = (t) => t === 'geran' || t === 'kh101' || t === 'cj20';
// a stealth bomber is seen late, and the batteries on its way stop it more rarely
export const STEALTHY = { b2: 1, b21: 1, h20: 1 };
// ballistic missiles (scud.js): they cannot be shot down on the way, only their launchers before they fire
export const isBallistic = (t) => t === 'iskander' || t === 'df17';
export function pickRaider(side, r, types = RAIDER[side]) { let x = r * types.reduce((s, k) => s + (RAID_K[k] || 1), 0); return types.find((k) => (x -= RAID_K[k] || 1) <= 0) || types[0]; }
function raidDay(w) {
  const b = w.board;
  for (const s of Object.keys(POWERS)) {
    if (w.powers[s].out || b.raids.length >= 7 || rnd(b) > (s === w.player ? 0.2 : 0.14)) continue;
    const from = b.units.filter((u) => u.side === s && u.kind === 'airbase' && u.heavy && working(u));
    if (!from.length) continue;
    // bases, troops, fleets and factories within reach (70 degrees for the big ones, 25 for the strike fighters)
    const reach = s === 'eu' ? 27 : 75, list = [];
    for (const t of b.units) {
      if (!atWar(w, s, t.side) || t.hp < 25 || t.kind === 'awacs') continue;
      const base = from.reduce((x, y) => (distDeg(y, t) < distDeg(x, t) ? y : x)), d = distDeg(base, t);
      if (d > reach) continue;
      list.push({ t, base, d, k: ({ airbase: 3, fleet: 2, army: 2, factory: 1.2, sam: 0.6, city: 2.6 }[t.kind] || 1) * (t.side === w.player ? 1.25 : 1) * (1.3 - d / reach) });
    }
    if (!list.length) continue;
    let x = rnd(b) * list.reduce((q, e) => q + e.k, 0);
    const pick = list.find((e) => (x -= e.k) <= 0) || list[0], types = RAIDER[s];
    // the shorter their way, the sooner they are there; the Bears of the far bases need two days
    launchRaid(w, s, pick.base, pick.t, pickRaider(s, rnd(b), types), pick.d > 30 ? 2 : 1);
  }
  // Russia and China also send swarms at what is near their front bases: many cheap drones, or cruise missiles
  for (const s of ['ru', 'cn']) {
    if (w.powers[s].out || b.raids.length >= 7 || b.raids.some((r) => r.side === s && isSwarm(r.type)) || rnd(b) > 0.13) continue;
    const from = b.units.filter((u) => u.side === s && u.kind === 'airbase' && working(u)), list = [];
    for (const t of b.units) { if (!atWar(w, s, t.side) || t.hp < 25 || !['airbase', 'factory', 'fleet', 'army', 'city'].includes(t.kind)) continue; const base = from.reduce((x, y) => (!x || distDeg(y, t) < distDeg(x, t) ? y : x), null), d = base ? distDeg(base, t) : 99; if (d < 17) list.push({ t, base, k: { airbase: 3, factory: 1.6, fleet: 1.2, army: 1, city: 2.6 }[t.kind] * (t.side === w.player ? 1.5 : 1) }); }
    if (!list.length) continue;
    let x = rnd(b) * list.reduce((q, e) => q + e.k, 0); const pick = list.find((e) => (x -= e.k) <= 0) || list[0];
    launchRaid(w, s, pick.base, pick.t, s === 'cn' ? 'cj20' : rnd(b) < 0.62 && pick.t.kind !== 'fleet' ? 'geran' : 'kh101', 1);
  }
  for (const s of ['ru', 'cn']) {
    if (w.powers[s].out || b.raids.length >= 7 || b.raids.some((r) => isDrop(r.type)) || b.units.some((u) => u.para && u.side === s) || rnd(b) > 0.05) continue;
    const from = b.units.filter((u) => u.side === s && u.kind === 'airbase' && working(u)), list = [];
    for (const t of b.units) { if (!atWar(w, s, t.side) || t.hp < 25 || !t.front || !['airbase', 'army', 'sam'].includes(t.kind) || !isLandAt(t.lon, t.lat)) continue; const base = from.reduce((x, y) => (!x || distDeg(y, t) < distDeg(x, t) ? y : x), null), d = base ? distDeg(base, t) : 99; if (d < 14 && d > 1.2) list.push({ t, base, k: t.side === w.player ? 1.5 : 1 }); }
    if (!list.length) continue;
    let x = rnd(b) * list.reduce((q, e) => q + e.k, 0); const pick = list.find((e) => (x -= e.k) <= 0) || list[0]; launchRaid(w, s, pick.base, pick.t, s === 'cn' ? 'y20' : 'il76', 1);
  }
  // ballistic missiles: the launchers drive out near the front, two days later they fire
  for (const s of ['ru', 'cn']) {
    if (w.powers[s].out || b.raids.length >= 7 || b.raids.some((r) => isBallistic(r.type)) || w.day < 4 || rnd(b) > 0.05) continue;
    const L = b.units.filter((t) => atWar(w, s, t.side) && t.hp >= 25 && t.front && ['airbase', 'factory', 'army'].includes(t.kind)).map((t) => ({ t, base: b.units.filter((u) => u.side === s && u.kind === 'airbase' && u.front === t.front && working(u))[0] })).filter((x) => x.base && distDeg(x.base, x.t) < 14);
    let x = rnd(b) * L.reduce((q, e) => q + (e.t.side === w.player ? 2 : 1), 0); const e = L.find((q) => (x -= q.t.side === w.player ? 2 : 1) <= 0); if (!e) continue;
    const r = launchRaid(w, s, e.base, e.t, s === 'cn' ? 'df17' : 'iskander', 2), d = dirTo(e.base, e.t);
    for (const k of [0.9, 0.6, 0.35, 0]) { const p = { lon: wrapLon(e.base.lon + d.x * k / d.c), lat: e.base.lat + d.y * k }; if (isLandAt(p.lon, p.lat) && ownerAt(b, p.lon, p.lat) === s) { r.from = { ...p, name: s === 'cn' ? 'DF–17 indítóállás' : 'Iszkander-indítóállás' }; break; } }
    placeRaid(b, r); if (e.t.side === w.player) news(w, 'offensive', `Felderítés: ${RAIDER_HU[r.type]} indítók készülnek ${e.t.name} ellen!`, r.from, s);
  }
  // fighters after our radar planes (guard.js)
  for (const s of ['ru', 'cn']) {
    if (w.powers[s].out || b.raids.length >= 7 || b.raids.some((r) => r.type === 'hunters') || w.day < 3 || rnd(b) > 0.055) continue;
    const L = b.units.filter((t) => t.kind === 'awacs' && t.hp >= 25 && atWar(w, s, t.side)).map((t) => ({ t, base: b.units.filter((u) => u.side === s && u.kind === 'airbase' && working(u)).sort((x, y) => distDeg(x, t) - distDeg(y, t))[0] })).filter((x) => x.base && distDeg(x.base, x.t) < 17);
    if (L.length) { const x = L[Math.floor(rnd(b) * L.length)]; launchRaid(w, s, x.base, x.t, 'hunters', 2); }
  }
  for (const r of b.raids) {
    if (r.fresh) { r.fresh = false; continue; }
    if (r.pending) { if (w.day - (r.pendingDay ?? w.day) > 2) raidHits(w, r); continue; }      // an alarm never answered
    if (r.held && w.day - r.day <= 3) continue;                                                // waiting for the player's escort
    r.eta--;
    if (r.eta <= 0) raidArrives(w, r); else placeRaid(b, r);
  }
  b.raids = b.raids.filter((r) => !r.done);
}
function launchRaid(w, side, base, t, type, eta) {
  const b = w.board, r = { id: b.nextId++, side, type, n: isDrop(type) ? 4 : type === 'hunters' ? 5 : isBallistic(type) ? 4 : type === 'geran' ? 12 + Math.floor(rnd(b) * 5) : isSwarm(type) ? 7 + Math.floor(rnd(b) * 3) : type === 'strike' || type === 'tornado' ? 4 : type === 'b2' || type === 'b21' || type === 'h20' ? 2 : 3, from: { lon: base.lon, lat: base.lat, name: base.name }, to: { lon: t.lon, lat: t.lat }, target: t.id, tside: t.side, tname: t.name, front: t.front, eta, total: eta + 1, day: w.day, fresh: true };
  placeRaid(b, r); b.raids.push(r);
  if (t.kind === 'city') news(w, 'offensive', `${isSwarm(type) ? (type === 'geran' ? 'Drónraj' : 'Robotrepülők') : 'Bombázók'} tart${isSwarm(type) && type === 'geran' ? '' : 'anak'} ${t.name} felé!`, t, side);
  if (side === w.player) r.held = true;                          // our own bombers wait for an escort for a while
  return r;
}
function placeRaid(b, r) {
  const t = unitOf(b, r.target); if (t) { r.to.lon = t.lon; r.to.lat = t.lat; }
  if (isBallistic(r.type)) { r.lon = r.from.lon; r.lat = r.from.lat; return; }          // (they stand where they fire from)
  const k = clamp(1 - (r.eta + 0.35) / r.total, 0.12, 0.9);
  r.lon = wrapLon(r.from.lon + dlon(r.to.lon, r.from.lon) * k); r.lat = r.from.lat + (r.to.lat - r.from.lat) * k;
}
// at the target: the batteries near it shoot first
function raidArrives(w, r) {
  const b = w.board, t = unitOf(b, r.target);
  if (!t || !atWar(w, r.side, r.tside)) { r.done = true; return; }
  const guards = b.units.filter((u) => u.kind === 'sam' && u.side === t.side && working(u) && distDeg(u, t) < 2.4).length + (t.kind === 'fleet' ? 1 : 0);
  if (rnd(b) < (r.type === 'hunters' ? 0.62 : isBallistic(r.type) ? 0.08 + 0.2 * guards : 0.2 + 0.22 * guards) * (STEALTHY[r.type] ? 0.45 : 1)) {
    r.done = true;
    if (t.side === w.player || r.side === w.player || rnd(b) < 0.4) news(w, 'raidstop', `Légvédelem: ${ADJ[r.side]} ${isSwarm(r.type) ? 'drónokat lőttek le' : isDrop(r.type) ? 'szállítógépeket állítottak meg' : r.type === 'hunters' ? 'vadászokat vertek vissza' : isBallistic(r.type) ? 'ballisztikus rakétákat lőttek le' : 'bombázókat állítottak meg'} ${t.name} előtt`, t, t.side);
    morale(w, r.side, -1);
    return;
  }
  raidHits(w, r);
}
// paratroopers on the ground: a new, weak unit beside the target, with a little land round it
function landTroops(w, r, t, share) {
  const b = w.board, d = dirTo(t, r.from); let at = null;
  for (const [k, a] of [[0.75, 0], [0.75, 50], [0.75, -50], [1.05, 0], [0.75, 110], [0.75, -110], [0.75, 180]]) { const q = turnDir(d, a), p = { lon: wrapLon(t.lon + q.x * k / q.c), lat: t.lat + q.y * k }; if (isLandAt(p.lon, p.lat) && !b.units.some((o) => o.kind === 'army' && distDeg(o, p) < 0.5)) { at = p; break; } }
  if (!at || share < 0.3) { news(w, 'raidstop', `A leugrott ${ADJ[r.side]} ejtőernyősöket elfogták ${t.name} közelében`, t, t.side); return; }
  const n = b.units.filter((u) => /légideszant-zászlóalj/i.test(u.name) && u.side === r.side).length + 1;
  b.units.push({ id: b.nextId++, side: r.side, kind: 'army', name: `${n}. ${ADJ[r.side]} légideszant-zászlóalj`, lon: at.lon, lat: at.lat, hp: Math.round(18 + 22 * share), front: t.front, home: { ...at }, st: 'hold', para: true });
  if (GEO.ready) paint(b, at.lon, at.lat, 0.4, r.side, () => true);
  t.hp = Math.max(8, t.hp - 7 * share); morale(w, t.side, -0.8); news(w, 'arrive', `${cap1(ADJ[r.side])} ejtőernyősök szálltak le ${t.name} mellett!`, at, r.side);
}
function raidHits(w, r, share = 1) {
  const b = w.board, t = unitOf(b, r.target);
  r.done = true;
  if (!t) return;
  if (isDrop(r.type)) { landTroops(w, r, t, share); return; }
  if (r.type === 'hunters') {          // our radar plane is down: that front is blind until the next one comes
    b.units = b.units.filter((u) => u !== t); b.queue.push({ side: t.side, front: t.front, kind: 'awacs', day: w.day + 14, home: t.home, name: t.name });
    delete b.support[`${t.front}:${t.side}`]; addSupport(b, t.front, t.side, -0.15, 6); morale(w, t.side, -1.2); news(w, 'lost', `${cap1(ADJ[r.side])} vadászok lelőtték: ${t.name}`, t, r.side); return;
  }
  const d = (30 + rnd(b) * 22) * (isSwarm(r.type) ? 0.62 : isBallistic(r.type) ? 1.3 : 1);
  t.hp -= d;
  morale(w, t.side, t.kind === 'city' ? -4 * share : t.kind === 'factory' ? -3 : -1.5);
  news(w, 'bombed', isBallistic(r.type) ? `${cap1(ADJ[r.side])} ${RAIDER_HU[r.type]} rakéták csapódtak be: ${t.name}` : isSwarm(r.type) ? `${cap1(ADJ[r.side])} ${r.type === 'geran' ? 'drónraj' : 'robotrepülők'} találta el: ${t.name}` : `${cap1(ADJ[r.side])} bombázók (${RAIDER_HU[r.type]}) találták el: ${t.name}`, t, r.side);
  if (t.kind === 'city' && t.hp < 25) t.hp = 25;          // (a city is not wiped out)
  if (t.hp <= 0) {
    if (t.kind === 'army' || t.kind === 'fleet') { destroyed(w, t); b.units = b.units.filter((u) => u !== t); } else if (t.kind === 'sam') b.units = b.units.filter((u) => u !== t);
    else t.hp = 5;
  }
}
// a fresh raid at the player's own units (the career sounds the klaxon for it); the raid waits for the answer
export function raidOnPlayer(w) {
  const b = w.board; if (!b || !b.raids) return null;
  return b.raids.find((r) => !r.pending && !r.done && r.tside === w.player && r.type !== 'hunters' && !isBallistic(r.type) && r.eta <= 1 && (!w.guard || w.guard.includes(r.front)) && atWar(w, w.player, r.side) && unitOf(b, r.target)) || null;
}
// an interception decides a raid: the share of the bombers that got through (0 = none) sets the damage
export function resolveRaid(w, id, through) {
  const b = w.board, r = b && b.raids.find((x) => x.id === id);
  if (!r) return null;
  const t = unitOf(b, r.target);
  if (through <= 0) {
    r.done = true; morale(w, r.side, t && t.kind === 'city' ? -4 : -3); if (t && t.kind === 'city') morale(w, t.side, 2.5);
    news(w, 'raidstop', `Elfogtátok ${r.side === 'cn' ? 'a' : 'az'} ${ADJ[r.side]} ${isSwarm(r.type) ? (r.type === 'geran' ? 'drónrajt' : 'robotrepülőket') : isDrop(r.type) ? 'szállítógépeket' : r.type === 'hunters' ? 'vadászokat' : isBallistic(r.type) ? 'rakétaindítókat' : 'bombázókat'} – ${t ? t.name : 'a cél'} megmenekült`, t || r, w.player);
  } else if (t) {
    const hp0 = t.hp;
    raidHits(w, r, through); if (isDrop(r.type) || r.type === 'hunters') { /* (the men who jumped are the damage; a radar plane is down or not) */ } else if (through < 1) t.hp = Math.min(hp0, t.hp + (hp0 - t.hp) * (1 - through) * 0.8);
  } else r.done = true;
  b.raids = b.raids.filter((x) => !x.done);
  return t;
}

// ------------------------------------------------------------------ what the player's sortie does to the board
// m: the mission (m.war = { type, unit, raid, front }), r: its result.  Returns lines for the report, and leaves
// the effect in b.fx for the map to show when it opens again.
export function applySortie(w, m, r) {
  const b = boardOf(w), W = m.war || {}, lines = [], me = w.player, foe = m.foe || (W.unit && (unitOf(b, W.unit) || {}).side) || null;
  const frac = r.targets ? r.destroyed / r.targets : r.won ? 1 : 0, front = m.front || W.front, u = W.unit ? unitOf(b, W.unit) : null;
  const fx = { type: W.type, won: !!r.won, day: w.day };
  const mark = (at, dmg) => { if (at) { fx.lon = at.lon; fx.lat = at.lat; fx.name = at.name; fx.dmg = Math.round(dmg); } };
  const strike = (t, dmg) => {
    if (!t) return;
    const hp0 = t.hp;
    t.hp -= dmg; mark(t, Math.min(hp0, dmg));
    lines.push(`${t.name}: ${Math.round(hp0)}% → ${Math.max(0, Math.round(t.hp))}%`);
    if (t.hp <= 0) {
      if (t.kind === 'army' || t.kind === 'fleet') { destroyed(w, t, 'a te csapásod után'); b.units = b.units.filter((x) => x !== t); lines.push(t.kind === 'fleet' ? 'A kötelék elsüllyedt!' : 'Az ellenséges csapat megsemmisült!'); }
      else if (t.kind === 'sam') { b.units = b.units.filter((x) => x !== t); b.queue.push({ side: t.side, front: t.front, kind: 'sam', day: w.day + 12, home: t.home, name: t.name }); news(w, 'lost', `Megsemmisült: ${t.name}`, t, me); lines.push('A légvédelmi üteg megsemmisült – utánad szabadabb az ég.'); }
      else { t.hp = 6; t.off = true; news(w, 'bombed', `${t.name} üzemképtelen a csapásod után`, t, me); lines.push(t.kind === 'factory' ? 'A gyár leállt!' : 'A bázis üzemképtelen: innen egy ideig nem jönnek támadások.'); }
    } else {
      if (t.hp <= 30 && (t.kind === 'airbase' || t.kind === 'factory' || t.kind === 'sam')) { t.off = true; lines.push(`${t.name} üzemképtelen – napokig tart, mire helyreállítják.`); }
      if (r.won) news(w, 'bombed', `Sikeres csapás: ${t.name} (${ADJ[t.side]})`, t, me);
    }
  };
  if (W.type === 'cas' || W.type === 'army') {
    const mine = b.units.filter((x) => x.kind === 'army' && x.front === front && (x.side === me || alliedWith(w, me, x.side)) && (!u || distDeg(x, u) < 5));
    strike(u, r.won ? 26 + 30 * frac : 28 * frac);
    if (r.won) { addSupport(b, front, me, 0.35, 4); for (const x of mine) { x.hp = Math.min(100, x.hp + 9); if (x.side !== me) addSupport(b, front, x.side, 0.35, 4); } if (mine.length) lines.push('A csapataink fellélegeztek: néhány napig erősebben támadnak itt.'); }
  } else if (W.type === 'airbase' || W.type === 'naval' || W.type === 'factory') {
    strike(u, r.won ? 38 + 34 * frac : 40 * frac);
    if (u && W.type === 'airbase' && !working(u)) for (const x of b.raids) if (x.from.name === u.name && !x.pending) x.done = true;
    if (u && W.type === 'factory') { morale(w, u.side, -5 * frac); }
    b.raids = b.raids.filter((x) => !x.done);
  } else if (W.type === 'scud') {
    const through = r.bombers ? r.bombersThrough / r.bombers : r.won ? 0 : 1, t = resolveRaid(w, W.raid, through);
    if (t) { mark(t, 0); lines.push(through <= 0 ? `Egyetlen rakéta sem indult el – ${t.name} épen maradt.` : `${r.bombersThrough} rakéta becsapódott: ${t.name} most ${Math.max(0, Math.round(t.hp))}%-on áll.`); }
    if (r.won) { addSupport(b, front, me, 0.2, 4); lines.push('Az indítóik odavannak: egy ideig nem jön több ballisztikus rakéta ezen a fronton.'); }
  } else if (W.type === 'sead') {
    strike(u, r.won ? 101 : 70 * frac);
    if (r.won) { addSupport(b, front, me, 0.15, 4); }
  } else if (W.type === 'awacs') {
    if (r.won && u) {
      mark(u, 100); b.units = b.units.filter((x) => x !== u); b.queue.push({ side: u.side, front: u.front, kind: 'awacs', day: w.day + 18, home: u.home, name: u.name });
      delete b.support[`${front}:${u.side}`]; addSupport(b, front, u.side, -0.3, 10); addSupport(b, front, me, 0.15, 6); morale(w, u.side, -4);
      news(w, 'lost', `Lelőttétek: ${u.name}`, u, me); lines.push(`${u.name} lelőve!`, 'Az ellenség ezen a fronton vak: 10 napig gyengébb a támogatása, és kevesebb vadász vár rátok.');
    } else if (u) lines.push(`${u.name} megmenekült, tovább figyel.`);
  } else if (W.type === 'intercept') {
    const rt = (b.raids.find((x) => x.id === W.raid) || {}).type, dp = isDrop(rt), who = isSwarm(rt) ? 'támadó' : 'bombázó', through = r.bombers ? r.bombersThrough / r.bombers : r.won ? 0 : 1, t = resolveRaid(w, W.raid, through);
    if (t && rt === 'hunters') { mark(t, 0); lines.push(through <= 0 ? `${t.name} a helyén maradt: továbbra is ő irányítja a vadászainkat ezen a fronton.` : `${t.name} odaveszett: két hétig vakon repülünk ezen a fronton.`); if (through <= 0) addSupport(b, front, me, 0.2, 5); }
    else if (t) { mark(t, 0); lines.push(dp ? (through <= 0 ? 'Egyetlen ejtőernyős sem jutott földet.' : through < 0.3 ? 'Aki leugrott, azt a gyalogságunk elfogta.' : `Ellenséges légideszant szállt le ${t.name} mellett – ki kell szorítani onnan.`) : through <= 0 ? `Egyetlen ${who} sem jutott át – ${t.name} épen maradt.` : `A ${who}k ${Math.round(through * 100)}%-a átjutott: ${t.name} most ${Math.max(0, Math.round(t.hp))}%-os.`); }
  } else if (W.type === 'escort') {
    const q = b.raids.find((x) => x.id === W.raid), t = q && unitOf(b, q.target);
    if (q && t) {
      const alive = r.bombers ? (r.bombers - r.bombersLost) / r.bombers : r.won ? 1 : 0;
      q.done = true; if (alive > 0) strike(t, 62 * alive); else lines.push('A bombázóink odavesztek, a cél érintetlen.');
      b.raids = b.raids.filter((x) => !x.done);
    }
  } else {                                                       // an air battle: air superiority for a few days
    const foes = FRONTS.find((f) => f.id === front);
    if (r.won) { addSupport(b, front, me, 0.2, 3); lines.push(`Légi fölény ${FRONT_IN[front] || 'a fronton'}: 3 napig erősebb a szárazföldi és tengeri támogatás.`); if (foes) for (const s of foes.sides) if (atWar(w, me, s)) addSupport(b, front, s, -0.12, 3); }
  }
  if (r.city) { if (r.city.hit.length) lines.push(`Találat érte: ${r.city.hit.join(', ')}.`); else if (r.won) { addSupport(b, front, me, 0.15, 4); lines.push(`Egyetlen nevezetesség sem sérült meg. ${r.city.name} népe kitart: nőtt a harci kedv.`); } }
  if (foe && atWar(w, me, foe)) morale(w, foe, r.won ? -3.4 : -0.6);
  if (r.won) { morale(w, me, 0.7); b.done++; } else morale(w, me, -1);
  b.fx = fx;
  if (b.order && sameOrder(b.order, W)) { b.order.done = true; }
  return { lines, fx };
}
const sameOrder = (o, W) => o.type === W.type && (o.unit || null) === (W.unit || null) && (o.raid || null) === (W.raid || null) && (o.unit || o.raid || o.front === W.front);

// ------------------------------------------------------------------ what can be flown
// the missions a unit (or a front) offers the player: [{ type, unit, raid, front, foe }]
export function optionsFor(w, u) {
  const b = w.board, rel = sideRel(w, u.side), out = [], me = w.player;
  const foesNear = (x, r) => b.units.filter((v) => v.kind === x.kind && atWar(w, me, v.side) && distDeg(v, x) < r).sort((p, q) => distDeg(p, x) - distDeg(q, x));
  if (rel === 'enemy') {
    if (u.kind === 'army') out.push({ type: b.units.some((v) => v.kind === 'army' && (v.side === me || alliedWith(w, me, v.side)) && distDeg(v, u) < 3) ? 'cas' : 'army', unit: u.id });
    if (u.kind === 'airbase') out.push({ type: 'airbase', unit: u.id });
    if (u.kind === 'fleet') out.push({ type: 'naval', unit: u.id });
    if (u.kind === 'sam') out.push({ type: 'sead', unit: u.id });
    if (u.kind === 'awacs') out.push({ type: 'awacs', unit: u.id });
    if (u.kind === 'factory') out.push({ type: 'factory', unit: u.id });
  } else if (rel !== 'truce') {
    if (u.kind === 'army') { const f = foesNear(u, 4)[0]; if (f) out.push({ type: 'cas', unit: f.id }); }
    if (u.kind === 'fleet') { const f = foesNear(u, 8)[0]; if (f) out.push({ type: 'naval', unit: f.id }); }
  }
  return out.map((o) => ({ front: u.front || nearFront(u), foe: (unitOf(b, o.unit) || u).side, ...o }));
}
export const nearFront = (p) => FRONTS.reduce((a, f) => (distDeg(p, f) < distDeg(p, a) ? f : a)).id;
export const enemiesAt = (w, front) => (frontOf(front) ? frontOf(front).sides : []).filter((s) => atWar(w, w.player, s) && !w.powers[s].out);
// may the player fly there: his own side fights on the front, or an ally he helps
export const openFront = (w, f) => enemiesAt(w, f.id).length > 0 && (f.sides.includes(w.player) || f.sides.some((s) => s !== w.player && alliedWith(w, w.player, s)));

// the order of the day: what the high command wants most (worth more); a new one when it is done or out of date
export function pickOrder(w, navy = !!w.navy) {
  const b = w.board, me = w.player, cand = [], ok = (f) => { const x = frontOf(f); return x && openFront(w, x) && (!navy || x.sea); };
  const add = (k, o) => cand.push({ k: k * (0.75 + rnd(b) * 0.5), o });
  if (FLAGS.escort) for (const r of b.raids) if (r.held && r.side === me && (!navy || (unitOf(b, r.target) || {}).kind === 'fleet')) add(2.4, { type: 'escort', raid: r.id, front: r.front || nearFront(r.to), foe: r.tside });
  if (!navy) for (const r of b.raids) if (isBallistic(r.type) && r.tside === me) add(2.8, { type: 'scud', raid: r.id, front: r.front || nearFront(r.to), foe: r.side });
  if (!navy) for (const r of b.raids) if (r.type === 'hunters' && r.tside === me) add(2.2, { type: 'intercept', raid: r.id, front: r.front || nearFront(r.to), foe: r.side });
  if (!navy) for (const r of b.raids) { const t = unitOf(b, r.target); if (t && t.kind === 'city' && !r.done && sideRel(w, t.side) !== 'enemy' && atWar(w, me, r.side) && ok(t.front)) add(3, { type: 'intercept', raid: r.id, front: t.front, foe: r.side }); }          // (a capital in danger)
  for (const u of b.units) {
    if (!u.front || !ok(u.front)) continue;
    const rel = sideRel(w, u.side);
    if (rel === 'enemy') {
      if (u.kind === 'army' && !navy) { const own = b.units.find((v) => v.kind === 'army' && v.side === me && distDeg(v, u) < 3); if (own) add(own.hp < 55 ? 3 : 1.7, { type: 'cas', unit: u.id, front: u.front, foe: u.side }); }
      if (u.kind === 'fleet') { const own = b.units.find((v) => v.kind === 'fleet' && v.side === me && distDeg(v, u) < 9); if (own) add(own.hp < 55 ? 2.8 : 1.6, { type: 'naval', unit: u.id, front: u.front, foe: u.side }); }
      if (u.kind === 'airbase' && working(u)) add(1.2, { type: 'airbase', unit: u.id, front: u.front, foe: u.side });
      if (u.kind === 'awacs' && !navy) add(0.8, { type: 'awacs', unit: u.id, front: u.front, foe: u.side });
      if (u.kind === 'sam' && working(u)) add(1.0, { type: 'sead', unit: u.id, front: u.front, foe: u.side });
    }
  }
  for (const f of FRONTS) if (ok(f.id)) { const e = enemiesAt(w, f.id); add(b.offensive && b.offensive.front === f.id ? 2.3 : 1.1, { type: 'air', front: f.id, foe: e[Math.floor(rnd(b) * e.length)] }); }
  if (w.guard) for (const c of cand) if (w.guard.includes(c.o.front)) c.k *= c.o.front === w.home ? 1.7 : 1.3;          // (near home first)
  if (w.day < 1) for (const c of cand) if (c.o.type === 'air') c.k *= (w.home ? [w.home] : ['baltic', 'arctic', 'atlantic', 'poland']).includes(c.o.front) ? 9 : 1;        // the first order is an air battle near home: what the training was for
  cand.sort((x, y) => y.k - x.k);
  b.order = cand.length ? { ...cand[0].o, day: w.day } : null;
  return b.order;
}
export function orderStale(w) {
  const b = w.board, o = b.order;
  if (!o || o.done || w.day - o.day > 5) return true;
  if (o.unit) { const u = unitOf(b, o.unit); return !u || !atWar(w, w.player, u.side) || (u.kind !== 'army' && u.kind !== 'fleet' && !working(u)); }
  if (o.raid) return !b.raids.some((r) => r.id === o.raid);
  return !enemiesAt(w, o.front).length;
}
// the balance of a front for the list at the side: how strong each side stands there
export function balanceOf(w, front) {
  const b = w.board, out = {};
  for (const u of b.units) if (u.front === front && u.kind !== 'factory') out[u.side] = (out[u.side] || 0) + u.hp * ({ army: 1, fleet: 1.2, airbase: 0.5, sam: 0.3 }[u.kind] || 0);
  return out;
}
// ground held: share of the start (percent)
export function landShare(b) {
  const n = [0, 0, 0, 0, 0, 0], n0 = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < GW * GH; i++) { const g = GEO.base[i]; if (g === SEA) continue; const c = Math.cos((LAT1 - (Math.floor(i / GW) + 0.5) * CELL) * D2R); n0[g] += c; n[b.cap[i] !== undefined ? b.cap[i] : g] += c; }
  return Object.fromEntries(Object.entries(PIDX).map(([s, k]) => [s, n0[k] ? n[k] / n0[k] : 1]));
}
