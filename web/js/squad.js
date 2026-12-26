// The common squadron of a room (coopwar.js): everybody's missions, victories and rank by name, and the report of a mission.
import { RANKS } from './roster.js';

export const clean = (t, n = 60) => String(t ?? '').replace(/[<>&"]/g, '').slice(0, n);
const LADDER = [0, 2, 5, 9, 14, 21, 30];          // points for a rank in the common squadron: missions + two for a victory + a third for a target
export const squadPoints = (p) => (p.m || 0) + (p.k || 0) * 2 + (p.g || 0) / 3;
export const squadRank = (p) => { let i = 0; while (i < LADDER.length - 1 && squadPoints(p) >= LADDER[i + 1]) i++; return i; };
// the table of the common squadron (s.squad: name -> { m missions, w won, k victories, g ground targets, d lost jets })
export function squadHtml(s, now = null) {
  const L = Object.entries((s && s.squad) || {}).map(([n, p]) => ({ n, ...p })).sort((a, b) => squadPoints(b) - squadPoints(a)); if (!L.length) return '<p>Még nem repültetek együtt. Az első közös küldetés után itt lesz mindenki, ranggal és győzelmekkel.</p>';
  return `<div class="sq-table"><div class="h"><span>pilóta</span><b>küldetés</b><b>légi győzelem</b><b>földi cél</b><b>veszteség</b></div>${L.map((p, i) => `<div class="${now && now.includes(p.n) ? 'on' : ''}"><span>${['🥇', '🥈', '🥉'][i] || ''} <em>${RANKS[squadRank(p)]}</em> ${clean(p.n, 20)}</span><b>${p.m || 0}</b><b>${p.k || 0}</b><b>${p.g || 0}</b><b>${p.d || 0}</b></div>`).join('')}</div>`;
}
// a mission flown together goes into the squadron's book; returns who was promoted
export function squadBook(s, r) {
  if (!s || !Array.isArray(r.rows)) return []; const S = s.squad || (s.squad = {}), up = [];
  for (const x of r.rows) { const n = clean(x.name, 20) || 'Pilóta', p = S[n] || (S[n] = { m: 0, w: 0, k: 0, g: 0, d: 0 }), was = squadRank(p); p.m++; if (r.won) p.w++; p.k += x.k || 0; p.g += x.g || 0; p.d += x.d || 0; const now = squadRank(p); if (now > was) up.push(`${n}: ${RANKS[now]}`); } return up;
}
// who did what on this mission, who was promoted, what it did on the map
export function reportRows(r) {
  return `<div class="sq-table"><div class="h"><span>ezen a küldetésen</span><b>légi győzelem</b><b>földi cél</b><b>veszteség</b></div>${r.rows.map((x) => `<div><span>${x.n}</span><b>${x.k}</b><b>${x.g}</b><b>${x.d}</b></div>`).join('')}</div>${r.up.map((x) => `<p class="cr-award">🎖 ELŐLÉPTETÉS a közös században – ${x}</p>`).join('')}${(r.l || []).length ? `<div class="cr-news"><b>🗺 HATÁSA A TÉRKÉPEN</b>${r.l.map((x) => `<span>${x}</span>`).join('')}</div>` : ''}`;
}
