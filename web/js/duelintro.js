// The film before a duel: the ace flies past in his own colours with his name and what he is known for, then you, then the two
// of you head on.  About eight seconds, any key or a touch ends it.
//   new DuelIntro(g, { ace, D, foe }); step(dt) -> false when it is over; end()
import { V, add, sub, mul, norm, clamp } from './util.js';
import { AIRCRAFT } from './specs.js';

const pic = (p) => (window.DOGFIGHT_ASSETS && window.DOGFIGHT_ASSETS[p]) || `assets/${p}`;
const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
const CSS = `body.duel-film #hud, body.duel-film #tutorial, body.duel-film #radio-log, body.duel-film #frontbar, body.duel-film #touch { visibility: hidden !important; }
#duel-film { position: fixed; inset: 0; z-index: 30; pointer-events: none; font-family: Barlow, sans-serif; color: #f1efe8; }
#duel-film .bar { position: absolute; left: 0; right: 0; height: 11vh; background: #050607; } #duel-film .bar.t { top: 0; } #duel-film .bar.b { bottom: 0; }
#duel-film .who { position: absolute; left: 5vw; bottom: 8vh; display: flex; align-items: flex-end; gap: 20px; opacity: 0; transform: translateX(-46px); transition: opacity .45s, transform .6s cubic-bezier(.2,.8,.2,1); max-width: 88vw; } #duel-film .who.r { left: auto; right: 5vw; flex-direction: row-reverse; text-align: right; transform: translateX(46px); } #duel-film .who.on { opacity: 1; transform: none; }
#duel-film .who img { width: clamp(92px, 15vw, 190px); aspect-ratio: 4/5; object-fit: cover; border-bottom: 4px solid var(--c); box-shadow: 0 10px 34px rgba(0,0,0,.6); }
#duel-film .who small { display: block; font-size: clamp(12px, 1.5vw, 17px); letter-spacing: .12em; text-transform: uppercase; color: var(--c); font-weight: 600; } #duel-film .who h2 { margin: 2px 0 4px; font: 600 clamp(30px, 5.6vw, 72px)/1 Oswald, sans-serif; text-transform: uppercase; text-shadow: 0 3px 18px rgba(0,0,0,.75); } #duel-film .shade { position: absolute; left: 0; right: 0; bottom: 0; height: 52vh; background: linear-gradient(to top, rgba(4,5,7,.92) 24%, rgba(4,5,7,.55) 55%, rgba(4,5,7,0)); } #duel-film .who p { color: #f1efe8; margin: 0 0 6px; font-size: clamp(13px, 1.7vw, 20px); text-shadow: 0 2px 8px rgba(0,0,0,.9); max-width: 46ch; }
#duel-film .vs { position: absolute; left: 0; right: 0; top: 40%; text-align: center; font: 600 clamp(26px, 5vw, 62px)/1.1 Oswald, sans-serif; text-transform: uppercase; opacity: 0; transition: opacity .3s; text-shadow: 0 3px 22px rgba(0,0,0,.85); } #duel-film .vs.on { opacity: 1; } #duel-film .vs i { font-style: normal; color: var(--c); margin: 0 .35em; } #duel-film .vs span { display: block; font: 500 clamp(13px, 1.7vw, 20px)/1.4 Barlow, sans-serif; text-transform: none; letter-spacing: .04em; }
#duel-film .vs span { color: #f1efe8; } #duel-film .skip { position: absolute; right: 18px; top: 3.6vh; font-size: 13px; opacity: .6; }
@media (max-height: 460px) { #duel-film .who { bottom: 5vh; } #duel-film .who img { width: 84px; } }`;

export class DuelIntro {
  constructor(g, o) {
    this.g = g; this.o = o; this.t = 0; this.active = true; this.eye = V(0, 0, 0); this.yaw = this.pitch = 0; this.fov = 40; this.shot = -1; this.was = g.cam.cockpit; this.aim = g.cam.aim.clone(); this.prev = g.cam.walker || null; g.cam.cockpit = false; g.cam.walker = this;
    if (!document.getElementById('duel-film-css')) { const s = document.createElement('style'); s.id = 'duel-film-css'; s.textContent = CSS; document.head.appendChild(s); }
    const D = o.D, A = D.ace, el = this.el = document.createElement('div'), me = AIRCRAFT[g.opts.aircraft] || {}, foe = AIRCRAFT[D.jet] || {}, cs = (g.radio && g.radio.callsign) || 'Te', c = hex(D.color || A.paint.dc || 0xffc35a); el.id = 'duel-film'; el.style.setProperty('--c', c);
    el.innerHTML = `<div class="shade"></div><div class="bar t"></div><div class="bar b"></div><div class="skip">koppints vagy nyomj meg egy gombot: tovább</div>
      <div class="who p1"><img alt="" src="${pic(`war/ace_${D.id}.jpg`)}" onerror="this.remove()"><div><small>${D.pilot}</small><h2>${A.name}</h2><p>${foe.name || foe.short || ''} · ${D.wins} légi győzelem</p><p>${D.move}: ${D.known}</p></div></div>
      <div class="who r p2" style="--c:#7fc4ff"><div><small>A kihívó</small><h2>${String(cs).replace(/[<>&"]/g, '')}</h2><p>${me.name || me.short || ''}</p><p>Gépágyú és hőkövető rakéta. Nincs erősítés.</p></div></div>
      <div class="vs">${A.name}<i>⚔</i>${String(cs).replace(/[<>&"]/g, '')}<span>${D.at[2]} · fegyvert csak az első keresztezés után</span></div>`;
    document.body.appendChild(el); document.body.classList.add('duel-film'); this.stop = () => { if (this.t > 0.6) this.end(); }; for (const k of ['keydown', 'pointerdown']) window.addEventListener(k, this.stop, true);
  }
  look(eye, at, fov) { const d = norm(sub(at, eye)); this.eye = eye; this.yaw = Math.atan2(-d.x, d.y); this.pitch = Math.asin(clamp(d.z, -1, 1)); this.fov = fov; }
  step(dt) {
    if (!this.active) return false; const g = this.g, e = this.o.foe, p = g.player; this.t += dt; g.cam.aim.copy(this.aim); if (g.cam.walker !== this) g.cam.walker = this; if (!e.alive || !p.alive || this.t > 8.4) { this.end(); return false; }
    const n = this.t < 3.6 ? 0 : this.t < 6.2 ? 1 : 2, on = (s, v) => { const q = this.el.querySelector(s); if (q) q.classList.toggle('on', v); }; if (n !== this.shot) { this.shot = n; on('.p1', n === 0); on('.p2', n === 1); on('.vs', n === 2); }
    const T = g.terrain, up = V(0, 0, 1), place = (a, f, r, u) => { const F = norm(V(a.vel.x, a.vel.y, 0), V(0, 1, 0)), R = V(F.y, -F.x, 0); return add(a.pos, add(add(mul(F, f), mul(R, r)), mul(up, u))); };
    if (n === 0) { const k = this.t / 3.6, s = Math.max(0.8, (e.spec.length || 18) / 18); this.look(place(e, (27 - 17 * k) * s, (-13 - 3 * k) * s, (2.2 + 2.6 * k) * s), place(e, 1.5 * s, 0, 0.4), 40 - 5 * k); }
    else if (n === 1) { const k = (this.t - 3.6) / 2.6, s = Math.max(0.8, (p.spec.length || 15) / 18); this.look(place(p, (23 - 9 * k) * s, (15 - 1 * k) * s, (-1.6 + 4.4 * k) * s), place(p, 1, 0, 0.3), 40 - 4 * k); }
    else { const k = (this.t - 6.2) / 2.2; this.look(place(p, -40 + 12 * k, 5 - 3 * k, 9.5 - 2 * k), add(p.pos, mul(norm(sub(e.pos, p.pos)), 900)), 38 + 16 * k); }
    const h = T.height(this.eye.x, this.eye.y) + 4; if (this.eye.z < h) this.eye.z = h; return true;
  }
  end() {
    if (!this.active) return; this.active = false; const g = this.g; for (const k of ['keydown', 'pointerdown']) window.removeEventListener(k, this.stop, true); if (g.cam.walker === this) g.cam.walker = this.prev && this.prev.active ? this.prev : null; g.cam.cockpit = this.was; g.cam.aim.copy(this.aim); this.el.remove(); document.body.classList.remove('duel-film'); if (this.o.onEnd) this.o.onEnd();
  }
}
