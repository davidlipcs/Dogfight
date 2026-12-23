// Live cockpit displays: every screen of the instrument panel is a canvas texture with pages like the real
// ones - radar (B-scope), situation map (HSD / AMPCD), stores (SMS), engines and performance, RWR, and the
// data line (F-16 DED / Hornet UFCD).  They show more than the HUD overlay: target type and data, energy
// rate (Ps), thrust to weight, fuel to get home, the combat zone and the base on a map.
import { THREE, V, sub, len, norm, dot, clamp, DEG, toLocal, headingDeg, angleBetween } from './util.js';
import { isa } from './flight.js';
import { IR, ARH } from './specs.js';
import { STT, ACM, OFF, launchZone } from './weapons.js';
import { isBomberModel, topView } from './bombers.js';

const C = {
  bg: '#020805', g: '#52ff73', gd: '#2c9c47', gdd: '#14451f', w: '#eaffea', a: '#ffc23a', r: '#ff4b3b', c: '#62d9ff',
};
const FONT = '"JetBrains Mono", Consolas, "Courier New", monospace';
const PAGE_NAMES = { radar: 'RDR', sa: 'SA', sms: 'SMS', eng: 'ENG', rwr: 'RWR' };

// screen name -> canvas size, pages and the key that cycles them
const LAYOUTS = {
  f16: {
    mfd_l: { w: 512, h: 512, pages: ['radar', 'sms', 'eng'], key: 'J', inset: 0.09 },
    mfd_r: { w: 512, h: 512, pages: ['sa', 'eng', 'sms'], key: 'K', inset: 0.09 },
    ded: { w: 512, h: 180, pages: ['ded'], inset: 0.04 },
    rwr: { w: 256, h: 256, pages: ['rwrmini'], inset: 0.04 },
  },
  fa18: {
    screen_ddi_l: { w: 512, h: 512, pages: ['eng', 'sms', 'rwr'], key: 'J' },
    screen_ddi_r: { w: 512, h: 512, pages: ['radar', 'sms'], key: 'K' },
    screen_ampcd: { w: 512, h: 512, pages: ['sa', 'rwr'], key: 'L' },
    screen_ufcd: { w: 512, h: 420, pages: ['ded'] },
  },
  f15: {
    screen_lad_l: { w: 512, h: 512, pages: ['radar', 'sms'], key: 'J' },
    screen_lad_r: { w: 512, h: 512, pages: ['sa', 'eng', 'rwr'], key: 'K' },
    screen_ufc: { w: 512, h: 205, pages: ['ded'] },
  },
  f22: {
    screen_mfd_l: { w: 512, h: 512, pages: ['eng', 'rwr'], key: 'J' },
    screen_mfd_r: { w: 512, h: 512, pages: ['radar', 'sms'], key: 'K' },
    screen_pmfd: { w: 512, h: 512, pages: ['sa', 'rwr'], key: 'L' },
    screen_mfd_c: { w: 512, h: 512, pages: ['sms'] },
    screen_ufd_l: { w: 512, h: 394, pages: ['ded'] },
    screen_ufd_r: { w: 333, h: 256, pages: ['rwrmini'] },
  },
};
// the other jets' own panels (tools/blender/jk_blend.py COCKPIT_STYLES builds their screens under these names, the
// canvases have the screens' shape); dials: the round instruments of an analog screen
Object.assign(LAYOUTS, {
  viper: {
    screen_mfd_l: { w: 512, h: 512, pages: ['radar', 'sms', 'eng'], key: 'J' },
    screen_mfd_r: { w: 512, h: 512, pages: ['sa', 'eng', 'rwr'], key: 'K' },
    screen_ded: { w: 512, h: 205, pages: ['ded'] },
    screen_rwr: { w: 256, h: 256, pages: ['rwrmini'] },
    screen_adi: { w: 256, h: 256, pages: ['dials'], dials: ['adi'], analog: true },
  },
  eagle_old: {
    screen_vsd: { w: 384, h: 384, pages: ['radar', 'sa'], key: 'J' },
    screen_tews: { w: 256, h: 256, pages: ['rwrmini'] },
    screen_dials: { w: 512, h: 256, pages: ['dials'], dials: ['asi', 'adi', 'alt'], analog: true },
    screen_dials_eng: { w: 512, h: 256, pages: ['dials'], dials: ['rpm', 'egt', 'fuel'], analog: true },
  },
  panoramic: {
    screen_pcd_l: { w: 640, h: 512, pages: ['pfd', 'sa', 'sms'], key: 'J' },
    screen_pcd_r: { w: 640, h: 512, pages: ['radar', 'eng', 'rwr'], key: 'K' },
    screen_isfd: { w: 256, h: 192, pages: ['pfd'] },
  },
  flanker: {
    screen_mfi_l: { w: 576, h: 450, pages: ['pfd', 'sms', 'eng'], key: 'J' },
    screen_mfi_r: { w: 576, h: 450, pages: ['radar', 'sa', 'rwr'], key: 'K' },
    screen_pui: { w: 448, h: 256, pages: ['ded'] },
    screen_stby: { w: 256, h: 256, pages: ['dials'], dials: ['adi'], analog: true },
  },
  felon: {
    screen_mfi_l: { w: 640, h: 512, pages: ['sa', 'pfd', 'eng'], key: 'J' },
    screen_mfi_r: { w: 640, h: 512, pages: ['radar', 'sms', 'rwr'], key: 'K' },
    screen_low_l: { w: 448, h: 224, pages: ['ded'] },
    screen_low_r: { w: 448, h: 224, pages: ['spo'] },
  },
  fulcrum: {
    screen_ipv: { w: 384, h: 384, pages: ['radar', 'sa'], key: 'K' },
    screen_spo: { w: 384, h: 192, pages: ['spo'] },
    screen_dials: { w: 512, h: 256, pages: ['dials'], dials: ['asi', 'adi', 'alt'], analog: true },
    screen_dials_eng: { w: 512, h: 256, pages: ['dials'], dials: ['rpm', 'egt', 'fuel'], analog: true },
  },
  gripen: {
    screen_mfd_l: { w: 400, h: 528, pages: ['pfd', 'eng'], key: 'J' },
    screen_mfd_c: { w: 400, h: 528, pages: ['sa', 'rwr'], key: 'L' },
    screen_mfd_r: { w: 400, h: 528, pages: ['radar', 'sms'], key: 'K' },
  },
  typhoon: {
    screen_mhdd_l: { w: 512, h: 512, pages: ['eng', 'sms', 'rwr'], key: 'J' },
    screen_mhdd_c: { w: 512, h: 512, pages: ['sa', 'pfd'], key: 'L' },
    screen_mhdd_r: { w: 512, h: 512, pages: ['radar', 'sms'], key: 'K' },
  },
  rafale: {
    screen_hld: { w: 554, h: 400, pages: ['sa', 'radar'], key: 'L' },
    screen_lat_l: { w: 448, h: 448, pages: ['eng', 'sms', 'rwr'], key: 'J' },
    screen_lat_r: { w: 448, h: 448, pages: ['radar', 'pfd'], key: 'K' },
  },
  j20: {
    screen_big_l: { w: 600, h: 450, pages: ['sa', 'pfd', 'eng'], key: 'J' },
    screen_big_r: { w: 600, h: 450, pages: ['radar', 'sms', 'rwr'], key: 'K' },
    screen_low_c: { w: 384, h: 256, pages: ['rwrmini'] },
    screen_ufcp: { w: 448, h: 192, pages: ['ded'] },
  },
  trainer: {
    screen_mfd_l: { w: 512, h: 512, pages: ['pfd', 'eng'], key: 'J' },
    screen_mfd_r: { w: 512, h: 512, pages: ['sa', 'sms'], key: 'K' },
    screen_ufcp: { w: 448, h: 192, pages: ['ded'] },
    screen_stby: { w: 256, h: 256, pages: ['dials'], dials: ['adi'], analog: true },
  },
  texan: {
    screen_eadi: { w: 320, h: 320, pages: ['pfd'] },
    screen_ehsi: { w: 320, h: 320, pages: ['dials'], dials: ['hsi'] },
    screen_dials_eng: { w: 448, h: 448, pages: ['dials'], dials: ['rpm', 'egt', 'fuel', 'g'], analog: true },
  },
});
// the bombers' flight decks (flightdeck.js): six displays, or an old panel of round dials
LAYOUTS.deck = {
  screen_d1: { w: 512, h: 512, pages: ['pfd'] }, screen_d2: { w: 512, h: 512, pages: ['sa', 'eng'], key: 'J' }, screen_d4: { w: 512, h: 512, pages: ['radar', 'rwr'], key: 'K' }, screen_d3: { w: 512, h: 512, pages: ['sms', 'eng'], key: 'L' },
  screen_d5: { w: 256, h: 256, pages: ['sa'] }, screen_d6: { w: 256, h: 256, pages: ['pfd'] },
};
LAYOUTS.deckdials = {
  screen_dials: { w: 512, h: 256, pages: ['dials'], dials: ['asi', 'adi', 'alt'], analog: true }, screen_dials_eng: { w: 512, h: 256, pages: ['dials'], dials: ['rpm', 'egt', 'fuel'], analog: true }, screen_dials2: { w: 512, h: 256, pages: ['dials'], dials: ['asi', 'adi', 'alt'], analog: true },
  screen_vsd: { w: 384, h: 384, pages: ['radar', 'sa'], key: 'K' }, screen_sms: { w: 384, h: 384, pages: ['sms', 'eng'], key: 'J' }, screen_tews: { w: 256, h: 256, pages: ['rwrmini'] },
};
LAYOUTS.foxhound = { ...LAYOUTS.fulcrum, screen_rear_radar: { w: 448, h: 448, pages: ['radar'] } };
const MODEL_LAYOUT = { f16: 'viper', fa18: 'fa18', f15: 'f15', f15a: 'eagle_old', f22: 'f22', f35: 'panoramic', su35: 'flanker',
  su57: 'felon', mig29: 'fulcrum', mig31: 'foxhound', gripen: 'gripen', typhoon: 'typhoon', rafale: 'rafale', j20: 'j20',
  t38: 'trainer', t45: 'trainer', t6: 'texan',
  b2: 'deck', b21: 'deck', h20: 'deck', b1b: 'deck', tu160: 'deck', h6: 'deck', tornado: 'deck', b52: 'deckdials', tu95: 'deckdials', tu22m: 'deckdials', vulcan: 'deckdials' };
// the jets' engines and radar warning receivers (the ENG and RWR pages' titles)
const ENGINE = { f16: 'F110-GE-129', fa18: 'F414-GE-400', f15: 'F110-GE-129', f15a: 'F100-PW-229', f22: 'F119-PW-100',
  f35: 'F135-PW-100', su35: 'AL-41F1S', su57: 'AL-41F1', mig29: 'RD-33', mig31: 'D-30F6', gripen: 'RM12', typhoon: 'EJ200',
  rafale: 'M88-2', j20: 'WS-10C', t38: 'J85-GE-5', t45: 'F405-RR-401', t6: 'PT6A-68',
  b2: 'F118-GE-100', b21: 'PW9000', b1b: 'F101-GE-102', b52: 'TF33-P-103', tu160: 'NK-32', tu95: 'NK-12MP', tu22m: 'NK-25', h6: 'D-30KP-2', h20: 'WS-10', vulcan: 'OLYMPUS 301', tornado: 'RB199' };
const RWR_NAME = { f16: 'ALR-56M', fa18: 'ALR-67', f15: 'ALQ-250', f15a: 'ALR-56C', f22: 'ALR-94', f35: 'ASQ-239', su35: 'L150',
  su57: 'L150', mig29: 'SPO-15', mig31: 'SPO-15', gripen: 'EWS-39', typhoon: 'DASS', rafale: 'SPECTRA', j20: 'RWR', t38: 'RWR', t45: 'RWR' };
// the analog instruments: black faces, white marks
const A = { panel: '#111315', face: '#050606', bezel: '#2c3033', mark: '#ece9dc', dim: '#8f8c83', amber: '#ffb52e', red: '#e0402f',
  sky: '#3f7fb3', ground: '#5c3d22', skyRu: '#2f8fc8', groundRu: '#6e4524', symbol: '#ffcf33' };
// the jet's own name of a missile class (R-73 for an AIM-9M station...), short for the small boxes
const nameOf = (ac, key) => ac.stations.find((s) => s.key === key)?.spec.name || key;
const short = (n) => n.replace(/^AIM-/, '').replace(/^MICA /, '');
const SIDE_KEYS = { left: 'J', right: 'K', center: 'L' };

const bearingTo = (ac, p) => ((Math.atan2(p.x - ac.pos.x, p.y - ac.pos.y) / DEG) + 360) % 360;
const pad3 = (d) => String(Math.round(d) % 360).padStart(3, '0');
const km = (m) => (m >= 10000 ? (m / 1000).toFixed(0) : (m / 1000).toFixed(1));

export class CockpitDisplays {
  constructor(spec, screens) {
    this.spec = spec; this.list = []; this.turn = 0; this.time = 0; this.gHi = 1; this.gLo = 1; this.dlzCache = new Map();
    const layout = LAYOUTS[MODEL_LAYOUT[spec.model]] || LAYOUTS[spec.mfdLayout] || LAYOUTS[spec.model] || LAYOUTS.f16;
    for (const [name, lay] of Object.entries(layout)) {
      const meshes = screens[name];
      if (!meshes || !meshes.length) continue;
      const canvas = document.createElement('canvas');
      canvas.width = lay.w; canvas.height = lay.h;
      const tex = new THREE.CanvasTexture(canvas);
      tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 8;
      const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
      for (const m of meshes) m.material = mat;
      this.list.push({ name, ...lay, canvas, g: canvas.getContext('2d'), tex, page: 0 });
    }
    this.fresh = true;
  }
  cycle(side) {
    const d = this.list.find((x) => x.key === SIDE_KEYS[side]);
    if (!d || d.pages.length < 2) return null;
    d.page = (d.page + 1) % d.pages.length;
    if (this.last) this.draw(d, this.last.ac, this.last.world, this.last.info);
    return PAGE_NAMES[d.pages[d.page]];
  }
  update(dt, ac, world, info) {
    this.time += dt;
    this.last = { ac, world, info };
    if (ac.alive) { this.gHi = Math.max(this.gHi, ac.fm.gLoad); this.gLo = Math.min(this.gLo, ac.fm.gLoad); }
    // half of the displays per frame (each one ~30 times a second), all of them the first time
    const n = this.fresh ? this.list.length : Math.ceil(this.list.length / 2);
    this.fresh = false;
    for (let k = 0; k < n; k++) this.draw(this.list[(this.turn++) % this.list.length], ac, world, info);
  }

  // --------------------------------------------------------------- drawing
  draw(d, ac, world, info) {
    const g = d.g;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = d.analog ? A.panel : C.bg; g.fillRect(0, 0, d.w, d.h);
    g.lineWidth = 2.5; g.lineCap = 'round'; g.lineJoin = 'round';
    const page = d.pages[d.page];
    // every page is drawn 512 wide (as tall as the screen's shape makes it) and scaled onto the canvas;
    // the old F-16 panel's bezels cover the screen edges: there the page is a little smaller
    const sc = d.w / 512, W = 512, H = d.h / sc, k = d.inset ? 1 - 2 * d.inset : 1;
    g.setTransform(k * sc, 0, 0, k * sc, d.w * (d.inset || 0), d.h * (d.inset || 0));
    if (!ac.alive) { this.text(g, 'NO DATA', W / 2, H / 2, C.gd, Math.round(H / 8), 'center'); d.tex.needsUpdate = true; return; }
    this[page](g, W, H, ac, world, info, d);
    if (d.pages.length > 1) this.osb(g, W, H, d);
    // a faint scanline glow: the screen reads as a display, not a sticker
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (!d.analog) {
      g.fillStyle = 'rgba(82,255,115,0.025)';
      for (let y = 0; y < d.h; y += 4) g.fillRect(0, y, d.w, 1);
    }
    d.tex.needsUpdate = true;
  }
  text(g, t, x, y, col, size, align = 'left', bold = true) {
    g.font = `${bold ? '700 ' : ''}${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle';
    g.fillStyle = col; g.fillText(t, x, y);
  }
  line(g, x1, y1, x2, y2, col, w = 2.5) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
  circle(g, x, y, r, col, w = 2.5, dash = null) {
    g.strokeStyle = col; g.lineWidth = w; if (dash) g.setLineDash(dash);
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
  }
  poly(g, pts, col, fill = false, w = 2.5) {
    g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
    for (const p of pts.slice(1)) g.lineTo(p[0], p[1]);
    g.closePath();
    if (fill) { g.fillStyle = col; g.fill(); } else { g.strokeStyle = col; g.lineWidth = w; g.stroke(); }
  }
  box(g, x, y, w, h, col, lw = 2.5) { g.strokeStyle = col; g.lineWidth = lw; g.strokeRect(x, y, w, h); }
  // push-button labels along the bottom edge: the pages of this display, the shown one boxed
  osb(g, W, H, d) {
    const n = d.pages.length, step = W / (n + 1);
    d.pages.forEach((p, i) => {
      const x = step * (i + 1), active = i === d.page;
      this.text(g, PAGE_NAMES[p], x, H - 18, active ? C.w : C.gd, 24, 'center');
      if (active) this.box(g, x - 34, H - 34, 68, 32, C.w, 2);
    });
    this.text(g, d.key, W - 14, H - 18, C.gdd, 20, 'right');
  }

  // ------------------------------------------------------------------ radar
  radar(g, W, H, ac, world, info) {
    const r = ac.radar, sp = r.spec;
    const x0 = 34, x1 = W - 74, y0 = 62, y1 = H - 150, cx = (x0 + x1) / 2, sw = x1 - x0, sh = y1 - y0;
    const tgt = r.locked || r.pending || r.selected;
    let scale = sp.searchRange > 80000 ? 80000 : 40000;
    if (r.mode === ACM) scale = 20000;
    else if (tgt) { const dd = len(sub(tgt.pos, ac.pos)); scale = [10000, 20000, 40000, 80000, 160000].find((s) => dd < s * 0.85) || 160000; }
    this.text(g, r.mode === OFF ? 'RDR OFF' : r.mode, 14, 24, r.mode === STT ? C.w : C.g, 28);
    this.text(g, `${scale / 1000} KM`, W / 2 - 20, 24, C.g, 28, 'center');
    this.text(g, (sp.name.match(/APG-\d+/) || [sp.name.split(/[ (]/)[0] || 'RADAR'])[0], W - 14, 24, C.gd, 22, 'right');
    // scope frame, azimuth and range ticks
    this.box(g, x0, y0, sw, sh, C.gd, 2);
    const azMax = sp.scanAz * DEG, toXY = (az, dist) => [cx + clamp(az / azMax, -1, 1) * sw / 2, y1 - Math.min(dist / scale, 1) * sh];
    for (const az of [-30, 0, 30]) { const x = cx + az / sp.scanAz * sw / 2; g.setLineDash([4, 10]); this.line(g, x, y0, x, y1, C.gdd, 2); g.setLineDash([]); }
    for (const k of [1, 2, 3]) { const y = y1 - sh * k / 4; this.line(g, x0, y, x0 + 14, y, C.gd); this.line(g, x1 - 14, y, x1, y, C.gd); }
    this.text(g, `${scale / 2000}`, x0 + 18, y1 - sh / 2, C.gd, 20);
    if (r.mode === OFF) { this.text(g, 'R = RADAR BE', cx, (y0 + y1) / 2, C.a, 30, 'center'); }
    else if (r.mode === ACM) {
      const w = sp.acmAz / sp.scanAz * sw / 2, y = y1 - Math.min(sp.acmRange / scale, 1) * sh;
      this.poly(g, [[cx - w, y1], [cx - w, y], [cx + w, y], [cx + w, y1]], C.a);
    } else if (r.mode !== STT) {
      const x = cx + r.beamAz / azMax * sw / 2;
      this.line(g, x, y1, x, y0, 'rgba(82,255,115,0.35)', 3);
    }
    // own heading caret
    this.poly(g, [[cx, y1 + 4], [cx - 10, y1 + 20], [cx + 10, y1 + 20]], C.g);
    for (const [t, c] of r.contacts) {
      if (t === r.locked) continue;
      const [x, y] = toXY(c.az, c.range);
      const col = t.team === ac.team ? C.c : C.g;
      g.fillStyle = col; g.fillRect(x - 9, y - 9, 18, 18);
      const hl = toLocal(ac.quat, c.vel), hn = Math.hypot(hl.x, hl.y);
      if (hn > 1) this.line(g, x, y, x + hl.x / hn * 30, y - hl.y / hn * 30, col);
      this.text(g, (c.pos.z / 1000).toFixed(0), x + 14, y + 16, C.gd, 20);
      if (t === r.selected) this.box(g, x - 16, y - 16, 32, 32, C.w, 2);
    }
    if (r.pending && Math.floor(this.time * 8) % 2 === 0) {
      const [az, , dd] = r.anglesTo(r.pending.pos), [x, y] = toXY(az, dd);
      this.box(g, x - 20, y - 20, 40, 40, C.a, 3);
    }
    let lines;
    if (r.locked && r.trackPos) {
      const [az, , dd] = r.anglesTo(r.trackPos), [x, y] = toXY(az, dd), col = r.lostTime > 0 ? C.a : C.w;
      this.poly(g, [[x, y - 16], [x + 16, y], [x, y + 16], [x - 16, y]], col, true);
      const hl = toLocal(ac.quat, r.trackVel), hn = Math.hypot(hl.x, hl.y);
      if (hn > 1) this.line(g, x, y, x + hl.x / hn * 44, y - hl.y / hn * 44, col, 3.5);
      const t = r.locked, rel = sub(r.trackPos, ac.pos), vc = -dot(sub(r.trackVel, ac.vel), norm(rel));
      const aspDeg = angleBetween(r.trackVel, sub(ac.pos, r.trackPos)) / DEG;
      const side = toLocal(t.quat, sub(ac.pos, t.pos)).x >= 0 ? 'R' : 'L';
      const tm = len(r.trackVel) / isa(r.trackPos.z)[1];
      lines = [
        [`STT  ${km(dd)} KM   VC ${vc >= 0 ? '+' : ''}${Math.round(vc * 3.6)}`, r.notched ? C.a : C.w],
        [`MAG ${(r.trackPos.z / 1000).toFixed(1)} KM  M${tm.toFixed(2)}  ASP ${Math.round(aspDeg)}${side}`, C.g],
        [`NCTR: ${t.spec.short || t.spec.name}${r.notched ? '   NOTCH!' : r.lostTime > 0 ? '   MEMÓRIA' : ''}`, r.notched || r.lostTime > 0 ? C.a : C.g],
      ];
    } else {
      lines = [
        [`CÉLOK: ${[...r.contacts.keys()].filter((t) => t.team !== ac.team).length}`, C.g],
        [r.mode === ACM ? 'ACM: CÉL AZ ORR ELÉ' : 'T = LOCK   Y = KÖV. CÉL', r.mode === ACM ? C.a : C.gd],
        [r.selected ? `KIJELÖLT: ${km(len(sub(r.selected.pos, ac.pos)))} KM  ${(r.selected.pos.z / 1000).toFixed(1)} KM MAG` : '', C.gd],
      ];
    }
    lines.forEach(([t, col], i) => this.text(g, t, 22, y1 + 40 + i * 30, col, 24));
    this.dlz(g, W, H, ac, x1 + 34, y0, y1);
  }
  // launch zone of the selected missile against the locked target: Rmax, no-escape range, Rmin, the target
  dlz(g, W, H, ac, x, y0, y1) {
    const sp = ac.selectedSpec, r = ac.radar;
    let t = r.mode === STT ? r.locked : null;
    if (sp && sp.guidance === IR && ac.irSeeker.locked && !ac.irSeeker.target.isFlare) t = ac.irSeeker.target;
    this.text(g, sp ? (sp.ag ? 'AG' : sp.guidance === IR ? '9M' : '120') : '--', x, y0 - 18, C.g, 22, 'center');
    if (!sp || !t || sp.ag) return;
    const rel = sub(t.pos, ac.pos), dd = len(rel), closing = -dot(t.vel, norm(rel));
    let z = this.dlzCache.get(sp);
    if (!z || this.time - z.time > 0.5) { z = { time: this.time, v: launchZone(sp, ac.speed, ac.pos.z, closing) }; this.dlzCache.set(sp, z); }
    const [rmax, rne] = z.v, rmin = sp.minRange;
    const scale = Math.max(rmax * 1.25, dd * 1.05, 2000), ry = (v) => y1 - (y1 - y0) * clamp(v / scale, 0, 1);
    this.line(g, x, ry(rmin), x, ry(rmax), C.g, 4);
    for (const v of [rmax, rmin]) this.line(g, x - 12, ry(v), x + 12, ry(v), C.g, 3);
    this.line(g, x - 18, ry(rne), x + 18, ry(rne), C.g, 3);
    const yy = ry(dd), inRng = dd > rmin && dd < rmax;
    this.poly(g, [[x - 30, yy - 11], [x - 14, yy], [x - 30, yy + 11]], inRng ? C.r : C.w, true);
    this.text(g, km(rmax), x, ry(rmax) - 18, C.gd, 20, 'center');
    if (inRng && Math.floor(this.time * 4) % 2 === 0) this.text(g, dd < rne ? 'NOESC' : 'SHOOT', x, y1 + 24, C.r, 20, 'center');
  }

  // ------------------------------------------------------- situation map
  sa(g, W, H, ac, world, info) {
    const hdg = Math.atan2(ac.forward.x, ac.forward.y), ch = Math.cos(hdg), sh = Math.sin(hdg);
    // the enemies somebody on our side sees or has on radar (spot.js); on Easy all of them
    const cx = W / 2, cy = H * 0.66, enemies = world.aircraft.filter((t) => t.alive && t.team !== ac.team && (!info.spot || info.spot.known(t, world.time)));
    const nearest = enemies.reduce((m, t) => Math.min(m, len(sub(t.pos, ac.pos))), Infinity);
    const toZone = info.zone ? Math.hypot(info.zone.x - ac.pos.x, info.zone.y - ac.pos.y) : 0;
    let range = 40000;
    if (nearest < 14000) range = 20000;
    else if (nearest > 40000 && toZone > 38000) range = 80000;
    const k = (H * 0.58) / range;
    const toS = (p) => {
      const rx = p.x - ac.pos.x, ry = p.y - ac.pos.y;
      return [cx + (rx * ch - ry * sh) * k, cy - (rx * sh + ry * ch) * k];
    };
    g.save();
    g.beginPath(); g.rect(6, 50, W - 12, H - 110); g.clip();
    // range rings and compass rose
    this.circle(g, cx, cy, range * k, C.gd, 3); this.circle(g, cx, cy, range * k / 2, C.gd, 2.5, [8, 10]);
    for (let a = 0; a < 360; a += 30) {
      const ang = a * DEG - hdg, r0 = range * k, r1 = r0 - (a % 90 ? 10 : 18);
      this.line(g, cx + Math.sin(ang) * r0, cy - Math.cos(ang) * r0, cx + Math.sin(ang) * r1, cy - Math.cos(ang) * r1, C.gd, 2);
      if (a % 90 === 0) this.text(g, 'ÉKDN'[a / 90], cx + Math.sin(ang) * (r0 - 34), cy - Math.cos(ang) * (r0 - 34), C.gd, 22, 'center');
    }
    // base and its safe area, the combat zone
    if (info.base) {
      const [bx, by] = toS(info.base);
      this.circle(g, bx, by, info.base.r * k, 'rgba(98,217,255,0.55)', 2.5, [10, 8]);
      g.save(); g.translate(bx, by); g.rotate(-hdg);
      g.fillStyle = C.c; g.fillRect(-4, -16, 8, 32); g.restore();
      this.text(g, 'BÁZIS', bx + 12, by - 18, C.c, 20);
    }
    if (info.zone) {
      const [zx, zy] = toS(info.zone);
      this.circle(g, zx, zy, info.zone.r * k, 'rgba(255,75,59,0.7)', 3, [14, 10]);
      this.text(g, info.zone.label || 'HARCI ZÓNA', zx, zy, 'rgba(255,75,59,0.85)', 20, 'center');
    }
    // contacts: radar tracks filled, the rest of the picture (datalink) hollow
    for (const t of enemies) {
      const [x, y] = toS(t.pos), th = Math.atan2(t.forward.x, t.forward.y) - hdg;
      const tri = [[0, -14], [10, 10], [-10, 10]].map(([px, py]) => [x + px * Math.cos(th) - py * Math.sin(th), y + px * Math.sin(th) + py * Math.cos(th)]);
      const tracked = ac.radar.contacts.has(t) || ac.radar.locked === t;
      this.poly(g, tri, C.r, tracked);
      const vx = Math.sin(th), vy = -Math.cos(th);
      this.line(g, x + vx * 14, y + vy * 14, x + vx * 34, y + vy * 34, C.r, 2);
      this.text(g, (t.pos.z / 1000).toFixed(0), x + 14, y + 14, C.r, 18);
      if (ac.radar.locked === t) this.box(g, x - 20, y - 20, 40, 40, C.w, 2.5);
    }
    // missiles: ours cyan, the ones coming at us red
    const blink = Math.floor(this.time * 6) % 2 === 0;
    for (const m of world.missiles) {
      if (!m.alive) continue;
      const [x, y] = toS(m.pos);
      if (m.shooter === ac) { g.fillStyle = C.c; g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill(); }
      else if ((m.guidedTarget === ac || m.intended === ac) && blink) this.text(g, 'M', x, y, C.r, 26, 'center');
    }
    // RWR bearings on the outer ring
    for (const t of ac.rwr.threats) {
      const r0 = range * k + 2, col = t.level === 'launch' ? C.r : t.level === 'lock' ? C.a : C.gd;
      this.line(g, cx + Math.sin(t.bearing) * r0, cy - Math.cos(t.bearing) * r0, cx + Math.sin(t.bearing) * (r0 - 24), cy - Math.cos(t.bearing) * (r0 - 24), col, 5);
    }
    g.restore();
    // own aircraft
    this.poly(g, [[cx, cy - 18], [cx + 12, cy + 12], [cx, cy + 5], [cx - 12, cy + 12]], C.w, true);
    // heading box, range, bearings to the zone and the base
    this.box(g, W / 2 - 46, 6, 92, 40, C.g, 2.5);
    this.text(g, pad3(headingDeg(ac.forward)), W / 2, 27, C.w, 30, 'center');
    this.text(g, `${range / 1000} KM`, 12, 27, C.gd, 22);
    this.text(g, `${enemies.length} BANDITA`, W - 12, 27, enemies.length ? C.r : C.gd, 22, 'right');
    const rows = [];
    if (info.zone) rows.push([`ZÓNA ${pad3(bearingTo(ac, info.zone))}° ${km(Math.max(0, toZone - info.zone.r))} KM`, toZone < info.zone.r ? C.r : C.a]);
    if (info.base) rows.push([`BÁZIS ${pad3(bearingTo(ac, info.base))}° ${km(Math.hypot(info.base.x - ac.pos.x, info.base.y - ac.pos.y))} KM`, C.c]);
    rows.forEach(([t, col], i) => this.text(g, t, i ? W - 12 : 12, H - 76, col, 21, i ? 'right' : 'left'));
  }

  // ----------------------------------------------------------------- stores
  sms(g, W, H, ac, world, info) {
    const sp = ac.spec, sel = ac.selected;
    this.text(g, 'SMS', 14, 26, C.g, 30);
    this.box(g, W - 196, 8, 184, 36, C.g, 2.5);
    this.text(g, 'MASTER ARM', W - 104, 27, C.w, 22, 'center');
    if (isBomberModel(sp.model)) return this.smsBig(g, W, H, ac);
    // planform from the spec's dimensions, stations at their real spanwise positions
    const span = sp.wingSpan, sx = (W - 60) / span, cx = W / 2, cy = 190;
    const half = span / 2 * sx, lenPx = Math.min(sp.length * sx * 0.62, 230);
    g.strokeStyle = C.gd; g.lineWidth = 2.5;
    this.poly(g, [[cx, cy - lenPx * 0.62], [cx + 16, cy - lenPx * 0.3], [cx + half, cy + 18], [cx + half, cy + 34], [cx + 22, cy + 40],
      [cx + 70, cy + lenPx * 0.42], [cx + 16, cy + lenPx * 0.38], [cx, cy + lenPx * 0.42], [cx - 16, cy + lenPx * 0.38],
      [cx - 70, cy + lenPx * 0.42], [cx - 22, cy + 40], [cx - half, cy + 34], [cx - half, cy + 18], [cx - 16, cy - lenPx * 0.3]], C.gd);
    for (const st of ac.stations) {
      const p = sp.stations[st.number], x = cx + p[0] * sx, y = cy + 34 + (Math.abs(p[0]) < 1.5 ? 30 : 0);
      const is9 = st.spec.guidance === IR, col = !st.loaded ? C.gdd : st.key === sel ? C.w : C.g;
      if (st.loaded) { g.fillStyle = col; g.fillRect(x - 15, y, 30, 54); }
      else this.box(g, x - 15, y, 30, 54, col, 2);
      this.text(g, short(st.spec.name), x, y + 70, st.loaded ? col : C.gdd, short(st.spec.name).length > 3 ? 16 : 20, 'center');
      this.text(g, String(st.number), x, y - 14, C.gd, 18, 'center');
      if (!st.loaded && st.reload !== undefined) this.text(g, `${Math.ceil(st.reload)}`, x, y + 27, C.a, 18, 'center');
    }
    const rows = [];
    for (const key of ac.weaponKeys()) {
      const total = ac.stations.filter((s) => s.key === key).length;
      rows.push([`${key === sel ? '>' : ' '} ${nameOf(ac, key).padEnd(9)} ${ac.missileCount(key)} / ${total}`, key === sel ? C.w : C.g]);
    }
    rows.push([`  GUN ${sp.gun.name}  ${ac.gun.ammo} RDS`, ac.gun.ammo ? C.g : C.a]);
    rows.push([`  FLARE ${ac.flares}   CHAFF ${ac.chaff}`, ac.flares ? C.g : C.a]);
    const s = ac.selectedSpec;
    let status = '', col = C.g;
    if (s && s.ag) { status = s.guided ? `${s.short}: GPS / LÉZER` : s.ag === 'bomb' ? 'BOMBA: CCIP' : `RAKÉTA: ${ac.missileCount(sel)} DB`; col = C.w; }
    else if (s && s.guidance === IR) {
      const sk = ac.irSeeker;
      const n9 = nameOf(ac, sel);
      status = sk.locked ? `${n9}: LOCK` : sk.candidate ? `${n9}: HŐFORRÁS (F)` : `${n9}: KERESÉS`;
      col = sk.locked ? C.w : sk.candidate ? C.a : C.gd;
    } else if (s && s.guidance === ARH) {
      const lock = ac.radar.mode === STT;
      status = lock ? `${nameOf(ac, sel)}: RADAR LOCK OK` : `${nameOf(ac, sel)}: NINCS LOCK (T)`; col = lock ? C.w : C.a;
    }
    rows.push([`  ${status}`, col]);
    rows.forEach(([t, c], i) => this.text(g, t, 18, 318 + i * 30, c, 23));
  }

  // a heavy bomber: seen from above, a box for each store in its bays (full, or empty when it has gone), the load by name
  smsBig(g, W, H, ac) {
    const T = topView(ac.spec.model), S = 268, x0 = W / 2 - S / 2, y0 = 34, k = S / 2 / T.half, sel = ac.selected, open = (ac.doors || 0) > 0.5;
    g.drawImage(T.tint(C.gd, 'line'), x0, y0, S, S);
    const groups = new Map(); for (const s of ac.stations) { const e = groups.get(s.key) || { n: 0, all: 0, spec: s.spec, m: [] }; const N = s.spec.rounds || 1, left = s.loaded ? (s.rounds ?? N) || N : 0; e.all += N; e.n += left; for (let i = 0; i < N; i++) e.m.push({ mount: s.mount, loaded: i < left }); groups.set(s.key, e); }
    // each rack is a column of small boxes at its place
    for (const [key, e] of groups) {
      const at = new Map(); for (const s of e.m) { const id = `${s.mount.x.toFixed(1)},${(s.mount.y / 6).toFixed(0)}`; if (!at.has(id)) at.set(id, []); at.get(id).push(s); }
      for (const L of at.values()) {
        const m = L[0].mount, bx = W / 2 + m.x * k * 1.6, by = y0 + S / 2 - (m.y - T.y0) * k, rows = Math.ceil(L.length / 3), w = 6, h = Math.min(9, 60 / rows);
        L.forEach((s, i) => { const x = bx + ((i % 3) - 1) * (w + 2) - w / 2, y = by + (Math.floor(i / 3) - rows / 2) * (h + 2); if (s.loaded) { g.fillStyle = key === sel ? C.w : C.g; g.fillRect(x, y, w, h); } else { g.strokeStyle = C.gdd; g.lineWidth = 1; g.strokeRect(x, y, w, h); } });
      }
    }
    this.text(g, open ? 'BOMBATÉR NYITVA' : 'BOMBATÉR ZÁRVA', 14, 58, open ? C.a : C.gd, 19);
    const rows = []; for (const [key, e] of groups) rows.push([`${key === sel ? '>' : ' '} ${(e.spec.short || e.spec.name).padEnd(9)} ${e.n} / ${e.all}`, key === sel ? C.w : e.n ? C.g : C.gdd]);
    if (ac.gun.ammo) rows.push([`  ${ac.spec.gun.name}  ${ac.gun.ammo} RDS`, C.g]);
    rows.push([`  FLARE ${ac.flares}   CHAFF ${ac.chaff}`, ac.flares ? C.g : C.a]);
    const s = ac.selectedSpec; if (s && s.ag) rows.push([`  ${s.guided ? `${s.short}: GPS / LÉZER` : 'SOROZAT: CCIP'}`, C.w]);
    rows.forEach(([t, c], i) => this.text(g, t, 18, 328 + i * 30, c, 23));
  }
  // ---------------------------------------------------- engines, fuel, performance
  eng(g, W, H, ac, world, info) {
    const fm = ac.fm, sp = ac.spec, n = sp.engines || 1, e = fm.engine;
    const ab = clamp((e - 1) / 0.1, 0, 1), dry = Math.min(e, 1);
    const rpm = e > 1 ? 100 + 2 * ab : 64 + 36 * Math.pow(dry, 0.7);
    const noz = e > 1 ? 25 + 75 * ab : 8 + 30 * (1 - dry);
    const egt = 420 + 430 * Math.pow(dry, 1.6) + 40 * ab;
    this.text(g, `ENG  ${ENGINE[sp.model] || ENGINE[sp.id] || 'F110-GE-129'}${n > 1 ? ' ×2' : ''}`, 14, 26, C.g, 26);
    // per engine: RPM bar, nozzle, temperature, fuel flow, thrust
    const colW = n > 1 ? 112 : 150;
    for (let k = 0; k < n; k++) {
      const x = 30 + k * colW, top = 64, bh = 180;
      this.text(g, n > 1 ? ['BAL', 'JOBB'][k] : 'RPM', x + 30, top, C.gd, 20, 'center');
      this.box(g, x + 10, top + 18, 40, bh, C.gd, 2);
      const f = clamp((rpm - 50) / 55, 0, 1);
      g.fillStyle = e > 1 ? C.a : C.g; g.fillRect(x + 12, top + 20 + bh * (1 - f), 36, bh * f - 4);
      this.text(g, `${Math.round(rpm)}%`, x + 30, top + bh + 40, e > 1 ? C.a : C.w, 24, 'center');
      this.text(g, `NOZ ${Math.round(noz)}`, x + 30, top + bh + 70, C.g, 19, 'center');
    }
    const ff = fm.fuelFlow * 3600 / n, thr = fm.thrust / n / 1000;
    const L = [
      [`EGT ${Math.round(egt)}°C`, egt > 870 ? C.a : C.g],
      [`FF  ${Math.round(ff)} KG/H${n > 1 ? ' ×2' : ''}`, C.g],
      [`THR ${thr.toFixed(1)} KN${n > 1 ? ' ×2' : ''}`, C.g],
      [e > 1 ? `AB  ${Math.round(ab * 100)}%` : 'AB  KI', e > 1 ? C.a : C.gd],
    ];
    const xl = n > 1 ? 262 : 210;
    L.forEach(([t, c], i) => this.text(g, t, xl, 82 + i * 34, c, 23));
    // performance: thrust to weight, specific excess power, drag, mass, G range
    const mass = fm.mass, tw = fm.thrust / (mass * 9.81);
    const ps = fm.vel.z + dot(fm.vel, fm.accel) / 9.81;
    const toBase = info.base ? Math.hypot(info.base.x - ac.pos.x, info.base.y - ac.pos.y) : 0;
    const perKm = sp.fuelFlowDry * 0.35 / 0.23, bingo = toBase / 1000 * perKm + sp.internalFuel * 0.08;
    const minutes = fm.fuelFlow > 0.01 ? fm.fuel / fm.fuelFlow / 60 : 99;
    const R = [
      [`T/W ${tw.toFixed(2)}`, tw >= 1 ? C.w : C.g],
      [`PS  ${ps >= 0 ? '+' : ''}${Math.round(ps)} M/S`, ps >= 0 ? C.g : C.a],
      [`D   ${(fm.drag / 1000).toFixed(0)} KN`, C.g],
      [`M ${fm.mach.toFixed(2)}  ${Math.round(fm.ias * 3.6)} KM/H`, C.g],
      [`AOA ${(fm.alpha / DEG).toFixed(1)}° / ${sp.alphaLimit}°`, fm.alpha / DEG > sp.alphaLimit * 0.8 ? C.a : C.g],
      [`G ${fm.gLoad.toFixed(1)}  (+${this.gHi.toFixed(1)} / ${this.gLo.toFixed(1)})`, fm.gLoad > sp.gMax * 0.85 ? C.a : C.g],
    ];
    R.forEach(([t, c], i) => this.text(g, t, xl, 222 + i * 27, c, 22));
    // fuel
    const fy = H - 112, frac = clamp(fm.fuel / sp.internalFuel, 0, 1), low = fm.fuel < bingo;
    this.box(g, 14, fy - 14, W - 28, 26, C.gd, 2);
    g.fillStyle = low ? C.r : frac < 0.3 ? C.a : C.g; g.fillRect(16, fy - 12, (W - 32) * frac, 22);
    this.text(g, `FUEL ${Math.round(fm.fuel)} KG   ${minutes < 99 ? Math.floor(minutes) + ' PERC' : ''}`, 14, fy + 32, low ? C.r : C.w, 23);
    this.text(g, `BINGO ${Math.round(bingo)}`, W - 14, fy + 32, low ? C.r : C.gd, 21, 'right');
    this.text(g, `TÖMEG ${(mass / 1000).toFixed(1)} T`, W - 14, 26, C.gd, 21, 'right');
  }

  // -------------------------------------------------------------------- RWR
  rwr(g, W, H, ac, world, info, d, mini = false) {
    const cx = W / 2, cy = mini ? H / 2 : H * 0.42, R = mini ? Math.min(W, H) * 0.44 : W * 0.34;
    this.circle(g, cx, cy, R, C.gd, mini ? 2 : 2.5); this.circle(g, cx, cy, R * 0.5, C.gdd, 2);
    for (let k = 0; k < 12; k++) {
      const a = k * Math.PI / 6;
      this.line(g, cx + Math.sin(a) * R, cy - Math.cos(a) * R, cx + Math.sin(a) * R * 0.9, cy - Math.cos(a) * R * 0.9, C.gd, 2);
    }
    this.poly(g, [[cx, cy - 10], [cx + 8, cy + 8], [cx - 8, cy + 8]], C.g);
    if (!mini) this.text(g, `RWR  ${RWR_NAME[ac.spec.model] || 'ALR-67'}`, 14, 26, C.g, 26);
    const blink = Math.floor(this.time * 6) % 2 === 0;
    for (const t of ac.rwr.threats) {
      let rad = R * 0.8, col = C.g;
      if (t.level === 'launch') { rad = R * 0.3; col = C.r; if (!blink) continue; } else if (t.level === 'lock') { rad = R * 0.55; col = C.a; }
      const x = cx + Math.sin(t.bearing) * rad, y = cy - Math.cos(t.bearing) * rad;
      this.text(g, t.symbol, x, y, col, mini ? 26 : 34, 'center');
      if (t.level !== 'search') this.circle(g, x, y, mini ? 18 : 26, col, 3);
    }
    if (mini) return;
    const rows = [];
    for (const { missile: m, dist } of ac.rwr.incoming) {
      const closing = dot(sub(m.vel, ac.vel), norm(sub(ac.pos, m.pos))), tti = closing > 1 ? dist / closing : null;
      rows.push([`RAKÉTA ${m.spec.name} ${km(dist)} KM${tti !== null && tti < 60 ? '  ' + tti.toFixed(0) + ' S' : ''}`, C.r]);
    }
    if (!rows.length) rows.push([ac.rwr.threats.length ? `${ac.rwr.threats.length} RADAR FIGYEL` : 'NINCS FENYEGETÉS', ac.rwr.threats.length ? C.a : C.gd]);
    rows.push([`FLARE ${ac.flares}   CHAFF ${ac.chaff}   (X)`, C.g]);
    rows.slice(0, 4).forEach(([t, c], i) => this.text(g, t, 18, H * 0.42 + R + 36 + i * 30, c, 22));
  }
  rwrmini(g, W, H, ac, world, info, d) { this.rwr(g, W, H, ac, world, info, d, true); }

  // ----------------------------------------------- data line (DED / UFCD)
  ded(g, W, H, ac, world, info) {
    const fm = ac.fm, rows = [];
    const toZone = info.zone ? Math.hypot(info.zone.x - ac.pos.x, info.zone.y - ac.pos.y) : 0;
    const toBase = info.base ? Math.hypot(info.base.x - ac.pos.x, info.base.y - ac.pos.y) : 0;
    const where = info.base && toBase < info.base.r ? ['BÁZIS: BIZTONSÁGI ZÓNA', C.c] : info.zone && toZone < info.zone.r ? ['HARCI ZÓNÁBAN', C.r] : null;
    if (info.zone) rows.push([`ZÓNA ${pad3(bearingTo(ac, info.zone))}° ${km(Math.max(0, toZone - info.zone.r)).padStart(4)}  BÁZ ${pad3(bearingTo(ac, info.base))}° ${km(toBase)}`, C.g]);
    const perKm = ac.spec.fuelFlowDry * 0.35 / 0.23, bingo = toBase / 1000 * perKm + ac.spec.internalFuel * 0.08;
    rows.push([`FUEL ${String(Math.round(fm.fuel)).padStart(5)}  BINGO ${Math.round(bingo)}`, fm.fuel < bingo ? C.r : C.g]);
    const w = ac.weaponKeys().map((k) => `${short(nameOf(ac, k))}×${ac.missileCount(k)}`).join(' ');
    rows.push([`${w}  GUN ${ac.gun.ammo}`, C.g]);
    rows.push(where || [`HULLÁM ${info.wave || 0}  BANDITA ${info.enemies || 0}`, C.gd]);
    if (H > W * 0.6) {                // the Hornet's taller UFCD: flight data and fuel endurance too
      const minutes = fm.fuelFlow > 0.01 ? Math.floor(fm.fuel / fm.fuelFlow / 60) : 99;
      rows.splice(1, 0, [`ALT ${Math.round(ac.pos.z)}  M${fm.mach.toFixed(2)}  G${fm.gLoad.toFixed(1)}`, C.w]);
      rows.splice(3, 0, [`IDŐ ${minutes} PERC  FF ${Math.round(fm.fuelFlow * 3600)}`, C.g]);
      rows.push([`FLARE ${ac.flares}  CHAFF ${ac.chaff}`, C.gd]);
    }
    const lh = H / (rows.length + 0.4), fs = Math.min(Math.floor(lh * 0.66), Math.floor(W / 19));
    rows.forEach(([t, c], i) => this.text(g, t, 12, lh * (i + 0.7), c, fs));
  }
  // ------------------------------------------------ round analog instruments
  // the dials of d.dials in a row (a wide screen) or a grid (a square one)
  dials(g, W, H, ac, world, info, d) {
    const n = d.dials.length, cols = W / H >= 1.5 ? n : Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols);
    const cw = W / cols, ch = H / rows, r = Math.min(cw, ch) * 0.43;
    d.dials.forEach((kind, i) => this.dial(g, kind, cw * (i % cols + 0.5), ch * (Math.floor(i / cols) + 0.5), r, ac, info));
  }
  engineState(ac) {
    const e = ac.fm.engine, ab = clamp((e - 1) / 0.1, 0, 1), dry = Math.min(e, 1);
    return { rpm: e > 1 ? 100 + 2 * ab : 64 + 36 * Math.pow(dry, 0.7), egt: 420 + 430 * Math.pow(dry, 1.6) + 40 * ab };
  }
  dial(g, kind, cx, cy, r, ac, info) {
    const fm = ac.fm, sp = ac.spec;
    g.fillStyle = A.bezel; g.beginPath(); g.arc(cx, cy, r * 1.09, 0, Math.PI * 2); g.fill();
    g.fillStyle = A.face; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
    if (kind === 'adi') { this.adiBall(g, cx, cy, r, ac); return; }
    if (kind === 'hsi') { this.hsiCard(g, cx, cy, r, ac, info); return; }
    const es = this.engineState(ac), vmax = sp.id === 't6' ? 600 : sp.trainer ? 1200 : 2000;
    // value -> angle (0 = up, clockwise), the marks, their labels, the needles
    const S = {
      asi: { min: 0, max: vmax, a0: -150, a1: 150, major: vmax / 10, minor: 2, lab: (v) => v / 100, unit: 'KM/H', val: [fm.ias * 3.6] },
      alt: { min: 0, max: 1000, a0: 0, a1: 360, major: 100, minor: 5, lab: (v) => (v < 1000 ? v / 100 : null), unit: 'M',
        val: [ac.pos.z % 1000], short: ac.pos.z / 10000, digits: String(Math.max(0, Math.round(ac.pos.z))).padStart(5, '0') },
      vsi: { min: -60, max: 60, a0: -240, a1: 60, major: 20, minor: 4, lab: (v) => Math.abs(v / 10), unit: 'M/S ×10', val: [fm.vel.z] },
      rpm: { min: 0, max: 110, a0: -135, a1: 135, major: 10, minor: 2, lab: (v) => (v % 20 ? null : v / 10), unit: 'RPM %',
        val: (sp.engines || 1) > 1 ? [es.rpm, es.rpm - 0.6] : [es.rpm], red: 100 },
      egt: { min: 200, max: 1000, a0: -135, a1: 135, major: 100, minor: 2, lab: (v) => v / 100, unit: 'EGT °C', val: [es.egt], red: 870 },
      fuel: { min: 0, max: Math.ceil(sp.internalFuel / 1000) * 1000, a0: -135, a1: 135, major: sp.internalFuel > 6000 ? 2000 : 1000, minor: 2,
        lab: (v) => v / 1000, unit: 'KG ×1000', val: [fm.fuel] },
      g: { min: -4, max: 10, a0: -135, a1: 135, major: 2, minor: 2, lab: (v) => v, unit: 'G', val: [fm.gLoad], marks: [this.gHi, this.gLo], red: sp.gMax },
    }[kind];
    const ang = (v) => (S.a0 + (S.a1 - S.a0) * (clamp(v, S.min, S.max) - S.min) / (S.max - S.min)) * DEG;
    const at = (a, rr) => [cx + Math.sin(a) * rr, cy - Math.cos(a) * rr];
    if (S.red !== undefined && S.red < S.max) {          // the red band: overspeed, overtemperature, over G
      g.strokeStyle = A.red; g.lineWidth = r * 0.07; g.beginPath();
      g.arc(cx, cy, r * 0.93, ang(S.red) - Math.PI / 2, ang(S.max) - Math.PI / 2); g.stroke();
    }
    const step = S.major / S.minor;
    for (let v = S.min; v <= S.max + 1e-6; v += step) {
      const a = ang(v), maj = Math.abs((v - S.min) / S.major - Math.round((v - S.min) / S.major)) < 1e-6;
      const [x0, y0] = at(a, r * 0.95), [x1, y1] = at(a, r * (maj ? 0.80 : 0.87));
      this.line(g, x0, y0, x1, y1, A.mark, maj ? r * 0.035 : r * 0.02);
      const t = maj ? S.lab(v) : null;
      if (t !== null && t !== undefined && !(S.a1 - S.a0 >= 360 && v >= S.max)) {
        const [tx, ty] = at(a, r * 0.64);
        this.text(g, String(Math.round(t * 10) / 10), tx, ty, A.mark, Math.round(r * 0.2), 'center');
      }
    }
    this.text(g, S.unit, cx, cy + r * 0.40, A.dim, Math.round(r * 0.13), 'center');
    if (S.digits) {                                       // the altimeter's counter
      g.fillStyle = '#000'; g.fillRect(cx - r * 0.36, cy - r * 0.42, r * 0.72, r * 0.22);
      this.text(g, S.digits, cx, cy - r * 0.31, A.mark, Math.round(r * 0.17), 'center');
    }
    for (const m of S.marks || []) {                      // the G meter's max / min pointers
      const [x0, y0] = at(ang(m), r * 0.95), [x1, y1] = at(ang(m), r * 0.72);
      this.line(g, x0, y0, x1, y1, A.amber, r * 0.03);
    }
    if (S.short !== undefined) {                          // the altimeter's short needle: tens of kilometres
      const a = S.short * Math.PI * 2, [x1, y1] = at(a, r * 0.5);
      this.line(g, cx, cy, x1, y1, A.mark, r * 0.08);
    }
    S.val.forEach((v, i) => {
      const a = ang(v), [x1, y1] = at(a, r * 0.86), [x2, y2] = at(a + Math.PI, r * 0.16);
      this.line(g, x2, y2, x1, y1, i ? A.amber : A.mark, r * 0.045);
    });
    g.fillStyle = A.bezel; g.beginPath(); g.arc(cx, cy, r * 0.08, 0, Math.PI * 2); g.fill();
  }
  // the attitude ball: sky and ground turning with the bank, the horizon moving with the pitch
  adiBall(g, cx, cy, r, ac) {
    const fm = ac.fm, ru = ac.spec.nation === 'ru';
    const pitch = Math.asin(clamp(fm.forward.z, -1, 1)) / DEG, roll = Math.atan2(-fm.right.z, fm.up.z);
    const ppd = r / 40;
    g.save();
    g.beginPath(); g.arc(cx, cy, r * 0.97, 0, Math.PI * 2); g.clip();
    g.translate(cx, cy); g.rotate(-roll);
    const hy = clamp(pitch, -90, 90) * ppd;
    g.fillStyle = ru ? A.skyRu : A.sky; g.fillRect(-2 * r, hy - 4 * r, 4 * r, 4 * r);
    g.fillStyle = ru ? A.groundRu : A.ground; g.fillRect(-2 * r, hy, 4 * r, 4 * r);
    this.line(g, -2 * r, hy, 2 * r, hy, '#ffffff', r * 0.03);
    for (let e = -30; e <= 30; e += 10) {
      if (!e) continue;
      const y = hy - e * ppd, half = r * 0.22;
      this.line(g, -half, y, half, y, '#ffffff', r * 0.022);
      this.text(g, String(Math.abs(e)), half + r * 0.1, y, '#ffffff', Math.round(r * 0.13), 'center');
    }
    g.restore();
    // the bank scale and the fixed aircraft symbol
    for (const b of [-60, -30, -20, -10, 0, 10, 20, 30, 60]) {
      const a = b * DEG, rr = r * 0.97;
      this.line(g, cx + Math.sin(a) * rr, cy - Math.cos(a) * rr, cx + Math.sin(a) * rr * (b % 30 ? 0.9 : 0.84), cy - Math.cos(a) * rr * (b % 30 ? 0.9 : 0.84), '#ffffff', r * 0.025);
    }
    const ra = -roll, rr = r * 0.82;
    this.poly(g, [[cx + Math.sin(ra) * rr, cy - Math.cos(ra) * rr], [cx + Math.sin(ra + 0.08) * rr * 0.86, cy - Math.cos(ra + 0.08) * rr * 0.86],
      [cx + Math.sin(ra - 0.08) * rr * 0.86, cy - Math.cos(ra - 0.08) * rr * 0.86]], '#ffffff', true);
    const w = r * 0.5, col = A.symbol, lw = r * 0.06;
    this.line(g, cx - w, cy, cx - w * 0.35, cy, col, lw); this.line(g, cx + w * 0.35, cy, cx + w, cy, col, lw);
    this.line(g, cx - w * 0.35, cy, cx - w * 0.2, cy + w * 0.18, col, lw); this.line(g, cx + w * 0.35, cy, cx + w * 0.2, cy + w * 0.18, col, lw);
    g.fillStyle = col; g.beginPath(); g.arc(cx, cy, lw * 0.8, 0, Math.PI * 2); g.fill();
  }
  // the compass card turning with the heading, the base's bearing pointer
  hsiCard(g, cx, cy, r, ac, info) {
    const hdg = headingDeg(ac.forward);
    for (let a = 0; a < 360; a += 5) {
      const t = (a - hdg) * DEG, maj = a % 30 === 0, rr = r * 0.95;
      this.line(g, cx + Math.sin(t) * rr, cy - Math.cos(t) * rr, cx + Math.sin(t) * rr * (maj ? 0.82 : a % 10 ? 0.92 : 0.88), cy - Math.cos(t) * rr * (maj ? 0.82 : a % 10 ? 0.92 : 0.88), A.mark, r * (maj ? 0.03 : 0.018));
      if (maj) this.text(g, a % 90 ? String(a / 10) : 'ÉKDN'[a / 90], cx + Math.sin(t) * r * 0.66, cy - Math.cos(t) * r * 0.66, a % 90 ? A.mark : A.amber, Math.round(r * 0.17), 'center');
    }
    if (info.base) {
      const t = (bearingTo(ac, info.base) - hdg) * DEG;
      this.line(g, cx - Math.sin(t) * r * 0.5, cy + Math.cos(t) * r * 0.5, cx + Math.sin(t) * r * 0.5, cy - Math.cos(t) * r * 0.5, C.c, r * 0.04);
      this.poly(g, [[cx + Math.sin(t) * r * 0.58, cy - Math.cos(t) * r * 0.58], [cx + Math.sin(t + 0.25) * r * 0.42, cy - Math.cos(t + 0.25) * r * 0.42],
        [cx + Math.sin(t - 0.25) * r * 0.42, cy - Math.cos(t - 0.25) * r * 0.42]], C.c, true);
    }
    this.poly(g, [[cx, cy - r * 0.99], [cx + r * 0.06, cy - r * 1.09], [cx - r * 0.06, cy - r * 1.09]], A.amber, true);
    this.poly(g, [[cx, cy - r * 0.16], [cx + r * 0.12, cy + r * 0.12], [cx, cy + r * 0.05], [cx - r * 0.12, cy + r * 0.12]], A.mark, true);
    this.text(g, pad3(hdg), cx, cy + r * 0.36, A.mark, Math.round(r * 0.16), 'center');
  }

  // ------------------------------------- primary flight display (glass jets)
  pfd(g, W, H, ac, world, info) {
    const fm = ac.fm, pitch = Math.asin(clamp(fm.forward.z, -1, 1)) / DEG, roll = Math.atan2(-fm.right.z, fm.up.z);
    const cx = W / 2, cy = H * 0.45, ppd = H / 70, wh = '#ffffff';
    g.save();
    g.translate(cx, cy); g.rotate(-roll);
    const hy = clamp(pitch, -90, 90) * ppd;
    g.fillStyle = '#2d6aa8'; g.fillRect(-2 * W, hy - 4 * H, 4 * W, 4 * H);
    g.fillStyle = '#76491f'; g.fillRect(-2 * W, hy, 4 * W, 4 * H);
    this.line(g, -2 * W, hy, 2 * W, hy, wh, 3);
    for (let e = -60; e <= 60; e += 5) {
      const y = hy - e * ppd;
      if (!e || Math.abs(y) > H * 0.36) continue;
      const half = e % 10 ? 26 : 56;
      this.line(g, -half, y, half, y, wh, 2.5);
      if (e % 10 === 0) { this.text(g, String(Math.abs(e)), -half - 10, y, wh, 20, 'right'); this.text(g, String(Math.abs(e)), half + 10, y, wh, 20); }
    }
    g.restore();
    // bank scale, aircraft symbol
    for (const b of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) {
      const a = b * DEG, r0 = H * 0.34, r1 = r0 - (b % 30 ? 10 : 18);
      this.line(g, cx + Math.sin(a) * r0, cy - Math.cos(a) * r0, cx + Math.sin(a) * r1, cy - Math.cos(a) * r1, wh, 2.5);
    }
    const rr = H * 0.34 - 20, ra = -roll;
    this.poly(g, [[cx + Math.sin(ra) * rr, cy - Math.cos(ra) * rr], [cx + Math.sin(ra) * (rr - 16) - Math.cos(ra) * 9, cy - Math.cos(ra) * (rr - 16) - Math.sin(ra) * 9],
      [cx + Math.sin(ra) * (rr - 16) + Math.cos(ra) * 9, cy - Math.cos(ra) * (rr - 16) + Math.sin(ra) * 9]], wh, true);
    const sym = A.symbol;
    g.fillStyle = sym;
    g.fillRect(cx - 110, cy - 4, 70, 8); g.fillRect(cx + 40, cy - 4, 70, 8); g.fillRect(cx - 5, cy - 5, 10, 10);
    // speed and altitude tapes
    const tape = (x, w, val, step, pxPer, fmt, align) => {
      g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(x, cy - H * 0.33, w, H * 0.66);
      g.save(); g.beginPath(); g.rect(x, cy - H * 0.33, w, H * 0.66); g.clip();
      const v0 = Math.floor((val - H * 0.33 / pxPer) / step) * step;
      for (let v = v0; v <= val + H * 0.33 / pxPer; v += step) {
        const y = cy - (v - val) * pxPer, tx = align === 'right' ? x + w - 4 : x + 4;
        this.line(g, align === 'right' ? x + w : x, y, align === 'right' ? x + w - 12 : x + 12, y, wh, 2);
        if (v >= 0) this.text(g, fmt(v), align === 'right' ? tx - 14 : tx + 14, y, wh, 18, align === 'right' ? 'right' : 'left');
      }
      g.restore();
      g.fillStyle = '#000'; g.fillRect(x - 4, cy - 17, w + 8, 34); this.box(g, x - 4, cy - 17, w + 8, 34, wh, 2);
      this.text(g, fmt(val), x + w / 2, cy, wh, 24, 'center');
    };
    tape(10, 84, Math.round(fm.ias * 3.6), 50, 1.1, (v) => String(Math.round(v)), 'right');
    tape(W - 104, 94, Math.round(ac.pos.z), 100, 0.55, (v) => String(Math.round(v)), 'left');
    this.text(g, 'KM/H', 52, cy - H * 0.33 - 14, C.gd, 16, 'center');
    this.text(g, 'M', W - 57, cy - H * 0.33 - 14, C.gd, 16, 'center');
    // heading, Mach, G
    const hdg = headingDeg(ac.forward), hy0 = H * 0.86;
    g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(W * 0.2, hy0 - 22, W * 0.6, 44);
    for (let a = Math.floor(hdg / 10) * 10 - 30; a <= hdg + 30; a += 10) {
      const x = cx + (a - hdg) * 5;
      if (x < W * 0.2 || x > W * 0.8) continue;
      this.line(g, x, hy0 - 22, x, hy0 - 12, wh, 2);
      if (a % 30 === 0) this.text(g, pad3((a + 360) % 360), x, hy0 + 6, wh, 16, 'center');
    }
    this.box(g, cx - 32, hy0 - 40, 64, 22, wh, 2); this.text(g, pad3(hdg), cx, hy0 - 29, wh, 18, 'center');
    this.text(g, `M ${fm.mach.toFixed(2)}`, 12, H * 0.84, wh, 20);
    this.text(g, `G ${fm.gLoad.toFixed(1)}`, 12, H * 0.84 + 24, fm.gLoad > ac.spec.gMax * 0.85 ? C.a : wh, 20);
    this.text(g, `AOA ${(fm.alpha / DEG).toFixed(0)}`, W - 12, H * 0.84, wh, 20, 'right');
  }

  // ------------------------------- SPO-15 like warning panel (Russian jets)
  spo(g, W, H, ac) {
    const cx = W / 2, cy = H * 0.5, r = Math.min(W * 0.3, H * 0.4), blink = Math.floor(this.time * 6) % 2 === 0;
    // the aircraft silhouette and its ring of sector lamps
    this.poly(g, [[cx, cy - r * 0.55], [cx + r * 0.08, cy - r * 0.1], [cx + r * 0.55, cy + r * 0.1], [cx + r * 0.08, cy + r * 0.12],
      [cx + r * 0.2, cy + r * 0.45], [cx, cy + r * 0.38], [cx - r * 0.2, cy + r * 0.45], [cx - r * 0.08, cy + r * 0.12],
      [cx - r * 0.55, cy + r * 0.1], [cx - r * 0.08, cy - r * 0.1]], A.dim, true);
    const sectors = [-90, -50, -30, -10, 10, 30, 50, 90, 180];
    for (const sdeg of sectors) {
      const a = sdeg * DEG, x = cx + Math.sin(a) * r * 0.85, y = cy - Math.cos(a) * r * 0.85;
      let lit = null;
      for (const t of ac.rwr.threats) {
        let b = t.bearing / DEG; b = ((b + 540) % 360) - 180;
        const near = sectors.reduce((m, q) => (Math.abs(q - b) < Math.abs(m - b) ? q : m), sectors[0]);
        if (near === sdeg) lit = t.level === 'launch' ? (blink ? A.red : null) : t.level === 'lock' ? A.red : A.amber;
      }
      g.fillStyle = lit || '#2a1c12'; g.beginPath(); g.arc(x, y, r * 0.11, 0, Math.PI * 2); g.fill();
    }
    const any = ac.rwr.threats.length, launch = ac.rwr.incoming.length > 0;
    this.text(g, 'ПУСК', W * 0.08, H * 0.25, launch && blink ? A.red : '#3a2618', Math.round(H * 0.12));
    this.text(g, 'ЗАХВАТ', W * 0.08, H * 0.5, ac.rwr.threats.some((t) => t.level === 'lock') ? A.red : '#3a2618', Math.round(H * 0.12));
    this.text(g, `${any}`, W * 0.92, H * 0.5, any ? A.amber : '#3a2618', Math.round(H * 0.2), 'right');
  }
}
