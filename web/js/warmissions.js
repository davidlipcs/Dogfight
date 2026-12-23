// The kinds of missions the war map offers: names, words for the card, the three star goals, the jets that suit them
// - and how many stars a finished sortie earned.  (The flying itself: mission.js, strike.js, sortie.js.)
import { POWERS } from './campaign.js';
import { ADJ, FRONT_IN, RAIDER_HU, isSwarm, isDrop, unitOf, distDeg, working } from './warboard.js';

const home = 'Hozd haza a gépet épen (legalább 60%)';
export const MISSIONS = {
  air: { name: 'Légi csata', icon: '✈', kind: 'air', rec: ['f22', 'f15', 'f35'], goals: ['Tisztítsd meg a légteret', 'Legalább 2 saját légi győzelem', home],
    desc: (c) => `Ellenséges vadászok ${c.o && c.o.front === 'hungary' ? 'Budapest felett' : c.where}. Szerezzétek meg a légi fölényt: utána a csapataink napokig erősebb támogatást kapnak.` },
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
  scud: { name: 'Rakétavadászat', icon: '🚀', kind: 'strike', rec: ['f16', 'f35', 'fa18'], goals: ['Legfeljebb egy rakéta induljon el', 'Egy se induljon el', home],
    desc: (c) => `${c.raid ? `${RAIDER_HU[c.raid.type]} indítóállások` : 'Ballisztikusrakéta-indítók'} készülnek a front mögött, a célpontjuk: ${c.raid ? c.raid.tname : 'a bázisunk'}. Négy jármű áll szétszórva: amelyik felállítja a rakétáját, egy percen belül lő. A levegőben már alig lehet megállítani őket – üsd ki az indítókat!` },
  factory: { name: 'Gyárbombázás', icon: '🏭', kind: 'strike', rec: ['f35', 'f15', 'f22'], goals: ['Rombold le a gyártelep felét', 'Semmisíts meg legalább 2 légvédelmi állást is', home],
    desc: (c) => `${c.unit ? c.unit.name : 'Repülőgépgyár'} mélyen az ellenséges területen. Ha leáll, hetekig kevesebb új géppel kell szembenézned.` },
  awacs: { name: 'AWACS-vadászat', icon: '🛰', kind: 'hunt', rec: ['f22', 'f35', 'f15'], goals: ['Lődd le a légtérellenőrző gépet', 'Maradj rejtve: közelíts 1200 m alatt', home],
    desc: (c) => `${c.unit ? c.unit.name : 'A légtérellenőrző gép'} mélyen a front mögött köröz, és a radarjával onnan irányítja a vadászaikat. Magasan már 80 km-ről meglát: lopakodj oda a dombok között (lopakodóval könnyebb), aztán csapj le rá. Nélküle az ellenség hetekig vak ezen a fronton.` },
  duel: { name: 'Párbaj', icon: '⚔', kind: 'duel', rec: ['f22', 'f16', 'gripen'], goals: ['Győzd le az ászt', 'Öt percen belül, tisztességes kezdéssel', home],
    desc: () => 'Csak ti ketten: szemből indultok, fegyvert csak az első keresztezés után, gépágyúval és hőkövető rakétával. Erősítés nincs.' },
  tank: { name: 'Légi utántöltés', icon: '⛽', kind: 'tank', rec: ['f16', 'f15', 'f22'], goals: ['Töltsd tele a tartályt', 'Legfeljebb egyszer válj le', home],
    desc: () => 'Egy KC–135-ös tartálygép vár a front mögött. Repülj mögé, és a töltőrúdról tankolj tele a levegőben.' },
  intercept: { name: 'Bombázók elfogása', icon: '🚨', kind: 'intercept', rec: ['f22', 'f15', 'f35'], goals: ['Állítsátok meg a bombázók nagy részét', 'Egy se jusson át', home],
    desc: (c) => `${c.raid ? `${c.raid.n} db ${RAIDER_HU[c.raid.type]}` : 'Bombázók'} tart ide: ${c.raid ? c.raid.tname : 'a bázisunk'}. A visszaszámlálás megy: ha elérik a célt, tényleg lebombázzák. A farok-lövész hátrafelé lő: oldalról vagy alulról támadj, és a kísérőkre is figyelj.` },
  escort: { name: 'Bombázóink kísérése', icon: '🛡', kind: 'escort', rec: ['f22', 'f15', 'f35'], goals: ['Legalább egy bombázó érjen célba', 'Mindegyik élje túl', home],
    desc: (c) => `${c.raid ? `${c.raid.n} db ${RAIDER_HU[c.raid.type]}` : 'Bombázóink'} indul: ${c.raid ? c.raid.tname : 'az ellenség bázisa'} a cél. Tartsd távol tőlük az elfogó vadászokat.` },
};
// a swarm instead of bombers: the same kind of mission in other words
const DRONES = { name: 'Drónraj elfogása', icon: '🛸', rec: ['f16', 'fa18', 'f15'], goals: ['Lődd le a raj nagy részét', 'Legfeljebb 2 jusson át', home],
  desc: (c) => `${c.raid.n} db ${RAIDER_HU[c.raid.type]} tart ide: ${c.raid.tname}. Lassúak és alacsonyan jönnek: vedd vissza a gázt, és gépágyúval lődd őket. A raj mögött gyors robotrepülők is jöhetnek – a rakétáidat azokra tartsd meg!` };
const CRUISE = { name: 'Robotrepülők elfogása', icon: '🚀', rec: ['f15', 'f22', 'f35'], goals: ['Lődd le a robotrepülők nagy részét', 'Legfeljebb 2 jusson át', home],
  desc: (c) => `${c.raid.n} db ${RAIDER_HU[c.raid.type]} száz méteren, 770 km/h-val tart ide: ${c.raid.tname}. Vágj eléjük, lockold őket messziről, és ne hagyd, hogy elhúzzanak melletted!` };
const PARAS = { name: 'Légideszant elfogása', icon: '🪂', rec: ['f15', 'f22', 'f16'], goals: ['Állítsd meg a szállítógépek nagy részét', 'Egy se jusson át', home],
  desc: (c) => `${c.raid.n} db ${RAIDER_HU[c.raid.type]} jön tele ejtőernyősökkel, kísérőkkel, alacsonyan: ${c.raid.tname} közelében akarnak leugrani. Ha leérnek, ellenséges csapat lesz a hátunkban. Lődd le őket, mielőtt kinyílik a rámpa!` };
const GUARD = { name: 'AWACS védelme', icon: '🛰', rec: ['f22', 'f15', 'f35'], goals: ['Az E–3 élje túl a támadást', 'Legalább 70% épségben maradjon', home],
  desc: (c) => `Ellenséges vadászok indulnak ${c.raid.tname} ellen: több hullámban jönnek, és csak őt akarják. Az E–3 lassú és fegyvertelen – állj közé és a támadók közé, amíg el nem fogy az üzemanyaguk. Ha elveszítjük, hetekig vakon repülünk ezen a fronton.` };
const CITY = (t, n) => ({ name: `${n} védelme`, icon: '🏙', rec: isSwarm(t) ? (t === 'geran' ? DRONES : CRUISE).rec : ['f22', 'f15', 'f35'], goals: [`Állítsátok meg a ${t === 'geran' ? 'drónok' : isSwarm(t) ? 'robotrepülők' : 'bombázók'} nagy részét`, 'Egyetlen nevezetesség se sérüljön meg', home],
  desc: (c) => `${c.raid.n} db ${RAIDER_HU[c.raid.type]} tart ${n} felé! ${t === 'geran' ? 'A drónok lassúak és alacsonyan jönnek: gépágyúval, visszavett gázzal lődd őket.' : isSwarm(t) ? 'A robotrepülők száz méteren, gyorsan jönnek: vágj eléjük.' : 'Kísérővadászokkal jönnek, magasan. Oldalról vagy alulról támadj, a farok-lövész hátrafelé lő.'} Ha átjutnak, a város nevezetességeit bombázzák. A légvédelem segít, éjjel a keresőfények is.` });
export const cityGoals = (t) => CITY(t, '').goals;
// what the card shows for an option (o) - the plain mission, or its swarm version
export const textOf = (w, o) => { const r = o.raid && w.board.raids.find((x) => x.id === o.raid), t = r && r.type, u = r && unitOf(w.board, r.target); return o.type === 'intercept' && u && u.kind === 'city' && !isDrop(t) && t !== 'hunters' ? { ...MISSIONS.intercept, ...CITY(t, u.name) } : o.type === 'intercept' && isSwarm(t) ? { ...MISSIONS.intercept, ...(t === 'geran' ? DRONES : CRUISE) } : o.type === 'intercept' && isDrop(t) ? { ...MISSIONS.intercept, ...PARAS } : o.type === 'intercept' && t === 'hunters' ? { ...MISSIONS.intercept, ...GUARD } : MISSIONS[o.type]; };
export const swarmGoals = (type) => (type === 'hunters' ? GUARD : isDrop(type) ? PARAS : type === 'geran' ? DRONES : CRUISE).goals;
export const STRIKES = ['scud', 'cas', 'army', 'airbase', 'naval', 'sead', 'factory'];
export const isStrike = (t) => STRIKES.includes(t);

// the weather over a front: the same for everybody who looks, a new one every second day.  Mostly fair; rain over the
// Atlantic and the Baltic, fog now and then in the north, storms over the south seas
const SKY = { baltic: [0.62, 0.86, 0.9], poland: [0.7, 0.9, 0.93], arctic: [0.6, 0.82, 0.88], atlantic: [0.52, 0.8, 0.92], blacksea: [0.76, 0.92, 0.97], hungary: [0.74, 0.92, 0.96], alaska: [0.6, 0.8, 0.88], taiwan: [0.66, 0.84, 0.95], scs: [0.68, 0.84, 0.97], japan: [0.68, 0.88, 0.95], siberia: [0.76, 0.9, 0.95], india: [0.8, 0.9, 0.95] };
export const SKY_HU = { clear: ['☀', 'tiszta idő'], rain: ['🌧', 'eső'], storm: ['⛈', 'vihar'], fog: ['🌫', 'köd'] };
export function weatherOf(w, front) {
  let h = 2166136261; for (const c of `${front}:${Math.floor((w.day || 0) / 2)}:${w.seed || 7}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const r = ((h ^ (h >>> 13)) >>> 0) / 4294967296, s = SKY[front] || [0.72, 0.9, 0.95];
  return (w.day || 0) < 2 || r < s[0] ? 'clear' : r < s[1] ? 'rain' : r < s[2] ? 'storm' : 'fog';
}

// the bombers a pilot may take on a strike (from first lieutenant on; they take off from a land base with fighters around them)
export const HEAVY_US = { b2: 'lopakodó: a radarok csak közelről látják · 12 JDAM (tartsd nyomva a Szóközt: 12 külön célra) + 1 bunkerromboló', b21: 'a legújabb lopakodó · 8 JDAM + 2 robotrepülő',
  b1b: 'gyors, utánégetős · 8 JDAM + 2 robotrepülő + 28 bomba sorozatban', b52: 'lassú óriás · 6 robotrepülő messziről + 4 JDAM + 36 bombás szőnyeg' };
const HEAVY_EU = { tornado: 'mélyrepülő csapásmérő: 2 Taurus robotrepülő + 4 lézeres JDAM', vulcan: 'a visszahívott veterán: 21 bomba sorozatban' };
export const heavyOf = (side) => (side === 'eu' ? HEAVY_EU : HEAVY_US);
export const HEAVY_RANK = 1;
const HEAVY_REC = { airbase: ['b2', 'b21', 'b52', 'b1b', 'tornado', 'vulcan'], factory: ['b2', 'b21', 'b52', 'b1b', 'tornado'], army: ['b52', 'b1b'], sead: ['b2', 'b21'], naval: ['b52', 'b1b'], cas: ['b1b'] };
export const heavyRec = (type, k) => (HEAVY_REC[type] || []).includes(k);

// what the card needs to know about an option { type, unit, raid, front, foe }
export function contextOf(w, o) {
  const b = w.board, unit = o.unit ? unitOf(b, o.unit) : null, raid = o.raid ? b.raids.find((r) => r.id === o.raid) : null;
  return { w, o, unit, raid, where: FRONT_IN[o.front] || 'a fronton', foe: o.foe, foeName: o.foe ? POWERS[o.foe].name : '', adj: ADJ[o.foe] || '' };
}
// 1..5: how hard it is (enemy air defence near it, a working base, an offensive, the kind of the job)
export function threatOf(w, o) {
  const b = w.board, c = contextOf(w, o), at = c.unit || (c.raid ? { lon: c.raid.to.lon, lat: c.raid.to.lat } : null);
  let t = { air: 2, cas: 2, army: 2, airbase: 3, naval: 3, sead: 3, factory: 4, awacs: 4, scud: 3, intercept: 3, escort: 3 }[o.type] || 2;
  if (at) t += Math.min(1.5, b.units.filter((u) => u.kind === 'sam' && u.side === o.foe && working(u) && u !== c.unit && distDeg(u, at) < 2.6).length * 0.8);
  if (b.offensive && b.offensive.front === o.front && b.offensive.side === o.foe) t += 0.7;
  if (c.unit && (c.unit.kind === 'army' || c.unit.kind === 'fleet') && c.unit.hp < 45) t -= 0.7;
  return Math.max(1, Math.min(5, Math.round(t)));
}
// the stars of a finished sortie: which of the three goals were met
export function starsOf(type, r) {
  const safe = r.status === 'ok' && (r.hpLeft === undefined || r.hpLeft >= 0.6), won = !!r.won;
  const second = { air: (r.kills || 0) >= 2, cas: (r.friendsLeft ?? 9) >= 4, army: r.time <= 480, airbase: (r.defences || 0) >= 2, factory: (r.defences || 0) >= 2, naval: r.firstHit !== undefined && r.firstHit !== null && r.firstHit <= 300, sead: (r.bombsLeft || 0) >= 1,
    intercept: r.city ? !r.city.hit.length : r.guard !== undefined ? r.guard >= 0.7 : (r.bombersThrough || 0) <= (r.swarm ? 2 : 0), escort: (r.bombersLost || 0) === 0, awacs: !!r.surprise, tank: (r.breaks || 0) <= 1, duel: !!r.duel && r.duel.honor && r.duel.time <= 300, scud: (r.bombersThrough || 0) === 0 }[type];
  const ok = [won, won && !!second, won && safe];
  return { ok, n: ok.filter(Boolean).length };
}
