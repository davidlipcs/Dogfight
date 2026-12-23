// The kinds of missions the war map offers: names, words for the card, the three star goals, the jets that suit them
// - and how many stars a finished sortie earned.  (The flying itself: mission.js, strike.js, sortie.js.)
import { POWERS } from './campaign.js';
import { ADJ, FRONT_IN, RAIDER_HU, unitOf, distDeg, working } from './warboard.js';

const home = 'Hozd haza a gépet épen (legalább 60%)';
export const MISSIONS = {
  air: { name: 'Légi csata', icon: '✈', kind: 'air', rec: ['f22', 'f15', 'f35'], goals: ['Tisztítsd meg a légteret', 'Legalább 2 saját légi győzelem', home],
    desc: (c) => `Ellenséges vadászok ${c.where}. Szerezzétek meg a légi fölényt: utána a csapataink napokig erősebb támogatást kapnak.` },
  cas: { name: 'Csapataink támogatása', icon: '🛡', kind: 'strike', rec: ['f16', 'f35', 'fa18'], goals: ['Verjétek vissza a támadó páncélosokat', 'Legalább 4 saját harckocsi maradjon meg', home],
    desc: (c) => `A csapataink tűzharcban állnak: ${c.unit ? c.unit.name : 'ellenséges páncélosok'} támad. Üsd ki a piros harckocsikat, mielőtt áttörnek – de vigyázz, a kék jelek a mieink!` },
  army: { name: 'Csapás a csapatokra', icon: '💥', kind: 'strike', rec: ['f16', 'f35', 'fa18'], goals: ['Pusztítsd el az oszlop nagy részét', 'Ne tartson tovább 8 percnél', home],
    desc: (c) => `${c.unit ? c.unit.name : 'Ellenséges hadoszlop'} vonul a front felé. Kapd el úton, mielőtt odaér. Számíts légvédelmi gépágyúkra és rakétákra.` },
  airbase: { name: 'Légibázis támadása', icon: '💥', kind: 'strike', rec: ['f35', 'f15', 'fa18'], goals: ['Rombold le a parkoló gépek és hangárok felét', 'Semmisíts meg legalább 2 légvédelmi állást is', home],
    desc: (c) => `${c.unit ? c.unit.name : 'Az ellenséges bázis'}: a betonon bombázók és hangárok. Ha üzemképtelen, innen egy ideig nem jönnek támadások. Erős légvédelem és járőröző vadászok védik.` },
  naval: { name: 'Tengeri csapás', icon: '⚓', kind: 'strike', rec: ['fa18', 'f35', 'f15'], goals: ['Süllyeszd el a kötelék felét', 'Az első találat 5 percen belül', home],
    desc: (c) => `${c.unit ? c.unit.name : 'Ellenséges hajók'} a nyílt vízen. A rombolók radaros rakétái messzire érnek: a Harpoon rakéta még messzebbről indítható, a bombákkal alacsonyan, a víz felett közelíts.` },
  sead: { name: 'Légvédelem lerombolása (SEAD)', icon: '📡', kind: 'strike', rec: ['f16', 'f35', 'fa18'], goals: ['Semmisítsd meg a radarokat és indítókat', 'Maradjon legalább 1 bombád', home],
    desc: (c) => `${c.unit ? c.unit.name : 'Rakétaüteg'} zárja le az eget. A HARM rakéta magától a radarra repül: ha a tűzvezető radar odavan, az indítók vakok. Utánad szabadabb az út a bombázóknak.` },
  factory: { name: 'Gyárbombázás', icon: '🏭', kind: 'strike', rec: ['f35', 'f15', 'f22'], goals: ['Rombold le a gyártelep felét', 'Semmisíts meg legalább 2 légvédelmi állást is', home],
    desc: (c) => `${c.unit ? c.unit.name : 'Repülőgépgyár'} mélyen az ellenséges területen. Ha leáll, hetekig kevesebb új géppel kell szembenézned.` },
  intercept: { name: 'Bombázók elfogása', icon: '🚨', kind: 'intercept', rec: ['f22', 'f15', 'f35'], goals: ['Állítsátok meg a bombázók nagy részét', 'Egy se jusson át', home],
    desc: (c) => `${c.raid ? `${c.raid.n} db ${RAIDER_HU[c.raid.type]}` : 'Bombázók'} tart ide: ${c.raid ? c.raid.tname : 'a bázisunk'}. A visszaszámlálás megy: ha elérik a célt, tényleg lebombázzák. A farok-lövész hátrafelé lő: oldalról vagy alulról támadj, és a kísérőkre is figyelj.` },
  escort: { name: 'Bombázóink kísérése', icon: '🛡', kind: 'escort', rec: ['f22', 'f15', 'f35'], goals: ['Legalább egy bombázó érjen célba', 'Mindegyik élje túl', home],
    desc: (c) => `${c.raid ? `${c.raid.n} db ${RAIDER_HU[c.raid.type]}` : 'Bombázóink'} indul: ${c.raid ? c.raid.tname : 'az ellenség bázisa'} a cél. Tartsd távol tőlük az elfogó vadászokat.` },
};
export const STRIKES = ['cas', 'army', 'airbase', 'naval', 'sead', 'factory'];
export const isStrike = (t) => STRIKES.includes(t);

// what the card needs to know about an option { type, unit, raid, front, foe }
export function contextOf(w, o) {
  const b = w.board, unit = o.unit ? unitOf(b, o.unit) : null, raid = o.raid ? b.raids.find((r) => r.id === o.raid) : null;
  return { w, o, unit, raid, where: FRONT_IN[o.front] || 'a fronton', foe: o.foe, foeName: o.foe ? POWERS[o.foe].name : '', adj: ADJ[o.foe] || '' };
}
// 1..5: how hard it is (enemy air defence near it, a working base, an offensive, the kind of the job)
export function threatOf(w, o) {
  const b = w.board, c = contextOf(w, o), at = c.unit || (c.raid ? { lon: c.raid.to.lon, lat: c.raid.to.lat } : null);
  let t = { air: 2, cas: 2, army: 2, airbase: 3, naval: 3, sead: 3, factory: 4, intercept: 3, escort: 3 }[o.type] || 2;
  if (at) t += Math.min(1.5, b.units.filter((u) => u.kind === 'sam' && u.side === o.foe && working(u) && u !== c.unit && distDeg(u, at) < 2.6).length * 0.8);
  if (b.offensive && b.offensive.front === o.front && b.offensive.side === o.foe) t += 0.7;
  if (c.unit && (c.unit.kind === 'army' || c.unit.kind === 'fleet') && c.unit.hp < 45) t -= 0.7;
  return Math.max(1, Math.min(5, Math.round(t)));
}
// the stars of a finished sortie: which of the three goals were met
export function starsOf(type, r) {
  const safe = r.status === 'ok' && (r.hpLeft === undefined || r.hpLeft >= 0.6), won = !!r.won;
  const second = { air: (r.kills || 0) >= 2, cas: (r.friendsLeft ?? 9) >= 4, army: r.time <= 480, airbase: (r.defences || 0) >= 2, factory: (r.defences || 0) >= 2, naval: r.firstHit !== undefined && r.firstHit !== null && r.firstHit <= 300, sead: (r.bombsLeft || 0) >= 1,
    intercept: (r.bombersThrough || 0) === 0, escort: (r.bombersLost || 0) === 0 }[type];
  const ok = [won, won && !!second, won && safe];
  return { ok, n: ok.filter(Boolean).length };
}
