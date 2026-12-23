// The ground's colour where no satellite picture could be loaded (offline, a blocked network, a missing tile): painted from
// the height grid like land seen from the air - fields in blocks that follow their own direction, roads between them,
// woods on the hills and in patches, villages, dry land by latitude, rock, snow, and the sea getting deeper from the shore.
import { clamp } from './util.js';

const NT = 256, NOISE = new Float32Array(NT * NT);
{ let s = 1234567; const r = () => { s = Math.imul(s ^ (s >>> 15), 2246822507); s = Math.imul(s ^ (s >>> 13), 3266489909); s ^= s >>> 16; return (s >>> 0) / 4294967296; }; for (let i = 0; i < NT * NT; i++) NOISE[i] = r(); }
// smooth noise 0..1 (one lattice cell = 1)
function N(x, y) {
  const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  const a = i & 255, b = (i + 1) & 255, c = (j & 255) << 8, d = ((j + 1) & 255) << 8, p = NOISE[c + a], q = NOISE[d + a];
  return p + (NOISE[c + b] - p) * u + (q + (NOISE[d + b] - q) * u - p - (NOISE[c + b] - p) * u) * v;
}
const hash = (a, b, c = 0) => { let h = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const S = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const SHALLOW = [58, 112, 124], SEA = [30, 72, 100], DEEP = [17, 44, 70], SAND = [188, 174, 136], ROCK = [112, 105, 97], SNOW = [230, 234, 238];
// by climate: the open ground, the woods, the desert, the crops (ripe, stubble, green, dark green, ploughed, fallow)
const TEMPERATE = { grass: [98, 110, 66], wood: [42, 58, 35], crops: [[170, 154, 102], [150, 144, 98], [98, 120, 60], [72, 96, 50], [116, 96, 72], [128, 126, 86], [110, 128, 72]] };
const TROPIC = { grass: [84, 106, 56], wood: [34, 56, 32], crops: [[92, 124, 58], [78, 110, 54], [120, 132, 74], [104, 92, 62], [66, 96, 48], [134, 136, 86]] };
const BOREAL = { grass: [104, 104, 72], wood: [44, 56, 40], crops: [[140, 136, 92], [104, 118, 68], [122, 116, 82]] };
const DUST = [172, 148, 108], DUST2 = [146, 122, 88], OASIS = [[88, 108, 56], [106, 120, 66], [140, 126, 84]];

// how dry a place is (0..1): the deserts and steppes of the world as boxes [lat, lat, lon, lon, how dry] with soft edges
const ARID = [[15, 32, -17, 60, 1], [30, 36.5, 38, 62, 0.8], [24, 37, 50, 72, 0.8], [23, 30, 67, 75, 0.85], [37, 46, 52, 80, 0.7], [37, 45, 82, 110, 0.75], [26, 38, -119, -104, 0.85], [-32, -19, 116, 144, 0.9], [-29, -16, 12, 24, 0.8], [-29, -17, -72, -67, 0.9]];
export const aridity = (lat, lon) => ARID.reduce((m, [a, b, c, e, k]) => Math.max(m, k * S(a - 2.5, a + 1, lat) * S(b + 2.5, b - 1, lat) * S(c - 3, c + 1, lon) * S(e + 3, e - 1, lon)), 0);

// ctx: W x W pixels; grid: n x n heights, `cell` metres apart, from -half; lat: degrees
export function paintLand(ctx, W, grid, n, cell, half, lat, lon = 0) {
  const img = ctx.createImageData(W, W), d = img.data, al = Math.abs(lat), px = 2 * half / W, snow = clamp(4200 - al * 55, 400, 5200);
  const dry = aridity(lat, lon), C = al < 23 && dry < 0.5 ? TROPIC : al > 61 ? BOREAL : TEMPERATE;
  const farm = (al > 61 ? 0.28 : al > 56 ? 0.75 : 1) * (1 - dry * 0.86), wet = al > 61 ? 0.16 : al < 14 ? 0.24 : 0.02, fine = px < 90;
  // slope and light by grid point (the sun from the upper left, like a real picture)
  const slope = new Float32Array(n * n), light = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, l = grid[i ? k - 1 : k], r = grid[i < n - 1 ? k + 1 : k], b = grid[j ? k - n : k], t = grid[j < n - 1 ? k + n : k], dx = (r - l) / (2 * cell), dy = (t - b) / (2 * cell);
    slope[k] = Math.hypot(dx, dy); light[k] = clamp(1 + (dx * 0.6 - dy * 0.4) * 1.1, 0.62, 1.28);
  }
  for (let py = 0; py < W; py++) {
    const y = half - (py + 0.5) * px, gy = clamp((y + half) / cell, 0, n - 1.001), j = Math.floor(gy), fy = gy - j;
    for (let qx = 0; qx < W; qx++) {
      const x = -half + (qx + 0.5) * px, gx = clamp((x + half) / cell, 0, n - 1.001), i = Math.floor(gx), fx = gx - i, k = j * n + i;
      const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy, h = grid[k] * w00 + grid[k + 1] * w10 + grid[k + n] * w01 + grid[k + n + 1] * w11;
      let r, g, b;
      if (h <= 0.5) {
        const a = clamp(-h / 14, 0, 1), c = clamp((-h - 10) / 70, 0, 1), m = 0.96 + 0.08 * N(x / 900, y / 900);
        r = (SHALLOW[0] + (SEA[0] - SHALLOW[0]) * a) * m; g = (SHALLOW[1] + (SEA[1] - SHALLOW[1]) * a) * m; b = (SHALLOW[2] + (SEA[2] - SHALLOW[2]) * a) * m;
        r += (DEEP[0] - r) * c; g += (DEEP[1] - g) * c; b += (DEEP[2] - b) * c;
      } else {
        const sl = slope[k] * w00 + slope[k + 1] * w10 + slope[k + n] * w01 + slope[k + n + 1] * w11, li = light[k] * w00 + light[k + 1] * w10 + light[k + n] * w01 + light[k + n + 1] * w11;
        // (each octave turned by another angle: no squares show)
        const ax = x * 0.88 + y * 0.47, ay = y * 0.88 - x * 0.47, bx = x * 0.42 - y * 0.91, by = y * 0.42 + x * 0.91, n1 = N(ax / 7300 + 11, ay / 7300), n2 = N(bx / 1900, by / 1900 + 7), n3 = N(ax / 520 + 3, ay / 520), n4 = N(bx / 130, by / 130), fbm = n1 * 0.46 + n2 * 0.3 + n3 * 0.17 + n4 * 0.07;
        // the open ground
        const q = 0.86 + n2 * 0.16 + n4 * 0.12; r = C.grass[0] * q; g = C.grass[1] * q; b = C.grass[2] * q;
        let wood = S(0.53, 0.585, fbm + wet + sl * 0.75 + (h - 330) / 2600) * (1 - S(snow * 0.55, snow * 0.8, h));
        // the desert: pale plains, darker stony ground, dry valleys
        if (dry > 0) {
          const k2 = S(0.36, 0.64, n1 * 0.62 + n3 * 0.2 + n2 * 0.18), dune = (N(ax / 1150, ay / 210) - 0.5) * 0.13 * (1 - k2), m = (0.9 + n4 * 0.14 + dune) * (1 - clamp(sl * 0.5, 0, 0.2));
          r += ((DUST[0] + (DUST2[0] - DUST[0]) * k2) * m - r) * dry; g += ((DUST[1] + (DUST2[1] - DUST[1]) * k2) * m - g) * dry; b += ((DUST[2] + (DUST2[2] - DUST[2]) * k2) * m - b) * dry;
          wood *= 1 - dry * 0.94;
        }
        // the fields: blocks with a direction of their own, cut into strips; a pale road round some blocks, a hedge between two fields
        const plain = (1 - S(0.05, 0.16, sl)) * (1 - S(650, 1250, h)) * S(3, 9, h) * S(farm + 0.06, farm - 0.06, N(x / 4700, y / 4700 + 40)) * (1 - wood);
        if (plain > 0.03) {
          const wx = x + (n1 - 0.5) * 2600 + (n2 - 0.5) * 520, wy = y + (N(x / 7300, y / 7300 + 71) - 0.5) * 2600 + (n3 - 0.5) * 130, bi = Math.floor(wx / 2300), bj = Math.floor(wy / 2300);
          const T = dry > 0.5 ? OASIS : C.crops; let cr, cg, cb, mul = 1;
          if (fine) {
            const h1 = hash(bi, bj), an = h1 * 3.1416, ca = Math.cos(an), sa = Math.sin(an), u = wx * ca + wy * sa, v = -wx * sa + wy * ca, w = 170 + hash(bi, bj, 1) * 300, l = 420 + hash(bi, bj, 2) * 760;
            const pu = Math.floor(u / w), v2 = v / l + hash(pu, bi, 3), pv = Math.floor(v2), hc = hash(pu + bi * 57, pv + bj * 131, 4), c = T[Math.floor(hc * T.length)], tone = 0.9 + hash(pu, pv, 5) * 0.2;
            cr = c[0] * tone; cg = c[1] * tone; cb = c[2] * tone;
            const eu = u / w - pu, ev = v2 - pv, edge = Math.min(Math.min(eu, 1 - eu) * w, Math.min(ev, 1 - ev) * l); if (edge < px * 0.55) mul = hc < 0.4 ? 0.74 : 0.9;
            const fu = wx / 2300 - bi, fv = wy / 2300 - bj, road = Math.min(Math.min(fu, 1 - fu), Math.min(fv, 1 - fv)) * 2300;
            const rk = clamp((8 + px * 0.3 - road) / px + 0.5, 0, 1) * 0.72; if (rk > 0) { cr += (164 - cr) * rk; cg += (156 - cg) * rk; cb += (140 - cb) * rk; mul += (1 - mul) * rk; }
            // a village at the middle of some blocks: roofs, gardens, streets
            if (h1 < 0.17) { const vr = Math.hypot(fu - 0.5, fv - 0.5) * 2300, R = 260 + hash(bi, bj, 6) * 480 + (n3 - 0.5) * 420; if (vr < R) { const o = hash(qx, py, 7); if (o < 0.4) { cr = 122 + o * 60; cg = 100 + o * 70; cb = 88 + o * 80; } else if (o < 0.62) { cr = 134; cg = 132; cb = 124; } else { cr = 84; cg = 94; cb = 62; } mul = 0.94; } }
          } else { const c = T[Math.floor(N(x / 1500, y / 1500) * 0.999 * T.length)]; cr = c[0]; cg = c[1]; cb = c[2]; }
          mul *= 0.95 + n4 * 0.1; r += (cr * mul - r) * plain; g += (cg * mul - g) * plain; b += (cb * mul - b) * plain;
        }
        if (wood > 0) { const m = 0.82 + n4 * 0.3 + n3 * 0.1; r += (C.wood[0] * m - r) * wood; g += (C.wood[1] * m - g) * wood; b += (C.wood[2] * m - b) * wood; }
        // the beach, rock on steep and high ground, snow
        const beach = S(5.5, 2.2, h + n3 * 2.4) * S(0.12, 0.03, sl), rock = clamp((sl - 0.42 + (n3 - 0.5) * 0.24) * 2.4 + (h - snow * 0.78) / (snow * 0.45), 0, 1), ice = clamp((h - snow + (n2 - 0.5) * 300 + (n3 - 0.5) * 130 + (n4 - 0.5) * 110) / 150 + (0.5 - sl) * 0.35, 0, 1) * (h > snow * 0.82 ? 1 : 0) * (sl < 0.95 ? 1 : 0.45), rm = 0.86 + n4 * 0.28;
        r += (SAND[0] - r) * beach; g += (SAND[1] - g) * beach; b += (SAND[2] - b) * beach;
        r += (ROCK[0] * rm - r) * rock; g += (ROCK[1] * rm - g) * rock; b += (ROCK[2] * rm - b) * rock;
        r *= 0.74; g *= 0.74; b *= 0.74;                               // (the game's sun lights it up again)
        r += (SNOW[0] - r) * ice; g += (SNOW[1] - g) * ice; b += (SNOW[2] - b) * ice;
        r *= li; g *= li; b *= li;
      }
      const o = (py * W + qx) * 4; d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}
