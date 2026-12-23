// Aircraft, missile, gun, radar and countermeasure data.  F-16C Block 50 (F110-GE-129, APG-68) and
// F/A-18E Super Hornet (2 x F414-GE-400, APG-79), AIM-9M / AIM-120A, M61A1 / M61A2.
export const IR = 'IR', ARH = 'ARH';

export const M61A1 = {
  name: 'M61A1', rateRpm: 6000, ammo: 511, muzzle: 1050, dragK: 3.7e-4, dispersionMrad: 1.6,
  damage: 9, life: 3.0, maxLeadRange: 1800,
};
// the Super Hornet's lighter M61A2 in the nose: same 20 mm rounds, 412 of them
export const M61A2 = { ...M61A1, name: 'M61A2', ammo: 412, dispersionMrad: 1.4 };

export const AIM9M = {
  name: 'AIM-9M', guidance: IR, mass: 86, propellant: 22, diameter: 0.127, length: 2.87,
  motor: [[5.0, 9200]],
  cd: [[0.5, 0.36], [0.9, 0.42], [1.1, 0.72], [1.6, 0.6], [2.5, 0.48], [4.0, 0.4]],
  cnMax: 18, maxG: 30, inducedDrag: 0.16, navGain: 4, guidanceDelay: 0.2, guidanceTime: 60, armTime: 0.6,
  fuseRadius: 6, lethalRadius: 4, damageRadius: 14, damage: 140,
  seekerFov: 2.5, gimbal: 40, trackRate: 30, seekerRange: 9000, ccm: 0.65, minRange: 400,
  datalink: false, loft: false, smoke: 0.35, railTime: 0.25,
};

export const AIM120A = {
  name: 'AIM-120A', guidance: ARH, mass: 152, propellant: 50, diameter: 0.178, length: 3.65,
  motor: [[3.0, 28500], [5.0, 9500]],
  cd: [[0.5, 0.34], [0.9, 0.4], [1.1, 0.7], [1.6, 0.58], [2.5, 0.45], [4.5, 0.36]],
  cnMax: 20, maxG: 38, inducedDrag: 0.13, navGain: 4, guidanceDelay: 0.45, guidanceTime: 80, armTime: 1.0,
  fuseRadius: 9, lethalRadius: 6, damageRadius: 22, damage: 160,
  seekerFov: 15, gimbal: 50, trackRate: 25, seekerRange: 16000, ccm: 0.55, minRange: 1200,
  datalink: true, loft: true, smoke: 0.3, railTime: 0.25,
};
for (const m of [AIM9M, AIM120A]) {
  m.refArea = Math.PI * (m.diameter / 2) ** 2;
  m.burnTime = m.motor.reduce((s, p) => s + p[0], 0);
}
export const MISSILES = { 'AIM-9M': AIM9M, 'AIM-120A': AIM120A };

// The game is tuned in the player's favour: the player's missiles are much harder to dodge and deadly up
// close, the enemies' are weaker.  (motor: thrust scale; the rest replaces the real values)
function variant(base, motor, changes) {
  const m = { ...base, ...changes, motor: base.motor.map(([t, f]) => [t, f * motor]) };
  m.refArea = base.refArea; m.burnTime = base.burnTime;
  return m;
}
export const PLAYER_MISSILES = {
  'AIM-9M': variant(AIM9M, 1.3, { maxG: 55, cnMax: 32, tvc: 0.7, railTime: 0.1, navGain: 5, guidanceDelay: 0.1, armTime: 0.25, minRange: 150,
    fuseRadius: 12, lethalRadius: 9, damageRadius: 24, damage: 220, seekerFov: 6, gimbal: 70, trackRate: 120,
    seekerRange: 12000, ccm: 0.99 }),
  'AIM-120A': variant(AIM120A, 1.25, { maxG: 55, cnMax: 30, tvc: 0.4, railTime: 0.1, navGain: 5, guidanceDelay: 0.25, armTime: 0.45, minRange: 350,
    fuseRadius: 14, lethalRadius: 11, damageRadius: 30, damage: 240, seekerFov: 22, gimbal: 70, trackRate: 90,
    seekerRange: 20000, ccm: 0.98, notch: 8 }),
};
export const BANDIT_MISSILES = {
  'AIM-9M': variant(AIM9M, 0.85, { maxG: 20, cnMax: 13, navGain: 3.2, guidanceDelay: 0.35, armTime: 0.8, minRange: 700,
    fuseRadius: 4.5, lethalRadius: 2.5, damageRadius: 10, damage: 100, seekerFov: 2, gimbal: 30, trackRate: 18,
    seekerRange: 6500, ccm: 0.4 }),
  'AIM-120A': variant(AIM120A, 0.85, { maxG: 25, cnMax: 14, navGain: 3.2, guidanceDelay: 0.6, armTime: 1.3, minRange: 2000,
    fuseRadius: 7, lethalRadius: 4, damageRadius: 15, damage: 110, seekerFov: 12, gimbal: 40, trackRate: 18,
    seekerRange: 11000, ccm: 0.3, notch: 40 }),
};

export const APG68 = {
  name: 'AN/APG-68(V)9', searchRange: 74000, scanAz: 60, scanEl: 12, scanRate: 120, sttGimbal: 60,
  lockRange: 55000, acmRange: 16000, acmAz: 6, acmElLow: -6, acmElHigh: 40, lockTime: 0.5,
  notchSpeed: 25, trackMemory: 0.6, rwrSymbol: '16',
};

// AESA: the beam jumps electronically, so the whole scan volume is covered much faster and locks are quicker
export const APG79 = {
  name: 'AN/APG-79 AESA', searchRange: 90000, scanAz: 60, scanEl: 14, scanRate: 260, sttGimbal: 60,
  lockRange: 70000, acmRange: 18000, acmAz: 7, acmElLow: -8, acmElHigh: 45, lockTime: 0.35,
  notchSpeed: 20, trackMemory: 0.8, rwrSymbol: '18',
};

// The Raptor's AESA: longest range, fastest scan and lock, and low probability of intercept: an RWR only
// notices it when it locks on (lpi), not while it searches.  The enemies' F-22 has this one (and the F-35, Su-57 and
// J-20 radars start from it).
export const APG77_BASE = {
  name: 'AN/APG-77 AESA', searchRange: 120000, scanAz: 60, scanEl: 15, scanRate: 300, sttGimbal: 60,
  lockRange: 100000, acmRange: 20000, acmAz: 7, acmElLow: -8, acmElHigh: 45, lockTime: 0.3,
  notchSpeed: 15, trackMemory: 1.0, rwrSymbol: '22', lpi: true,
};
// The player's Raptor locks almost at once and hardly lets go: a wide ACM (dogfight) cone, a 45 degree T-key
// cone (quickCone), a very narrow notch, a long track memory, and chaff fools it much less (eccm: 0..1)
export const APG77 = {
  ...APG77_BASE, scanRate: 360, sttGimbal: 70, acmRange: 26000, acmAz: 12, acmElLow: -12, acmElHigh: 55,
  lockTime: 0.12, notchSpeed: 6, trackMemory: 2.5, quickCone: 45, eccm: 0.75,
};

export const APG82 = {
  name: 'AN/APG-82(V)1 AESA', searchRange: 110000, scanAz: 60, scanEl: 14, scanRate: 280, sttGimbal: 60,
  lockRange: 90000, acmRange: 18000, acmAz: 7, acmElLow: -8, acmElHigh: 45, lockTime: 0.35,
  notchSpeed: 20, trackMemory: 0.8, rwrSymbol: '15',
};

export const ALE47 = { flares: 30, chaff: 30, flareIntensity: 3.0, flareLife: 4.0, chaffLife: 5.0, interval: 0.35 };
// the player's F-22: more, hotter and longer burning flares, more chaff, dispensed faster
export const F22_CM = { flares: 48, chaff: 48, flareIntensity: 4.5, flareLife: 4.5, chaffLife: 6.0, interval: 0.25 };

// Station numbers follow the real aircraft (1 = left wingtip).  `pylons`: what each station can carry;
// `prefer`: the order a weapon fills the stations in (the loadout editor in the menu uses it).
export const F16C = {
  id: 'f16', model: 'f16', name: 'F-16C Block 50', short: 'F-16C', callsign: 'Viper',
  mfdLayout: 'fa18',            // the displays of the jet kit's cockpit (tools/blender/jk_blend.py)
  emptyMass: 8900, internalFuel: 3200, wingArea: 27.87, wingSpan: 9.96, length: 15.06,
  // F110-GE-129: 76.3 kN military, 131.6 kN with afterburner; TSFC ~0.76 / ~1.95 lb/lbf/h
  engines: 1, thrustDry: 76300, thrustAb: 131600, fuelFlowDry: 1.64, fuelFlowAb: 7.25,
  clAlpha: 4.1, clMax: 1.8, alphaStall: 30, alphaLimit: 25, cd0: 0.0205, kInduced: 0.118, pylonCd: 0.0010,
  waveDrag: [[0, 0], [0.8, 0], [0.88, 0.004], [0.95, 0.018], [1.0, 0.03], [1.05, 0.035], [1.2, 0.037], [1.6, 0.027], [2.2, 0.02]],
  gMax: 9, gMin: -3, rollRate: 270, yawBeta: 6, airbrakeCd: 0.06, hp: 100, rcsFront: 1.5, rcsSide: 6,
  gearHeight: 2.05, tailStrike: 13, rotateIas: 60,
  // fuselage, wings, stabilators, fin: [centre], [half size] around the Blender model (assets/f16.glb)
  hitboxes: [
    [[0, 1.3, -0.25], [0.95, 7.3, 0.95]], [[0, -0.4, -0.3], [4.75, 2.0, 0.3]],
    [[0, -4.5, -0.45], [2.8, 1.3, 0.3]], [[0, -3.9, 1.65], [0.3, 1.6, 1.35]],
  ],
  gun: M61A1, gunPos: [-0.70, 3.95, -0.20], radar: APG68, cm: ALE47,
  stations: {       // the store_* points of the model
    1: [-4.80, -0.80, -0.30], 2: [-3.96, -1.41, -0.60], 3: [-3.05, -1.14, -0.80],
    7: [3.05, -1.14, -0.80], 8: [3.96, -1.41, -0.60], 9: [4.80, -0.80, -0.30],
  },
  pylons: { 1: ['AIM-9M', 'AIM-120A'], 2: ['AIM-9M', 'AIM-120A'], 3: ['AIM-9M', 'AIM-120A'], 7: ['AIM-9M', 'AIM-120A'], 8: ['AIM-9M', 'AIM-120A'], 9: ['AIM-9M', 'AIM-120A'] },
  prefer: { 'AIM-120A': [3, 7, 1, 9, 2, 8], 'AIM-9M': [1, 9, 2, 8, 3, 7] },
  loadouts: {
    default: { 1: 'AIM-9M', 9: 'AIM-9M', 2: 'AIM-9M', 8: 'AIM-9M', 3: 'AIM-120A', 7: 'AIM-120A' },
  },
  firingOrder: [9, 1, 8, 2, 7, 3],
  // EXTRÉM mód (Tab): tolóerő-vektorálás, mint a kísérleti F-16 MATV / VISTA.  A fúvócső ±20°-ot fordul, így
  // a gép kis sebességen is tud forgatni, 9 G-t tart, és teljes húzásra át tud menni nagy állásszögbe (Cobra).
  tvc: {
    vector: 20, alphaNormal: 32, alphaPostStall: 80, rollRate: 330, pitchRate: 2.4, thrustScale: 1.2,
    kScale: 0.75, clMax: 2.4, lowSpeedAuthority: 0.65,
  },
};

// F/A-18E: heavier, more wing, two engines.  Lower thrust to weight than the Viper and more drag (the canted
// pylons are famous for it), but the big LEX and the flight controls let it fly at very high angles of attack:
// it points its nose better at low speed and loses energy faster.
export const FA18E = {
  id: 'fa18', model: 'fa18', name: 'F/A-18E Super Hornet', short: 'F/A-18E', callsign: 'Rhino',
  emptyMass: 14552, internalFuel: 6530, wingArea: 46.45, wingSpan: 13.62, length: 18.31,
  // 2 x F414-GE-400: 57.8 kN military, 97.9 kN with afterburner each; TSFC ~0.84 / ~1.85 lb/lbf/h
  engines: 2, thrustDry: 115600, thrustAb: 195800, fuelFlowDry: 2.75, fuelFlowAb: 10.3,
  clAlpha: 4.4, clMax: 2.0, alphaStall: 38, alphaLimit: 40, cd0: 0.0235, kInduced: 0.105, pylonCd: 0.0035,
  waveDrag: [[0, 0], [0.78, 0], [0.86, 0.005], [0.94, 0.024], [1.0, 0.040], [1.05, 0.046], [1.2, 0.047], [1.6, 0.036], [2.0, 0.03]],
  gMax: 7.5, gMin: -3, rollRate: 220, yawBeta: 8, airbrakeCd: 0.05, hp: 115, rcsFront: 1.0, rcsSide: 8,
  gearHeight: 1.95, tailStrike: 12, rotateIas: 64,
  hitboxes: [
    [[0, 0.6, -0.2], [1.15, 9.0, 0.9]], [[0, -0.8, -0.1], [6.7, 2.3, 0.3]],
    [[0, -6.7, -0.3], [3.7, 1.3, 0.3]], [[0, -4.3, 1.4], [1.8, 1.6, 1.3]],
  ],
  gun: M61A2, gunPos: [0, 8.20, 0.45], radar: APG79, cm: ALE47,
  stations: {
    1: [-6.76, -1.57, -0.22], 2: [-4.79, -1.53, -0.68], 3: [-3.64, -1.23, -0.62], 4: [-2.49, -0.92, -0.56], 5: [-0.95, 0.15, -1.26],
    7: [0.95, 0.15, -1.26], 8: [2.49, -0.92, -0.56], 9: [3.64, -1.23, -0.62], 10: [4.79, -1.53, -0.68], 11: [6.76, -1.57, -0.22],
  },
  pylons: {
    1: ['AIM-9M'], 11: ['AIM-9M'], 5: ['AIM-120A'], 7: ['AIM-120A'],
    2: ['AIM-9M', 'AIM-120A'], 3: ['AIM-9M', 'AIM-120A'], 4: ['AIM-9M', 'AIM-120A'],
    8: ['AIM-9M', 'AIM-120A'], 9: ['AIM-9M', 'AIM-120A'], 10: ['AIM-9M', 'AIM-120A'],
  },
  prefer: { 'AIM-120A': [5, 7, 4, 8, 3, 9, 2, 10], 'AIM-9M': [1, 11, 2, 10, 3, 9, 4, 8] },
  loadouts: {
    default: { 1: 'AIM-9M', 11: 'AIM-9M', 2: 'AIM-9M', 10: 'AIM-9M', 3: 'AIM-120A', 9: 'AIM-120A', 4: 'AIM-120A', 8: 'AIM-120A', 5: 'AIM-120A', 7: 'AIM-120A' },
  },
  firingOrder: [11, 1, 10, 2, 9, 3, 8, 4, 7, 5],
};

// F-22A: stealth (tiny radar cross section, colder exhaust), everything carried inside: 6 AIM-120 in the main
// bay, one AIM-9 in each side bay.  Firing opens the doors and swings the missile out on its launcher first
// (about 0.7 s), and while a door is open the jet is easy to see on radar.  2 x F119: supercruise, high thrust;
// two dimensional thrust vectoring is always on.
// The game makes the player's Raptor the best dogfighter of all: 10 G with a fast G onset, a big low drag wing
// (it keeps its energy in a turn), a snappy vectored nose, quick locks, and missiles find it hard to follow:
//   gOnset       G per second the flight controls build up (the others: 10)
//   gLocG        the G where the pilot's picture starts to grey out (the others: 8.2)
//   irAssistFov / irAssistCone   the lock assist's AIM-9 search cone / F-key cone (deg; the others: 10 / 30)
//   dodge        share of the turning power an enemy missile loses while it chases this jet
//   breakDefeat  chance that a hard break (at least 65% of gMax) in the missile's last 2 s makes it overshoot
//   notchScale   how much wider the beaming (Doppler notch) window of an enemy radar or radar missile is
export const F22A = {
  id: 'f22', model: 'f22', name: 'F-22A Raptor', short: 'F-22A', callsign: 'Raptor',
  mfdLayout: 'fa18',            // the displays of the jet kit's cockpit (tools/blender/jk_blend.py)
  emptyMass: 19700, internalFuel: 8200, wingArea: 78.04, wingSpan: 13.56, length: 18.92,
  // 2 x F119-PW-100: ~116 kN military, ~156 kN with afterburner each; TSFC ~0.75 / ~1.9 lb/lbf/h
  engines: 2, thrustDry: 232000, thrustAb: 312000, fuelFlowDry: 4.9, fuelFlowAb: 16.8,
  clAlpha: 3.6, clMax: 1.9, alphaStall: 40, alphaLimit: 35, cd0: 0.0190, kInduced: 0.085, pylonCd: 0,
  waveDrag: [[0, 0], [0.86, 0], [0.94, 0.004], [1.0, 0.011], [1.06, 0.016], [1.15, 0.017], [1.4, 0.016], [1.8, 0.014], [2.2, 0.013]],
  gMax: 10, gMin: -3, rollRate: 300, yawBeta: 8, airbrakeCd: 0.05, hp: 120,
  rcsFront: 0.0006, rcsSide: 0.006, rcsBay: 1.5, irScale: 0.65,
  gOnset: 18, gLocG: 10.8, irAssistFov: 20, irAssistCone: 45, dodge: 0.35, breakDefeat: 0.7, notchScale: 2,
  gearHeight: 1.98, tailStrike: 12, rotateIas: 66,
  hitboxes: [
    [[0, 0.2, -0.1], [1.6, 9.0, 0.8]], [[0, -1.5, 0.05], [6.8, 2.6, 0.3]],
    [[0, -7.4, -0.2], [4.4, 1.4, 0.3]], [[0, -6.3, 1.3], [2.2, 1.6, 1.2]],
  ],
  gun: { ...M61A2, ammo: 480 }, gunPos: [1.20, 2.35, 0.55], radar: APG77, cm: F22_CM,
  // launch points: where the missile leaves its launcher (trapeze down, rail out); the missiles sit inside the
  // bays until then (render.js reads those places from the model)
  stations: {
    1: [-1.33, 1.15, -1.24], 2: [-0.66, -0.01, -1.40], 3: [-0.43, 0.39, -1.40], 4: [-0.20, -0.01, -1.40],
    5: [0.20, -0.01, -1.40], 6: [0.43, 0.39, -1.40], 7: [0.66, -0.01, -1.40], 8: [1.33, 1.15, -1.24],
  },
  pylons: { 1: ['AIM-9M'], 8: ['AIM-9M'], 2: ['AIM-120A'], 3: ['AIM-120A'], 4: ['AIM-120A'], 5: ['AIM-120A'], 6: ['AIM-120A'], 7: ['AIM-120A'] },
  prefer: { 'AIM-120A': [4, 5, 3, 6, 2, 7], 'AIM-9M': [1, 8] },
  loadouts: {
    default: { 1: 'AIM-9M', 8: 'AIM-9M', 2: 'AIM-120A', 3: 'AIM-120A', 4: 'AIM-120A', 5: 'AIM-120A', 6: 'AIM-120A', 7: 'AIM-120A' },
  },
  firingOrder: [8, 1, 7, 2, 6, 3, 5, 4],
  // internal carriage: which door each station opens, how it is launched, and the timing (s)
  bays: { 1: 'side_L', 8: 'side_R', 2: 'main', 3: 'main', 4: 'main', 5: 'main', 6: 'main', 7: 'main' },
  launch: {
    'AIM-120A': { open: 0.30, out: [0.30, 0.65], release: 0.70, back: [0.80, 1.15], close: [1.15, 1.45], eject: 8 },
    'AIM-9M': { open: 0.25, out: [0.25, 0.55], release: 0.75, back: [0.85, 1.15], close: [1.15, 1.40], eject: 2 },
  },
  tvcAlways: true,
  tvc: {
    vector: 20, alphaNormal: 40, alphaPostStall: 60, rollRate: 330, pitchRate: 3.0, thrustScale: 1.3,
    kScale: 1.0, clMax: 2.7, lowSpeedAuthority: 0.8,
  },
};

// F-15EX Eagle II: the big twin-engine Eagle with the F-16's engines (2 x F110-GE-129), a fly-by-wire 9 G
// airframe and a huge wing - it fights like a heavier, more powerful F-16: lots of thrust, good sustained
// turns.  Missiles hang outside: two pylons per wing (the inner one with two rails) and AIM-120s on the
// conformal fuel tanks.
export const F15EX = {
  id: 'f15', model: 'f15', name: 'F-15EX Eagle II', short: 'F-15EX', callsign: 'Eagle',
  mfdLayout: 'fa18',            // the displays of the jet kit's cockpit (tools/blender/jk_blend.py)
  emptyMass: 14500, internalFuel: 10000, wingArea: 56.5, wingSpan: 13.05, length: 19.43,
  // 2 x F110-GE-129 (the F-16's engine): 2 x 76.3 / 2 x 131.6 kN
  engines: 2, thrustDry: 152600, thrustAb: 263200, fuelFlowDry: 3.28, fuelFlowAb: 14.5,
  clAlpha: 3.7, clMax: 1.7, alphaStall: 32, alphaLimit: 30, cd0: 0.0215, kInduced: 0.125, pylonCd: 0.0012,
  waveDrag: [[0, 0], [0.8, 0], [0.88, 0.004], [0.95, 0.018], [1.0, 0.03], [1.05, 0.035], [1.2, 0.036], [1.6, 0.027], [2.2, 0.02]],
  gMax: 9, gMin: -3, rollRate: 240, yawBeta: 7, airbrakeCd: 0.07, hp: 120, rcsFront: 4, rcsSide: 12,
  gearHeight: 2.25, tailStrike: 12, rotateIas: 64,
  hitboxes: [
    [[0, 0.5, 0], [1.4, 9.5, 0.9]], [[0, -1.2, 0.4], [6.5, 2.8, 0.35]],
    [[0, -7.6, 0], [4.3, 1.6, 0.3]], [[0, -7.0, 1.8], [1.6, 1.8, 1.6]],
  ],
  gun: M61A1, gunPos: [1.35, 1.60, 0.75], radar: APG82, cm: ALE47,
  stations: {
    1: [-4.55, -2.45, -0.24], 2: [-2.82, -1.54, -0.27], 3: [-2.28, -1.54, -0.27],
    4: [-1.45, 1.15, -1.08], 5: [-1.45, -0.45, -0.77], 6: [-1.40, -2.05, -0.80],
    7: [1.40, -2.05, -0.80], 8: [1.45, -0.45, -0.77], 9: [1.45, 1.15, -1.08],
    10: [2.28, -1.54, -0.27], 11: [2.82, -1.54, -0.27], 12: [4.55, -2.45, -0.24],
  },
  pylons: {
    1: ['AIM-9M', 'AIM-120A'], 2: ['AIM-9M', 'AIM-120A'], 3: ['AIM-9M', 'AIM-120A'], 10: ['AIM-9M', 'AIM-120A'],
    11: ['AIM-9M', 'AIM-120A'], 12: ['AIM-9M', 'AIM-120A'],
    4: ['AIM-120A'], 5: ['AIM-120A'], 6: ['AIM-120A'], 7: ['AIM-120A'], 8: ['AIM-120A'], 9: ['AIM-120A'],
  },
  prefer: { 'AIM-120A': [4, 9, 5, 8, 6, 7, 1, 12, 3, 10, 2, 11], 'AIM-9M': [2, 11, 3, 10, 1, 12] },
  loadouts: {
    default: { 2: 'AIM-9M', 11: 'AIM-9M', 3: 'AIM-9M', 10: 'AIM-9M', 4: 'AIM-120A', 9: 'AIM-120A', 5: 'AIM-120A', 8: 'AIM-120A' },
  },
  firingOrder: [12, 1, 11, 2, 10, 3, 9, 4, 8, 5, 7, 6],
};

// F-15 ACTIVE (NASA, 1993-99): an F-15B with canards and pitch/yaw thrust-vectoring nozzles on two
// F100-PW-229 engines.  The Eagle re-tuned, with its own model (tools/blender/build_f15a.py: the canards, no
// conformal tanks, NASA's red, white and blue): no conformal tanks (lighter, less drag, less fuel), the -229's
// thrust (2 x 79 / 2 x 129 kN), canards for more lift, and thrust vectoring on Tab like the F-16.
export const F15A = {
  ...F15EX, id: 'f15a', model: 'f15a', name: 'F-15 ACTIVE (NASA)', short: 'F-15 ACTIVE', callsign: 'Active',
  emptyMass: 12900, internalFuel: 6100, thrustDry: 158000, thrustAb: 258000, fuelFlowDry: 3.3, fuelFlowAb: 14.8,
  cd0: 0.0198, clMax: 1.85, alphaStall: 34, alphaLimit: 32, rollRate: 270, hp: 110,
  tvc: { vector: 20, alphaNormal: 34, alphaPostStall: 85, rollRate: 300, pitchRate: 2.5, thrustScale: 1.12,
    kScale: 0.75, clMax: 2.5, lowSpeedAuthority: 0.7 },
  loadouts: { default: { 2: 'AIM-9M', 11: 'AIM-9M', 3: 'AIM-9M', 10: 'AIM-9M', 4: 'AIM-120A', 9: 'AIM-120A' } },
};

// F-35A Lightning II: one F135 (125 / 191 kN), 9 G, stealthy, weapons inside (4 AIM-120 in the bays, two
// AIM-9X on the bay doors' outer stations), the GAU-22/A 25 mm gun in the left shoulder (182 rounds).
// Numbers: USAF fact sheet, Lockheed Martin.
export const F35A = {
  ...F15EX, id: 'f35', model: 'f35', name: 'F-35A Lightning II', short: 'F-35A', callsign: 'Lightning', nation: 'us', internal: true,
  mfdLayout: 'fa18', tvc: undefined,
  emptyMass: 13290, internalFuel: 8278, wingArea: 42.7, wingSpan: 10.7, length: 15.67,
  engines: 1, thrustDry: 125000, thrustAb: 191000, fuelFlowDry: 2.5, fuelFlowAb: 10.5,
  clAlpha: 3.6, clMax: 1.7, alphaStall: 32, alphaLimit: 28, cd0: 0.021, kInduced: 0.12, pylonCd: 0,
  gMax: 9, gMin: -3, rollRate: 220, hp: 110, rcsFront: 0.1, rcsSide: 1, gearHeight: 2.05, tailStrike: 12, rotateIas: 66,
  hitboxes: [[[0, 0, 0], [1.4, 7.8, 0.85]], [[0, -1.5, 0.1], [5.35, 2.4, 0.3]], [[0, -5.5, 1.0], [3.3, 1.4, 1.3]]],
  gun: { ...M61A1, name: 'GAU-22/A', rateRpm: 3300, ammo: 182, muzzle: 1040, damage: 15 }, gunPos: [-0.85, 0.6, 0.95],
  radar: { ...APG77_BASE, name: 'AN/APG-81', rwrSymbol: 'LT' },
  // the two bays either side of the keel (assets/f35.glb: rack_N, store_N): the ejectors push the missiles straight
  // down until they are clear of the belly - these are the points where they are let go
  stations: { 1: [-0.62, 0.70, -1.33], 2: [0.62, 0.70, -1.33], 3: [-0.45, 0.70, -1.33], 4: [0.45, 0.70, -1.33], 5: [-0.27, 0.85, -1.33], 6: [0.27, 0.85, -1.33] },
  pylons: { 5: ['AIM-9M'], 6: ['AIM-9M'], 1: ['AIM-120A'], 2: ['AIM-120A'], 3: ['AIM-120A'], 4: ['AIM-120A'] },
  prefer: { 'AIM-120A': [1, 2, 3, 4], 'AIM-9M': [5, 6] },
  loadouts: { default: { 5: 'AIM-9M', 6: 'AIM-9M', 1: 'AIM-120A', 2: 'AIM-120A', 3: 'AIM-120A', 4: 'AIM-120A' } },
  firingOrder: [5, 6, 1, 2, 3, 4],
  bays: { 1: 'L', 3: 'L', 5: 'L', 2: 'R', 4: 'R', 6: 'R' },
  launch: {
    'AIM-120A': { open: 0.35, out: [0.35, 0.50], release: 0.52, back: [0.70, 0.90], close: [0.95, 1.35], eject: 9 },
    'AIM-9M': { open: 0.35, out: [0.35, 0.50], release: 0.52, back: [0.70, 0.90], close: [0.95, 1.35], eject: 7 },
  },
};

// ---------------------------------------------------------------- built in code (proc.js)
// Trainers of the career.  Sources: USAF and US Navy fact sheets (T-6A: PT6A-68, 1,100 shp, 320 mph, +7/-3.5 G;
// T-38C: 2 x J85-GE-5, 2,050 / 2,900 lbf, Mach 1.08, +7.33 G; T-45C: F405-RR-401, 5,527 lbf, ~M0.85, carrier
// capable).  No weapons: gun without ammunition, no stations, no flares, a radar that sees nothing.
const NO_RADAR = { ...APG68, name: '-', searchRange: 1, lockRange: 1, acmRange: 1, rwrSymbol: 'T' };
const NO_STORES = { stations: {}, pylons: {}, prefer: { 'AIM-120A': [], 'AIM-9M': [] }, loadouts: { default: {} }, firingOrder: [] };
const TRAINER = { gun: { ...M61A1, ammo: 0 }, radar: NO_RADAR, cm: { ...ALE47, flares: 0, chaff: 0 }, trainer: true, noAB: true, mfdLayout: 'fa18', ...NO_STORES };
export const T6A = {
  ...TRAINER, id: 't6', model: 't6', proc: true, name: 'T-6A Texan II', short: 'T-6A', callsign: 'Texan',
  emptyMass: 2140, internalFuel: 500, wingArea: 16.3, wingSpan: 10.2, length: 10.2,
  // turboprop: the jet model's thrust stands in for the propeller's (tuned for ~520 km/h at sea level)
  engines: 1, thrustDry: 9800, thrustAb: 9800, fuelFlowDry: 0.09, fuelFlowAb: 0.09,
  clAlpha: 4.8, clMax: 1.55, alphaStall: 18, alphaLimit: 16, cd0: 0.034, kInduced: 0.055, pylonCd: 0,
  waveDrag: [[0, 0], [0.55, 0], [0.62, 0.012], [0.7, 0.05], [0.8, 0.12]],
  gMax: 7, gMin: -3.5, rollRate: 170, yawBeta: 5, airbrakeCd: 0.04, hp: 60, rcsFront: 2, rcsSide: 4,
  gearHeight: 1.62, tailStrike: 14, rotateIas: 42,
  hitboxes: [[[0, 0, 0], [0.6, 5, 0.75]], [[0, 0.2, -0.35], [5.1, 1.0, 0.2]], [[0, -4.5, 0.6], [2.4, 0.6, 1.0]]],
  gunPos: [0, 4, -0.3],
};
export const T38C = {
  ...TRAINER, id: 't38', model: 't38', proc: true, name: 'T-38C Talon', short: 'T-38C', callsign: 'Talon', noAB: false,
  emptyMass: 3270, internalFuel: 1760, wingArea: 15.8, wingSpan: 7.7, length: 14.1,
  engines: 2, thrustDry: 23800, thrustAb: 34200, fuelFlowDry: 0.55, fuelFlowAb: 2.2,
  clAlpha: 3.6, clMax: 1.25, alphaStall: 22, alphaLimit: 19, cd0: 0.0165, kInduced: 0.13, pylonCd: 0,
  waveDrag: [[0, 0], [0.86, 0], [0.92, 0.008], [0.98, 0.03], [1.05, 0.045], [1.2, 0.046], [1.5, 0.04]],
  gMax: 7.33, gMin: -2.9, rollRate: 420, yawBeta: 6, airbrakeCd: 0.05, hp: 70, rcsFront: 1, rcsSide: 3,
  gearHeight: 1.59, tailStrike: 12, rotateIas: 70,
  hitboxes: [[[0, 0, 0], [0.7, 7, 0.65]], [[0, -2, -0.25], [3.85, 1.6, 0.15]], [[0, -5.6, 1.2], [2.3, 1.0, 1.4]]],
  gunPos: [0, 5, -0.2],
};
export const T45C = {
  ...TRAINER, id: 't45', model: 't45', proc: true, name: 'T-45C Goshawk', short: 'T-45C', callsign: 'Goshawk', carrier: true,
  emptyMass: 4460, internalFuel: 1310, wingArea: 17.7, wingSpan: 9.4, length: 12.0,
  engines: 1, thrustDry: 24600, thrustAb: 24600, fuelFlowDry: 0.6, fuelFlowAb: 0.6,
  clAlpha: 4.2, clMax: 1.5, alphaStall: 24, alphaLimit: 22, cd0: 0.0195, kInduced: 0.1, pylonCd: 0,
  waveDrag: [[0, 0], [0.76, 0], [0.82, 0.008], [0.88, 0.035], [0.95, 0.08]],
  gMax: 7.33, gMin: -3, rollRate: 220, yawBeta: 6, airbrakeCd: 0.06, hp: 75, rcsFront: 1.5, rcsSide: 4,
  gearHeight: 1.8, tailStrike: 13, rotateIas: 56,
  hitboxes: [[[0, 0, 0], [0.7, 6, 0.75]], [[0, -0.6, -0.35], [4.7, 1.6, 0.2]], [[0, -4.9, 1.2], [2.3, 0.9, 1.4]]],
  gunPos: [0, 4, -0.4],
};

// The Sukhois (the enemy of the WW3 campaign, flyable in free play too).  Su-35S: 2 x AL-41F1S, 2 x 86.3 /
// 2 x 142 kN, 3-D thrust vectoring, 9 G, Mach 2.25; Su-57: 2 x AL-41F1, 2 x 88 / 2 x 147 kN, stealthy shape,
// weapons inside.  Missiles: R-73 (IR) and R-77 (active radar) - the game's AIM-9M / AIM-120A stations.
const SU_GUN = { ...M61A1, name: 'GSh-30-1', rateRpm: 1650, ammo: 150, muzzle: 860, damage: 16, dispersionMrad: 2.0 };
export const SU35 = {
  ...F15EX, id: 'su35', model: 'su35', proc: true, name: 'Su-35S Flanker-E', short: 'Su-35', callsign: 'Flanker', mfdLayout: 'fa18',
  emptyMass: 18400, internalFuel: 11500, wingArea: 62, wingSpan: 15.3, length: 21.9,
  engines: 2, thrustDry: 172600, thrustAb: 284000, fuelFlowDry: 3.6, fuelFlowAb: 15.5,
  clAlpha: 3.8, clMax: 1.9, alphaStall: 32, alphaLimit: 28, cd0: 0.022, kInduced: 0.12, pylonCd: 0.0012,
  gMax: 9, gMin: -3, rollRate: 260, hp: 130, rcsFront: 10, rcsSide: 20, gearHeight: 3.37, tailStrike: 13, rotateIas: 72,
  hitboxes: [[[0, 0, 0], [1.6, 10.5, 1.0]], [[0, -3.5, 0.1], [7.6, 2.4, 0.3]], [[0, -9, 1.6], [4.6, 1.2, 2.2]]],
  gun: SU_GUN, gunPos: [1.0, 5.5, 0.3], radar: { ...APG82, name: 'N035 Irbis-E', rwrSymbol: '35' },
  tvc: { vector: 15, alphaNormal: 32, alphaPostStall: 90, rollRate: 320, pitchRate: 2.5, thrustScale: 1.1, kScale: 0.8, clMax: 2.5, lowSpeedAuthority: 0.7 },
  // the store_N points of the Blender model (assets/su35.glb)
  stations: { 1: [-7.23, -3.80, -0.37], 2: [-5.30, -2.39, -0.68], 3: [-3.70, -1.47, -0.63], 4: [-1.25, -0.65, -1.41], 5: [1.25, -0.65, -1.41], 6: [3.70, -1.47, -0.63], 7: [5.30, -2.39, -0.68], 8: [7.23, -3.80, -0.37] },
  pylons: { 1: ['AIM-9M'], 8: ['AIM-9M'], 2: ['AIM-9M', 'AIM-120A'], 7: ['AIM-9M', 'AIM-120A'], 3: ['AIM-9M', 'AIM-120A'], 6: ['AIM-9M', 'AIM-120A'], 4: ['AIM-120A'], 5: ['AIM-120A'] },
  prefer: { 'AIM-120A': [4, 5, 3, 6, 2, 7], 'AIM-9M': [1, 8, 2, 7, 3, 6] },
  loadouts: { default: { 1: 'AIM-9M', 8: 'AIM-9M', 2: 'AIM-9M', 7: 'AIM-9M', 3: 'AIM-120A', 6: 'AIM-120A', 4: 'AIM-120A', 5: 'AIM-120A' } },
  firingOrder: [1, 8, 2, 7, 3, 6, 4, 5], bays: undefined,
};
export const SU57 = {
  ...SU35, id: 'su57', model: 'su57', name: 'Su-57 Felon', short: 'Su-57', callsign: 'Felon', internal: true,
  emptyMass: 18000, internalFuel: 10300, wingArea: 78.8, wingSpan: 14.1, length: 20.1,
  thrustDry: 176000, thrustAb: 294000, cd0: 0.0205, rcsFront: 0.25, rcsSide: 1.5, hp: 125, gearHeight: 2.93,
  radar: { ...APG77_BASE, name: 'N036 Byelka', rwrSymbol: '57' },
  hitboxes: [[[0, 0, 0], [1.6, 9.8, 0.9]], [[0, -3.0, 0.1], [7.0, 2.6, 0.3]], [[0, -8.5, 0.8], [5.3, 1.2, 1.6]]],
  // the two bays in tandem between the nacelles (assets/su57.glb): an R-77 each side, an R-73 in the middle; the
  // points where the ejectors let them go
  stations: { 1: [-0.29, 0.05, -1.88], 2: [0.29, 0.05, -1.88], 3: [-0.29, -4.1, -1.87], 4: [0.29, -4.1, -1.87], 5: [0, 0.05, -1.96], 6: [0, -4.1, -1.92] },
  pylons: { 5: ['AIM-9M'], 6: ['AIM-9M'], 1: ['AIM-120A'], 2: ['AIM-120A'], 3: ['AIM-120A'], 4: ['AIM-120A'] },
  prefer: { 'AIM-120A': [1, 2, 3, 4], 'AIM-9M': [5, 6] },
  loadouts: { default: { 5: 'AIM-9M', 6: 'AIM-9M', 1: 'AIM-120A', 2: 'AIM-120A', 3: 'AIM-120A', 4: 'AIM-120A' } },
  firingOrder: [5, 6, 1, 2, 3, 4],
  bays: { 1: 'front', 2: 'front', 5: 'front', 3: 'rear', 4: 'rear', 6: 'rear' },
  launch: {
    'AIM-120A': { open: 0.35, out: [0.35, 0.50], release: 0.52, back: [0.70, 0.90], close: [0.95, 1.35], eject: 9 },
    'AIM-9M': { open: 0.35, out: [0.35, 0.50], release: 0.52, back: [0.70, 0.90], close: [0.95, 1.35], eject: 7 },
  },
};
// More jets built in code: two MiGs, the European canard deltas and the Chinese J-20.  Numbers from the makers'
// and air forces' published data (empty mass, internal fuel, wing area, engines dry / with afterburner, G limit).
// stations: wing tips (IR only), two under each wing (both), two under the fuselage (radar missiles)
function std(tip, mid, inn, fus) {
  const m = (p) => [-p[0], p[1], p[2]];
  return {
    stations: { 1: m(tip), 2: m(mid), 3: m(inn), 4: m(fus), 5: fus, 6: inn, 7: mid, 8: tip },
    pylons: { 1: ['AIM-9M'], 8: ['AIM-9M'], 2: ['AIM-9M', 'AIM-120A'], 7: ['AIM-9M', 'AIM-120A'], 3: ['AIM-9M', 'AIM-120A'], 6: ['AIM-9M', 'AIM-120A'], 4: ['AIM-120A'], 5: ['AIM-120A'] },
    prefer: { 'AIM-120A': [4, 5, 3, 6, 2, 7], 'AIM-9M': [1, 8, 2, 7, 3, 6] },
    loadouts: { default: { 1: 'AIM-9M', 8: 'AIM-9M', 2: 'AIM-9M', 7: 'AIM-9M', 3: 'AIM-120A', 6: 'AIM-120A', 4: 'AIM-120A', 5: 'AIM-120A' } },
    firingOrder: [1, 8, 2, 7, 3, 6, 4, 5],
  };
}
const boxes = (L, span) => [[[0, 0, 0], [1.0, L / 2, 0.8]], [[0, -L * 0.15, 0], [span / 2, L * 0.15, 0.25]], [[0, -L * 0.42, 1.4], [span * 0.25, L * 0.08, 1.4]]];
const jet = (base, o) => ({ ...base, proc: true, mfdLayout: 'fa18', bays: undefined, tvc: undefined, tvcAlways: undefined, ...o,
  hitboxes: boxes(o.length, o.wingSpan) });
const WAVE = [[0, 0], [0.8, 0], [0.88, 0.004], [0.95, 0.018], [1.0, 0.03], [1.05, 0.035], [1.2, 0.037], [1.6, 0.027], [2.2, 0.02]];
export const MIG29 = jet(F16C, {
  id: 'mig29', model: 'mig29', name: 'MiG-29 Fulcrum', short: 'MiG-29', callsign: 'Fulcrum', nation: 'ru',
  emptyMass: 11000, internalFuel: 3400, wingArea: 38, wingSpan: 11.36, length: 17.32,
  engines: 2, thrustDry: 98800, thrustAb: 162800, fuelFlowDry: 2.2, fuelFlowAb: 9.5,
  clAlpha: 3.9, clMax: 1.8, alphaStall: 30, alphaLimit: 26, cd0: 0.021, kInduced: 0.12, waveDrag: WAVE,
  gMax: 9, rollRate: 250, hp: 100, rcsFront: 5, rcsSide: 12, gearHeight: 2.72, tailStrike: 13, rotateIas: 65,
  gun: SU_GUN, gunPos: [-1.0, 4.5, 0.2], radar: { ...APG68, name: 'N019', rwrSymbol: '29' },
  ...std([4.65, -2.48, -0.63], [3.6, -1.91, -0.61], [2.55, -1.30, -0.59], [1.0, -0.85, -1.13]),
});
export const MIG31 = jet(F15EX, {
  id: 'mig31', model: 'mig31', name: 'MiG-31 Foxhound', short: 'MiG-31', callsign: 'Foxhound', nation: 'ru',
  emptyMass: 21820, internalFuel: 14000, wingArea: 61.6, wingSpan: 13.46, length: 22.69,
  engines: 2, thrustDry: 186000, thrustAb: 304000, fuelFlowDry: 4.2, fuelFlowAb: 20,
  clAlpha: 3.4, clMax: 1.3, alphaStall: 20, alphaLimit: 18, cd0: 0.024, kInduced: 0.14,
  waveDrag: [[0, 0], [0.85, 0], [0.95, 0.02], [1.05, 0.03], [1.5, 0.025], [2.5, 0.018], [2.9, 0.02]],
  gMax: 5, gMin: -2, rollRate: 150, hp: 140, rcsFront: 15, rcsSide: 25, gearHeight: 2.88, tailStrike: 12, rotateIas: 80,
  gun: { ...SU_GUN, name: 'GSh-6-23', rateRpm: 8000, ammo: 260, damage: 10 }, gunPos: [1.2, 1.0, -0.5],
  radar: { ...APG82, name: 'Zaslon-M', searchRange: 160000, lockRange: 110000, rwrSymbol: '31' },
  ...std([5.6, -3.21, -0.01], [4.3, -2.58, 0.09], [3.1, -1.96, 0.18], [1.2, -3.05, -0.83]),
});
export const GRIPEN = jet(F16C, {
  id: 'gripen', model: 'gripen', name: 'JAS 39 Gripen C', short: 'Gripen', callsign: 'Gripen', nation: 'se',
  emptyMass: 6800, internalFuel: 2400, wingArea: 30, wingSpan: 8.4, length: 14.1,
  engines: 1, thrustDry: 54000, thrustAb: 80500, fuelFlowDry: 1.2, fuelFlowAb: 5.5,
  clAlpha: 3.6, clMax: 1.7, alphaStall: 28, alphaLimit: 26, cd0: 0.019, kInduced: 0.14, waveDrag: WAVE,
  gMax: 9, rollRate: 280, hp: 85, rcsFront: 0.6, rcsSide: 4, gearHeight: 1.77, tailStrike: 13, rotateIas: 62,
  gun: { ...M61A1, name: 'BK 27', rateRpm: 1700, ammo: 120, muzzle: 1025, damage: 15 }, gunPos: [-0.6, 1.0, -0.4],
  radar: { ...APG68, name: 'PS-05/A', searchRange: 90000, lockRange: 65000, rwrSymbol: 'GR' },
  ...std([4.08, -3.90, -0.21], [3.0, -2.92, -0.57], [1.9, -2.27, -0.57], [0.55, -1.55, -0.61]),
});
export const TYPHOON = jet(F15EX, {
  id: 'typhoon', model: 'typhoon', name: 'Eurofighter Typhoon', short: 'Typhoon', callsign: 'Typhoon', nation: 'uk',
  emptyMass: 11000, internalFuel: 5000, wingArea: 51.2, wingSpan: 10.95, length: 15.96,
  engines: 2, thrustDry: 120000, thrustAb: 180000, fuelFlowDry: 2.4, fuelFlowAb: 9,
  clAlpha: 3.7, clMax: 1.9, alphaStall: 32, alphaLimit: 28, cd0: 0.019, kInduced: 0.12, waveDrag: WAVE,
  gMax: 9, rollRate: 280, hp: 100, rcsFront: 0.5, rcsSide: 4, gearHeight: 2.12, tailStrike: 13, rotateIas: 62,
  gun: { ...M61A1, name: 'BK 27', rateRpm: 1700, ammo: 150, muzzle: 1025, damage: 15 }, gunPos: [0.8, 1.0, -0.3],
  radar: { ...APG79, name: 'Captor-E', rwrSymbol: 'EF' },
  ...std([5.48, -4.95, -0.2], [4.0, -3.54, -0.59], [2.6, -2.53, -0.61], [0.6, -0.55, -0.66]),
});
export const RAFALE = jet(F15EX, {
  id: 'rafale', model: 'rafale', name: 'Dassault Rafale C', short: 'Rafale', callsign: 'Rafale', nation: 'fr',
  emptyMass: 10300, internalFuel: 4700, wingArea: 45.7, wingSpan: 10.9, length: 15.27,
  engines: 2, thrustDry: 100000, thrustAb: 150000, fuelFlowDry: 2.1, fuelFlowAb: 8,
  clAlpha: 3.7, clMax: 1.9, alphaStall: 32, alphaLimit: 29, cd0: 0.019, kInduced: 0.12, waveDrag: WAVE,
  gMax: 9, rollRate: 270, hp: 95, rcsFront: 1, rcsSide: 5, gearHeight: 2.02, tailStrike: 13, rotateIas: 60,
  gun: { ...M61A1, name: 'GIAT 30', rateRpm: 2500, ammo: 125, muzzle: 1025, damage: 16 }, gunPos: [0.9, 0.8, -0.3],
  radar: { ...APG79, name: 'RBE2 AA', rwrSymbol: 'RF' },
  ...std([5.48, -4.68, -0.22], [3.9, -3.42, -0.56], [2.5, -2.62, -0.54], [0.75, -2.05, -0.55]),
});
export const J20 = jet(F15EX, {
  id: 'j20', model: 'j20', name: 'Chengdu J-20', short: 'J-20', callsign: 'Mighty Dragon', nation: 'cn', internal: true,
  emptyMass: 17000, internalFuel: 10000, wingArea: 73, wingSpan: 13.5, length: 20.4,
  engines: 2, thrustDry: 178000, thrustAb: 284000, fuelFlowDry: 3.6, fuelFlowAb: 15,
  clAlpha: 3.7, clMax: 1.8, alphaStall: 30, alphaLimit: 26, cd0: 0.020, kInduced: 0.12, waveDrag: WAVE,
  gMax: 9, rollRate: 230, hp: 120, rcsFront: 0.2, rcsSide: 1.5, gearHeight: 2.5, tailStrike: 13, rotateIas: 72,
  gun: SU_GUN, gunPos: [1.0, 4.0, 0.0], radar: { ...APG77_BASE, name: 'KLJ-5', rwrSymbol: '20' },
  // the belly bay (four PL-15s on ejectors) and one under each intake trunk (a PL-10 on a rail that slides out):
  // assets/j20.glb; the points where the missiles are let go
  stations: { 1: [-0.44, -0.36, -1.71], 2: [0.44, -0.36, -1.71], 3: [-0.17, -0.36, -1.70], 4: [0.17, -0.36, -1.70], 5: [-1.49, 0.57, -1.55], 6: [1.49, 0.57, -1.55] },
  pylons: { 5: ['AIM-9M'], 6: ['AIM-9M'], 1: ['AIM-120A'], 2: ['AIM-120A'], 3: ['AIM-120A'], 4: ['AIM-120A'] },
  prefer: { 'AIM-120A': [3, 4, 1, 2], 'AIM-9M': [5, 6] },
  loadouts: { default: { 5: 'AIM-9M', 6: 'AIM-9M', 1: 'AIM-120A', 2: 'AIM-120A', 3: 'AIM-120A', 4: 'AIM-120A' } },
  firingOrder: [5, 6, 3, 4, 1, 2],
  bays: { 1: 'main', 2: 'main', 3: 'main', 4: 'main', 5: 'side_L', 6: 'side_R' },
  launch: {
    'AIM-120A': { open: 0.35, out: [0.35, 0.50], release: 0.52, back: [0.70, 0.90], close: [0.95, 1.35], eject: 9 },
    'AIM-9M': { open: 0.25, out: [0.25, 0.55], release: 0.75, back: [0.85, 1.15], close: [1.15, 1.40], eject: 2 },
  },
});

// the missiles under their own names (the game's AIM-9M / AIM-120A stations: IR and active radar)
const NAMES = { ru: ['R-73', 'R-77'], se: ['IRIS-T', 'Meteor'], uk: ['ASRAAM', 'Meteor'], fr: ['MICA IR', 'MICA EM'], cn: ['PL-10', 'PL-15'] };
// jets that carry other missiles than their nation's newest pair: the MiG-29 (9.12) the semi-active R-27R,
// the MiG-31 the long range R-33 under its belly, the Hungarian Gripen C the AIM-9 and the AIM-120
const AAM = { mig29: ['R-73', 'R-27R'], mig31: ['R-73', 'R-33'], gripen: ['AIM-9M', 'AIM-120A'] };
export const WEAPON_CLASS = {};
for (const [ir, arh] of [...Object.values(NAMES), ...Object.values(AAM)]) { WEAPON_CLASS[ir] = 'AIM-9M'; WEAPON_CLASS[arh] = 'AIM-120A'; }
const named = (set, n) => (n ? { 'AIM-9M': { ...set['AIM-9M'], name: n[0] }, 'AIM-120A': { ...set['AIM-120A'], name: n[1] } } : set);
export function missilesFor(spec, enemy) {
  const n = AAM[spec.id] || NAMES[spec.nation || (spec.id && spec.id.startsWith('su') ? 'ru' : '')];
  return named(enemy ? BANDIT_MISSILES : PLAYER_MISSILES, n);
}
export const RU_MISSILES = named(BANDIT_MISSILES, NAMES.ru);
export const RU_PLAYER_MISSILES = named(PLAYER_MISSILES, NAMES.ru);

export const AIRCRAFT = { f16: F16C, fa18: FA18E, f22: F22A, f15: F15EX, f15a: F15A, f35: F35A, su35: SU35, su57: SU57,
  mig29: MIG29, mig31: MIG31, gripen: GRIPEN, typhoon: TYPHOON, rafale: RAFALE, j20: J20 };
// the menu's picker: groups of jets
export const PLANE_GROUPS = [
  ['USA', ['f16', 'fa18', 'f15', 'f22', 'f35', 'f15a']], ['Oroszország', ['su35', 'su57', 'mig29', 'mig31']],
  ['Európa', ['gripen', 'typhoon', 'rafale']], ['Kína', ['j20']], ['Gyakorlógépek', ['t6', 't38', 't45']],
];
export const TRAINERS = { t6: T6A, t38: T38C, t45: T45C };
// a narrow-body airliner: the unidentified aircraft of the air policing sorties (never a player's aircraft)
export const LINER = {
  ...TRAINER, id: 'liner', model: 'liner', proc: true, name: 'Személyszállító', short: 'Liner', callsign: 'Flight', trainer: false, noAB: true,
  emptyMass: 42000, internalFuel: 12000, wingArea: 122, wingSpan: 34, length: 37,
  engines: 2, thrustDry: 190000, thrustAb: 190000, fuelFlowDry: 1.3, fuelFlowAb: 1.3,
  clAlpha: 5.0, clMax: 1.7, alphaStall: 15, alphaLimit: 13, cd0: 0.026, kInduced: 0.05, pylonCd: 0,
  waveDrag: [[0, 0], [0.76, 0], [0.8, 0.01], [0.85, 0.05], [0.9, 0.14]],
  gMax: 2.5, gMin: -1.0, rollRate: 28, yawBeta: 3, airbrakeCd: 0.03, hp: 220, rcsFront: 20, rcsSide: 60,
  gearHeight: 4.35, tailStrike: 9, rotateIas: 78,
  hitboxes: [[[0, 0, 0], [2.1, 17.5, 2.1]], [[0, -3, -1], [17, 3.5, 0.4]], [[0, -15, 3], [6, 3, 4.5]]],
  gunPos: [0, 16, 0],
};

// the heavy bombers of the war (never a player's aircraft): slow, big, with a tail gun where the real one has it, and
// plenty of flares.  drop: how many bombs they let go of over the target; gunTail: where the tail gun sits
const heavy = (id, o) => ({ ...LINER, id, model: id, bomber: true, internal: true, reach: 30, vne: 330, gMax: 2.2, rollRate: 22, rcsFront: 40, rcsSide: 100, thrustDry: o.mass * 3.9, thrustAb: o.mass * 3.9, emptyMass: o.mass * 0.72, internalFuel: o.mass * 0.28,
  waveDrag: [[0, 0], [o.mach - 0.05, 0], [o.mach, 0.012], [o.mach + 0.05, 0.06], [o.mach + 0.1, 0.16]], cm: { ...LINER.cm, flares: 40, chaff: 40, interval: 0.5 }, tailStrike: 14, irScale: 1.7, ...o });
export const HEAVIES = {
  tu95: heavy('tu95', { engines: 4, rotateIas: 74, name: 'Tu-95MS', short: 'Tu-95MS', callsign: 'Bear', mass: 150000, mach: 0.74, wingArea: 290, wingSpan: 50, length: 46, hp: 430, gearHeight: 4.35, cd0: 0.022, drop: 12, gunTail: [0, -23.8, 0.45],
    hitboxes: [[[0, 0, 0], [1.6, 23, 1.6]], [[0, -2.5, 0.1], [14, 5, 0.7]], [[19.5, -10, -0.5], [6, 4.2, 0.6]], [[-19.5, -10, -0.5], [6, 4.2, 0.6]], [[0, -20.5, 4.6], [0.6, 3.6, 4.6]], [[0, -20.5, 1.2], [7.4, 3, 0.5]]] }),
  tu22m: heavy('tu22m', { engines: 2, rotateIas: 80, name: 'Tu-22M3', short: 'Tu-22M3', callsign: 'Backfire', mass: 110000, mach: 0.9, wingArea: 180, wingSpan: 29, length: 42, hp: 360, gearHeight: 3.5, cd0: 0.021, drop: 12, gunTail: [0, -21.9, 1.35], rollRate: 34,
    hitboxes: [[[0, 0, 0], [2.6, 21, 1.4]], [[0, -4, -0.3], [8.5, 5.5, 0.5]], [[11, -9.5, -0.3], [4, 3, 0.4]], [[-11, -9.5, -0.3], [4, 3, 0.4]], [[0, -17.5, 4.4], [0.5, 3.6, 4]], [[0, -18, -0.1], [5.7, 3, 0.4]]] }),
  h6: heavy('h6', { engines: 2, rotateIas: 70, name: 'H-6K', short: 'H-6K', callsign: 'Badger', mass: 76000, mach: 0.77, wingArea: 165, wingSpan: 33, length: 35, hp: 330, gearHeight: 3.2, cd0: 0.022, drop: 10, gunTail: null,
    hitboxes: [[[0, 0, 0], [2.8, 17, 1.4]], [[0, -1.5, 0], [8, 5, 0.6]], [[12.2, -6, -0.4], [4.4, 3.2, 0.5]], [[-12.2, -6, -0.4], [4.4, 3.2, 0.5]], [[0, -15, 3.8], [0.5, 3, 3.4]], [[0, -15.5, 0.9], [5.9, 2.6, 0.4]]] }),
  b52: heavy('b52', { engines: 8, rotateIas: 72, name: 'B-52H', short: 'B-52H', callsign: 'Buff', mass: 170000, mach: 0.78, wingArea: 370, wingSpan: 56, length: 48.5, hp: 520, gearHeight: 3.45, cd0: 0.022, drop: 16, gunTail: null,
    hitboxes: [[[0, -1, 0], [1.7, 24.5, 1.9]], [[0, 0.5, 1.4], [14, 6.5, 0.8]], [[21, -8, 1.9], [7, 5, 0.7]], [[-21, -8, 1.9], [7, 5, 0.7]], [[0, -21, 5], [0.6, 4, 4.4]], [[0, -22.5, 1], [8.2, 3.2, 0.5]]] }),
  b1b: heavy('b1b', { engines: 4, rotateIas: 86, name: 'B-1B', short: 'B-1B', callsign: 'Bone', mass: 140000, mach: 0.92, wingArea: 181, wingSpan: 36, length: 44.5, hp: 430, gearHeight: 3.35, cd0: 0.02, drop: 16, gunTail: null, rollRate: 36, rcsFront: 6, rcsSide: 40,
    hitboxes: [[[0, 0, 0], [2.2, 21.5, 1.5]], [[0, -5, -0.7], [5.5, 8, 1.5]], [[11.5, -6, 0], [6.6, 4, 0.5]], [[-11.5, -6, 0], [6.6, 4, 0.5]], [[0, -18, 4.4], [0.5, 4, 3.4]], [[0, -20.5, 3.4], [6.8, 2.8, 0.4]]] }),
  // the stealth bombers: a radar sees them only from near, and their engines are hidden on the top
  b2: heavy('b2', { engines: 4, rotateIas: 62, name: 'B-2A Spirit', short: 'B-2A', callsign: 'Spirit', mass: 150000, mach: 0.85, wingArea: 478, wingSpan: 52.4, length: 21, hp: 420, gearHeight: 3.11, cd0: 0.0115, drop: 16, gunTail: null, rollRate: 28, rcsFront: 0.002, rcsSide: 0.02, irScale: 0.7,
    hitboxes: [[[0, 1, 0.2], [3, 9.6, 1.7]], [[0, -1, 0.1], [9.4, 6, 0.9]], [[15, -3.4, 0.15], [6, 4, 0.45]], [[-15, -3.4, 0.15], [6, 4, 0.45]], [[22.6, -7, 0.25], [3.4, 2.8, 0.3]], [[-22.6, -7, 0.25], [3.4, 2.8, 0.3]]] }),
  b21: heavy('b21', { engines: 2, rotateIas: 60, name: 'B-21A Raider', short: 'B-21A', callsign: 'Raider', mass: 82000, mach: 0.85, wingArea: 285, wingSpan: 42.6, length: 16, hp: 360, gearHeight: 3.12, cd0: 0.0115, drop: 10, gunTail: null, rollRate: 30, rcsFront: 0.001, rcsSide: 0.01, irScale: 0.6,
    hitboxes: [[[0, 1, 0.2], [2.8, 8, 1.8]], [[0, 0, 0.1], [7, 4.4, 0.8]], [[12, -2.6, 0.15], [5, 3.6, 0.4]], [[-12, -2.6, 0.15], [5, 3.6, 0.4]], [[18.6, -5.8, 0.25], [2.7, 2.4, 0.3]], [[-18.6, -5.8, 0.25], [2.7, 2.4, 0.3]]] }),
  h20: heavy('h20', { engines: 4, rotateIas: 62, name: 'H-20', short: 'H-20', callsign: 'Phoenix', mass: 105000, mach: 0.84, wingArea: 330, wingSpan: 45, length: 18.6, hp: 380, gearHeight: 3.11, cd0: 0.012, drop: 12, gunTail: null, rollRate: 28, rcsFront: 0.005, rcsSide: 0.05, irScale: 0.75,
    hitboxes: [[[0, 1, 0.2], [3, 8.8, 1.8]], [[0, 0, 0.1], [8, 5, 0.85]], [[13, -2.2, 0.15], [5.4, 3.6, 0.45]], [[-13, -2.2, 0.15], [5.4, 3.6, 0.45]], [[19.6, -5.8, 0.25], [2.9, 2.5, 0.3]], [[-19.6, -5.8, 0.25], [2.9, 2.5, 0.3]]] }),
  tu160: heavy('tu160', { engines: 4, rotateIas: 78, name: 'Tu-160M', short: 'Tu-160M', callsign: 'Blackjack', mass: 230000, mach: 0.95, wingArea: 400, wingSpan: 50.7, length: 54.1, hp: 560, gearHeight: 3.63, cd0: 0.019, drop: 20, gunTail: null, rollRate: 30, rcsFront: 12, rcsSide: 80,
    hitboxes: [[[0, 1, 0], [2.2, 27, 1.7]], [[0, -4, -0.6], [8.4, 9, 1.5]], [[16.5, -8, 0.1], [8.6, 5, 0.5]], [[-16.5, -8, 0.1], [8.6, 5, 0.5]], [[0, -18, 5], [0.5, 5.6, 4.2]], [[0, -20.5, 3.3], [6.6, 2.8, 0.4]]] }),
  // Europe has no heavy bomber today: the Tornado is its strike aircraft in service, the Vulcan comes back from the museum
  vulcan: heavy('vulcan', { engines: 4, rotateIas: 56, name: 'Avro Vulcan B.2', short: 'Vulcan B.2', callsign: 'Vulcan', mass: 82000, mach: 0.88, wingArea: 368, wingSpan: 33.8, length: 30.5, hp: 360, gearHeight: 3.48, cd0: 0.0145, drop: 21, gunTail: null, rollRate: 40, gMax: 2.7, rcsFront: 25, rcsSide: 60,
    hitboxes: [[[0, 1, 0], [1.7, 15.4, 1.6]], [[0, -2, 0], [6, 8.6, 1]], [[9.4, -4.6, 0], [3.6, 5.6, 0.6]], [[-9.4, -4.6, 0], [3.6, 5.6, 0.6]], [[14.6, -8, 0], [2.3, 3, 0.4]], [[-14.6, -8, 0], [2.3, 3, 0.4]], [[0, -10.6, 4], [0.5, 3.4, 3]]] }),
  tornado: heavy('tornado', { engines: 2, rotateIas: 74, name: 'Tornado IDS', short: 'Tornado', callsign: 'Tonka', mass: 24000, mach: 0.92, wingArea: 34, wingSpan: 11.8, length: 17.2, hp: 170, gearHeight: 2.3, cd0: 0.022, drop: 4, gunTail: null, rollRate: 110, gMax: 5, rcsFront: 6, rcsSide: 20, irScale: 1.1, thrustDry: 118000, thrustAb: 150000,
    hitboxes: [[[0, 0.5, 0], [1.1, 8.2, 0.9]], [[3.6, -2, 0.4], [2.4, 2.4, 0.3]], [[-3.6, -2, 0.4], [2.4, 2.4, 0.3]], [[0, -5.6, 2.4], [0.25, 2.2, 1.7]], [[0, -6.2, -0.1], [3.4, 1.6, 0.3]]] }),
  // things of a raid that are not bombers (swarm.js): slow drones and cruise missiles, small, no crew - and the radar planes (hunt.js)
  geran: heavy('geran', { drone: true, engines: 1, name: 'Geran-2 drón', short: 'Geran-2', callsign: 'Shahed', mass: 240, mach: 0.185, wingArea: 2.6, wingSpan: 2.5, length: 3.5, hp: 10, gearHeight: 0.4, cd0: 0.03, drop: 0, gunTail: null, rcsFront: 0.15, rcsSide: 0.3, irScale: 0.45, noAB: true, hitboxes: [[[0, 0, 0], [1.8, 2.4, 0.9]]] }),
  kh101: heavy('kh101', { drone: true, engines: 1, name: 'H-101 robotrepülő', short: 'H-101', callsign: 'Kodiak', mass: 2300, mach: 0.75, wingArea: 2.6, wingSpan: 3.2, length: 7.4, hp: 16, gearHeight: 0.4, cd0: 0.03, drop: 0, gunTail: null, rcsFront: 0.06, rcsSide: 0.4, irScale: 0.55, noAB: true, hitboxes: [[[0, 0, 0], [1.5, 4.2, 0.9]]] }),
  cj20: heavy('cj20', { drone: true, engines: 1, name: 'CJ-20 robotrepülő', short: 'CJ-20', callsign: 'Sword', mass: 2000, mach: 0.72, wingArea: 2.4, wingSpan: 2.9, length: 6.8, hp: 16, gearHeight: 0.4, cd0: 0.03, drop: 0, gunTail: null, rcsFront: 0.08, rcsSide: 0.4, irScale: 0.55, noAB: true, hitboxes: [[[0, 0, 0], [1.5, 4, 0.9]]] }),
  a50: heavy('a50', { awacs: true, engines: 4, name: 'A-50', short: 'A-50', callsign: 'Mainstay', mass: 170000, mach: 0.66, wingArea: 300, wingSpan: 50.5, length: 46.6, hp: 240, gearHeight: 3.85, cd0: 0.026, drop: 0, gunTail: null, rcsFront: 40, rcsSide: 90, irScale: 1.6,
    hitboxes: [[[0, 0, 0], [2.5, 22.5, 2.5]], [[0, -7.6, 5.4], [5, 5, 1.6]], [[8, 0, 1.6], [6, 5, 1.2]], [[-8, 0, 1.6], [6, 5, 1.2]], [[19, -6.5, 1.1], [6, 3.4, 0.7]], [[-19, -6.5, 1.1], [6, 3.4, 0.7]], [[0, -20.5, 5.4], [0.6, 4.6, 4.4]], [[0, -23.6, 9.5], [8.6, 2.6, 0.5]]] }),
  kj2000: heavy('kj2000', { awacs: true, engines: 4, name: 'KJ-2000', short: 'KJ-2000', callsign: 'Mainring', mass: 175000, mach: 0.66, wingArea: 300, wingSpan: 50.5, length: 46.6, hp: 240, gearHeight: 3.85, cd0: 0.027, drop: 0, gunTail: null, rcsFront: 40, rcsSide: 90, irScale: 1.6,
    hitboxes: [[[0, 0, 0], [2.5, 22.5, 2.5]], [[0, -7.6, 5.4], [6, 6, 1.6]], [[8, 0, 1.6], [6, 5, 1.2]], [[-8, 0, 1.6], [6, 5, 1.2]], [[19, -6.5, 1.1], [6, 3.4, 0.7]], [[-19, -6.5, 1.1], [6, 3.4, 0.7]], [[0, -20.5, 5.4], [0.6, 4.6, 4.4]], [[0, -23.6, 9.5], [8.6, 2.6, 0.5]]] }),
  e3: heavy('e3', { awacs: true, engines: 4, name: 'E-3 Sentry', short: 'E-3', callsign: 'Magic', mass: 147000, mach: 0.66, wingArea: 283, wingSpan: 44.4, length: 46.6, hp: 460, gearHeight: 3.6, cd0: 0.026, drop: 0, gunTail: null, rcsFront: 40, rcsSide: 90, irScale: 1.5,
    hitboxes: [[[0, 0, 0], [2, 22.6, 2.3]], [[0, -7.4, 5.6], [4.6, 4.6, 1.2]], [[7, 1, -0.6], [5.5, 5, 1.2]], [[-7, 1, -0.6], [5.5, 5, 1.2]], [[16.5, -5.6, 0.6], [5.8, 3.4, 0.8]], [[-16.5, -5.6, 0.6], [5.8, 3.4, 0.8]], [[0, -19.6, 5], [0.5, 4, 4]], [[0, -20.6, 1.1], [7, 3, 0.5]]] }),
  kc135: heavy('kc135', { tanker: true, engines: 4, name: 'KC-135R Stratotanker', short: 'KC-135', callsign: 'Texaco', mass: 120000, mach: 0.75, wingArea: 260, wingSpan: 44.4, length: 46.6, hp: 460, gearHeight: 3.6, cd0: 0.022, drop: 0, gunTail: null, rcsFront: 40, rcsSide: 90, irScale: 1.5,
    hitboxes: [[[0, 0, 0], [2, 22.6, 2.3]], [[7, 1, -0.6], [5.5, 5, 1.2]], [[-7, 1, -0.6], [5.5, 5, 1.2]]] }),
  // attack helicopters (helo.js): they hover over the battlefield and shoot at tanks
  ka52: heavy('ka52', { helo: true, engines: 2, name: 'Ka-52 Alligator', short: 'Ka-52', callsign: 'Hokum', mass: 10000, mach: 0.24, wingArea: 12, wingSpan: 14.4, length: 14, hp: 60, gearHeight: 1.9, cd0: 0.05, drop: 0, gunTail: null, rcsFront: 3, rcsSide: 6, irScale: 0.8, noAB: true, hitboxes: [[[0, 1, 0], [1.5, 6, 1.5]], [[0, -5.4, 0.6], [0.8, 2.4, 1]], [[0, 0, 2.6], [3, 3, 0.5]]] }),
  z10: heavy('z10', { helo: true, engines: 2, name: 'Z-10', short: 'Z-10', callsign: 'Thunderbolt', mass: 10000, mach: 0.24, wingArea: 12, wingSpan: 14.4, length: 14, hp: 60, gearHeight: 1.9, cd0: 0.05, drop: 0, gunTail: null, rcsFront: 3, rcsSide: 6, irScale: 0.8, noAB: true, hitboxes: [[[0, 1, 0], [1.5, 6, 1.5]], [[0, -5.4, 0.6], [0.8, 2.4, 1]], [[0, 0, 2.6], [3, 3, 0.5]]] }),
  ah64: heavy('ah64', { helo: true, engines: 2, name: 'AH-64E Apache', short: 'AH-64E', callsign: 'Apache', mass: 10000, mach: 0.24, wingArea: 12, wingSpan: 14.4, length: 14, hp: 60, gearHeight: 1.9, cd0: 0.05, drop: 0, gunTail: null, rcsFront: 3, rcsSide: 6, irScale: 0.8, noAB: true, hitboxes: [[[0, 1, 0], [1.5, 6, 1.5]], [[0, -5.4, 0.6], [0.8, 2.4, 1]], [[0, 0, 2.6], [3, 3, 0.5]]] }),
  il76: heavy('il76', { transport: true, engines: 4, name: 'Il-76MD', short: 'Il-76', callsign: 'Candid', mass: 175000, mach: 0.6, wingArea: 300, wingSpan: 50.5, length: 46.6, hp: 260, gearHeight: 3.85, cd0: 0.027, drop: 0, gunTail: [0, -25.4, 2.1], rcsFront: 40, rcsSide: 90, irScale: 1.6,
    hitboxes: [[[0, 0, 0], [2.5, 22.5, 2.5]], [[8, 0, 1.6], [6, 5, 1.2]], [[-8, 0, 1.6], [6, 5, 1.2]], [[19, -6.5, 1.1], [6, 3.4, 0.7]], [[-19, -6.5, 1.1], [6, 3.4, 0.7]], [[0, -20.5, 5.4], [0.6, 4.6, 4.4]], [[0, -23.6, 9.5], [8.6, 2.6, 0.5]]] }),
  y20: heavy('y20', { transport: true, engines: 4, name: 'Y-20 Kunpeng', short: 'Y-20', callsign: 'Kunpeng', mass: 175000, mach: 0.6, wingArea: 300, wingSpan: 50.5, length: 46.6, hp: 260, gearHeight: 3.85, cd0: 0.027, drop: 0, gunTail: null, rcsFront: 40, rcsSide: 90, irScale: 1.6,
    hitboxes: [[[0, 0, 0], [2.5, 22.5, 2.5]], [[8, 0, 1.6], [6, 5, 1.2]], [[-8, 0, 1.6], [6, 5, 1.2]], [[19, -6.5, 1.1], [6, 3.4, 0.7]], [[-19, -6.5, 1.1], [6, 3.4, 0.7]], [[0, -20.5, 5.4], [0.6, 4.6, 4.4]], [[0, -23.6, 9.5], [8.6, 2.6, 0.5]]] }),
};

// The same bombers flown by the player (heavy.js: the stick of bombs, one bomb per target, the targeting camera, the
// tail gunner).  load: [store, [x, y, z]] by station - racks in the bays let go of one round at a time
const HEAVY_RADAR = { ...APG68, name: 'APQ', searchRange: 90000, lockRange: 45000, rwrSymbol: 'B' };
const SUPER = [[0, 0], [0.88, 0], [0.95, 0.009], [1.02, 0.021], [1.1, 0.023], [1.5, 0.017], [2.1, 0.015]];
const flyable = (k, group, load, o = {}) => {
  const h = HEAVIES[k], stations = {}, layout = {};
  load.forEach(([key, at], i) => { stations[i + 1] = at; layout[i + 1] = key; });
  return { ...h, heavy: true, internal: true, group, stations, loadouts: { default: layout }, firingOrder: Object.keys(stations).map(Number), radar: HEAVY_RADAR, cm: { ...h.cm, flares: 60, chaff: 60, interval: 0.3 }, gMax: Math.max(2.6, h.gMax), rollRate: Math.round(h.rollRate * 1.35), ...o };
};
const AB = (k, o = {}) => ({ noAB: false, thrustDry: HEAVIES[k].mass * 2.8, thrustAb: HEAVIES[k].mass * 4.7, vne: 560, waveDrag: SUPER, fuelFlowAb: 3.2, ...o });
export const BOMBERS = {
  b2: flyable('b2', 'us', [['GBU-31x6', [-1.55, 0.4, -1.5]], ['GBU-31x6', [1.55, 0.4, -1.5]], ['GBU-57', [0, 0, -1.7]]], { rcsBay: 1.2 }),
  b21: flyable('b21', 'us', [['GBU-31x4', [-0.7, 1, -1.6]], ['GBU-31x4', [0.7, 1, -1.6]], ['AGM-158x2', [0, 0.4, -1.7]]], { rcsBay: 0.8 }),
  b1b: flyable('b1b', 'us', [['GBU-31x4', [-0.5, 4, -1.7]], ['GBU-31x4', [0.5, 4, -1.7]], ['AGM-158x2', [0, 9, -1.7]], ['Mk 82x14', [-0.4, -5, -1.6]], ['Mk 82x14', [0.4, -5, -1.6]]], AB('b1b', { gMax: 3.2 })),
  b52: flyable('b52', 'us', [['AGM-158x3', [-5.2, 2.6, -0.6]], ['AGM-158x3', [5.2, 2.6, -0.6]], ['GBU-31x4', [0, 1, -2]], ['Mk 82x18', [-0.5, -1, -2]], ['Mk 82x18', [0.5, -1, -2]]]),
  tu160: flyable('tu160', 'ru', [['Kh-101x4', [0, 5, -1.9]], ['Kh-101x4', [0, -8, -1.9]], ['FAB-500x12', [-0.4, 3, -1.9]], ['FAB-500x12', [0.4, 3, -1.9]]], AB('tu160')),
  tu95: flyable('tu95', 'ru', [['Kh-101x4', [-4.2, 1, -1.2]], ['Kh-101x4', [4.2, 1, -1.2]], ['FAB-500x12', [0, -1, -1.7]]]),
  tu22m: flyable('tu22m', 'ru', [['Kh-32', [0, -1.2, -2]], ['FAB-500x12', [-0.6, 1, -1.8]], ['FAB-500x12', [0.6, 1, -1.8]]], AB('tu22m', { gMax: 2.8 })),
  h6: flyable('h6', 'cn', [['CJ-20x3', [-8.2, -1.6, -1.2]], ['CJ-20x3', [8.2, -1.6, -1.2]], ['FAB-500x12', [0, 1, -1.6]]]),
  h20: flyable('h20', 'cn', [['LS-6x6', [-1, 0.6, -1.6]], ['LS-6x6', [1, 0.6, -1.6]], ['CJ-20x3', [0, 0.4, -1.7]]], { rcsBay: 1.2 }),
  vulcan: flyable('vulcan', 'eu', [['MC 1000x7', [0, 4, -1.7]], ['MC 1000x7', [0, 1.6, -1.7]], ['MC 1000x7', [0, -1, -1.7]]], { gMax: 3.2 }),
  tornado: flyable('tornado', 'eu', [['Taurus', [-0.5, 0.2, -1.2]], ['Taurus', [0.5, 0.2, -1.2]], ['GBU-54x2', [-2.75, -0.9, -0.8]], ['GBU-54x2', [2.75, -0.9, -0.8]]],
    { ...AB('tornado', { thrustDry: 80000, thrustAb: 146000 }), gMax: 6.5, rollRate: 180, gun: { ...M61A1, name: 'BK-27', rateRpm: 3400, ammo: 360, muzzle: 1025, damage: 12, dispersionMrad: 2.2 }, gunPos: [0.45, 6.2, -0.55] }),
};
Object.assign(AIRCRAFT, BOMBERS);
PLANE_GROUPS.splice(PLANE_GROUPS.length - 1, 0, ['Bombázók', ['b2', 'b21', 'b1b', 'b52', 'tu160', 'tu95', 'tu22m', 'h6', 'h20', 'vulcan', 'tornado']]);

// the enemies fly the same jets with a weaker airframe: less G, slower roll, lower angle of attack limit
export const BANDITS = {
  f16: { ...F16C, name: 'F-16C (ellenfél)', gMax: 7, rollRate: 190, alphaLimit: 20 },
  fa18: { ...FA18E, name: 'F/A-18E (ellenfél)', gMax: 6.3, rollRate: 150, alphaLimit: 28 },
  f22: { ...F22A, name: 'F-22A (ellenfél)', gMax: 6.8, rollRate: 190, tvcAlways: false, tvc: undefined, kInduced: 0.16,
    radar: APG77_BASE, cm: ALE47, gOnset: undefined, gLocG: undefined, irAssistFov: undefined, irAssistCone: undefined,
    dodge: undefined, breakDefeat: undefined, notchScale: undefined },
  f15: { ...F15EX, name: 'F-15EX (ellenfél)', gMax: 7, rollRate: 180, alphaLimit: 22 },
  su35: { ...SU35, name: 'Su-35 (ellenség)', gMax: 7.5, rollRate: 200, alphaLimit: 24, tvc: undefined },
  su57: { ...SU57, name: 'Su-57 (ellenség)', gMax: 7.2, rollRate: 200, alphaLimit: 24, tvc: undefined },
  mig29: { ...MIG29, gMax: 7.2, rollRate: 190, alphaLimit: 22 },
  mig31: { ...MIG31, gMax: 4.5, rollRate: 120 },
  gripen: { ...GRIPEN, gMax: 7.2, rollRate: 210, alphaLimit: 22 },
  typhoon: { ...TYPHOON, gMax: 7.4, rollRate: 210, alphaLimit: 24 },
  rafale: { ...RAFALE, gMax: 7.4, rollRate: 210, alphaLimit: 24 },
  j20: { ...J20, gMax: 7, rollRate: 180, alphaLimit: 22 },
  f35: { ...F35A, name: 'F-35A (ellenfél)', gMax: 7.2, rollRate: 190, alphaLimit: 24 },
  liner: LINER,
  // the strategic bombers; 'bomber' is the one of the arcade waves, the story and the twists
  ...HEAVIES,
  bomber: { ...HEAVIES.tu95, id: 'bomber', name: 'Tu-95MS (bombázó)', short: 'Bombázó', hp: 330 },
};
export const F16C_BANDIT = BANDITS.f16;

// Battle rating (War Thunder plan, stage 5.3): how strong a jet is in a fight, from its age, radar, missiles,
// agility and stealth.  "By battle rating" the enemies come from within BR_SPREAD of the player's jet: the older
// jets (MiG-29 9.12, MiG-31) meet each other, the 4.5th generation its peers, the stealth jets the newest ones.
export const BR = {
  mig29: 11.0, mig31: 11.3, f15a: 11.7, f16: 12.0, fa18: 12.3, gripen: 12.3,
  f15: 13.0, typhoon: 13.0, rafale: 13.0, su35: 13.0, f35: 13.7, su57: 13.7, j20: 13.7, f22: 14.0,
  t6: 10.0, t38: 10.0, t45: 10.0,
  b52: 11.0, tu95: 11.0, h6: 11.0, vulcan: 11.0, tornado: 11.7, tu22m: 12.0, b1b: 12.3, tu160: 12.7, h20: 13.3, b2: 13.7, b21: 14.0,
};
export const BR_SPREAD = 0.7;
export const fmtBR = (k) => (BR[k] ?? 12).toFixed(1).replace('.', ',');
// the enemy types for a jet: every one within the spread (wider when fewer than three fit)
export function brFoes(k) {
  const me = BR[k] ?? 12, keys = Object.keys(BANDITS).filter((x) => BR[x] !== undefined && !BANDITS[x].bomber);
  for (let s = BR_SPREAD; s <= 4; s += 0.3) {
    const list = keys.filter((x) => Math.abs(BR[x] - me) <= s + 1e-6);
    if (list.length >= 3) return list;
  }
  return keys;
}

// Station layout for `n9` AIM-9s and `n120` AIM-120s: every weapon first takes the stations only it can use,
// then the shared ones in its order of preference.  Returns {station: weapon} and what did not fit.
export function buildLoadout(spec, n9, n120) {
  const layout = {}, want = { 'AIM-9M': n9, 'AIM-120A': n120 };
  for (const pass of ['own', 'shared']) {
    for (const key of ['AIM-120A', 'AIM-9M']) {
      for (const st of spec.prefer[key]) {
        if (want[key] <= 0) break;
        const ok = spec.pylons[st] || [];
        if (layout[st] || !ok.includes(key) || (pass === 'own') !== (ok.length === 1)) continue;
        layout[st] = key; want[key]--;
      }
    }
  }
  return { layout, left: want };
}
export function loadoutLimits(spec) {
  const n = (k) => Object.values(spec.pylons).filter((p) => p.includes(k)).length;
  return { 'AIM-9M': n('AIM-9M'), 'AIM-120A': n('AIM-120A'), total: Object.keys(spec.pylons).length };
}

// ------------------------------------------------------------------ ground attack (stage 3, ground.js)
// Air-to-ground stores: a 500 lb free-fall bomb and a pod of seven 70 mm unguided rockets. dragK: drag
// deceleration per metre of flight per (m/s) (0.5 rho Cd A / m); blast: lethal radius, damage radius, damage.
// the Hydra 70 rocket a LAU-68 pod fires (seven in a pod): its motor burns 1.1 s
export const HYDRA70 = { name: 'Hydra 70', ag: 'rocket', mass: 11.4, length: 1.4, diameter: 0.07, dragK: 6e-5, accel: 520, burn: 1.1, smoke: 0.55,
  blast: { lethal: 3, radius: 13, damage: 130 } };
export const AG_WEAPONS = {
  'Mk 82': { name: 'Mk 82', short: 'MK82', label: 'Mk 82 bomba', ag: 'bomb', mass: 241, length: 2.21, diameter: 0.273, dragK: 3.7e-5,
    blast: { lethal: 14, radius: 55, damage: 420 }, eject: 3 },
  'LAU-68': { name: 'LAU-68', short: 'RKT', label: 'Hydra 70 rakéta', ag: 'rocket', mass: 121, podMass: 41, rounds: 7, length: 1.9, diameter: 0.36,
    round: HYDRA70 },
  // guided: they fly to the ground target picked with the nose (T locks it).  laser JDAM: a 500 lb bomb that glides
  // and follows a moving tank; HARM: a fast missile that homes on radars; Harpoon: skims the waves to a ship
  'GBU-54': { name: 'GBU-54', short: 'LJDAM', label: 'GBU-54 irányított bomba', ag: 'bomb', guided: 'any', mass: 253, length: 2.35, diameter: 0.273, dragK: 3.9e-5, steerG: 3.2, glide: true,
    blast: { lethal: 13, radius: 48, damage: 430 }, eject: 3 },
  'AGM-88': { name: 'AGM-88', short: 'HARM', label: 'AGM-88 HARM (radar ellen)', ag: 'missile', guided: 'radar', mass: 355, length: 4.17, diameter: 0.254, dragK: 2.4e-5, steerG: 12, accel: 95, burn: 7, vmax: 760, range: 32000, loft: 0.16, smoke: 0.7,
    blast: { lethal: 12, radius: 34, damage: 260 }, eject: 4 },
  'AGM-84': { name: 'AGM-84', short: 'HARP', label: 'AGM-84 Harpoon (hajó ellen)', ag: 'missile', guided: 'ship', mass: 540, length: 3.85, diameter: 0.34, dragK: 1e-5, steerG: 6, accel: 40, burn: 1e9, vmax: 300, range: 42000, skim: 22, smoke: 0.12,
    blast: { lethal: 16, radius: 40, damage: 640 }, eject: 4 },
};
// twin racks (two bombs on one pylon) and the small glide bombs of the weapon bays (four in the place of one)
AG_WEAPONS['GBU-39'] = { ...AG_WEAPONS['GBU-54'], name: 'GBU-39', short: 'SDB', label: 'GBU-39 kis siklóbomba', mass: 129, length: 1.8, diameter: 0.19, blast: { lethal: 9, radius: 32, damage: 300 } };
// what the heavy bombers carry: big satellite guided bombs, the bunker buster, cruise missiles that follow the terrain
// (`cruise`: how high over it), sticks of iron bombs.  boom: how much bigger the explosion looks than a 500 lb bomb's
AG_WEAPONS['GBU-31'] = { ...AG_WEAPONS['GBU-54'], name: 'GBU-31', short: 'JDAM', label: 'GBU-31 JDAM (900 kg)', mass: 925, length: 3.88, diameter: 0.46, dragK: 3e-5, steerG: 2.8, blast: { lethal: 20, radius: 72, damage: 950 }, boom: 1.22 };
AG_WEAPONS['GBU-57'] = { ...AG_WEAPONS['GBU-54'], name: 'GBU-57', short: 'MOP', label: 'GBU-57 bunkerromboló (13,6 t)', mass: 13600, length: 6.25, diameter: 0.8, dragK: 2.2e-5, steerG: 2, blast: { lethal: 48, radius: 165, damage: 6000 }, boom: 2.1 };
AG_WEAPONS['AGM-158'] = { name: 'AGM-158', short: 'JASSM', label: 'AGM-158 robotrepülő', ag: 'missile', guided: 'any', mass: 1020, length: 4.27, diameter: 0.55, dragK: 1e-5, steerG: 5, accel: 34, burn: 1e9, vmax: 280, range: 70000, cruise: 100, smoke: 0.1,
  blast: { lethal: 20, radius: 68, damage: 900 }, boom: 1.22, eject: 4 };
AG_WEAPONS['ATGM'] = { name: 'ATGM', short: 'ATGM', label: 'páncéltörő rakéta', ag: 'missile', guided: 'any', mass: 45, length: 1.9, diameter: 0.15, dragK: 2e-5, steerG: 16, accel: 120, burn: 6, vmax: 420, range: 8000, smoke: 0.35, blast: { lethal: 3, radius: 11, damage: 240 }, boom: 0.6 };
AG_WEAPONS['Kh-101'] = { ...AG_WEAPONS['AGM-158'], name: 'Kh-101', short: 'H-101', label: 'H–101 robotrepülő', mass: 2300, length: 7.45, diameter: 0.74 };
AG_WEAPONS['CJ-20'] = { ...AG_WEAPONS['AGM-158'], name: 'CJ-20', short: 'CJ-20', label: 'CJ–20 robotrepülő', mass: 1700, length: 6.3, diameter: 0.68 };
AG_WEAPONS['Taurus'] = { ...AG_WEAPONS['AGM-158'], name: 'Taurus', short: 'TAURUS', label: 'Taurus KEPD 350 robotrepülő', mass: 1400, length: 5.1, diameter: 0.6 };
AG_WEAPONS['Kh-32'] = { ...AG_WEAPONS['AGM-158'], name: 'Kh-32', short: 'H-32', label: 'H–32 nehéz rakéta (4 Mach)', mass: 5800, length: 11.6, diameter: 0.92, accel: 85, vmax: 1150, cruise: undefined, loft: 0.3, steerG: 9, smoke: 0.7, blast: { lethal: 26, radius: 90, damage: 1500 }, boom: 1.5 };
AG_WEAPONS['LS-6'] = { ...AG_WEAPONS['GBU-31'], name: 'LS-6', short: 'LS-6', label: 'LS–6 siklóbomba (500 kg)', mass: 540, length: 3.3, diameter: 0.38, blast: { lethal: 16, radius: 60, damage: 650 }, boom: 1.1 };
AG_WEAPONS['FAB-500'] = { ...AG_WEAPONS['Mk 82'], name: 'FAB-500', short: 'FAB500', label: 'FAB–500 bomba', mass: 500, length: 2.5, diameter: 0.4, dragK: 3.2e-5, blast: { lethal: 17, radius: 64, damage: 560 }, boom: 1.1 };
AG_WEAPONS['MC 1000'] = { ...AG_WEAPONS['Mk 82'], name: 'MC 1000', short: 'MC1000', label: 'MC 1000 lb bomba', mass: 454, length: 2.2, diameter: 0.42, dragK: 3.3e-5, blast: { lethal: 16, radius: 62, damage: 540 }, boom: 1.08 };
const rack = (key, n, podMass) => { const r = AG_WEAPONS[key]; return { ...r, name: `${key}x${n}`, rounds: n, podMass, mass: r.mass * n + podMass, round: r }; };
AG_WEAPONS['GBU-54x2'] = rack('GBU-54', 2, 60); AG_WEAPONS['Mk 82x2'] = rack('Mk 82', 2, 60); AG_WEAPONS['GBU-39x4'] = rack('GBU-39', 4, 40);
for (const [k, n] of [['GBU-31', 6], ['GBU-31', 4], ['LS-6', 6], ['AGM-158', 3], ['AGM-158', 2], ['Kh-101', 4], ['CJ-20', 3], ['Mk 82', 18], ['Mk 82', 14], ['FAB-500', 12], ['MC 1000', 7]]) AG_WEAPONS[`${k}x${n}`] = rack(k, n, 80);
// what goes where for a strike: bombs on the fuselage and the inner wing pair, rocket pods on the next pair,
// heat missiles stay on the tips; jets with weapon bays carry the bombs inside in place of the radar missiles
// kind (the war's strikes, strike.js): the guided ones take the place of half of the bombs - HARMs against radars,
// Harpoons against ships, laser JDAMs for the rest.  Without it (free play): plain bombs and rockets.
export function agLoadout(spec, kind = null) {
  if (spec.heavy) return spec.loadouts.default;                // (a bomber carries nothing else)
  const st = spec.stations || {}, nums = Object.keys(st).map(Number);
  if (!nums.length) return null;
  const base = { ...(spec.loadouts && spec.loadouts.default) },
    smart = !kind ? 'Mk 82' : spec.bays ? 'GBU-39x4' : 'GBU-54x2', iron = kind ? 'Mk 82x2' : 'Mk 82', first = kind === 'sead' ? 'AGM-88' : kind === 'naval' ? 'AGM-84' : smart;
  if (spec.bays) {
    let k = 0;
    for (const n of nums) if (!(spec.pylons[n] || []).includes('AIM-9M')) base[n] = first === 'AGM-84' || k++ >= 2 ? smart : first;      // (a Harpoon does not fit in a bay)
    return base;
  }
  const out = {}, wing = nums.filter((n) => Math.abs(st[n][0]) >= 1.6).sort((a, b) => Math.abs(st[a][0]) - Math.abs(st[b][0]));
  for (const n of nums) if (Math.abs(st[n][0]) < 1.6) out[n] = kind ? smart : 'Mk 82';
  const pairs = [];
  for (const n of wing) { const last = pairs[pairs.length - 1]; if (last && last.length < 2 && Math.abs(Math.abs(st[last[0]][0]) - Math.abs(st[n][0])) < 0.3) last.push(n); else pairs.push([n]); }
  pairs.forEach((pr, i) => { for (const n of pr) out[n] = i === 0 ? first : i === 1 && pairs.length > 2 ? (kind === 'sead' || kind === 'naval' ? smart : kind && kind !== 'cas' && kind !== 'army' ? iron : 'LAU-68') : 'AIM-9M'; });
  return out;
}
// the defenders: a short range heat-seeking SAM (its own slower motor) and a quad 23 mm anti-aircraft gun
export const SAM_MISSILE = (() => {
  const m = { ...AIM9M, name: 'Strela-10', mass: 41, propellant: 13, diameter: 0.12, length: 2.2, motor: [[2.4, 7200]], maxG: 22, cnMax: 16,
    seekerRange: 6500, minRange: 600, guidanceTime: 22, fuseRadius: 5, lethalRadius: 2.5, damageRadius: 10, damage: 75, smoke: 0.6, ccm: 0.45, railTime: 0.3 };
  m.refArea = Math.PI * (m.diameter / 2) ** 2; m.burnTime = m.motor.reduce((s, p) => s + p[0], 0);
  return m;
})();
export const AAA_GUN = { ...M61A1, name: 'ZU-23', rateRpm: 1600, ammo: 1e9, muzzle: 970, damage: 7, dispersionMrad: 4.5, life: 4 };
// a ship's last line (six barrels, radar aimed) and a long range radar guided SAM (Patriot / S-400 class: it climbs
// out of its tube, needs its fire control radar until its own seeker sees the target; low flight and beaming beat it)
export const CIWS_GUN = { ...M61A1, name: 'CIWS', rateRpm: 3000, ammo: 1e9, muzzle: 1050, damage: 6, dispersionMrad: 5, life: 2.6 };
export const TAIL_GUN = { ...M61A1, name: 'GSh-23', rateRpm: 1500, ammo: 1e9, muzzle: 780, damage: 8, dispersionMrad: 7, life: 2.6 };
const longSam = (name, o) => {
  const m = { ...AIM120A, name, mass: 780, propellant: 480, diameter: 0.41, length: 5.3, motor: [[9, 96000]], maxG: 15, cnMax: 10, tvc: 0.3, navGain: 3, guidanceDelay: 1.1, guidanceTime: 60, armTime: 1.6, minRange: 2500,
    fuseRadius: 7, lethalRadius: 3, damageRadius: 15, damage: 88, seekerRange: 5200, seekerFov: 12, gimbal: 40, ccm: 0.35, notch: 40, loft: false, smoke: 0.95, ...o };
  m.refArea = Math.PI * (m.diameter / 2) ** 2; m.burnTime = m.motor.reduce((s, p) => s + p[0], 0);
  return m;
};
export const LSAM_MISSILE = longSam('LSAM', {});
export const NSAM_MISSILE = longSam('NSAM', { mass: 600, propellant: 340, diameter: 0.34, length: 4.7, motor: [[7, 88000]], damage: 92, maxG: 21, cnMax: 14, navGain: 3.4, lethalRadius: 4 });
