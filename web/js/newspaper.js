// "Címlapon vagy!": after an outstanding sortie of the war the next morning's paper has you on its front page, with a
// photograph taken of your jet up there (game.js snapPhoto).  Drawn on a canvas, so it can be saved or shared as a picture.
import { FRONT_IN } from './warboard.js';
import { RANKS } from './roster.js';

const W = 1000, H = 1450, INK = '#1d1a16', SOFT = '#4b443a', PAPER = '#e9e1cd', M = 46;
const NUM = ['nulla', 'egy', 'két', 'három', 'négy', 'öt', 'hat', 'hét', 'nyolc', 'kilenc', 'tíz'], num = (n) => NUM[n] || String(n), cap = (t) => t.charAt(0).toUpperCase() + t.slice(1), pick = (L) => L[Math.floor(Math.random() * L.length)];
const QUOTES = ['„Csak a dolgunkat végeztük”', '„A földi személyzeté az érdem, a gép tökéletes volt”', '„Láttam, hogy jönnek, és nem hagytam”', '„Egy pillanatra sem voltam egyedül, a kísérőm végig ott volt”', '„Majd ha vége lesz, akkor ünneplünk”', '„Kávét kérek, aztán megyünk vissza”'];

// the words for a sortie: c = { type, raid, front, unit, r, op, name, rank, callsign, jet }
export function story(c) {
  const r = c.r, k = r.kills || 0, who = `${c.name} ${RANKS[c.rank || 0]}`, last = c.name.split(' ')[0], where = c.front === 'hungary' && c.type === 'air' ? 'Budapest felett' : FRONT_IN[c.front] || 'a fronton', raid = c.raid || '';
  const T = {
    air: [k >= 2 ? `${cap(num(k))} gépet lőtt le ${last} ${RANKS[c.rank || 0]}` : 'Miénk az ég!', `megtisztította a légteret ${where}`],
    duel: r.duel ? [`Párbajban győzött: ${r.duel.name} a földön!`, `szemtől szemben, gépágyúval győzte le az ellenség hírhedt ászát`] : ['Győzelem a levegőben', 'párbajban győzött'],
    intercept: r.city ? (r.city.hit.length ? [`Állta a sarat ${r.city.name}`, `${r.city.acc} védte a támadó gépektől`] : [`Megmenekült ${r.city.name}!`, `megvédte ${r.city.acc} a támadóktól, a város épen maradt`]) : /geran/.test(raid) ? ['Levadászták a drónrajt!', `megállította a bázisaink felé tartó drónrajt`] : /kh101|cj20/.test(raid) ? ['Egy rakéta sem ért célba', 'robotrepülőket fogott el alacsonyan, nagy sebességgel'] : /il76|y20/.test(raid) ? ['Kudarcba fulladt a légideszant', 'szállítógépeket állított meg, mielőtt az ejtőernyősök kiugorhattak'] : raid === 'hunters' ? ['Megmentették Magicot!', 'megvédte az E–3-as légtérellenőrző gépet a vadászok hullámaitól'] : ['Egy bombázó sem jutott át!', 'bombázókat fogott el, mielőtt elérték volna a célpontjukat'],
    escort: ['Célba értek a bombázóink', 'célba és haza kísérte a bombázóinkat'], cas: ['Visszaverték a rohamot!', `a levegőből mentette meg a harcban álló csapatainkat ${where}`], army: ['Semmivé lett a hadoszlop', `úton kapta el az ellenséges hadoszlopot ${where}`],
    airbase: ['Lángokban a légibázis', `csapást mért az ellenség bázisára${c.unit ? `: ${c.unit}` : ''}`], naval: ['Elsüllyedt a kötelék', 'a nyílt vízen támadta meg az ellenséges hajókat'], sead: ['Elnémultak a rakéták', 'megsemmisítette az ellenséges légvédelmi üteget'], factory: ['Leállt a gyár', `a hátországban bombázta az ellenség gyárát${c.unit ? `: ${c.unit}` : ''}`],
    awacs: ['Megvakították az ellenséget', 'lelőtte az ellenség légtérellenőrző gépét'], scud: [r.bombersThrough ? 'Kiütötték az indítókat' : 'Egyetlen rakéta sem indult el', 'megsemmisítette a ballisztikusrakéta-indítókat, mielőtt lőhettek volna'],
  }[c.type] || ['Győzelem a levegőben', `győzelmet aratott ${where}`];
  const lost = (r.blueLost || []).length, types = {}; for (const x of r.killTypes || []) types[x] = (types[x] || 0) + 1;
  const S = [`${who} („${c.callsign}”) tegnap ${c.jet} géppel szállt fel, és ${T[1]}.`];
  if (k) S.push(`${cap(num(k))} légi győzelmet aratott${Object.keys(types).length ? ` (${Object.entries(types).map(([t, n]) => (n > 1 ? `${n} ${t}` : t)).join(', ')})` : ''}.`);
  if (r.strike && r.destroyed) S.push(`A célterületen ${num(r.destroyed)} célt semmisítettek meg.`); if (r.dronesDown) S.push(`Összesen ${r.dronesDown} támadót lőttek le.`);
  S.push(lost ? `${cap(num(lost))} gépünk nem tért vissza.` : 'A kötelék minden gépe épségben hazatért.'); S.push(`${pick(QUOTES)} – mondta a leszállás után.`);
  S.push(`Ez volt a pilóta ${c.sorties}. bevetése, eddig ${c.kills ? `${num(c.kills)} légi győzelme van` : 'a légi győzelme még várat magára'}.`); if (c.award) S.push(`Kitüntetést is kapott: ${c.award}.`);
  return { head: c.op ? `Sikerült a „${c.op}”!` : T[0], sub: c.op ? `Három küldetés, egy nagy csapás – fordulat ${where}` : `${who} a nap hőse`, text: S.join(' ') };
}

function wrap(g, text, x, y, w, lh, max = 99) { let line = '', n = 0; for (const word of text.split(' ')) { const t = line ? `${line} ${word}` : word; if (g.measureText(t).width > w && line) { g.fillText(line, x, y + n * lh); line = word; if (++n >= max) return n; } else line = t; } if (line) { g.fillText(line, x, y + n * lh); n++; } return n; }
// a headline as large as fits into its width, in at most two lines
function headline(g, text, x, y, w, size, font) {
  for (let s = size; s > 30; s -= 2) { g.font = `700 ${s}px ${font}`; const words = text.split(' '); let lines = [words[0] || '']; for (const q of words.slice(1)) { const t = `${lines[lines.length - 1]} ${q}`; if (g.measureText(t).width > w) lines.push(q); else lines[lines.length - 1] = t; } if (lines.length <= 2 && lines.every((l) => g.measureText(l).width <= w)) { lines.forEach((l, i) => g.fillText(l, x, y + s * 1.02 + i * s * 1.2)); return s * (1.02 + (lines.length - 1) * 1.2) + 16; } }
  return 0;
}
// o: { paper, date, day, head, sub, text, caption, photo (canvas or image), news: [..], weather, face (image) }
export function drawPaper(o) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), SER = 'Georgia, "Times New Roman", serif', DIS = '"Oswald", "Arial Narrow", Impact, sans-serif';
  g.fillStyle = PAPER; g.fillRect(0, 0, W, H); const R = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  for (let i = 0; i < 5200; i++) { g.fillStyle = R() < 0.5 ? 'rgba(90,70,40,.05)' : 'rgba(255,255,255,.09)'; g.fillRect(R() * W, R() * H, 1 + R() * 2, 1 + R() * 2); }
  g.fillStyle = INK; g.textBaseline = 'alphabetic'; g.textAlign = 'center';
  g.font = `400 19px ${SER}`; g.fillStyle = SOFT; g.textAlign = 'left'; g.fillText('HÁBORÚS KÜLÖNKIADÁS', M, 44); g.textAlign = 'right'; g.fillText(`A háború ${o.day}. napja`, W - M, 44); g.textAlign = 'center'; g.fillStyle = INK;
  let s = 96; do { g.font = `700 ${s}px ${SER}`; s -= 2; } while (g.measureText(o.paper).width > W - 2 * M); g.fillText(o.paper, W / 2, 130);
  g.fillRect(M, 150, W - 2 * M, 3); g.fillRect(M, 186, W - 2 * M, 1.5); g.font = `400 20px ${SER}`; g.fillText(o.date, W / 2, 176);
  let y = 199; y += headline(g, o.head.toUpperCase(), W / 2, y, W - 2 * M, 98, DIS); g.font = `italic 400 30px ${SER}`; g.fillStyle = SOFT; g.fillText(o.sub, W / 2, y + 32); g.fillStyle = INK; y += 54;
  // the photograph: almost black and white, a little grain
  const pw = W - 2 * M, ph = 480; g.save(); g.beginPath(); g.rect(M, y, pw, ph); g.clip(); g.fillStyle = '#777'; g.fillRect(M, y, pw, ph);
  if (o.photo) { const iw = o.photo.width || o.photo.naturalWidth, ih = o.photo.height || o.photo.naturalHeight, k = Math.max(pw / iw, ph / ih); try { g.filter = 'grayscale(0.86) contrast(1.12) sepia(0.16)'; } catch (e) { /* no filters */ } g.drawImage(o.photo, M + (pw - iw * k) / 2, y + (ph - ih * k) / 2, iw * k, ih * k); g.filter = 'none'; }
  for (let i = 0; i < 14000; i++) { g.fillStyle = R() < 0.5 ? 'rgba(20,16,10,.09)' : 'rgba(255,250,235,.09)'; g.fillRect(M + R() * pw, y + R() * ph, 1.1, 1.1); }
  g.restore(); g.strokeStyle = INK; g.lineWidth = 1.5; g.strokeRect(M, y, pw, ph); y += ph + 24; g.textAlign = 'left'; g.font = `italic 400 18px ${SER}`; g.fillStyle = SOFT; g.fillText(o.caption, M, y); g.fillStyle = INK; y += 18; g.fillRect(M, y, W - 2 * M, 1.5); y += 34;
  // three columns: the report in two of them, the front's news in the third
  const cw = (W - 2 * M - 2 * 26) / 3, x3 = M + 2 * (cw + 26), lh = 28; g.font = `400 21px ${SER}`; const words = o.text.split(' '), cols = [[], []], full = []; { let line = ''; for (const q of words) { const t = line ? `${line} ${q}` : q; if (g.measureText(t).width > cw && line) { full.push(line); line = q; } else line = t; } if (line) full.push(line); } const half = Math.ceil(full.length / 2); cols[0] = full.slice(0, half); cols[1] = full.slice(half);
  cols.forEach((L, i) => L.forEach((l, k) => g.fillText(l, M + i * (cw + 26), y + k * lh))); g.fillRect(M + cw + 13, y - 20, 1, half * lh + 6); g.fillRect(x3 - 13, y - 20, 1, H - y - 40);
  g.font = `700 25px ${DIS}`; g.fillText('A FRONTOKRÓL', x3, y); let yy = y + 32; g.font = `400 18px ${SER}`; for (const n of (o.news || []).slice(0, 5)) { g.fillText('•', x3, yy); const k = wrap(g, n, x3 + 15, yy, cw - 15, 23, 4); yy += k * 23 + 9; if (yy > H - 60) break; }
  const yb = y + half * lh + 20; if (yb < H - 100) { g.strokeRect(M, yb, 2 * cw + 26, H - yb - 34); if (o.face) { const fh = Math.min(H - yb - 58, 160), fw = fh * 0.82; try { g.filter = 'grayscale(0.9) contrast(1.05)'; } catch (e) { /* - */ } g.drawImage(o.face, M + 12, yb + 12, fw, fh); g.filter = 'none'; g.font = `700 27px ${DIS}`; g.fillText(o.who, M + 26 + fw, yb + 42); g.font = `400 19px ${SER}`; wrap(g, o.about, M + 26 + fw, yb + 72, 2 * cw + 26 - fw - 40, 25, Math.floor((fh - 50) / 25) + 1); } }
  const sh = g.createLinearGradient(0, 0, W, 0); sh.addColorStop(0, 'rgba(60,45,20,.16)'); sh.addColorStop(0.06, 'rgba(60,45,20,0)'); sh.addColorStop(0.94, 'rgba(60,45,20,0)'); sh.addColorStop(1, 'rgba(60,45,20,.16)'); g.fillStyle = sh; g.fillRect(0, 0, W, H); const f = g.createLinearGradient(0, H * 0.5 - 16, 0, H * 0.5 + 16); f.addColorStop(0, 'rgba(60,45,20,0)'); f.addColorStop(0.5, 'rgba(60,45,20,.13)'); f.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = f; g.fillRect(0, H * 0.5 - 16, W, 32);
  return c;
}
export const loadImg = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
// save it, or on a phone hand it to the share sheet
export function savePaper(c, name) {
  c.toBlob(async (b) => {
    if (!b) return; try { const f = new File([b], `${name}.png`, { type: 'image/png' }); if (navigator.canShare && matchMedia('(pointer: coarse)').matches && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: 'Dogfight Plus' }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    const a = document.createElement('a'), u = URL.createObjectURL(b); a.href = u; a.download = `${name}.png`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
  }, 'image/png');
}
