// Paint editor (War Thunder plan 4.3): the player's own paint scheme - a base colour, a camouflage pattern in
// one or two colours, the finish, and decals on the jet (a nose number, letters on the fin, an emblem).  Kept in
// this browser (part of the save file), sent to the room so friends see the same jet (net.js 'hello').
// Everything that comes from another player goes through cleanPaint first.
const KEY = 'dogfight-paint';

export const PAINT_PATTERNS = [
  ['none', 'Nincs'], ['camo', 'Foltos álca'], ['splinter', 'Szilánk álca'], ['digital', 'Digitális álca'],
  ['tiger', 'Tigriscsík'], ['stripes', 'Csíkok'], ['tricolor', 'Bemutató sávok'], ['wave', 'Hullám'], ['checker', 'Sakktábla'],
  ['hex', 'Méhsejt'], ['flame', 'Lángnyelvek'],
];
// ready-made schemes (the editor's first row): the colours of real camouflages and display jets, with the
// pattern; picking one keeps the number, letters and emblem
export const PAINT_PRESETS = [
  ['woodland', 'Erdei álca', { base: 0x5b6340, pattern: 'camo', pc: 0x2f3a24, pc2: 0x5a4a35, finish: 'matte' }],
  ['desert', 'Sivatagi álca', { base: 0xc2a878, pattern: 'camo', pc: 0x9c7d52, pc2: 0x6f5a3e, finish: 'matte' }],
  ['winter', 'Téli álca', { base: 0xd3d8dc, pattern: 'splinter', pc: 0x9aa3ab, pc2: 0x6a737c, finish: 'matte' }],
  ['splinter', 'Északi szilánk', { base: 0x6f7a52, pattern: 'splinter', pc: 0x3b4229, pc2: 0x8a7d5c, finish: 'matte' }],
  ['digi-urban', 'Városi digitális', { base: 0xa9aeb3, pattern: 'digital', pc: 0x70767c, pc2: 0x45494e, finish: 'satin' }],
  ['digi-sea', 'Tengeri digitális', { base: 0x9aa9b6, pattern: 'digital', pc: 0x5f7387, pc2: 0x34465c, finish: 'satin' }],
  ['digi-forest', 'Erdei digitális', { base: 0x6f7a52, pattern: 'digital', pc: 0x3e4630, pc2: 0xa3946c, finish: 'matte' }],
  ['aggr-blue', 'Kék agresszor', { base: 0xa6b4c2, pattern: 'splinter', pc: 0x5d7a99, pc2: 0x34506e, finish: 'satin' }],
  ['aggr-sand', 'Homok agresszor', { base: 0xcdb994, pattern: 'splinter', pc: 0x9b7f55, pc2: 0x6b5a45, finish: 'satin' }],
  ['tiger', 'Tigris', { base: 0xd9a23a, pattern: 'tiger', pc: 0x1e1e1e, pc2: 0x1e1e1e, finish: 'gloss' }],
  ['display', 'Bemutató sávok', { base: 0xeef0f2, pattern: 'tricolor', pc: 0xc8102e, pc2: 0x1c3f94, finish: 'gloss' }],
  ['flames', 'Lángnyelvek', { base: 0x232528, pattern: 'flame', pc: 0xd8572a, pc2: 0xf2b134, finish: 'gloss' }],
  ['checker', 'Sakktábla', { base: 0xf2c230, pattern: 'checker', pc: 0x1e1e1e, pc2: 0x1e1e1e, finish: 'gloss' }],
  ['honeycomb', 'Méhsejt', { base: 0x4a5058, pattern: 'hex', pc: 0x2b2f34, pc2: 0x2b2f34, finish: 'satin' }],
  ['navy-wave', 'Tengerész hullám', { base: 0x2c3e5c, pattern: 'wave', pc: 0x6d8db5, pc2: 0x4a6a93, finish: 'satin' }],
  ['ghost', 'Szellemszürke (sima)', { base: 0x8d959c, pattern: 'none', pc: 0x5a6470, pc2: 0x3d4650, finish: 'satin' }],
];
export const PAINT_FINISH = [['matte', 'Matt'], ['satin', 'Selyemfényű'], ['gloss', 'Fényes'], ['metal', 'Fémes']];
export const EMBLEMS = [
  ['none', 'Nincs'], ['hu', 'Magyar háromszög'], ['star', 'Csillag'], ['roundel', 'Kokárda'], ['skull', 'Koponya'],
  ['bolt', 'Villám'], ['spade', 'Pikk ász'], ['wolf', 'Farkas'],
];
const FINISH = { matte: [null, 0.78], satin: [null, 0.5], gloss: [null, 0.26], metal: [0.85, 0.3] };

export const DEFAULT_PAINT = { on: false, base: 0x5b6340, finish: 'matte', pattern: 'camo', pc: 0x2f3a24, pc2: 0x5a4a35,
  num: '', code: '', emblem: 'none', dc: 0xf2f2ee };

const col = (v, d) => (Number.isInteger(v) && v >= 0 && v <= 0xffffff ? v : d);
const pick = (v, list, d) => (list.some(([k]) => k === v) ? v : d);
const text = (v, re, n) => (typeof v === 'string' ? v.toUpperCase().replace(re, '').slice(0, n) : '');
// a paint scheme as it may be used: every field checked (the room sends what other players typed)
export function cleanPaint(p) {
  const d = DEFAULT_PAINT;
  if (!p || typeof p !== 'object') return { ...d };
  return {
    on: p.on === true, base: col(p.base, d.base), finish: pick(p.finish, PAINT_FINISH, d.finish), pattern: pick(p.pattern, PAINT_PATTERNS, d.pattern),
    pc: col(p.pc, d.pc), pc2: col(p.pc2, d.pc2), num: text(p.num, /[^0-9]/g, 3), code: text(p.code, /[^A-Z0-9]/g, 2),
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
    repaint: p.base, pattern: p.pattern === 'none' ? null : p.pattern, pcolor: p.pc, pcolor2: p.pc2, decals };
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
  }
  return c;
}
