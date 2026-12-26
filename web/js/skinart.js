// Shop art: the patterns of the paint schemes (drawn on a canvas, laid over the jet's own paint texture), the
// small swatch pictures of the shop, and the pilot's helmet bust (SVG) for the shop, the radio and the parachute.
import { schemeTile } from './jetpaint.js';
const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
const rgba = (n, a) => `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`;
// a small seeded generator: the same scheme always gets the same pattern
function seeded(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

// draws the pattern `kind` in colour `col` (0xRRGGBB) over a w x h canvas context
// opts.solid (the own paint, paint.js): opaque paint as on a real jet, and the camouflages use both colours
export function drawPattern(ctx, w, h, kind, col, seed = 1, col2 = null, opts = {}) {
  const r = seeded(seed), u = Math.max(w, h), solid = !!opts.solid, two = solid && col2 !== null && col2 !== undefined;
  const A = solid ? 1 : 0.78, paint = (i) => { ctx.fillStyle = rgba(two && i % 2 ? col2 : col, A); };
  ctx.save();
  ctx.fillStyle = rgba(col, A); ctx.strokeStyle = rgba(col, A); ctx.lineJoin = 'round';
  if (kind === 'camo') {
    for (let i = 0; i < 46; i++) {
      const cx = r() * w, cy = r() * h, rad = u * (0.04 + r() * 0.09), n = 7 + Math.floor(r() * 4);
      paint(i);
      ctx.beginPath();
      for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2, d = rad * (0.55 + r() * 0.7); ctx[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * d * 1.4, cy + Math.sin(a) * d * 0.8); }
      ctx.closePath(); ctx.fill();
    }
  } else if (kind === 'splinter') {
    for (let i = 0; i < 40; i++) {
      const cx = r() * w, cy = r() * h, s = u * (0.04 + r() * 0.1), a0 = r() * Math.PI * 2;
      paint(i);
      ctx.beginPath();
      for (let k = 0; k < 4; k++) { const a = a0 + k * Math.PI / 2 + (r() - 0.5) * 0.9, d = s * (0.5 + r()); ctx[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * d, cy + Math.sin(a) * d); }
      ctx.closePath(); ctx.fill();
    }
  } else if (kind === 'digital') {
    const n = 42, cw = w / n, ch = h / n;
    for (let pass = two ? 1 : 0; pass >= 0; pass--) {          // (two colours: a second pixel layer under the first)
      const grid = [];
      for (let y = 0; y < n; y++) { grid.push([]); for (let x = 0; x < n; x++) grid[y].push(r() < 0.2 + (x > 0 && grid[y][x - 1] ? 0.35 : 0) + (y > 0 && grid[y - 1][x] ? 0.3 : 0) ? 1 : 0); }
      paint(pass);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (grid[y][x]) ctx.fillRect(x * cw, y * ch, cw + 0.5, ch + 0.5);
    }
  } else if (kind === 'tiger') {
    ctx.lineCap = 'round';
    for (let i = 0; i < 18; i++) {
      const x0 = (i / 18) * w * 1.3 - w * 0.15, wig = u * 0.04;
      ctx.lineWidth = u * (0.012 + r() * 0.018);
      ctx.beginPath(); ctx.moveTo(x0, -10);
      for (let y = 0; y <= h; y += h / 8) ctx.lineTo(x0 + (y / h) * w * 0.25 + (r() - 0.5) * wig * 2, y);
      ctx.stroke();
    }
  } else if (kind === 'stripes') {
    ctx.translate(w / 2, h / 2); ctx.rotate(-0.35);
    const band = u / 14;
    for (let x = -u, i = 0; x < u; x += band * 2, i++) { paint(i); ctx.fillRect(x, -u, band, u * 2); }
  } else if (kind === 'checker') {
    const n = 14, c = w / n;
    for (let y = 0; y < Math.ceil(h / c); y++) for (let x = 0; x < n; x++) if ((x + y) % 2) ctx.fillRect(x * c, y * c, c + 0.5, c + 0.5);
  } else if (kind === 'hex') {
    const s = u / 22, hh = s * Math.sqrt(3);
    ctx.lineWidth = Math.max(1.5, s * 0.18);
    for (let row = -1; row < h / hh + 1; row++) for (let col2 = -1; col2 < w / (s * 1.5) + 1; col2++) {
      const cx = col2 * s * 1.5, cy = row * hh + (col2 % 2 ? hh / 2 : 0);
      ctx.beginPath();
      for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; ctx[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * s * 0.92, cy + Math.sin(a) * s * 0.92); }
      ctx.closePath(); ctx.stroke();
    }
  } else if (kind === 'dots') {
    const s = u / 18;
    for (let y = 0; y < h / s + 1; y++) for (let x = 0; x < w / s + 1; x++) { ctx.beginPath(); ctx.arc(x * s + (y % 2 ? s / 2 : 0), y * s, s * 0.28, 0, Math.PI * 2); ctx.fill(); }
  } else if (kind === 'wave') {
    ctx.lineWidth = u * 0.016;
    for (let y = -u * 0.1, i = 0; y < h + u * 0.1; y += u * 0.07, i++) {
      if (two) ctx.strokeStyle = rgba(i % 2 ? col2 : col, A);
      ctx.beginPath();
      for (let x = 0; x <= w; x += w / 40) ctx[x ? 'lineTo' : 'moveTo'](x, y + Math.sin(x / w * Math.PI * 6 + y * 0.02) * u * 0.02);
      ctx.stroke();
    }
  } else if (kind === 'flame') {
    for (let x = -u * 0.05; x < w + u * 0.05; x += u * 0.075) {
      const hgt = h * (0.25 + r() * 0.35), wd = u * 0.06;
      ctx.beginPath(); ctx.moveTo(x - wd, h);
      ctx.bezierCurveTo(x - wd, h - hgt * 0.5, x + wd * 0.6, h - hgt * 0.55, x + (r() - 0.5) * wd, h - hgt);
      ctx.bezierCurveTo(x + wd * 1.4, h - hgt * 0.5, x + wd * 1.2, h - hgt * 0.2, x + wd, h);
      ctx.closePath(); ctx.fill();
      if (two) {                                              // the hot core of each tongue in the second colour
        const k = 0.55, hh = hgt * k, ww = wd * k;
        ctx.fillStyle = rgba(col2, A); ctx.beginPath(); ctx.moveTo(x - ww, h);
        ctx.bezierCurveTo(x - ww, h - hh * 0.5, x + ww * 0.6, h - hh * 0.55, x, h - hh);
        ctx.bezierCurveTo(x + ww * 1.4, h - hh * 0.5, x + ww * 1.2, h - hh * 0.2, x + ww, h);
        ctx.closePath(); ctx.fill(); ctx.fillStyle = rgba(col, A);
      }
    }
  } else if (kind === 'tricolor') {
    // livery bands of real display-team jets: broad diagonal bands in two colours with a thin white line between
    ctx.translate(w / 2, h / 2); ctx.rotate(-0.42);
    const band = u / 7;
    ctx.fillStyle = rgba(col, 0.95); ctx.fillRect(-u, -band * 1.5, u * 2, band);
    if (col2 !== null && col2 !== undefined) { ctx.fillStyle = rgba(col2, 0.95); ctx.fillRect(-u, band * 0.1, u * 2, band); }
    ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fillRect(-u, -band * 0.3, u * 2, band * 0.12);
    ctx.fillStyle = rgba(col, 0.95); ctx.fillRect(-u, band * 2.4, u * 2, band * 0.6);
  } else if (kind === 'rainbow') {
    ctx.translate(w / 2, h / 2); ctx.rotate(-0.5);
    const cols = ['#ff3b3b', '#ff9a2a', '#ffe83a', '#3bd86a', '#3ba8ff', '#8a4aff'], band = u / 9;
    cols.forEach((c, i) => { ctx.fillStyle = c; ctx.globalAlpha = 0.85; ctx.fillRect(-u, -u + i * band * 1.6 + u * 0.1, u * 2, band); });
  }
  ctx.restore();
}

// the pattern over a given base picture (an image / canvas) at most `max` px wide: returns a canvas
export function patterned(img, skin, max = 2048) {
  const iw = img.width || img.videoWidth || 1024, ih = img.height || img.videoHeight || 1024, k = Math.min(1, max / Math.max(iw, ih));
  const cv = document.createElement('canvas'); cv.width = Math.max(8, Math.round(iw * k)); cv.height = Math.max(8, Math.round(ih * k));
  const ctx = cv.getContext('2d');
  if (skin.repaint != null) { repaint(ctx, img, cv.width, cv.height, skin); return cv; }
  ctx.drawImage(img, 0, 0, cv.width, cv.height);
  if (skin.pattern) drawPattern(ctx, cv.width, cv.height, skin.pattern, skin.pcolor, hash(skin.id), skin.pcolor2);
  return cv;
}

// paint.js: the own colour (and pattern) with the factory texture's fine detail on it.  The texture's average
// brightness counts as "no change", so the colour comes out as chosen; thin things (panel lines, rivets, edges)
// stay, squeezed to a few per cent, broad ones (shading, stains) at 30%, so the factory's letters and insignia
// fade to a shadow instead of showing through.
// the own paint's pattern always falls the same way (a new number or colour does not reshuffle it, friends see it alike)
export const paintSeed = (pattern) => hash('paint:' + pattern);
function repaint(ctx, img, w, h, skin) {
  ctx.fillStyle = hex(skin.repaint); ctx.fillRect(0, 0, w, h);
  if (skin.pattern) drawPattern(ctx, w, h, skin.pattern, skin.pcolor, paintSeed(skin.pattern), skin.pcolor2, { solid: true });
  const col = ctx.getImageData(0, 0, w, h), c = col.data;
  const tex = document.createElement('canvas'); tex.width = w; tex.height = h;
  const tx = tex.getContext('2d'); tx.drawImage(img, 0, 0, w, h);
  const t = tx.getImageData(0, 0, w, h).data;
  // the broad part: halved step by step (each step averages 2x2) to 1/32, then scaled back up smoothly
  let small = tex, sw = w, sh = h;
  while (sw > Math.max(8, w / 32)) {
    const nw = Math.max(1, sw >> 1), nh = Math.max(1, sh >> 1), n = document.createElement('canvas');
    n.width = nw; n.height = nh; n.getContext('2d').drawImage(small, 0, 0, nw, nh);
    small = n; sw = nw; sh = nh;
  }
  const lo = document.createElement('canvas'); lo.width = w; lo.height = h;
  const lx = lo.getContext('2d'); lx.imageSmoothingEnabled = true; lx.drawImage(small, 0, 0, w, h);
  const b = lx.getImageData(0, 0, w, h).data;
  // "no change": the median brightness of the painted texels (the atlas' empty black gaps left out)
  const hist = new Uint32Array(256);
  let cnt = 0;
  for (let i = 0; i < t.length; i += 16) { const l = (t[i] * 0.3 + t[i + 1] * 0.59 + t[i + 2] * 0.11) | 0; if (l > 14 && t[i + 3] > 128) { hist[l]++; cnt++; } }
  let mean = 128;
  for (let l = 0, a = 0; l < 256; l++) { a += hist[l]; if (a >= cnt / 2) { mean = Math.max(24, l); break; } }
  // a fine change is squeezed (tanh) to at most 12%: panel lines and rivets keep their shape, black letters
  // and white stars become no darker than a panel line (a faint ghost, as on a repainted jet)
  const K = 0.12;
  for (let i = 0; i < t.length; i += 4) {
    const l = t[i] * 0.3 + t[i + 1] * 0.59 + t[i + 2] * 0.11, m = b[i] * 0.3 + b[i + 1] * 0.59 + b[i + 2] * 0.11;
    const f = 1 + K * Math.tanh((l - m) / mean / K) + Math.max(-0.15, Math.min(0.08, 0.3 * (m / mean - 1)));
    c[i] = c[i] * f; c[i + 1] = c[i + 1] * f; c[i + 2] = c[i + 2] * f; c[i + 3] = t[i + 3];
  }
  ctx.putImageData(col, 0, 0);
}

const swatchCache = {};
// a small picture of a paint scheme (tint, pattern, a metal sheen), as a data URL
export function swatch(skin, size = 72) {
  const ck = skin.id + size;
  if (swatchCache[ck]) return swatchCache[ck];
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = hex(skin.color); ctx.fillRect(0, 0, size, size);
  if (skin.scheme) schemeTile(ctx, size, size, skin.scheme.kind, skin.scheme.c, skin.scheme.under, 7);    // the own camouflage on the airframe (jetpaint.js)
  else if (skin.pattern) drawPattern(ctx, size, size, skin.pattern, skin.pcolor, skin.repaint != null ? paintSeed(skin.pattern) : hash(skin.id), skin.pcolor2, { solid: skin.repaint != null });
  const shine = ctx.createLinearGradient(0, 0, size, size);
  const m = skin.metal === null || skin.metal === undefined ? 0.15 : skin.metal;
  shine.addColorStop(0, `rgba(255,255,255,${0.1 + m * 0.35})`); shine.addColorStop(0.5, 'rgba(255,255,255,0)'); shine.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = shine; ctx.fillRect(0, 0, size, size);
  if (skin.emissive) { ctx.fillStyle = rgba(skin.emissive, 0.35); ctx.fillRect(0, 0, size, size); }
  return (swatchCache[ck] = cv.toDataURL('image/png'));
}

// ---- the pilot: a flight helmet with visor and oxygen mask, hose, harness, as an SVG picture (shop, radio portrait)
const mix = (n, k) => {                                    // k > 0 lighter, k < 0 darker
  const f = (v) => Math.max(0, Math.min(255, Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k))));
  return `rgb(${f(n >> 16 & 255)},${f(n >> 8 & 255)},${f(n & 255)})`;
};

// what the visor does to the view from inside the cockpit: the colour the scene is multiplied by (clear glass = white),
// the darkness of the visor's rim and whether it is a mirror coating.  Not darker than 25% so that it stays playable.
export function visorEffect(o) {
  if (!o) return null;
  const T = Math.max(0.25, Math.min(1, o.visorT === undefined ? 1 : o.visorT)), k = 1 - T;
  if (T >= 0.95) return null;
  const c = (sh) => Math.round(255 * (T + k * ((o.visor >> sh & 255) / 255) * 0.9));
  return { mul: `rgb(${c(16)},${c(8)},${c(0)})`, rim: Math.min(0.55, 0.12 + k * 0.5), mirror: !!o.mirror, T };
}

// the helmet's livery as a picture (for the 3D helmet): the shell colour with the pattern over it
export function helmetTexture(o, size = 512) {
  const cv = document.createElement('canvas'); cv.width = size; cv.height = size / 2;
  const ctx = cv.getContext('2d'), w = cv.width, h = cv.height;
  ctx.fillStyle = hex(o.helmet); ctx.fillRect(0, 0, w, h);
  const c2 = hex(o.helmet2);
  ctx.fillStyle = c2; ctx.strokeStyle = c2;
  // u = 0.25 is the front of the sphere used for the helmet, 0.75 the back; v = 0 the crown, 1 the neck
  const band = (u0, u1) => ctx.fillRect(u0 * w, 0, (u1 - u0) * w, h * 0.62);
  switch (o.pattern) {
    case 'stripes': band(0.22, 0.28); band(0.72, 0.78); ctx.fillRect(0, 0, w, h * 0.04); break;
    case 'chevron': for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(0.25 * w - 0.12 * w, h * (0.1 + k * 0.12)); ctx.lineTo(0.25 * w, h * (0.28 + k * 0.12)); ctx.lineTo(0.25 * w + 0.12 * w, h * (0.1 + k * 0.12)); ctx.lineWidth = h * 0.05; ctx.stroke(); } break;
    case 'camo': { const r = seeded(11); ctx.globalAlpha = 0.85; for (let k = 0; k < 38; k++) { ctx.beginPath(); ctx.ellipse(r() * w, r() * h * 0.8, w * (0.02 + r() * 0.06), h * (0.04 + r() * 0.1), r() * 3, 0, 7); ctx.fill(); } ctx.globalAlpha = 1; break; }
    case 'wolf': for (let k = 0; k < 6; k++) { const u = 0.25 + (k - 2.5) * 0.045; ctx.beginPath(); ctx.moveTo(u * w, 0); ctx.lineTo((u + 0.02) * w, h * 0.55); ctx.lineTo((u + 0.035) * w, 0); ctx.fill(); } break;
    case 'circuit': { ctx.lineWidth = 2.2; const r = seeded(5); for (let k = 0; k < 14; k++) { let x = r() * w, y = r() * h * 0.5; ctx.beginPath(); ctx.moveTo(x, y); for (let j = 0; j < 4; j++) { if (j % 2) y += (r() - 0.3) * h * 0.2; else x += (r() - 0.5) * w * 0.12; ctx.lineTo(x, y); } ctx.stroke(); ctx.beginPath(); ctx.arc(x, y, 3.4, 0, 7); ctx.fill(); } break; }
    case 'tricolor': { const cols = ['#cd2a3e', '#f4f4f0', '#2e8a4a']; cols.forEach((c, k) => { ctx.fillStyle = c; ctx.fillRect((0.25 - 0.045 + k * 0.03) * w, 0, 0.03 * w, h * 0.66); ctx.fillRect((0.75 - 0.045 + k * 0.03) * w, 0, 0.03 * w, h * 0.66); }); break; }
    case 'trim': ctx.fillRect(0, h * 0.62, w, h * 0.035); ctx.fillRect(0, h * 0.78, w, h * 0.015); ctx.beginPath(); ctx.arc(0.25 * w, h * 0.1, h * 0.06, 0, 7); ctx.fill(); break;
    default: break;
  }
  return cv;
}
