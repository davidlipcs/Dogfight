// The real world: a 102 km x 102 km piece of the Earth anywhere you pick, built while the game runs.
//  * elevation: AWS Terrain Tiles (Mapzen "terrarium" PNG tiles, free, world wide, with sea floor depths)
//  * colour: satellite imagery (Esri World Imagery tiles); where a tile cannot be loaded the ground is painted
//    from the height and the slope (sea, beach, grass, forest, rock, snow)
// The result has the same form as assets/terrain.json (a height grid + the air base), so flying, landing, the AI
// and the weapons work on it unchanged.  The air base goes on the flattest ground near the middle (levelled),
// the carrier on open sea nearby if there is any.
import { cityNear, paintCity, carveRivers } from './landmarks.js';
import { clamp } from './util.js';
import { pickSite, SURFACE, PAD } from './sites.js';
import { paintLand } from './landpaint.js';

export const PLACES = [
  { id: 'island', name: 'Az eredeti sziget', lat: null, lon: null },
  { id: 'budapest', name: 'Budapest és a Duna-kanyar', lat: 47.55, lon: 19.05 },
  { id: 'paris', name: 'Párizs – Eiffel-torony', lat: 48.86, lon: 2.33 },
  { id: 'london', name: 'London – Big Ben és a Temze', lat: 51.505, lon: -0.1 },
  { id: 'newyork', name: 'New York – Manhattan', lat: 40.735, lon: -73.99 },
  { id: 'giza', name: 'Kairó – a gízai piramisok', lat: 29.98, lon: 31.13 },
  { id: 'warsaw', name: 'Varsó és a Visztula', lat: 52.23, lon: 21.01 },
  { id: 'taipei', name: 'Tajpej – Taipei 101', lat: 25.05, lon: 121.54 },
  { id: 'tokyo', name: 'Tokió – Skytree', lat: 35.68, lon: 139.76 },
  { id: 'balaton', name: 'Balaton', lat: 46.85, lon: 17.75 },
  { id: 'tatra', name: 'Magas-Tátra', lat: 49.17, lon: 20.13 },
  { id: 'alps', name: 'Alpok – Mont Blanc', lat: 45.85, lon: 6.85 },
  { id: 'fjord', name: 'Norvég fjordok', lat: 61.2, lon: 6.9 },
  { id: 'gibraltar', name: 'Gibraltári-szoros', lat: 36.05, lon: -5.5 },
  { id: 'grandcanyon', name: 'Grand Canyon', lat: 36.1, lon: -112.15 },
  { id: 'sanfrancisco', name: 'San Francisco-öböl', lat: 37.75, lon: -122.35 },
  { id: 'hawaii', name: 'Hawaii – Oahu', lat: 21.45, lon: -157.95 },
  { id: 'fuji', name: 'Fuji és Tokiói-öböl', lat: 35.4, lon: 138.9 },
  { id: 'everest', name: 'Himalája – Mount Everest', lat: 27.95, lon: 86.9 },
  { id: 'dubai', name: 'Dubaj és a sivatag', lat: 25.15, lon: 55.25 },
  { id: 'iceland', name: 'Izland – vulkánok', lat: 63.95, lon: -19.4 },
  { id: 'rio', name: 'Rio de Janeiro', lat: -22.95, lon: -43.2 },
];

const ELEV = (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
const IMAGERY = (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
// tests (and anyone who wants another provider) can replace the URLs: window.DOGFIGHT_TILES = { elev, imagery }
const urls = () => ({ elev: ELEV, imagery: IMAGERY, ...(window.DOGFIGHT_TILES || {}) });
export const ATTRIBUTION = 'Domborzat: Mapzen / AWS Terrain Tiles · Műhold: Esri World Imagery (Maxar, Earthstar Geographics)';

const R = 6378137, M_LAT = 110574, M_LON = 111320;
export const lonToX = (lon, z) => (lon + 180) / 360 * 2 ** z;
export const latToY = (lat, z) => { const s = Math.sin(lat * Math.PI / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 2 ** z; };
export const xToLon = (x, z) => x / 2 ** z * 360 - 180;
export const yToLat = (y, z) => { const n = Math.PI - 2 * Math.PI * y / 2 ** z; return 180 / Math.PI * Math.atan(Math.sinh(n)); };
// metres per pixel of a 256 px tile at zoom z
const mpp = (lat, z) => 2 * Math.PI * R * Math.cos(lat * Math.PI / 180) / (256 * 2 ** z);

export function loadImage(url, timeout = 20000) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const t = setTimeout(() => { img.src = ''; reject(new Error('timeout ' + url)); }, timeout);
    img.onload = () => { clearTimeout(t); resolve(img); };
    img.onerror = () => { clearTimeout(t); reject(new Error('load ' + url)); };
    img.src = url;
  });
}

// run async jobs n at a time
async function pool(jobs, n, onDone) {
  let next = 0, done = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const k = next++;
      try { await jobs[k](); } catch (e) { /* a missing tile: handled by the caller */ }
      done++; if (onDone) onDone(done, jobs.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(n, jobs.length) }, worker));
}

// the terrarium encoding: height = R * 256 + G + B / 256 - 32768 (metres)
function decodeElevation(img) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, 256, 256).data, out = new Float32Array(256 * 256);
  for (let i = 0; i < out.length; i++) out[i] = d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768;
  return out;
}

// local metres (x east, y north) <-> latitude / longitude around the centre
export function geoFrame(lat0, lon0) {
  const kx = M_LON * Math.cos(lat0 * Math.PI / 180);
  return {
    lat0, lon0,
    toGeo: (x, y) => [lat0 + y / M_LAT, lon0 + x / kx],
    toLocal: (lat, lon) => [(lon - lon0) * kx, (lat - lat0) * M_LAT],
  };
}

// --------------------------------------------------------------------- the height grid
async function elevationGrid(frame, size, res, onProgress) {
  const half = size / 2, n = res + 1, cell = size / res;
  const z = clamp(Math.ceil(Math.log2(2 * Math.PI * R * Math.cos(frame.lat0 * Math.PI / 180) / (256 * cell * 0.8))), 3, 14);
  const [latS, lonW] = frame.toGeo(-half - cell, -half - cell), [latN, lonE] = frame.toGeo(half + cell, half + cell);
  const x0 = Math.floor(lonToX(lonW, z)), x1 = Math.floor(lonToX(lonE, z));
  const y0 = Math.floor(latToY(latN, z)), y1 = Math.floor(latToY(latS, z));
  const tiles = new Map(), jobs = [];
  let failed = 0;
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    jobs.push(async () => {
      try { tiles.set(`${tx},${ty}`, decodeElevation(await loadImage(urls().elev(z, tx, ty)))); } catch (e) { failed++; throw e; }
    });
  }
  await pool(jobs, 8, (d, all) => onProgress && onProgress(d / all));
  if (failed === jobs.length) throw new Error('A domborzati adatok nem tölthetők le (nincs internet?)');
  const sample = (px, py) => {                      // global pixel coordinates at zoom z
    const tx = Math.floor(px / 256), ty = Math.floor(py / 256), t = tiles.get(`${tx},${ty}`);
    if (!t) return 0;
    const lx = clamp(Math.floor(px - tx * 256), 0, 255), ly = clamp(Math.floor(py - ty * 256), 0, 255);
    return t[ly * 256 + lx];
  };
  const bilinear = (px, py) => {
    const ix = Math.floor(px - 0.5), iy = Math.floor(py - 0.5), fx = px - 0.5 - ix, fy = py - 0.5 - iy;
    const a = sample(ix, iy), b = sample(ix + 1, iy), c = sample(ix, iy + 1), d = sample(ix + 1, iy + 1);
    return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
  };
  const grid = new Float32Array(n * n);
  for (let j = 0; j < n; j++) {
    const y = -half + j * cell;
    for (let i = 0; i < n; i++) {
      const [lat, lon] = frame.toGeo(-half + i * cell, y);
      grid[j * n + i] = bilinear(lonToX(lon, z) * 256, latToY(lat, z) * 256);
    }
  }
  return { grid, zoom: z, metresPerPixel: mpp(frame.lat0, z) };
}

// In some seas the tiles have no sea bed: the water is exactly 0 m.  Give it one that falls away from the shore (12 m
// per km, to 80 m), so the carrier and the ships find their deep water and the sea is drawn as sea.
function deepen(grid, n, cell) {
  let flat = 0;
  for (let i = 0; i < grid.length; i += 7) if (Math.abs(grid[i]) < 0.02) flat++;
  if (flat < grid.length / 7 * 0.004) return;
  const D = new Float32Array(grid.length), big = 1e6, dg = cell * 1.4142;
  for (let i = 0; i < grid.length; i++) D[i] = grid[i] > 0.4 ? 0 : big;                      // the distance to the nearest land (two sweeps)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i; let d = D[k]; if (!d) continue;
    if (i) d = Math.min(d, D[k - 1] + cell); if (j) { d = Math.min(d, D[k - n] + cell); if (i) d = Math.min(d, D[k - n - 1] + dg); if (i < n - 1) d = Math.min(d, D[k - n + 1] + dg); }
    D[k] = d;
  }
  for (let j = n - 1; j >= 0; j--) for (let i = n - 1; i >= 0; i--) {
    const k = j * n + i; let d = D[k]; if (!d) continue;
    if (i < n - 1) d = Math.min(d, D[k + 1] + cell); if (j < n - 1) { d = Math.min(d, D[k + n] + cell); if (i < n - 1) d = Math.min(d, D[k + n + 1] + dg); if (i) d = Math.min(d, D[k + n - 1] + dg); }
    D[k] = d;
  }
  for (let i = 0; i < grid.length; i++) if (Math.abs(grid[i]) < 0.02) grid[i] = -Math.min(80, 1.5 + D[i] * 0.012);
}

// --------------------------------------------------------------------- the air base and the carrier
const at = (g, n, cell, half, x, y) => {
  const gx = clamp((x + half) / cell, 0, n - 1.001), gy = clamp((y + half) / cell, 0, n - 1.001);
  const i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j, k = j * n + i;
  return (g[k] + (g[k + 1] - g[k]) * fx) * (1 - fy) + (g[k + n] + (g[k + n + 1] - g[k + n]) * fx) * fy;
};
// the base's footprint (runway N-S at x, taxiway and apron to the east): x -120 .. +620, y -1650 .. +1650
const FOOT = [-120, 620, -1650, 1650];

// near: [x, y] of a real airfield to use; city: { x, y, r } to stay out of (landmarks.js)
function placeAirfield(grid, n, cell, half, near = null, city = null) {
  let best = null;
  for (let cy = -24000; cy <= 24000; cy += 1000) for (let cx = -24000; cx <= 24000; cx += 1000) {
    if ((near && Math.hypot(cx - near[0], cy - near[1]) > 3500) || (city && Math.hypot(cx - city.x, cy - city.y) < city.r)) continue;
    let lo = 1e9, hi = -1e9, sum = 0, sum2 = 0, k = 0;
    for (let sy = 0; sy <= 8; sy++) for (let sx = 0; sx <= 4; sx++) {
      const h = at(grid, n, cell, half, cx + FOOT[0] + (FOOT[1] - FOOT[0]) * sx / 4, cy + FOOT[2] + (FOOT[3] - FOOT[2]) * sy / 8);
      lo = Math.min(lo, h); hi = Math.max(hi, h); sum += h; sum2 += h * h; k++;
    }
    if (lo < 3) continue;                                   // not in the sea (or a lake shore at sea level)
    const mean = sum / k, sd = Math.sqrt(Math.max(0, sum2 / k - mean * mean));
    const cost = (hi - lo) + 2 * sd + Math.hypot(cx, cy) * 0.0015 + Math.max(0, mean - 2500) * 0.02;
    if (!best || cost < best.cost) best = { x: cx, y: cy, elevation: Math.round(mean * 10) / 10, cost };
  }
  return best || { x: 0, y: 0, elevation: 6, island: true };   // all sea: an artificial island in the middle
}

// level the ground under the base, blending into the land around it over `blend` metres
function levelBase(grid, n, cell, half, a, blend = 700, F = FOOT) {
  for (let j = 0; j < n; j++) {
    const y = -half + j * cell - a.y;
    const dy = Math.max(0, F[2] - y, y - F[3]);
    if (dy > blend) continue;
    for (let i = 0; i < n; i++) {
      const x = -half + i * cell - a.x;
      const dx = Math.max(0, F[0] - x, x - F[1]);
      const d = Math.hypot(dx, dy);
      if (d > blend) continue;
      const t = d / blend, w = 1 - t * t * (3 - 2 * t), k = j * n + i;
      grid[k] = grid[k] + (a.elevation - grid[k]) * w;
    }
  }
}

function placeCarrier(grid, n, cell, half, a) {
  let best = null;
  for (let r = 9000; r <= 42000; r += 3000) {
    for (let k = 0; k < 24; k++) {
      const ang = k / 24 * Math.PI * 2, x = a.x + Math.sin(ang) * r, y = a.y + Math.cos(ang) * r;
      if (Math.abs(x) > half - 6000 || Math.abs(y) > half - 6000) continue;
      let deep = true;
      for (let q = 0; q < 9 && deep; q++) {
        const qa = q / 9 * Math.PI * 2;
        if (at(grid, n, cell, half, x + Math.sin(qa) * 2500, y + Math.cos(qa) * 2500) > -12) deep = false;
      }
      if (deep && at(grid, n, cell, half, x, y) < -12) { best = { x, y }; break; }
    }
    if (best) break;
  }
  return best;
}

// --------------------------------------------------------------------- the ground's colour
// painted from height and slope (landpaint.js) under the pictures, only where one could not be loaded
// pads: airfields [x, y, x0, x1, y0, y1] in metres, mown grass round them instead of crops
function paintUnder(ctx, W, pads, ...land) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), half = land[3]; c.width = c.height = W; paintLand(g, W, ...land);
  const k = W / (2 * half); g.filter = `blur(${(110 * k).toFixed(1)}px)`; g.fillStyle = 'rgb(74,84,50)';
  for (const [x, y, a, b, e, f] of pads) g.fillRect((x + a - 90 + half) * k, (half - y - f - 90) * k, (b - a + 180) * k, (f - e + 180) * k);
  g.filter = 'none';
  ctx.globalCompositeOperation = 'destination-over'; ctx.drawImage(c, 0, 0); ctx.globalCompositeOperation = 'source-over'; c.width = c.height = 1;
}

async function paintImagery(ctx, W, frame, size, onProgress) {
  const half = size / 2;
  const z = clamp(Math.round(Math.log2(2 * Math.PI * R * Math.cos(frame.lat0 * Math.PI / 180) / (256 * size / W))), 3, 17);
  const [latS, lonW] = frame.toGeo(-half, -half), [latN, lonE] = frame.toGeo(half, half);
  const x0 = Math.floor(lonToX(lonW, z)), x1 = Math.floor(lonToX(lonE, z));
  const y0 = Math.floor(latToY(latN, z)), y1 = Math.floor(latToY(latS, z));
  const toPx = (lat, lon) => { const [x, y] = frame.toLocal(lat, lon); return [(x + half) / size * W, (half - y) / size * W]; };
  const jobs = [];
  let ok = 0;
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    jobs.push(async () => {
      const img = await loadImage(urls().imagery(z, tx, ty));
      const [ax, ay] = toPx(yToLat(ty, z), xToLon(tx, z)), [bx, by] = toPx(yToLat(ty + 1, z), xToLon(tx + 1, z));
      ctx.drawImage(img, ax, ay, bx - ax + 0.6, by - ay + 0.6);   // a hair larger: no seams between tiles
      ok++;
    });
  }
  await pool(jobs, 12, (d, all) => onProgress && onProgress(d / all));
  return { ok, all: jobs.length, zoom: z };
}

// --------------------------------------------------------------------- everything together
// -> { data: terrain data (like terrain.json, heights as a Float32Array), canvas: the ground texture, info }
export async function buildWorld({ lat, lon, name, site = null, size = 102400, res = 1024, texSize = 4096, onProgress = () => {} }) {
  const frame = geoFrame(lat, lon), half = size / 2, n = res + 1, cell = size / res;
  onProgress('Domborzat letöltése…', 0);
  const { grid } = await elevationGrid(frame, size, res, (f) => onProgress('Domborzat letöltése…', f * 0.4));
  deepen(grid, n, cell); carveRivers(grid, n, cell, half, frame, lat, lon);
  const town = cityNear(lat, lon), tl = town && frame.toLocal(town.lat, town.lon), real = town && town.base && !site && frame.toLocal(...town.base), field = placeAirfield(grid, n, cell, half, real && Math.max(Math.abs(real[0]), Math.abs(real[1])) < 23000 ? real : null, town ? { x: tl[0], y: tl[1], r: town.r } : null);
  levelBase(grid, n, cell, half, field);
  const carrier = placeCarrier(grid, n, cell, half, field);
  // a strike's target area (sites.js): on the right kind of ground on the enemy's side; an airfield or a plant gets a
  // levelled pad - an island is raised for it when there is nothing but sea
  let spot = null;
  if (site) {
    const surf = SURFACE[site.kind], pad = PAD[site.kind];
    const from = site.navy && carrier ? carrier : field;
    spot = pickSite((x, y) => at(grid, n, cell, half, x, y), half, from, site.bearing || 0, site.kind);
    if (!spot && surf !== 'sea') spot = { x: clamp(field.x + Math.sin(site.bearing || 0) * 26000, 9000 - half, half - 9000), y: clamp(field.y + Math.cos(site.bearing || 0) * 26000, 9000 - half, half - 9000), island: true };
    if (spot) {
      spot.kind = site.kind; spot.yaw = 0;
      if (pad || spot.island) {
        const q = pad || [-1500, 1500, -1500, 1500]; let sum = 0, k = 0;
        for (let i = 0; i <= 8; i++) for (let j = 0; j <= 4; j++) { sum += at(grid, n, cell, half, spot.x + q[0] + (q[1] - q[0]) * j / 4, spot.y + q[2] + (q[3] - q[2]) * i / 8); k++; }
        spot.elevation = spot.island ? 7 : Math.max(4, sum / k);
        levelBase(grid, n, cell, half, spot, spot.island ? 420 : 700, q);
      }
    }
  }
  onProgress('Műholdképek letöltése…', 0.42);
  await new Promise((r) => setTimeout(r, 0));
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = texSize;
  const ctx = canvas.getContext('2d');
  onProgress('Műholdképek letöltése…', 0.5);
  const sat = await paintImagery(ctx, texSize, frame, size, (f) => onProgress('Műholdképek letöltése…', 0.5 + f * 0.44));
  if (sat.ok < sat.all) { onProgress('A táj kifestése…', 0.95); await new Promise((r) => setTimeout(r, 0)); paintUnder(ctx, texSize, [[field.x, field.y, ...FOOT], ...(spot && PAD[spot.kind] ? [[spot.x, spot.y, ...PAD[spot.kind]]] : [])], grid, n, cell, half, lat, lon); }
  if (!sat.ok) paintCity(ctx, texSize, half, frame, lat, lon);          // (no picture at all: the town and its river are drawn)
  let max = -1e9;
  for (let i = 0; i < grid.length; i++) if (grid[i] > max) max = grid[i];
  // the land around it up to the horizon (only to look at): 330 km, 1.5 km cells, a small texture
  onProgress('A látóhatár tája…', 0.985);
  let far = null;
  try {
    const FS = 330000, FR = 220, fh = FS / 2, fn = FR + 1, fc = FS / FR;
    const fg = await elevationGrid(frame, FS, FR);
    const fcan = document.createElement('canvas');
    fcan.width = fcan.height = 1024;
    const fctx = fcan.getContext('2d');
    const fs = await paintImagery(fctx, 1024, frame, FS).catch(() => null);
    if (!fs || fs.ok < fs.all) paintUnder(fctx, 1024, [], fg.grid, fn, fc, fh, lat, lon);
    far = { size: FS, res: FR, grid: fg.grid, canvas: fcan, inner: half };
  } catch (e) { far = null; }
  onProgress('Kész', 1);
  return {
    data: { size, res, grid, airfield: { x: field.x, y: field.y, elevation: field.elevation } },
    canvas,
    info: { name, lat, lon, carrier, site: spot, imagery: sat.ok / Math.max(1, sat.all), maxHeight: max, frame },
    far,
  };
}
