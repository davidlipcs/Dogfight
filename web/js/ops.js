// Operations of the war: three missions on one front that belong together, and a big blow at the end.  The commander picks
// one on a front's card (warui.js); its next step is marked on the map.  Kept in the board: b.op = { key, front, foe, steps,
// i (which is next), until (day), fails, from }.
import { POWERS, FRONTS, alliedWith, atWar } from './campaign.js';
import { FRONT_IN, unitOf, working, addSupport, morale, enemiesAt, openFront, balanceOf, opNews, cutUnit, gone } from './warboard.js';

export const OP_DAYS = 9;                                  // days for each step
export const OP_KP = 500;
export const OPS = {
  gate: { name: 'Kapunyitás', icon: '🗝', why: 'Előbb megvakítjuk őket, aztán elnémítjuk a rakétáikat, végül kiütjük a bázisukat. Utána szabad az ég.',
    end: 'A bázisuk hetekre üzemképtelen, a csapataink támadásba lendülnek.' },
  fist: { name: 'Páncélököl', icon: '✊', why: 'Légi fölényt szerzünk, szétverjük az oszlopaikat, aztán a csapatainkkal együtt áttörünk.',
    end: 'A front ellenséges csapatai megtörtek, a mieink előrenyomulnak.' },
  sea: { name: 'Tengerzár', icon: '⚓', why: 'Megtisztítjuk az eget, elsüllyesztjük a köteléket, és elhallgattatjuk a partvédelmet.',
    end: 'Az ellenséges flotta itt nem hajózhat többé szabadon.' },
  deep: { name: 'Mélységi csapás', icon: '🏭', why: 'A radargép nélkül nem látnak minket: becsapunk mélyen a hátországba, a gyáraikra és a bombázóik bázisára.',
    end: 'A gyártásuk összeomlott, hónapokig kevés új gépük lesz.' },
};
const STEP_HU = { air: 'Légi csata', awacs: 'AWACS', sead: 'Légvédelem', airbase: 'Légibázis', army: 'Csapatok', cas: 'Csapattámogatás', naval: 'Flotta', factory: 'Gyár' };
export const stepName = (s) => STEP_HU[s.type] || s.type;

// the operations a front offers now: [{ key, front, foe, steps: [{ type, unit, name }] }]; ok(step): may this pilot fly there
export function opsFor(w, front, ok = () => true) {
  const f = FRONTS.find((x) => x.id === front), b = w.board, me = w.player; if (!f || !openFront(w, f)) return [];
  const out = [], bal = balanceOf(w, front);
  for (const foe of enemiesAt(w, front).sort((x, y) => (bal[y] || 0) - (bal[x] || 0))) {          // (the strongest enemy there first)
    const U = (kind, any = false) => b.units.filter((u) => u.kind === kind && u.side === foe && (any || u.front === front) && !u.para && (kind === 'army' || kind === 'fleet' || kind === 'awacs' || working(u))).sort((x, y) => y.hp - x.hp);
    const S = (type, u) => (u ? { type, unit: u.id, name: u.name } : null), eye = S('awacs', U('awacs')[0]) || { type: 'air', unit: null, name: 'légtér' }, air = { type: 'air', unit: null, name: 'légtér' }, ar = U('army'), own = (u) => b.units.some((v) => v.kind === 'army' && (v.side === me || alliedWith(w, me, v.side)) && Math.hypot(v.lon - u.lon, (v.lat - u.lat) * 1.6) < 4.5);
    const L = {
      gate: [eye, S('sead', U('sam')[0]), S('airbase', U('airbase')[0])], fist: ar.length ? [air, S('army', ar[0]), S(own(ar[ar.length - 1]) ? 'cas' : 'army', ar[ar.length - 1])] : [null],
      sea: [air, S('naval', U('fleet')[0]), S('sead', U('sam')[0]) || S('airbase', U('airbase')[0])], deep: [eye, S('factory', U('factory', true)[0]), S('airbase', b.units.find((u) => u.kind === 'airbase' && u.side === foe && u.heavy && working(u)) || U('airbase')[0])],
    };
    for (const [key, st] of Object.entries(L)) if (st.every((s) => s && ok({ ...s, front, foe })) && !out.some((o) => o.key === key)) out.push({ key, front, foe, steps: st });
  }
  return out;
}
export const opStep = (b) => (b && b.op ? { ...b.op.steps[b.op.i], front: b.op.front, foe: b.op.foe } : null);
export const isStep = (b, o) => { const s = opStep(b); return !!s && s.type === o.type && (s.unit ? s.unit === o.unit : s.front === o.front); };
export function startOp(w, op) {
  const b = w.board; b.op = { ...op, i: 0, from: w.day, until: w.day + OP_DAYS, fails: 0 };
  opNews(w, 'offensive', `Megkezdődött a „${OPS[op.key].name}” hadművelet ${FRONT_IN[op.front]}`, null, w.player);
}
export function dropOp(w, why) { const b = w.board, n = OPS[b.op.key].name; b.op = null; if (why) { morale(w, w.player, -1.5); opNews(w, 'halt', `A „${n}” hadművelet kudarcba fulladt: ${why}`, null, w.player); } }
// a new day: a target somebody else has destroyed counts, time runs out
export function opDay(w) {
  const b = w.board; if (!b || !b.op) return;
  if (w.powers[b.op.foe].out || !atWar(w, w.player, b.op.foe)) { b.op = null; return; }
  for (let s = opStep(b); s && s.unit && !unitOf(b, s.unit); s = opStep(b)) { b.op.steps[b.op.i].done = 'other'; if (++b.op.i >= b.op.steps.length) { finish(w); return; } b.op.until = w.day + OP_DAYS; }
  if (w.day > b.op.until) dropOp(w, 'elfogyott az idő');
}
// after a sortie: { lines, done (the whole of it), name }
export function opSortie(w, W, won) {
  const b = w.board; if (!b || !b.op || !isStep(b, W)) return null;
  const O = OPS[b.op.key], n = b.op.steps.length;
  if (!won) { if (++b.op.fails >= 2) { dropOp(w, 'másodszor sem sikerült a következő lépés'); return { lines: [`A „${O.name}” hadművelet elbukott.`] }; } return { lines: [`„${O.name}”: ez a lépés nem sikerült – még egy próbátok van.`] }; }
  b.op.steps[b.op.i].done = 'you'; b.op.i++; b.op.fails = 0; b.op.until = w.day + OP_DAYS;
  if (b.op.i < n) return { lines: [`„${O.name}” hadművelet: ${b.op.i} / ${n} lépés kész. Következő: ${stepName(b.op.steps[b.op.i])} – ${b.op.steps[b.op.i].name}.`] };
  return { lines: [`HADMŰVELET TELJESÍTVE: „${O.name}”! ${O.end}`], done: true, name: O.name, fx: finish(w) };
}
// the blow at the end
function finish(w) {
  const b = w.board, { key, front, foe } = b.op, me = w.player, on = (u) => u.front === front, their = (k) => b.units.filter((u) => on(u) && u.kind === k && u.side === foe), ours = b.units.filter((u) => on(u) && (u.side === me || alliedWith(w, me, u.side))), O = OPS[key];
  b.op = null; b.opsDone = (b.opsDone || 0) + 1;
  delete b.support[`${front}:${foe}`]; addSupport(b, front, foe, -0.4, 12); addSupport(b, front, me, 0.3, 10); for (const s of new Set(ours.map((u) => u.side))) if (s !== me) addSupport(b, front, s, 0.3, 10);
  for (const u of ours) if (u.kind === 'army' || u.kind === 'fleet') u.hp = Math.min(100, u.hp + 12);
  const lead = ours.find((u) => u.kind === (key === 'sea' ? 'fleet' : 'army')); if (lead) b.offensive = { front, side: lead.side, kind: lead.kind, from: w.day, until: w.day + 7 };
  let at = null;
  if (key === 'gate') { for (const u of their('airbase').slice(0, 1)) { u.hp = 4; u.off = true; at = u; } for (const u of their('sam')) cutUnit(w, u, 45); morale(w, foe, -5); }
  if (key === 'fist') { for (const u of their('army')) { at = u; cutUnit(w, u, 32); } morale(w, foe, -6); }
  if (key === 'sea') { for (const u of their('fleet')) { at = u; cutUnit(w, u, 48); } morale(w, foe, -6); }
  if (key === 'deep') { for (const u of b.units.filter((x) => x.kind === 'factory' && x.side === foe)) { u.hp = Math.max(5, u.hp - 45); if (u.hp <= 30) u.off = true; at = u; } w.powers[foe].damage = Math.min(0.8, (w.powers[foe].damage || 0) + 0.45); morale(w, foe, -9); }
  opNews(w, 'offensive', `Sikerült a „${O.name}” hadművelet: ${POWERS[foe].name} súlyos vereséget szenvedett ${FRONT_IN[front]}`, at, me); gone(w);
  return at ? { lon: at.lon, lat: at.lat, name: at.name } : null;
}
