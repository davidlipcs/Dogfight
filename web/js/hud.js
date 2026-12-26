// HUD drawn on a 2D canvas over the WebGL view (port of dogfight/ui/hud.py + scopes.py).
import { THREE, V, add, sub, mul, dot, len, norm, clamp, DEG, toLocal, xform, angleBetween, headingDeg } from './util.js';
import { IR, ARH } from './specs.js';
import { STT, ACM, OFF, SEARCH, gunLead, launchZone, timeToImpact, flyoutTime, rcs, radarRange } from './weapons.js';
import { impactPoint, roundOf, guidedReach } from './ground.js';
import { isBomberModel, topView } from './bombers.js';
import { layoutOf } from './damage.js';

const GREEN = 'rgba(107,255,133,0.95)', DIM = 'rgba(107,255,133,0.5)', AMBER = '#ffc840', RED = '#ff4d40',
  WHITE = 'rgba(245,245,245,0.95)', ENEMY = 'rgba(255,84,72,0.95)', CYAN = 'rgba(115,217,255,0.95)';
const MONO = '"JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
const LEVEL_COLOR = { good: GREEN, warn: AMBER, bad: RED, info: WHITE };

// where the hit camera's picture sits (CSS px): on the right, above the radar scope (under it on a touch screen)
export function pipRect(w, h, touch) {
  const u = Math.min(w, h) / 900, pw = Math.round(300 * u), ph = Math.round(176 * u);
  const x = Math.round(w - 24 * u - pw), y = Math.round(touch ? 409 * u : h - 258 * u - ph);
  return { x, y, w: pw, h: ph };
}
// the player's own jet seen from above, in a 2 x 2 box (nose up): the outline of each damage part
const DIAG = {
  nose: [[0, -1], [0.1, -0.78], [0.15, -0.5], [-0.15, -0.5], [-0.1, -0.78]],
  fuel: [[-0.15, -0.5], [0.15, -0.5], [0.16, 0.3], [-0.16, 0.3]],
  engine: [[-0.16, 0.3], [0.16, 0.3], [0.13, 0.86], [-0.13, 0.86]],
  engineL: [[-0.16, 0.3], [0, 0.3], [0, 0.86], [-0.13, 0.86]],
  engineR: [[0, 0.3], [0.16, 0.3], [0.13, 0.86], [0, 0.86]],
  wingL: [[-0.16, -0.22], [-0.96, 0.28], [-0.96, 0.42], [-0.16, 0.3]],
  wingR: [[0.16, -0.22], [0.96, 0.28], [0.96, 0.42], [0.16, 0.3]],
  stabL: [[-0.15, 0.56], [-0.5, 0.8], [-0.5, 0.9], [-0.14, 0.84]],
  stabR: [[0.15, 0.56], [0.5, 0.8], [0.5, 0.9], [0.14, 0.84]],
};
const DIAG_MID = { nose: [0, -0.66], fuel: [0, -0.1], engine: [0, 0.58], engineL: [-0.08, 0.58], engineR: [0.08, 0.58],
  wingL: [-0.58, 0.18], wingR: [0.58, 0.18], stabL: [-0.34, 0.78], stabR: [0.34, 0.78], fin: [0, 0.74], pilot: [0, -0.46] };

export class HUD {
  constructor(canvas) {
    this.canvas = canvas; this.g = canvas.getContext('2d');
    this.messages = []; this.killfeed = []; this.markers = true; this.hitmarker = 0; this.time = 0; this.dlz = null; this.dlzTimer = 0;
    this.popups = []; this.damage = 0; this.flash = 0; this.medal = null; this.dmgPulse = {};
  }
  // score popup under the centre ("+150 ÁGYÚ"), rises and fades
  popup(text, color = GREEN) { this.popups.push({ text, color, t: 1.8 }); this.popups = this.popups.slice(-4); }
  showMedal(a, head = '★ ÚJ KITÜNTETÉS') { this.medal = { a, head, t: 4.5 }; }
  // a kill: big text in the upper middle that pops in and fades (n: how many in a row, the colour warms up)
  splash(text, sub, n = 1) { this.big = { text, sub, n, t: 0 }; }
  message(text, level = 'info', duration = 2.5, key = null) {
    key = key || text;
    const m = this.messages.find((x) => x.key === key);
    if (m) { m.text = text; m.color = LEVEL_COLOR[level] || WHITE; m.t = duration; return; }
    this.messages.push({ text, color: LEVEL_COLOR[level] || WHITE, t: duration, key });
    this.messages = this.messages.slice(-4);
  }
  handleEvent(kind, d, player) {
    if (kind === 'message' && d.to === player) this.message(d.text, d.level || 'info', d.time || (d.key ? 3.5 : 2.5), d.key || null);
    else if (kind === 'kill') {
      const text = d.killer && d.killer !== d.victim ? `${d.killer.name} → ${d.victim.name}  [${d.weapon}]` : `${d.victim.name} lezuhant`;
      this.killfeed.push({ text, color: d.killer === player ? GREEN : d.victim === player ? RED : WHITE, t: 7 });
      this.killfeed = this.killfeed.slice(-5);
      if (d.killer === player && d.victim !== player) this.message('CÉLPONT MEGSEMMISÍTVE', 'good', 3);
    } else if (kind === 'hit' && d.shooter === player && d.target !== player) this.hitmarker = 0.25;
    else if (kind === 'hit' && d.target === player) this.damage = Math.min(0.8, this.damage + 0.45);
    else if (kind === 'pitbull' && d.missile.shooter === player) this.message('PITBULL - AIM-120 aktív', 'good');
    else if (kind === 'crit' && d.target === player) this.dmgPulse[d.part] = 1;
  }

  // screen projection: returns [x, y] in px or null if behind the camera
  project(cam, p) {
    const v = new THREE.Vector3(p.x, p.y, p.z).applyMatrix4(cam.matrixWorldInverse);
    if (v.z > -1) return null;
    v.applyMatrix4(cam.projectionMatrix);
    return [(v.x + 1) / 2 * this.w, (1 - v.y) / 2 * this.h];
  }

  // ------------------------------------------------------------ primitives
  line(x1, y1, x2, y2, c) { const g = this.g; g.strokeStyle = c; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
  circle(x, y, r, c, a0 = 0, a1 = Math.PI * 2) { const g = this.g; g.strokeStyle = c; g.beginPath(); g.arc(x, y, r, a0, a1); g.stroke(); }
  rect(x, y, hw, hh, c) { this.g.strokeStyle = c; this.g.strokeRect(x - hw, y - hh, 2 * hw, 2 * hh); }
  poly(pts, c, closed = true) {
    const g = this.g; g.strokeStyle = c; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
    for (const p of pts.slice(1)) g.lineTo(p[0], p[1]);
    if (closed) g.closePath();
    g.stroke();
  }
  brackets(x, y, r, c) {
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) this.poly([[x + sx * r, y + sy * r * 0.6], [x + sx * r, y + sy * r], [x + sx * r * 0.6, y + sy * r]], c, false);
  }
  text(t, x, y, c, size = 13, align = 'left', font = MONO) {
    const g = this.g; g.font = `${size}px ${font}`; g.textAlign = align; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillText(t, x + 1, y + 1);
    g.fillStyle = c; g.fillText(t, x, y);
  }

  update(dt, player, world, cam, camCtl, game) {
    this.player = player;
    const cv = this.canvas, dpr = window.devicePixelRatio || 1;
    const w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const g = this.g;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    this.w = w; this.h = h; this.u = Math.min(w, h) / 900;       // scale unit
    g.lineWidth = Math.max(1.2, 1.6 * this.u);
    this.time += dt; this.dt = dt; this.hitmarker = Math.max(0, this.hitmarker - dt);
    for (const l of [this.messages, this.killfeed, this.popups]) for (const m of l) m.t -= dt;
    this.messages = this.messages.filter((m) => m.t > 0); this.killfeed = this.killfeed.filter((m) => m.t > 0);
    this.popups = this.popups.filter((m) => m.t > 0);
    this.gEffects(player, dt);
    this.damageFlash(dt);
    this.blastFlash(dt);
    this.podOn = !!(game.pod && game.pod.on && player && player.alive && !camCtl.follow);
    if (game.walking) {                                   // on foot: no flight symbols, just the messages
      let my = this.h / 2 - 130 * this.u;
      for (const m of this.messages) { this.text(m.text, this.w / 2, my, m.color, 16 * this.u + 3, 'center'); my += 22 * this.u + 4; }
      if (!game.cinema) this.circle(this.w / 2, this.h / 2, 2 * this.u, 'rgba(255,255,255,0.7)');
      return;
    }
    if (player && player.alive && camCtl.cockpit && camCtl.panelLook) {
      // looking down at the displays: only the warnings and messages stay over them
      this.cockpit = true;
      this.warnings(player, world);
    } else if (this.podOn) {
      // the targeting camera: its own cross and marks, the scopes and the warnings stay
      this.cockpit = false; this.groundMarks(player, world, cam); game.pod.draw(this, cam);
      this.radarScope(player); this.rwrScope(player); this.warnings(player, world); this.missileList(player, world); this.damageDiagram(player, dt);
    } else if (player && player.alive && game.air) {
      // the air race (airrace.js): the gates, the others and the clock, none of the weapons
      if (!camCtl.follow) this.flightSymbols(player, cam, camCtl);
      if (game.raceTarget) this.raceMark(player, cam, game.raceTarget, game.raceLabel);
      game.air.board(this, player, cam); this.drawMessages(this.h * 0.68, this.h * 0.68 + 60 * this.u);
    } else if (player && player.alive) {
      this.incomingMissiles(player, cam);
      if (!camCtl.follow) this.flightSymbols(player, cam, camCtl);
      this.targets(player, world, cam);
      this.navMarks(player, cam);
      this.groundMarks(player, world, cam);
      if (game.raceTarget) this.raceMark(player, cam, game.raceTarget, game.raceLabel);
      if (game.guide) this.guideMark(player, cam, game.guide);
      this.weaponSymbols(player, world, cam, dt);
      if (!camCtl.follow) this.panels(player, world);
      this.radarScope(player);
      this.rwrScope(player);
      this.warnings(player, world);
      this.missileList(player, world);
      this.damageDiagram(player, dt);
    }
    if (game.hitCam) this.hitCamBox(game.hitCam);
    this.overlay(game);
    this.extras(game, camCtl);
  }
  // the carrier's optical landing system: the amber ball against the green datum lights (above = high,
  // below = low), the line-up error and the distance to the wires
  meatballBox(m) {
    const u = this.u, g = this.g, cx = this.w - 70 * u, cy = this.h / 2 - 40 * u, hh = 70 * u;
    g.fillStyle = 'rgba(4,10,14,0.55)'; g.fillRect(cx - 34 * u, cy - hh - 26 * u, 68 * u, 2 * hh + 70 * u);
    this.line(cx - 28 * u, cy, cx - 10 * u, cy, GREEN); this.line(cx + 10 * u, cy, cx + 28 * u, cy, GREEN);
    this.rect(cx, cy, 6 * u, hh, DIM);
    const k = clamp(m.high / 12, -1, 1), by = cy - k * hh, col = Math.abs(k) < 0.25 ? AMBER : Math.abs(k) < 0.7 ? AMBER : RED;
    g.fillStyle = k < -0.7 ? RED : col; g.beginPath(); g.arc(cx, by, 7 * u, 0, Math.PI * 2); g.fill();
    this.text('MEATBALL', cx, cy - hh - 14 * u, CYAN, 10 * u + 2, 'center');
    const lu = Math.abs(m.off) < 8 ? ['VONALBAN', GREEN] : m.off > 0 ? ['◀ BALRA', AMBER] : ['JOBBRA ▶', AMBER];
    this.text(lu[0], cx, cy + hh + 14 * u, lu[1], 10 * u + 2, 'center');
    this.text(k > 0.25 ? 'MAGAS' : k < -0.25 ? 'ALACSONY' : 'JÓ', cx, cy + hh + 28 * u, k < -0.7 ? RED : WHITE, 10 * u + 2, 'center');
    this.text(`${Math.round(m.dist)} m`, cx, cy + hh + 42 * u, DIM, 10 * u + 2, 'center');
  }
  // a long line broken at its dots so that it fits
  lines(t, x, y) { const g = this.g, s = 15 * this.u + 3; g.font = `${s}px ${MONO}`; let row = ''; for (const k of t.split(' · ')) { const n = row ? `${row} · ${k}` : k; if (row && g.measureText(n).width > this.w * 0.62) { this.text(row, x, y, WHITE, s, 'center'); y += s * 1.5; row = k; } else row = n; } this.text(row, x, y, WHITE, s, 'center'); }
  // ring race: the next ring - a ring marker with the distance, or an arrow at the edge
  raceMark(ac, cam, c, label = null) {
    const u = this.u, p = this.project(cam, c), d = len(sub(c, ac.pos));
    if (!p) { this.edgeArrow(cam, c, AMBER); return; }
    this.circle(p[0], p[1], 16 * u, AMBER); this.circle(p[0], p[1], 3 * u, AMBER);
    this.text(`${label || 'GYŰRŰ'} ${(d / 1000).toFixed(1)} km`, p[0], p[1] - 26 * u, AMBER, 12 * u + 2, 'center');
  }
  // a point to fly to (green diamond, its name and distance; an arrow at the edge when behind)
  guideMark(ac, cam, gd) {
    const u = this.u, p = this.project(cam, gd.c), d = len(sub(gd.c, ac.pos)), k = 13 * u;
    if (!p) { this.edgeArrow(cam, gd.c, GREEN); return; }
    this.poly([[p[0], p[1] - k], [p[0] + k, p[1]], [p[0], p[1] + k], [p[0] - k, p[1]]], GREEN);
    this.circle(p[0], p[1], 3 * u, GREEN);
    this.text(`${gd.label || 'CÉL'} ${(d / 1000).toFixed(1)} km`, p[0], p[1] - 24 * u, GREEN, 12 * u + 2, 'center');
  }
  // red flash at the screen edges when the player is hit
  damageFlash(dt) {
    if (this.damage <= 0.01) { this.damage = 0; return; }
    const g = this.g, w = this.w, h = this.h, R = Math.hypot(w, h) / 2;
    const grd = g.createRadialGradient(w / 2, h / 2, R * 0.45, w / 2, h / 2, R);
    grd.addColorStop(0, 'rgba(255,30,20,0)'); grd.addColorStop(1, `rgba(255,30,20,${this.damage * 0.75})`);
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    this.damage = Math.max(0, this.damage - dt * 1.4);
  }
  // a blast in view: a short warm glare over the screen, brightest in the middle
  blast(k) { this.flash = Math.max(this.flash, k); }
  blastFlash(dt) {
    if (this.flash <= 0.01) { this.flash = 0; return; }
    const g = this.g, w = this.w, h = this.h, R = Math.hypot(w, h) / 2;
    const grd = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, R);
    grd.addColorStop(0, `rgba(255,236,200,${this.flash})`); grd.addColorStop(1, `rgba(255,190,120,${this.flash * 0.35})`);
    g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = grd; g.fillRect(0, 0, w, h); g.restore();
    this.flash = Math.max(0, this.flash - dt * 2.6);
  }
  // added layer: score, game mode line, popups, medal banner, camera label
  extras(game, camCtl) {
    const u = this.u, fs = 12 * u + 3;
    if (game.score !== undefined && !this.tutorial && !game.air) {
      const streak = game.streak > 1 ? `   SOROZAT ${game.streak}` : '';
      const line = `PONT ${game.score}${streak}   KREDIT ${game.credits}   KP ${game.kp ?? 0}`;
      this.text(line, 20 * u, 82 * u, AMBER, fs);
      if (game.lv) {                                       // the pilot level (arcade.js) and its XP bar
        const g = this.g; g.font = `${fs}px ${MONO}`;
        const x = 20 * u + g.measureText(line + '   ').width;
        this.text(`${game.lv.level}. SZINT`, x, 82 * u, CYAN, fs);
        const bx = x + g.measureText(`${game.lv.level}. SZINT `).width, bw = 60 * u;
        g.fillStyle = 'rgba(255,255,255,0.15)'; g.fillRect(bx, 80 * u, bw, 3 * u);
        g.fillStyle = CYAN; g.fillRect(bx, 80 * u, bw * game.lv.frac, 3 * u);
      }
    }
    if (game.bt) {                                         // bullet time (hangar mod): charge bar
      const x = 20 * u, y = 122 * u, w = 120 * u, b = game.bt, on = b.active > 0;
      this.g.strokeStyle = DIM; this.g.strokeRect(x, y - 5 * u, w, 10 * u);
      this.g.fillStyle = on ? AMBER : b.charge >= 1 ? GREEN : DIM;
      this.g.fillRect(x, y - 5 * u, w * (on ? b.active / 4 : b.charge), 10 * u);
      this.text(on ? 'BULLET TIME' : b.charge >= 1 ? 'O = bullet time' : 'bullet time töltődik', x + w + 8 * u, y, on ? AMBER : DIM, 10 * u + 2);
    }
    if (game.modeLine && !game.air) this.text(game.modeLine, 20 * u, 102 * u, WHITE, 11 * u + 2);
    if (game.warp) this.warpLine(game.warp);
    if (game.chal && !this.tutorial) this.challengeBox(game.chal, 20 * u, (game.bt ? 138 : 120) * u);
    let y = game.air ? this.h * 0.36 : this.h / 2 + 70 * u; const px = this.podOn ? this.w / 2 + 400 * u : this.w / 2;
    for (const p of this.popups) {
      const k = Math.min(1, p.t / 0.5), rise = (1.8 - p.t) * 26 * u;
      this.g.globalAlpha = k;
      this.text(p.text, px, y - rise, p.color, (this.podOn ? 15 : 22) * u + 4, 'center', 'Oswald, Impact, sans-serif');
      this.g.globalAlpha = 1;
      y += 30 * u;
    }
    // top-centre stack: camera label (70) → kill splash → medal banner, each pushed below the one above
    const label = camCtl && camCtl.followLabel;
    let stackTop = label ? 88 * u : 40 * u;
    if (this.big) {
      const b = this.big, g = this.g;
      b.t += this.dt || 1 / 60;
      if (b.t > 2.4) this.big = null;
      else {
        const pop = 1 + 0.7 * Math.max(0, 1 - b.t / 0.16), fade = Math.min(1, (2.4 - b.t) / 0.5);
        const col = b.n >= 3 ? '#ff6a3d' : b.n === 2 ? AMBER : GREEN;
        g.save();
        g.globalAlpha = fade;
        const by = stackTop + 24 * u;      // the top band: clear of the warnings (220 over the middle) and the messages
        stackTop = by + 50 * u;
        g.translate(this.w / 2, by);
        g.scale(pop, pop);
        g.shadowColor = 'rgba(0,0,0,0.75)'; g.shadowBlur = 10 * u;
        this.text(b.text, 0, 0, col, 40 * u + 8, 'center', 'Oswald, Impact, sans-serif');
        g.restore();
        g.save(); g.globalAlpha = fade; g.shadowColor = 'rgba(0,0,0,0.75)'; g.shadowBlur = 6 * u;
        if (b.sub) this.text(b.sub, this.w / 2, by + 34 * u, WHITE, 13 * u + 3, 'center');
        g.restore();
      }
    }
    if (this.medal) {
      const m = this.medal; m.t -= this.dt || 1 / 60;
      if (m.t <= 0) this.medal = null;
      else {
        const k = Math.min(1, m.t / 0.6), g = this.g, bw = 360 * u, bh = 64 * u, x = this.w / 2 - bw / 2, top = Math.max(120 * u, stackTop);
        g.globalAlpha = k;
        g.fillStyle = 'rgba(20,27,34,0.88)'; g.fillRect(x, top, bw, bh);
        g.strokeStyle = AMBER; g.lineWidth = 2; g.strokeRect(x, top, bw, bh);
        this.text(m.head, this.w / 2, top + 18 * u, AMBER, 11 * u + 2, 'center');
        this.text(m.a.name, this.w / 2, top + 36 * u, WHITE, 18 * u + 3, 'center', 'Oswald, Impact, sans-serif');
        this.text(m.a.desc, this.w / 2, top + 54 * u, DIM, 10 * u + 2, 'center');
        g.globalAlpha = 1;
      }
    }
    if (game.meatball) this.meatballBox(game.meatball);
    if (label) this.text(label, this.w / 2, 70 * u, CYAN, 15 * u + 3, 'center', 'Oswald, Impact, sans-serif');
  }

  // time compression and the transit autopilot (timewarp.js), top middle: the factor and where the jet goes; when
  // nothing can happen, a quiet hint that the empty leg can be made short
  warpLine(w) {
    const u = this.u, x = this.w / 2, y = 22 * u, touch = this.touchLayout;
    if (w.k > 1 || w.ap) {
      const g = this.g, pulse = 0.75 + 0.25 * Math.sin(this.time * 5);
      const back = w.ap ? (touch ? 'bot = átveszed' : 'egér / WASD = átveszed') : (touch ? '⏩ = valós idő' : '4 = valós idő');
      const t = `▶▶ ×${w.k}   ${w.ap ? `ROBOTPILÓTA → ${w.ap} ${w.km.toFixed(w.km < 10 ? 1 : 0)} km` : 'IDŐGYORSÍTÁS'}   ·   ${back}`;
      g.font = `${13 * u + 3}px Oswald, Impact, sans-serif`;
      const bw = g.measureText(t).width + 28 * u;
      g.fillStyle = 'rgba(20,27,34,0.62)'; g.fillRect(x - bw / 2, y - 12 * u, bw, 24 * u);
      g.globalAlpha = pulse; g.fillStyle = AMBER; g.fillRect(x - bw / 2, y + 10 * u, bw, 2 * u); g.globalAlpha = 1;
      this.text(t, x, y, AMBER, 13 * u + 3, 'center', 'Oswald, Impact, sans-serif');
    } else if (w.hint) {
      const t = touch ? (w.hint === 'both' ? '⏩ IDŐ = gyorsítás  ·  ROBOTPILÓTA = a célig' : '⏩ IDŐ = gyorsítás') : (w.hint === 'both' ? '4 = időgyorsítás  ·  5 = robotpilóta a célig' : '4 = időgyorsítás');
      this.text(t, x, y, 'rgba(115,217,255,0.75)', 11 * u + 2, 'center');
    }
  }
  // the challenge of the match (challenges.js): what to do, how far, a bar of the time left
  challengeBox(c, x, y) {
    const u = this.u, g = this.g, left = Math.ceil(c.left), low = c.left < 20;
    g.font = `${11 * u + 2}px ${MONO}`;
    const w = Math.max(200 * u, g.measureText(c.text).width + 4 * u);
    const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    g.fillStyle = 'rgba(20,27,34,0.62)'; g.fillRect(x - 6 * u, y - 10 * u, w + 12 * u, 34 * u);
    this.text(`KIHÍVÁS${c.n > 1 ? `  ${c.have}/${c.n}` : ''}`, x, y, AMBER, 10 * u + 2);
    this.text(clock, x + w, y, low ? RED : AMBER, 11 * u + 2, 'right');
    this.text(c.text, x, y + 13 * u, WHITE, 11 * u + 2);
    g.fillStyle = 'rgba(255,255,255,0.15)'; g.fillRect(x, y + 20 * u, w, 2.5 * u);
    g.fillStyle = low ? RED : AMBER; g.fillRect(x, y + 20 * u, w * Math.max(0, c.left / c.t), 2.5 * u);
  }

  flightSymbols(ac, cam, camCtl) {
    const u = this.u;
    const aim = this.project(cam, add(camCtl.position, mul(camCtl.aimDirection(), 3000)));
    if (camCtl.stick && !this.touchLayout) this.stickGauge(camCtl.stick);
    else if (aim && !(camCtl.freeLook && !camCtl.cockpit)) this.circle(aim[0], aim[1], 14 * u, WHITE);
    else if (!aim && camCtl.cockpit) this.edgeArrow(cam, add(camCtl.position, mul(camCtl.aimDirection(), 3000)), WHITE);
    const nose = this.project(cam, add(ac.pos, mul(ac.forward, 800)));
    if (nose) {
      const [x, y] = nose, r = 22 * u, gap = 6 * u;
      this.line(x - r, y, x - gap, y, GREEN); this.line(x + gap, y, x + r, y, GREEN);
      this.line(x, y - r, x, y - gap, GREEN); this.line(x, y + gap, x, y + r, GREEN);
      if (this.hitmarker > 0) {
        const k = 20 * u;
        for (const [sx, sy] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) this.line(x + sx * k, y + sy * k, x + sx * k * 0.4, y + sy * k * 0.4, WHITE);
      }
    }
    if (ac.speed > 20) {
      const f = this.project(cam, add(ac.pos, mul(norm(ac.vel), 800)));
      if (f) {
        const [x, y] = f, r = 8 * u;
        this.circle(x, y, r, GREEN);
        this.line(x - 22 * u, y, x - r, y, GREEN); this.line(x + r, y, x + 22 * u, y, GREEN); this.line(x, y - r, x, y - 17 * u, GREEN);
      }
    }
    this.cockpit = camCtl.cockpit;
    if (camCtl.cockpit) this.pitchLadder(ac, cam, camCtl);
  }
  // where the mouse joystick is: box = full deflection, dot = the stick (down = pulled back)
  stickGauge(s) {
    const u = this.u, r = 26 * u, cx = 116 * u, cy = this.h - 270 * u;                 // above the RWR scope
    this.rect(cx, cy, r, r, DIM);
    this.line(cx - r, cy, cx + r, cy, DIM); this.line(cx, cy - r, cx, cy + r, DIM);
    const g = this.g, x = cx + s.x * r, y = cy + s.y * r, dz = 0.07;
    this.rect(cx, cy, r * dz, r * dz, DIM);                                           // neutral band
    const neutral = Math.abs(s.x) < dz && Math.abs(s.y) < dz;
    g.fillStyle = neutral ? GREEN : WHITE; g.beginPath(); g.arc(x, y, 4 * u + 1, 0, Math.PI * 2); g.fill();
    this.text('BOTKORMÁNY', cx, cy + r + 12 * u, DIM, 9 * u + 2, 'center');
  }
  pitchLadder(ac, cam, camCtl) {
    const hdg = Math.atan2(ac.forward.x, ac.forward.y), pitch = Math.asin(clamp(ac.forward.z, -1, 1)) / DEG;
    const dir = (h, e) => V(Math.sin(h) * Math.cos(e), Math.cos(h) * Math.cos(e), Math.sin(e));
    for (let e = -80; e <= 80; e += 10) {
      if (Math.abs(e - pitch) > 16) continue;          // like the real HUD: only near the boresight
      const [inner, outer] = e === 0 ? [1.5, 25] : [2, 9];
      for (const s of [-1, 1]) {
        const a = this.project(cam, add(camCtl.position, mul(dir(hdg + s * inner * DEG, e * DEG), 5000)));
        const b = this.project(cam, add(camCtl.position, mul(dir(hdg + s * outer * DEG, e * DEG), 5000)));
        if (!a || !b) continue;
        this.line(a[0], a[1], b[0], b[1], e >= 0 ? GREEN : DIM);
        if (e !== 0 && s === 1) this.text(String(e), b[0] + 6, b[1], e >= 0 ? GREEN : DIM, 11 * this.u + 2);
      }
    }
  }
  // enemy markers only on the jets somebody on our side sees (spot.js): a solid triangle for your own eyes, a
  // dashed one with R (radar) or K (wingman) for the shared ones; the simulator level shows none
  targets(ac, world, cam) {
    if (!this.markers) return;
    const u = this.u, sp = this.spot, now = world.time, g = this.g;
    const known = (t) => (sp ? sp.known(t, now) : 'eye');
    this.nearestEnemy = world.aircraft.filter((t) => t.alive && t.team !== ac.team && known(t))
      .reduce((b, t) => (!b || len(sub(t.pos, ac.pos)) < len(sub(b.pos, ac.pos)) ? t : b), null);
    for (const t of world.aircraft) {
      if (t !== ac && t.alive && t.team === ac.team) {           // wingman: cyan ring with the distance
        const p = this.project(cam, t.pos), d = len(sub(t.pos, ac.pos));
        if (p && d < 40000) {
          this.circle(p[0], p[1], 9 * u, CYAN);
          this.text(`${t.tag || 'KÍSÉRŐ'} ${t.ghost && d < 10000 ? `${Math.round(d)} m` : (d / 1000).toFixed(1)}`, p[0], p[1] - 18 * u, CYAN, 10 * u + 2, 'center');
        }
        continue;
      }
      if (t === ac || !t.alive || t.team === ac.team || this.simMode) continue;
      const src = known(t);
      if (!src) continue;                                           // hidden: too far, behind a hill or in a cloud
      const d = len(sub(t.pos, ac.pos));
      if (d > 80000) continue;
      const p = this.project(cam, t.pos);
      if (!p) continue;
      // a named ace (aces.js): his name in gold over the mark (and the bounty in free play), locked or not
      if (t.ace || (typeof t.name === 'string' && t.name.startsWith('★'))) {
        const nm = t.ace ? `★ ${t.ace.name.toUpperCase()}` : t.name.split(' (')[0].toUpperCase();
        this.text(`${nm}${t.bounty ? `  ·  VÉRDÍJ ${t.bounty}` : ''}`, p[0], p[1] - 46 * u, AMBER, 12 * u + 3, 'center', 'Oswald, Impact, sans-serif');
      }
      else if (t.raider || (t.spec && t.spec.bomber)) this.text(t.spec.helo ? 'HELIKOPTER' : t.spec.awacs ? 'AWACS' : t.spec.transport ? (t.dropped || t.turned ? 'SZÁLLÍTÓGÉP – hazafelé' : 'SZÁLLÍTÓGÉP') : t.spec.drone ? (t.spec.id === 'geran' ? 'DRÓN' : 'ROBOTREPÜLŐ') : t.dropped || t.turned ? 'BOMBÁZÓ – hazafelé' : 'BOMBÁZÓ → BÁZIS', p[0], p[1] - 46 * u, RED, 11 * u + 3, 'center', 'Oswald, Impact, sans-serif');
      if (t === this.lockTarget(ac, ac.selectedSpec)) continue;      // drawn by the lock box
      const tri = [[p[0] - 8 * u, p[1] - 20 * u], [p[0] + 8 * u, p[1] - 20 * u], [p[0], p[1] - 10 * u]];
      if (src === 'eye') this.poly(tri, ENEMY);
      else { g.setLineDash([4 * u, 3 * u]); this.poly(tri, ENEMY); g.setLineDash([]); }
      this.text(`${(d / 1000).toFixed(1)}${src === 'radar' ? ' R' : src === 'wing' ? ' K' : ''}`, p[0], p[1] - 30 * u, ENEMY, 11 * u + 2, 'center');
      // in radar lock range and not locked yet: tell how
      // (a stealthy F-22 only shows up on radar much closer)
      const lockable = Math.min(ac.spec.radar.lockRange, radarRange(ac.spec.radar.searchRange, rcs(t, ac.pos)));
      if (ac.radar.mode !== STT && t === this.nearestEnemy) {
        if (d < lockable) this.text('T = lock', p[0], p[1] + 2 * u, AMBER, 11 * u + 2, 'center');
        else if (t.spec.rcsFront < 0.01 && d < 40000) this.text(`lopakodó - radar ~${(lockable / 1000).toFixed(0)} km-től`, p[0], p[1] + 2 * u, DIM, 10 * u + 2, 'center');
      }
    }
  }
  // the combat zone (amber) and the home base (cyan): marker with the distance, and an arrow at the screen
  // edge towards the zone while it is behind you
  navMarks(ac, cam) {
    const n = this.nav, u = this.u;
    if (!n) return;
    const dz = Math.hypot(n.zone.x - ac.pos.x, n.zone.y - ac.pos.y), db = Math.hypot(n.base.x - ac.pos.x, n.base.y - ac.pos.y);
    const zl = n.zone.label || 'HARCI ZÓNA';
    const where = db < n.base.r ? ['BIZTONSÁGI ZÓNA (bázis) - itt nem támadnak', CYAN] : dz < n.zone.r ? [zl, ENEMY] : null;
    if (where) this.text(where[0], 20 * u, 62 * u, where[1], 11 * u + 2);
    if (!this.markers) return;
    if (dz > n.zone.r) {
      const pos = V(n.zone.x, n.zone.y, Math.max(ac.pos.z, 3500)), p = this.project(cam, pos);
      if (p) {
        const k = 11 * u;
        this.poly([[p[0], p[1] - k], [p[0] + k, p[1]], [p[0], p[1] + k], [p[0] - k, p[1]]], AMBER);
        const km = (dz - n.zone.r) / 1000;
        this.text(`${zl} ${km.toFixed(km < 10 ? 1 : 0)} km`, p[0], p[1] - 22 * u, AMBER, 12 * u + 2, 'center');
      } else this.edgeArrow(cam, pos, AMBER);
    }
    if (n.carrier) {                                   // the carrier: cyan ship mark with the distance
      const dc = Math.hypot(n.carrier.x - ac.pos.x, n.carrier.y - ac.pos.y);
      const p = dc > 900 ? this.project(cam, V(n.carrier.x, n.carrier.y, 40)) : null;
      if (p) {
        const k = 9 * u;
        this.poly([[p[0] - k, p[1]], [p[0] - k * 0.6, p[1] + k * 0.6], [p[0] + k * 0.6, p[1] + k * 0.6], [p[0] + k, p[1]]], CYAN);
        this.text(`HORDOZÓ ${(dc / 1000).toFixed(dc < 10000 ? 1 : 0)} km`, p[0], p[1] + 20 * u, CYAN, 11 * u + 2, 'center');
      }
    }
    if (db > 3000) {
      const p = this.project(cam, V(n.base.x, n.base.y, 300));
      if (p) {
        const k = 8 * u;
        this.rect(p[0], p[1], k, k, CYAN);
        this.text(`BÁZIS ${(db / 1000).toFixed(0)} km`, p[0], p[1] + 20 * u, CYAN, 11 * u + 2, 'center');
      }
    }
  }
  edgeArrow(cam, pos, c) {
    const v = new THREE.Vector3(pos.x, pos.y, pos.z).applyMatrix4(cam.matrixWorldInverse);
    const ang = Math.atan2(v.x, v.y), r = Math.min(this.w, this.h) * 0.38;
    const x = this.w / 2 + Math.sin(ang) * r, y = this.h / 2 - Math.cos(ang) * r;
    const tip = [x + Math.sin(ang) * 22 * this.u, y - Math.cos(ang) * 22 * this.u];
    const side = [Math.cos(ang) * 12 * this.u, Math.sin(ang) * 12 * this.u];
    this.poly([[x + side[0], y + side[1]], tip, [x - side[0], y - side[1]]], c);
  }
  weaponSymbols(ac, world, cam, dt) {
    const u = this.u, r = ac.radar;
    if (r.mode === STT && r.trackPos) {
      const t = r.locked, p = this.project(cam, r.trackPos), col = r.lostTime === 0 ? GREEN : AMBER;
      if (!p) this.edgeArrow(cam, r.trackPos, col);
      else if (r.lostTime > 0) this.text('MEM', p[0], p[1] + 40 * u, AMBER, 12 * u + 2, 'center');
      if (t && len(sub(t.pos, ac.pos)) < ac.spec.gun.maxLeadRange) {
        const [aim] = gunLead(ac.pos, ac.vel, t.pos, t.vel, ac.spec.gun);
        const d = len(sub(t.pos, ac.pos)), lp = this.project(cam, add(ac.pos, mul(aim, d)));
        if (lp) {
          this.circle(lp[0], lp[1], 20 * u, WHITE); this.circle(lp[0], lp[1], 2.5 * u, WHITE);
          const frac = clamp(d / ac.spec.gun.maxLeadRange, 0, 1);
          this.circle(lp[0], lp[1], 24 * u, WHITE, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - frac));
        }
      }
    } else if (r.pending) {
      const p = this.project(cam, r.pending.pos);
      if (p && Math.floor(this.time * 8) % 2 === 0) this.brackets(p[0], p[1], 24 * u, AMBER);
    } else if (r.mode === ACM) {
      const s = r.spec, pts = [];
      for (const [az, el] of [[-s.acmAz, s.acmElLow], [s.acmAz, s.acmElLow], [s.acmAz, s.acmElHigh], [-s.acmAz, s.acmElHigh]]) {
        const d = xform(ac.quat, V(Math.sin(az * DEG) * Math.cos(el * DEG), Math.cos(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG)));
        pts.push(this.project(cam, add(ac.pos, mul(d, 3000))));
      }
      if (pts.every(Boolean)) this.poly(pts, 'rgba(255,200,64,0.5)');
    }
    if (r.selected && r.mode !== STT && r.selected.alive) {
      const p = this.project(cam, r.selected.pos);
      if (p) this.brackets(p[0], p[1], 20 * u, DIM);
    }
    const sp = ac.selectedSpec;
    this.missilePaths(ac, world, cam);
    if (!sp) return;
    if (sp.ag) { this.dlz = null; if (sp.guided) this.guidedSymbols(ac, sp, world, cam); else this.agSymbols(ac, sp, world, cam); return; }
    if (sp.guidance === IR && ac.irSeeker.axis) {
      const s = ac.irSeeker, p = this.project(cam, add(ac.pos, mul(s.axis, 2000)));
      if (p) {
        if (s.locked) { this.circle(p[0], p[1], 26 * u, GREEN); this.circle(p[0], p[1], 29 * u, GREEN); this.poly([[p[0], p[1] - 7 * u], [p[0] + 7 * u, p[1]], [p[0], p[1] + 7 * u], [p[0] - 7 * u, p[1]]], GREEN); }
        else {
          // search circle as big as the seeker's search cone (wide with the lock assist)
          const fov = (s.acqFov || s.spec.seekerFov) * DEG;
          const rad = Math.max(26 * u, Math.tan(fov) / Math.tan(cam.fov * DEG / 2) * this.h / 2);
          this.circle(p[0], p[1], rad, s.candidate ? (Math.floor(this.time * 10) % 2 ? WHITE : GREEN) : DIM);
        }
      }
    }
    this.dlzBar(ac, sp, dt);
    this.lockBox(ac, sp, cam);
  }

  // Bombs and rockets: the continuously computed impact point (CCIP). The pipper sits where the next one would
  // land; the bomb fall line runs from the flight path marker to it; it turns red with a target under it.
  agSymbols(ac, sp, world, cam) {
    const u = this.u, rocket = sp.ag === 'rocket', blink = Math.floor(this.time * 4) % 2 === 0;
    const vel = rocket ? add(ac.vel, mul(ac.forward, 45)) : sub(ac.vel, mul(ac.fm.up, sp.eject || 3));
    const ip = impactPoint(roundOf(sp), ac.pos, vel, world.terrain, rocket ? 14 : 50);
    const agl = ac.pos.z - world.terrain.height(ac.pos.x, ac.pos.y);
    if (!ip) { this.text(rocket ? 'RAKÉTA: bukj a cél felé' : 'BOMBA: nincs becsapódási pont', this.w / 2, this.h / 2 + 110 * u, AMBER, 13 * u + 2, 'center'); return; }
    const gf = world.ground;
    let nd = 1e9;
    let own = 1e9;                                          // how near your own troops are to where it would land
    if (gf) for (const t of gf.units) if (t.deadAt === null) { const q = Math.hypot(t.pos.x - ip.pos.x, t.pos.y - ip.pos.y) - t.def.r; if (t.team === ac.team) own = Math.min(own, q); else nd = Math.min(nd, q); }
    const onTarget = nd < (rocket ? 7 : 20), col = onTarget ? RED : GREEN;
    const p = this.project(cam, ip.pos), range = Math.hypot(ip.pos.x - ac.pos.x, ip.pos.y - ac.pos.y);
    if (p) {
      const rad = (rocket ? 10 : 15) * u, g = this.g, lw = g.lineWidth;
      g.lineWidth = Math.max(2, 2.5 * u);
      this.circle(p[0], p[1], rad, col);
      g.fillStyle = col; g.fillRect(p[0] - 1.5 * u, p[1] - 1.5 * u, 3 * u, 3 * u);
      if (!rocket) {
        const fpm = this.project(cam, add(ac.pos, mul(norm(ac.vel), 3000)));
        if (fpm && fpm[1] < p[1] - rad) this.dashed(fpm[0], fpm[1], p[0], p[1] - rad, col, 8 * u, 5 * u);
      }
      g.lineWidth = lw;
      this.text(`${(range / 1000).toFixed(1)} km  ${ip.t.toFixed(1)} s`, p[0] + rad + 8 * u, p[1] + 4 * u, col, 11 * u + 2);
      if (own < (rocket ? 18 : 60)) { if (blink) this.text('SAJÁT CSAPAT! NE OLDJ!', p[0], p[1] + rad + 22 * u, CYAN, 15 * u + 4, 'center', 'Oswald, Impact, sans-serif'); }
      else if (onTarget && blink) this.text(rocket ? 'TŰZ!  (Space)' : 'OLDJ!  (Space)', p[0], p[1] + rad + 22 * u, RED, 15 * u + 4, 'center', 'Oswald, Impact, sans-serif');
    } else {
      this.edgeArrow(cam, ip.pos, AMBER);
      this.text(rocket ? 'RAKÉTA: a becsapódás a képen kívül – bukj a cél felé' : 'BOMBA: a becsapódás a képen kívül – bukj rá a célra',
        this.w / 2, this.h / 2 + 110 * u, AMBER, 12 * u + 2, 'center');
    }
    if (!rocket && agl < 200 && ip.t < 4 && blink) this.text('TÚL ALACSONY – a repeszek elérhetnek', this.w / 2, this.h / 2 + 135 * u, AMBER, 13 * u + 2, 'center');
  }
  // Guided bombs and missiles: a diamond on the target they will fly to (the one you look at; T fixes it), how far it
  // is, and whether it is in reach from here
  guidedSymbols(ac, sp, world, cam) {
    const u = this.u, t = ac.agTarget, blink = Math.floor(this.time * 4) % 2 === 0, cx = this.w / 2, cy = this.h / 2 + 110 * u;
    if (!t || t.deadAt !== null) { this.text(`${sp.short}: nézz ${sp.guided === 'radar' ? 'egy radar' : sp.guided === 'ship' ? 'egy hajó' : 'egy földi cél'} felé`, cx, cy, AMBER, 13 * u + 2, 'center'); return; }
    const at = V(t.pos.x, t.pos.y, t.pos.z + t.def.h * 0.5), p = this.project(cam, at), d = Math.hypot(at.x - ac.pos.x, at.y - ac.pos.y), reach = guidedReach(sp, ac.pos.z - t.pos.z, ac.speed), near = sp.ag === 'bomb' ? 1300 : 1600;
    const f = norm(V(ac.vel.x, ac.vel.y, 0)), off = Math.acos(clamp((f.x * (at.x - ac.pos.x) + f.y * (at.y - ac.pos.y)) / Math.max(d, 1), -1, 1)), aimed = off < (sp.ag === 'bomb' ? 35 : 50) * DEG;
    const ok = aimed && d < reach && d > near, col = ok ? RED : GREEN;
    if (p) {
      const s = 15 * u, g = this.g, lw = g.lineWidth; g.lineWidth = Math.max(2, 2.2 * u);
      this.poly([[p[0], p[1] - s], [p[0] + s, p[1]], [p[0], p[1] + s], [p[0] - s, p[1]]], col);
      if (ac.agLock) this.circle(p[0], p[1], s * 1.5, col);
      g.lineWidth = lw;
      this.text(`${(t.name || t.def.name).toUpperCase()}  ${(d / 1000).toFixed(1)} km`, p[0], p[1] - s - 9 * u, col, 11 * u + 2, 'center');
      if (ok && blink) this.text('OLDJ!  (Space)', p[0], p[1] + s + 20 * u, RED, 15 * u + 4, 'center', 'Oswald, Impact, sans-serif');
      else if (!ok) this.text(d <= near ? 'TÚL KÖZEL – menj tovább' : !aimed ? 'fordulj a cél felé' : `még ${((d - reach) / 1000).toFixed(1)} km  (magasabbról messzebbre repül)`, p[0], p[1] + s + 18 * u, AMBER, 11 * u + 2, 'center');
    } else this.edgeArrow(cam, at, AMBER);
  }
  // the ground targets: red squares, the ones that shoot back amber triangles, with what they are when near; your own
  // side's blue
  groundMarks(ac, world, cam) {
    const gf = world.ground;
    if (!gf || !this.markers || this.simMode) return;
    const u = this.u, SHORT = { tank: 'TANK', ifv: 'PÁNCÉLOS', truck: 'TEHER', sam: 'SAM', lsam: 'RAKÉTA', fcr: 'TŰZV. RADAR', aaa: 'LÉGV', radar: 'RADAR', hangar: 'HANGÁR', plant: 'CSARNOK', fuel: 'TARTÁLY', ship: 'HAJÓ', destroyer: 'ROMBOLÓ', flattop: 'HORDOZÓ', bomber: 'BOMBÁZÓ', fighter: 'VADÁSZGÉP' };
    const THREAT = { sam: 1, lsam: 1, fcr: 1, aaa: 1, destroyer: 1 };
    for (const t of gf.units) {
      if (t.deadAt !== null) continue;
      const own = t.team === ac.team, d = len(sub(t.pos, ac.pos));
      if (d > (t.site.scenery ? 4500 : own ? 9000 : t.def.ship ? 26000 : 14000) || (own && t.site.home && d < 5000 && ac.onGround)) continue;
      const p = this.project(cam, V(t.pos.x, t.pos.y, t.pos.z + t.def.h + 2));
      if (!p) continue;
      const threat = !own && THREAT[t.kind], col = own ? CYAN : threat ? AMBER : ENEMY, k = (d < 3000 ? 7 : 4.5) * u;
      if (own) this.circle(p[0], p[1], k * 0.9, col);
      else if (threat) this.poly([[p[0], p[1] - k * 1.2], [p[0] + k, p[1] + k * 0.8], [p[0] - k, p[1] + k * 0.8]], col);
      else this.rect(p[0], p[1], k, k, col);
      if (d < (t.def.ship ? 9000 : own ? 2500 : 4500)) this.text(own ? 'SAJÁT' : SHORT[t.kind] || '', p[0], p[1] - k - 6 * u, col, 10 * u + 2, 'center');
    }
  }
  // what the selected missile is locked on (radar STT or IR seeker), or null
  lockTarget(ac, sp) {
    if (sp && sp.guidance === IR && ac.irSeeker.locked && !ac.irSeeker.target.isFlare) return ac.irSeeker.target;
    const r = ac.radar;
    return r.mode === STT && r.locked && r.locked.alive ? r.locked : null;
  }

  // big square around the locked aircraft + where a missile fired now would meet it
  lockBox(ac, sp, cam) {
    const t = this.lockTarget(ac, sp);
    if (!t) return;
    const u = this.u, r = ac.radar;
    const pos = r.mode === STT && r.locked === t && r.trackPos ? r.trackPos : t.pos;
    const p = this.project(cam, pos);
    const rel = sub(pos, ac.pos), d = len(rel);
    const inRange = this.dlz && sp && d > sp.minRange && d < this.dlz[0];
    const blink = Math.floor(this.time * 4) % 2 === 0;
    const col = inRange ? RED : GREEN;
    // predicted intercept point: where the target will be when a missile launched now reaches it
    if (sp) {
      let tt = flyoutTime(sp, ac.speed, ac.pos.z, d), ip = pos;
      for (let i = 0; i < 4 && tt !== null; i++) {
        ip = add(pos, mul(t.vel, tt));
        tt = flyoutTime(sp, ac.speed, ac.pos.z, len(sub(ip, ac.pos)));
      }
      const a = this.project(cam, add(ac.pos, mul(ac.forward, 25))), b = tt !== null ? this.project(cam, ip) : null;
      if (a && b) {
        this.dashed(a[0], a[1], b[0], b[1], col, 10 * u, 7 * u);
        if (p) this.dashed(p[0], p[1], b[0], b[1], ENEMY, 4 * u, 5 * u);
        const k = 9 * u;
        this.line(b[0] - k, b[1] - k, b[0] + k, b[1] + k, col); this.line(b[0] - k, b[1] + k, b[0] + k, b[1] - k, col);
        this.circle(b[0], b[1], 13 * u, col);
        this.text(`találat ~${tt.toFixed(0)} s`, b[0] + 18 * u, b[1] + 14 * u, col, 11 * u + 2);
      }
    }
    if (!p) return;
    // box sized to the target's wingspan on screen
    const pxPerM = this.h / 2 / Math.tan(cam.fov * DEG / 2) / Math.max(d, 1);
    const hs = clamp(7 * pxPerM, 26 * u, 140 * u);
    const g = this.g, lw = g.lineWidth;
    g.lineWidth = Math.max(2.5, 3 * u);
    this.rect(p[0], p[1], hs, hs, col);
    g.lineWidth = lw;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      // outer corner ticks make the box readable against bright clouds
      this.line(p[0] + sx * (hs + 4 * u), p[1] + sy * hs, p[0] + sx * (hs + 12 * u), p[1] + sy * hs, col);
      this.line(p[0] + sx * hs, p[1] + sy * (hs + 4 * u), p[0] + sx * hs, p[1] + sy * (hs + 12 * u), col);
    }
    const vc = -dot(sub(t.vel, ac.vel), norm(rel));
    this.text(`LOCK  ${sp ? sp.name : ''}`, p[0] - hs, p[1] - hs - 14 * u, col, 13 * u + 3, 'left', 'Oswald, Impact, sans-serif');
    this.text(`${(d / 1000).toFixed(1)} km   Vc ${vc * 3.6 >= 0 ? '+' : ''}${Math.round(vc * 3.6)}`, p[0] - hs, p[1] + hs + 14 * u, col, 11 * u + 2);
    if (inRange && blink) this.text('LŐHETSZ!  (Space)', p[0], p[1] + hs + 34 * u, RED, 15 * u + 4, 'center', 'Oswald, Impact, sans-serif');
    else if (!inRange && sp && sp.guidance === IR && d > 9000 && ac.missileCount('AIM-120A')) this.text('messze van - válts AIM-120-ra (2)', p[0], p[1] + hs + 34 * u, AMBER, 12 * u + 2, 'center');
    else if (!inRange && sp && d >= this.dlz?.[0]) this.text('még messze', p[0], p[1] + hs + 34 * u, AMBER, 12 * u + 2, 'center');
    else if (!inRange && sp && d <= sp.minRange) this.text('túl közel', p[0], p[1] + hs + 34 * u, AMBER, 12 * u + 2, 'center');
  }

  // own missiles in flight: marker on the missile and its path to the target
  missilePaths(ac, world, cam) {
    const u = this.u;
    for (const m of world.missiles) {
      if (m.shooter !== ac || !m.alive || m.ag) continue;
      const mp = this.project(cam, m.pos);
      const aim = m.guidedTarget ? m.guidedTarget.pos : m.estPos;
      const ap = aim ? this.project(cam, aim) : null;
      if (mp && ap) this.dashed(mp[0], mp[1], ap[0], ap[1], CYAN, 6 * u, 6 * u);
      if (mp) {
        this.poly([[mp[0], mp[1] - 7 * u], [mp[0] + 7 * u, mp[1]], [mp[0], mp[1] + 7 * u], [mp[0] - 7 * u, mp[1]]], CYAN);
        const ttg = timeToImpact(m);
        if (ttg !== null && ttg < 99) this.text(`${ttg.toFixed(1)} s`, mp[0] + 10 * u, mp[1] - 10 * u, CYAN, 11 * u + 2);
      }
    }
  }
  dashed(x1, y1, x2, y2, c, on, off) {
    const g = this.g; g.save(); g.setLineDash([on, off]); this.line(x1, y1, x2, y2, c); g.restore();
  }
  dlzBar(ac, sp, dt) {
    const r = ac.radar;
    let tgt = r.mode === STT ? r.locked : null;
    if (sp.guidance === IR && ac.irSeeker.locked && !ac.irSeeker.target.isFlare) tgt = ac.irSeeker.target;
    if (!tgt) { this.dlz = null; return; }
    const rel = sub(tgt.pos, ac.pos), d = len(rel), closing = -dot(tgt.vel, norm(rel));
    this.dlzTimer -= dt;
    if (!this.dlz || this.dlzTimer <= 0) { this.dlz = launchZone(sp, ac.speed, ac.pos.z, closing); this.dlzTimer = 0.5; }
    const [rmax, rne] = this.dlz, rmin = sp.minRange, u = this.u;
    const x = this.w / 2 + 210 * u, y0 = this.h / 2 + 140 * u, y1 = this.h / 2 - 140 * u;
    const scale = Math.max(rmax * 1.25, d * 1.05, 2000), ry = (v) => y0 + (y1 - y0) * clamp(v / scale, 0, 1);
    this.line(x, ry(rmin), x, ry(rmax), GREEN);
    for (const v of [rmax, rmin]) this.line(x - 8 * u, ry(v), x + 8 * u, ry(v), GREEN);
    this.line(x - 13 * u, ry(rne), x + 13 * u, ry(rne), GREEN);
    const yy = ry(d);
    this.poly([[x - 24 * u, yy - 8 * u], [x - 10 * u, yy], [x - 24 * u, yy + 8 * u]], WHITE, false);
    this.text((rmax / 1000).toFixed(1), x + 14 * u, ry(rmax), DIM, 11 * u + 2);
    let tag = null;
    if (rmin < d && d < rne) tag = ['NO ESC', RED]; else if (rmin < d && d < rmax) tag = ['IN RNG', GREEN]; else if (d <= rmin) tag = ['MIN', AMBER];
    if (tag) this.text(tag[0], x - 20 * u, y0 + 22 * u, tag[1], 12 * u + 2);
  }
  panels(ac, world) {
    const fm = ac.fm, u = this.u, fs = 13 * u + 3, lh = fs * 1.35;
    const x = this.w / 2 - 330 * u, y = this.h / 2 - 90 * u;
    const cmd = ac.controls.throttle, thr = cmd > 1 ? 'AB' : `${Math.round(cmd * 100)}%`;
    const eng = fm.engine > 1.001 ? 'AB' : `${Math.round(fm.engine * 100)}%`;
    const rows = [
      [`IAS ${String(Math.round(fm.ias * 3.6)).padStart(5)} km/h`, GREEN], [`TAS ${String(Math.round(ac.speed * 3.6)).padStart(5)}`, DIM],
      [`M   ${fm.mach.toFixed(2).padStart(5)}`, GREEN], [`G   ${fm.gLoad.toFixed(1).padStart(5)}`, fm.gLoad > ac.spec.gMax * 0.85 ? AMBER : GREEN],
      [`AoA ${(fm.alpha / DEG).toFixed(1).padStart(5)}`, fm.alpha / DEG > ac.spec.alphaLimit * 0.8 ? AMBER : GREEN], [`THR  ${thr}`, cmd > 1 ? AMBER : GREEN], [`MOT  ${eng}`, Math.abs(fm.engine - cmd) > 0.02 ? DIM : GREEN],
      [fm.gearPos > 0.98 ? 'GEAR DOWN' : fm.gearPos > 0.02 ? 'GEAR TRANSIT' : 'GEAR UP', fm.gearPos > 0.98 ? GREEN : fm.gearPos > 0.02 ? AMBER : DIM],
    ];
    if (ac.onGround) rows.push([`GS  ${String(Math.round(ac.speed * 3.6)).padStart(5)} km/h`, GREEN]);
    if (ac.extreme) rows.push([`${ac.spec.tvcAlways ? 'TVC' : 'TVC EXTRÉM'}${ac.fm.alpha / DEG > 50 ? '  COBRA' : ''}`, ac.spec.tvcAlways ? DIM : AMBER]);
    if (ac.bayOpenAny > 0.05) rows.push(['FEGYVERTÉR NYITVA', AMBER]);
    if (ac.controls.brakes && ac.onGround) rows.push(['BRAKES', AMBER]);
    else if (ac.controls.airbrake) rows.push(['SPD BRK', AMBER]);
    rows.forEach(([t, c], i) => this.text(t, x, y + i * lh, c, fs));
    // during the tutorial its card covers the right side: the right column goes under the left one
    const terr = world.terrain.height(ac.pos.x, ac.pos.y), xr = this.tutorial ? x : this.w / 2 + 250 * u;
    const yr = this.tutorial ? y + (rows.length + 0.6) * lh : y;
    const fuelCol = fm.fuel < ac.spec.internalFuel * 0.12 ? RED : fm.fuel < ac.spec.internalFuel * 0.28 ? AMBER : GREEN;
    const right = [
      [`ALT ${String(Math.round(ac.pos.z)).padStart(6)} m`, GREEN], [`AGL ${String(Math.round(ac.pos.z - terr)).padStart(6)}`, DIM],
      [`VS  ${(fm.vel.z >= 0 ? '+' : '') + Math.round(fm.vel.z)}`, GREEN], [`HDG    ${String(Math.round(headingDeg(ac.forward))).padStart(3, '0')}`, GREEN],
      [`FUEL ${String(Math.round(fm.fuel)).padStart(5)} kg`, fuelCol], [`HP   ${String(Math.max(0, Math.round(ac.hp))).padStart(5)}`, ac.hp > 50 ? GREEN : RED],
    ];
    right.forEach(([t, c], i) => this.text(t, xr, yr + i * lh, c, fs));
    // weapons
    const reloadText = (k) => {
      const r = ac.stations.filter((s) => s.key === k && !s.loaded && s.reload !== undefined).map((s) => s.reload);
      return r.length ? ` +${r.length} (${Math.ceil(Math.min(...r))}s)` : '';
    };
    // in the cockpit the weapon lines go to the top of the screen: the bottom shows the displays
    const yb = this.cockpit ? 92 * u : this.h - 78 * u, parts = ac.weaponKeys().map((k) => {
      const ws = ac.missileSpec(k), ag = ws.ag, t = `${ws.guided ? ws.short : ag === 'bomb' ? 'BOMBA' : ag === 'rocket' ? 'RAKÉTA' : k} ×${ac.missileCount(k)}${reloadText(k)}`;
      return k === ac.selected ? `[${t}]` : ` ${t} `;
    });
    this.text(parts.join('   '), this.w / 2, yb, GREEN, fs, 'center');
    this.text(`${ac.spec.heavy && !ac.spec.gun.ammo ? (ac.spec.gunTail ? 'FAROK-LÖVÉSZ: AUTO    ' : '') : `GUN ${ac.gun.ammo}    `}FLR ${ac.flares}   CHF ${ac.chaff}`, this.w / 2, yb + lh, GREEN, fs, 'center');
    const sp = ac.selectedSpec;
    let status = '', col = GREEN;
    if (sp && sp.guided) status = `${sp.short}: nézz a célra (T = rögzít) – ha OLDJ! villog, Space`;
    else if (sp && sp.ag) status = sp.ag === 'bomb' ? 'BOMBA: a kör mutatja, hová esik – ha piros, Space' : 'RAKÉTA: célozz a körrel a célra – ha piros, Space';
    else if (sp && sp.guidance === IR) {
      const s = ac.irSeeker;
      if (s.locked) status = 'AIM-9M: LOCK  (F: elenged)';
      else if (s.candidate) { status = 'AIM-9M: HŐFORRÁS A KERESŐBEN - F: lock'; col = WHITE; }
      else { status = 'AIM-9M: keresés (growl)'; col = DIM; }
    } else if (sp && sp.guidance === ARH) {
      if (ac.radar.mode === STT) status = 'AIM-120A: radar lock OK';
      else { status = 'AIM-120A: nincs lock (maddog) - T: radar lock'; col = AMBER; }
    }
    this.text(status, this.w / 2, yb + 2 * lh, col, fs, 'center');
    const r = ac.radar;
    if (r.mode === STT && r.trackPos) {
      const rel = sub(r.trackPos, ac.pos), vc = -dot(sub(r.trackVel, ac.vel), norm(rel));
      const asp = Math.round(angleBetween(r.trackVel, sub(ac.pos, r.trackPos)) / DEG);
      this.text(`STT ${(len(rel) / 1000).toFixed(1)} km  Vc ${Math.round(vc * 3.6)} km/h  ASP ${asp}${r.notched ? '  NOTCH!' : ''}`, this.w / 2, yb + 3 * lh, r.notched ? AMBER : GREEN, fs, 'center');
    } else if (r.mode === ACM) this.text('ACM: tedd az orrod elé a célt', this.w / 2, yb + 3 * lh, AMBER, fs, 'center');
  }
  // the hit camera: a frame round the picture render.js put there (or, without a picture, just the lines),
  // the name of the jet and what the player's rounds did to it, newest at the bottom
  hitCamBox(hc) {
    const u = this.u, g = this.g, r = pipRect(this.w, this.h, this.touchLayout), fs = 11 * u + 2;
    const a = clamp(hc.t / 0.35, 0, 1);
    g.save(); g.globalAlpha = a;
    const lh = fs + 3 * u, n = hc.lines.length;
    if (hc.pic) {
      // a dark band under the text so it reads over a bright sky
      const top = r.y + r.h - n * lh - 8 * u;
      const grd = g.createLinearGradient(0, top - 10 * u, 0, r.y + r.h);
      grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(0,0,0,0.55)');
      g.fillStyle = grd; g.fillRect(r.x, top - 10 * u, r.w, r.y + r.h - top + 10 * u);
    } else {
      g.fillStyle = 'rgba(4,16,8,0.55)'; g.fillRect(r.x, r.y + r.h - n * lh - 30 * u, r.w, n * lh + 30 * u);
    }
    const y0 = hc.pic ? r.y : r.y + r.h - n * lh - 30 * u;
    g.strokeStyle = DIM; g.strokeRect(r.x, y0, r.w, r.y + r.h - y0);
    const c = 10 * u;                      // corner ticks
    for (const [x, y, sx, sy] of [[r.x, y0, 1, 1], [r.x + r.w, y0, -1, 1], [r.x, r.y + r.h, 1, -1], [r.x + r.w, r.y + r.h, -1, -1]]) {
      this.line(x, y, x + sx * c, y, GREEN); this.line(x, y, x, y + sy * c, GREEN);
    }
    this.text(`TALÁLAT  ${hc.target.name || ''}`, r.x + 8 * u, y0 + 11 * u, hc.killed ? GREEN : AMBER, fs);
    let y = r.y + r.h - (n - 0.5) * lh - 4 * u;
    for (const [t, lvl] of hc.lines) { this.text(t, r.x + 8 * u, y, LEVEL_COLOR[lvl] || WHITE, fs); y += lh; }
    g.restore();
  }
  // the player's own jet from above, each part coloured by its state: dim when whole, then yellow, orange,
  // red; a cross when it is gone or dead, flashing when it burns, a drop when it leaks fuel
  damageDiagram(ac, dt) {
    const dm = ac.dm;
    if (!dm) return;
    for (const k of Object.keys(this.dmgPulse)) { this.dmgPulse[k] -= dt * 1.2; if (this.dmgPulse[k] <= 0) delete this.dmgPulse[k]; }
    const u = this.u, g = this.g, R = 90 * u, s = 50 * u;
    const cx = this.touchLayout ? 26 * u + R : 26 * u + 2 * R + 26 * u + s;
    const cy = this.touchLayout ? 125 * u + 2 * R + 34 * u + s : this.h - 26 * u - R;
    const P = (q) => [cx + q[0] * s, cy + q[1] * s];
    const parts = dm.parts, hurt = Object.values(parts).some((p) => p.hp < 0.99 || p.fire || p.leak > 0);
    const blink = Math.floor(this.time * 5) % 2 === 0;
    const colOf = (p) => (p.hp >= 0.75 ? null : p.hp >= 0.5 ? '255,214,64' : p.hp >= 0.25 ? '255,140,40' : '255,64,48');
    g.save(); g.globalAlpha = hurt ? 1 : 0.55;
    g.fillStyle = 'rgba(4,16,8,0.35)'; g.beginPath(); g.arc(cx, cy, s * 1.12, 0, Math.PI * 2); g.fill();
    const shape = (name) => {
      const p = parts[name], pts = DIAG[name];
      if (!p || !pts) return;
      g.beginPath(); pts.forEach((q, i) => { const [x, y] = P(q); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath();
      const c = colOf(p), pulse = this.dmgPulse[name] || 0;
      if (p.lost) { g.setLineDash([3 * u, 3 * u]); g.strokeStyle = 'rgba(255,64,48,0.8)'; g.stroke(); g.setLineDash([]); return; }
      if (p.fire) g.fillStyle = blink ? 'rgba(255,90,30,0.9)' : 'rgba(255,200,60,0.75)';
      else g.fillStyle = c ? `rgba(${c},${0.55 + 0.4 * pulse})` : `rgba(107,255,133,${0.1 + 0.5 * pulse})`;
      g.fill(); g.strokeStyle = c ? `rgba(${c},0.95)` : DIM; g.stroke();
    };
    const big = isBomberModel(ac.spec.model) ? this.bigDiagram(ac, cx, cy, s, colOf, blink) : null;
    if (!big) for (const n of ['wingL', 'wingR', 'stabL', 'stabR', 'nose', 'fuel', 'engine', 'engineL', 'engineR']) shape(n);
    // the fin: a bar on the centreline at the tail
    const fin = parts.fin;
    if (fin && !big) {
      const [x1, y1] = P([0, 0.52]), [x2, y2] = P([0, 0.98]), c = colOf(fin);
      g.lineWidth = 4 * u + 1; g.lineCap = 'round';
      g.strokeStyle = fin.lost ? 'rgba(255,64,48,0.35)' : fin.fire ? (blink ? 'rgb(255,90,30)' : 'rgb(255,200,60)') : c ? `rgb(${c})` : 'rgba(107,255,133,0.55)';
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
      g.lineWidth = Math.max(1.2, 1.6 * u); g.lineCap = 'butt';
    }
    // the pilot: a helmet in the canopy
    const pl = parts.pilot;
    if (pl) {
      const [x, y] = P(big ? big.pilot : DIAG_MID.pilot), c = colOf(pl);
      g.beginPath(); g.arc(x, y, 5 * u + 1, 0, Math.PI * 2);
      g.fillStyle = pl.hp <= 0 ? 'rgba(255,64,48,0.9)' : c ? `rgb(${c})` : 'rgba(107,255,133,0.6)'; g.fill();
    }
    // crosses on what is dead, drops on what leaks
    for (const [name, p] of Object.entries(parts)) {
      const [x, y] = P((big ? big[name] : DIAG_MID[name]) || [0, 0]), k = 6 * u + 1;
      if (p.hp <= 0 && !p.lost) { g.strokeStyle = WHITE; g.beginPath(); g.moveTo(x - k, y - k); g.lineTo(x + k, y + k); g.moveTo(x + k, y - k); g.lineTo(x - k, y + k); g.stroke(); }
      if (p.leak > 0.05) {
        const dx = name === 'wingL' ? -10 * u : 10 * u;
        g.fillStyle = 'rgba(200,235,255,0.95)'; g.beginPath();
        g.moveTo(x + dx, y - 6 * u); g.quadraticCurveTo(x + dx + 4.5 * u, y + 1 * u, x + dx, y + 3.5 * u); g.quadraticCurveTo(x + dx - 4.5 * u, y + 1 * u, x + dx, y - 6 * u); g.fill();
      }
    }
    g.restore();
  }
  // a heavy bomber's own outline (bombers.js topView), the parts of damage.js painted into it; gives back where each part's middle is
  bigDiagram(ac, cx, cy, s, colOf, blink) {
    const T = topView(ac.spec.model), g = this.g, L = layoutOf(ac.spec), k = s / T.half, x0 = cx - s, y0 = cy - s, D = 2 * s, Y = (y) => cy - (y - T.y0) * k, X = (x) => cx + x * k, top = cy - s * 1.1, bot = cy + s * 1.1;
    { const a = g.globalAlpha; g.globalAlpha = a * 0.13; g.drawImage(T.tint('rgb(107,255,133)'), x0, y0, D, D); g.globalAlpha = a; }
    const yT = Y(L.yTail), yC = Y(L.cockpit[0]), fw = Math.max(L.fusW, 1.6) * k, tw = L.wxT * 0.55 * k;
    // (behind yTail: a tailplane of its own near the body, or the whole back edge of a flying wing or a delta)
    const own = !/^(b2|b21|h20|vulcan)$/.test(ac.spec.model), sw = own ? L.span * (ac.spec.model === 'tornado' ? 0.32 : 0.23) * k : s * 1.1;
    const R = { nose: [X(0) - fw, top, 2 * fw, yC - top], fuel: [X(0) - fw, yC, 2 * fw, yT - yC], engine: [X(0) - tw, yT, 2 * tw, bot - yT], engineL: [X(0) - tw, yT, tw, bot - yT], engineR: [X(0), yT, tw, bot - yT],
      wingL: [cx - s * 1.1, top, s * 1.1 - fw, yT - top], wingR: [cx + fw, top, s * 1.1 - fw, yT - top], stabL: [cx - sw, yT, sw - tw, bot - yT], stabR: [cx + tw, yT, sw - tw, bot - yT] };
    const tip = own ? { wingL: [cx - s * 1.1, yT, s * 1.1 - sw, bot - yT], wingR: [cx + sw, yT, s * 1.1 - sw, bot - yT] } : {};          // (swept wings reach back past it)
    for (const [n, r] of Object.entries(R)) {
      const p = ac.dm.parts[n]; if (!p) continue;
      const c = colOf(p), pulse = this.dmgPulse[n] || 0; if (!p.lost && !p.fire && !c && pulse <= 0) continue;
      g.save(); g.beginPath(); g.rect(...r); if (tip[n]) g.rect(...tip[n]); g.clip(); g.globalAlpha *= p.lost ? 0.35 : p.fire ? 0.9 : c ? 0.6 + 0.4 * pulse : 0.5 * pulse;
      g.drawImage(T.tint(p.lost ? 'rgb(255,64,48)' : p.fire ? (blink ? 'rgb(255,90,30)' : 'rgb(255,200,60)') : c ? `rgb(${c})` : 'rgb(190,255,200)'), x0, y0, D, D); g.restore();
    }
    g.drawImage(T.tint('rgb(107,255,133)', 'line'), x0, y0, D, D);
    const q = (x, y) => [x / T.half, -(y - T.y0) / T.half], S = L.span / 2, yt = L.yTail - 0.12 * L.len;
    return { pilot: q(0, (L.cockpit[0] + L.cockpit[1]) / 2), nose: q(0, L.cockpit[1] + 1), fuel: q(0, (L.yTail + L.cockpit[0]) / 2), engine: q(0, yt), engineL: q(-L.wxT * 0.4, yt), engineR: q(L.wxT * 0.4, yt), wingL: q(-S * 0.45, (L.yTail + L.yNose) / 2 - 0.12 * L.len), wingR: q(S * 0.45, (L.yTail + L.yNose) / 2 - 0.12 * L.len), stabL: q(-L.span * 0.1, yt), stabR: q(L.span * 0.1, yt), fin: q(0, L.yTail - 0.2 * L.len) };
  }
  radarScope(ac) {
    const r = ac.radar, sp = r.spec, u = this.u, size = 200 * u, hw = size / 2;
    // touch layout: the buttons own the bottom corners, the scope goes up under the top buttons
    const cx = this.w - hw - 24 * u, cy = this.touchLayout ? 175 * u + hw : this.h - hw - 24 * u, left = cx - hw, top = cy - hw, bottom = cy + hw;
    const g = this.g;
    g.fillStyle = 'rgba(4,16,8,0.45)'; g.fillRect(left, top, size, size);
    this.rect(cx, cy, hw, hw, DIM);
    const tgt = r.locked || r.selected || r.pending;
    let scale = 40000;
    if (r.mode === ACM) scale = 20000;
    else if (tgt) { const d = len(sub(tgt.pos, ac.pos)); scale = [10000, 20000, 40000, 80000].find((s) => d < s * 0.85) || 80000; }
    const azMax = sp.scanAz * DEG, toXY = (az, d) => [cx + clamp(az / azMax, -1, 1) * hw, bottom - Math.min(d / scale, 1) * size];
    for (const k of [1, 2, 3]) { const y = bottom - size * k / 4; this.line(left, y, left + 8 * u, y, DIM); this.line(left + size - 8 * u, y, left + size, y, DIM); }
    for (const az of [-30, 0, 30]) { const x = cx + az / sp.scanAz * hw; this.line(x, bottom, x, bottom - 8 * u, DIM); }
    this.text(`${r.mode}  ${scale / 1000} km`, left + 4 * u, top - 10 * u, GREEN, 11 * u + 2);
    this.text('RADAR', left + size, top - 10 * u, DIM, 11 * u + 2, 'right');
    if (r.mode === OFF) { this.text('KI', cx, cy, DIM, 18 * u, 'center'); return; }
    if (r.mode === SEARCH) { const x = cx + r.beamAz / azMax * hw; this.line(x, bottom, x, top, 'rgba(107,255,133,0.25)'); }
    else if (r.mode === ACM) {
      const w = sp.acmAz / sp.scanAz * hw, y = bottom - Math.min(sp.acmRange / scale, 1) * size;
      this.poly([[cx - w, bottom], [cx - w, y], [cx + w, y], [cx + w, bottom]], AMBER, false);
    }
    for (const [t, c] of r.contacts) {
      if (t === r.locked) continue;
      const [x, y] = toXY(c.az, c.range);
      g.fillStyle = GREEN; g.fillRect(x - 4 * u, y - 4 * u, 8 * u, 8 * u);
      if (t === r.selected) { this.brackets(x, y, 12 * u, GREEN); this.text((t.pos.z / 1000).toFixed(1), x + 15 * u, y, DIM, 10 * u + 2); }
    }
    if (r.pending && Math.floor(this.time * 8) % 2 === 0) { const [az, , d] = r.anglesTo(r.pending.pos); const [x, y] = toXY(az, d); this.brackets(x, y, 14 * u, AMBER); }
    if (r.locked && r.trackPos) {
      const [az, , d] = r.anglesTo(r.trackPos), [x, y] = toXY(az, d), col = r.lostTime > 0 ? AMBER : GREEN;
      this.poly([[x, y - 10 * u], [x + 10 * u, y], [x, y + 10 * u], [x - 10 * u, y]], col);
      const hl = toLocal(ac.quat, r.trackVel), hn = Math.hypot(hl.x, hl.y);
      if (hn > 1) this.line(x, y, x + hl.x / hn * 24 * u, y - hl.y / hn * 24 * u, col);
      this.text((r.trackPos.z / 1000).toFixed(1), x + 15 * u, y, col, 10 * u + 2);
    }
  }
  rwrScope(ac) {
    const u = this.u, R = 90 * u, cx = R + 26 * u, cy = this.touchLayout ? 125 * u + R : this.h - R - 26 * u, g = this.g;
    g.fillStyle = 'rgba(4,16,8,0.45)'; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
    this.circle(cx, cy, R, DIM); this.circle(cx, cy, R * 0.5, 'rgba(107,255,133,0.25)');
    for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; this.line(cx + Math.sin(a) * R, cy - Math.cos(a) * R, cx + Math.sin(a) * R * 0.92, cy - Math.cos(a) * R * 0.92, DIM); }
    this.text('RWR', cx - R, cy - R + 4 * u, DIM, 11 * u + 2);
    const blink = Math.floor(this.time * 6) % 2 === 0;
    for (const t of ac.rwr.threats) {
      let rad = R * 0.82, col = GREEN;
      if (t.level === 'launch') { if (!blink) continue; rad = R * 0.32; col = RED; } else if (t.level === 'lock') { rad = R * 0.58; col = AMBER; }
      const x = cx + Math.sin(t.bearing) * rad, y = cy - Math.cos(t.bearing) * rad;
      this.text(t.symbol, x, y, col, 14 * u + 2, 'center');
      if (t.level !== 'search') this.circle(x, y, 13 * u, col);
    }
  }
  warnings(ac, world) {
    const u = this.u, terr = world.terrain, blink = Math.floor(this.time * 4) % 2 === 0;
    let y = this.h / 2 - 220 * u;
    const big = (t, c, s = 30) => { this.text(t, this.w / 2, y, c, s * u + 4, 'center', 'Oswald, Impact, sans-serif'); y += (s + 12) * u; };
    const ahead = add(ac.pos, mul(ac.vel, 4)), agl = ac.pos.z - terr.height(ac.pos.x, ac.pos.y);
    if (!ac.onGround && ac.fm.gearPos < 0.5 && (ahead.z < terr.height(ahead.x, ahead.y) + 60 || (agl < 150 && ac.vel.z < -15)) && blink) big('PULL UP', RED);
    if (ac.rwr.maxLevel >= 3) { if (blink) big('MISSILE!', RED); } else if (ac.rwr.maxLevel === 2) big('RADAR LOCK', AMBER, 22);
    if (ac.fm.ias < 70 && !ac.onGround) big('SPEED LOW', AMBER, 22);
    if (!ac.onGround && ac.fm.gearPos < 0.98 && agl < 300 && ac.fm.ias < 95 && ac.vel.z < -2 && blink) big('FUTÓMŰ!', RED, 24);
    if (ac.fm.gearPos > 0.02 && ac.fm.ias > 155 && blink) big('GEAR SPEED', AMBER, 22);
    if (ac.fm.fuel > 0 && ac.fm.fuel < ac.spec.internalFuel * 0.12) big('BINGO FUEL', AMBER, 22);
    // the messages end just above the columns of numbers, under the warnings (the targeting camera's picture stays free)
    if (this.podOn) this.drawMessages(this.h / 2 + 262 * u, this.h); else this.drawMessages(y - 6 * u, this.h / 2 - 112 * u);
  }
  // the newest messages one under the other between two heights, each on a dark strip, small enough to fit
  drawMessages(top, bottom) {
    const u = this.u, g = this.g, lh = 23 * u + 5, n = Math.max(1, Math.min(this.touchLayout ? 2 : 4, Math.floor((bottom - top) / lh) + 1)), L = this.messages.slice(-n), wide = Math.min(this.w * 0.68, 1100 * u); let y = this.podOn ? top : Math.max(top, bottom - (L.length - 1) * lh);
    // the task card at the right (tutorial, missions) must not lie over them: they move to the left of it (its place is asked for twice a second)
    if (this.tutorial && !this.touchLayout && L.length && !(this.time - (this.cardT ?? -1) < 0.5)) { this.cardT = this.time; const el = document.getElementById('tutorial'), r = el && !el.hidden ? el.getBoundingClientRect() : null; this.card = r && r.width ? { x: r.left, b: r.bottom } : null; }
    const edge = this.tutorial && !this.touchLayout && this.card && this.card.b > y - lh ? this.card.x - 16 : this.w;
    for (const m of L) {
      let s = 15.5 * u + 3; g.font = `${s}px ${MONO}`; let w = g.measureText(m.text).width; if (w > wide) { s = Math.max(9, s * wide / w); g.font = `${s}px ${MONO}`; w = g.measureText(m.text).width; }
      const k = Math.min(1, m.t / 0.4), cx = Math.max(w / 2 + 14 * u, Math.min(this.w / 2, edge - w / 2 - 9 * u)); g.globalAlpha = k; g.fillStyle = 'rgba(6,12,14,0.42)'; g.fillRect(cx - w / 2 - 9 * u, y - lh / 2 + 1, w + 18 * u, lh - 2); this.text(m.text, cx, y, m.color, s, 'center'); g.globalAlpha = 1; y += lh;
    }
  }
  missileList(ac, world) {
    let y = 110 * this.u;
    for (const m of world.missiles) {
      if (m.shooter !== ac || m.ag) continue;
      const ttg = timeToImpact(m), col = ['TRACK', 'ACTIVE', 'DATALINK'].includes(m.status) ? CYAN : AMBER;
      this.text(`${m.spec.name} ${m.status.padEnd(8)} ${ttg !== null && ttg < 99 ? ttg.toFixed(1) + 's' : '--'}`, this.w - 20 * this.u, y, col, 11 * this.u + 3, 'right');
      y += 18 * this.u + 3;
    }
  }
  // G-LOC grey-out / blackout under sustained positive G, red-out under negative G
  gEffects(ac, dt) {
    if (!ac || !ac.alive) { this.black = 0; this.red = 0; return; }
    const g = ac.fm.gLoad;
    // G-suit: up to ~8 G the pilot keeps the picture; a held 9 G turn greys out slowly (~6 s).  The F-22's pilot
    // holds out longer (spec.gLocG)
    // a wounded pilot (damage.js) blacks out sooner, and the edges of his view stay dark
    const fit = ac.dm ? ac.dm.pilotFit : 1, floor = (1 - fit) * 0.45;
    const gl = (ac.spec.gLocG ?? 8.2) * (0.62 + 0.38 * fit);
    this.black = clamp((this.black || 0) + (g > gl ? (g - gl) * 0.12 : g < gl - 1.2 ? -0.4 : 0) * dt, 0, 1);
    if (this.black < floor) this.black = Math.min(floor, this.black + 0.3 * dt);
    this.red = clamp((this.red || 0) + (g < -1.8 ? (-g - 1.8) * 0.35 : -0.6) * dt, 0, 1);
    const gfx = this.g, w = this.w, h = this.h, R = Math.hypot(w, h) / 2;
    for (const [lvl, rgb] of [[this.black, '0,0,0'], [this.red, '150,0,0']]) {
      if (lvl <= 0.01) continue;
      const grd = gfx.createRadialGradient(w / 2, h / 2, R * Math.max(0.05, 0.75 - lvl * 0.8), w / 2, h / 2, R * (1.05 - lvl * 0.25));
      grd.addColorStop(0, `rgba(${rgb},0)`); grd.addColorStop(1, `rgba(${rgb},${Math.min(0.97, lvl * 1.4)})`);
      gfx.fillStyle = grd; gfx.fillRect(0, 0, w, h);
      if (lvl > 0.6) { gfx.fillStyle = `rgba(${rgb},${(lvl - 0.6) * 2.2})`; gfx.fillRect(0, 0, w, h); }
    }
  }
  // missiles flying at the player: red marker (or edge arrow) with distance and time to impact
  incomingMissiles(ac, cam) {
    if (this.simMode) return;                             // simulator: the RWR and the eyes only
    const u = this.u, blink = Math.floor(this.time * 6) % 2 === 0;
    for (const { missile: m, dist } of ac.rwr.incoming) {
      const p = this.project(cam, m.pos);
      const closing = dot(sub(m.vel, ac.vel), norm(sub(ac.pos, m.pos)));
      const tti = closing > 1 ? dist / closing : null;
      if (!p) { this.edgeArrow(cam, m.pos, RED); continue; }
      const k = 14 * u;
      this.poly([[p[0], p[1] - k], [p[0] + k, p[1]], [p[0], p[1] + k], [p[0] - k, p[1]]], RED);
      if (blink) this.circle(p[0], p[1], 22 * u, RED);
      this.text(`RAKÉTA ${(dist / 1000).toFixed(1)} km${tti !== null && tti < 60 ? '  ' + tti.toFixed(1) + ' s' : ''}`, p[0] + 26 * u, p[1], RED, 12 * u + 2);
    }
  }
  // prepare the canvas for a frame (size, scale) and empty it
  begin(dt) {
    const cv = this.canvas, dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const g = this.g;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    this.w = w; this.h = h; this.u = Math.min(w, h) / 900; g.lineWidth = Math.max(1.2, 1.6 * this.u);
    this.time += dt;
    for (const m of this.messages) m.t -= dt;
    this.messages = this.messages.filter((m) => m.t > 0);
  }
  clear() { this.begin(0); }
  // the replay (replay.js): what is played, whose jet the camera is on, the kills as they come; the bar with the
  // buttons is HTML (index.html #replay)
  replayOverlay(rp, recording, dt) {
    this.begin(dt);
    const u = this.u, fs = 12 * u + 3, p = rp.target;
    this.text('VISSZAJÁTSZÁS', 20 * u, 24 * u, WHITE, 16 * u + 4, 'left', 'Oswald, Impact, sans-serif');
    if (recording && Math.floor(this.time * 2) % 2 === 0) {
      this.g.fillStyle = RED; this.g.beginPath(); this.g.arc(this.w / 2 - 34 * u, 24 * u, 6 * u, 0, 7); this.g.fill();
    }
    if (recording) this.text('FELVÉTEL', this.w / 2 - 22 * u, 24 * u, RED, fs);
    if (p) {
      const foe = p.team !== (rp.rec.acs.find((a) => a.isPlayer) || { team: p.team }).team;
      const name = `${p.name}${p.wasPlayer && !/^te\b/i.test(p.name) ? ' (te)' : ''} · ${p.spec.short || p.spec.name}`;
      this.text(name, 20 * u, 50 * u, foe ? ENEMY : CYAN, fs);
      const st = !p.alive ? (p.ejected ? 'katapultált' : 'lelőve') : `${Math.round(p.speed * 3.6)} km/h   ${Math.round(p.pos.z)} m`;
      this.text(st, 20 * u, 70 * u, DIM, 11 * u + 2);
    }
    let y = 24 * u;
    for (const k of rp.killfeed) { this.text(k.text, this.w - 20 * u, y, WHITE, fs, 'right'); y += 20 * u + 3; }
    let my = 110 * u;
    for (const m of this.messages) { this.text(m.text, this.w / 2, my, m.color, 15 * u + 3, 'center'); my += 22 * u + 4; }
  }
  overlay(game) {
    const u = this.u, fs = 12 * u + 3;
    if (game.air) { if (!this.touchLayout) this.text('H = súgó   Esc = menü   V = kabin', 20 * u, 22 * u, DIM, 11 * u + 2); if (game.banner) this.text(game.banner, this.w / 2, this.h * 0.4, WHITE, 44 * u + 6, 'center', 'Oswald, Impact, sans-serif'); if (game.subBanner) this.lines(game.subBanner, this.w / 2, this.h * 0.4 + 50 * u); return; }
    this.text(`${game.missionLine || `HULLÁM ${game.wave}`}   LELŐVE ${game.kills}   HALÁL ${game.deaths}`, 20 * u, 22 * u, WHITE, fs);
    const hint = this.touchLayout ? '' : this.cockpit ? 'H = súgó   Esc = menü   N = kijelzők nézése   J / K / L = lapozás' : (this.player && this.player.spec.heavy ? 'H = súgó   Esc = menü   V = célzókamera   Szóköz (tartsd) = bombasorozat' : 'H = súgó   Esc = menü   V = kabin   N = kijelzők');
    this.text(hint, 20 * u, 42 * u, DIM, 11 * u + 2);
    // F-16: where the extreme mode is (it has no menu entry, only the key)
    const p = this.player;
    if (p && p.alive && p.spec.tvc && !p.spec.tvcAlways) {
      this.g.font = `${11 * u + 2}px ${MONO}`;
      const x = 20 * u + this.g.measureText(hint + '   ').width;
      this.text(p.extreme ? 'Tab = EXTRÉM mód KI' : 'Tab = EXTRÉM mód (TVC, 9 G, Cobra)', x, 42 * u, AMBER, 11 * u + 2);
    }
    let y = 22 * u;
    for (const k of this.killfeed) { this.text(k.text, this.w - 20 * u, y, k.color, fs, 'right'); y += 20 * u + 3; }
    if (game.banner) this.text(game.banner, this.w / 2, this.h / 2 - 40 * u, WHITE, 44 * u + 6, 'center', 'Oswald, Impact, sans-serif');
    if (game.subBanner) this.text(game.subBanner, this.w / 2, game.banner ? this.h / 2 + 10 * u : 80 * u, WHITE, 15 * u + 3, 'center');
  }
}
