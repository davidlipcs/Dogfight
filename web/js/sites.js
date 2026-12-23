// The target areas of the war's strikes: where they go on a real map (pickSite: the right ground, on the enemy's side)
// and what stands there (buildTarget), as units and scenery of GroundForces (ground.js).  Also your own side's air
// defence: around the home base (homeDefence) and the escorts of the carrier (carrierGroup).
//   army     a column on the march with its flak          cas       a tank battle: your company holds, a battalion comes
//   airbase  runway, parked bombers and fighters, fuel    naval     a carrier group or transports with destroyers, at sea
//   sead     a long range battery: radars and launchers   factory   halls, tanks, chimneys, well defended
import { V, norm, clamp } from './util.js';

// surface each kind needs: 'flat' ones are levelled when the map is built (world.js)
export const SURFACE = { army: 'land', cas: 'land', sead: 'land', airbase: 'flat', factory: 'flat', naval: 'sea', scud: 'land' };
export const PAD = { airbase: [-420, 420, -1450, 1450], factory: [-420, 420, -420, 420] };          // the levelled footprint (x, y around the site)

// the best place on the map: `h(x, y)` the height (sea bed below 0), half = half the map's size, f = the home airfield,
// bearing = where the enemy is (radians, 0 = north).  null: no such surface anywhere
export function pickSite(h, half, f, bearing, kind) {
  const surf = SURFACE[kind] || 'land', lim = half - 7500, pad = PAD[kind];
  for (const span of [1.25, Math.PI]) {
    let best = null;
    for (let d = 20000; d <= 38000; d += 2000) for (let a = -span; a <= span + 1e-6; a += 0.125) {
      const x = f.x + Math.sin(bearing + a) * d, y = f.y + Math.cos(bearing + a) * d;
      if (Math.abs(x) > lim || Math.abs(y) > lim) continue;
      let lo = 1e9, hi = -1e9, ok = true;
      const see = (px, py) => { const z = h(px, py); if (z < lo) lo = z; if (z > hi) hi = z; ok = surf === 'sea' ? hi <= -5 : lo >= 3; };
      if (pad) { for (let i = 0; i <= 8 && ok; i++) for (let k = 0; k <= 3 && ok; k++) see(x + pad[0] + (pad[1] - pad[0]) * k / 3, y + pad[2] + (pad[3] - pad[2]) * i / 8); }
      else {
        see(x, y);
        for (const r of surf === 'sea' ? [600, 1300, 2000] : [500, 1100, 1700]) for (let k = 0; k < 8 && ok; k++) see(x + Math.cos(k * Math.PI / 4) * r, y + Math.sin(k * Math.PI / 4) * r);
      }
      if (!ok) continue;
      const cost = Math.abs(a) * 0.9 + Math.abs(d - 25000) / 15000 + (surf === 'sea' ? 0 : (hi - lo) / (pad ? 45 : 110));
      if (!best || cost < best.cost) best = { x, y, cost, lo, hi };
    }
    if (best) return best;
  }
  return null;
}

const at = (site, yaw, s, f) => { const c = Math.cos(yaw), n = Math.sin(yaw); return [site.x + s * c + f * n, site.y - s * n + f * c]; };
// o: { dir (unit vector: towards the enemy's rear), size 0..3, sams (batteries of the map near it), foe, raider (parked bomber type), jets, carrier, friend }
export function buildTarget(gf, kind, p, o = {}) {
  const f = { army, cas, airbase, naval, sead, factory, scud }[kind] || army, site = f(gf, p, { size: 1, sams: 0, dir: V(0, 1, 0), ...o });
  site.kind = kind;
  for (const u of site.units) gf.place(u, gf.time);
  return site;
}
const headingOf = (d) => Math.atan2(d.x, d.y);

function army(gf, p, o) {
  const r = gf.rnd, site = gf.addSite(p.x, p.y, 'Hadoszlop', { power: o.foe });
  // it marches towards your side of the front, along a direction that stays on land
  let dir = null;
  for (let i = 0; i < 16 && !dir; i++) {
    const a = headingOf(o.dir) + Math.PI + (r() - 0.5) * (0.6 + i * 0.35), d = V(Math.sin(a), Math.cos(a), 0);
    let ok = true;
    for (let s = -600; s <= 2800 && ok; s += 300) if (gf.terrain.rawHeight(p.x + d.x * s, p.y + d.y * s) < 3) ok = false;
    if (ok) dir = d;
  }
  dir = dir || V(0, 1, 0);
  site.route = { x: p.x, y: p.y, dir, speed: 6.5, t0: gf.time, run: 2600 };
  const yaw = headingOf(dir), list = ['tank', 'tank', 'ifv', 'tank', 'truck', 'ifv', 'tank', 'truck', 'tank', 'truck', 'ifv', 'tank'].slice(0, 8 + o.size * 2);
  list.forEach((k, i) => gf.addUnit(k, site, p.x, p.y, yaw, { along: -i * 32, moving: true }));
  const put = (k, s, q) => { const [x, y] = at(site, yaw, s, q); gf.addUnit(k, site, x, y, yaw + (r() - 0.5)); };
  put('aaa', 170, 80); put('aaa', -190, 420); if (o.size > 0) put('aaa', 220, 760);
  put('sam', -420, 180); if (o.size > 1) put('sam', 460, 640);
  put('radar', 620, 300);
  if (o.sams > 0) battery(gf, site, 1400 * (r() < 0.5 ? 1 : -1), 300, yaw, 2);
  return site;
}

// a battery of long range missiles as a part of a site: the fire control radar in the middle, launchers around it
function battery(gf, site, s, f, yaw, n) {
  const c = at(site, yaw, s, f), [x, y] = gf.findLand(c[0], c[1], 700, 0.25), sub = { ...site, x, y };
  const put = (k, a, b, extra) => { const [px, py] = at(sub, yaw, a, b); return gf.addUnit(k, site, px, py, yaw + (gf.rnd() - 0.5) * 0.4, extra); };
  put('fcr', 0, 0);
  for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * Math.PI * 2; put('lsam', Math.sin(a) * 130, Math.cos(a) * 130); }
}

function sead(gf, p, o) {
  const r = gf.rnd, yaw = headingOf(o.dir) + Math.PI, site = gf.addSite(p.x, p.y, 'Légvédelmi üteg', { power: o.foe });
  const put = (k, s, f, yw = yaw + (r() - 0.5) * 0.5) => { const [x, y] = at(site, yaw, s, f); gf.addUnit(k, site, x, y, yw); };
  put('fcr', 0, 0); put('radar', -210, -150);
  put('lsam', 150, 60); put('lsam', -160, 90); put('lsam', 60, -170); if (o.size > 0) put('lsam', -60, 220);
  put('truck', 40, 40); put('truck', -50, -40);
  put('aaa', 360, 260); put('aaa', -380, 200); if (o.size > 0) put('aaa', 40, -420);
  put('sam', 430, -160); if (o.size > 1) put('sam', -460, -260);
  site.deco.push({ t: 'berm', x: p.x, y: p.y, yaw, r: 34 });
  return site;
}

// ballistic missile launchers (scud.js), far apart from each other, each with a reload truck; a little defence in the middle
function scud(gf, p, o) {
  const r = gf.rnd, yaw = headingOf(o.dir) + Math.PI, site = gf.addSite(p.x, p.y, 'Indítóállások', { power: o.foe }), a0 = r() * 6.28;
  for (let i = 0; i < 4; i++) {
    const a = a0 + i * Math.PI / 2 + (r() - 0.5) * 0.5, d = 900 + r() * 900, [x, y] = gf.findLand(p.x + Math.sin(a) * d, p.y + Math.cos(a) * d, 350, 0.16), w = yaw + (r() - 0.5) * 1.2; gf.addUnit('tel', site, x, y, w);
    const [tx, ty] = gf.findLand(x + Math.cos(w) * 34, y - Math.sin(w) * 34, 14, 0.3); gf.addUnit('truck', site, tx, ty, w + 0.5);
  }
  const put = (k, s, f) => { const [x, y] = at(site, yaw, s, f); gf.addUnit(k, site, x, y, yaw + (r() - 0.5)); };
  put('radar', 0, 0); put('sam', 160, 120); put('aaa', -140, 90); put('aaa', 60, -190); if (o.size > 0) { put('aaa', 700, 500); put('aaa', -650, -520); } if (o.size > 1) put('sam', -500, 640);
  if (o.sams > 0) battery(gf, site, 1500 * (r() < 0.5 ? 1 : -1), -300, yaw, 2);
  return site;
}

function airbase(gf, p, o) {
  const r = gf.rnd, yaw = p.yaw ?? 0, site = gf.addSite(p.x, p.y, 'Légibázis', { power: o.foe });
  const put = (k, s, f, yw = yaw, extra) => { const [x, y] = at(site, yaw, s, f); return gf.addUnit(k, site, x, y, yw, extra); };
  const deco = (t, s, f, w, l, yw = yaw) => { const [x, y] = at(site, yaw, s, f); site.deco.push({ t, x, y, yaw: yw, w, l }); };
  deco('runway', -220, 0, 48, 2500); deco('taxi', -60, 0, 20, 2300); for (const q of [-1100, 0, 1100]) deco('taxi', -140, q, 20, 160, yaw + Math.PI / 2);
  deco('apron', 90, 60, 250, 760);
  const nb = 2 + Math.min(2, o.size), nf = 3 + Math.min(2, o.size);
  for (let i = 0; i < nb; i++) put('bomber', 100, 330 - i * 84, yaw - Math.PI / 2, { model: o.raider || null });
  for (let i = 0; i < nf; i++) put('fighter', 60, -30 - i * 34, yaw - Math.PI / 2, { model: (o.jets || [])[i % Math.max(1, (o.jets || []).length)] || null });
  put('hangar', 255, 300, yaw + Math.PI / 2); put('hangar', 255, 240, yaw + Math.PI / 2); put('hangar', 255, -120, yaw + Math.PI / 2);
  put('fuel', 330, 90); put('fuel', 330, 64); if (o.size > 1) put('fuel', 330, 38);
  deco('tower', 240, 60, 0, 0);
  put('truck', 150, 140, yaw + 1); put('truck', 128, -40, yaw + 2.4); put('truck', 190, 210, yaw);
  put('aaa', -330, 700); put('aaa', 340, 560); put('aaa', 330, -420); if (o.size > 0) put('aaa', -340, -640);
  put('sam', 380, 760); put('sam', -380, -160); put('radar', 390, -260);
  if (o.sams > 0 || o.size > 2) battery(gf, site, 700 + r() * 200, 300 - r() * 700, yaw, 2 + Math.min(1, o.size));
  return site;
}

function factory(gf, p, o) {
  const r = gf.rnd, yaw = p.yaw ?? 0, site = gf.addSite(p.x, p.y, 'Repülőgépgyár', { power: o.foe });
  const put = (k, s, f, yw = yaw, extra) => { const [x, y] = at(site, yaw, s, f); return gf.addUnit(k, site, x, y, yw, extra); };
  const deco = (t, s, f, w, l, yw = yaw) => { const [x, y] = at(site, yaw, s, f); site.deco.push({ t, x, y, yaw: yw, w, l }); };
  deco('apron', 0, 0, 420, 420); deco('taxi', 0, -300, 16, 260);
  put('plant', -110, 90); put('plant', -40, 90); put('plant', 60, 90); if (o.size > 0) put('plant', -110, -50);
  deco('stack', 120, 130, 0, 0); deco('stack', 132, 130, 0, 0); deco('stack', 20, -20, 0, 0);
  put('hangar', 60, -40, yaw + Math.PI / 2); put('fuel', 150, 60); put('fuel', 150, 38); put('fuel', 170, 49);
  put('fighter', -30, -80, yaw + 0.6, { model: (o.jets || [])[0] || null }); put('fighter', 0, -96, yaw + 0.6, { model: (o.jets || [])[1] || (o.jets || [])[0] || null });
  put('truck', 90, -110, yaw + 1.5); put('truck', 100, -70, yaw); put('truck', -60, -130, yaw + 0.3);
  put('aaa', 300, 230); put('aaa', -290, 250); put('aaa', -260, -270); put('aaa', 280, -220);
  put('sam', 370, 20); put('sam', -380, 0); put('radar', -330, 330);
  if (o.sams > 0 || o.size > 0) battery(gf, site, 750 + r() * 300, 200, yaw, 2 + Math.min(1, o.size));
  return site;
}

function naval(gf, p, o) {
  const r = gf.rnd, yaw = r() * Math.PI * 2, site = gf.addSite(p.x, p.y, o.carrier ? 'Hordozó-kötelék' : 'Hadihajó-kötelék', { power: o.foe, sea: true }), T = gf.terrain;
  const dx = Math.sin(yaw), dy = Math.cos(yaw);
  const put = (k, s, f) => {
    const [x, y] = at(site, yaw, s, f);
    if (T.rawHeight(x, y) > -3) return;                       // (never aground)
    const u = gf.addUnit(k, site, x, y, yaw);
    let run = 0; while (run < 5200 && T.rawHeight(x + dx * (run + 500), y + dy * (run + 500)) < -4) run += 200;       // they sail on while there is water ahead
    gf.order(u, dx, dy, 7.5, run / 7.5);
  };
  if (o.carrier) { put('flattop', 0, 0); put('destroyer', 620, 380); put('destroyer', -640, 300); if (o.size > 0) put('destroyer', 80, -900); put('ship', -260, -760); }
  else { put('destroyer', 420, 520); put('destroyer', -430, 460); if (o.size > 0) put('destroyer', 30, -820); put('ship', 0, 120); put('ship', 240, -260); put('ship', -250, -300); }
  return site;
}

// The battlefield.  Your company (blue) is dug in across the way, facing the enemy; the battalion (red) comes from
// 2.6 km away in pairs, its flak behind it.  gf runs the fight once site.battle.on is set (strike.js: when you are near)
function cas(gf, p, o) {
  const r = gf.rnd, d = norm(o.dir), yaw = headingOf(d), site = gf.addSite(p.x, p.y, 'Harcmező', { power: o.foe });
  const nBlue = 8, blueLine = -600, redLine = 2000;
  const put = (k, s, f, yw, extra) => { let [x, y] = at(site, yaw, s, f); if (gf.terrain.rawHeight(x, y) < 2) [x, y] = gf.findLand(x, y, 500, 0.4); return gf.addUnit(k, site, x, y, yw, extra); };
  for (let i = 0; i < nBlue; i++) {
    const s = (i - (nBlue - 1) / 2) * 62, f = blueLine - Math.abs(i - 3.5) * 14 + r() * 20;
    const u = put('tank', s, f, yaw + (r() - 0.5) * 0.12, { team: 'blue', nerve: 1 });
    site.deco.push({ t: 'berm', x: u.x + d.x * 4, y: u.y + d.y * 4, yaw, r: 6, front: true });
  }
  for (const s of [-140, 0, 150]) put('ifv', s, blueLine - 120 - r() * 40, yaw, { team: 'blue', nerve: 1 });
  put('truck', -60, blueLine - 260, yaw + 2, { team: 'blue' }); put('truck', 70, blueLine - 280, yaw + 1, { team: 'blue' }); if (!o.scenery) put('sam', 220, blueLine - 240, yaw, { team: 'blue' });
  const pairs = 4 + Math.min(2, o.size);
  for (let i = 0; i < pairs; i++) for (let k = 0; k < 2; k++) put('tank', (i - (pairs - 1) / 2) * 150 + k * 30 + r() * 10, redLine + (i % 2) * 90 + r() * 25, yaw + Math.PI, { nerve: 0.86 + r() * 0.3 });
  for (let i = 0; i < 3 + Math.min(2, o.size); i++) put('ifv', (i - 1.5) * 170 + 60, redLine + 230 + r() * 40, yaw + Math.PI, { nerve: 0.8 + r() * 0.2 });
  put('aaa', -260, redLine + 480, yaw + Math.PI); put('aaa', 280, redLine + 430, yaw + Math.PI); if (o.size > 1) put('aaa', 20, redLine + 620, yaw + Math.PI);
  // what the fighting has left already: burnt-out tanks that smoke (from the air they show where the battle is), craters
  site.smokes = [];
  for (const [s, f, sz] of [[-230, 640, 1.2], [150, 330, 1], [340, 1010, 1.15], [-70, redLine + 330, 0.9], [-340, blueLine - 70, 0.75]]) {
    const [x, y] = at(site, yaw, s + (r() - 0.5) * 90, f + (r() - 0.5) * 90);
    if (gf.terrain.rawHeight(x, y) < 2) continue;
    site.deco.push({ t: 'wreck', x, y, yaw: r() * 6.28, side: f > 0 ? 'red' : 'blue' }); site.smokes.push({ x, y, s: sz });
  }
  const holes = []; for (let i = 0; i < 26; i++) { const [x, y] = at(site, yaw, (r() - 0.5) * 760, -760 + r() * 2300); if (gf.terrain.rawHeight(x, y) > 2) holes.push([x, y, 3.5 + r() * r() * 7, r() * 6.28]); }
  site.deco.push({ t: 'craters', x: site.x, y: site.y, yaw, holes });
  if (o.scenery) {                                             // only the battle below a dogfight (mission.js): no missiles, a slow fight
    site.scenery = true; site.battle = { on: false, over: null, stop: 1050, dir: d, breakAt: 3, acc: { red: 0.034, blue: 0.034 }, red: 0, blue: 0 };
    return site;
  }
  put('sam', -60, redLine + 700, yaw + Math.PI); if (o.size > 0) put('sam', 420, redLine + 760, yaw + Math.PI); put('radar', 180, redLine + 1100, yaw);
  if (o.sams > 0) battery(gf, site, 900 * (r() < 0.5 ? 1 : -1), redLine + 1500, yaw, 2);
  const red = site.units.filter((u) => u.team === 'red' && u.def.armour).length;
  site.battle = { on: false, over: null, stop: 1050, dir: d, breakAt: Math.max(1, Math.round(red * 0.2)), acc: { red: o.size > 0 ? 0.078 : 0.1, blue: 0.06 }, red, blue: nBlue + 3 };
  return site;
}
// the attack starts: they roll, everybody fires
export function startBattle(gf, site) {
  const b = site.battle;
  if (!b || b.on) return;
  b.on = true;
  for (const u of site.units) if (u.team === 'red' && u.def.armour && u.deadAt === null) gf.order(u, -b.dir.x, -b.dir.y, u.kind === 'ifv' ? 7.5 : 6.5);
}

// ------------------------------------------------------------------ your own side
// around the home base: two launchers with their radar, two guns by the runway (west of it: the taxi side stays free)
export function homeDefence(gf, field, power = 'us') {
  const site = gf.addSite(field.x, field.y, 'Saját légvédelem', { team: 'blue', power, home: true });
  const put = (k, x, y, yw) => { const [px, py] = [field.x + x, field.y + y]; if (gf.terrain.rawHeight(px, py) > 1) gf.addUnit(k, site, px, py, yw); };
  put('fcr', -420, 250, -1.2); put('lsam', -400, 380, -1); put('lsam', -440, 120, -1.6); put('truck', -380, 210, 0.4);
  put('aaa', -90, 1500, 0); put('aaa', -95, -1560, 3); put('aaa', 640, 640, 1.2);
  for (const u of site.units) gf.place(u, gf.time);
  return site;
}
// the carrier's escorts: ahead and abeam, the approach astern stays free
export function carrierGroup(gf, carrier, power = 'us') {
  const site = gf.addSite(carrier.x, carrier.y, 'Hordozó-kötelék', { team: 'blue', power, home: true, sea: true }), yaw = (carrier.heading || 0) * Math.PI / 180;
  for (const [k, s, f] of [['destroyer', 850, 500], ['destroyer', -900, 420], ['destroyer', 60, 1500]]) {
    const [x, y] = at(site, yaw, s, f);
    if (gf.terrain.rawHeight(x, y) < -5) gf.addUnit(k, site, x, y, yaw);
  }
  for (const u of site.units) gf.place(u, gf.time);
  return site;
}
void clamp;
