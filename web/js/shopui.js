// The hangar screen: the tech tree (jets and their modifications, research.js), paint, pilot outfits, mods,
// intel on the enemy types and the save file.
import { SKINS, PILOT_SKINS, MODS, exportSave, importSave } from './hangar.js';
import { JET_MODS, KP_KILL, KP_GROUND, jetPrice, PILOT_SKILLS, PILOT_MAX } from './research.js';
import { RARITY } from './skins.js';
import { swatch } from './skinart.js';
import { outfitUrl } from './roster.js';
import { loadPaint, savePaint, paintSkin } from './paint.js';
import { PainterUI } from './painterui.js';
import { AIRCRAFT, BANDITS, TRAINERS, PLANE_GROUPS, fmtBR } from './specs.js';

const $ = (id) => document.getElementById(id);
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
const ALL_SPECS = { ...AIRCRAFT, ...TRAINERS };
const ALL_NAMES = { f16: 'F-16C', fa18: 'F/A-18E', f15: 'F-15EX', f22: 'F-22A', f35: 'F-35A', su35: 'Szu-35', mig29: 'MiG-29', t38: 'T-38', t45: 'T-45' };
const TABS = [['tree', 'Fejlesztési fa'], ['train', 'Kiképzés'], ['skins', 'Festések'], ['pilots', 'Pilóta'], ['mods', 'Módok'], ['intel', 'Hírszerzés'], ['save', 'Mentés']];

// what to know about each enemy type, worked out from its numbers (the "reverse engineering" of the intel cards)
const TIPS = {
  f16: 'Könnyű és fürge, de kevés rakétát visz. Szemből a radarja hamar észrevesz – oldalról, alacsonyan közelíts.',
  fa18: 'Nagy állásszögben veszélyes, lassan jól fordul. Tartsd gyorsan a harcot: hamar elveszti az energiáját.',
  f15: 'Nagy tolóerő, sok rakéta, messzire lát. A nagy radarjele miatt messziről lockolható – lőj elsőként.',
  f22: 'Lopakodó: a radar csak közelről látja. Hőkövetővel és gépágyúval kapd el; fegyvertér-nyitáskor jól látszik.',
  su35: 'Tolóerő-vektoros, nagy állásszögű vadász, sok rakétával. Ne fordulj vele lassan: tartsd az energiádat, és lőj messziről.',
  su57: 'Lopakodó, belső fegyvertérrel – a radar csak közelről látja. Hőkövetővel és ágyúval vadászd.',
  mig29: 'Fürge közelharcos, de kevés üzemanyaggal és rövid radar-hatótávval. Messziről lőj AIM-120-szal.',
  mig31: 'Nagyon gyors elfogó (Mach 2,8), de csak 5 G-t bír: fordulóharcban könnyű préda.',
  gripen: 'Kicsi, könnyű és fürge, kicsi a radarjele. Közelről, hőkövetővel a legjobb.',
  typhoon: 'Erős hajtóművek, kiváló gyorsulás és fordulás – az egyik legveszélyesebb ellenfél.',
  rafale: 'Sokoldalú kacsaszárnyas delta, jól fordul alacsony sebességen is. Tartsd a távolságot.',
  f35: 'Lopakodó, belső fegyvertérrel, kiváló érzékelőkkel – messziről lát és lő. Közelharcban nehezebb, mint egy F-16: kényszerítsd fordulóharcra.',
  j20: 'Nagy, lopakodó elfogó, hosszú hatótávú rakétákkal. Közelről, hőkövetővel kapd el.',
  generic: (s) => `${s.short}: ${s.gMax} G, ${s.rollRate}°/s orsózás.`,
};

export class HangarUI {
  // research: research.js (KP, own jets, modifications); onPick(k): a jet was taken, the menu selects it
  // onPaint(): the own paint (paint.js) changed, the friends in the room get it
  constructor(hangar, career, onChange, research, onPick, onPaint) {
    this.onPaint = onPaint;
    this.painter = new PainterUI((saved) => { this.tab = 'skins'; this.render(); if (saved) { $('hangar-msg').textContent = loadPaint().on ? 'A saját festésed elmentve – ezzel szállsz fel.' : 'Elmentve; a saját festés ki van kapcsolva.'; if (this.onPaint) this.onPaint(); } const b = document.querySelector('[data-act=paint-edit]'); if (b) b.focus(); else $('hangar-close').focus(); });
    this.h = hangar; this.career = career; this.onChange = onChange; this.r = research; this.onPick = onPick; this.tab = 'tree'; this.flt = { skins: 'all', pilots: 'all' }; this.own = { skins: false, pilots: false };
    $('hangar-close').addEventListener('click', () => this.close());
    $('hangar').addEventListener('keydown', (e) => { if (e.key === 'Escape') this.close(); });
    hangar.onChange(() => this.render());
    research.onChange(() => { if (!$('hangar').hidden) this.render(); });
  }
  open(tab) { if (tab) this.tab = tab; $('menu').hidden = true; $('hangar').hidden = false; this.render(); $('hangar-close').focus(); }
  close() { $('hangar').hidden = true; $('menu').hidden = false; if (this.onChange) this.onChange(); }
  render() {
    const d = this.h.data;
    $('hangar-credits').textContent = `${d.credits.toLocaleString('hu-HU')} kredit · ${this.r.kp.toLocaleString('hu-HU')} KP`;
    $('hangar-tabs').innerHTML = TABS.map(([id, name]) => `<button type="button" class="tab${id === this.tab ? ' on' : ''}" data-tab="${id}">${name}</button>`).join('');
    for (const b of $('hangar-tabs').querySelectorAll('button')) b.onclick = () => { this.tab = b.dataset.tab; this.render(); };
    const body = $('hangar-body');
    body.innerHTML = this[this.tab]();
    for (const b of body.querySelectorAll('[data-act]')) b.onclick = () => this.act(b.dataset.act, b.dataset.id);
    if (this.tab === 'save') {
      $('save-import').onchange = async (e) => {
        const f = e.target.files[0]; if (!f) return;
        const err = await importSave(f);
        $('save-msg').textContent = err || 'Betöltve! Az oldal újraindul…';
        if (!err) setTimeout(() => location.reload(), 900);
      };
    }
  }
  act(kind, id) {
    const h = this.h, fail = () => { $('hangar-msg').textContent = 'Nincs elég kredit – szerezz többet a levegőben!'; };
    $('hangar-msg').textContent = '';
    // a bought or chosen paint of the shop takes the place of the own one
    const ownOff = () => { const p = loadPaint(); if (p.on) { p.on = false; savePaint(p); if (this.onPaint) this.onPaint(); } };
    if (kind === 'buy-skin') { if (!h.buySkin(id)) fail(); else ownOff(); }
    else if (kind === 'equip-skin') { ownOff(); h.equipSkin(id); }
    else if (kind === 'paint-edit') { this.painter.open((document.querySelector('input[name=plane]:checked') || {}).value); return; }
    else if (kind === 'paint-on' || kind === 'paint-off') { const p = loadPaint(); p.on = kind === 'paint-on'; savePaint(p); if (this.onPaint) this.onPaint(); if (this.onChange) this.onChange(); }
    else if (kind === 'buy-pilot') { if (!h.buyPilot(id)) fail(); }
    else if (kind === 'equip-pilot') h.equipPilot(id === '-' ? null : id);
    else if (kind === 'flt') { const [t, v] = id.split(':'); this.flt[t] = v; }
    else if (kind === 'own') { this.own[id] = !this.own[id]; }
    else if (kind === 'buy-mod') { if (!h.buyMod(id)) fail(); }
    else if (kind === 'toggle-mod') h.toggleMod(id);
    else if (kind === 'free-jet' || kind === 'buy-jet' || kind === 'buy-jmod' || kind === 'fly-jet') this.research(kind, id);
    else if (kind === 'buy-skill') {
      const sk = PILOT_SKILLS.find((x) => x.id === id), lv = this.r.pilotLevel(id);
      if (sk && this.r.buyPilot(id)) $('hangar-msg').textContent = `${sk.name}: ${lv + 1}. szint kész (${sk.eff(lv + 1)}).`;
      else if (sk && lv < PILOT_MAX) $('hangar-msg').textContent = `Nincs elég KP: még ${sk.prices[lv] - this.r.kp} kell (kb. ${Math.ceil((sk.prices[lv] - this.r.kp) / KP_KILL)} lelövés).`;
    }
    else if (kind === 'export') exportSave();
    this.render();
  }
  // the tech tree's buttons
  research(kind, id) {
    const r = this.r, msg = (t) => { $('hangar-msg').textContent = t; };
    const [k, m] = id.split(':'), name = ALL_SPECS[k] ? ALL_SPECS[k].short : k;
    const short = (p) => msg(`Nincs elég KP: még ${p - r.kp} kell (kb. ${Math.ceil((p - r.kp) / KP_KILL)} lelövés).`);
    if (kind === 'free-jet') { if (r.pickFree(k)) { msg(`${name}: a tiéd! ${r.free ? `Még ${r.free} gépet választhatsz ingyen.` : 'Elhasználtad az ingyenes választásokat – a többi gépet KP-ért fejlesztheted ki.'}`); if (this.onPick) this.onPick(k); } }
    else if (kind === 'buy-jet') { if (r.buy(k)) { msg(`${name} kifejlesztve – a tiéd!`); if (this.onPick) this.onPick(k); } else short(jetPrice(k)); }
    else if (kind === 'buy-jmod') { const mod = JET_MODS.find((x) => x.id === m); if (r.buyMod(k, m)) msg(`${name}: ${mod.name} beépítve.`); else if (mod) short(mod.price); }
    else if (kind === 'fly-jet') { if (this.onPick) this.onPick(k); msg(`${name} kiválasztva – a menüben indíthatsz.`); }
  }
  // one jet card of the tree: what it is, then what you can do with it
  jetCard(k, cur) {
    const r = this.r, s = ALL_SPECS[k], st = r.status(k), kn = (n) => `${Math.round(n / 1000)} kN`;
    const facts = `${s.engines} hajtómű, ${kn(s.thrustAb)} · ${s.gMax} G · ${Math.round(s.emptyMass).toLocaleString('hu-HU')} kg${s.trainer ? '' : ` · harcérték ${fmtBR(k)}`}`;
    let body;
    if (s.trainer) body = '<em>gyakorlógép – mindenkinek nyitva</em>';
    else if (st === 'free') body = `<button type="button" class="small primary" data-act="free-jet" data-id="${k}">🎁 Ezt választom (ingyen)</button>`;
    else if (st === 'locked') {
      const p = jetPrice(k), f = Math.min(1, r.kp / p);
      body = `<span class="kpbar"><i style="width:${Math.round(f * 100)}%"></i></span><span class="price">${p.toLocaleString('hu-HU')} KP</span>`
        + `<button type="button" class="small${f >= 1 ? ' primary' : ''}" data-act="buy-jet" data-id="${k}">Kifejlesztem</button>`;
    } else {
      // the modifications: one step each, with what it means on this very jet
      const eff = { engine: `${kn(s.thrustAb)} → ${kn(s.thrustAb * 1.04)}`, radar: s.radar ? `${Math.round(s.radar.searchRange / 1000)} → ${Math.round(s.radar.searchRange * 1.12 / 1000)} km` : '',
        ew: `${s.cm.flares} → ${Math.round(s.cm.flares * 1.5)} flare`, gsuit: `${(s.gLocG ?? 8.2).toFixed(1)} → ${((s.gLocG ?? 8.2) + 0.5).toFixed(1)} G` };
      body = '<span class="owned">✓ a tiéd</span><div class="jmods">' + JET_MODS.map((m) => {
        const has = r.hasMod(k, m.id);
        return `<div class="jmod${has ? ' on' : ''}"><div><b>${m.name}</b><span>${m.desc}${eff[m.id] ? ` · <i>${eff[m.id]}</i>` : ''}</span></div>`
          + (has ? '<em>beépítve</em>' : `<div class="jc"><span class="price">${m.price} KP</span><button type="button" class="small" data-act="buy-jmod" data-id="${k}:${m.id}">Beépítem</button></div>`) + '</div>';
      }).join('') + '</div>'
        + (k === cur ? '<em>ezzel repülsz</em>' : `<button type="button" class="small" data-act="fly-jet" data-id="${k}">Ezzel repülök</button>`);
    }
    return `<div class="item${st === 'locked' ? ' locked' : ''}${k === cur ? ' sel' : ''}"><b>${s.name}</b><span>${facts}</span>${body}</div>`;
  }
  tree() {
    const r = this.r, cur = (document.querySelector('input[name=plane]:checked') || {}).value;
    const ground = Object.entries(KP_GROUND).map(([, v]) => v), refund = this.h.data.upRefund;
    return `<p class="tree-head"><b>${r.kp.toLocaleString('hu-HU')} KP</b> · ${r.free ? `<b>${r.free}</b> gépet választhatsz ingyen` : 'az ingyenes gépeidet már kiválasztottad'}</p>`
      + `<p class="hint">Kutatópont (KP): 1 lelövés = ${KP_KILL} KP, földi cél ${Math.min(...ground)}–${Math.max(...ground)} KP. Egy új gép ${jetPrice('f16')} KP (kb. 10 lelövés). `
      + 'A fejlesztések kicsik és valósághűek, mint a valódi gépeken: mindegyiket egyszer lehet beépíteni. Tesztrepülésben bármelyik gépet kipróbálhatod.</p>'
      + (r.veteranKp ? `<p class="hint">Az eddigi repüléseidért ${r.veteranKp.toLocaleString('hu-HU')} KP kezdőtőkét kaptál.</p>` : '')
      + (refund ? `<p class="hint">A régi, túl erős fejlesztéseidért (+15% tolóerő, +60 életerő…) visszakaptad a ${refund.toLocaleString('hu-HU')} kreditet.</p>` : '')
      + PLANE_GROUPS.map(([g, keys]) => `<h3 class="tree-g">${g}</h3><div class="grid">${keys.map((k) => this.jetCard(k, cur)).join('')}</div>`).join('');
  }
  // pilot training (research.js PILOT_SKILLS): three small steps of each skill, for every jet
  train() {
    const r = this.r, pips = (lv) => `<span class="pips">${[0, 1, 2].map((i) => `<i${i < lv ? ' class="on"' : ''}></i>`).join('')}</span>`;
    return `<p class="tree-head"><b>${r.kp.toLocaleString('hu-HU')} KP</b> · a pilótád fejlődik, nem a gép: minden gépeden számít</p>`
      + '<p class="hint">Mindenből három kicsi, valósághű lépés – nagyjából ennyit ad egy valódi kiképzés. KP-t lelövésért, földi célért, a napi harci feladatokért és a meccs közbeni kihívásokért kapsz.</p>'
      + '<div class="grid">' + PILOT_SKILLS.map((sk) => {
        const lv = r.pilotLevel(sk.id), price = lv < PILOT_MAX ? sk.prices[lv] : 0;
        return `<div class="item${lv ? ' sel' : ''}"><b>${sk.name}</b>${pips(lv)}<span>${sk.desc}</span>`
          + `<span class="owned">${lv ? `most: ${sk.eff(lv)}` : 'még nincs kiképezve'}</span>`
          + (lv >= PILOT_MAX ? '<em>teljesen kiképezve</em>'
            : `<div class="jc"><span class="price">${price} KP</span><button type="button" class="small${r.kp >= price ? ' primary' : ''}" data-act="buy-skill" data-id="${sk.id}">${lv + 1}. szint: ${sk.eff(lv + 1)}</button></div>`)
          + '</div>';
      }).join('') + '</div>';
  }
  price(n, owned) { return owned ? '<span class="owned">megvan</span>' : `<span class="price">${n.toLocaleString('hu-HU')} kr</span>`; }
  // the filter row of the skins and pilot outfits: by rarity, and "only what I own"
  filters(tab, list, owned) {
    const total = list.length, have = list.filter((x) => owned[x.id]).length;
    const chip = (v, label) => `<button type="button" class="small${this.flt[tab] === v ? ' primary' : ''}" data-act="flt" data-id="${tab}:${v}">${label}</button>`;
    const real = list.filter((x) => x.real).length;
    return `<div class="buttons" style="margin:6px 0">${chip('all', `Mind (${total})`)}${Object.keys(RARITY).map((k) => chip(k, `${RARITY[k]} (${list.filter((x) => x.rarity === k).length})`)).join('')}${real ? chip('real', `Valódi festések (${real})`) : ''}`
      + `<button type="button" class="small${this.own[tab] ? ' primary' : ''}" data-act="own" data-id="${tab}">Megvan: ${have}</button></div>`;
  }
  skins() {
    const d = this.h.data, list = SKINS.filter((s) => (this.flt.skins === 'all' || (this.flt.skins === 'real' ? s.real : s.rarity === this.flt.skins)) && (!this.own.skins || d.skins[s.id]));
    // the own paint (paint editor) first: free, on every jet, the friends see it too
    const p = loadPaint(), ps = paintSkin({ ...p, on: true }), mine = p.on;
    const card = `<div class="item paint-own${mine ? ' sel' : ''}"><img class="swatch" alt="" src="${swatch({ ...ps, color: p.base, pattern: p.pattern === 'none' ? null : p.pattern })}" style="width:56px;height:56px;border-radius:6px;object-fit:cover">`
      + `<div><b>Saját festés</b><span>Saját alapszín, álcaminta, fényesség, orrszám, betűk és embléma – ingyen, minden gépeden. A barátaid online ugyanígy látják.</span></div>`
      + `<div class="acts">${mine ? '<em>felszerelve</em><button type="button" class="small" data-act="paint-off">Kikapcsolom</button>' : '<button type="button" class="small" data-act="paint-on">Felszerelem</button>'}`
      + `<button type="button" class="small primary" data-act="paint-edit">Szerkesztő megnyitása</button></div></div>`;
    return `<p class="hint">A festés a te gépedre kerül (minden típusra). Az ellenség marad gyári szürke. ${SKINS.length} festés van.</p>` + `<div class="grid">${card}</div>` + this.filters('skins', SKINS, d.skins) + '<div class="grid">' + list.map((s) => {
      const own = !!d.skins[s.id], on = d.skin === s.id && !mine;
      const sw = `<img class="swatch" alt="" src="${swatch(s)}" style="width:56px;height:56px;border-radius:6px;object-fit:cover">`;
      const btn = on ? '<em>felszerelve</em>' : own ? `<button type="button" class="small" data-act="equip-skin" data-id="${s.id}">Felszerelem</button>`
        : `<button type="button" class="small primary" data-act="buy-skin" data-id="${s.id}">Megveszem</button>`;
      return `<div class="item${on ? ' sel' : ''}">${sw}<b>${s.name}</b>${s.rarity ? `<span class="rar rar-${s.rarity}">${RARITY[s.rarity]}</span>` : ''}${s.real ? `<span style="font-size:11px;opacity:.8">${s.note} · csak: ${s.jets.map((j) => (ALL_NAMES[j] || j)).join(', ')}</span>` : ''}${this.price(s.price, own)}${btn}</div>`;
    }).join('') + '</div>';
  }
  pilots() {
    const d = this.h.data, list = PILOT_SKINS.filter((s) => (this.flt.pilots === 'all' || s.rarity === this.flt.pilots) && (!this.own.pilots || d.pilots[s.id]));
    const none = `<div class="item big${d.pilot ? '' : ' sel'}" data-fit><img alt="" src="${outfitUrl(null)}" class="fit-pic"><div><b>Alap egyenruha</b></div><span>Zöld repülőruha, szürke sisak. Átlátszó napellenző, nincs színezés.</span>${d.pilot ? '<button type="button" class="small" data-act="equip-pilot" data-id="-">Felszerelem</button>' : '<em>felszerelve</em>'}</div>`;
    const glass = (s) => `${s.mirror ? 'tükörbevonatú ' : ''}üveg · fényáteresztés ${Math.round(s.visorT * 100)}%`;
    return `<p class="hint">Tíz kidolgozott repülő-öltözet. A napellenző valódi üveg: a pilótafülke-nézetben (V) a színe és sötétsége befolyásolja, mit látsz. A rádió portréján és a katapultált pilótán is látszik. Ha a megvett öltözeted: ${PILOT_SKINS.length} van.</p>` + this.filters('pilots', PILOT_SKINS, d.pilots) + '<div class="grid">' + none + list.map((s) => {
      const own = !!d.pilots[s.id], on = d.pilot === s.id;
      const btn = on ? '<em>felszerelve</em>' : own ? `<button type="button" class="small" data-act="equip-pilot" data-id="${s.id}">Felszerelem</button>`
        : `<button type="button" class="small primary" data-act="buy-pilot" data-id="${s.id}">Megveszem</button>`;
      return `<div class="item big${on ? ' sel' : ''}" data-fit><img alt="" src="${outfitUrl(s.id)}" class="fit-pic"><div><b>${s.name}</b> <span class="rar rar-${s.rarity}">${RARITY[s.rarity]}</span></div><span>${s.desc}</span><span style="display:flex;align-items:center;gap:8px"><i style="width:18px;height:18px;border-radius:50%;background:${hex(s.visor)};border:1px solid #fff6;display:inline-block"></i>${glass(s)}</span><div>${this.price(s.price, own)} ${btn}</div></div>`;
    }).join('') + '</div>';
  }
  mods() {
    return '<div class="grid">' + MODS.map((m) => {
      const own = !!this.h.data.mods[m.id], on = this.h.modOn(m.id);
      const btn = own ? `<button type="button" class="small${on ? ' primary' : ''}" data-act="toggle-mod" data-id="${m.id}">${on ? 'BE' : 'KI'}</button>`
        : `<button type="button" class="small primary" data-act="buy-mod" data-id="${m.id}">Megveszem</button>`;
      return `<div class="item"><b>${m.name}</b><span>${m.desc}</span>${this.price(m.price, own)}${btn}</div>`;
    }).join('') + '</div>';
  }
  intel() {
    const v = this.career.data.victims || {};
    return '<p class="hint">Minden ellenségtípus adatlapja az első lelövéskor nyílik meg (a roncsból fejtjük vissza).</p><div class="grid">' +
      Object.keys(BANDITS).map((k) => {
        const s = BANDITS[k], n = v[k] || 0;
        if (!n) return `<div class="item locked"><b>??? – ${s.short}</b><span>Lőj le egyet, hogy megfejtsd az adatait.</span></div>`;
        const mass = s.emptyMass + s.internalFuel * 0.5 + 700, tw = s.thrustAb / (mass * 9.81);
        const rows = [['Tolóerő (utánégető)', `${Math.round(s.thrustAb / 1000)} kN`], ['Harci tömeg', `${Math.round(mass).toLocaleString('hu-HU')} kg`],
          ['Tolóerő/tömeg', tw.toFixed(2)], ['Max terhelés', `${s.gMax} G`], ['Orsózás', `${s.rollRate}°/s`], ['Max állásszög', `${s.alphaLimit}°`],
          ['Radar keresés / lock', `${Math.round(s.radar.searchRange / 1000)} / ${Math.round(s.radar.lockRange / 1000)} km`],
          ['Radarjel szemből', `${s.rcsFront} m²`], ['Gépágyú', `${s.gun.name}, ${s.gun.ammo} lőszer`], ['Lelőtted', `${n}×`]];
        return `<div class="item big"><b>${s.short} – adatlap</b><dl>${rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl><span class="tipp">${TIPS[k] || TIPS.generic(s)}</span></div>`;
      }).join('') + '</div>';
  }
  save() {
    const d = this.h.data;
    return `<p>Az egész előrehaladásod (kreditek, vásárlások, karrier, kitüntetések, beállítások) egy fájlban. Mentsd el, és egy másik gépen vagy böngészőben töltsd vissza – mint egy memóriakártya.</p>
      <div class="buttons"><button type="button" class="primary" data-act="export">⤓ Mentés letöltése</button>
      <label class="filebtn">⤒ Mentés betöltése<input type="file" id="save-import" accept=".json,application/json" hidden></label></div>
      <p class="hint" id="save-msg"></p>
      <p class="hint">Eddig összesen ${d.earned.toLocaleString('hu-HU')} kreditet szereztél. Betöltéskor a mostani állás biztonsági másolatba kerül.</p>`;
  }
}
