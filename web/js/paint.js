// Paint editor (War Thunder plan 4.3): the player's own paint scheme - a base colour, a camouflage pattern in
// one or two colours, the finish, and decals on the jet (a nose number, letters on the fin, an emblem).  Kept in
// this browser (part of the save file), sent to the room so friends see the same jet (net.js 'hello').
// Everything that comes from another player goes through cleanPaint first.
const KEY = 'dogfight-paint';

export const PAINT_PATTERNS = [
  ['none', 'Egyszínű'], ['camo', 'Foltos álca'], ['splinter', 'Szilánk álca'], ['digital', 'Digitális álca'], ['hill', 'Sötét gerinc'],
  ['tiger', 'Tigriscsík'], ['stripes', 'Csíkok'], ['tricolor', 'Bemutató sávok'], ['wave', 'Hullám'], ['checker', 'Sakktábla'],
  ['hex', 'Méhsejt'], ['flame', 'Lángnyelvek'],
];
// the camouflages painted on the jet itself (render.js paintScheme: by the place on the airframe, so a patch runs on
// over every seam and panel, as sprayed on a real jet; the top and the belly can differ): the shader's kinds
export const SCHEME_KIND = { none: 0, camo: 1, splinter: 2, digital: 3, hill: 4 };
// ready-made schemes (the editor's first rows): the colours of real air forces (FS 595 / Soviet enamel shades as
// they look in daylight), with the pattern; picking one keeps the number, letters, emblem and wear.  `under`: the
// belly's colour (-1: the pattern runs all round), `pc3`: the fourth colour of a splinter / blotch scheme
const P = (o) => ({ pc3: o.pc2, under: -1, ...o });
export const PAINT_PRESETS = [
  // real air forces
  ['f16-grey', 'F-16 kétszürke', P({ base: 0x7d8589, pattern: 'hill', pc: 0x575d62, pc2: 0x575d62, under: 0xa4abb0, finish: 'satin' })],
  ['flanker', 'Szu-27 kék foltos', P({ base: 0xa0afba, pattern: 'camo', pc: 0x7a8fa2, pc2: 0x5b6d80, under: 0xb4c6d1, finish: 'satin' })],
  ['viggen', 'Svéd szilánk (Viggen)', P({ base: 0x66704a, pattern: 'splinter', pc: 0x3b4531, pc2: 0x9c8762, pc3: 0x2a2e29, under: 0xa5aaa8, finish: 'matte' })],
  ['navy', 'Haditengerészeti szürke', P({ base: 0x7a8289, pattern: 'none', pc: 0x575d62, pc2: 0x575d62, under: 0xa7aeb3, finish: 'satin' })],
  ['fulcrum', 'MiG-29 szürke-zöld', P({ base: 0xa2aaae, pattern: 'camo', pc: 0x748279, pc2: 0x748279, under: 0xb5c3c9, finish: 'satin' })],
  ['sea', 'Vietnámi SEA (F-4)', P({ base: 0x9f8161, pattern: 'camo', pc: 0x3e4834, pc2: 0x5b6944, under: 0xc0c2b9, finish: 'matte' })],
  ['israel', 'Izraeli sivatagi', P({ base: 0xbfa67b, pattern: 'camo', pc: 0x977955, pc2: 0x6b6a47, under: 0xaebfc8, finish: 'matte' })],
  ['euro1', 'Európai erdei (Tornado)', P({ base: 0x4d5351, pattern: 'camo', pc: 0x38422e, pc2: 0x57604a, finish: 'matte' })],
  ['gripen', 'Gripen szürke', P({ base: 0x7f888e, pattern: 'none', pc: 0x575d62, pc2: 0x575d62, under: 0x9fa8ae, finish: 'satin' })],
  ['aggr-blue', 'Kék agresszor', P({ base: 0xa6b4c2, pattern: 'splinter', pc: 0x5d7a99, pc2: 0x34506e, under: 0xc0c8cf, finish: 'satin' })],
  // more camouflages and display schemes
  ['woodland', 'Erdei álca', P({ base: 0x5b6340, pattern: 'camo', pc: 0x2f3a24, pc2: 0x5a4a35, finish: 'matte' })],
  ['desert', 'Sivatagi álca', P({ base: 0xc2a878, pattern: 'camo', pc: 0x9c7d52, pc2: 0x6f5a3e, finish: 'matte' })],
  ['winter', 'Téli álca', P({ base: 0xd3d8dc, pattern: 'splinter', pc: 0x9aa3ab, pc2: 0x6a737c, finish: 'matte' })],
  ['splinter', 'Északi szilánk', P({ base: 0x6f7a52, pattern: 'splinter', pc: 0x3b4229, pc2: 0x8a7d5c, finish: 'matte' })],
  ['digi-urban', 'Városi digitális', P({ base: 0xa9aeb3, pattern: 'digital', pc: 0x70767c, pc2: 0x45494e, finish: 'satin' })],
  ['digi-sea', 'Tengeri digitális', P({ base: 0x9aa9b6, pattern: 'digital', pc: 0x5f7387, pc2: 0x34465c, finish: 'satin' })],
  ['digi-forest', 'Erdei digitális', P({ base: 0x6f7a52, pattern: 'digital', pc: 0x3e4630, pc2: 0xa3946c, finish: 'matte' })],
  ['aggr-sand', 'Homok agresszor', P({ base: 0xcdb994, pattern: 'splinter', pc: 0x9b7f55, pc2: 0x6b5a45, finish: 'satin' })],
  ['tiger', 'Tigris', P({ base: 0xd9a23a, pattern: 'tiger', pc: 0x1e1e1e, pc2: 0x1e1e1e, finish: 'gloss' })],
  ['display', 'Bemutató sávok', P({ base: 0xeef0f2, pattern: 'tricolor', pc: 0xc8102e, pc2: 0x1c3f94, finish: 'gloss' })],
  ['flames', 'Lángnyelvek', P({ base: 0x232528, pattern: 'flame', pc: 0xd8572a, pc2: 0xf2b134, finish: 'gloss' })],
  ['checker', 'Sakktábla', P({ base: 0xf2c230, pattern: 'checker', pc: 0x1e1e1e, pc2: 0x1e1e1e, finish: 'gloss' })],
  ['honeycomb', 'Méhsejt', P({ base: 0x4a5058, pattern: 'hex', pc: 0x2b2f34, pc2: 0x2b2f34, finish: 'satin' })],
  ['navy-wave', 'Tengerész hullám', P({ base: 0x2c3e5c, pattern: 'wave', pc: 0x6d8db5, pc2: 0x4a6a93, finish: 'satin' })],
];
export const REAL_PRESETS = 10;                // the first rows: real air forces
// the rewards of the hard daily tasks (challenges.js REWARDS): shown in their own row, locked until earned
export const REWARD_PRESETS = [
  ['ace-black', 'Fekete ász', P({ base: 0x2e3033, pattern: 'hill', pc: 0x1c1d20, pc2: 0x1c1d20, under: 0x46494d, finish: 'satin' })],
  ['arctic', 'Sarkvidéki agresszor', P({ base: 0xcfd4d8, pattern: 'splinter', pc: 0x8d959c, pc2: 0x464c52, pc3: 0xb0b7bd, finish: 'matte' })],
];
export const PAINT_FINISH = [['matte', 'Matt'], ['satin', 'Selyemfényű'], ['gloss', 'Fényes'], ['metal', 'Fémes']];
// how worn the paint is (render.js paintScheme): faded on top, touched-up panels, grime streaks along the airflow
export const PAINT_WEAR = [[0, 'Új'], [1, 'Használt'], [2, 'Kopott']];
export const EMBLEMS = [
  ['none', 'Nincs'], ['hu', 'Magyar háromszög'], ['star', 'Csillag'], ['roundel', 'Kokárda'], ['skull', 'Koponya'],
  ['bolt', 'Villám'], ['spade', 'Pikk ász'], ['wolf', 'Farkas'],
  // the rewards of the hard daily tasks (challenges.js): every client can draw them, the editor locks them
  ['wings', 'Pilótaszárny'], ['eagle', 'Sas'], ['crown', 'Korona'], ['target', 'Mesterlövész'],
];
const FINISH = { matte: [null, 0.78], satin: [null, 0.5], gloss: [null, 0.26], metal: [0.85, 0.3] };

export const DEFAULT_PAINT = { on: false, base: 0x5b6340, finish: 'matte', pattern: 'camo', pc: 0x2f3a24, pc2: 0x5a4a35, pc3: 0x5a4a35,
  under: -1, wear: 1, num: '', code: '', emblem: 'none', dc: 0xf2f2ee };

const col = (v, d) => (Number.isInteger(v) && v >= 0 && v <= 0xffffff ? v : d);
const pick = (v, list, d) => (list.some(([k]) => k === v) ? v : d);
const text = (v, re, n) => (typeof v === 'string' ? v.toUpperCase().replace(re, '').slice(0, n) : '');
// a paint scheme as it may be used: every field checked (the room sends what other players typed)
export function cleanPaint(p) {
  const d = DEFAULT_PAINT;
  if (!p || typeof p !== 'object') return { ...d };
  return {
    on: p.on === true, base: col(p.base, d.base), finish: pick(p.finish, PAINT_FINISH, d.finish), pattern: pick(p.pattern, PAINT_PATTERNS, d.pattern),
    pc: col(p.pc, d.pc), pc2: col(p.pc2, d.pc2), pc3: col(p.pc3, col(p.pc2, d.pc2)), under: col(p.under, -1),
    wear: pick(p.wear, PAINT_WEAR, d.wear), num: text(p.num, /[^0-9]/g, 3), code: text(p.code, /[^A-Z0-9]/g, 2),
    emblem: pick(p.emblem, EMBLEMS, d.emblem), dc: col(p.dc, d.dc),
  };
}
export function loadPaint() {
  try { return cleanPaint(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch (e) { return { ...DEFAULT_PAINT }; }
}
export function savePaint(p) {
  try { localStorage.setItem(KEY, JSON.stringify(cleanPaint(p))); } catch (e) { /* private mode */ }
}
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };

// the paint as a hangar skin (render.js skinMats / proc.js): the base colour repaints the factory texture (its
// panel lines and shading stay), the pattern goes over it, the decals are separate meshes (render.js addDecals)
export function paintSkin(p) {
  p = cleanPaint(p);
  if (!p.on) return null;
  const [metal, rough] = FINISH[p.finish];
  const decals = p.num || p.code || p.emblem !== 'none' ? { num: p.num, code: p.code, emblem: p.emblem, dc: p.dc } : null;
  return { id: 'paint-' + hash(JSON.stringify(p)), name: 'Saját festés', price: 0, color: 0xffffff, emissive: 0x000000, metal, rough,
    repaint: p.base, pattern: p.pattern === 'none' ? null : p.pattern, pcolor: p.pc, pcolor2: p.pc2, decals,
    // a camouflage on the airframe itself (render.js paintScheme); the other patterns go on the texture (skinart.js)
    scheme: p.pattern in SCHEME_KIND ? { kind: SCHEME_KIND[p.pattern], c: [p.base, p.pc, p.pc2, p.pc3], under: p.under, wear: p.wear } : null };
}

// ------------------------------------------------------------------ decals
const css = (n) => `#${n.toString(16).padStart(6, '0')}`;
// the outline: dark on a light decal, light on a dark one (readable on any paint)
const rim = (n) => ((n >> 16 & 255) * 0.3 + (n >> 8 & 255) * 0.59 + (n & 255) * 0.11 > 110 ? 'rgba(20,24,28,0.75)' : 'rgba(235,238,240,0.7)');

// a decal picture: kind 'text' (number or letters) or an emblem id; returns a canvas (transparent background)
export const DECAL_ASPECT = { num: (96 * 3 + 24) / 160, code: (96 * 2 + 24) / 160, emblem: 1 };
// (a text decal is laid out for `chars` characters, so its shape is the same whatever is written on it)
export function decalCanvas(kind, value, color, chars = 3) {
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  if (kind === 'text') {
    c.width = 96 * chars + 24; c.height = 160;
    g.font = 'bold 132px "Oswald", "Arial Narrow", Arial, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round'; g.lineWidth = 10; g.strokeStyle = rim(color);
    g.strokeText(value, c.width / 2, 86, c.width - 16);
    g.fillStyle = css(color); g.fillText(value, c.width / 2, 86, c.width - 16);
    return c;
  }
  c.width = c.height = 256;
  const C = css(color), s = 128;
  g.translate(s, s); g.lineJoin = 'round';
  const star = (r, ri, n = 5) => { g.beginPath(); for (let k = 0; k < n * 2; k++) { const a = -Math.PI / 2 + k * Math.PI / n, d = k % 2 ? ri : r; g[k ? 'lineTo' : 'moveTo'](Math.cos(a) * d, Math.sin(a) * d); } g.closePath(); };
  const tri = (r) => { g.beginPath(); for (let k = 0; k < 3; k++) { const a = -Math.PI / 2 + k * 2 * Math.PI / 3; g[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r + r * 0.15); } g.closePath(); };
  if (kind === 'hu') {                                    // the Hungarian Air Force's triangle: red, white, green
    tri(118); g.fillStyle = '#c8202f'; g.fill();
    tri(84); g.fillStyle = '#f4f4f0'; g.fill();
    tri(50); g.fillStyle = '#2a7a3c'; g.fill();
  } else if (kind === 'star') {
    g.beginPath(); g.arc(0, 0, 112, 0, Math.PI * 2); g.fillStyle = 'rgba(20,30,60,0.9)'; g.fill();
    star(100, 40); g.fillStyle = C; g.fill();
  } else if (kind === 'roundel') {
    for (const [r, f] of [[116, 'rgba(20,30,60,0.92)'], [80, C], [40, '#c8202f']]) { g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fillStyle = f; g.fill(); }
  } else if (kind === 'skull') {
    g.fillStyle = C; g.strokeStyle = rim(color); g.lineWidth = 8;
    g.beginPath(); g.arc(0, -18, 78, Math.PI * 0.9, Math.PI * 2.1); g.lineTo(46, 62); g.lineTo(-46, 62); g.closePath(); g.stroke(); g.fill();
    g.fillStyle = 'rgba(15,18,20,0.95)';
    g.beginPath(); g.ellipse(-30, -10, 20, 24, 0, 0, Math.PI * 2); g.ellipse(30, -10, 20, 24, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(0, 18); g.lineTo(-10, 38); g.lineTo(10, 38); g.closePath(); g.fill();
    for (let k = -2; k <= 2; k++) g.fillRect(k * 16 - 5, 50, 9, 18);
    g.fillStyle = C; g.strokeStyle = rim(color);
    for (const sgn of [-1, 1]) { g.save(); g.rotate(sgn * 0.7); g.fillRect(-112, 86, 224, 18); g.restore(); }
  } else if (kind === 'bolt') {
    g.beginPath(); g.moveTo(26, -120); g.lineTo(-58, 12); g.lineTo(-6, 12); g.lineTo(-30, 120); g.lineTo(62, -18); g.lineTo(10, -18); g.closePath();
    g.lineWidth = 10; g.strokeStyle = rim(color); g.stroke(); g.fillStyle = C; g.fill();
  } else if (kind === 'spade') {
    g.beginPath(); g.moveTo(0, -112);
    g.bezierCurveTo(60, -50, 110, -10, 80, 40); g.bezierCurveTo(60, 72, 20, 60, 8, 40);
    g.lineTo(26, 108); g.lineTo(-26, 108); g.lineTo(-8, 40);
    g.bezierCurveTo(-20, 60, -60, 72, -80, 40); g.bezierCurveTo(-110, -10, -60, -50, 0, -112); g.closePath();
    g.lineWidth = 10; g.strokeStyle = rim(color); g.stroke(); g.fillStyle = C; g.fill();
  } else if (kind === 'wolf') {                           // a howling wolf's head, side view
    g.beginPath();
    g.moveTo(-70, 100); g.lineTo(-62, 20); g.lineTo(-74, -40); g.lineTo(-40, -10); g.lineTo(-30, -70); g.lineTo(-6, -24);
    g.lineTo(40, -60); g.lineTo(96, -96); g.lineTo(84, -66); g.lineTo(104, -54); g.lineTo(52, -16); g.lineTo(30, 30);
    g.lineTo(40, 100); g.closePath();
    g.lineWidth = 10; g.strokeStyle = rim(color); g.stroke(); g.fillStyle = C; g.fill();
    g.fillStyle = 'rgba(15,18,20,0.95)'; g.beginPath(); g.ellipse(14, -36, 9, 5, -0.6, 0, Math.PI * 2); g.fill();
  } else if (kind === 'wings') {                          // pilot's wings: a shield with a star between two wings
    g.scale(1, 1.3); g.lineWidth = 8; g.strokeStyle = rim(color); g.fillStyle = C;
    for (const s of [-1, 1]) {
      g.beginPath(); g.moveTo(s * 22, -24); g.quadraticCurveTo(s * 70, -52, s * 124, -50);
      // the trailing edge: five feathers, each a little shorter towards the root
      for (let k = 0; k < 5; k++) {
        const x0 = s * (124 - k * 19), y0 = -50 + k * 13, x1 = s * (124 - (k + 1) * 19), y1 = -50 + (k + 1) * 13;
        g.quadraticCurveTo(s * ((x0 + x1) / 2 * s + 4), (y0 + y1) / 2 + 14, x1, y1);
      }
      g.lineTo(s * 22, 18); g.closePath(); g.stroke(); g.fill();
    }
    g.beginPath(); g.moveTo(0, -62); g.lineTo(42, -46); g.lineTo(38, 18); g.quadraticCurveTo(26, 46, 0, 62);
    g.quadraticCurveTo(-26, 46, -38, 18); g.lineTo(-42, -46); g.closePath(); g.stroke(); g.fill();
    star(28, 11); g.fillStyle = 'rgba(20,30,60,0.92)'; g.fill();
  } else if (kind === 'eagle') {                          // an eagle's head, side view, the hooked beak forward
    g.beginPath();
    g.moveTo(-84, 112); g.lineTo(-74, 40); g.lineTo(-96, 30); g.lineTo(-72, 4); g.lineTo(-92, -12); g.lineTo(-62, -40);
    g.quadraticCurveTo(-46, -96, 10, -94); g.quadraticCurveTo(60, -92, 84, -62); g.quadraticCurveTo(112, -40, 104, -6);
    g.quadraticCurveTo(96, -26, 82, -24); g.lineTo(58, -30); g.lineTo(36, -26); g.quadraticCurveTo(20, 20, 34, 60);
    g.lineTo(44, 112); g.closePath();
    g.lineWidth = 10; g.strokeStyle = rim(color); g.stroke(); g.fillStyle = C; g.fill();
    g.fillStyle = 'rgba(15,18,20,0.95)';
    g.beginPath(); g.ellipse(26, -58, 10, 8, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(4, -76); g.quadraticCurveTo(30, -84, 54, -70); g.lineTo(50, -64); g.quadraticCurveTo(30, -74, 6, -68); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(58, -30); g.quadraticCurveTo(72, -44, 90, -44); g.lineTo(88, -38); g.quadraticCurveTo(74, -38, 62, -28); g.closePath(); g.fill();
  } else if (kind === 'crown') {                          // a crown with three points and jewels on the band
    g.beginPath(); g.moveTo(-100, 40); g.lineTo(-112, -52); g.lineTo(-54, -4); g.lineTo(0, -82); g.lineTo(54, -4); g.lineTo(112, -52); g.lineTo(100, 40); g.closePath();
    g.lineWidth = 10; g.strokeStyle = rim(color); g.stroke(); g.fillStyle = C; g.fill();
    g.beginPath(); g.rect(-104, 36, 208, 40); g.stroke(); g.fill();
    for (const [x, y] of [[-112, -64], [0, -96], [112, -64]]) { g.beginPath(); g.arc(x, y, 14, 0, Math.PI * 2); g.stroke(); g.fill(); }
    g.fillStyle = 'rgba(20,30,60,0.92)';
    for (const x of [-64, 0, 64]) { g.beginPath(); g.arc(x, 56, x ? 10 : 13, 0, Math.PI * 2); g.fill(); }
  } else if (kind === 'target') {                         // a sniper's sight: ring, crosshair, the dot in the middle
    g.beginPath(); g.arc(0, 0, 118, 0, Math.PI * 2); g.fillStyle = 'rgba(20,30,60,0.9)'; g.fill();
    g.strokeStyle = C; g.lineCap = 'round';
    g.lineWidth = 14; g.beginPath(); g.arc(0, 0, 86, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 8; g.beginPath(); g.arc(0, 0, 38, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 10;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.beginPath(); g.moveTo(dx * 52, dy * 52); g.lineTo(dx * 108, dy * 108); g.stroke(); }
    g.beginPath(); g.arc(0, 0, 9, 0, Math.PI * 2); g.fillStyle = '#c8202f'; g.fill();
  }
  return c;
}
