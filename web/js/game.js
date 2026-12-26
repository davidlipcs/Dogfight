// Browser entry point: asset loading, camera, input, game flow and the main loop (port of dogfight/game.py,
// camera.py and controls.py).
import { THREE, V, add, sub, mul, dot, cross, len, norm, clamp, DEG, qaxis, qmul, qlook, fwdOf, upOf, xform, rng, copy } from './util.js';
import { AIRCRAFT, BANDITS, TRAINERS, PLAYER_MISSILES, BANDIT_MISSILES, IR, buildLoadout, loadoutLimits, PLANE_GROUPS, missilesFor, WEAPON_CLASS, agLoadout, BR, brFoes, fmtBR, AG_WEAPONS } from './specs.js';
import { Terrain } from './terrain.js';
import { Aircraft, World } from './sim.js';
import { BELTS } from './weapons.js';
import { PlayerPilot, AIPilot, WingmanPilot, DronePilot, steerTowards } from './ai.js';
import { GroundForces, UNITS, pickTarget, guidedReach } from './ground.js';
import { BombRun, TargetPod, viewScale } from './heavy.js';
import { Models, SceneView } from './render.js';
import { parseGLB } from './glb.js';
import { HUD, pipRect } from './hud.js';
import { Recorder, Replay, FreeCam, CAMS, packReplay, unpackReplay, replayFileOk } from './replay.js';
import { CockpitDisplays } from './mfd.js';
import { Tutorial } from './tutorial.js';
import { Sounds } from './audio.js';
import { Career, ACHIEVEMENTS, killPoints, weaponLabel, isGun, formatTime } from './career.js';
import { Voice } from './voice.js';
import { TouchControls, touchDevice, KEY_BUTTON } from './touch.js';
import { Hangar } from './hangar.js';
import { Research, KP_KILL, KP_GROUND, jetPrice } from './research.js';
import { paintSkin, loadPaint } from './paint.js';
import { HangarUI } from './shopui.js';
import { Music } from './music.js';
import { keyEditor, buildMap } from './keys.js';
import { Race, fmtTime } from './race.js';
import { CanyonRun, LIMIT as CANYON_LIMIT } from './canyon.js';
import { TubeRun } from './tube.js';
import { AirRace, courseHere, COURSES, racePlace } from './airrace.js';
import { visorEffect } from './skinart.js';
import { outfitUrl } from './roster.js';
import { Parachute } from './wreck.js';
import { room, Link, MAX_PLAYERS, cleanCode, isLinkCode } from './net.js';
import { NetSession, NET_SCENS, NET_SIDE } from './session.js';
import { Carrier, DECK_Z } from './carrier.js';
import { buildWorld, PLACES } from './world.js';
import { Radio } from './radio.js';
import { MapPicker } from './mappick.js';
import { Stunts } from './stunts.js';
import { FrontBattle } from './front.js';
import { strikeStart } from './roomstrike.js';
import { townHere, TOWN_PLACES } from './city.js';
import { HungarianWar } from './hungary.js';
import { CoopWar, WarShare } from './coopwar.js';
import { SingleMissions } from './single.js';
import { CareerMode } from './careermode.js';
import { Base, Lobby } from './base.js';
import { pilotCard, jetCard } from './showcase.js';
import { Cinema } from './cinema.js';
import { Story } from './story.js';
import { Spotter } from './spot.js';
import { taskStore, LiveChallenges, TIERS, REWARDS, progressText, Tasks } from './challenges.js';
import { TimeWarp, TransitPilot, finalGate, carrierGate } from './timewarp.js';
import { feats, pickWaveMod, WAVE_MODS, STEALTH_TYPES, MatchStats, levelOf, titleOf, levelReward, showSummary } from './arcade.js';
import { ACES, makeAce, TAUNT, pickLine, isAce } from './aces.js';
import { TransitPilot as RoutePilot } from './mission.js';


// The fight happens on the far side of the map: the enemies live in the combat zone and never attack anyone
// near the home base (safe area), so taking off and landing is quiet.  An air start puts the player on the
// way there, just outside the zone.
const TODS_OK = new Set(['day', 'overcast', 'sunset', 'night']);
const ZONE = { x: -14000, y: 16000, r: 16000 }, ENGAGE_MARGIN = 12000, SAFE_RADIUS = 14000;
const TAKEOFF_HINT_NOAB = 'FELSZÁLLÁS: Shift tartva = gáz 100%-ig  ·  felemelkedési sebességnél emeld az egeret (vagy S)  ·  G = futómű';
const TAKEOFF_HINT = 'FELSZÁLLÁS: Shift tartva = gáz 100%-ig, újra Shift = utánégető  ·  ~280 km/h-nál emeld az egeret (vagy S)  ·  G = futómű';
const CAT_HINT = 'KATAPULT: adj teljes gázt (Shift tartva, 100%), és a katapult kilő az orr felé  ·  utána húzd az orrot (S), G = futómű';
// the voice callouts that go out on the radio (the others are the jet's own warning system)
const RADIO_KEYS = new Set(['fox', 'splash', 'wsplash', 'guns', 'wing', 'duel', 'trap', 'bolter', 'cat']);
const SPLASH = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const WAVE_DELAY = 5, FIRST_WAVE_DELAY = 25, RELOAD_TIME = 10, MAX_ENEMIES = 6, MAX_ACTIVE = 4, REINFORCE_GAP = 70, THROTTLE_RATE = 0.4, MAX_AB = 1.1;
const CHASE_DISTANCE = 26, CHASE_HEIGHT = 5.5;
const HEAD_YAW = 160 * DEG;                           // a pilot turns the head at most 160 degrees each way
const CAM_FIX = qaxis(V(1, 0, 0), Math.PI / 2);     // three.js cameras look down -Z with +Y up
// cockpit view: the head turns about the neck (the eyes sit in front of it), and to look back the pilot
// leans forward and to the side, past the ejection seat's head box
const NECK = V(0, -0.09, -0.06), EYE_FROM_NECK = V(0, 0.09, 0.06), LEAN_SIDE = 0.18, LEAN_FWD = 0.12;
const COCKPIT_SHIFT = 0.13;                           // cockpit view: picture shifted down by this part of its height
const STICK_GAIN = 0.045;                             // mouse joystick: px of mouse travel per full deflection / sensitivity
const SENS_BASE = 0.09;                               // "100 %" on the sensitivity sliders
const STICK_DEADZONE = 0.07;                          // mouse joystick: neutral band around the centre
const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
// a room's match goes on while the menu is open: the jet flies straight and level by itself (climbs when low)
function holdLevel(ac, terrain) {
  const f = ac.forward, flat = Math.hypot(f.x, f.y) > 0.2 ? V(f.x, f.y, 0) : V(ac.vel.x, ac.vel.y, 0);
  const h = norm(flat, V(0, 1, 0)), agl = ac.pos.z - terrain.height(ac.pos.x, ac.pos.y);
  steerTowards(ac.fm, V(h.x, h.y, agl < 700 ? 0.3 : 0), ac.controls, 0.5);
  ac.controls.yaw = 0; ac.trigger = false; ac.cmHold = false;
  if (ac.speed < 160) ac.controls.throttle = Math.max(ac.controls.throttle, 0.9);
}

const $ = (id) => document.getElementById(id);

const REPLAY_SPEEDS = [0.25, 0.5, 1, 2, 4];
const stamp = () => new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-');
// a file to the user's downloads (video, picture)
function download(blob, name) {
  const a = document.createElement('a'), url = URL.createObjectURL(blob);
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

// one line of the hit camera: what the player's rounds did to a part (short names: the box is narrow)
const SHORT = { pilot: 'PILÓTA', nose: 'RADAR', fuel: 'TANK', engine: 'HAJTÓMŰ', engineL: 'BAL HAJTÓMŰ', engineR: 'JOBB HAJTÓMŰ',
  wingL: 'BAL SZÁRNY', wingR: 'JOBB SZÁRNY', stabL: 'BAL VÍZSZ. VEZÉRSÍK', stabR: 'JOBB VÍZSZ. VEZÉRSÍK', fin: 'FÜGG. VEZÉRSÍK' };
function critLine(part, what) {
  const n = SHORT[part] || part;
  switch (what) {
    case 'fire': return [`${n} ÉG`, 'bad'];
    case 'leak': return [`${n} SZIVÁROG`, 'warn'];
    case 'damaged': return [`${n} SÉRÜLT`, 'warn'];
    case 'wounded': return ['PILÓTA MEGSEBESÜLT', 'warn'];
    case 'lost': return [`${n} LESZAKADT`, 'bad'];
    case 'explode': return ['FELROBBANT', 'bad'];
    case 'dead': return [part === 'pilot' ? 'PILÓTA MEGHALT' : part === 'fuel' ? 'TANK SZÉTLŐVE' : `${n} KIESETT`, 'bad'];
    default: return null;
  }
}

// ------------------------------------------------------------------ camera

class FlightCamera {
  constructor(camera, terrain) {
    this.camera = camera; this.terrain = terrain; this.eye = V(0, 2.4, 1.1);
    this.sensitivity = SENS_BASE * 0.6; this.stickSens = 0.6; this.invertY = false;
    this.aim = new THREE.Quaternion(); this.look = new THREE.Quaternion();
    this.freeLook = false; this.cockpit = false; this.position = V(); this.fov = 70; this.phase = 0; this.zoom = 0;
    this.headYaw = 0; this.headPitch = 0; this.headG = 0;   // cockpit: head turn (rad) and G sag (m)
    this.panelLook = false; this.panel = null; this.panelFov = 30;   // N: look down at the displays (panel point, aircraft frame)
    this.baseFov = 70;                                  // settings: field of view outside (the cockpit gets +5)
    this.follow = null; this.followLabel = '';          // missile cam / kill cam: {pos, dir, dist, height}
  }
  reset(ac) { this.aim = qlook(ac.forward); this.look = this.aim.clone(); }
  aimDirection() { return fwdOf(this.aim); }
  setFreeLook(on) {
    if (on && !this.freeLook && !this.cockpit) this.look = this.aim.clone();
    if (on) this.panelLook = false;
    this.freeLook = on;
  }
  rotate(yawDeg, pitchDeg) {
    if (this.cockpit && this.freeLook) {             // turning the head inside the cockpit
      this.headYaw = clamp(this.headYaw + yawDeg * DEG, -HEAD_YAW, HEAD_YAW);
      this.headPitch = clamp(this.headPitch + pitchDeg * DEG, -0.9, 1.4);
      return;
    }
    let q = this.freeLook ? this.look : this.aim;
    q = qmul(qaxis(V(0, 0, 1), yawDeg * DEG), q);           // yaw around world up
    q = qmul(q, qaxis(V(1, 0, 0), pitchDeg * DEG)).normalize();  // pitch around local right
    if (this.freeLook) this.look = q; else this.aim = q;
  }
  mouseDelta(dx, dy) { this.rotate(-dx * this.sensitivity, -dy * this.sensitivity * (this.invertY ? -1 : 1)); }
  static level(q, dt, rate = 1.6) {
    const fwd = fwdOf(q);
    if (Math.abs(fwd.z) > 0.96) return q;
    const up = upOf(q), want = norm(sub(V(0, 0, 1), mul(fwd, fwd.z)));
    const ang = Math.atan2(dot(cross(up, want), fwd), dot(up, want));
    const step = Math.abs(ang) < 2.5 ? clamp(ang, -rate * dt, rate * dt) : ang * Math.min(1, rate * 0.6 * dt);
    return qmul(q, qaxis(V(0, 1, 0), step));
  }
  // on foot (base.js): the eyes of the walker
  walkView(dt) {
    const w = this.walker, cam = this.camera;
    const view = qmul(qaxis(V(0, 0, 1), w.yaw), qaxis(V(1, 0, 0), w.pitch));
    this.position = w.eye; cam.position.copy(this.position);
    cam.quaternion.copy(qmul(view, CAM_FIX));
    if (w.fov) this.fov = w.fov;                       // the menu film's lens (cinema.js): a cut, no zoom
    else this.fov += (this.baseFov - this.fov) * Math.min(1, dt * 8);
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    if (cam.view && cam.view.enabled) cam.clearViewOffset();
    this.shift = 0;
    cam.updateMatrixWorld();
  }
  update(dt, ac) {
    if (this.walker && this.walker.active) { this.walkView(dt); return; }
    this.aim = FlightCamera.level(this.aim, dt);
    if (this.freeLook) this.look = FlightCamera.level(this.look, dt);
    if (!ac) return;
    let view = this.freeLook ? this.look : this.aim;
    const f = this.follow;
    const pod = !f && this.pod && this.pod.place(this) ? this.pod : null;             // the targeting camera (heavy.js)
    if (pod) view = pod.view;
    else if (f) {
      // missile cam / kill cam: behind the followed object, looking where it goes
      view = qlook(f.dir);
      this.position = add(sub(f.pos, mul(f.dir, f.dist)), mul(upOf(view), f.height));
      const ground = this.terrain.height(this.position.x, this.position.y);
      if (this.position.z < ground + 3) this.position.z = ground + 3;
    } else if (this.cockpit && ac.alive) {
      // the pilot's head is part of the jet: the view rolls, pitches and yaws with it.  Under G the head
      // sags (positive) or lifts (negative) a few centimetres.
      if (!this.freeLook) {
        // the head comes back to the front, or with N turns down to the instrument panel
        const k = Math.exp(-6 * dt), p = this.panelLook && this.panel ? Math.atan2(this.panel.z - this.eye.z, this.panel.y - this.eye.y) : 0;
        this.headYaw *= k; this.headPitch = p + (this.headPitch - p) * k;
      }
      const sag = clamp(-(ac.fm.gLoad - 1) * 0.012, -0.06, 0.09);
      this.headG += (sag - this.headG) * Math.min(1, dt * 6);
      const head = qmul(qaxis(V(0, 0, 1), this.headYaw), qaxis(V(1, 0, 0), this.headPitch));
      view = qmul(ac.quat, head);
      const lean = ease((Math.abs(this.headYaw) - 40 * DEG) / (100 * DEG));
      const body = V(-Math.sign(this.headYaw) * LEAN_SIDE * lean, LEAN_FWD * lean, this.headG);
      const eye = add(add(this.eye, NECK), add(xform(head, EYE_FROM_NECK), body));
      this.position = add(ac.pos, xform(ac.quat, eye));
    } else {
      const vs = viewScale(ac.spec), dist = ac.alive ? CHASE_DISTANCE * vs : 70 * Math.max(1, vs * 0.7);
      this.position = add(sub(ac.pos, mul(fwdOf(view), dist)), mul(upOf(view), CHASE_HEIGHT * vs));
      const ground = this.terrain.height(this.position.x, this.position.y);
      if (this.position.z < ground + 3) this.position.z = ground + 3;
    }
    const cam = this.camera;
    cam.position.copy(this.position);
    let q = qmul(view, CAM_FIX);
    this.phase += dt;
    let shake = 0;
    if (ac.alive && ac.gun.firing) shake += 0.07;
    if (ac.alive && ac.fm.gLoad > 6) shake += (ac.fm.gLoad - 6) * 0.03;
    if (this.kick > 0) { shake += this.kick * 0.6; this.kick = Math.max(0, this.kick - dt * 1.6); }   // a blast nearby
    if (shake > 0) q = qmul(q, new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(this.phase * 53) * shake * DEG, Math.sin(this.phase * 71) * shake * DEG, 0)));
    cam.quaternion.copy(q);
    const panel = this.cockpit && this.panelLook && ac.alive && !f;
    const b = this.baseFov;
    // speed widens the view a little (up to 5 degrees between ~700 and ~1900 km/h): the world rushes past
    const fast = ac.alive && !f && !panel && this.zoom === 0 ? clamp((ac.speed - 200) / 330, 0, 1) : 0;
    this.speedFov = (this.speedFov || 0) + (fast * 5 - (this.speedFov || 0)) * Math.min(1, dt * 1.5);
    const target = pod ? pod.fov : (panel ? this.panelFov : f ? b : [this.cockpit ? b + 5 : b, b * 0.64, b * 0.4][this.zoom]) + this.speedFov;
    this.fov += (target - this.fov) * (pod || this.wasPod ? 1 : Math.min(1, dt * 8)); this.wasPod = !!pod;
    // (kilometres away through a long lens: the near plane goes out too, or the depth buffer cannot tell a jet from its apron)
    if (this.near0 === undefined) this.near0 = cam.near;
    const near = pod ? Math.max(this.near0, pod.d * 0.3) : this.near0;
    if (Math.abs(cam.fov - this.fov) > 0.01 || Math.abs(cam.near - near) > near * 0.02) { cam.fov = this.fov; cam.near = near; cam.updateProjectionMatrix(); }
    // cockpit: the picture is shifted (lens shift, no rotation) so the HUD sits above the screen centre and
    // the displays on the instrument panel fit at the bottom
    const shift = this.cockpit && ac.alive && !panel && !f ? COCKPIT_SHIFT : 0;
    this.shift = (this.shift || 0) + (shift - (this.shift || 0)) * Math.min(1, dt * 8);
    if (this.shift > 0.002) cam.setViewOffset(1000 * cam.aspect, 1000, 0, 1000 * this.shift, 1000 * cam.aspect, 1000);
    else if (cam.view && cam.view.enabled) cam.clearViewOffset();
    cam.updateMatrixWorld();
  }
}

// ------------------------------------------------------------------- input
// is the key going into a text box?  (then the game must neither take it nor block it)
const typing = (e) => { const t = e.target; return !!t && (t.tagName === 'TEXTAREA' || t.isContentEditable || (t.tagName === 'INPUT' && !/^(range|checkbox|radio|button)$/.test(t.type))); };
class Input {
  constructor(el) {
    this.el = el; this.held = new Set(); this.codeName = new Map(); this.mouse = [false, false, false];
    this.handlers = {}; this.dx = 0; this.dy = 0; this.mx = 0; this.my = 0; this.inside = false;
    addEventListener('keydown', (e) => {
      if (typing(e) && e.key !== 'Escape') return;                       // a text box (name, room code, radio): the keys are for the text
      const name = this.tr(Input.name(e));
      if (['Space', 'Tab', 'F1', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) || name.length === 1) {
        if (!e.ctrlKey && !e.metaKey) e.preventDefault();
      }
      if (e.code === 'ControlLeft' || e.code === 'ControlRight') {
        if (!this.held.has('control') && this.handlers.press) this.handlers.press('control');
        this.codeName.set(e.code, 'control'); this.held.add('control'); return;
      }
      if (e.ctrlKey && e.code === 'KeyE') { e.preventDefault(); if (this.handlers.press) this.handlers.press('eject'); return; }   // the ejection handle
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      this.codeName.set(e.code, name);
      if (!this.held.has(name) && this.handlers.press) this.handlers.press(name);
      this.held.add(name);
    });
    addEventListener('keyup', (e) => {
      const n = this.codeName.get(e.code) || this.tr(Input.name(e));
      if (this.held.has(n) && this.handlers.release) this.handlers.release(n);
      this.held.delete(n); this.codeName.delete(e.code);
    });
    const releaseAll = () => { this.held.clear(); this.codeName.clear(); this.mouse = [false, false, false]; };
    addEventListener('blur', releaseAll);
    document.addEventListener('visibilitychange', releaseAll);
    document.addEventListener('pointerlockchange', releaseAll);
    // a lost Shift key-up (Windows Sticky Keys popup, alt-tab...) would leave the throttle (afterburner)
    // running up forever: every key and mouse event carries the real Shift state, so resync from it
    const syncShift = (e) => { if (!e.shiftKey && !this.shiftRemapped) this.held.delete('shift'); if (!e.ctrlKey) this.held.delete('control'); };
    addEventListener('keydown', syncShift, true);
    addEventListener('mousedown', syncShift, true);
    el.addEventListener('mousedown', (e) => {
      if (e.button === 1) e.preventDefault();          // middle button: no autoscroll
      this.mouse[e.button] = true; if (this.handlers.mousedown) this.handlers.mousedown(e);
    });
    addEventListener('mouseup', (e) => { this.mouse[e.button] = false; });
    addEventListener('mousemove', (e) => {
      syncShift(e);
      this.dx += e.movementX || 0; this.dy += e.movementY || 0;
      const r = el.getBoundingClientRect();
      this.mx = (e.clientX - r.left) / r.width * 2 - 1; this.my = (e.clientY - r.top) / r.height * 2 - 1;
    });
    // replay free camera and photo mode on a touch screen (dragLook set by the game): one finger looks round,
    // two fingers move (up/down: forward/back, sideways: sideways)
    const tp = new Map();
    const mid = () => { let x = 0, y = 0; for (const v of tp.values()) { x += v[0]; y += v[1]; } return [x / tp.size, y / tp.size]; };
    el.addEventListener('touchstart', (e) => {
      if (!this.dragLook) return;
      for (const t of e.changedTouches) tp.set(t.identifier, [t.clientX, t.clientY]);
      this.touchLook = tp.size > 0;
    }, { passive: true });
    el.addEventListener('touchmove', (e) => {
      if (!this.dragLook) return;
      const m0 = mid(), n = tp.size;
      for (const t of e.changedTouches) if (tp.has(t.identifier)) tp.set(t.identifier, [t.clientX, t.clientY]);
      const m1 = mid();
      if (n === 1) { this.dx += m1[0] - m0[0]; this.dy += m1[1] - m0[1]; } else if (n >= 2) { this.panX += m1[0] - m0[0]; this.panY += m1[1] - m0[1]; }
    }, { passive: true });
    const tend = (e) => { for (const t of e.changedTouches) tp.delete(t.identifier); this.touchLook = tp.size > 0; };
    el.addEventListener('touchend', tend); el.addEventListener('touchcancel', tend);
    this.panX = 0; this.panY = 0;
    el.addEventListener('mouseenter', () => { this.inside = true; });
    el.addEventListener('mouseleave', () => { this.inside = false; });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    let wheelAcc = 0, wheelTime = 0;
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      // touchpads send many small events: one weapon step per notch-sized amount, at most ~6 per second
      const now = performance.now();
      if (now - wheelTime > 400) wheelAcc = 0;
      wheelAcc += e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
      if (Math.abs(wheelAcc) >= 40 && now - wheelTime > 150) {
        if (this.handlers.wheel) this.handlers.wheel(Math.sign(wheelAcc));
        wheelAcc = 0; wheelTime = now;
      }
    }, { passive: false });
  }
  static name(e) {
    if (e.code && e.code.startsWith('Digit')) return e.code.slice(5);
    if (e.key && e.key.length === 1 && /[a-z]/i.test(e.key)) return e.key.toLowerCase();
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') return 'shift';
    return e.code || e.key;
  }
  // key remapping (settings): a pressed key is translated to the default key of its action
  tr(n) { return this.map && n in this.map ? this.map[n] : n; }
  key(k) { return this.held.has(k); }
  axis(pos, neg) { const p = this.key(pos), n = this.key(neg); return p && !n ? 1 : n && !p ? -1 : null; }
  takeDelta() { const d = [this.dx, this.dy]; this.dx = 0; this.dy = 0; return d; }
  takePan() { const d = [this.panX, this.panY]; this.panX = 0; this.panY = 0; return d; }
}

// ----------------------------------------------------------------- gamepad
// Standard mapping (Xbox / PlayStation pads): left stick flies the jet directly (stick back = nose up),
// right stick moves the aim circle like the mouse, triggers = throttle, RB gun, A missile, LB flares,
// X radar lock, B IR lock, Y next weapon, D-pad up gear / down air brake / left view / right zoom,
// Start = pause, Back = help, L3 held = look around with the right stick.
const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
class Pad {
  constructor() { this.prev = null; this.connected = false; this.name = ''; this.gp = null; this.rumbleOn = true; this.rumbleUntil = 0; }
  // force feedback (Chrome / Edge: dual-rumble).  strong = low-frequency motor, weak = high-frequency motor
  rumble(strong, weak, ms) {
    const a = this.gp && this.gp.vibrationActuator, now = performance.now();
    if (!a || !this.rumbleOn || !a.playEffect) return;
    if (now < this.rumbleUntil && strong < 0.5) return;          // a strong effect is not cut short by a light one
    this.rumbleUntil = now + ms;
    try { a.playEffect('dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) }).catch(() => {}); } catch (e) { /* not supported */ }
  }
  poll() {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
    const gp = pads.find((p) => p.mapping === 'standard') || pads[0];
    this.connected = !!gp; this.gp = gp || null;
    if (!gp) { this.pressed = () => false; this.held = () => false; return false; }
    this.name = gp.id;
    const now = gp.buttons.map((b) => b.pressed || b.value > 0.5);
    const prev = this.prev || now;              // first poll: buttons already down are not new presses
    this.held = (i) => !!now[i];
    this.pressed = (i) => !!now[i] && !prev[i];
    this.value = (i) => (gp.buttons[i] ? gp.buttons[i].value : 0);
    const dz = (v) => { const a = Math.abs(v); return a < 0.12 ? 0 : Math.sign(v) * Math.pow((a - 0.12) / 0.88, 1.5); };
    this.lx = dz(gp.axes[0] || 0); this.ly = dz(gp.axes[1] || 0);
    this.rx = dz(gp.axes[2] || 0); this.ry = dz(gp.axes[3] || 0);
    this.prev = now;
    return true;
  }
}

// -------------------------------------------------------------------- game
class Game {
  constructor(assets, opts) {
    this.opts = opts;
    const canvas = $('view');
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', logarithmicDepthBuffer: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputEncoding = THREE.sRGBEncoding;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.terrain = new Terrain(assets.terrain);
    this.islandData = assets.terrain; this.place = null;
    this.carrier = new Carrier(this.terrain);                 // CVN-80, 15 km south of the base (its deck is ground)
    this.world = new World(this.terrain, Math.floor(Math.random() * 1e9));
    this.rnd = this.world.rnd;
    this.rec = new Recorder();                                // the match, for the replay (replay.js)
    this.replay = null; this.photo = null;
    this.models = new Models(assets.f16, { viper: assets.viper, aggressor: assets.aggressor, terrain: assets.terrainTex, cockpit: assets.cockpitTex }, assets.glb, { ...AIRCRAFT, ...TRAINERS, ...BANDITS });
    this.view = new SceneView(this.renderer, this.models, this.terrain, this.world);
    this.view.scene.add(this.carrier.build(this.models));
    this.view.carrierParked = this.carrier.parked;
    this.cam = new FlightCamera(this.view.camera, this.terrain);
    this.base = new Base(this);
    this.hud = new HUD($('hud'));
    this.sounds = new Sounds(0.7);
    // a storm's lightning (weather.js): the thunder comes after the light, at the speed of sound
    this.view.weatherFx.onBolt = (dist) => {
      if (dist > 16000) return;
      setTimeout(() => { if (!this.state.paused) this.sounds.play('explosion', Math.max(0.12, 0.7 * (1 - dist / 16000)), 0.32 + Math.random() * 0.12); }, dist / 343 * 1000);
    };
    this.input = new Input(canvas);
    this.pad = new Pad();
    this.career = window.dogfightCareer || new Career();
    this.voice = new Voice();
    // the warnings come with the cockpit's tone, the radio calls with the key click and the squelch (audio.js)
    this.voice.onSay = (key, text) => {
      if (RADIO_KEYS.has(key)) this.sounds.radio(Math.min(5, 0.4 + text.split(/\s+/).length * 0.34));
      else this.sounds.play('caution', 0.32);
    };
    this.radio = new Radio(this);
    this.touch = new TouchControls((act) => this.touchTap(act));
    this.touchMode = 'auto'; this.missileCam = false; this.killCam = null; this.wingman = null;
    this.threats = new Set(); this.hitBy = new Set(); this.rumbleT = 0;
    this.hangar = window.dogfightHangar || new Hangar();
    this.research = window.dogfightResearch || new Research(this.hangar.data.earned);
    this.tasks = taskStore(); this.live = new LiveChallenges();          // combat tasks (challenges.js)
    this.bt = { charge: 1, active: 0 }; this.race = null; this.prevPos = null; this.realFps = { n: 0, t: performance.now() };
    this.myFin = null; this.progT = 0;
    this.net = new NetSession(this);                 // playing together with a room of friends (session.js)
    this.warp = new TimeWarp(this); this.transit = null;   // time compression and the transit autopilot (timewarp.js)
    this.stats = new MatchStats(); this.stats.xp0 = this.career.data.xp || 0;   // the match's numbers (arcade.js)
    addEventListener('gamepadconnected', (e) => this.hud.message(`KONTROLLER CSATLAKOZTATVA`, 'good', 3, 'pad'));
    this.state = Game.freshState();
    this.spotter = new Spotter();
    this.player = null; this.pilot = null; this.helpVisible = false; this.locked = false; this.inMenu = false;
    this.stick = { x: 0, y: 0, idle: 0 };
    this.bombRun = new BombRun(this); this.pod = this.cam.pod = new TargetPod(this);          // the heavy bombers and the targeting camera (heavy.js)
    this.input.handlers.press = (k) => this.onKey(k);
    // the radio key: tap = list / type, hold = talk
    this.input.handlers.release = (k) => { if (k === 'i' && !this.inMenu && this.radioDown) { this.radioDown = false; this.radio.keyUp(); } };
    this.input.handlers.wheel = (s) => {
      const fc = this.photo ? this.photo.cam : this.replay && this.replay.cam === 'free' ? this.replay.freeCam : null;
      if (fc) { fc.zoom(s); if (this.photo) $('ph-fov').value = Math.round(fc.fov); return; }
      if (!this.replay && this.pod.on) { this.pod.wheel(s); return; }                  // (the targeting camera: the wheel zooms, 3 changes the weapon)
      if (!this.replay) this.cycleWeapon(s);
    };
    this.input.handlers.mousedown = (e) => {
      if (this.replay || this.photo) return;          // (dragging looks round there; a click does not resume the game)
      if (this.state.paused && !this.helpVisible) this.resume();
      else if (e.button === 1) { const z = this.pod.on ? this.pod : this.cam; z.zoom = (z.zoom + 1) % 3; }     // middle button: zoom steps
      else if (this.touchOn() && this.player && (!this.player.alive || this.player.ejected || (this.race && this.race.finished))) this.respawn();   // touch: a tap respawns
    };
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      if (!this.locked && !this.state.paused && this.lockWanted) this.pause();
    });
    document.addEventListener('pointerlockerror', () => { this.locked = false; this.lockWanted = false; });
    const field = this.terrain.airfield;
    this.nav = { zone: { ...ZONE, engage: ZONE.r + ENGAGE_MARGIN }, base: { x: field.x, y: field.y, r: SAFE_RADIUS }, wave: 0, enemies: 0,
      carrier: { x: this.carrier.x, y: this.carrier.y } };
    this.spawnPlayer();
    this.startTutorial();
    this.resize();
    addEventListener('resize', () => this.resize());
    this.last = performance.now();
    this.fpsAcc = 0; this.fpsN = 0;
    requestAnimationFrame((t) => this.frame(t));
  }

  get walking() { return this.base.walker.active; }
  // the map: the original island (place without lat) or a 102 km piece of the real world (world.js).  The
  // terrain object, the carrier and the scene stay the same objects, their contents are replaced.
  async loadPlace(place, onProgress) {
    if (!place || place.lat === null || place.lat === undefined) {
      this.terrain.load(this.islandData);
      this.carrier.moveTo({ x: 21000, y: -42000 });
      this.view.rebuildWorld(null);
      this.place = null; this.worldInfo = null;
    } else {
      const q = this.settings ? this.settings.quality : 'high', maxTex = this.renderer.capabilities.maxTextureSize;
      const texSize = Math.min(maxTex, { low: 2048, medium: 4096, high: 4096, ultra: 8192 }[q] || 4096);
      const res = q === 'ultra' ? 2048 : 1024;
      const w = await buildWorld({ lat: place.lat, lon: place.lon, name: place.name, site: place.site || null, res, texSize, onProgress });
      this.terrain.load(w.data);
      this.carrier.moveTo(w.info.carrier);
      this.view.rebuildWorld(w.canvas, w.far);
      this.place = place; this.worldInfo = w.info;
      if (this.view.setGeo) this.view.setGeo(w.info);
      const L = this.view.landmarks; if (L && L.items.length) { if (onProgress) onProgress(`${L.city.name} felépítése…`, 0.99); await Promise.race([L.ready, new Promise((r) => setTimeout(r, 9000))]); }          // (the buildings: citypack.js, houses.js)
    }
    const f = this.terrain.airfield;
    this.nav.base.x = f.x; this.nav.base.y = f.y;
    this.nav.carrier = this.carrier.active === false ? null : { x: this.carrier.x, y: this.carrier.y };
  }

  static freshState() {
    return { wave: 0, kills: 0, deaths: 0, banner: '', subBanner: '', paused: true, waveTimer: FIRST_WAVE_DELAY, waveActive: false,
      score: 0, streak: 0, reserve: 0, reserveT: 0, spawned: 0, duelWins: 0, duelLosses: 0, duelStreak: 0, over: false, modeLine: '', credits: 0 };
  }
  // simulator level (War Thunder plan 3.4): cockpit view only, no enemy markers, no mouse instructor
  get simMode() { return !!this.opts && this.opts.mode === 'sim' && !this.opts.tutorial && !this.opts.benchmark; }
  // a new match on the same scene (terrain, models and the renderer stay)
  newMatch(opts) {
    this.opts = opts; this.stunts = new Stunts(this);
    this.base.walker.leave(); this.base.dispose(); this.base.jetsOnGround = [];
    const v = this.view;
    for (const vis of v.visuals.values()) v.scene.remove(vis.root);
    for (const mv of v.missileVis.values()) v.scene.remove(mv.mesh);
    v.visuals.clear(); v.missileVis.clear();
    v.fx.clear(); v.wrecks.clear(); if (v.landmarks) { v.landmarks.guard = null; v.landmarks.heal(); }
    for (const c of v.chutes) c.dispose();
    v.chutes = []; if (v.scene.userData.troops) v.scene.userData.troops.dispose(); if (v.scene.userData.boom) v.scene.userData.boom.dispose();          // (paratroopers of a war mission: para.js)
    if (this.replay) this.stopReplay(false);
    if (this.photo) this.stopPhoto(false);
    this.world = new World(this.terrain, Math.floor(Math.random() * 1e9));
    this.rnd = this.world.rnd; v.world = this.world;
    this.live = new LiveChallenges(this.rnd);
    this.spotter.setRule(opts.tutorial ? 'easy' : opts.difficulty); this.spotter.reset();
    this.spotter.eyeMult = opts.tutorial || opts.benchmark ? 1 : this.research.eyeMult;      // pilot training (research.js)
    this.rec.reset();
    this.state = Game.freshState();
    this.hud.messages = []; this.hud.killfeed = [];
    this.cam.cockpit = this.simMode; this.cam.headYaw = 0; this.cam.headPitch = 0;
    this.stick = { x: 0, y: 0, idle: 0 };
    this.player = null; this.wingman = null; this.killCam = null; this.followM = null; this.guide = null;
    if (this.race) { this.race.dispose(); this.race = null; }
    if (this.front) { this.front.dispose(); this.front = null; }
    this.net.reset(); this.myFin = null; this.versusShown = null;
    this.bt = { charge: 1, active: 0 };
    this.warp.reset(); this.transit = null;
    if (this.waveNight) { this.view.setTimeOfDay(this.waveNight); this.waveNight = null; }
    this.stats = new MatchStats(); this.stats.xp0 = this.career.data.xp || 0;
    this.lastKiller = null; this.nemesis = null; this.waveMod = null; this.lastMod = null; this.spawnOpts = null; this.escortAc = null; this.acesSeen = new Set();
    this.onTrap = this.onBolter = this.onCatapult = null;          // (a course left half way must not score the next landing)
    const sm = document.getElementById('summary'); if (sm) sm.hidden = true;
    this.threats.clear(); this.hitBy.clear();
    this.setupGround();
    this.spawnPlayer();
    this.startTutorial();
    if (this.scenario === 'front') this.front = new FrontBattle(this);          // (front.js: the attacks on the base)
    if (!this.opts.activity) this.base.build();         // the buildings stand at every base
  }
  get scenario() { return this.opts.tutorial ? 'waves' : this.opts.scenario || 'waves'; }
  // bombs and rockets under the wings: strike, and the test flight when its armament is set to it
  agWanted() { return !this.opts.tutorial && (this.opts.agLoad || this.scenario === 'strike' || (this.scenario === 'test' && this.opts.testArm !== 'aa')); }
  // the optional guided flight (main menu -> Oktatás); no enemy waves while it runs
  startTutorial() {
    $('tutorial').hidden = true; $('tutorial').classList.remove('lesson', 'mini');
    // the radio: everything open in free play; the career gives only the calls taught so far
    this.radio.unlocked = this.opts.radioUnlocked || null;
    this.radio.callsign = this.opts.callsign || 'VIPER 1-1';
    this.radio.portraits = { ...(this.opts.portraits || {}) }; this.radio.names = {};
    const ps = this.hangar.pilotSkin;
    if (ps) this.radio.portraits.you = outfitUrl(ps.id);                  // the bought flight outfit shows on the radio portrait
    this.radio.cleared = { taxi: false, takeoff: false, land: false };
    const tr = this.testRange;
    this.nav.zone = tr ? { x: tr.x, y: tr.y, r: 1500, engage: 1500, label: 'LŐTÉR' } : { ...ZONE, engage: ZONE.r + ENGAGE_MARGIN };
    this.state.missionLine = '';
    if (this.player) this.player.autopilot = null;
    // a career activity (career mode: back seat, school, mission) takes the tutorial's place: no free waves
    this.tutorial = this.opts.activity ? this.opts.activity(this) : this.opts.tutorial ? new Tutorial(this) : null;
    this.setupBench();
  }
  // performance test (settings -> Teljesítményteszt): 8 s of a real fight - the player's jet flown by an AI
  // pilot, four enemies at once - timed on the wall clock; the result picks the graphics quality
  setupBench() {
    this.bench = null;
    if (!this.opts.benchmark) return;
    this.bench = { t0: performance.now(), last: 0, frames: [] };
    this.state.waveTimer = 0;
    this.player.invulnerable = true;
  }
  benchStep(now) {
    const b = this.bench, p = this.player;
    if (p.alive && !(p.pilot instanceof AIPilot)) { new AIPilot(p, 'hard', null); p.invulnerable = true; }
    const el = now - b.t0;
    if (el > 1500 && b.last) b.frames.push(now - b.last);
    b.last = now;
    $('fps').textContent = `TESZT ${Math.max(0, Math.ceil((9500 - el) / 1000))} s`;
    if (el < 9500) return;
    const f = b.frames.sort((x, y) => x - y), mean = f.reduce((a, x) => a + x, 0) / Math.max(1, f.length);
    const res = { fps: 1000 / mean, low: 1000 / (f[Math.floor(f.length * 0.9)] || mean), frames: f.length };
    this.bench = null;
    if (this.onBenchmark) this.onBenchmark(res);
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.view.camera.aspect = w / h; this.view.camera.updateProjectionMatrix();
  }

  // ---------------------------------------------------------------- spawning
  spawnPlayer() {
    const w = this.world;
    if (this.player) w.aircraft = w.aircraft.filter((a) => a !== this.player);
    const sc = this.scenario, duel = sc === 'duel', canyon = sc === 'canyon', tube = sc === 'tube', free = sc === 'free', pvp = sc === 'pvp', race = sc === 'race' || canyon || tube, test = sc === 'test' && this.testRange,
      air = this.opts.airStart || duel || race || free || pvp || test, field = this.terrain.airfield;
    let pos, heading = 0, speed = 0;
    if (race) {
      // ring race: 3 km north of the base, heading north, the first ring ahead
      const start = V(field.x, field.y + 3000, 0);
      if (!this.race) this.race = canyon ? new CanyonRun(this.terrain, this.view.scene) : tube ? new TubeRun(this.terrain, this.view.scene, V(field.x, field.y + 3500, 0)) : courseHere(this) ? new AirRace(this, courseHere(this)) : new Race(this.terrain, this.view.scene, start, 0);
      this.race.reset();
      if (this.race.air) { const pose = this.race.startPose(); pos = pose.pos; heading = pose.heading; speed = 245; }
      else if (tube) { const pose = this.race.startPose(); pos = pose.pos; heading = pose.heading; speed = 230; }
      else {
        const r0 = this.race.rings[0];
        pos = add(r0.c, mul(r0.n, -1800));
        pos.z = canyon ? Math.max(r0.c.z, this.terrain.height(pos.x, pos.y) + 90) : Math.max(r0.c.z + 60, this.terrain.height(pos.x, pos.y) + 250);
        speed = canyon ? 270 : 220; heading = Math.atan2(r0.n.x, r0.n.y) / DEG;
      }
      this.prevPos = null; this.myFin = null;
    } else if (duel) {
      // duel: in the combat zone, heading north; the opponent comes head-on (spawnDuel)
      pos = V(ZONE.x, ZONE.y - 7000, 5000);
      pos.z = Math.max(pos.z, this.terrain.height(pos.x, pos.y) + 1500); speed = 250;
      for (const a of this.world.aircraft) if (a.team !== 'blue' && a.alive) a.alive = false;
      this.world.aircraft = this.world.aircraft.filter((a) => a.team === 'blue');
      this.state.waveActive = false; this.state.waveTimer = 3;
    } else if (pvp) {
      // team fight: the two teams 14 km apart across the combat zone, facing each other, the team mates in a line
      const me = room.me || { tm: 0, sl: 0 }, mates = [...room.members.values()].filter((m) => m.tm === me.tm).sort((a, b) => a.sl - b.sl);
      const i = Math.max(0, mates.indexOf(me)), side = me.tm ? 1 : -1;
      pos = V(ZONE.x + side * 7000, ZONE.y + (i - (mates.length - 1) / 2) * 700, 5000);
      pos.z = Math.max(pos.z, this.terrain.height(pos.x, pos.y) + 1500); speed = 250; heading = me.tm ? 270 : 90;
    } else if (test) {
      // test flight: 7 km before the range, 1500 m above it, heading for it
      const s = this.testRange, dx = s.x - field.x, dy = s.y - field.y, dl = Math.hypot(dx, dy) || 1;
      pos = V(s.x - dx / dl * 7000, s.y - dy / dl * 7000, 0);
      pos.z = Math.max(this.terrain.height(s.x, s.y), this.terrain.height(pos.x, pos.y)) + 1500; speed = 230; heading = Math.atan2(dx, dy) / DEG;
    } else if (free) {
      // free flight (together with a friend): over the base, heading north
      pos = V(field.x, field.y + 2500, 0); pos.z = Math.max(1800, this.terrain.height(pos.x, pos.y) + 900); speed = 230;
    } else if (air && this.opts.quick && sc === 'waves') {
      // quick play (friends mode): inside the combat zone, heading north - the enemies come a few km ahead
      pos = V(ZONE.x + this.rnd.uniform(-2500, 2500), ZONE.y - ZONE.r * 0.5, 4200);
      pos.z = Math.max(pos.z, this.terrain.height(pos.x, pos.y) + 1500); speed = 250;
    } else if (air && sc === 'front' && strikeStart(this)) {
      const a = strikeStart(this); pos = a.pos; heading = a.heading; speed = 240;
    } else if (air && sc === 'front' && townHere(this)) {
      // over the town we defend, side by side, facing where they come from (front.js)
      const t = townHere(this), h = t.from * DEG, sl = this.net.active && room.me ? room.me.sl : 0, o = (sl % 2 ? 1 : -1) * Math.ceil(sl / 2) * 260;
      pos = V(t.x - Math.sin(h) * 3200 + Math.cos(h) * o, t.y - Math.cos(h) * 3200 - Math.sin(h) * o, 0); pos.z = Math.max(1500, this.terrain.height(pos.x, pos.y) + 1300); speed = 240; heading = t.from;
    } else if (air) {
      // between the base and the combat zone, heading for the zone
      const k = 0.45;
      pos = V(field.x + (ZONE.x - field.x) * k, field.y + (ZONE.y - field.y) * k, 4500);
      pos.z = Math.max(pos.z, this.terrain.height(pos.x, pos.y) + 1500); speed = 250;
      heading = Math.atan2(ZONE.x - pos.x, ZONE.y - pos.y) / DEG;
    } else if (this.opts.carrierStart && this.carrier.active !== false) {
      const [x, y, hdg] = this.carrier.catapult(this.net.active && room.me ? room.me.sl % 2 : 0);   // on catapult 1 (2 for a friend), facing the bow
      pos = V(x, y, 0); heading = hdg;
    } else {
      const [x, y, hdg] = field.startPosition();
      pos = V(x, y, 0); heading = hdg;
    }
    if (this.net.active && !pvp && room.me && !(this.opts.carrierStart && !air)) {
      // a room: in the air side by side in pairs, a row behind the other; on the runway one after the other
      const sl = room.me.sl, h = heading * DEG, lat = air ? (sl % 2 ? 1 : -1) * (NET_SIDE[sc] || 120) : 0, fwd = air ? -Math.floor(sl / 2) * 150 : sl * 70;
      pos = pos.clone(); pos.x += Math.cos(h) * lat + Math.sin(h) * fwd; pos.y += -Math.sin(h) * lat + Math.cos(h) * fwd;
    }
    // the hangar: engine-room upgrades, the paint scheme and the mods ride on the player's jet
    if (air && !test && (AIRCRAFT[this.opts.aircraft] || {}).heavy) { pos = pos.clone ? pos.clone() : pos; pos.z += 3000; }          // (a bomber comes in high)
    const hg = this.hangar, base = AIRCRAFT[this.opts.aircraft] || TRAINERS[this.opts.aircraft] || AIRCRAFT.f16;
    const spec = this.opts.benchmark ? base : this.research.apply(hg.upgraded(base), this.opts.aircraft);   // research.js modifications
    const ac = new Aircraft(spec, `Te (${spec.callsign} 1)`, 'blue', pos, heading, speed, { isPlayer: true, livery: 'viper', lockAssist: true,
      missiles: missilesFor(spec, false), loadout: spec.trainer || spec.heavy ? 'default' : this.agWanted() ? agLoadout(spec, typeof this.opts.agLoad === 'string' ? this.opts.agLoad : null) || 'default' : this.opts.loadout || 'default', rnd: rng(Math.floor(this.rnd() * 1e9)),
      outfit: hg.pilotSkin, skin: paintSkin(loadPaint()) || (this.opts.jetSkins && this.opts.jetSkins[this.opts.aircraft] ? paintSkin(this.opts.jetSkins[this.opts.aircraft]) : null) || hg.skin, blastMult: hg.modOn('bigboom') ? 1.6 : 1, tracerColor: hg.modOn('tracer') ? [0.85, 0.4, 1, 0.45, 0.1, 0.7] : null });
    ac.gun.belt = BELTS[this.opts.belt] || BELTS.mixed;            // the ammunition belt chosen in the menu
    if (this.agWanted()) { const ks = ac.weaponKeys(); ac.select(ks.find((k) => ac.missileSpec(k).guided && ac.missileSpec(k).ag === 'missile') || ks.find((k) => ac.missileSpec(k).guided) || ks.find((k) => ac.missileSpec(k).ag === 'bomb') || ks.find((k) => ac.missileSpec(k).ag) || ac.selected); }
    this.cam.eye = (this.models.types[spec.model].eye || V(0, spec.length * 0.3, 1.2)).clone(); this.bombRun.reset(); if (this.pod.on) this.pod.toggle(false);
    this.cam.panel = this.models.types[spec.model].panel.clone();
    this.cam.panelFov = this.models.types[spec.model].panelFov;
    if (air) ac.controls.throttle = 0.95;
    else {
      ac.fm.placeOnGround(pos.x, pos.y, this.terrain.height(pos.x, pos.y), heading);
      ac.controls.throttle = 0;
      this.state.subBanner = this.opts.carrierStart && this.carrier.active !== false ? CAT_HINT : spec.noAB ? TAKEOFF_HINT_NOAB : TAKEOFF_HINT;
    }
    w.addAircraft(ac);
    this.player = ac; this.pilot = new PlayerPilot(ac); if (this.race && this.race.air) this.race.field(!this.net.active);
    this.transit = null; this.warp.reset();
    this.pilot.noInstructor = this.simMode;                    // simulator: the jet does what the stick says, nothing more
    this.cam.reset(ac);
    this.killCam = null; this.followM = null; this.threats.clear(); this.hitBy.clear();
    if (this.wingman && this.wingman.alive) this.wingman.pilot.lead = ac;
    else if (air && this.wantWingman()) this.spawnWingman();
    if (this.scenario === 'survival' && this.state.wave === 0) this.state.waveTimer = air ? 12 : FIRST_WAVE_DELAY;
    if (this.opts.quick && this.scenario === 'waves' && this.state.wave === 0 && !this.state.waveActive) this.state.waveTimer = Math.min(this.state.waveTimer, 4);
    this.autoRespawn = 0; this.assistState = null;
    if (this.opts.quick && !this.firstTips) {               // the four keys once, for a friend who never played
      this.firstTips = true;
      const t = this.race && this.race.air ? (this.touchOn() ? 'Bal kar: kormány  ·  repülj a kapuk között és a hidak alatt!' : 'Egér: arra fordul a gép  ·  Shift / Z: gáz  ·  repülj a kapuk között és a hidak alatt!') : spec.heavy ? (this.touchOn() ? 'Bal kar: kormány  ·  NÉZET: célzókamera  ·  BOMBA (tartsd): mind más célra  ·  FLARE, ha rakéta jön' : 'Egér: arra fordul a gép  ·  V: célzókamera  ·  Szóköz (tartsd): bombák, mind más célra  ·  X: flare, ha rakéta jön')
        : this.touchOn() ? 'Bal kar: kormány  ·  ÁGYÚ  ·  RAKÉTA (ha zöld a jel)  ·  FLARE, ha rakéta jön'
        : 'Egér: arra fordul a gép  ·  Bal klikk: ágyú  ·  Szóköz: rakéta (ha zöld a jel)  ·  X: flare, ha rakéta jön';
      this.hud.message(t, 'good', 9, 'tips');
    }
  }
  wantWingman() { return !!this.opts.wingman && !this.opts.tutorial && this.scenario !== 'duel' && this.scenario !== 'race' && this.scenario !== 'canyon' && this.scenario !== 'tube' && this.scenario !== 'free' && this.scenario !== 'pvp' && this.scenario !== 'test' && !this.opts.benchmark && !this.net.active; }
  // ---------------------------------------------------------------- ground attack (ground.js)
  // strike: target areas one after the other; test flight: a range near the base whose targets do not shoot
  setupGround() {
    const sc = this.scenario, field = this.terrain.airfield;
    this.testRange = null; this.drones = [];
    if ((sc !== 'strike' && sc !== 'test') || this.opts.tutorial) return;
    const skill = { easy: 0.25, normal: 0.55, hard: 0.8, ace: 1 }[this.opts.difficulty] ?? 0.55;
    const gf = this.world.ground = new GroundForces(this.terrain, Math.floor(this.rnd() * 1e9), { skill, passive: sc === 'test' });
    if (sc === 'test') {
      this.testRange = gf.addRange(field.x + (ZONE.x - field.x) * 0.3, field.y + (ZONE.y - field.y) * 0.3);   // marked in startTutorial
    } else this.state.waveTimer = 2;                 // the first area shows up at once
  }
  // a new target area in the combat zone; from the second one on, fighters guard it
  spawnStrike() {
    const st = this.state, gf = this.world.ground, r = this.rnd, p = this.player;
    st.wave++;
    gf.time = this.world.time; gf.prune(2);
    const a = r() * Math.PI * 2, d = ZONE.r * (0.25 + 0.35 * r());
    const site = st.site = gf.addStrikeArea(ZONE.x + Math.cos(a) * d, ZONE.y + Math.sin(a) * d, Math.min(2, st.wave - 1), { name: `${st.wave}. célterület` });
    this.nav.zone = { x: site.x, y: site.y, r: 2500, engage: 2500 + ENGAGE_MARGIN, label: 'CÉLTERÜLET' };
    st.waveActive = true; st.reserve = 0; st.spawned = st.spawned || 0;
    const fighters = st.wave >= 2 ? Math.min(st.wave - 1, 3) : 0;
    if (fighters) this.spawnEnemies(fighters, 0);
    const km = Math.hypot(site.x - p.pos.x, site.y - p.pos.y) / 1000;
    this.hud.message(`${st.wave}. CÉLTERÜLET (${km.toFixed(0)} km): harckocsioszlop, légvédelem, hangárok${fighters ? ` – ${fighters} vadász védi` : ''}. Pusztítsd el a tankokat, teherautókat és hangárokat!`, 'warn', 7);
  }
  // test flight: three drones circling the range (a new one comes when one is shot down), the targets stand up
  // again, the weapons and the fuel never run out
  testStep(dt) {
    const p = this.player, gf = this.world.ground, s = this.testRange;
    if (!gf || !s) return;
    this.drones = this.drones.filter((d) => d.alive || this.world.time - d.deathTime < 6);
    for (let i = this.drones.length; i < 3; i++) {
      const R = 2600 + i * 900, alt = this.terrain.height(s.x, s.y) + 1400 + i * 500, a = this.rnd() * Math.PI * 2;
      const pos = V(s.x + Math.cos(a) * R, s.y + Math.sin(a) * R, alt), dir = i % 2 ? -1 : 1;
      const spec = BANDITS[['su35', 'mig29', 'f16'][i]] || BANDITS.f16;
      const ac = new Aircraft(spec, `Céldrón ${i + 1}`, 'red', pos, Math.atan2(-Math.sin(a) * dir, Math.cos(a) * dir) / DEG, 210,
        { livery: 'viper', missiles: missilesFor(spec, true), loadout: {}, rnd: rng(Math.floor(this.rnd() * 1e9)) });
      new DronePilot(ac, s.x, s.y, R, alt, dir);
      this.world.addAircraft(ac); this.drones.push(ac);
    }
    for (const u of gf.units) if (u.deadAt !== null && this.world.time - u.deadAt > 20) gf.revive(u);
    if (!p.alive) return;
    p.invulnerable = this.opts.testDamage === 'off';
    p.gun.ammo = p.gun.spec.ammo; p.flares = p.spec.cm.flares; p.chaff = p.spec.cm.chaff;
    if (p.fm.fuel < p.spec.internalFuel * 0.5) p.fm.fuel = p.spec.internalFuel;
    for (const st of p.stations) {
      if (st.loaded && (!st.spec.rounds || st.rounds === st.spec.rounds)) { st.reload = undefined; continue; }
      st.reload = (st.reload ?? 1.5) - dt;
      if (st.reload <= 0) { st.loaded = true; st.rounds = st.spec.rounds || 0; st.reload = undefined; p.updateStores(); }
    }
  }
  // the target of a guided ground weapon: the one you look at, until you fix it (T) or let the weapon go
  agStep(dt) {
    const p = this.player, sp = p.selectedSpec;
    if (!sp || !sp.guided || !p.alive || p.onGround) { p.agTarget = null; p.agLock = false; return; }
    if (p.agTarget && p.agTarget.deadAt !== null) { p.agTarget = null; p.agLock = false; }
    this.agT = (this.agT || 0) - dt;
    if (p.agLock || this.agT > 0) return;
    this.agT = 0.12;
    const view = this.cam.cockpit || this.cam.freeLook ? V(0, 0, -1).applyQuaternion(this.cam.camera.quaternion) : p.forward;
    p.agTarget = pickTarget(sp, p, view, this.world, p.agTarget);
  }
  // a ground target destroyed: points for the player (and the wingman)
  groundKill(d) {
    const p = this.player, u = d.unit;
    if (u.team === 'blue') {                          // one of ours: lost in the battle, or by your own bomb
      if (d.killer === p) { this.addScore(-Math.round(u.def.score)); this.hud.popup(`−${Math.round(u.def.score)} SAJÁT EGYSÉG!`, 'rgba(255,90,70,0.95)'); this.hud.message('SAJÁT EGYSÉGET TALÁLTÁL EL! Vigyázz a kék jelekre!', 'bad', 5, 'ff'); }
      return;
    }
    if (d.killer === p) {
      const st = this.state, mult = { easy: 0.6, normal: 1, hard: 1.5, ace: 2 }[this.opts.difficulty] || 1, pts = Math.round(u.def.score * mult);
      st.groundKills = (st.groundKills || 0) + 1;
      const kp = this.scenario === 'test' ? 0 : KP_GROUND[u.kind] || 0;
      if (this.scenario !== 'test') { this.addScore(pts); this.research.add(kp); }
      this.hud.popup(`${this.scenario === 'test' ? '' : `+${pts} `}${u.def.name.toUpperCase()}${kp ? ` · +${kp} KP` : ''}`, 'rgba(255,140,64,0.95)');
      this.taskNote('ground', { kind: u.kind });
      this.sounds.play('splash', 0.45);
      const gf = this.world.ground, left = st.site ? gf.primaryLeft(st.site) : 0;
      if (this.scenario === 'strike' && left > 0 && u.def.primary) this.hud.message(`CÉL MEGSEMMISÍTVE – még ${left}`, 'good', 2, 'gk');
    } else if (d.killer === this.wingman && this.wingman) { this.addScore(25); this.hud.popup(`+25 KÍSÉRŐ: ${u.def.name}`, 'rgba(115,217,255,0.95)'); }
  }
  // ---------------------------------------------------------------- playing together (net.js, session.js)
  // the ghosts and the shared enemies (session.js); once a second the race progress
  // the room's scoreboard (kills / deaths per pilot): held key, a few seconds after a kill, when down or paused
  drawBoard() {
    const el = this.boardEl || (this.boardEl = $('scoreboard')), p = this.player;
    const on = this.net.active && !this.inMenu && !this.replay && (this.input.key('Backquote') || this.state.paused || (p && (!p.alive || p.ejected)) ||
      performance.now() - (this.net.boardAt || -1e9) < 4000);
    if (!on) { if (!el.hidden) el.hidden = true; return; }
    const rows = this.net.rows(), med = ['🥇', '🥈', '🥉'];
    const html = `<h3>Eredménytábla</h3><div class="r h"><span></span><span>pilóta</span><b>lelőtt</b><b>halál</b></div>` +
      rows.map((r, i) => `<div class="r${r.me ? ' me' : ''}"><span>${med[i] || i + 1 + '.'}</span><span class="t${r.tm}">${r.name.replace(/[<>&]/g, '')}</span><b>${r.k}</b><b>${r.d}</b></div>`).join('');
    if (html !== this.boardHtml) { this.boardHtml = html; el.innerHTML = html; }
    el.hidden = false;
  }
  netStep(dt) {
    this.net.step(dt);
    this.drawBoard();
    if (!this.net.active || !this.race) return;
    this.progT += dt;
    if (this.progT >= 1) { this.progT = 0; room.send(this.progress()); }
  }
  raceTime() { const r = this.race; return !r || !r.finished ? null : this.scenario === 'tube' ? r.finalTime : r.time; }
  progress() {
    const r = this.race;
    return { t: 'prog', n: r.next, total: r.total || r.rings.length, time: this.scenario === 'tube' ? r.clock : r.time, fin: this.raceTime() };
  }
  // the finishers so far, in order: where I am among them
  versus() {
    const mine = this.myFin;
    if (mine === null || mine === undefined || !this.net.active) return;
    const done = [];
    for (const [id, g] of this.net.prog) {
      const m = room.members.get(id);
      if (m && g.fin !== null && g.fin !== undefined && Number.isFinite(g.fin)) done.push({ n: m.n, t: g.fin });
    }
    if (!done.length) return;
    const key = `${mine}|${done.map((d) => d.t).join(',')}`;
    if (this.versusShown === key) return;
    this.versusShown = key;
    const all = [...done, { n: 'te', t: mine, me: true }].sort((a, b) => a.t - b.t), place = all.findIndex((d) => d.me) + 1;
    this.hud.message(`${place}. HELY (${all.length} célba ért): ${all.slice(0, 4).map((d, i) => `${i + 1}. ${d.n} ${fmtTime(d.t)}`).join(' · ')}`, place === 1 ? 'good' : 'warn', 10, 'versus');
    if (place === 1) this.sounds.play('medal', 0.6);
  }
  // the friends' race standing for the mode line
  friendLine() {
    if (!this.net.active) return '';
    const others = room.others;
    if (!others.length) return ' · egyedül a szobában';
    const parts = others.slice(0, 3).map((m) => {
      const g = this.net.prog.get(m.id);
      return `${m.n} ${!g ? '…' : g.fin !== null && g.fin !== undefined ? fmtTime(g.fin) : `${Math.min(g.n, g.total)}/${g.total}`}`;
    });
    return ` · ${parts.join(' · ')}${others.length > 3 ? ` · +${others.length - 3}` : ''}`;
  }
  // the wingman joins behind and to the right of the player (same type, the weaker AI airframe and missiles)
  spawnWingman() {
    const p = this.player, spec = p.spec.heavy ? BANDITS.f15 : BANDITS[p.spec.id] || BANDITS[p.spec.model] || BANDITS.f16;          // (a bomber gets a fighter escort)
    const fwd = norm(V(p.forward.x, p.forward.y, 0), V(0, 1, 0)), right = V(fwd.y, -fwd.x, 0);
    const pos = add(add(p.pos, mul(fwd, -260)), mul(right, 170));
    pos.z = Math.max(p.pos.z + 20, this.terrain.height(pos.x, pos.y) + 300);
    const loadout = spec.id === 'f16' ? 'default' : buildLoadout(spec, 2, 4).layout;
    const ac = new Aircraft(spec, `${spec.callsign} 2 (kísérő)`, 'blue', pos, Math.atan2(fwd.x, fwd.y) / DEG, Math.max(200, p.speed),
      { livery: 'viper', missiles: missilesFor(spec, true), loadout, rnd: rng(Math.floor(this.rnd() * 1e9)) });
    new WingmanPilot(ac, p);
    this.world.addAircraft(ac);
    this.wingman = ac;
    this.hud.message(`KÍSÉRŐ CSATLAKOZOTT - ${ac.name}`, 'good', 3);
    this.voice.say('wing', 'Two, in position.', 5);
  }

  // a wave appears in the combat zone, on its far side from the player, facing the player's way in
  spawnWave() {
    const st = this.state, p = this.player, r = this.rnd;
    if (this.scenario === 'duel') { this.spawnDuel(); return; }
    if (this.scenario === 'strike' && this.world.ground) { this.spawnStrike(); return; }
    st.wave++;
    if (this.wantWingman() && (!this.wingman || !this.wingman.alive)) this.spawnWingman();
    this.career.best('bestWave', st.wave);
    if (st.wave >= 5) this.medal('wave5');
    this.taskNote('wave', { wave: st.wave, scen: this.scenario });
    if (this.scenario === 'survival') { this.career.best('bestSurvival', st.wave); if (st.wave >= 4) this.medal('survivor'); }
    // what kind of wave (arcade.js): the boss every fifth, now and then bombers, stealth, an ambush, an escort, the night
    const plain = this.tutorial || this.opts.benchmark;
    const inZone = Math.hypot(this.nav.zone.x - p.pos.x, this.nav.zone.y - p.pos.y) < this.nav.zone.engage - 5000;
    let mod = plain ? null : pickWaveMod(st.wave, { net: this.net.active, rnd: r, last: this.lastMod });
    if (mod === 'ambush' && !inZone && !this.opts.quick) mod = 'stealth';
    this.waveMod = mod; this.lastMod = mod;
    const stealthy = STEALTH_TYPES.filter((k) => BANDITS[k]);
    this.spawnOpts = { types: mod === 'stealth' && stealthy.length ? stealthy : null, behind: mod === 'ambush' };
    const count = Math.min(this.opts.enemies + st.wave - 1, MAX_ENEMIES), now = Math.min(count, MAX_ACTIVE);
    st.reserve = count - now; st.reserveT = 0; st.spawned = 0;
    const before = new Set(this.world.aircraft);
    this.spawnEnemies(now, 0);
    if (this.spawnOpts) this.spawnOpts.behind = false;                       // the reinforcements come the usual way
    const fresh = this.world.aircraft.filter((a) => !before.has(a) && a.team === 'red');
    // a named ace: the boss wave, the nemesis back for revenge, now and then by chance
    const nem = this.nemesis && st.wave > this.nemesis.wave ? this.nemesis : null;
    if (!plain && fresh.length && (mod === 'boss' || nem || (st.wave >= 3 && r() < 0.12))) this.makeWaveAce(fresh[0], mod === 'boss', nem ? nem.ace : null);
    if (mod === 'bombers') this.spawnBombers(2);
    if (mod === 'escort') this.spawnEscort();
    if (mod === 'night') this.nightRaid(true);
    st.waveActive = true;
    // the AWACS calls the new group: bearing, range, height, aspect (radio.js picture)
    if (!this.tutorial && !this.opts.benchmark) this.radio.say('awacs', this.radio.picture(), 2500);
    const toZone = Math.max(0, Math.hypot(ZONE.x - p.pos.x, ZONE.y - p.pos.y) - ZONE.r);
    const info = mod ? WAVE_MODS[mod] : null;
    if (!plain) this.hud.splash(`${st.wave}. HULLÁM`, info ? `${info.name} – ${info.sub}` : `${count} ellenség`, mod === 'boss' ? 3 : mod ? 2 : 1);
    if (info && !plain) this.sounds.play('rwr_new', 0.35);
    this.hud.message(`${st.wave}. HULLÁM - ${count} ellenség${st.reserve ? ` (egyszerre ${now}, a többi erősítésként jön)` : ''}${this.opts.quick ? '' : ' a harci zónában'}${toZone > 1000 && !this.opts.quick ? ` (${(toZone / 1000).toFixed(0)} km)` : ''}`, 'warn', 5);
  }
  // ---------------------------------------------------------------- the waves' extras (arcade.js, aces.js)
  // an enemy jet becomes a named ace: tougher, the sharpest pilot, his own paint, a bounty, a voice on the radio
  makeWaveAce(ac, boss, again) {
    const used = this.acesSeen || (this.acesSeen = new Set());
    const ace = again || ACES.find((a) => !used.has(a.id)) || ACES[Math.floor(this.rnd() * ACES.length)];
    used.add(ace.id);
    const diff = this.opts.difficulty || 'normal', tough = { easy: 1.3, normal: 1.5, hard: 1.7, ace: 1.9 }[diff] || 1.5;
    makeAce(ac, ace, { toughness: boss ? tough + 0.2 : tough });
    new AIPilot(ac, diff === 'easy' ? 'hard' : 'ace', { ...this.nav.zone, safe: this.nav.base });
    ac.bounty = (boss ? 1000 : 500) + (again ? 250 : 0);
    this.radio.names.ace = `★ ${ace.name.toUpperCase()}`;
    this.radio.say('ace', again ? pickLine(TAUNT.back) : ace.hello, 3200);
    this.hud.message(`★ ${again ? 'VISSZATÉRT' : 'ÁSZ A LÉGTÉRBEN'}: ${ace.name} (${ac.spec.short}) – vérdíj ${ac.bounty} pont`, 'warn', 7, 'ace');
  }
  // two bombers on a straight line for the base: shoot them down before they are over it
  spawnBombers(n) {
    const p = this.player, f = this.terrain.airfield, spec = BANDITS.bomber;
    if (!spec) return;
    const fwd = norm(V(p.forward.x, p.forward.y, 0), V(0, 1, 0)), lim = this.terrain.half - 6000;
    const from = this.opts.quick ? add(V(p.pos.x, p.pos.y, 0), mul(fwd, 9000)) : add(V(ZONE.x, ZONE.y, 0), mul(norm(V(ZONE.x - f.x, ZONE.y - f.y, 0)), ZONE.r * 0.5));
    for (let i = 0; i < n; i++) {
      const pos = V(clamp(from.x + (i - 0.5) * 1800, -lim, lim), clamp(from.y + (i - 0.5) * 900, -lim, lim), 0);
      pos.z = Math.max(5200, this.terrain.height(pos.x, pos.y) + 2500);
      const away = norm(V(f.x - pos.x, f.y - pos.y, 0));
      const route = [V(f.x, f.y, pos.z), V(clamp(f.x + away.x * 40000, -lim, lim), clamp(f.y + away.y * 40000, -lim, lim), pos.z)];
      const ac = new Aircraft(spec, `Bombázó ${i + 1}`, 'red', pos, Math.atan2(away.x, away.y) / DEG, 160, { livery: 'viper', missiles: missilesFor(spec, true), loadout: 'default', rnd: rng(Math.floor(this.rnd() * 1e9)) });
      new RoutePilot(ac, route, 0.7); ac.passive = true; ac.raider = true; ac.specKey = 'bomber';
      this.world.addAircraft(ac);
    }
  }
  // a friendly transport flies across the fight: the enemy goes for it too
  spawnEscort() {
    const p = this.player, spec = BANDITS.liner;
    if (!spec) return;
    const lim = this.terrain.half - 6000, fwd = norm(V(p.forward.x, p.forward.y, 0), V(0, 1, 0)), side = V(fwd.y, -fwd.x, 0);
    let start, end;
    if (this.opts.quick) { start = add(V(p.pos.x, p.pos.y, 0), mul(side, 2500)); end = add(start, mul(fwd, 36000)); }
    else { const z = V(ZONE.x, ZONE.y, 0), dir = norm(sub(z, V(p.pos.x, p.pos.y, 0)), V(0, 1, 0)); start = sub(z, mul(dir, 20000)); end = add(z, mul(dir, 22000)); }
    for (const q of [start, end]) { q.x = clamp(q.x, -lim, lim); q.y = clamp(q.y, -lim, lim); q.z = Math.max(3800, this.terrain.height(q.x, q.y) + 1800); }
    const d = norm(sub(end, start));
    const ac = new Aircraft(spec, 'Szállítógép', 'blue', start, Math.atan2(d.x, d.y) / DEG, 150, { livery: 'viper', missiles: missilesFor(spec, true), loadout: 'default', rnd: rng(Math.floor(this.rnd() * 1e9)) });
    new RoutePilot(ac, [end], 0.62); ac.tag = 'SZÁLLÍTÓGÉP'; ac.escortee = true;
    this.world.addAircraft(ac);
    this.escortAc = ac; this.escortEnd = end;
    this.radio.say('awacs', `${this.radio.callsign}, Magic, a transport is crossing your area. Keep the bandits off it!`, 1500);
  }
  escortDone(ok) {
    const ac = this.escortAc;
    this.escortAc = null;
    if (ok) {
      this.addScore(400); this.hud.popup('SZÁLLÍTÓ BIZTONSÁGBAN +400', 'rgba(115,217,255,0.95)'); this.sounds.play('medal', 0.6);
      this.stats.moment(400, 'A szállítógép épségben átjutott');
      if (ac) this.world.aircraft = this.world.aircraft.filter((a) => a !== ac);
    } else this.hud.message('A SZÁLLÍTÓGÉPET LELŐTTÉK', 'bad', 5, 'escort');
  }
  // the night raid: the picture goes dark for a moment, and it is night until the wave is over
  nightRaid(on) {
    const v = this.view, fade = $('fade');
    if (on && (v.timeOfDay === 'night' || this.waveNight)) return;
    if (!on && !this.waveNight) return;
    const to = on ? 'night' : this.waveNight;
    if (on) this.waveNight = v.timeOfDay || 'day'; else this.waveNight = null;
    if (fade) fade.classList.add('on');
    setTimeout(() => {
      v.setTimeOfDay(to);
      if (fade) fade.classList.remove('on');
      this.hud.message(on ? 'LESZÁLLT AZ ÉJ – figyeld a radart' : 'HAJNALODIK – vége az éjszakai rohamnak', 'info', 4, 'night');
    }, 700);
  }
  // the end of a wave: the escort made it, the day comes back
  waveEnd() {
    if (this.escortAc && this.escortAc.alive) this.escortDone(true);
    this.nightRaid(false);
    this.waveMod = null; this.spawnOpts = null; this.stats.waves++;
  }
  // every frame: the bombers over the base, the transport at the end of its way
  waveExtras() {
    const f = this.terrain.airfield, st = this.state;
    for (const a of this.world.aircraft) {
      if (!a.raider || !a.alive || Math.hypot(a.pos.x - f.x, a.pos.y - f.y) > 4500) continue;
      this.world.emit('explosion', { pos: V(f.x + 300, f.y + 200, f.elevation), size: 3, ground: true, kind: 'strike' });
      this.world.aircraft = this.world.aircraft.filter((x) => x !== a); a.alive = false;
      st.score = Math.max(0, st.score - 250);
      this.hud.popup('BOMBÁZÓ ÁTJUTOTT −250', 'rgba(255,90,70,0.95)');
      this.hud.message('A BOMBÁZÓ ÁTJUTOTT – bombák a bázison!', 'bad', 4, 'bomb');
      this.radio.say('awacs', `${this.radio.callsign}, Magic, a bomber got through! Home plate is hit.`, 300);
    }
    const e = this.escortAc;
    if (e) {
      if (!e.alive) this.escortDone(false);
      else if (Math.hypot(e.pos.x - this.escortEnd.x, e.pos.y - this.escortEnd.y) < 3000) this.escortDone(true);
    }
  }
  // what makes a kill special (arcade.js feats)
  featContext(d, v) {
    const p = this.player, st = this.state, dist = len(sub(v.pos, p.pos)), gun = isGun(d.weapon);
    const agl = p.pos.z - this.terrain.height(p.pos.x, p.pos.y);
    const tgt = v.pilot && v.pilot.target;
    const save = !!(tgt && tgt !== p && tgt.team === p.team && tgt.alive && len(sub(tgt.pos, v.pos)) < 6000);
    const danger = p.hp < p.spec.hp * 0.3 || this.world.missiles.some((m) => m.alive && m.guidedTarget === p && len(sub(m.pos, p.pos)) < 3500);
    const last = !gun && d.weapon !== 'crash' && p.weaponKeys().length > 0 && p.weaponKeys().every((k) => p.missileSpec(k).ag || p.missileCount(k) === 0);
    const ace = isAce(v) ? `★ ${(v.ace ? v.ace.name : v.name.split(' (')[0].replace('★ ', '')).toUpperCase()} LELŐVE` : null;
    const revenge = !!v && (this.lastKiller === v || !!(v.ace && this.nemesis && this.nemesis.ace && this.nemesis.ace.id === v.ace.id));
    return { first: st.kills === 1, revenge, save, danger, long: !gun && d.weapon !== 'crash' && dist >= 12000, dist, knife: gun && dist <= 350,
      low: agl < 150 && !p.onGround, last, ace, bounty: v.bounty || (ace ? 500 : 0), bomber: !!(v.raider || v.spec.bomber) };
  }
  // the pilot level (arcade.js): every point scored is XP; a level-up pays KP
  gainXp(n) {
    if (n <= 0 || this.tutorial || this.opts.benchmark || this.opts.lobby || this.scenario === 'test') return;
    const c = this.career.data, before = levelOf(c.xp || 0).level;
    c.xp = (c.xp || 0) + n; this.stats.xp += n;
    const lv = levelOf(c.xp);
    if (lv.level > before) {
      for (let L = before + 1; L <= lv.level; L++) { const kp = levelReward(L); this.research.add(kp); this.stats.levelUps.push({ level: L, kp, title: titleOf(L) }); }
      this.hud.showMedal({ name: `${lv.level}. SZINT – ${lv.title}`, desc: `+${levelReward(lv.level)} KP jutalom` }, '▲ SZINTLÉPÉS');
      this.sounds.play('medal', 0.8);
      this.career.save();
    }
  }
  summaryWorth() { return !this.tutorial && !this.opts.lobby && !this.opts.benchmark && this.scenario !== 'test' && this.stats && this.stats.worth && !this.stats.shown; }
  // the end of a match: the numbers, the best moment, the XP bar (arcade.js)
  showMatchSummary(onContinue, onAgain) {
    this.stats.shown = true;
    this.state.paused = true; this.showOverlay(null);
    if (document.pointerLockElement) document.exitPointerLock();
    this.career.save();
    const names = { waves: this.net.active ? 'Közös harc' : 'Hullámok', survival: 'Túlélés', front: 'Frontcsata', duel: 'Párbaj 1v1', pvp: 'Csapatharc', strike: 'Csapásmérés', race: 'Gyűrűverseny', canyon: 'Kanyonfutam', tube: 'Alagútfutam', free: 'Közös repülés' };
    showSummary({ st: this.stats, xp0: this.stats.xp0, xp1: this.career.data.xp || 0, score: this.state.score, mode: names[this.scenario] || 'Szabad játék', onContinue, onAgain });
  }
  // n enemies in a line across the combat zone (back: metres further away, for reinforcements)
  spawnEnemies(n, back) {
    const st = this.state, p = this.player, r = this.rnd;
    const behind = !!(this.spawnOpts && this.spawnOpts.behind && p && p.alive);          // the ambush: from behind the player
    const quick = (this.opts.quick || behind) && p && p.alive;
    const fwd = norm(V(p.forward.x, p.forward.y, 0), V(0, 1, 0));
    const from = behind ? mul(fwd, -1) : quick ? fwd : norm(V(ZONE.x - p.pos.x, ZONE.y - p.pos.y, 0), V(0, 1, 0));
    const center = quick ? add(V(p.pos.x, p.pos.y, 0), mul(from, (behind ? 5500 : 6500) + back * 0.3)) : add(V(ZONE.x, ZONE.y, 0), mul(from, ZONE.r * 0.35 + back));
    if (quick) { center.x = clamp(center.x, -36000, 36000); center.y = clamp(center.y, -36000, 36000); }
    const side = V(from.y, -from.x, 0), area = { ...this.nav.zone, safe: this.nav.base };
    for (let i = 0; i < n; i++) {
      const pos = add(center, mul(side, (i - (n - 1) / 2) * (quick ? 1600 : 3500) + r.uniform(-800, 800)));
      if (quick) pos.z = clamp(p.pos.z + r.uniform(-600, 600), this.terrain.height(pos.x, pos.y) + 1200, 8000);
      if (!quick) pos.z = Math.max(r.uniform(3000, 7500), this.terrain.height(pos.x, pos.y) + 1500);
      const heading = Math.atan2(-from.x, -from.y) / DEG + r.uniform(-20, 20);
      const type = this.enemyType(r);
      const spec = BANDITS[type];
      const loadout = type === 'f16' || spec.proc ? 'default' : buildLoadout(spec, 2, 4).layout;
      const ac = new Aircraft(spec, `Bandita ${++st.spawned} (${spec.short})`, 'red', pos, heading, 240, { livery: 'viper', missiles: missilesFor(spec, true), loadout, rnd: rng(Math.floor(r() * 1e9)) });
      new AIPilot(ac, this.opts.difficulty, area);
      ac.specKey = type;                                   // a room sends it by this name (session.js)
      this.world.addAircraft(ac);
    }
  }
  // duel: one opponent 9 km ahead, head-on, same height; every round starts with a full jet
  spawnDuel() {
    const st = this.state, p = this.player, r = this.rnd;
    st.wave++;
    p.rearm(); p.repair(); p.fm.fuel = p.spec.internalFuel;
    for (const s of p.stations) s.reload = undefined;
    const fwd = norm(V(p.forward.x, p.forward.y, 0), V(0, 1, 0));
    const pos = add(p.pos, mul(fwd, 9000));
    pos.x = clamp(pos.x, -38000, 38000); pos.y = clamp(pos.y, -38000, 38000);
    pos.z = clamp(p.pos.z + r.uniform(-400, 400), this.terrain.height(pos.x, pos.y) + 1500, 9000);
    const type = this.enemyType(r);
    const spec = BANDITS[type];
    const loadout = type === 'f16' || spec.proc ? 'default' : buildLoadout(spec, 2, 4).layout;
    const ac = new Aircraft(spec, `Ellenfél (${spec.short})`, 'red', pos, Math.atan2(p.pos.x - pos.x, p.pos.y - pos.y) / DEG, 240,
      { livery: 'viper', missiles: missilesFor(spec, true), loadout, rnd: rng(Math.floor(r() * 1e9)) });
    new AIPilot(ac, this.opts.difficulty, null);
    ac.specKey = type;
    this.world.addAircraft(ac);
    st.waveActive = true;
    this.hud.message(`${st.wave}. PÁRBAJ - ${spec.short} szemből, 9 km`, 'warn', 4);
    this.voice.say('duel', 'Bandit, nose, five miles. Fight\'s on.', 3);
  }
  // the menu's enemy choice: any number of types, one is picked at random for every enemy; "by battle rating"
  // (specs.js BR): the types near the player's jet
  enemyType(r) {
    if (this.spawnOpts && this.spawnOpts.types) return this.spawnOpts.types[Math.floor(r() * this.spawnOpts.types.length)];
    const list = (this.opts.brMatch ? brFoes(this.opts.aircraft) : this.opts.enemyTypes || [this.opts.enemyType || 'f16']).filter((k) => BANDITS[k]);
    return list.length ? list[Math.floor(r() * list.length)] : 'f16';
  }
  enemiesAlive() { return this.world.aircraft.filter((a) => a.team !== 'blue' && a.alive); }

  // ------------------------------------------------------------------ input
  canAct() { return !this.state.paused && this.player && this.player.alive; }
  onKey(k) {
    if (this.replay) { this.replayKey(k); return; }
    if (this.photo) { this.photoKey(k); return; }
    if (this.inMenu) return;                          // the main menu is open: its buttons do the work
    if (this.tutorial && this.tutorial.onKey && !this.state.paused && this.tutorial.onKey(k)) return;
    if (this.walking) {                               // on foot: E uses what is near, Esc = menu
      if (k === 'e' && !this.state.paused) { this.base.interact(); return; }
      if (k === 'Escape') { if (!this.state.paused) { if (this.opts.lobby && this.onLobbyEsc) this.onLobbyEsc(); else this.pause(); } return; }
      if (k === 'h' || k === 'F1') { this.toggleHelp(); return; }
      if (k === 'i' && !this.state.paused) { this.radioDown = true; this.radio.keyDown(); return; }
      if (k === 'Enter' || k === 'NumpadEnter') { if (this.tutorial) this.tutorial.enter(); return; }
      return;
    }
    if (k === 'h' || k === 'F1') { this.toggleHelp(); return; }
    if (k === 'Escape') { if (!this.state.paused) this.pause(); return; }
    if (k === 'F2') { this.startPhoto(); return; }
    if (k === 'p') { if (this.state.paused) this.resume(); else this.pause(); return; }
    if (k === 'Enter' || k === 'NumpadEnter') { if (this.tutorial) this.tutorial.enter(); else this.respawn(); return; }
    if (k === 'm') { this.hud.markers = !this.hud.markers; return; }
    if (k === 'i' && !this.state.paused) { this.radioDown = true; this.radio.keyDown(); return; }
    if (k === 'eject' && !this.state.paused) { this.ejectHandle(); return; }
    if (k === 'o' && this.canAct()) {
      if (!this.hangar.modOn('bullettime')) this.hud.message('Bullet time: a Hangárban vehető meg (mod)', 'info', 2, 'bt');
      else if (this.net.active) this.hud.message('Bullet time: közös meccsben nem megy (a többiek ideje nem lassul)', 'info', 2, 'bt');
      else if (this.bt.active > 0) this.bt.active = 0;
      else if (this.bt.charge >= 1) { this.bt.active = 4; this.bt.charge = 0; this.hud.message('BULLET TIME', 'warn', 1.5, 'bt'); }
      else this.hud.message(`Bullet time töltődik: ${Math.round(this.bt.charge * 100)}%`, 'info', 1.2, 'bt');
      return;
    }
    if (this.simMode && (k === 'u' || k === 'v') && !(this.player && this.player.spec.heavy)) { this.hud.message('SZIMULÁTOR: csak kabinnézet', 'info', 1.5, 'sim'); return; }
    if (k === 'u') {
      this.missileCam = !this.missileCam; this.followM = null;
      this.hud.message(this.missileCam ? 'RAKÉTAKAMERA BE - a kilőtt rakétát követi (U = ki)' : 'RAKÉTAKAMERA KI', 'info', 2, 'mcam');
      return;
    }
    if (k === '6') { if (!this.state.paused && this.player && this.player.alive) this.pod.cycle(); return; }
    if (k === 'v' && this.player && this.player.spec.heavy && !this.simMode) {          // a bomber's views: outside, the targeting camera, the flight deck
      if (this.state.paused || !this.player.alive) return;
      if (this.pod.on) { this.pod.toggle(false); this.cam.cockpit = true; this.cam.panelLook = false; this.hud.message('PILÓTAFÜLKE (V: külső nézet)', 'info', 1.6, 'pod'); }
      else if (this.cam.cockpit) { this.cam.cockpit = false; this.cam.panelLook = false; } else this.pod.toggle(true);
      return;
    }
    if (k === 'v') { if (this.pod.on) this.pod.toggle(false); this.cam.cockpit = !this.cam.cockpit; this.cam.panelLook = false; return; }
    if (k === 'n') {
      if (this.pod.on) this.pod.toggle(false);
      if (!this.cam.cockpit) { this.cam.cockpit = true; this.cam.panelLook = true; } else this.cam.panelLook = !this.cam.panelLook;
      return;
    }
    if (k === 'j' || k === 'k' || k === 'l') {
      const vis = this.view.visuals.get(this.player);
      const page = vis && vis.displays ? vis.displays.cycle({ j: 'left', k: 'right', l: 'center' }[k]) : null;
      if (page) this.hud.message(`KIJELZŐ: ${page}`, 'info', 1, 'mfd');
      return;
    }
    if (!this.canAct()) return;
    if (k === 'shift') { this.throttleStep(1); return; }
    if (k === 'z' || k === 'control') { this.throttleStep(-1); return; }
    const p = this.player, msg = (t, l = 'info', d = 1.5) => this.hud.message(t, l, d);
    switch (k) {
      case 'Space': {
        if (this.bombRun.press()) break;                   // a bomber: the doors, then bombs while it is held
        const m = p.fireMissile(this.world);
        if (m && m.ag) msg(m.ag === 'bomb' ? (m.pending ? 'BOMBA – nyílik a fegyvertér' : 'BOMBA LEOLDVA') : 'RAKÉTÁK!', 'info', 1);
        else if (m) msg(m.pending ? `${m.spec.guidance === IR ? 'FOX 2' : 'FOX 3'} - fegyvertér nyílik` : m.spec.guidance === IR ? 'FOX 2' : 'FOX 3');
        break;
      }
      case 'f':
        if (!p.selectedSpec || p.selectedSpec.guidance !== IR) p.select('AIM-9M');
        if (p.irSeeker.locked) { p.toggleIrLock(this.world); msg('KERESŐ ELENGEDVE', 'info', 1.2); }
        else if (p.toggleIrLock(this.world)) msg('SEEKER LOCK - Space: indítás', 'good');
        else msg('Nincs ellenség az orr előtt (±30°)', 'warn');
        break;
      case 't': {
        // lock the enemy closest to where you are looking (mouse aim, or free look)
        const view = V(0, 0, -1).applyQuaternion(this.cam.camera.quaternion);
        if (p.selectedSpec && p.selectedSpec.guided) {          // a guided ground weapon: hold / let go of its target
          if (p.agLock) { p.agLock = false; msg('CÉL ELENGEDVE', 'info', 1.2); }
          else { const u = pickTarget(p.selectedSpec, p, view, this.world); if (u) { p.agTarget = u; p.agLock = true; msg(`CÉL RÖGZÍTVE: ${(u.name || u.def.name).toUpperCase()}`, 'good', 1.8); } else msg('Nincs földi cél a nézési irányban', 'warn', 1.6); }
          break;
        }
        const res = p.radar.quickLock(this.world, view);
        const t = { unlocked: ['UNLOCK', 'info'], locking: ['LOCKOLÁS...', 'info'], keep: ['Nincs másik cél', 'info'],
          none: ['Nincs cél a nézési irányban - fordulj felé', 'warn'] }[res];
        if (t) msg(t[0], t[1], 1.6);
        break;
      }
      case 'y': p.radar.cycleTarget(); break;
      case 'r': p.radar.togglePower(); msg(`RADAR ${p.radar.on ? 'BE' : 'KI'}`, 'info', 1.2); break;
      case '1': if (p.select('AIM-9M')) msg('AIM-9M', 'info', 1); break;
      case '2': if (p.select('AIM-120A')) msg('AIM-120A', 'info', 1); break;
      case '3': {                     // bombs <-> rockets
        const ags = p.weaponKeys().filter((k) => p.missileSpec(k).ag);
        if (!ags.length) { msg('Ezen a gépen nincs bomba vagy rakéta (Csapásmérés vagy Tesztrepülés)', 'warn'); break; }
        const next = ags[(ags.indexOf(p.selected) + 1) % ags.length];
        if (p.select(next)) msg(`${p.missileSpec(next).label || next}  (${p.missileCount(next)})`, 'info', 1.2);
        break;
      }
      case 'Tab':
        if (p.toggleExtreme()) msg(p.extreme ? 'EXTRÉM MÓD BE - tolóerő-vektorálás, 9 G, teljes húzás = Cobra' : 'EXTRÉM MÓD KI', p.extreme ? 'warn' : 'info', 2.5);
        else if (p.spec.tvcAlways) msg('F-22: a tolóerő-vektorálás mindig be van kapcsolva', 'info');
        else msg('Ezen a gépen nincs tolóerő-vektorálás (F-16 és F-15 ACTIVE)', 'warn');
        break;
      case '4': this.warp.cycle(); break;
      case '5': this.toggleTransit(); break;
      case 'g':
        if (p.toggleGear()) msg(`FUTÓMŰ ${p.fm.gearDown ? 'KI' : 'BE'}`);
        else msg('A földön nem húzható be a futómű', 'warn');
        break;
    }
  }
  applyInput(dt) {
    const inp = this.input, p = this.player, c = p.controls, cam = this.cam;
    const [dx, dy] = inp.takeDelta();
    // outside: the mouse moves the aim circle and the jet points its nose there.  In the cockpit the mouse
    // is the control stick itself (push = nose down, pull = nose up, sideways = roll), seen from the seat.
    const joystick = cam.cockpit && !cam.freeLook;
    if (joystick) this.flyStick(dt, dx, dy);
    else if (this.locked) cam.mouseDelta(dx, dy);
    else if (inp.inside && !this.state.paused && !this.touchOn()) {
      // no pointer lock (e.g. blocked by the page): the cursor works as a joystick around the screen centre
      const dz = (v) => (Math.abs(v) < 0.06 ? 0 : (v - Math.sign(v) * 0.06) / 0.94);
      const k = cam.sensitivity / SENS_BASE;
      cam.rotate(-dz(inp.mx) * 95 * k * dt, -dz(inp.my) * 70 * k * dt * (cam.invertY ? -1 : 1));
    }
    const pad = this.pad.connected ? this.pad : null;
    if (pad) {
      cam.setFreeLook(pad.held(PAD.L3));
      cam.rotate(-pad.rx * 110 * dt, -pad.ry * 80 * dt * (cam.invertY ? -1 : 1));
    }
    const tc = this.touchOn() ? this.touch : null;
    if (tc && !joystick) cam.rotate(-tc.stick.x * 120 * dt, -tc.stick.y * 85 * dt * (cam.invertY ? -1 : 1));
    this.pilot.aim = cam.aimDirection();
    this.pilot.pitch = inp.axis('s', 'w');      // S = nose up (pull), W = nose down (push)
    this.pilot.roll = inp.axis('d', 'a');
    this.pilot.yaw = inp.axis('e', 'q');
    if (joystick) {
      const dz = (v) => (Math.abs(v) < STICK_DEADZONE ? 0 : (v - Math.sign(v) * STICK_DEADZONE) / (1 - STICK_DEADZONE));
      if (this.pilot.pitch === null) this.pilot.pitch = dz(this.stick.y);
      if (this.pilot.roll === null) this.pilot.roll = dz(this.stick.x);
    } else { this.stick.x = 0; this.stick.y = 0; }
    if (tc && joystick && (tc.stick.x || tc.stick.y)) { this.pilot.pitch = tc.stick.y; this.pilot.roll = tc.stick.x; }
    cam.stick = joystick ? this.stick : null;
    if (pad && (pad.lx || pad.ly)) {            // left stick: direct control, stick back = nose up
      if (this.pilot.pitch === null) this.pilot.pitch = pad.ly;
      if (this.pilot.roll === null) this.pilot.roll = pad.lx;
    }
    // flying with the keys: the mouse aim point rides on the nose, so letting go does not yank the jet back
    if (this.pilot.manual) cam.aim = qlook(p.forward);
    const rt = pad ? pad.value(PAD.RT) > 0.5 : false, lt = pad ? pad.value(PAD.LT) > 0.5 : false;
    if (pad && pad.pressed(PAD.RT)) this.throttleStep(1);
    if (pad && pad.pressed(PAD.LT)) this.throttleStep(-1);
    const tt = tc ? tc.takeThrottle() : null;
    if (tt !== null) c.throttle = tt;
    this.throttleInput(dt, inp.key('shift') || rt, inp.key('z') || inp.key('control') || lt);
    const brake = inp.key('b') || (pad && pad.held(PAD.DOWN)) || (tc && tc.hold.brake);
    c.airbrake = brake;
    c.brakes = brake && p.onGround;
    p.trigger = inp.mouse[0] || (pad && pad.held(PAD.RB)) || (tc && tc.hold.gun);
    p.cmHold = inp.key('x') || (pad && pad.held(PAD.LB)) || (tc && tc.hold.flare);
    if (!pad || !pad.held(PAD.L3)) cam.setFreeLook(inp.key('c') || inp.mouse[2]);
    if (this.opts.assist && !this.simMode) this.assistStep(dt);
    this.agStep(dt);
    this.bombRun.step(dt, inp.key('Space') || (pad && pad.held(PAD.A)) || (tc && tc.hold.fire));
    if (pad) {
      if (pad.pressed(PAD.A)) this.onKey('Space');
      if (pad.pressed(PAD.X)) this.onKey('t');
      if (pad.pressed(PAD.B)) this.onKey('f');
      if (pad.pressed(PAD.Y)) this.cycleWeapon(1);
      if (pad.pressed(PAD.UP)) this.onKey('g');
      if (pad.pressed(PAD.LEFT)) this.onKey('v');
      if (pad.pressed(PAD.RIGHT)) this.cam.zoom = (this.cam.zoom + 1) % 3;
      if (pad.pressed(PAD.R3)) this.onKey('m');
    }
  }

  // Easy controls (friends mode, "Könnyű irányítás"): keeps a beginner in the fight.  The jet pulls up before the
  // ground (looking 6 s ahead along the flight path), the throttle stays at full power (afterburner when slow, the
  // keys take over for 8 s whenever used), the tank never runs dry, the radar locks the enemy nearest to the aim
  // and the missile that fits the range is picked (the heat seeker inside 3.5 km, the radar missile beyond).
  assistStep(dt) {
    const p = this.player, c = p.controls, tr = this.terrain;
    if (!p.alive || p.onGround || p.ejected || this.tutorial) return;
    const a = this.assistState || (this.assistState = { lockT: 0, pull: false });
    const v = p.vel, air = this.race && this.race.air; if (air) this.race.help(this.pilot, 0.7, dt);
    let danger = !air && p.pos.z - tr.height(p.pos.x, p.pos.y) < 110 && v.z < 0;
    for (let t = 0.5; t <= 6 && !danger && !air; t += 0.5) {
      const x = p.pos.x + v.x * t, y = p.pos.y + v.y * t, z = p.pos.z + v.z * t;
      if (z - tr.height(x, y) < 60 + 12 * t) danger = true;
    }
    if (danger) {
      const f = p.forward, h = norm(V(f.x, f.y, 0), norm(V(v.x, v.y, 0), V(0, 1, 0)));
      const aim = norm(V(h.x, h.y, 0.6));
      this.pilot.aim = aim; this.pilot.pitch = null; this.pilot.roll = null; this.pilot.yaw = null;
      this.cam.aim = qlook(aim);
      if (!a.pull) this.hud.message('FEL! – a gép kihúzott a föld elől', 'warn', 1.8, 'assist');
      a.pull = true;
    } else a.pull = false;
    const inp = this.input;
    if (performance.now() - (this.thrPress || 0) > 8000 && !inp.key('shift') && !inp.key('z') && !inp.key('control')) {
      c.throttle = p.fm.ias < 150 && !p.spec.noAB ? MAX_AB : 1;
    }
    if (p.fm.fuel < p.spec.internalFuel * 0.3) p.fm.fuel = p.spec.internalFuel;
    a.lockT -= dt;
    if (a.lockT > 0) return;
    a.lockT = 0.4;
    const r = p.radar;
    if (r && !r.locked && !r.pending) r.quickLock(this.world, this.pilot.aim, 40);
    const t = r && (r.locked || r.pending);
    if (!t) return;
    if (p.selectedSpec && p.selectedSpec.ag) return;            // bombing: the pilot changes weapons himself (3)
    const d = len(sub(t.pos, p.pos)), keys = p.weaponKeys().filter((k) => p.missileCount(k) > 0 && !p.missileSpec(k).ag);
    const ir = keys.find((k) => p.missileSpec(k).guidance === IR), rad = keys.find((k) => p.missileSpec(k).guidance !== IR);
    const want = d < 3500 ? ir || rad : d > 4200 ? rad || ir : null;
    if (want && p.selected !== want) p.select(want);
  }

  // Mouse joystick for the cockpit.  The stick stays exactly where you put it - nothing pulls it back to the
  // middle, so a slow turn or a long hard break can be held as long as you want.  A small dead zone around
  // the centre makes neutral easy to find (the gauge shows it: the dot turns green there).
  flyStick(dt, dx, dy) {
    const s = this.stick, inp = this.input, cam = this.cam, inv = cam.invertY ? -1 : 1;
    if (this.locked) {
      const k = SENS_BASE * cam.stickSens * STICK_GAIN;
      s.x = clamp(s.x + dx * k, -1, 1); s.y = clamp(s.y + dy * k * inv, -1, 1);
    } else if (inp.inside && !this.state.paused && !this.touchOn()) {   // no pointer lock: the cursor's offset from the centre is the stick
      const dz = (v) => (Math.abs(v) < 0.04 ? 0 : (v - Math.sign(v) * 0.04) / 0.96);
      const k = 1.6 * cam.stickSens;
      s.x = clamp(dz(inp.mx) * k, -1, 1); s.y = clamp(dz(inp.my) * k * inv, -1, 1);
    }
  }

  // Throttle like a real lever with a MIL detent: a tap moves it 5 % (taken from the key event itself, so
  // even a very short tap counts), holding slews it 40 %/s.  Going up it stops at 100 % (MIL); the
  // afterburner needs a new press of Shift there.  Down from AB goes straight to MIL.
  throttleStep(dir) {
    const c = this.player.controls;
    this.thrPress = performance.now();
    if (dir > 0) {
      if (c.throttle >= 0.999) { if (c.throttle < MAX_AB && !this.player.spec.noAB) { c.throttle = MAX_AB; this.hud.message('UTÁNÉGETŐ BE', 'warn', 1.2, 'thr'); } }
      else c.throttle = Math.min(1, Math.floor(c.throttle * 20 + 1e-6) / 20 + 0.05);
    } else if (c.throttle > 1.001) { c.throttle = 1; this.hud.message('UTÁNÉGETŐ KI', 'info', 1.2, 'thr'); }
    else c.throttle = Math.max(0, Math.ceil(c.throttle * 20 - 1e-6) / 20 - 0.05);
  }
  throttleInput(dt, up, down) {
    const c = this.player.controls, dir = up && !down ? 1 : down && !up ? -1 : 0;
    if (!dir || performance.now() - (this.thrPress || 0) < 300) return;
    if (dir > 0 && c.throttle < 1) c.throttle = Math.min(1, c.throttle + THROTTLE_RATE * dt);
    else if (dir < 0) c.throttle = c.throttle > 1 ? 1 : Math.max(0, c.throttle - THROTTLE_RATE * dt);
  }

  // clear everything the match drew on the screen (the HUD canvas, messages, radio, scoreboard, overlays)
  wipeScreen() {
    if (this.replay) this.stopReplay(false);
    this.hud.messages = []; this.hud.killfeed = [];
    this.hud.clear();
    this.radio.log = []; this.radio.render(); this.radio.close();
    this.showOverlay(null);
    for (const id of ['scoreboard', 'replay']) { const el = $(id); if (el) el.hidden = true; }
    this.boardHtml = '';
  }
  // ------------------------------------------------------------ pause/help
  pause() {
    if (this.opts.lobby && this.walking && !this.inMenu && this.onLobbyEsc) { this.onLobbyEsc(); return; }   // Esc in the lobby: its menu
    this.state.paused = true;
    if (document.pointerLockElement) document.exitPointerLock();
    this.showOverlay(this.helpVisible || this.inMenu ? null : 'pause');
    const st = this.state;
    const lv = levelOf(this.career.data.xp || 0);
    $('pausestats').textContent = `${st.wave}. hullám · ${st.score} pont · lelőve ${st.kills} · halál ${st.deaths}` +
      (st.streak > 1 ? ` · sorozat ${st.streak}` : '') + ` · pilóta: ${lv.level}. szint (${lv.title}, ${Math.round(lv.frac * 100)}%)`;
    this.voice.stop();
  }
  resume() {
    this.inMenu = false;
    $('menu').hidden = true;
    const sm = $('summary'); if (sm) sm.hidden = true;
    this.helpVisible = false;
    this.state.paused = false;
    this.showOverlay(null);
    this.sounds.resume();
    this.input.takeDelta();
    const cv = $('view');
    cv.focus();
    if (this.touchOn()) { this.lockWanted = false; return; }     // touch: the buttons need the pointer free
    this.lockWanted = true;
    try {
      const r = cv.requestPointerLock && cv.requestPointerLock();
      if (r && r.catch) r.catch(() => { this.lockWanted = false; });
    } catch (e) { this.lockWanted = false; }
  }
  toggleHelp() {
    this.helpVisible = !this.helpVisible;
    if (this.helpVisible) { this.state.paused = true; if (document.pointerLockElement) document.exitPointerLock(); this.showOverlay('help'); }
    else this.showOverlay('pause');
  }
  showOverlay(which) {
    $('help').hidden = which !== 'help';
    $('pause').hidden = which !== 'pause';
  }
  cycleWeapon(dir) {
    if (!this.canAct()) return;
    const p = this.player;
    const keys = p.weaponKeys();
    const loaded = keys.filter((k) => p.missileCount(k) > 0);
    const list = loaded.length ? loaded : keys;
    if (!list.length) return;
    const i = list.indexOf(p.selected);
    const next = list[((i < 0 ? 0 : i + (dir > 0 ? 1 : -1)) % list.length + list.length) % list.length];
    if (next !== p.selected && p.select(next)) this.hud.message(`${next}  (${p.missileCount(next)})`, 'info', 1);
  }
  // Ctrl+E twice (like the real handle: a deliberate pull): the seat fires, the pilot comes down under the
  // parachute and lives; the jet flies on with nobody at the controls and is lost
  ejectHandle() {
    const p = this.player, now = performance.now();
    if (!p || !p.alive || p.ejected) return;
    if (p.onGround && p.speed < 30) { this.hud.message('A földön állva nem katapultálunk – szállj ki rendesen', 'info', 2, 'eject'); return; }
    if (!this.ejectArm || now - this.ejectArm > 2500) { this.ejectArm = now; this.hud.message('KATAPULTÁLÁS: Ctrl+E még egyszer!', 'warn', 1.5, 'eject'); return; }
    this.ejectArm = 0;
    p.ejected = true;
    p.pilot = { think() {}, fly() { p.controls.pitch = 0.05; p.controls.roll = 0; p.controls.yaw = 0; } };
    p.trigger = false;
    if (this.chute) this.chute.dispose();
    this.chute = new Parachute(this.view.scene, p.pos, p.vel, p.fm.up, this.hangar.pilotSkin);
    const st = this.state;
    st.banner = 'KATAPULTÁLTÁL!';
    st.subBanner = `A pilóta életben van – a ${p.spec.short} elveszett  ·  ${this.touchOn() ? 'Koppints' : 'Enter'}: új gép`;
    this.sounds.play && this.sounds.play('eject');
    this.radio.say('you', `${this.radio.callsign}, EJECTING, EJECTING!`);
    this.radio.say('awacs', `${this.radio.callsign}, Magic copies, good chute. Rescue is on the way.`, 4500);
    this.career.data.ejections = (this.career.data.ejections || 0) + 1;
    if (this.onEject) this.onEject(p);
  }
  respawn() {
    if (this.player && this.player.ejected) {
      const st = this.state;
      st.banner = st.subBanner = '';
      if (this.chute) { this.chute.dispose(); this.chute = null; }
      this.spawnPlayer();
      return;
    }
    if (this.race && this.race.finished) { this.state.banner = this.state.subBanner = ''; this.spawnPlayer(); return; }
    if (this.state.over) { this.career.data.matches++; this.newMatch(this.opts); this.resume(); return; }   // survival: a new game
    if (this.player && !this.player.alive) {
      const st = this.state;
      st.banner = st.subBanner = '';
      this.spawnPlayer();
    }
  }

  // ------------------------------------------------------------------ the transit autopilot (timewarp.js)
  // where the AWACS vector goes now: the activity's own (a career sortie: the fight, then home), else in the free
  // waves the combat zone while it is far (home, when the jet is empty or badly hurt)
  transitTarget() {
    const act = this.tutorial, p = this.player;
    if (act) return act.transitTarget ? act.transitTarget() : null;
    if (this.race || ['free', 'test', 'duel', 'pvp'].includes(this.scenario)) return null;
    const empty = p.stations.length && p.stations.every((s) => !s.loaded), hurt = p.hp < p.spec.hp * 0.5;
    if ((empty || hurt) && !this.enemiesAlive().length) {
      const g = this.opts.carrierStart && this.carrier.active !== false ? carrierGate(this.carrier) : finalGate(this.terrain.airfield);
      return Math.hypot(g.x - p.pos.x, g.y - p.pos.y) > 6000 ? g : null;
    }
    const z = this.nav.zone, d = Math.hypot(z.x - p.pos.x, z.y - p.pos.y);
    if (d - z.r < 6000) return null;
    const k = (d - z.r * 0.7) / d;
    return { x: p.pos.x + (z.x - p.pos.x) * k, y: p.pos.y + (z.y - p.pos.y) * k, z: Math.max(p.pos.z, 4500), r: 2500, name: z.label || 'HARCI ZÓNA' };
  }
  toggleTransit() {
    if (this.transit) { this.stopTransit('kézi vezérlés'); return; }
    const p = this.player;
    if (!this.canAct() || p.autopilot || p.onGround) { this.hud.message('ROBOTPILÓTA: most nem', 'warn', 2, 'ap'); return; }
    const to = this.transitTarget();
    if (!to) { this.hud.message('ROBOTPILÓTA: most nincs hova vinni – a cél közel van, vagy itt neked kell repülni', 'warn', 3, 'ap'); return; }
    const why = this.warp.blocked();
    if (why) { this.hud.message(`ROBOTPILÓTA: ${why}`, 'warn', 2.5, 'ap'); return; }
    const ap = new TransitPilot(p, to);
    this.transit = { ap, to, keep: p.pilot };
    p.pilot = ap; p.autopilot = ap;
    this.warp.set(4);
    const brg = String(Math.round(((Math.atan2(to.x - p.pos.x, to.y - p.pos.y) / DEG) + 360) % 360)).padStart(3, '0');
    const nm = Math.max(1, Math.round(Math.hypot(to.x - p.pos.x, to.y - p.pos.y) / 1852));
    this.radio.say('awacs', `${this.radio.callsign}, Magic, vector ${brg}, ${nm} miles.`, 500);
    this.hud.message(`ROBOTPILÓTA → ${to.name}  ·  egér vagy W/A/S/D = átveszed`, 'good', 4, 'ap');
  }
  stopTransit(why, level = 'info') {
    const tr = this.transit;
    if (!tr) return;
    this.transit = null;
    const p = this.player;
    if (p.pilot === tr.ap) p.pilot = tr.keep || this.pilot;
    if (p.autopilot === tr.ap) p.autopilot = null;
    if (p.alive) { this.cam.reset(p); if (this.pilot) this.pilot.aim = p.forward.clone(); }
    this.stick = { x: 0, y: 0, idle: 0 };
    this.warp.set(1);
    this.hud.message(`ROBOTPILÓTA KI – ${why}`, level, 3.5, 'ap');
  }
  // the pilot's hand on the stick (mouse, flight keys, the trigger, a pad's stick) takes the jet back
  transitInput() {
    const [dx, dy] = this.input.takeDelta(), inp = this.input, pad = this.pad.connected ? this.pad : null;
    const moved = Math.hypot(dx, dy) > 30 || ['w', 's', 'a', 'd', 'q', 'e'].some((k) => inp.key(k)) || inp.mouse[0]
      || (pad && (Math.abs(pad.lx) > 0.3 || Math.abs(pad.ly) > 0.3 || Math.abs(pad.rx) > 0.3 || Math.abs(pad.ry) > 0.3))
      || (this.touchOn() && (Math.abs(this.touch.stick.x) > 0.3 || Math.abs(this.touch.stick.y) > 0.3));
    if (moved) this.stopTransit('átvetted a gépet');
  }
  transitStep() {
    const tr = this.transit, p = this.player;
    if (!p.alive || p.ejected || p.autopilot !== tr.ap) { this.stopTransit('megszakadt', 'warn'); return; }
    const why = this.warp.blocked();
    if (why) { this.stopTransit(why, 'warn'); return; }
    if (tr.ap.arrived) this.stopTransit(`megérkeztél: ${tr.to.name}`, 'good');
  }
  // what the HUD shows about it: the factor, the autopilot's destination, and (now and then) that it is possible
  warpInfo(dt) {
    const p = this.player, w = this.warp;
    if (this.transit) { const t = this.transit.to; return { k: w.k, ap: t.name, km: Math.hypot(t.x - p.pos.x, t.y - p.pos.y) / 1000 }; }
    w.hintT = (w.hintT || 0) - dt;
    if (w.hintT <= 0) {
      w.hintT = 0.5;
      w.hint = w.k === 1 && !this.inMenu && p.alive && !p.onGround && !w.blocked() ? (this.transitTarget() ? 'both' : 'warp') : null;
    }
    return { k: w.k, hint: w.k === 1 ? w.hint : null };
  }

  // ------------------------------------------------------------------ loop
  frame(t) {
    requestAnimationFrame((tt) => this.frame(tt));
    if (this.asleep) { this.last = t; return; }                  // the war map covers everything (warui.js)
    if (this.powerSave && t - this.last < 30) return;            // energy saving: 30 frames per second at most
    const dt = clamp((t - this.last) / 1000, 0, 0.1);
    this.last = t;
    if (this.replay) { this.replayFrame(dt); return; }
    if (this.photo) { this.photoFrame(dt); return; }
    const st = this.state;
    if (this.pad.poll()) {
      if (!this.inMenu && this.pad.pressed(PAD.START)) { if (st.paused) this.resume(); else this.pause(); }
      if (!this.inMenu && this.pad.pressed(PAD.BACK)) this.toggleHelp();
      if ((!this.player.alive || this.player.ejected) && this.pad.pressed(PAD.A)) this.respawn();
    }
    // a room's match does not stop for the menu: the others fly on, the jet holds itself level meanwhile
    const online = this.net.active;
    if (!st.paused || online) {
      if (st.paused) { this.input.takeDelta(); if (this.player.alive && !this.player.ejected && !this.player.onGround && !this.walking) holdLevel(this.player, this.terrain); }
      else if (this.walking) this.base.walker.update(dt);
      else if (this.transit) this.transitInput();
      else if (this.player.alive && !this.player.ejected && !this.player.autopilot) this.applyInput(dt);
      else this.input.takeDelta();
      // bullet time (hangar mod): the world runs slower while it is on; it recharges in 20 s (not in a room:
      // this world would fall behind the others)
      const bt = this.bt;
      if (online) bt.active = 0;
      if (bt.active > 0) bt.active = Math.max(0, bt.active - dt); else bt.charge = Math.min(1, bt.charge + dt / 20);
      const wdt = bt.active > 0 ? dt * 0.35 : dt;
      // time compression (timewarp.js): the whole step runs k times in this frame while nothing can happen
      const k = st.paused ? 1 : this.warp.check();
      for (let i = 0; i < k; i++) {
        this.world.update(wdt);
        this.rec.sample(this.world);
        if (this.race && this.player.alive) this.raceStep(wdt);
        if (i === 0) this.netStep(dt);
        if (this.chute) this.chute.update(wdt, this.terrain);
        if (this.player.alive && !this.player.ejected && this.carrier.active !== false) this.carrierStep(dt);
        this.carrier.update(dt);
        if (!st.paused && this.player.alive && !this.player.onGround) this.career.tick(dt);
        if (!st.paused) this.taskStep(dt);
        for (const { missile } of this.player.rwr.incoming) this.threats.add(missile);
        if (this.tutorial) this.tutorial.update(dt);
        this.gameFlow(dt);
        if (this.transit) this.transitStep(dt);
        if (this.autoRespawn > 0 && !st.paused) {
          this.autoRespawn -= dt;
          if (this.autoRespawn <= 0 && this.player && (!this.player.alive || this.player.ejected)) this.respawn();
        }
      }
    } else this.input.takeDelta();
    // the main menu over the lobby: the film plays behind it (cinema.js); its events reach only the renderer
    const film = this.inMenu && this.opts.lobby && this.walking && st.paused && !online;
    if (film) (this.cinema || (this.cinema = new Cinema(this))).step(dt);
    else if (this.cinema && this.cinema.scene) this.cinema.stop();
    st.cinema = film;
    for (const [kind, d] of this.world.drainEvents()) {
      if (film) { this.view.handleEvent(kind, d); this.sounds.filmEvent(kind, d, this.cam.position); continue; }
      this.rec.event(kind, d, this.world);
      this.view.handleEvent(kind, d);
      this.hud.handleEvent(kind, d, this.player);
      this.sounds.handleEvent(kind, d, this.player);
      this.onEvent(kind, d);
      this.hitCamEvent(kind, d);
      this.net.onEvent(kind, d);
      this.extraEvent(kind, d);
      if (this.tutorial) this.tutorial.onEvent(kind, d);
    }
    if (this.walking && this.inMenu) this.base.walker.idle(dt);     // the lobby behind the menu: a slow look round
    this.base.update(dt);
    const sdt = st.paused && !film ? 0 : dt;
    this.updateFollow(sdt);
    this.pod.update(sdt);
    this.cam.update(sdt, this.player);
    this.view.cockpitView = this.cam.cockpit && this.player.alive && !this.cam.follow;
    this.updateVisor();
    this.view.update(sdt, this.player);
    // the cockpit displays of the player's jet (drawn only while they can be seen)
    const nav = this.nav;
    nav.wave = st.wave; nav.enemies = this.enemiesAlive().length;
    // spotting (spot.js): who sees which enemy; the drawn clouds hide them (none on the low preset)
    const sp = this.spotter, vw = this.view;
    sp.clouds = vw.clouds && vw.clouds.visible ? vw.cloudBlobs || [] : [];
    sp.setLight(vw.timeOfDay, vw.weather); sp.visAt = (alt) => vw.visibility(alt);       // weather.js: the haze limits the eye
    sp.update(sdt, this.world, this.player);
    nav.spot = sp; this.hud.spot = sp; this.hud.simMode = this.simMode;
    this.hud.nav = this.race || this.scenario === 'free' ? null : nav; this.hud.tutorial = !!this.tutorial;     // race: no combat-zone marks
    const vis = this.view.visuals.get(this.player);
    if (vis && vis.screens && !vis.displays) vis.displays = new CockpitDisplays(this.player.spec, vis.screens);
    if (vis && vis.displays && this.view.cockpitView) vis.displays.update(sdt, this.player, this.world, nav);
    this.hitCamStep(sdt);
    this.view.render(); this.pod.rendered(dt);
    st.walking = this.walking;
    st.hitCam = this.hitCam;
    st.modeLine = this.modeLine();
    st.chal = this.countsTasks() ? this.live.info() : null;
    // the challenge box sits where the radio log starts: the log moves below it while a challenge runs
    const rl = this.radioLogEl || (this.radioLogEl = document.getElementById('radio-log'));
    if (rl) {
      const top = st.chal ? `${Math.round((this.hangar.modOn('bullettime') ? 168 : 150) * Math.min(innerWidth, innerHeight) / 900)}px` : '';
      if (rl.style.top !== top) rl.style.top = top;
    }
    st.credits = this.hangar.data.credits; st.kp = this.research.kp;
    st.lv = levelOf(this.career.data.xp || 0);
    st.warp = this.player && !this.walking && !this.replay ? this.warpInfo(dt) : null;
    st.meatball = this.meatball();
    st.bt = this.hangar.modOn('bullettime') ? this.bt : null;
    st.raceTarget = this.race && this.race.target ? this.race.target.c : null; st.air = this.race && this.race.air ? this.race : null; st.raceLabel = st.air ? st.air.label() : null;
    st.guide = this.guide || null;                         // a mark to fly to (the back seat's circuit, careermode.js)
    st.pod = this.pod;
    this.hud.touchLayout = this.touchOn() && !this.inMenu;
    this.hud.update(dt, this.player, this.world, this.view.camera, this.cam, st);
    if (film) this.sounds.film(this.cinema.cam && this.cinema.cam.jet, this.world, this.cam.position, dt);
    else this.sounds.update(this.player, st.paused, this.world, this.cam.position, this.cam.cockpit && !this.cam.follow);
    this.feedback(dt);
    this.touch.update(this.touchOn() && !st.paused && !this.inMenu, this.player); if (!!st.air !== this.airBody) document.body.classList.toggle('air-race', this.airBody = !!st.air);
    // real frames per second (wall clock; the old counter used the clamped dt and read too high on slow machines)
    const rf = this.realFps, now = performance.now();
    rf.n++;
    if (now - rf.t > 1000) { this.fps = rf.n * 1000 / (now - rf.t); $('fps').textContent = `${Math.round(this.fps)} FPS`; rf.n = 0; rf.t = now; this.adaptRes(); }
    if (this.bench) this.benchStep(now);
  }
  // automatic resolution: when the frame rate stays low the picture is rendered with fewer pixels (down to 60 % of
  // the chosen one, in small steps), when it is fine again it goes back up.  Only while flying, not in the benchmark.
  adaptRes() {
    if (!this.autoRes || this.bench || this.inMenu || this.state.paused || !this.basePr || this.photo || this.replay) { this.slow = 0; return; }
    const target = this.powerSave ? 28 : 40, ok = this.powerSave ? 29 : 57;
    if (this.fps < target) { if (++this.slow >= 2 && this.curPr > this.basePr * 0.6) { this.curPr = Math.max(this.basePr * 0.6, this.curPr - this.basePr * 0.1); this.renderer.setPixelRatio(this.curPr); this.resize(); this.slow = 0; } }
    else if (this.fps > ok) { this.slow = 0; if (this.curPr < this.basePr) { this.curPr = Math.min(this.basePr, this.curPr + this.basePr * 0.05); this.renderer.setPixelRatio(this.curPr); this.resize(); } }
    else this.slow = 0;
  }
  // ------------------------------------------------------------ replay (replay.js)
  // The live scene steps aside (its jets, missiles, wrecks and parachutes are hidden and kept), the recorded
  // match plays in the same view; leaving brings the live scene back as it was.
  startReplay(rec = this.rec) {
    if (this.replay || !this.player) return;
    if (rec.length < 3) { this.hud.message('Még nincs mit visszajátszani – repülj egy kicsit', 'info', 2.5, 'replay'); return; }
    if (this.photo) this.stopPhoto(false);
    const v = this.view;
    this.liveScene = { visuals: v.visuals, missileVis: v.missileVis, wrecks: v.wrecks.list, chutes: v.chutes, world: v.world, chute: this.chute };
    for (const vis of v.visuals.values()) vis.root.visible = false;
    for (const mv of v.missileVis.values()) mv.mesh.visible = false;
    for (const w of v.wrecks.list) w.obj.visible = false;
    for (const c of v.chutes) c.group.visible = false;
    if (this.chute) this.chute.group.visible = false;
    v.visuals = new Map(); v.missileVis = new Map(); v.wrecks.list = []; v.chutes = [];
    v.fx.clear(); v.pip = null;
    this.rec.paused = true;
    this.replay = new Replay(rec, v, this.sounds);
    this.replay.world.ground = this.world.ground || null;          // (drawn at the replay's time: ground.js place)
    v.world = this.replay.world;
    this.state.paused = true;
    this.showOverlay(null);
    if (document.pointerLockElement) document.exitPointerLock();
    this.sounds.stopAll();
    this.liveScene.messages = this.hud.messages; this.hud.messages = [];     // (the game's own messages wait)
    this.touch.update(false, this.player); this.input.dragLook = true;
    $('replay').hidden = false;
    this.replayUI(true);
  }
  // the recording as a file for a friend (.dfreplay) and back
  async saveReplayFile() {
    const rec = this.replay ? this.replay.rec : this.rec;
    if (!replayFileOk()) { this.hud.message('Ez a böngésző nem tud fájlt tömöríteni', 'warn', 3, 'replay'); return; }
    try {
      const blob = await packReplay(rec), a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = `dogfight-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.dfreplay`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      this.hud.message(`Mentve (${(blob.size / 1048576).toFixed(1)} MB) – küldd el a barátodnak`, 'good', 3, 'replay');
    } catch (e) { this.hud.message('A mentés nem sikerült', 'warn', 3, 'replay'); }
  }
  async openReplayFile(file) {
    if (!file || !this.player) return;
    try {
      const rec = await unpackReplay(file);
      if (rec.length < 1) throw new Error('üres');
      this.startReplay(rec);
    } catch (e) { this.hud.message('Ezt a fájlt nem tudom megnyitni', 'warn', 3, 'replay'); }
  }
  stopReplay(toPause = true) {
    if (!this.replay) return;
    if (this.videoRec) this.stopVideo();
    const v = this.view, s = this.liveScene;
    for (const vis of v.visuals.values()) v.scene.remove(vis.root);
    for (const mv of v.missileVis.values()) v.scene.remove(mv.mesh);
    v.wrecks.clear();
    for (const c of v.chutes) c.dispose();
    v.fx.clear();
    v.visuals = s.visuals; v.missileVis = s.missileVis; v.wrecks.list = s.wrecks; v.chutes = s.chutes; v.world = s.world;
    for (const mv of v.missileVis.values()) mv.mesh.visible = true;
    for (const w of v.wrecks.list) w.obj.visible = true;
    if (this.chute) this.chute.group.visible = true;
    v.cockpitView = false;
    this.hud.messages = s.messages;
    this.input.dragLook = false;
    this.replay = null; this.liveScene = null;
    this.rec.paused = false;
    $('replay').hidden = true;
    if (toPause) this.pause();
  }
  replayFrame(dt) {
    const rp = this.replay;
    if (this.net.active) this.offlineWorld(dt);       // a room's match goes on meanwhile; only its pictures wait
    if (this.pad.poll() && this.pad.pressed(PAD.START)) { this.stopReplay(); return; }
    rp.update(dt);
    rp.playEvents(rp.target);
    rp.placeCamera(dt, this.view.camera, this.input);
    this.view.update(rp.playing ? dt * rp.speed : 0, rp.cam === 'cockpit' ? rp.target : null);
    this.view.render();
    this.sounds.update(rp.target, !rp.playing, rp.world, this.view.camera.position);
    if (this.shotWanted) { this.shotWanted = false; this.saveShot('visszajatszas'); }
    this.hud.replayOverlay(rp, !!this.videoRec, dt);
    this.replayUI(false);
  }
  // while the picture is somewhere else (replay, photo mode) a room's match goes on: the jet holds itself
  // level, the world runs, its events still count for the game (not for the picture and the sounds)
  offlineWorld(dt) {
    this.input.takeDelta();
    if (this.player.alive && !this.player.ejected && !this.player.onGround && !this.walking) holdLevel(this.player, this.terrain);
    this.world.update(dt);
    this.netStep(dt);
    for (const [kind, d] of this.world.drainEvents()) { this.onEvent(kind, d); this.net.onEvent(kind, d); this.extraEvent(kind, d); }
  }
  replayKey(k) {
    const rp = this.replay;
    if (k === 'Escape' || k === 'p') { this.stopReplay(); return; }
    if (k === 'Space') rp.playing = !rp.playing;
    else if (k === 'ArrowLeft') rp.seek(rp.t - 5);
    else if (k === 'ArrowRight') rp.seek(rp.t + 5);
    else if (k === 'ArrowUp' || k === 'ArrowDown') {
      const S = REPLAY_SPEEDS, i = S.indexOf(rp.speed);
      rp.speed = S[Math.max(0, Math.min(S.length - 1, i + (k === 'ArrowUp' ? 1 : -1)))];
    } else if (k === 'c' || k === 'v') {
      const i = CAMS.findIndex((c) => c[0] === rp.cam);
      this.replayCam(CAMS[(i + 1) % CAMS.length][0]);
    } else if (k === 'Tab') rp.cycle(this.input.key('shift') ? -1 : 1);
    else if (k === 'Enter' || k === 'NumpadEnter') this.shotWanted = true;
    this.replayUI(true);
  }
  replayCam(c) {
    const rp = this.replay;
    if (c === 'free' && rp.cam !== 'free') rp.freeCam.from(this.view.camera);
    rp.cam = c; rp.smooth = null; rp.cine.t = 0;
    this.replayUI(true);
  }
  // the bar at the bottom (index.html #replay): built once, then kept in step
  replayUI(full) {
    const rp = this.replay;
    if (!rp) return;
    if (!this.replayBar) {
      this.replayBar = true;
      $('rp-speeds').innerHTML = REPLAY_SPEEDS.map((x) => `<button data-s="${x}">${x}×</button>`).join('');
      $('rp-cams').innerHTML = CAMS.map(([id, name]) => `<button data-c="${id}">${name}</button>`).join('');
      $('rp-speeds').onclick = (e) => { const b = e.target.closest('button'); if (b && this.replay) { this.replay.speed = +b.dataset.s; this.replayUI(true); } };
      $('rp-cams').onclick = (e) => { const b = e.target.closest('button'); if (b && this.replay) this.replayCam(b.dataset.c); };
      $('rp-play').onclick = () => { if (this.replay) { const r = this.replay; if (!r.playing && r.t >= r.rec.end - 0.05) r.seek(r.rec.start); r.playing = !r.playing; this.replayUI(true); } };
      $('rp-prev').onclick = () => this.replay && this.replay.cycle(-1);
      $('rp-next').onclick = () => this.replay && this.replay.cycle(1);
      $('rp-exit').onclick = () => this.stopReplay();
      $('rp-save').onclick = () => this.saveReplayFile();
      $('rp-shot').onclick = () => { this.shotWanted = true; };
      $('rp-video').onclick = () => (this.videoRec ? this.stopVideo() : this.startVideo());
      const tl = $('rp-time');
      tl.oninput = () => { const r = this.replay; if (r) r.seek(r.rec.start + (+tl.value / 1000) * r.duration); };
      for (const b of $('replay').querySelectorAll('button')) b.addEventListener('mousedown', (e) => e.stopPropagation());
    }
    const fmt = (x) => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, '0')}`;
    const now = rp.t - rp.rec.start;
    $('rp-clock').textContent = `${fmt(now)} / ${fmt(rp.duration)}`;
    const tl = $('rp-time');
    if (document.activeElement !== tl) tl.value = Math.round(rp.duration > 0 ? now / rp.duration * 1000 : 0);
    if (!full && rp.playing === this.rpShown) return;
    this.rpShown = rp.playing;
    $('rp-play').textContent = rp.playing ? '' : '▶'; $('rp-play').classList.toggle('pause', rp.playing);
    for (const b of $('rp-speeds').children) b.classList.toggle('on', +b.dataset.s === rp.speed);
    for (const b of $('rp-cams').children) b.classList.toggle('on', b.dataset.c === rp.cam);
    $('rp-video').classList.toggle('on', !!this.videoRec);
    $('rp-video').textContent = this.videoRec ? '■ Videó leállítása' : '● Videó';
  }
  // ------------------------------------------------------------ video (WebM) and pictures
  // The picture of the game (the WebGL canvas, without the HUD) and its sounds go into a WebM file while it
  // runs; stopping saves it.
  startVideo() {
    const cv = this.renderer.domElement;
    if (!cv.captureStream || typeof MediaRecorder === 'undefined') { this.hud.message('Ez a böngésző nem tud videót menteni', 'warn', 3, 'video'); return; }
    const stream = cv.captureStream(30), snd = this.sounds;
    let dest = null;
    if (snd.ctx && snd.master && snd.ctx.createMediaStreamDestination) {
      dest = snd.ctx.createMediaStreamDestination(); snd.master.connect(dest);
      for (const t of dest.stream.getAudioTracks()) stream.addTrack(t);
    }
    const type = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t)) || '';
    let rec;
    try { rec = new MediaRecorder(stream, type ? { mimeType: type, videoBitsPerSecond: 8e6 } : undefined); } catch (e) { this.hud.message('A videó felvétel nem indult el', 'warn', 3, 'video'); return; }
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      if (dest) { try { snd.master.disconnect(dest); } catch (e) { /* already gone */ } }
      for (const t of stream.getTracks()) t.stop();
      if (chunks.length) download(new Blob(chunks, { type: 'video/webm' }), `dogfight-visszajatszas-${stamp()}.webm`);
    };
    rec.start(1000);
    this.videoRec = rec;
    if (this.replay && !this.replay.playing) this.replay.playing = true;
    this.replayUI(true);
  }
  stopVideo() {
    const rec = this.videoRec;
    this.videoRec = null;
    if (rec && rec.state !== 'inactive') rec.stop();
    this.replayUI(true);
  }
  // the picture just drawn, as a PNG (called right after the frame is rendered, before it is shown)
  saveShot(what) {
    const cv = this.renderer.domElement;
    try { cv.toBlob((b) => { if (b) download(b, `dogfight-${what}-${stamp()}.png`); }, 'image/png'); } catch (e) { return; }
    this.hud.message('KÉP MENTVE', 'good', 1.5, 'shot');
  }
  // a photograph of a jet as it flies right now, from its sunny side (the newspaper: newspaper.js).  One extra frame is
  // drawn and copied at once; the camera goes back to where it was.
  snapPhoto(ac) {
    const v = this.view, cam = v.camera, keep = { p: cam.position.clone(), q: cam.quaternion.clone(), up: cam.up.clone(), fov: cam.fov, ck: v.cockpitView };
    try {
      const f = ac.fm.forward, r = ac.fm.right, u = ac.fm.up, L = ac.spec.length || 15, sun = v.sunDir || V(0, 0, 1), s = dot(sun, r) >= 0 ? 1 : -1, P = ac.pos, at = add(P, add(mul(f, L * 0.72), add(mul(r, s * L * 0.92), V(0, 0, L * 0.2)))); void u;
      at.z = Math.max(at.z, this.terrain.height(at.x, at.y) + 3); cam.position.copy(at); cam.up.set(0, 0, 1); cam.lookAt(P.x, P.y, P.z + L * 0.03); cam.fov = 42; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); v.cockpitView = false;
      v.update(0.001, this.player); v.render(); const src = this.renderer.domElement, c = document.createElement('canvas'), k = Math.min(1, 1300 / src.width); c.width = Math.round(src.width * k); c.height = Math.round(src.height * k); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c;
    } catch (e) { console.warn('photo', e); return null; } finally { cam.position.copy(keep.p); cam.quaternion.copy(keep.q); cam.up.copy(keep.up); cam.fov = keep.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); v.cockpitView = keep.ck; }
  }
  // ------------------------------------------------------------ photo mode
  // The game stops (a room's match goes on), a free camera starts where the view is, the HUD can go; Enter saves
  // the picture.
  startPhoto() {
    if (this.photo || this.replay || !this.player || this.walking) return;
    const cam = new FreeCam();
    cam.from(this.view.camera);
    this.photo = { cam, hud: false };
    this.state.paused = true;
    this.showOverlay(null);
    if (document.pointerLockElement) document.exitPointerLock();
    this.sounds.stopAll();
    this.view.pip = null;
    this.touch.update(false, this.player); this.input.dragLook = true;
    $('photo').hidden = false;
    $('ph-fov').value = Math.round(cam.fov);
    if (!this.photoBar) {
      this.photoBar = true;
      $('ph-fov').oninput = () => { if (this.photo) this.photo.cam.fov = +$('ph-fov').value; };
      $('ph-hud').onclick = () => { if (this.photo) { this.photo.hud = !this.photo.hud; $('ph-hud').textContent = `Kijelzők: ${this.photo.hud ? 'be' : 'ki'}`; } };
      $('ph-shot').onclick = () => { this.shotWanted = true; };
      $('ph-exit').onclick = () => this.stopPhoto();
      for (const b of $('photo').querySelectorAll('button, input')) b.addEventListener('mousedown', (e) => e.stopPropagation());
    }
    $('ph-hud').textContent = 'Kijelzők: ki';
  }
  stopPhoto(toPause = true) {
    if (!this.photo) return;
    this.photo = null;
    this.input.dragLook = false;
    $('photo').hidden = true;
    if (toPause) this.pause();
  }
  photoFrame(dt) {
    const ph = this.photo;
    if (this.net.active) this.offlineWorld(dt);
    if (this.pad.poll() && this.pad.pressed(PAD.START)) { this.stopPhoto(); return; }
    ph.cam.update(dt, this.view.camera, this.input, this.terrain);
    this.view.cockpitView = false;
    this.view.update(0, this.player);
    this.view.render();
    if (this.shotWanted) { this.shotWanted = false; this.saveShot('foto'); }
    const st = this.state;
    if (ph.hud) this.hud.update(0, this.player, this.world, this.view.camera, this.cam, st);
    else this.hud.clear();
  }
  photoKey(k) {
    if (k === 'Escape' || k === 'p' || k === 'F2') this.stopPhoto();
    else if (k === 'Enter' || k === 'NumpadEnter') this.shotWanted = true;
  }
  // The hit camera: when the player's rounds break something on a jet, a small picture of that jet (render.js)
  // with what happened to it (hud.js) for a few seconds. No picture on the low preset: the lines only.
  hitCamEvent(kind, d) {
    const p = this.player;
    let tgt = null, line = null;
    if (kind === 'crit' && d.source === p && d.target !== p) { tgt = d.target; line = critLine(d.part, d.what); }
    else if (kind === 'kill' && d.killer === p && d.victim !== p) { tgt = d.victim; line = ['LELŐVE', 'good']; }
    if (!tgt || !line) return;
    let h = this.hitCam;
    if (!h || h.target !== tgt) {
      // the picture starts on the side the player shot from
      const rt = new THREE.Vector3(1, 0, 0).applyQuaternion(tgt.quat), side = dot(sub(p.pos, tgt.pos), rt) >= 0 ? 1 : -1;
      h = this.hitCam = { target: tgt, lines: [], age: 0, side, t: 0, killed: false };
    }
    if (kind === 'kill') h.killed = true;
    if (!h.lines.some((l) => l[0] === line[0])) h.lines.push(line);
    h.lines = h.lines.slice(-4);
    h.t = Math.max(h.t, kind === 'kill' ? 4 : 3.4);
  }
  hitCamStep(dt) {
    const h = this.hitCam;
    if (h) { h.t -= dt; h.age += dt; if (h.t <= 0 || !this.player) this.hitCam = null; }
    const hc = this.hitCam, cv = this.renderer.domElement;
    const pic = !!hc && this.view.quality !== 'low' && !hc.target.crashed && !(this.cam.cockpit && this.cam.panelLook)
      && this.hud.canvas.style.display !== 'none';             // (no frame, no picture: a hidden HUD hides it too)
    if (hc) hc.pic = pic;
    this.view.pip = pic ? { target: hc.target, age: hc.age, side: hc.side, rect: pipRect(cv.clientWidth, cv.clientHeight, this.touchOn() && !this.inMenu) } : null;
  }
  onEvent(kind, d) {
    // the wingman's own radio calls
    if (this.wingman) {
      if (kind === 'launch' && d.missile && d.missile.shooter === this.wingman) this.radio.event('wing_fox');
      if (kind === 'kill' && d.killer === this.wingman) this.radio.event('wing_splash');
    }
    if (kind === 'groundkill') { if (this.front && this.front.ground) this.front.ground.onEvent(kind, d); this.groundKill(d); return; }
    if (kind !== 'kill') return;
    const st = this.state, p = this.player, scen = this.scenario;
    if (d.victim === p && p.ejected) { this.hud.message('Az elhagyott gép lezuhant – a pilóta életben van', 'info', 3, 'eject'); return; }
    if (d.victim === p) {
      st.deaths++; st.streak = 0; this.stats.deaths++;
      if (!this.tutorial) this.career.data.deaths++;
      // who got you: revenge pays (arcade.js); an ace who got you comes back in the next wave
      this.lastKiller = d.killer && d.killer !== p ? d.killer : null;
      if (!this.tutorial && d.killer && d.killer.ace && d.killer.alive) {
        this.nemesis = { ace: d.killer.ace, wave: st.wave };
        this.radio.say('ace', pickLine(TAUNT.win), 900);
        this.hud.message(`★ ${d.killer.ace.name} LELŐTT – a következő hullámban visszajön: állj bosszút!`, 'warn', 6, 'nemesis');
      }
      if (d.killer && d.killer !== p && d.killer.alive) this.killCam = { killer: d.killer, t: 4 };
      st.banner = d.weapon !== 'crash' ? 'LELŐTTEK!' : 'LEZUHANTÁL!';
      const again = this.touchOn() ? 'Koppints a képernyőre: újraéledés' : 'Enter: újraéledés';
      st.subBanner = this.tutorial ? 'Pár másodperc, és újra a levegőben vagy – a lecke elölről indul'
        : `${again}  ·  Esc: menü (főmenü, új játék)`;
      if (scen === 'duel' && !this.tutorial) { st.duelLosses++; st.duelStreak = 0; st.subBanner = `Párbaj elvesztve  ·  ${again} (új kör)`; }
      else if (this.opts.assist && !this.tutorial && scen !== 'survival') {     // easy controls: back up by itself
        this.autoRespawn = 3.5;
        st.subBanner = 'Pár másodperc, és újra a levegőben vagy  ·  Esc: menü';
      }
      this.multi = 0;
      if (scen === 'survival') {
        const rec = st.score > (this.career.data.bestScore || 0);
        this.career.best('bestScore', st.score); this.career.best('bestSurvival', st.wave); this.career.save();
        st.over = true; st.banner = 'VÉGE';
        st.subBanner = `Túlélés: ${st.wave}. hullám · ${st.score} pont${rec ? ' · ÚJ REKORD!' : ''}  ·  ${this.touchOn() ? 'Koppints' : 'Enter'}: új játék`;
        setTimeout(() => { if (this.state.over && this.summaryWorth()) this.showMatchSummary(() => window.dogfightLobby && window.dogfightLobby(), () => this.respawn()); }, 2600);
      }
      this.career.save();
    } else if (d.killer === p) {
      st.kills++; if (this.front) this.front.mine(d.victim);
      d = { ...d, weapon: WEAPON_CLASS[d.weapon] || d.weapon };          // IRIS-T, R-73... count as AIM-9M etc.
      if (this.tutorial || this.opts.benchmark || this.scenario === 'test') return;
      st.streak++;
      const cheap = !!d.victim.spec.drone, kp = cheap ? Math.round(KP_KILL * 0.2) : KP_KILL, pts = Math.round(killPoints(d.weapon, this.opts.difficulty, st.streak) * (cheap ? 0.4 : 1));          // (a drone is worth less)
      this.addScore(pts);
      this.research.add(kp);                                  // research points: ~10 kills buy a new jet
      this.hud.popup(`+${pts} ${weaponLabel(d.weapon)}${st.streak > 1 ? ` ×${st.streak}` : ''} · +${kp} KP`);
      // what made it special (arcade.js): each feat its own name and points
      const v = d.victim, fs = feats(this.featContext(d, v));
      let extra = 0;
      for (const f of fs) { this.addScore(f.pts); extra += f.pts; this.stats.feat(f); this.hud.popup(`${f.name}  +${f.pts}`, f.id === 'ace' || f.id === 'revenge' ? 'rgba(255,120,60,0.98)' : 'rgba(255,200,64,0.95)'); }
      const aceF = fs.find((f) => f.id === 'ace'), rev = fs.find((f) => f.id === 'revenge');
      if (aceF) { this.stats.aces++; this.radio.say('ace', pickLine(TAUNT.down), 700); this.sounds.play('medal', 0.75); }
      if (rev || (aceF && this.nemesis && v.ace && this.nemesis.ace.id === v.ace.id)) { this.lastKiller = null; this.nemesis = null; }
      this.stats.kills++; this.stats.bestStreak = Math.max(this.stats.bestStreak, st.streak);
      // the big splash in the middle: kills within 10 s of each other count up (double, triple, unstoppable)
      const now = performance.now() / 1000;
      this.multi = now - (this.lastKillT ?? -99) < 10 ? (this.multi || 0) + 1 : 1;
      this.lastKillT = now;
      const big = aceF ? aceF.name + '!' : rev ? 'BOSSZÚ!' : this.multi >= 4 ? 'MEGÁLLÍTHATATLAN!' : this.multi === 3 ? 'TRIPLA LELÖVÉS!' : this.multi === 2 ? 'DUPLA LELÖVÉS!'
        : st.streak === 5 ? 'ÁSZ VAGY!' : 'LELŐVE!';
      const why = fs.filter((f) => f.id !== 'ace' && f.id !== 'revenge').map((f) => f.name.split(' · ')[0]);
      this.hud.splash(big, `${d.victim.spec.short || d.victim.name} · ${weaponLabel(d.weapon)}${st.streak > 1 ? ` · ${st.streak} sorozat` : ''}${why.length ? ` · ${why.join(' · ')}` : ''}`, aceF || rev ? 3 : this.multi);
      this.stats.moment(pts + extra, `${big.replace(/!$/, '')} – ${d.victim.spec.short || d.victim.name}, ${weaponLabel(d.weapon)}${why.length ? ` (${why.join(', ').toLowerCase()})` : ''}`);
      const c = this.career.data;
      c.kills++;
      if (d.weapon === 'crash') c.crashKills++; else if (d.weapon === 'AIM-9M') c.irKills++; else if (d.weapon === 'AIM-120A') c.arhKills++; else c.gunKills++;
      c.perPlane[p.spec.id] = (c.perPlane[p.spec.id] || 0) + 1;
      this.career.best('bestStreak', st.streak); this.career.best('bestScore', st.score);
      this.voice.say('splash', `Splash ${SPLASH[Math.min(st.kills, 10) - 1]}.`, 1.5);
      this.medal('first');
      if (d.weapon === 'crash') this.medal('maneuver'); else if (d.weapon === 'AIM-9M') this.medal('fox2');
      else if (d.weapon === 'AIM-120A') this.medal('fox3'); else if (isGun(d.weapon)) this.medal('guns');
      if (st.streak >= 5) this.medal('ace');
      if (d.victim.spec.id === 'f22') this.medal('stealth');
      c.victims = c.victims || {};                                  // intel: which enemy types were shot down
      c.victims[d.victim.spec.id] = (c.victims[d.victim.spec.id] || 0) + 1;
      if (this.opts.difficulty === 'hard' || this.opts.difficulty === 'ace') this.medal('veteran');
      if (st.score >= 5000) this.medal('score5k');
      this.career.save();
      this.taskNote('kill', { weapon: d.weapon, gun: isGun(d.weapon), victim: d.victim.spec.id, streak: st.streak, diff: this.opts.difficulty, scen });
    } else if (d.killer && d.killer === this.wingman && d.victim.team !== 'blue') {
      this.addScore(50);
      this.hud.popup('+50 KÍSÉRŐ', 'rgba(115,217,255,0.95)');
      this.voice.say('wsplash', 'Two, splash one.', 3);
      this.medal('team');
    }
  }
  // the extra effects of events: rumble, voice, medals that do not come from kills
  extraEvent(kind, d) {
    const p = this.player, st = this.state;
    if (!p) return;
    if (kind === 'hit' && d.shooter === p && d.target !== p) { if (d.missile) this.stats.mslHit.add(d.missile); else if (!d.frag) this.stats.gunHits++; }
    if (kind === 'launch' && d.shooter === p && d.missile && !d.missile.ag) this.stats.msl++;
    if (kind === 'hit' && d.target === p) {
      this.pad.rumble(0.9, 0.6, 260); if (this.touchOn() && this.settings && this.settings.rumble !== false && navigator.vibrate) { try { navigator.vibrate(d.missile ? [90, 40, 120] : 25); } catch (e) { /* not allowed */ } }
      if (d.missile) { this.hitBy.add(d.missile); this.taskNote('missilehit'); }
      this.cam.kick = Math.max(this.cam.kick || 0, d.missile ? 0.9 : 0.22);
    }
    else if (kind === 'launch' && d.shooter === p && d.missile && d.missile.ag) this.pad.rumble(0.15, 0.3, 90);
    else if (kind === 'launch' && d.shooter === p) {
      this.pad.rumble(0.25, 0.5, 160);
      if (!this.tutorial) this.career.data.missilesFired++;
      this.voice.say('fox', d.missile.spec.guidance === IR ? 'Fox two.' : 'Fox three.', 1.2);
    } else if (kind === 'explosion') this.blastFeel(d.pos, d.size || 1);
    else if (kind === 'kill' && d.victim && d.weapon !== 'crash' && !d.victim.crashed) this.blastFeel(d.victim.pos, 2.6);
    else if (kind === 'missile_end') {
      const m = d.missile;
      if (this.threats.has(m) && !this.hitBy.has(m) && p.alive && !this.tutorial) {
        this.addScore(50); this.hud.popup('+50 KICSELEZVE', 'rgba(115,217,255,0.95)');
        this.medal('evade');
        this.taskNote('evade');
      }
      this.threats.delete(m); this.hitBy.delete(m);
    } else if (kind === 'cobra' && d.target === p && !this.tutorial) this.medal('cobra');
  }
  // a blast near the player shakes the camera and the pad (the screen itself does not flash)
  blastFeel(pos, size) {
    const p = this.player, dd = len(sub(pos, p.pos)), reach = 900 + 900 * size;
    if (dd < reach) { const k = 1 - dd / reach; this.pad.rumble(0.8 * k, 0.5 * k, 320); this.cam.kick = Math.max(this.cam.kick || 0, k * k); }
  }
  // carrier: arresting wires on touchdown, bolters, the catapult; the deck counts as paved for rearming
  carrierStep(dt) {
    const p = this.player, fm = p.fm, cv = this.carrier, st = this.state;
    const on = p.onGround && cv.onDeck(p.pos.x, p.pos.y);
    if (on && !this.wasOnDeck && p.speed > 22) {
      if (fm.gearDown && cv.inWires(p.pos.x, p.pos.y)) {
        fm.arrest = 30; this.catState = null; this.trapped = true;
        const n = cv.wireNumber(p.pos.x, p.pos.y);
        this.hud.message(`BEAKADT - ${n}. fékezőkötél${n === 3 ? ' (tökéletes!)' : ''}`, 'good', 4, 'trap');
        this.voice.say('trap', n === 3 ? 'Three wire. Nice.' : `${['One', 'Two', 'Three', 'Four'][n - 1]} wire.`, 3);
        this.pad.rumble(1, 0.8, 500); this.cam.kick = 0.6;
        if (!this.tutorial && !this.opts.benchmark) this.medal('trap');
        if (this.onTrap) this.onTrap(n);
      } else {
        this.hud.message('BOLTER! Teljes gáz, és emelkedj újra', 'warn', 3, 'trap');
        this.voice.say('bolter', 'Bolter, bolter.', 3, true);
        if (this.onBolter) this.onBolter();
      }
    }
    this.wasOnDeck = on;
    if (this.trapped && p.speed < 3) {                   // the wire stopped the jet: throttle back, brakes on
      this.trapped = false; p.controls.throttle = 0; fm.parkBrake = true; this.towTimer = 2.5;
      this.hud.message('ELKAPVA! A fedélzeti személyzet a katapulthoz vontat...', 'good', 3, 'trap');
    }
    if (this.towTimer > 0 && on) {
      this.towTimer -= dt;
      if (this.towTimer <= 0) {                          // towed to catapult 1 (rearmed and refuelled by the deck crew)
        const [x, y, h] = cv.catapult(0);
        fm.placeOnGround(x, y, DECK_Z, h); p.controls.throttle = 0; this.cam.reset(p);
        p.rearm(); p.repair(); fm.fuel = p.spec.internalFuel;
        this.hud.message('A KATAPULTON - teljes gáz = kilövés', 'info', 4, 'trap');
      }
    }
    if (fm.parkBrake && (!on || p.controls.throttle >= 0.99)) fm.parkBrake = false;
    // catapult: stopped on the track at full throttle -> 1 s run-up, then the shuttle fires
    const cat = this.catState;
    if (on && cv.onCatapult(p.pos.x, p.pos.y) && fm.gearDown && p.speed < 3 && p.controls.throttle >= 0.99 && !cat) {
      this.catState = { t: 0, fired: false };
      this.hud.message('KATAPULT ÉLESÍTVE...', 'warn', 1.5, 'cat');
    }
    if (cat) {
      cat.t += dt;
      if (!cat.fired && cat.t > 1.0) { cat.fired = true; fm.catapultAcc = 30; this.hud.message('KATAPULT!', 'good', 2, 'cat'); this.voice.say('cat', 'Shooter. Launch.', 3); this.pad.rumble(1, 1, 600); this.cam.kick = 0.8; }
      if (cat.fired && (!p.onGround || p.speed > 88)) {
        fm.catapultAcc = 0; this.catState = null;
        // off the bow: the aim point goes 12 degrees up so the jet climbs away from the sea
        const f = norm(V(p.forward.x, p.forward.y, 0), V(0, 1, 0));
        this.cam.aim = qlook(norm(V(f.x, f.y, 0.21)));
        if (this.onCatapult) this.onCatapult();
      }
      if (!cat.fired && (p.controls.throttle < 0.99 || !on)) this.catState = null;
    }
    if (st.subBanner === CAT_HINT && !p.onGround) st.subBanner = '';
  }
  // optical landing system: shown while flying an approach to the carrier (behind it, gear down, within 4 km)
  meatball() {
    const p = this.player;
    if (!p || !p.alive || p.onGround || !p.fm.gearDown) return null;
    const g = this.carrier.glide(p.pos.x, p.pos.y, p.pos.z);
    if (!g.behind || g.dist > 4500 || Math.abs(g.off) > 700) return null;
    return g;
  }
  addScore(n) {
    this.state.score += n;
    if (!this.tutorial && !this.opts.benchmark) this.hangar.earn(n);
    this.gainXp(n);
  }
  // ring race: passing rings, the finish, a ring missed
  raceStep(dt) {
    const p = this.player, r = this.race;
    const prev = this.prevPos || copy(p.pos);
    this.prevPos = copy(p.pos);
    const ev = r.update(dt, p, prev);
    if (r.air) { r.tick(dt, this.view.stars.visible); if (ev) r.shown(ev); if (ev === 'finish') { this.myFin = this.raceTime(); if (this.net.active) room.send(this.progress()); this.versus(); } return; }
    if (ev === 'finish') { this.myFin = this.raceTime(); if (this.net.active) room.send(this.progress()); this.versus(); }
    if (this.scenario === 'tube' && ev === 'lap') {
      this.addScore(60); this.hud.popup(`${r.lap - 1}. KÖR  ${fmtTime(r.lastLap)}`, 'rgba(255,200,64,0.95)'); this.sounds.play('medal', 0.4);
    } else if (this.scenario === 'tube' && ev === 'out') this.hud.message('KILÓGTÁL A CSŐBŐL – az idő duplán számít', 'warn', 2, 'race');
    else if (ev === 'ring' && this.scenario === 'tube') this.addScore(5);
    else if (ev === 'ring') { this.addScore(20); this.hud.popup(`${this.scenario === 'canyon' ? 'KAPU' : 'GYŰRŰ'} ${r.next}/${r.rings.length}`, 'rgba(255,200,64,0.95)'); this.sounds.play('splash', 0.4); }
    else if (ev === 'miss' && this.scenario !== 'tube') this.hud.message('MELLÉ! Fordulj vissza a gyűrűhöz', 'warn', 2, 'race');
    else if (ev === 'target') {
      this.world.emit('explosion', { pos: r.targetPos, size: 3, ground: true, kind: 'strike' });
      this.addScore(150); this.hud.popup('CÉLPONT MEGSEMMISÍTVE', 'rgba(255,90,60,0.95)'); this.sounds.play('medal', 0.5);
      this.hud.message('CÉLPONT TALÁLVA – most húzd fel meredeken a gerincen át!', 'good', 5, 'race');
    } else if (ev === 'radar') this.hud.message('RADARKONTAKT! +5 s – repülj alacsonyabban (350 m alatt)', 'warn', 3, 'race');
    else if (ev === 'finish' && this.scenario === 'tube') {
      const st = this.state, reward = 400 + (r.record ? 250 : 0);
      this.addScore(reward);
      st.banner = `CÉL!  ${fmtTime(r.finalTime)}  (${r.laps} kör)`;
      st.subBanner = `${r.record ? 'ÚJ REKORD! · ' : `rekord: ${fmtTime(r.best)} · `}legjobb kör ${fmtTime(r.bestLap)}${r.penalty > 0.5 ? ` · csőből kilógás +${r.penalty.toFixed(1)} s` : ''} · +${reward} kredit  ·  ${this.touchOn() ? 'Koppints' : 'Enter'}: újra`;
      this.sounds.play('medal', 0.7);
      this.career.save();
    } else if (ev === 'finish' && this.scenario === 'canyon') {
      const st = this.state, reward = r.success ? 500 + (r.record ? 250 : 0) : 100;
      this.addScore(reward);
      st.banner = r.success ? `KÜLDETÉS TELJESÍTVE  ${fmtTime(r.time)}` : `TÚL LASSÚ  ${fmtTime(r.time)}`;
      st.subBanner = `${r.success ? (r.record ? 'ÚJ REKORD! · ' : `rekord: ${fmtTime(r.best)} · `) : `a határidő ${fmtTime(CANYON_LIMIT)} volt · `}+${reward} kredit  ·  ${this.touchOn() ? 'Koppints' : 'Enter'}: újra`;
      this.sounds.play(r.success ? 'medal' : 'splash', 0.7);
      this.career.save();
    } else if (ev === 'finish') {
      const st = this.state, reward = 300 + (r.record ? 200 : 0);
      this.addScore(reward);
      st.banner = `CÉL!  ${fmtTime(r.time)}`;
      st.subBanner = `${r.record ? 'ÚJ REKORD! · ' : `rekord: ${fmtTime(r.best)} · `}+${reward} kredit  ·  ${this.touchOn() ? 'Koppints' : 'Enter'}: újra`;
      this.sounds.play('medal', 0.7);
      this.career.best('bestScore', st.score); this.career.save();
    }
  }
  // pilot training: a quicker ground crew (research.js); never in the benchmark
  reloadMult() { return this.opts.benchmark ? 1 : this.research.reloadMult; }
  // ---------------------------------------------------------------- combat tasks (challenges.js)
  // only real matches count: not the tutorial, the benchmark, a test flight or the walk round the base
  countsTasks() { return !!this.player && !this.tutorial && !this.opts.benchmark && !this.opts.lobby && this.scenario !== 'test' && !this.walking; }
  taskNote(ev, e = {}) {
    if (!this.countsTasks()) return;
    for (const r of this.tasks.note(ev, e)) this.taskShow(r);
    const r = this.live.note(ev, e);
    if (r) this.taskShow(r);
  }
  // every frame in the air: the time tasks; the challenge of the match comes and goes
  taskStep(dt) {
    const p = this.player;
    if (!this.countsTasks() || !p.alive || p.ejected) return;
    if (!p.onGround) {
      const agl = p.pos.z - this.terrain.height(p.pos.x, p.pos.y);
      this.taskNote('time', { dt, mach: p.fm.mach, agl, kmh: p.speed * 3.6 });
    }
    if (['race', 'canyon', 'tube', 'free', 'duel'].includes(this.scenario) || this.opts.career) return;
    const gf = this.world.ground;
    const ctx = { flying: !p.onGround, air: this.enemiesAlive().length > 0, ground: !!gf && gf.units.some((u) => u.deadAt === null && u.team === 'red') };
    const r = this.live.step(dt, ctx);
    if (r) this.taskShow(r);
  }
  taskShow(r) {
    const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    if (r.kind === 'prog') this.hud.message(`FELADAT: ${r.text} – ${r.have}/${r.n}`, 'info', 3, 'task');
    else if (r.kind === 'done') {
      this.research.add(r.kp);
      this.hud.showMedal({ name: r.text, desc: `+${r.kp} KP${r.reward ? ` · ÚJ: ${r.reward.name}` : ''}` }, `✔ NAPI FELADAT TELJESÍTVE (${r.tier.name.toUpperCase()})`);
      this.sounds.play('medal', 0.7);
      if (r.reward) this.hud.message(`ÚJ JUTALOM: ${r.reward.name} – Hangár → Festésszerkesztő`, 'good', 6, 'reward');
    } else if (r.kind === 'start') {
      this.hud.message(`KIHÍVÁS: ${r.text} – ${fmt(r.t)} alatt · +${r.kp} KP`, 'warn', 5, 'chal');
      this.sounds.play('rwr_new', 0.25);
    } else if (r.kind === 'lprog') this.hud.message(`KIHÍVÁS: ${r.have}/${r.n}`, 'info', 2, 'chal');
    else if (r.kind === 'win') {
      this.addScore(r.score); this.research.add(r.kp);
      this.hud.popup(`KIHÍVÁS TELJESÍTVE · +${r.kp} KP`, 'rgba(255,200,64,0.95)');
      this.sounds.play('medal', 0.55);
    } else if (r.kind === 'fail') this.hud.message(r.why === 'hit' ? 'KIHÍVÁS ELBUKOTT – eltalált a rakéta' : 'KIHÍVÁS LEJÁRT', 'warn', 3, 'chal');
  }
  medal(id) {
    if (this.opts.benchmark) return;
    const a = this.career.award(id);
    if (!a) return;
    this.hud.showMedal(a);
    this.sounds.play('medal', 0.7);
  }
  modeLine() {
    const st = this.state;
    if (this.tutorial) return '';
    if (this.scenario === 'race' && this.race) {
      const r = this.race;
      if (r.air) return `${r.text()}${this.friendLine()}`;
      return `GYŰRŰVERSENY · ${Math.min(r.next, r.rings.length)}/${r.rings.length} · ${fmtTime(r.time)} · rekord ${fmtTime(r.best)}${this.friendLine()}`;
    }
    if (this.scenario === 'tube' && this.race) {
      const r = this.race;
      return `ALAGÚTFUTAM · kör ${r.lap}/${r.laps} · ${fmtTime(r.clock)}${r.lastLap ? ` · utolsó ${fmtTime(r.lastLap)}` : ''}${r.bestLap ? ` · legjobb ${fmtTime(r.bestLap)}` : ''}${r.outside ? ' · KILÓGSZ A CSŐBŐL' : ''}${this.friendLine()}`;
    }
    if (this.scenario === 'free') return `KÖZÖS REPÜLÉS${this.net.active ? ` · ${room.members.size} pilóta a szobában` : ' · egyedül (a menüben nyiss szobát a barátaidnak)'}`;
    if (this.scenario === 'pvp') {
      if (!this.net.active) return 'CSAPATHARC · ehhez szoba kell: a menüben nyiss szobát, és hívd be a barátaidat';
      const s = this.net.score, t = this.net.myTeam(), mates = room.others.filter((m) => m.tm === t).length, foes = room.others.length - mates;
      return `CSAPATHARC · a csapatod ${s[t]} : ${s[1 - t]} az ellenfél · ${mates + 1} vs ${foes}${foes ? '' : ' (még nincs ellenfél a szobában)'}`;
    }
    if (this.front) return `${this.front.line()}${this.net.active ? ` · ${room.members.size} pilóta` : ''}`;
    if (this.scenario === 'waves' && this.net.active) {
      return `KÖZÖS HARC · ${st.wave ? `${st.wave}. hullám` : 'az első hullám hamarosan'} · ${room.members.size} pilóta${this.net.host ? '' : ' (a hullámokat a szoba nyitója indítja)'}`;
    }
    if (this.scenario === 'canyon' && this.race) {
      const r = this.race, t = r.time + r.penalty, left = CANYON_LIMIT - t;
      return `KANYONFUTÁS · ${r.hit ? 'célpont találva · húzz fel!' : 'cél: a völgy végén'} · ${fmtTime(t)} / ${fmtTime(CANYON_LIMIT)}${left < 0 ? ' · LEJÁRT' : ''}${r.penalty ? ` · radar +${r.penalty} s` : ''} · rekord ${fmtTime(r.best)}${this.friendLine()}`;
    }
    if (this.scenario === 'strike') {
      const gf = this.world.ground, left = st.site && gf ? gf.primaryLeft(st.site) : 0, def = st.site && gf ? gf.defenceLeft(st.site) : 0;
      return `CSAPÁSMÉRÉS · ${st.wave ? `${st.wave}. célterület · hátra ${left} cél · légvédelem ${def}` : 'az első célterület hamarosan'} · ${st.groundKills || 0} megsemmisítve · 3: bomba/rakéta`;
    }
    if (this.scenario === 'test') return `TESZTREPÜLÉS · végtelen lőszer · sérülés ${this.opts.testDamage === 'off' ? 'KI' : 'BE'} · céldrónok és lőtér · 3: bomba/rakéta`;
    if (this.scenario === 'duel') return `PÁRBAJ · győzelem ${st.duelWins} · vereség ${st.duelLosses}${st.duelStreak > 1 ? ` · ${st.duelStreak} egymás után` : ''}`;
    if (this.scenario === 'survival') return `TÚLÉLÉS · egy életed van · rekord: ${this.career.data.bestSurvival || 0}. hullám`;
    return this.wingman ? `KÍSÉRŐ: ${this.wingman.alive ? 'a levegőben' : 'lelőtték, a következő hullámmal visszajön'}` : '';
  }
  // the visor of the bought flight outfit is real glass: from the cockpit everything is seen through its tint
  // (darker, coloured, with a dark rim); a clear visor changes nothing
  updateVisor() {
    const el = this.visorEl || (this.visorEl = document.getElementById('visorfx'));
    if (!el) return;
    const eff = this.view.cockpitView && !this.walking ? visorEffect(this.hangar.pilotSkin) : null;
    const key = eff ? this.hangar.data.pilot : '';
    if (key === this._visorKey) return;
    this._visorKey = key;
    if (!eff) { el.style.display = 'none'; return; }
    el.style.display = 'block';
    el.style.backgroundColor = eff.mul;
    el.style.backgroundImage = `radial-gradient(ellipse at 50% 46%, transparent 52%, rgba(0,0,0,${eff.rim}) 100%)`;
  }
  touchOn() { return this.touchMode === 'on' || (this.touchMode === 'auto' && touchDevice()); }
  touchTap(act) {
    if (act === 'pause') { this.pause(); return; }
    if (act === 'weapon') { this.cycleWeapon(1); return; }
    this.onKey(act);
  }
  // missile cam (U) follows the player's newest missile until it ends; kill cam shows who shot the player down
  updateFollow(dt) {
    const p = this.player, cam = this.cam, now = performance.now();
    cam.follow = null; cam.followLabel = '';
    if (!p) return;
    if (p.ejected && this.chute) {                      // the camera stays with the parachute
      const c = this.chute;
      cam.follow = { pos: c.pos, dir: norm(V(c.vel.x, c.vel.y, -0.3), V(0, 1, -0.3)), dist: 22, height: 5 };
      cam.followLabel = c.landed ? 'A PILÓTA LEÉRT – ÉLETBEN VAN' : 'EJTŐERNYŐ';
      return;
    }
    if (!p.alive) {
      const k = this.killCam;
      if (k && k.t > 0 && k.killer && !k.killer.crashed) {
        k.t -= dt;
        cam.follow = { pos: copy(k.killer.pos), dir: norm(k.killer.vel, k.killer.forward), dist: 40, height: 8 };
        cam.followLabel = `LELŐTT: ${k.killer.name}`;
      }
      return;
    }
    if (!this.missileCam) { this.followM = null; return; }
    let m = this.followM;
    if (m && !m.alive && now - this.followEnd > 1500) m = this.followM = null;
    if (!m) {
      const mine = this.world.missiles.filter((x) => x.shooter === p && x.alive);
      m = this.followM = mine.length ? mine[mine.length - 1] : null;
    }
    if (!m) return;
    if (m.alive) {
      this.followEnd = now;
      this.followLast = { pos: copy(m.pos), dir: copy(m.dir) };
      const tg = m.guidedTarget || m.intended;
      cam.follow = { pos: m.pos, dir: m.dir, dist: 8, height: 1.6 };
      cam.followLabel = `RAKÉTAKAMERA · ${m.spec.name} · ${m.status}${tg && tg.alive ? ` · ${(len(sub(tg.pos, m.pos)) / 1000).toFixed(1)} km` : ''}  (U = ki)`;
    } else {
      cam.follow = { pos: this.followLast.pos, dir: this.followLast.dir, dist: 70, height: 12 };
      cam.followLabel = 'RAKÉTAKAMERA · becsapódás';
    }
  }
  // warning voice and controller rumble, from the player's state
  feedback(dt) {
    const p = this.player, st = this.state;
    if (st.paused || !p || !p.alive) { this.gunWas = false; return; }
    const terr = this.terrain, ahead = add(p.pos, mul(p.vel, 4)), agl = p.pos.z - terr.height(p.pos.x, p.pos.y);
    if (!p.onGround && p.fm.gearPos < 0.5 && (ahead.z < terr.height(ahead.x, ahead.y) + 60 || (agl < 150 && p.vel.z < -15))) this.voice.say('pull', 'Pull up. Pull up.', 2.5, true);
    else if (!p.onGround && p.fm.gearPos < 0.5 && agl < 300 && p.vel.z < -8) this.voice.say('alt', 'Altitude. Altitude.', 8);     // the low altitude warning
    const lvl = p.rwr.maxLevel;
    if (lvl >= 3) this.voice.say('missile', 'Missile launch. Missile launch.', 5, true);
    if (p.fm.gLoad > p.spec.gMax * 1.08) this.voice.say('overg', 'Over G.', 4, true);
    const fuel = p.fm.fuel / p.spec.internalFuel;
    if (p.fm.fuel > 0 && fuel < 0.12) this.voice.say('bingo', 'Bingo. Bingo.', 45);
    else if (p.fm.fuel > 0 && fuel < 0.25 && !p.onGround) this.voice.say('fuel', 'Fuel low.', 120);
    if (p.fm.gearPos > 0.02 && p.fm.ias > 155) this.voice.say('gear', 'Warning. Gear.', 8);
    if (p.gun.firing && !this.gunWas) this.voice.say('guns', 'Guns, guns.', 6);
    this.gunWas = p.gun.firing;
    this.rumbleT -= dt;
    if (this.rumbleT <= 0 && this.pad.connected) {
      if (p.gun.firing) { this.pad.rumble(0.05, 0.4, 110); this.rumbleT = 0.1; }
      else if (lvl >= 3) { this.pad.rumble(0, 0.3, 90); this.rumbleT = 0.55; }
      else if (p.fm.gLoad > 7.5) { this.pad.rumble(0.15, 0.1, 120); this.rumbleT = 0.15; }
    }
  }
  // settings from the menu / pause screen (boot keeps them in localStorage)
  applySettings(s) {
    const cam = this.cam;
    cam.sensitivity = SENS_BASE * s.aim / 100; cam.stickSens = s.stick / 100; cam.invertY = s.invert;
    cam.baseFov = s.fov;
    this.sounds.setVolume(0.7 * s.volume / 100);
    this.voice.enabled = s.voice; this.voice.volume = Math.min(1, s.volume / 100 + 0.1);
    this.pad.rumbleOn = s.rumble;
    this.touchMode = s.touch;
    this.touch.setLayout({ size: Number(s.tsize) || 100, lefty: !!s.lefty });
    this.touch.setGyro(!!s.gyro);
    this.powerSave = !!s.power; this.autoRes = s.autores !== false;
    this.input.map = buildMap(s.keys || {});
    this.input.shiftRemapped = Object.values(this.input.map).includes('shift') || this.input.map.shift === '__none';
    this.settings = s;
    this.view.setGoogleKey(s.googleKey || '');
    const pr = { low: 0.75, medium: 1, high: 2 }[s.quality] || 2, dpr = window.devicePixelRatio || 1;
    // Ultra: rendered at 1.5x the screen's pixels (supersampling) - for strong graphics cards
    this.basePr = (s.quality === 'ultra' ? Math.min(3, dpr * 1.5) : Math.min(dpr, pr)) * (s.power ? 0.75 : 1);
    this.curPr = this.basePr; this.renderer.setPixelRatio(this.curPr);
    this.view.setQuality(s.quality);
    if (this.view.weather !== (s.weather || 'clear')) this.view.setWeather(s.weather || 'clear');
    const tod = (this.place && TODS_OK.has(this.place.tod) && this.place.tod) || s.tod;          // (a town's defence is by day or by night for the whole room)
    if (this.view.timeOfDay !== tod) this.view.setTimeOfDay(tod);
    this.resize();
  }
  gameFlow(dt) {
    const st = this.state, p = this.player;
    if (this.stunts) this.stunts.step(dt);                     // (houses are solid; flying under the bridges)
    if (this.front) this.front.step(dt);                       // (the base is attacked while you are down, too)
    if (!p.alive) return;
    // the match's numbers (arcade.js): time in the air, gun rounds fired
    if (!p.onGround && !p.ejected) this.stats.t += dt;
    const ammo = p.gun.ammo;
    if (this.lastAmmo !== undefined && this.lastAmmoOf === p && ammo < this.lastAmmo) this.stats.gunShots += this.lastAmmo - ammo;
    this.lastAmmo = ammo; this.lastAmmoOf = p;
    if (!this.tutorial && !this.front) this.waveExtras();
    const field = this.terrain.airfield;
    const airborne = !p.onGround && p.pos.z - this.terrain.height(p.pos.x, p.pos.y) > 150;
    if ((st.subBanner === TAKEOFF_HINT || st.subBanner === TAKEOFF_HINT_NOAB) && airborne) {
      st.subBanner = '';
      this.hud.message('SIKERES FELSZÁLLÁS - húzd be a futóművet (G)', 'good', 4);
    }
    if (this.scenario === 'test') { this.testStep(dt); return; }
    if (this.scenario === 'race' || this.scenario === 'canyon' || this.scenario === 'tube' || this.scenario === 'free') return;
    // the waves: a team fight has none, in a room's co-op fight the host runs them (session.js)
    const waves = this.scenario !== 'pvp' && this.scenario !== 'front' && !this.net.guest;
    // reinforcements: the rest of a big wave comes in groups, when the first ones are thinned out (or after a while)
    if (waves && !this.tutorial && st.waveActive && st.reserve > 0) {
      st.reserveT += dt;
      if (this.enemiesAlive().length <= 1 || st.reserveT > REINFORCE_GAP) {
        const n = Math.min(st.reserve, 3);
        this.spawnEnemies(n, 6000); st.reserve -= n; st.reserveT = 0;
        this.hud.message(`ERŐSÍTÉS: még ${n} ellenség érkezik${st.reserve ? ` (utána még ${st.reserve})` : ''}`, 'warn', 4, 'reinf');
      }
    }
    const targetsLeft = this.scenario === 'strike' && st.site && this.world.ground ? this.world.ground.primaryLeft(st.site) : 0;
    if (waves && !this.tutorial && st.waveActive && !(st.reserve > 0) && !this.enemiesAlive().length && !targetsLeft) {
      st.waveActive = false; st.waveTimer = WAVE_DELAY;
      const scen = this.scenario;
      if (scen === 'strike') {
        const bonus = 200 * st.wave;
        this.addScore(bonus);
        this.hud.popup(`+${bonus} CÉLTERÜLET`, 'rgba(255,200,64,0.95)');
        this.hud.message('CÉLTERÜLET MEGSEMMISÍTVE – a bázison újrafegyverezhetsz; a következő célterület 20 s múlva jön', 'good', 6);
        this.sounds.play('medal', 0.6);
        st.waveTimer = 20;
      } else if (scen === 'duel') {
        st.duelWins++; st.duelStreak++; this.addScore(300); this.career.data.duelWins++;
        this.taskNote('duel');
        this.hud.popup('+300 PÁRBAJ', 'rgba(255,200,64,0.95)');
        this.hud.message('PÁRBAJ MEGNYERVE - a következő ellenfél pár másodperc múlva jön', 'good', 4);
        if (st.duelStreak >= 3) this.medal('duel3');
        st.waveTimer = 4;
      } else {
        const bonus = 100 * st.wave;
        this.addScore(bonus);
        this.hud.popup(`+${bonus} HULLÁM`, 'rgba(255,200,64,0.95)');
        this.waveEnd();
        if (!this.tutorial && !this.opts.benchmark) this.radio.say('awacs', `${this.radio.callsign}, Magic, picture clean.`, 1500);
        if (scen === 'survival') { st.waveTimer = 4; this.hud.message('HULLÁM TELJESÍTVE - a következő mindjárt jön', 'good', 4); }
        else this.hud.message('HULLÁM TELJESÍTVE - leszállhatsz a bázison újrafegyverezni', 'good', 5);
      }
      this.career.best('bestScore', st.score); this.career.save();
    }
    if (!this.tutorial && this.wantWingman() && !this.wingman && airborne) this.spawnWingman();
    if (waves && !this.tutorial && !st.waveActive && airborne) {
      st.waveTimer -= dt;
      if (st.waveTimer <= 0) this.spawnWave();
    }
    // arcade: every fired missile comes back on its rail RELOAD_TIME seconds later
    if (this.opts.mode === 'arcade') {
      for (const s of p.stations) {
        if (s.loaded && (!s.spec.rounds || s.rounds === s.spec.rounds)) { s.reload = undefined; continue; }
        s.reload = (s.reload ?? RELOAD_TIME * this.reloadMult()) - dt;
        if (s.reload <= 0) {
          s.loaded = true; s.rounds = s.spec.rounds || 0; s.reload = undefined; p.updateStores();
          if (!p.selected || p.missileCount(p.selected) === 0) p.select(s.key);
          this.hud.message(`${s.key} ÚJRATÖLTVE`, 'good', 1.5, 'reload');
        }
      }
    }
    // arcade: the gun and the flare / chaff dispensers refill too (full in 10 s, after a 2 s pause)
    if (this.opts.mode === 'arcade') {
      this.gunIdle = p.gun.firing ? 0 : (this.gunIdle || 0) + dt;
      this.cmIdle = p.cmHold ? 0 : (this.cmIdle || 0) + dt;
      const refill = (have, max, idle, key) => {
        if (have >= max || idle < 2) { this[key] = 0; return have; }
        this[key] = (this[key] || 0) + max / (RELOAD_TIME * this.reloadMult()) * dt;
        const n = Math.floor(this[key]); this[key] -= n;
        return Math.min(max, have + n);
      };
      p.gun.ammo = refill(p.gun.ammo, p.spec.gun.ammo, this.gunIdle, 'ammoAcc');
      p.flares = refill(p.flares, p.spec.cm.flares, this.cmIdle, 'flareAcc');
      p.chaff = refill(p.chaff, p.spec.cm.chaff, this.cmIdle, 'chaffAcc');
    }
    if (this.hangar.modOn('infcm') && !this.opts.benchmark) {          // hangar mod: endless flares and chaff
      p.flares = p.spec.cm.flares; p.chaff = p.spec.cm.chaff;
    }
    // both modes: landing on the base (on the concrete, slowed down) rearms, refuels and repairs at once
    const needs = p.hp < p.spec.hp || p.fm.fuel < p.spec.internalFuel * 0.95 || p.gun.ammo < p.spec.gun.ammo ||
      p.stations.some((s) => !s.loaded) || p.flares < p.spec.cm.flares;
    if (p.onGround && p.speed < 25 && needs && field.onPaved(p.pos.x, p.pos.y)) {
      p.rearm(); p.repair(); p.fm.fuel = p.spec.internalFuel;
      for (const s of p.stations) s.reload = undefined;
      this.hud.message('ÚJRAFEGYVERZÉS, TANKOLÁS, JAVÍTÁS KÉSZ', 'good', 4, 'service');
      if (!this.tutorial) this.medal('home');
      this.taskNote('rearm');
    }
  }
}

// ----------------------------------------------------------------- loading
// the offline single-file build (tools/build_offline.py) carries every asset inline as a data: URI
const assetUrl = (name) => (window.DOGFIGHT_ASSETS && window.DOGFIGHT_ASSETS[name]) || `assets/${name}`;

async function fetchJSON(url, onDone) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  const j = await r.json(); onDone(); return j;
}
async function fetchGLB(url, onDone) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  const g = await parseGLB(await r.arrayBuffer()); onDone(); return g;
}
function loadTexture(url, onDone) {
  return new Promise((res, rej) => new THREE.TextureLoader().load(url, (t) => { onDone(); res(t); }, undefined, () => rej(new Error(url))));
}

// the aircraft built in Blender (tools/blender): assets/<model>.glb
// the missiles' models (render.js MISSILE_MODELS picks one by the missile's name)
const MISSILE_GLBS = ['aim9m', 'aim120c', 'r73', 'r77', 'r27r', 'r33', 'asraam', 'micair', 'micaem', 'meteor', 'pl10', 'pl15'];
const GLB_MODELS = ['f16', 'fa18', 'f22', 'f15', 'f15a', 'f35', 'su35', 'su57', 'mig29', 'mig31', 'gripen', 'typhoon', 'rafale', 'j20', 't38', 't45', 't6'];

async function boot() {
  const status = $('status'), bar = $('bar');
  if (!THREE) { status.textContent = 'A three.js nem töltődött be - ellenőrizd az internetkapcsolatot.'; return; }
  let done = 0;
  const total = 8 + MISSILE_GLBS.length + GLB_MODELS.length;
  const tick = () => { done++; bar.style.width = `${done / total * 100}%`; };
  let assets;
  try {
    const [f16, terrain, viper, aggressor, terrainTex, cockpitTex, ...models] = await Promise.all([
      fetchJSON(assetUrl('f16.json'), tick), fetchJSON(assetUrl('terrain.json'), tick),
      loadTexture(assetUrl('livery_viper.jpg'), tick), loadTexture(assetUrl('livery_aggressor.jpg'), tick),
      loadTexture(assetUrl('terrain_color.jpg'), tick), loadTexture(assetUrl('cockpit.png'), tick),
      ...[...MISSILE_GLBS, ...GLB_MODELS].map((k) => fetchGLB(assetUrl(`${k}.glb`), tick))]);
    const glb = {};
    [...MISSILE_GLBS, ...GLB_MODELS].forEach((k, i) => { glb[k] = models[i]; });
    assets = { f16, terrain, viper, aggressor, terrainTex, cockpitTex, glb };
  } catch (e) {
    status.textContent = 'Betöltési hiba: ' + e.message; console.error(e); return;
  }
  status.textContent = 'Kész!';
  $('loading').hidden = true;
  $('menu').hidden = false;
  // offer the one-file offline copy where a plain download link works (GitHub Pages or a local server)
  if (!window.DOGFIGHT_ASSETS && /github\.io$|^localhost$|^127\./.test(location.hostname)) $('download').hidden = false;
  // Settings: mouse (aim and cockpit stick sensitivity 5..200 %, inverted Y), sound, voice, graphics quality,
  // field of view, time of day, touch controls and rumble.  Every control carries data-key; the main menu and
  // the pause screen show the same values; all of it is remembered in this browser.
  const settings = { googleKey: '', aim: 60, stick: 60, invert: false, volume: 70, voice: true, quality: 'high', fov: 70, tod: 'day', weather: 'clear', touch: 'auto', rumble: true, tsize: '100', lefty: false, gyro: false, power: false, autores: true,
    music: 'off', musicVol: 50, keys: {} };
  // music (console-sound): starts on the first click (browsers keep audio silent until the player acts)
  const music = window.dogfightMusic = new Music();
  const syncMusic = () => {
    music.setVolume(settings.musicVol / 100);
    if (music.track !== settings.music && (settings.music !== 'own' || music.ownUrl)) music.play(settings.music);
  };
  addEventListener('pointerdown', () => { if (music.ctx && music.ctx.state !== 'running') music.ctx.resume(); syncMusic(); }, { once: true });
  const hangar = window.dogfightHangar = new Hangar();
  const research = window.dogfightResearch = new Research(hangar.data.earned);
  try { Object.assign(settings, JSON.parse(localStorage.getItem('dogfight-settings') || '{}')); } catch (e) { /* private mode */ }
  const applySettings = () => {
    for (const el of document.querySelectorAll('[data-key]')) {
      const v = settings[el.dataset.key];
      if (el.matches('.sens-val')) el.textContent = `${v}${el.dataset.unit || '%'}`;
      else if (el.type === 'checkbox') el.checked = !!v;
      else if (el.type === 'radio') el.checked = el.value === String(v);
      else el.value = v;
    }
    if (window.game) window.game.applySettings(settings);
    if (navigator.userActivation ? navigator.userActivation.hasBeenActive : music.ctx) syncMusic();
    try { localStorage.setItem('dogfight-settings', JSON.stringify(settings)); } catch (e) { /* private mode */ }
  };
  for (const el of document.querySelectorAll('select[data-key]')) {
    el.addEventListener('change', () => { settings[el.dataset.key] = el.value; applySettings(); });
  }
  $('own-music').addEventListener('change', (e) => {
    const f = e.target.files[0]; if (!f) return;
    music.loadOwn(f); $('own-name').textContent = f.name;
    settings.music = 'own'; music.track = null; applySettings();
  });
  keyEditor($('keys-list'), settings.keys, applySettings);
  for (const el of document.querySelectorAll('input[data-key]')) {
    const key = el.dataset.key;
    el.addEventListener(el.type === 'range' ? 'input' : 'change', () => {
      if (el.type === 'range') settings[key] = Number(el.value);
      else if (el.type === 'checkbox') settings[key] = el.checked;
      else if (el.type === 'radio' && el.checked) settings[key] = el.value;
      else if (el.type === 'text') settings[key] = el.value.trim();
      applySettings();
    });
    el.addEventListener('click', (e) => e.stopPropagation());
  }
  for (const el of document.querySelectorAll('#pause .seg label')) el.addEventListener('click', (e) => e.stopPropagation());
  applySettings();
  // Career: totals and medals over every match (career.js), shown in the main menu
  const career = window.dogfightCareer = new Career();
  const renderCareer = () => {
    const c = career.data, got = ACHIEVEMENTS.filter((a) => career.has(a.id)).length;
    const acc = c.missilesFired ? Math.round((c.irKills + c.arhKills) / c.missilesFired * 100) : 0;
    const stat = (v, t) => `<div class="stat"><b>${v}</b><span>${t}</span></div>`;
    $('career-body').innerHTML = `<div class="stats">${stat(c.kills, 'lelövés')}${stat(c.deaths, 'halál')}` +
      `${stat(c.deaths ? (c.kills / c.deaths).toFixed(2) : c.kills, 'K/D arány')}${stat(c.bestScore, 'legjobb pont')}` +
      `${stat(c.bestWave, 'legjobb hullám')}${stat(c.bestSurvival, 'túlélés rekord')}${stat(c.bestStreak, 'leghosszabb sorozat')}` +
      `${stat(c.duelWins, 'megnyert párbaj')}${stat(`${c.gunKills} / ${c.irKills} / ${c.arhKills}`, 'ágyú / AIM-9 / AIM-120')}` +
      `${stat(acc + '%', 'rakéta-találati arány')}${stat(formatTime(c.flightTime), 'repült idő')}${stat(`${got} / ${ACHIEVEMENTS.length}`, 'kitüntetés')}</div>` +
      `<div class="medals">${ACHIEVEMENTS.map((a) => `<div class="medal${career.has(a.id) ? ' got' : ''}"><b>${a.name}</b>${a.desc}</div>`).join('')}</div>`;
  };
  renderCareer();
  $('career-reset').addEventListener('click', () => {
    if (confirm('Biztosan törlöd az összes statisztikát és kitüntetést?')) { career.reset(); renderCareer(); }
  });
  // the menu's choices are remembered too
  const MENU_KEY = 'dogfight-menu';
  let menuSaved = {};
  try { menuSaved = JSON.parse(localStorage.getItem(MENU_KEY) || '{}'); } catch (e) { /* private mode */ }
  const pick = (name) => document.querySelector(`input[name=${name}]:checked`).value;
  const setPick = (name, v) => { const el = document.querySelector(`input[name=${name}][value="${v}"]`); if (el) el.checked = true; };
  // the plane picker (every jet, in groups) and the enemy chips (any number of them)
  const ALL = { ...AIRCRAFT, ...TRAINERS };
  $('plane-pick').innerHTML = PLANE_GROUPS.map(([g, keys]) => `<div class="grp"><span>${g}</span>${keys.map((k) =>
    `<input type="radio" name="plane" id="p-${k}" value="${k}"${k === 'f16' ? ' checked' : ''}><label for="p-${k}">${ALL[k].short}</label>`).join('')}</div>`).join('');
  $('foe-pick').innerHTML = PLANE_GROUPS.filter(([g]) => g !== 'Gyakorlógépek').map(([g, keys]) => `<div class="grp"><span>${g}</span>${keys.filter((k) => BANDITS[k]).map((k) =>
    `<input type="checkbox" name="foe" id="f-${k}" value="${k}"><label for="f-${k}">${ALL[k].short}</label>`).join('')}</div>`).join('');
  $('belt-pick').innerHTML = Object.values(BELTS).map((b) => `<input type="radio" name="belt" id="b-${b.id}" value="${b.id}"${b.id === 'mixed' ? ' checked' : ''}><label for="b-${b.id}">${b.name}</label>`).join('');
  const foes = () => [...document.querySelectorAll('input[name=foe]:checked')].map((e) => e.value);
  // by battle rating (specs.js BR): the enemies match the chosen jet, the chips are only a look at who comes
  $('foe-br').checked = menuSaved.br !== false;
  const showBR = () => {
    const on = $('foe-br').checked, k = pick('plane'), list = brFoes(k);
    $('foe-pick').classList.toggle('bymatch', on);
    for (const el of document.querySelectorAll('#foe-pick label')) el.classList.toggle('brm', on && list.includes(el.htmlFor.slice(2)));
    $('foe-br-hint').textContent = on ? `a géped harcértéke ${fmtBR(k)} · ellenfelek ${fmtBR(list.reduce((a, x) => (BR[x] < BR[a] ? x : a)))}–${fmtBR(list.reduce((a, x) => (BR[x] > BR[a] ? x : a)))}: ${list.map((x) => ALL[x].short).join(', ')}` : '';
  };
  for (const k of menuSaved.foes && menuSaved.foes.length ? menuSaved.foes : [menuSaved.foe && menuSaved.foe !== 'mixed' ? menuSaved.foe : 'f16']) { const el = $('f-' + k); if (el) el.checked = true; }
  const foeHint = () => { const n = foes().length; $('foe-hint').textContent = n ? `${n} típus · kattints újra a kivételhez` : 'jelölj ki legalább egyet (különben F-16C jön)'; };
  for (const name of ['plane', 'mode', 'diff', 'scen', 'wing', 'belt', 'tarm', 'tdmg']) if (menuSaved[name] !== undefined) setPick(name, menuSaved[name]);
  if (!document.querySelector('input[name=plane]:checked')) $('p-f16').checked = true;
  if (menuSaved.enemies) $('enemies').value = menuSaved.enemies;
  $('assist').checked = menuSaved.assist ?? !menuSaved.plane;
  // the place (world map): saved with the menu, built when a match starts there
  let place = menuSaved.place && !/^(city|war)-/.test(menuSaved.place.id) ? menuSaved.place : PLACES[0], townKeep = null, planeKeep = null;          // (townKeep: the menu's place while a town is defended)
  const showPlace = () => { $('place-name').textContent = place.name; };
  showPlace();
  const picker = new MapPicker();
  $('place-open').addEventListener('click', () => picker.open(place, (p) => { place = p; showPlace(); saveMenu(); }));
  const placeKey = (p) => (p && p.lat !== null && p.lat !== undefined ? `${p.lat.toFixed(4)},${p.lon.toFixed(4)}${p.site ? `:${p.site.kind}:${Math.round((p.site.bearing || 0) * 10)}${p.site.navy ? 'n' : ''}` : ''}` : 'island');
  const saveMenu = () => {
    const m = { arms: menuSaved.arms || {}, place };
    for (const name of ['plane', 'mode', 'diff', 'scen', 'wing', 'belt', 'tarm', 'tdmg']) m[name] = pick(name);
    m.foes = foes(); m.br = $('foe-br').checked;
    m.enemies = $('enemies').value;
    m.assist = $('assist').checked;
    m.full = menuSaved.full;
    menuSaved = m;
    try { localStorage.setItem(MENU_KEY, JSON.stringify(m)); } catch (e) { /* private mode */ }
  };
  const SCEN_HINT = { waves: 'egyre nagyobb hullámok, a bázison újratölthetsz – szobában a barátaiddal együtt harcoltok', pvp: 'barátok egymás ellen, A és B csapatban, a harci zóna két oldaláról – ehhez szoba kell (Barátokkal)', canyon: 'alacsony repülés a völgyben, célpont a végén, meredek kihúzás a gerincen át – 2:15 alatt (Grand Canyon)', tube: 'üvegrács-alagút úttal, 3 kör, a körök és a legjobb idő mérve – a barátaiddal egymás ellen is', free: 'szabad repülés ellenség nélkül – a barátaiddal együtt, formációban', duel: '1 ellenfél szemből - minden kör tele géppel, a levegőben indul',
    front: 'a 3. világháború támadásai a bázisod ellen: drónraj, bombázók, ejtőernyősök, ászok – védd meg egyedül vagy a szobában a barátaiddal!',
    survival: 'egy életed van, a hullámok gyorsan jönnek - meddig bírod?',
    strike: 'bombák és rakéták: tankoszlop, hangárok, a légvédelem (rakéta, gépágyú) visszalő – a kör a HUD-on mutatja, hová csapódik; 3: bomba/rakéta',
    test: 'bármelyik gép, végtelen lőszer, céldrónok és lőtér – próbáld ki a fegyvereket, a sérülés ki is kapcsolható' };
  const DIFF_HINT = { easy: 'pont ×0,6', normal: 'pont ×1', hard: 'pont ×1,5', ace: 'teljes erejű ellenfél · pont ×2' };
  const showHints = () => { $('scen-hint').textContent = SCEN_HINT[pick('scen')]; $('diff-hint').textContent = DIFF_HINT[pick('diff')]; $('test-row').hidden = pick('scen') !== 'test'; };
  for (const el of document.querySelectorAll('input[name=tarm], input[name=tdmg]')) el.addEventListener('change', () => saveMenu());
  for (const el of document.querySelectorAll('input[name=scen], input[name=diff], input[name=foe], input[name=wing], #enemies, #assist')) {
    el.addEventListener('change', () => { showHints(); foeHint(); saveMenu(); });
  }
  // picking enemies by hand turns the battle rating off; the jet's rating changes who comes
  for (const el of document.querySelectorAll('input[name=foe]')) el.addEventListener('change', () => { if ($('foe-br').checked) { $('foe-br').checked = false; showBR(); saveMenu(); } });
  $('foe-br').addEventListener('change', () => { showBR(); saveMenu(); });
  for (const el of document.querySelectorAll('input[name=plane]')) el.addEventListener('change', showBR);
  foeHint(); showBR();
  showHints();
  // Loadout editor: how many AIM-9M and AIM-120A; the stations are filled like the real jet would carry them
  // (specs.js buildLoadout), the row of chips shows where each one hangs.
  const arms = { 'AIM-9M': 0, 'AIM-120A': 0 };
  // hangar (shop): credits and paint
  const hangarUI = new HangarUI(hangar, career, () => refreshShop(), research,
    (k) => { setPick('plane', k); const el = $('p-' + k); if (el) el.dispatchEvent(new Event('change')); },
    () => { refreshShop(); if (room.open) room.introduce(me()); });      // the own paint changed: the room gets it
  const refreshShop = () => {
    $('menu-credits').textContent = `${hangar.data.credits.toLocaleString('hu-HU')} kredit · ${research.kp.toLocaleString('hu-HU')} KP · festés: ${loadPaint().on ? 'Saját festés' : hangar.skin.name}`;
  };
  research.onChange(() => refreshShop());
  $('open-hangar').addEventListener('click', () => hangarUI.open());
  hangar.onChange(refreshShop);
  refreshShop();
  // combat tasks (challenges.js): the day's three tasks in the menu and on the quick start screen
  const tasks = taskStore();
  const renderTasks = () => {
    const list = tasks.today(), done = list.filter((t) => t.done).length, nr = tasks.nextReward();
    const got = REWARDS.filter((r) => tasks.unlocked(r.id)).length;
    const rows = list.map((t) => `<div class="task${t.done ? ' done' : ''}"><span class="tier ${t.tier.id}">${t.tier.name}</span><span class="tt">${t.text}</span>` +
      `<span class="tr">${t.done ? '✔ kész' : `${progressText(t, t.have)}<br>+${t.tier.kp} KP${t.tier.id === 'hard' && nr ? ' +🎁' : ''}`}</span>` +
      `<div class="tb"><i style="width:${Math.min(100, t.have / t.n * 100).toFixed(1)}%"></i></div></div>`).join('');
    const html = `<div class="tasks"><div class="th"><b>🎯 Napi harci feladatok · ${done}/3</b><span>újak ${Tasks.untilTomorrow()} múlva</span></div>${rows}` +
      `<div class="tfoot">🎁 A nehéz feladat jutalma: ${nr ? `<b>${nr.name}</b>` : '+150 KP (minden jutalom megvan)'} · feloldva ${got}/${REWARDS.length} · meccs közben kihívások is jönnek</div></div>`;
    $('menu-tasks').innerHTML = html; $('q-tasks').innerHTML = html;
  };
  tasks.onChange(renderTasks); renderTasks();
  setInterval(renderTasks, 60000);
  const plane = () => ALL[document.querySelector('input[name=plane]:checked').value];
  const defaults = (spec) => {
    const l = Object.values(spec.loadouts.default);
    arms['AIM-9M'] = l.filter((k) => k === 'AIM-9M').length; arms['AIM-120A'] = l.filter((k) => k === 'AIM-120A').length;
  };
  // research.js: which jets are yours (the chips get a lock, the hint says how to get the jet)
  const lockHint = (k) => {
    const st = research.status(k);
    if (st === 'own') return '';
    if (st === 'free') return `🎁 ingyenes választás: az első felszállással a tiéd lesz (még ${research.free} ingyenes gép) · `;
    const enough = research.kp >= jetPrice(k);
    return `🔒 zárolt: ${jetPrice(k)} KP (${enough ? 'van elég KP-d!' : `neked ${research.kp}`}) – Hangár → Fejlesztési fa · tesztrepülésben kipróbálható · `;
  };
  const lockMarks = () => {
    for (const el of document.querySelectorAll('#plane-pick label')) el.classList.toggle('locked', research.status(el.htmlFor.slice(2)) === 'locked');
  };
  const showLoadout = () => {
    const spec = plane(), lim = loadoutLimits(spec);
    for (const key of ['AIM-9M', 'AIM-120A']) {
      const other = key === 'AIM-9M' ? 'AIM-120A' : 'AIM-9M';
      // a weapon can have as many as its stations, as long as the other one still fits on the rest
      arms[key] = clamp(arms[key], 0, Math.min(lim[key], lim.total - arms[other]));
    }
    let { layout, left } = buildLoadout(spec, arms['AIM-9M'], arms['AIM-120A']);
    while (left['AIM-9M'] > 0 || left['AIM-120A'] > 0) {          // did not fit: take back what is left over
      arms['AIM-9M'] -= left['AIM-9M']; arms['AIM-120A'] -= left['AIM-120A'];
      ({ layout, left } = buildLoadout(spec, arms['AIM-9M'], arms['AIM-120A']));
    }
    $('n9').textContent = arms['AIM-9M']; $('n120').textContent = arms['AIM-120A'];
    menuSaved.arms = { ...(menuSaved.arms || {}), [spec.id]: { ...arms } };
    const nums = Object.keys(spec.stations).map(Number).sort((a, b) => a - b);
    if (spec.heavy) {                                              // a bomber's load is fixed: what hangs in its bays
      const L = spec.loadouts.default, kg = nums.reduce((m, n) => m + (AG_WEAPONS[L[n]] || {}).mass, 0);
      $('stations').innerHTML = nums.map((n) => { const w = AG_WEAPONS[L[n]]; return `<span class="st s120" title="${w.label || L[n]}"><i>${w.rounds || 1}×</i>${w.short}</span>`; }).join('');
      $('loadout-hint').textContent = `${(kg / 1000).toFixed(1).replace('.', ',')} t bomba · tartsd nyomva a Szóközt: sorozat`;
    } else $('stations').innerHTML = nums.map((n) => {
      const w = layout[n], cls = w === 'AIM-9M' ? 'st s9' : w === 'AIM-120A' ? 'st s120' : 'st';
      return `<span class="${cls}" title="${n}. állomás: ${w || 'üres'}"><i>${n}</i>${w === 'AIM-9M' ? '9M' : w === 'AIM-120A' ? '120' : '–'}</span>`;
    }).join('');
    const mass = Object.values(layout).reduce((m, k) => m + (k === 'AIM-9M' ? 86 : 152), 0);
    if (!spec.heavy) $('loadout-hint').textContent = `${arms['AIM-9M'] + arms['AIM-120A']} rakéta · ${mass} kg`;
    $('brand').textContent = spec.callsign;
    $('plane-hint').textContent = lockHint(spec.id) + ({
      fa18: '2 × F414 · 196 kN · nagy állásszög, lassabb energia',
      f22: '2 × F119 · 312 kN · a legjobb légi harcos: 10 G, villámgyors lock, a rakéták nehezen követik',
      f15: '2 × F110 · 263 kN · 9 G, nagy tolóerő, akár 12 rakéta, APG-82',
      f15a: '2 × F100-229 · 258 kN · TVC (Tab), kacsaszárny, Cobra',
      f16: '1 × F110 · 132 kN · 9 G, jobb tolóerő/tömeg',
    }[spec.id] || `${spec.name} · ${spec.engines} hajtómű, ${Math.round(spec.thrustAb / 1000)} kN · ${spec.gMax} G${spec.trainer ? ' · gyakorlógép, fegyver nélkül' : spec.heavy ? ' · bombázó: Csapásmérés vagy Tesztrepülés módban a legjobb' : ''}`);
    lockMarks();
  };
  const restoreArms = (spec) => { const a = menuSaved.arms && menuSaved.arms[spec.id]; if (a) Object.assign(arms, a); else defaults(spec); };
  for (const el of document.querySelectorAll('input[name=plane]')) el.addEventListener('change', () => { restoreArms(plane()); showLoadout(); saveMenu(); });
  for (const [id, key, d] of [['m9', 'AIM-9M', -1], ['p9', 'AIM-9M', 1], ['m120', 'AIM-120A', -1], ['p120', 'AIM-120A', 1]]) {
    $(id).addEventListener('click', () => { arms[key] += d; showLoadout(); saveMenu(); });
  }
  $('ld-default').addEventListener('click', () => { defaults(plane()); showLoadout(); saveMenu(); });
  restoreArms(plane()); showLoadout();
  research.onChange(() => { showLoadout(); if (!$('quick').hidden) qPlanes(); });
  // The main menu starts a match, and the game can come back to it any time (Esc -> Főmenü), during a match
  // or after it: from there the match continues (Folytatás) or a new one starts on the same scene.
  let fromPeer = false;
  // who I am in a room: the name typed in the room window (else the career call sign) and the chosen jet
  const netName = () => {
    let n = '';
    try { n = localStorage.getItem('dogfight.netName') || ''; } catch (e) { /* private mode */ }
    return n || (window.dogfightCareerMode && window.dogfightCareerMode.s && window.dogfightCareerMode.s.callsign) || 'Pilóta';
  };
  const me = () => ({ n: netName(), a: document.querySelector('input[name=plane]:checked').value, p: loadPaint() });
  const start = (airStart, tutorial = false, benchmark = false, over = null) => {
    const difficulty = document.querySelector('input[name=diff]:checked').value;
    const enemies = Number($('enemies').value);
    const mode = document.querySelector('input[name=mode]:checked').value;
    const aircraft = document.querySelector('input[name=plane]:checked').value;
    const enemyTypes = foes().length ? foes() : ['f16'], brMatch = $('foe-br').checked;
    const loadout = buildLoadout(ALL[aircraft], arms['AIM-9M'], arms['AIM-120A']).layout;
    const scenario = tutorial ? 'waves' : pick('scen'), wingman = tutorial ? 0 : Number(pick('wing'));
    const opts = benchmark
      ? { airStart: true, difficulty: 'normal', enemies: 4, mode: 'arcade', aircraft, enemyTypes: ['f16', 'fa18', 'su35', 'typhoon'], loadout, tutorial: false, scenario: 'waves', wingman: 0, benchmark: true }
      : { airStart: (airStart === true) || tutorial, carrierStart: airStart === 'carrier' && !tutorial, difficulty, enemies, mode: tutorial ? 'arcade' : mode, aircraft, enemyTypes, brMatch, loadout, tutorial, scenario, wingman,
        assist: !tutorial && $('assist').checked, belt: pick('belt'), testArm: pick('tarm'), testDamage: pick('tdmg') };
    if (over && !benchmark && !tutorial) Object.assign(opts, over); if (opts.war && opts.war.ground && opts.war.ground.k !== 'awacs' && !tutorial) opts.agLoad = String(opts.war.ground.k || 'army');          // (a strike flown by the room: bombs for everybody)
    // research.js: you fly your own jets (test flight: any jet).  A jet that is not yours yet is one of the two
    // free picks while you have one; a match the room starts takes your first own jet instead of a locked one.
    let jetNote = null;
    if (!tutorial && !benchmark && !opts.onWar && !opts.lend && !opts.war && opts.scenario !== 'test' && !research.owns(opts.aircraft)) {
      const name = ALL[opts.aircraft].short;
      if (research.pickFree(opts.aircraft)) jetNote = `${name}: a tiéd! (ingyenes választás${research.free ? `, még ${research.free} maradt` : ''})`;
      else if (fromPeer) {
        const k = research.ownedList()[0] || 'f16';
        setPick('plane', k); restoreArms(ALL[k]); showLoadout();
        opts.aircraft = k; opts.loadout = buildLoadout(ALL[k], arms['AIM-9M'], arms['AIM-120A']).layout;
        jetNote = `${name} még zárolt – a saját ${ALL[k].short} gépeddel repülsz`;
      } else {
        const p = jetPrice(opts.aircraft);
        quickNote = research.kp >= p ? `🔒 A(z) ${name} még zárolt, de van elég KP-d (${research.kp}): fejleszd ki a Hangárban (Fejlesztési fa).`
          : `🔒 A(z) ${name} még zárolt: ${p} KP kell (neked ${research.kp}, kb. ${Math.ceil((p - research.kp) / KP_KILL)} lelövés hiányzik). Válassz saját gépet, vagy próbáld ki tesztrepülésben.`;
        $('menuerr').textContent = quickNote;
        showLobbyMenu(); qPlanes();
        return;
      }
    }
    $('menuerr').textContent = ''; quickNote = '';
    // the canyon run needs a canyon: the Grand Canyon, unless a world place is chosen
    if (opts.scenario === 'canyon' && placeKey(place) === 'island') { place = PLACES.find((q) => q.id === 'grandcanyon') || place; showPlace(); }
    saveMenu();
    if (!tutorial && !benchmark && room.open && NET_SCENS.has(opts.scenario)) {
      room.introduce(me());                                    // the jet may have changed in the menu
      // the whole room flies the same match (a friend who joins later comes straight into it)
      if (!fromPeer) room.send({ t: 'start', scen: opts.scenario, quick: !!opts.quick, ...(opts.war ? { war: opts.war } : {}), place: placeKey(place) === 'island' ? null : { id: place.id, name: place.name, lat: place.lat, lon: place.lon, ...(place.tod ? { tod: place.tod } : {}), ...(place.site ? { site: { kind: place.site.kind, bearing: place.site.bearing } } : {}) } });
    }
    if (!tutorial && !benchmark) { career.data.matches++; career.save(); }
    $('menu').hidden = true;
    let game = window.game;
    const fresh = !game;
    if (game && placeKey(game.place) === placeKey(place)) { if (placeKey(place) !== 'island') game.place = place; game.newMatch(opts); }
    else if (game) { goPlace(game, opts); return; }
    else {
      game = makeGame(opts);
      if (!game) return;
    }
    applySettings();
    if (jetNote) setTimeout(() => window.game && window.game.hud.message(jetNote, 'info', 4, 'jet'), 600);
    if (fresh && placeKey(place) !== 'island') { goPlace(game, opts); return; }
    game.resume();
  };
  // the one game object: made on the first start, then reused (new matches on the same scene)
  function makeGame(opts) {
    let game;
    try { game = new Game(assets, opts); }
    catch (e) { console.error(e); $('menu').hidden = false; $('menuerr').textContent = 'Hiba: ' + e.message + ' (WebGL szükséges)'; return null; }
    window.game = game;
    {
      game.onTutorialEnd = () => { showMenu(); $('current').textContent = 'Az oktatás véget ért. Folytatás = szabad repülés hullámokkal, vagy indíts új játékot.'; };
      // performance test done: pick the quality from the measured frame rate (console-tester)
      game.onBenchmark = (r) => {
        const was = settings.quality, order = ['low', 'medium', 'high'], names = { low: 'Gyors', medium: 'Közepes', high: 'Szép' };
        let q = was;
        if (r.fps < 28 || r.low < 20) q = order[Math.max(0, order.indexOf(was) - 1)];
        else if (r.fps > 55 && r.low > 40) q = order[Math.min(2, order.indexOf(was) + 1)];
        settings.quality = q; applySettings();
        game.newMatch({ ...game.opts, benchmark: false }); game.state.paused = true;
        showMenu();
        $('current').textContent = 'Teszt kész – indíts új játékot.';
        $('menu').querySelector('details.more').open = true;
        $('bench-msg').textContent = `Átlag ${Math.round(r.fps)} FPS, a leglassabb 10%: ${Math.round(r.low)} FPS (${names[was]}) → ${q === was ? 'a mostani beállítás jó' : 'beállítva: ' + names[q]}.`;
      };
    }
    return game;
  }
  // career mode (careermode.js): one flight with its own activity (back seat, school, mission), at a place of
  // the world ({lat, lon, name}) or on the island (null).  Resolves with the game once it flies.
  const launch = async (o, where) => {
    const spec = ALL[o.aircraft] || ALL.f16;
    let loadout = 'default';
    try {
      const l = Object.values(spec.loadouts.default);
      loadout = buildLoadout(spec, l.filter((k) => k === 'AIM-9M').length, l.filter((k) => k === 'AIM-120A').length).layout;
    } catch (e) { /* the spec's own default */ }
    const opts = { airStart: false, carrierStart: false, difficulty: 'normal', enemies: 0, mode: 'realistic', enemyTypes: ['su35'], loadout,
      tutorial: false, scenario: 'waves', wingman: 0, ...o, aircraft: spec.id in ALL ? spec.id : o.aircraft };
    $('menu').hidden = true; $('quick').hidden = true;              // a flight never starts under the start screen
    let game = window.game;
    if (!game) { game = makeGame({ ...opts, activity: null }); if (!game) return null; }
    if (placeKey(game.place) !== placeKey(where)) {
      $('worldload').hidden = false; $('wl-name').textContent = where ? where.name : 'Sziget'; $('wl-bar').style.width = '0%';
      try { await game.loadPlace(where, (msg, f) => { $('wl-status').textContent = msg; $('wl-bar').style.width = `${Math.round(f * 100)}%`; }); }
      catch (e) {
        console.error(e);
        $('wl-status').textContent = `Nem sikerült letölteni (${e.message}) – a szigeten repülsz.`;
        await new Promise((r) => setTimeout(r, 2000));
        await game.loadPlace(null);
      }
      $('worldload').hidden = true;
    }
    applySettings();
    game.newMatch(opts);
    if (o.tod) game.view.setTimeOfDay(o.tod);
    if (o.weather) game.view.setWeather(o.weather);              // (the war's fronts have their own weather; the next match goes back to the setting)
    game.resume();
    return game;
  };
  const careerMode = new CareerMode(launch);
  careerMode.onClose = () => goLobby();
  window.dogfightCareerMode = careerMode;
  // the war's missions without a career (single.js)
  const single = window.dogfightSingle = new SingleMissions(launch, { research, onClose: () => goLobby() });
  for (const id of ['open-single', 'q-single']) { const el = $(id); if (el) el.addEventListener('click', () => { const g = window.game; if (g) { g.inMenu = true; g.pause(); g.showOverlay(null); } single.open(); }); }
  // the war as a Hungarian pilot, with a save of its own (hungary.js)
  const hun = window.dogfightHungary = new HungarianWar(launch); hun.onClose = () => goLobby();
  // the war of a room (coopwar.js): one map for everybody
  const coop = window.dogfightCoop = new CoopWar(launch); coop.onClose = () => share.o.home(); coop.jet = () => pick('plane'); coop.nameOf = () => netName();
  const share = window.dogfightWarShare = new WarShare({ hosts: [careerMode, hun, coop], changed: () => dlgShow(), home: () => { if (window.game && !window.game.opts.lobby) window.dogfightRoomBack(true); else { $('menu').hidden = true; $('quick').hidden = false; $('net-host').click(); } },
    free: () => { const g = window.game; return !g || g.inMenu || !!g.opts.lobby; }, hide: () => { nd.open(false); $('menu').hidden = true; $('quick').hidden = true; } });
  for (const id of ['open-hun', 'q-hun']) { const el = $(id); if (el) el.addEventListener('click', () => { const g = window.game; if (g) { g.inMenu = true; g.pause(); g.showOverlay(null); } hun.open(); }); }
  // the story (story.js): eight chapters with a briefing, stars and KP
  const story = window.dogfightStory = new Story({ launch, research, onClose: () => goLobby() });
  const openStory = () => { const g = window.game; if (g) { g.inMenu = true; g.pause(); g.showOverlay(null); } story.open(); };
  for (const id of ['open-story', 'q-story']) { const el = $(id); if (el) el.addEventListener('click', openStory); }
  for (const id of ['open-career', 'q-career']) $(id).addEventListener('click', () => { const g = window.game; if (g) { g.inMenu = true; g.pause(); g.showOverlay(null); } careerMode.open(); });
  // a match somewhere else: download and build the place (progress screen), then start
  const goPlace = async (game, opts) => {
    $('worldload').hidden = false; $('wl-name').textContent = place.name; $('wl-bar').style.width = '0%';
    try {
      await game.loadPlace(place, (msg, f) => { $('wl-status').textContent = msg; $('wl-bar').style.width = `${Math.round(f * 100)}%`; });
    } catch (e) {
      console.error(e);
      $('wl-status').textContent = `Nem sikerült (${e.message}) – az eredeti szigeten indul.`;
      await new Promise((r) => setTimeout(r, 2500));
      place = PLACES[0]; showPlace(); saveMenu();
      await game.loadPlace(null);
    }
    game.newMatch(opts);
    $('worldload').hidden = true;
    applySettings();
    game.resume();
  };
  // Playing together (net.js, session.js): a room with a short code - the host opens it, the friends type the code
  // (or open the invite link); the old copy-paste codes still work for two players when the broker cannot be reached.
  const nd = { open: (v) => { $('netdlg').hidden = !v; } };
  const shareBase = /^https?:$/.test(location.protocol) ? location.origin + location.pathname : 'https://davidlipcs.github.io/Dogfight/';
  const inviteText = () => `Gyere repülni velem a Dogfight Plusban! Szobakód: ${room.code} – ${shareBase}?room=${room.code}`;
  const planeName = (k) => (ALL[k] ? ALL[k].short || ALL[k].callsign || k : k);
  const netShow = () => {
    const st = room.status, n = room.members.size;
    $('net-state').textContent = st === 'open' ? `${room.code ? 'SZOBA ' + room.code : 'szoba (kódmásolós)'} · ${n} pilóta${room.role === 'host' ? ' · te nyitottad' : ''}`
      : st === 'connecting' ? 'kapcsolódás…' : st === 'closed' ? `megszakadt${room.reason ? ': ' + room.reason : ''}` : 'nincs szoba';
    $('net-state').classList.toggle('on', st === 'open');
    $('net-host').textContent = st === 'open' ? '👥 A szoba' : '👥 Szobát nyitok';
    $('net-join').textContent = st === 'open' ? '🚪 Kilépek' : '🔗 Belépek kóddal';
    if (!$('netdlg').hidden) dlgShow();
  };
  // the room window: the code, the invite and who is in (or, when not in a room, the way in)
  let dlgMode = 'room';
  const dlgShow = () => {
    const open = room.open;
    $('nd-codewrap').hidden = !open;
    if (!open) $('nd-startwrap').hidden = true;
    $('nd-joinwrap').hidden = open || dlgMode !== 'join';
    $('nd-leave').hidden = !open;
    $('nd-old').hidden = room.role === 'guest' || room.status === 'connecting' || dlgMode === 'join';
    if (open) {
      $('nd-title').textContent = room.code ? `Szoba: ${room.code}` : 'Szoba';
      $('nd-code').textContent = room.code || '–';
      $('nd-link').value = room.code ? inviteText() : '';
      $('nd-share').hidden = !room.code;
      $('nd-help').textContent = room.role === 'host'
        ? 'Küldd el a kódot vagy a meghívót a barátaidnak (Messenger, Discord…). Aki beírja, belép – akár meccs közben is. Amit a Küldetésnél indítasz, azt az egész szoba együtt repüli.'
        : 'Bent vagy a szobában. Amit bárki elindít (Hullámok = közös harc, Csapatharc, versenyek, közös repülés), azt mindenki együtt repüli.';
      $('nd-startwrap').hidden = false;
      { const host = room.role === 'host', wars = [['coop', coop.s && coop.war && !coop.war.over ? `A közös háborúnk (${coop.war.day}. nap)` : 'Új közös háború']]; if (careerMode.s && careerMode.s.alive && careerMode.s.stage === 'ww3' && careerMode.s.branch !== 'navy' && careerMode.war && careerMode.war.started) wars.push(['career', `A karrierem háborúja (${careerMode.war.day}. nap)`]); if (hun.s && hun.s.alive && hun.war) wars.push(['hun', `A magyar háborúm (${hun.war.day}. nap)`]);
        const sel = $('nd-war'), was = sel.value; sel.innerHTML = wars.map(([v, t]) => `<option value="${v}">${t}</option>`).join(''); if (wars.some(([v]) => v === was)) sel.value = was; sel.hidden = !host; $('nd-warwrap').hidden = !host && !share.data; $('nd-wargo').textContent = host ? '🌍 3. világháború' : '🌍 A közös térképre'; }
      const list = [...room.members.values()].sort((a, b) => a.sl - b.sl);
      $('nd-members').innerHTML = list.map((m) => `<span class="mem${m.id === room.myId ? ' me' : ''}">${m.id === 'p0' ? '👑 ' : ''}${esc(m.n)}${m.id === room.myId ? ' (te)' : ''} · ${esc(planeName(m.a))} · ${m.tm ? 'B' : 'A'} csapat</span>`).join('')
        + `<span class="hint">${list.length}/${MAX_PLAYERS} pilóta · a Csapatharcban az A és a B csapat harcol egymással</span>`;
    }
  };
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const resetOld = () => { $('nd-outwrap').hidden = $('nd-inwrap').hidden = true; $('nd-out').value = $('nd-in').value = ''; };
  const openDlg = (mode) => {
    dlgMode = mode; resetOld(); $('nd-msg').textContent = '';
    $('nd-name').value = netName() === 'Pilóta' ? '' : netName();
    if (mode === 'join') { $('nd-title').textContent = 'Belépés egy szobába'; $('nd-help').textContent = 'Írd be a barátod 5 jeles szobakódját (vagy illeszd be az egész meghívót).'; }
    else if (!room.open) { $('nd-title').textContent = 'Szoba nyitása'; $('nd-help').textContent = ''; }
    nd.open(true); dlgShow();
    if (mode === 'join') setTimeout(() => $('nd-room').focus(), 50);
  };
  const fail = (e) => { $('nd-msg').textContent = 'Hiba: ' + (e && e.message ? e.message : e); netShow(); };
  room.onchange = () => netShow();
  window.dogfightRoom = room;                                  // for the console / tests
  room.on('start', (m) => {
    if (!m || !NET_SCENS.has(m.scen)) return;
    const pl = m.place && typeof m.place === 'object' && Number.isFinite(m.place.lat) && Number.isFinite(m.place.lon)
      ? { id: String(m.place.id || 'net').slice(0, 40), name: String(m.place.name || 'Helyszín').slice(0, 60), lat: m.place.lat, lon: m.place.lon, ...(TODS_OK.has(m.place.tod) ? { tod: m.place.tod } : {}), ...(m.place.site && /^(army|cas|airbase|sead|factory|scud)$/.test(m.place.site.kind) && Number.isFinite(m.place.site.bearing) ? { site: { kind: m.place.site.kind, bearing: m.place.site.bearing } } : {}) } : null;
    nd.open(false); $('quick').hidden = true; if (pl && /^(city|war)-/.test(pl.id) && !townKeep) townKeep = place; for (const c of [careerMode, hun, single, coop, share.watch]) { c.root.hidden = true; if (c.map) c.map.close(); }          // (the room calls: leave the map)
    setPick('scen', m.scen); place = pl || PLACES[0]; showPlace(); showHints();
    fromPeer = true;
    try { start(true, false, false, m.quick ? { quick: true, airStart: true, carrierStart: false, ...(m.war && typeof m.war === 'object' ? { war: m.war } : {}) } : null); } finally { fromPeer = false; }
  });
  $('nd-name').addEventListener('change', () => {
    const v = $('nd-name').value.trim().slice(0, 16);
    try { localStorage.setItem('dogfight.netName', v); } catch (e) { /* private mode */ }
    room.introduce(me());
  });
  $('net-host').addEventListener('click', async () => {
    openDlg('room');
    if (room.open || room.status === 'connecting') return;
    $('nd-msg').textContent = 'Szoba nyitása… (pár másodperc)';
    try { await room.create(me()); room.introduce(me()); $('nd-msg').textContent = ''; }          // (the name may have been typed meanwhile)
    catch (e) { fail(e); }
    dlgShow();
  });
  $('net-join').addEventListener('click', () => { if (room.open) { room.leave(); netShow(); } else openDlg('join'); });
  // the code, or the whole invite text / link pasted, or an old DF1- code
  const enter = async () => {
    const raw = $('nd-room').value.trim();
    if (!raw) return;
    if (isLinkCode(raw)) {                                     // the old way: answer the friend's offer code
      try {
        $('nd-msg').textContent = 'A válaszkód készül…';
        const link = new Link(), joined = room.joinLink(link, me());
        const code = await link.answer(raw);
        $('nd-out').value = code; $('nd-outlabel').textContent = 'Ezt küldd vissza a barátodnak – ha beilleszti, beléptél:'; $('nd-outwrap').hidden = false;
        $('nd-msg').textContent = 'Várakozás, hogy a barátod beillessze…';
        await joined; $('nd-msg').textContent = ''; resetOld(); dlgShow();
      } catch (e) { fail(e); }
      return;
    }
    const m = /room=([A-Za-z0-9]+)/.exec(raw) || /\b([A-Za-z0-9]{5})\b(?!.*\b[A-Za-z0-9]{5}\b)/.exec(raw.replace(/https?:\/\/\S+/g, ''));
    const code = cleanCode(m ? m[1] : raw);
    $('nd-msg').textContent = `Belépés a(z) ${code} szobába…`;
    try { await room.join(code, me()); room.introduce(me()); $('nd-msg').textContent = ''; dlgShow(); share.hello(); } catch (e) { fail(e); }
  };
  $('nd-enter').addEventListener('click', enter);
  $('nd-room').addEventListener('keydown', (e) => { if (e.key === 'Enter') enter(); });
  $('nd-share').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(inviteText()); $('nd-msg').textContent = 'A meghívó kimásolva – illeszd be a barátaidnak.'; }
    catch (e) { $('nd-link').select(); $('nd-msg').textContent = 'Jelöld ki és másold ki kézzel (Ctrl+C).'; }
  });
  $('nd-leave').addEventListener('click', () => { room.leave(); netShow(); nd.open(false); });
  // the old way, host side: an offer code for one friend (no broker needed, only STUN)
  $('nd-old').addEventListener('click', async () => {
    resetOld();
    $('nd-msg').textContent = 'A meghívó kód készül… (pár másodperc)';
    try {
      const link = new Link();
      link.onpipe = (pipe) => { room.hostLink(link, me(), pipe); resetOld(); $('nd-msg').textContent = 'A barátod belépett.'; dlgShow(); };
      const code = await link.offer();
      $('nd-out').value = code; $('nd-outlabel').textContent = '1. Ezt a meghívó kódot küldd el a barátodnak (ő a Belépek kóddal ablakba illeszti):'; $('nd-outwrap').hidden = false;
      $('nd-inlabel').textContent = '2. Az ő válaszkódját illeszd be ide:'; $('nd-inwrap').hidden = false;
      $('nd-go').onclick = async () => { try { $('nd-msg').textContent = 'Kapcsolódás…'; await link.accept($('nd-in').value); } catch (e) { fail(e); } };
      $('nd-msg').textContent = '';
    } catch (e) { fail(e); }
  });
  $('nd-copy').addEventListener('click', async () => {
    const t = $('nd-out').value;
    try { await navigator.clipboard.writeText(t); $('nd-msg').textContent = 'Kimásolva.'; } catch (e) { $('nd-out').select(); $('nd-msg').textContent = 'Jelöld ki és másold ki kézzel (Ctrl+C).'; }
  });
  $('nd-close').addEventListener('click', () => { nd.open(false); if (room.status === 'connecting' && room.role !== 'host') { room.leave(); netShow(); } });
  addEventListener('beforeunload', () => room.leave());
  netShow();
  // an invite link (…/?room=K7QXM): straight into the room window, joining
  {
    const q = new URLSearchParams(location.search).get('room');
    if (q) {
      try { history.replaceState(null, '', location.pathname); } catch (e) { /* file:// */ }
      setTimeout(() => { openDlg('join'); $('nd-room').value = cleanCode(q); enter(); }, 300);
    }
  }
  // the entry view: the air base itself (base.js Lobby), the menu to the left of it.  Leaving a fight comes back
  // here; only the Kilépés button leaves the game.
  const lobbyOpts = () => ({ airStart: false, carrierStart: false, difficulty: 'normal', enemies: 0, mode: 'arcade', aircraft: document.querySelector('input[name=plane]:checked').value,
    enemyTypes: ['f16'], loadout: 'default', tutorial: false, scenario: 'waves', wingman: 0, lobby: true, activity: (g) => new Lobby(g) });
  const showLobbyMenu = () => {
    const game = window.game;
    renderCareer(); refreshShop();
    $('menu').classList.add('lobby');
    $('continue').hidden = true; $('current').hidden = true;
    $('start-ground').classList.add('primary');
    if (game) { game.inMenu = true; game.pause(); game.showOverlay(null); }
    if (homeQuick) { showQuick(); return; }
    $('quick').hidden = true;
    $('menu').hidden = false;
    $('start-ground').focus();
  };
  // ---- the quick start screen (friends mode): two big buttons over the air base, four keys, the jet; the full
  // menu is one click away (and can be the first screen again: "legközelebb rögtön a teljes menü")
  let homeQuick = !menuSaved.full, quickNote = '';
  const QUICK_PLANES = ['f16', 'f22', 'f35', 'su57', 'mig29', 'gripen', 'rafale', 'typhoon', 'b2'];
  const qPlanes = () => {
    const cur = pick('plane'), list = QUICK_PLANES.filter((k) => ALL[k]);
    if (!list.includes(cur)) list.push(cur);
    $('q-planes').innerHTML = list.map((k) => `<button type="button" data-k="${k}" class="${k === cur ? 'on' : ''}${research.status(k) === 'locked' ? ' locked' : ''}">${ALL[k].short}</button>`).join('')
      + `<span class="hint qfree">${quickNote || (research.free > 0 ? `az első ${research.free === 2 ? 'két' : 'egy'} gép, amivel felszállsz, ingyen a tiéd` : `${research.kp} KP · 1 lelövés = ${KP_KILL} KP, új gép ${jetPrice('f16')} KP`)}</span>`;
  };
  $('q-planes').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-k]');
    if (!b) return;
    const el = document.querySelector(`input[name=plane][value="${b.dataset.k}"]`);
    if (el) { el.checked = true; el.dispatchEvent(new Event('change')); }
    qPlanes();
  });
  if (matchMedia('(pointer: coarse)').matches) {
    $('q-keys').innerHTML = '<div><kbd>Bal kar</kbd><span>arra fordul a gép</span></div><div><kbd>ÁGYÚ</kbd><span>tartsd nyomva</span></div>'
      + '<div><kbd>RAKÉTA</kbd><span>ha zöld a jel</span></div><div><kbd>FLARE</kbd><span>ha rakéta jön rád</span></div>';
  }
  // the showcase beside the quick screen: the pilot card, the chosen jet's card; the lobby camera goes round
  // that jet on the flight line (base.js), so a new pick brings the new jet into the picture
  const showcase = () => {
    const k = pick('plane'), s = ALL[k];
    if (!s) return;
    $('q-pilot').innerHTML = pilotCard({ name: netName(), career, kp: research.kp, tasks: taskStore() });
    $('q-jet').innerHTML = jetCard(k, s, research.status(k));
    const g = window.game, lob = g && g.opts && g.opts.lobby && g.tutorial;
    if (lob && g.inMenu && lob.setup && lob.mine !== k) { lob.setup(k); if (g.cinema) g.cinema.hold(); }
  };
  for (const el of document.querySelectorAll('input[name=plane]')) el.addEventListener('change', showcase);
  const showQuick = () => {
    qPlanes(); showcase();
    $('q-assist').checked = $('assist').checked;
    $('q-skip').checked = !!menuSaved.full;
    $('menu').hidden = true; $('quick').hidden = false;
    setTimeout(() => $('q-play').focus(), 30);
  };
  $('q-assist').addEventListener('change', () => { $('assist').checked = $('q-assist').checked; saveMenu(); });
  $('q-skip').addEventListener('change', () => { menuSaved.full = $('q-skip').checked; saveMenu(); });
  $('q-menu').addEventListener('click', () => { homeQuick = false; $('quick').hidden = true; showLobbyMenu(); });
  $('to-quick').addEventListener('click', () => { homeQuick = true; showQuick(); });
  // straight into a fight: in the air, the enemies a few kilometres ahead within seconds, easy pilots, arcade reloads
  const QUICK = { scenario: 'waves', difficulty: 'easy', mode: 'arcade', enemies: 2, wingman: 0, airStart: true, carrierStart: false, quick: true,
    enemyTypes: ['su35', 'mig29', 'su57', 'j20', 'f16', 'typhoon'], brMatch: true };
  $('q-play').addEventListener('click', () => { $('quick').hidden = true; start(true, false, false, ALL[pick('plane')].heavy ? { ...QUICK, scenario: 'strike', wingman: 1 } : QUICK); });          // (a bomber goes to a target, with a fighter beside it)
  $('q-friends').addEventListener('click', () => { $('net-host').click(); });
  // the room window's own start buttons: everybody in the room goes up together (the first screen of a friend
  // who came by the invite link has them too)
  $('nd-coop').addEventListener('click', () => { nd.open(false); $('quick').hidden = true; start(true, false, false, { ...QUICK, enemies: 2 + Math.min(4, room.members.size) }); });
  const playFront = () => { nd.open(false); $('quick').hidden = true; start(true, false, false, { ...QUICK, scenario: 'front' }); };
  $('nd-front').addEventListener('click', playFront); single.onFront = playFront;
  // a town defended together: the room flies there, the menu's own place stays as it was
  $('nd-city').innerHTML = TOWN_PLACES.map((t) => `<option value="${t.id}">${t.town}</option>`).join('');
  const playCity = () => { const t = TOWN_PLACES.find((q) => q.id === $('nd-city').value) || TOWN_PLACES[0], tod = $('nd-tod').value; if (!townKeep) townKeep = place; nd.open(false); $('quick').hidden = true; place = { id: t.id, name: t.name, lat: t.lat, lon: t.lon, tod }; start(true, false, false, { ...QUICK, scenario: 'front' }); };
  $('nd-citygo').addEventListener('click', playCity); window.dogfightPlayCity = playCity;
  // an air race over a city (airrace.js), alone or with the room; jet: only for this flight
  $('nd-race').innerHTML = COURSES.map((c) => `<option value="${c.id}">${c.name} · ${c.cup}</option>`).join('');
  const playRace = (id, tod, jet = null) => { if (!townKeep) townKeep = place; if (jet) { if (!planeKeep) planeKeep = pick('plane'); setPick('plane', jet); } nd.open(false); $('quick').hidden = true; place = racePlace(id, tod || 'day'); start(true, false, false, { ...QUICK, scenario: 'race', enemies: 0, loadout: 'default', ...(jet ? { aircraft: jet, lend: true } : {}) }); };
  $('nd-racego').addEventListener('click', () => playRace($('nd-race').value, $('nd-tod').value)); single.onRace = playRace; window.dogfightPlayRace = playRace;
  $('q-race').addEventListener('click', () => { const g = window.game; if (g) { g.inMenu = true; g.pause(); g.showOverlay(null); } single.open(); single.races(); });
  // a mission of the war map flown with the open room (careermode.js roomFly): o = { place, war, jet, difficulty }; done(r): its result
  window.dogfightRoomWar = {
    count: () => (room.open && room.role === 'host' ? room.members.size : 0),
    fly(o, done) { share.fly = true; if (!townKeep) townKeep = place; if (!planeKeep) planeKeep = pick('plane'); setPick('plane', o.jet); place = o.place; $('quick').hidden = true; start(true, false, false, { ...QUICK, scenario: 'front', aircraft: o.jet, loadout: 'default', difficulty: o.difficulty || 'normal', war: o.war, onWar: done }); },
  };
  // the others: back to the room's window after it
  window.dogfightRoomBack = async (plain) => { await goLobby(); $('menu').hidden = true; if (plain !== true && share.back()) return; $('quick').hidden = false; $('net-host').click(); };
  // the common map: which of the host's wars it shows
  $('nd-wargo').addEventListener('click', () => { if (room.role !== 'host') { share.show(); return; } const w = $('nd-war').value, cm = w === 'career' ? careerMode : w === 'hun' ? hun : coop, g = window.game; if (cm === coop) coop.begin(netName()); if (g) { g.inMenu = true; g.pause(); g.showOverlay(null); } nd.open(false); $('quick').hidden = true; cm.open(); });
  $('nd-pvp').addEventListener('click', () => { nd.open(false); $('quick').hidden = true; start(true, false, false, { scenario: 'pvp', airStart: true, carrierStart: false, mode: 'arcade', quick: true }); });
  const goLobby = async () => {
    share.fly = false;
    if (townKeep) { place = townKeep; townKeep = null; if (planeKeep) { setPick('plane', planeKeep); planeKeep = null; } showPlace(); saveMenu(); }
    let game = window.game;
    const opts = lobbyOpts();
    $('menu').hidden = true;
    if (game) game.wipeScreen();                       // nothing of the match stays drawn over the menu while the lobby loads
    if (!game) { game = makeGame(opts); if (!game) return; }
    else {
      try { if (game.place) await game.loadPlace(null); } catch (e) { console.error(e); }
      game.newMatch(opts);
    }
    game.onLobbyStart = () => start(false);
    game.onLobbyEsc = () => showLobbyMenu();
    game.onLobbySelect = (k) => { const el = document.querySelector(`input[name=plane][value="${k}"]`); if (el) { el.checked = true; el.dispatchEvent(new Event('change')); } };
    applySettings();
    showLobbyMenu();
  };
  const showMenu = () => { goLobby(); };
  window.dogfightLobby = goLobby;
  $('lobby-walk').addEventListener('click', () => { const g = window.game; if (g) { $('menu').hidden = true; g.resume(); } });
  $('quit').addEventListener('click', () => { if (window.game) window.game.pause(); try { window.close(); } catch (e) { /* not allowed */ } $('bye').hidden = false; });
  $('bye-back').addEventListener('click', () => { $('bye').hidden = true; });
  $('continue').addEventListener('click', () => window.game && window.game.resume());
  $('to-menu').addEventListener('click', (e) => {
    e.stopPropagation();
    const g = window.game;
    if (g && g.summaryWorth()) g.showMatchSummary(() => showMenu(), () => { if (g.net.active) g.resume(); else { g.newMatch(g.opts); g.resume(); } });
    else showMenu();
  });
  $('resume').addEventListener('click', (e) => { e.stopPropagation(); if (window.game) window.game.resume(); });
  $('help-btn').addEventListener('click', (e) => { e.stopPropagation(); if (window.game) window.game.toggleHelp(); });
  $('replay-open').addEventListener('click', (e) => { e.stopPropagation(); $('replay-file').click(); });
  $('replay-file').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f && window.game) window.game.openReplayFile(f); });
  $('replay-btn').addEventListener('click', (e) => { e.stopPropagation(); if (window.game) window.game.startReplay(); });
  $('photo-btn').addEventListener('click', (e) => { e.stopPropagation(); if (window.game) window.game.startPhoto(); });
  // the ammunition belt (weapons.js BELTS): its row and what it does
  const beltHint = () => { $('belt-hint').textContent = BELTS[pick('belt')].note; };
  for (const el of document.querySelectorAll('input[name=belt]')) el.addEventListener('change', () => { beltHint(); saveMenu(); });
  beltHint();
  const MODE_HINT = { arcade: 'rakéták 10 s alatt újratöltődnek', realistic: 'újratöltés csak leszállás után',
    sim: 'csak kabinnézet, egér = botkormány, nincs ellenségjelölő; újratöltés a bázison' };
  for (const el of document.querySelectorAll('input[name=mode]')) {
    el.addEventListener('change', () => { $('mode-hint').textContent = MODE_HINT[el.value]; saveMenu(); });
  }
  $('mode-hint').textContent = MODE_HINT[pick('mode')] || MODE_HINT.arcade;
  $('start-ground').addEventListener('click', () => start(false));
  // controller on the main menu: A = continue the match (or take off from the runway), X = start in the air,
  // B = take off from the runway (new match)
  const menuPad = new Pad();
  const menuPoll = () => {
    requestAnimationFrame(menuPoll);
    if (!$('quick').hidden && $('netdlg').hidden && menuPad.poll()) {      // the quick screen: A = fight now, X = friends
      if (menuPad.pressed(PAD.A)) $('q-play').click(); else if (menuPad.pressed(PAD.X)) $('q-friends').click();
      return;
    }
    if ($('menu').hidden || !menuPad.poll()) return;
    if (menuPad.pressed(PAD.A)) { if (window.game) window.game.resume(); else start(false); }
    else if (menuPad.pressed(PAD.X)) start(true);
    else if (menuPad.pressed(PAD.B) && window.game) start(false);
  };
  requestAnimationFrame(menuPoll);
  $('start-air').addEventListener('click', () => start(true));
  $('start-carrier').addEventListener('click', () => start('carrier'));
  $('start-tutorial').addEventListener('click', () => start(true, true));
  $('bench').addEventListener('click', (e) => { e.stopPropagation(); $('bench-msg').textContent = 'Fut…'; start(true, false, true); });
  // installable app (console-anywhere): offered where the browser allows it (served over https / localhost)
  let installEvt = null;
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; $('install-row').hidden = false; });
  $('install').addEventListener('click', async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; $('install-row').hidden = true; });
  if ('serviceWorker' in navigator && !window.DOGFIGHT_ASSETS && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
  $('help').addEventListener('click', () => window.game && window.game.resume());
  $('fullscreen').addEventListener('click', (e) => {
    e.stopPropagation();
    const el = document.documentElement;
    if (document.fullscreenElement) document.exitFullscreen(); else if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
  });
  // the task panel must show everything at once (the mouse is locked, so it cannot be scrolled): when the text is
  // longer than the screen, the whole panel shrinks until it fits
  const tp = $('tutorial');
  // on a phone: the texts name its buttons instead of keys, a tap on TOVÁBB is Enter, a tap elsewhere folds the panel up to its
  // task line (a mission's panel folds itself after a few seconds)
  let foldT = 0;
  const phonePanel = () => {
    const g = window.game, big = g && g.player && g.player.spec.heavy;
    for (const q of tp.querySelectorAll('kbd')) { const t = q.textContent, b = KEY_BUTTON[t]; if (!b) continue; if (t === 'Enter') q.dataset.enter = '1'; q.textContent = b === 'RAKÉTA' && big ? 'BOMBA' : b; }
    if (!foldT && !tp.hidden && g && g.tutorial && !g.tutorial.steps) foldT = setTimeout(() => tp.classList.add('mini'), g.tutorial.mission ? 200 : 9000);
  };
  tp.addEventListener('click', (e) => {
    const g = window.game, t = g && g.tutorial;
    if (!t || !document.body.classList.contains('touch-play')) return;
    if (e.target.closest('[data-enter]') || (t.steps && t.step && t.step.read)) { tp.classList.remove('mini'); if (t.enter) t.enter(); } else tp.classList.toggle('mini');
  });
  let fitting = false;
  const fitPanel = () => {
    if (tp.hidden) { clearTimeout(foldT); foldT = 0; }
    if (tp.hidden || fitting) return;
    fitting = true;
    let z = 1;
    const ph = document.body.classList.contains('touch-play'), room = ph ? innerHeight * 0.7 : innerHeight - 72;
    if (ph) phonePanel();
    tp.style.zoom = '1'; tp.style.maxHeight = `${room}px`;
    while (tp.scrollHeight > tp.clientHeight + 1 && z > (ph ? 0.8 : 0.55)) { z = Math.round((z - 0.04) * 100) / 100; tp.style.zoom = String(z); tp.style.maxHeight = `${room / z}px`; }
    tp.style.setProperty('--pz', z);
    fitting = false;
  };
  let fitQueued = false;
  const queueFit = () => { if (fitQueued) return; fitQueued = true; requestAnimationFrame(() => { fitQueued = false; fitPanel(); }); };
  new MutationObserver(() => { if (!fitting) queueFit(); }).observe(tp, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden'] });
  addEventListener('resize', queueFit);
  goLobby();                                    // the entry view
}

// leaving by accident (Ctrl+W while Ctrl is the throttle key) asks first
addEventListener('beforeunload', (e) => {
  if (window.game && !window.game.state.paused) { e.preventDefault(); e.returnValue = ''; }
});

boot();
