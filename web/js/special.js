// More aircraft of the war that are not bombers but are built the same way (bombers.js takes them in): the Geran-2 drone,
// the Kh-101 and CJ-20 cruise missiles as things that fly and can be shot down (swarm.js), and the radar planes of the
// enemy: the A-50 and the KJ-2000 (hunt.js).  Frame as in bombers.js.
import { THREE } from './util.js';

const PI = Math.PI, none = { canopy: [[1, 0], 0.1, 0.1], seats: [0.4], vtails: [], gear: [] };
export const DESIGNS3 = {
  geran: { name: 'Geran–2', nation: 'ru', bomber: true, paint: 0x4b4f4c, accent: 0x34373a, ...none, fus: [[1.9, 0.02, 0.02, 0], [-1.6, 0.16, 0.16, 0]], wing: { root: [1.3, -1.35], tip: [-0.75, -1.45], x0: 0.1, x1: 1.25, z0: 0, z1: 0, thick: 0.08 }, nozzles: [[0, -1.8, 0, 0.1]], gun: [0, 1.9, 0] },
  kh101: { name: 'H–101', nation: 'ru', bomber: true, paint: 0x6c736a, accent: 0x4a504a, ...none, fus: [[3.7, 0.02, 0.02, 0], [-3.7, 0.2, 0.2, 0]], wing: { root: [0.35, -0.2], tip: [-0.1, -0.5], x0: 0.3, x1: 1.6, z0: 0.1, z1: 0.1, thick: 0.06 }, nozzles: [[0, -3.7, -0.3, 0.12]], gun: [0, 3.7, 0] },
  cj20: { name: 'CJ–20', nation: 'cn', bomber: true, paint: 0x757c7f, accent: 0x4c5255, ...none, fus: [[3.4, 0.02, 0.02, 0], [-3.4, 0.2, 0.2, 0]], wing: { root: [0.35, -0.2], tip: [0.1, -0.35], x0: 0.3, x1: 1.45, z0: 0, z1: 0, thick: 0.06 }, nozzles: [[0, -3.4, 0, 0.12]], gun: [0, 3.4, 0] },
  a50: { name: 'A–50', nation: 'ru', bomber: true, paint: 0x80878a, accent: 0x5f676b, fus: [[22.3, 0.1, 0.1, -0.5], [15, 2.4, 2.45, 0], [0, 2.4, 2.4, 0], [-24, 0.3, 0.4, 1.6]], canopy: [[19.6, 17.2], 0.9, 0.5], seats: [0.4],
    wing: { root: [5.4, -3.2], tip: [-6.4, -9.0], x0: 2.2, x1: 25.2, z0: 2.2, z1: 0.7, thick: 0.12 }, vtails: [], nozzles: [[-10.6, -2.0, 0.3, 0.6], [-6.4, 0.4, 0.5, 0.6], [6.4, 0.4, 0.5, 0.6], [10.6, -2.0, 0.3, 0.6]], gun: [0, -24, 1],
    gear: [[0, 14.6, -1.7, 1.5, 0.55, 95, 2], [-2.6, 0.4, -1.9, 1.3, 0.65, 95, 4], [2.6, 0.4, -1.9, 1.3, 0.65, 95, 4]] },
};
// attack helicopters (helo.js): the Ka-52 with its two rotors over each other, the Z-10 and the AH-64
const helo = (o) => ({ bomber: true, vtails: [], canopy: [[4.8, 2.6], 0.6, 0.5], seats: [0.4], nozzles: [], gun: [0.6, 4, -0.6], wing: { root: [0.8, -0.6], tip: [0.5, -0.6], x0: 0.9, x1: 3.4, z0: 0, z1: -0.1, thick: 0.1 }, fus: [[6.4, 0.1, 0.1, -0.3], [2.6, 1, 1.2, 0], [0, 0.95, 1.2, 0.1], [-7.4, 0.2, 0.3, 0.6]], gear: [], ...o });
DESIGNS3.ka52 = helo({ name: 'Ka–52', nation: 'ru', paint: 0x596055, accent: 0x3f463d });
DESIGNS3.z10 = helo({ name: 'Z–10', nation: 'cn', paint: 0x51594f, accent: 0x3c433b });
DESIGNS3.ah64 = helo({ name: 'AH–64E', nation: 'us', mark: 'uslow', paint: 0x4c5146, accent: 0x383d34 });
DESIGNS3.il76 = { ...DESIGNS3.a50, name: 'Il–76MD', paint: 0x777e7a, accent: 0x59605d };
DESIGNS3.y20 = { ...DESIGNS3.a50, name: 'Y–20', nation: 'cn', paint: 0x6d757a, accent: 0x50585c };
// the E-3 Sentry: a Boeing 707 with the radar on its back (guard.js)
DESIGNS3.e3 = { ...DESIGNS3.a50, name: 'E–3 Sentry', nation: 'us', paint: 0x8f979c, accent: 0x6d767b, fus: [[22.6, 0.1, 0.1, -0.5], [15, 1.88, 2.1, 0], [0, 1.88, 2.1, 0], [-23.8, 0.3, 0.4, 1.3]], canopy: [[20.6, 18.6], 0.8, 0.5],
  wing: { root: [8.2, -3.4], tip: [-7.6, -10.4], x0: 1.5, x1: 22.2, z0: -1.1, z1: 1.3, thick: 0.11 }, nozzles: [[-14.2, -3.4, -0.9, 0.42], [-8.3, 0.9, -1.55, 0.42], [8.3, 0.9, -1.55, 0.42], [14.2, -3.4, -0.9, 0.42]], gun: [0, -23, 1],
  gear: [[0, 14.8, -1.9, 1.7, 0.48, 95, 2], [-3.3, -1.2, -1.6, 2.0, 0.58, 95, 4], [3.3, -1.2, -1.6, 2.0, 0.58, 95, 4]] };
// the KC-135R: the same family, a little smaller, four big fans, the boom under the tail (tanker.js)
DESIGNS3.kc135 = { ...DESIGNS3.e3, name: 'KC–135R Stratotanker', paint: 0x858d91, accent: 0x646d72 };
DESIGNS3.kj2000 = { ...DESIGNS3.a50, name: 'KJ–2000', nation: 'cn', paint: 0x8a9194, accent: 0x666e72 };

export function shapes3({ loft, patch, wing, fin, tube, disc, boxAt, DARK, GLASS }) {
  function geran(d) {
    const F = [[1.92, 0.02, 0.02, 0], [1.7, 0.12, 0.12, 0], [1.1, 0.2, 0.19, 0], [0, 0.24, 0.22, 0], [-1.2, 0.22, 0.2, 0], [-1.62, 0.15, 0.15, 0]], P = [[loft(F, 16, 14), 'paint', d.paint], [tube(0.09, 0.13, 0.34, 0, -1.72, 0, 12), 'dark', 0x1c1e1f]];
    for (const m of [false, true]) { const s = m ? -1 : 1; P.push([wing([[0.08, 1.5, -1.38, 0, 0.1], [0.7, 0.32, -1.42, 0, 0.09], [1.25, -0.72, -1.46, 0, 0.06]], m, 0), 'paint', d.paint], [boxAt(0.03, 0.72, 0.66, s * 1.25, -1.16, 0.02), 'paint', d.accent], [boxAt(0.16, 0.34, 0.1, s * 0.16, -1.5, 0.12), 'dark', 0x26292a]); }
    for (let k = 0; k < 2; k++) { const b = boxAt(0.62, 0.02, 0.07, 0, -1.93, 0); b.rotateY(k * PI / 2 + 0.4); P.push([b, 'dark', 0x26282a]); }          // the pusher propeller
    return { parts: P, body: F, props: [], marks: [] };
  }
  function cruise(d, L, r, low) {
    const h = L / 2, F = [[h, 0.02, 0.02, -0.04], [h - 0.35, r * 0.55, r * 0.5, -0.02], [h - 1.1, r * 0.95, r * 0.9, 0, 2.4], [0, r, r * 0.95, 0, 2.6], [-h + 1.2, r * 0.96, r * 0.92, 0, 2.4], [-h, r * 0.5, r * 0.5, 0]], P = [[loft(F, 18, 20), 'paint', d.paint], [boxAt(0.02, L * 0.5, 0.02, 0, 0, r), 'paint', d.accent]];
    for (const m of [false, true]) { P.push([wing([[r * 0.7, 0.35, -0.25, low ? -0.1 : 0.12, 0.12], [d.wing.x1, d.wing.tip[0], d.wing.tip[1], low ? -0.1 : 0.12, 0.08]], m, 0.01), 'paint', d.paint], [wing([[0.1, -h + 0.95, -h + 0.45, 0.02, 0.08], [0.85, -h + 0.75, -h + 0.4, 0.02, 0.06]], m, 0), 'paint', d.accent]); }
    P.push([fin([[0.1, -h + 1.0, -h + 0.45, 0.08], [0.82, -h + 0.72, -h + 0.38, 0.06]]), 'paint', d.accent]);
    if (low) P.push([tube(0.17, 0.15, 0.95, 0, -h + 0.75, -r - 0.24, 14), 'metal', 0x5a5550], [disc(0.15, 0, -h + 1.23, -r - 0.24, 14), 'dark', DARK], [boxAt(0.06, 0.6, 0.22, 0, -h + 0.75, -r - 0.05), 'paint', d.accent]); else P.push([boxAt(0.3, 0.7, 0.2, 0, -h + 1.9, -r), 'paint', d.accent], [tube(0.13, 0.12, 0.3, 0, -h - 0.02, 0, 12), 'metal', 0x5a5550]);
    return { parts: P, body: F, props: [], marks: [] };
  }
  // the Il-76 with the radar on its back
  function awacs(d, dome) {
    const F = [[22.4, 0.1, 0.1, -0.62], [21.6, 0.95, 0.9, -0.56], [20.0, 1.72, 1.72, -0.34], [17.6, 2.24, 2.32, -0.08], [15, 2.4, 2.42, 0], [0, 2.4, 2.42, 0], [-7, 2.4, 2.4, 0], [-13, 2.1, 1.94, 0.44, 2], [-18.5, 1.3, 1.24, 1.06], [-23, 0.55, 0.6, 1.62], [-24.2, 0.3, 0.34, 1.74]], P = [[loft(F, 34, 44), 'paint', d.paint]];
    for (const m of [false, true]) {
      const s = m ? -1 : 1;
      P.push([wing([[1.2, 6.0, -3.6, 2.28, 0.115], [4.2, 4.2, -3.6, 2.12, 0.115], [10, 0.5, -4.6, 1.74, 0.105], [18, -4.4, -7.4, 1.2, 0.1], [24.6, -8.0, -9.9, 0.76, 0.09], [25.25, -8.8, -10.1, 0.72, 0.05]], m), 'paint', d.paint]);
      for (const [x, y, z] of [[6.4, 6.1, 0.42], [10.6, 3.6, 0.2]]) {
        const N = loft([[2.6, 0.78, 0.78, 0], [2.2, 0.92, 0.92, 0], [0.4, 0.98, 0.98, 0], [-1.6, 0.86, 0.86, 0], [-3.4, 0.62, 0.62, 0]], 22, 14); N.translate(s * x, y - 1.6, z); P.push([N, 'paint', d.paint], [disc(0.76, s * x, y + 1.02, z, 22), 'dark', DARK], [tube(0.6, 0.52, 0.7, s * x, y - 5.1, z, 18, true), 'metal', 0x5b544b], [disc(0.5, s * x, y - 5.2, z, 18, false), 'dark', DARK], [boxAt(0.26, 3.8, 1.2, s * x, y - 2.8, z + 0.95), 'paint', d.accent]);
      }
      // the gear's long blisters under the body, the flap tracks
      const B = loft([[5.0, 0.1, 0.1, 0], [3.2, 0.86, 0.9, 0], [-3.4, 0.9, 0.92, 0], [-7, 0.12, 0.14, 0.2]], 18, 14); B.translate(s * 2.1, 0, -1.5); P.push([B, 'paint', d.paint]);
      for (const x of [6.0, 9.4, 13.2, 17]) P.push([boxAt(0.2, 1.8, 0.34, s * x, -4.6 - (x - 6) * 0.26, 1.72 - (x - 6) * 0.066), 'paint', d.accent]);
      P.push([wing([[0.2, -20.4, -25.2, 9.55, 0.1], [5.2, -22.6, -26.0, 9.5, 0.09], [8.7, -24.3, -26.6, 9.46, 0.07]], m, 0), 'paint', d.paint]);
      if (dome) P.push([boxAt(0.34, 2.6, 3.4, s * 1.25, -7.6, 3.7), 'paint', d.accent]);                                     // the struts of the radar
    }
    P.push([fin([[1.4, -13.4, -23.6, 0.04], [2.9, -15.8, -24.0, 0.09], [9.6, -20.6, -25.4, 0.085]]), 'paint', d.paint], [loft([[1.7, 0.05, 0.05, 0], [1.2, 0.3, 0.32, 0], [-2.6, 0.32, 0.34, 0], [-4.6, 0.06, 0.06, 0]], 16, 12).translate(0, -21.6, 9.7), 'paint', d.accent]);
    if (dome) {
      const R = new THREE.SphereGeometry(1, 48, 16); R.rotateX(PI / 2); R.scale(dome, dome, 0.98); R.translate(0, -7.6, 5.7); P.push([R, 'paint', d.nation === 'cn' ? 0x969da0 : 0x757d80]);
      const band = new THREE.CylinderGeometry(dome * 0.985, dome * 0.985, 0.34, 48, 1, true); band.rotateX(PI / 2); band.translate(0, -7.6, 5.7); P.push([band, 'paint', d.nation === 'cn' ? 0x555d61 : 0x474f53]);
    }
    // the ramp under the tail, the gunner's turret (Il-76)
    P.push([patch(F, -9, -17.5, 232, 308, 0.03, 8, 6), 'paint', d.accent]); if (d.name.startsWith('Il')) P.push([boxAt(0.9, 1.1, 0.8, 0, -24.4, 2.2), 'paint', d.accent], [tube(0.05, 0.05, 0.9, -0.14, -25.2, 2.1, 6), 'dark', DARK], [tube(0.05, 0.05, 0.9, 0.14, -25.2, 2.1, 6), 'dark', DARK]);
    for (const [a, b] of [[40, 66], [68, 89], [91, 112], [114, 140]]) P.push([patch(F, 19.7, 18.5, a, b, 0.03, 4, 6), 'glass', GLASS]);
    if (d.nation === 'ru') P.push([patch(F, 21.7, 19.9, 226, 314, 0.03, 6, 10), 'dark', 0x2a2f31]);
    P.push([patch(F, 22.35, 20.6, 0, 360, 0.012, 6, 28), 'paint', d.accent], [boxAt(0.3, 1.6, 0.5, 0, 11, 2.6), 'paint', d.accent], [boxAt(0.12, 4, 0.4, 0, 3, -2.6), 'paint', d.accent]);
    return { parts: P, body: F, props: [], marks: [-1, 1].flatMap((s) => [1, 0].map((u) => ({ p: [s * 19, -6.6, u ? 1.34 : 0.92], s: 1.9, up: !!u }))).concat([-1, 1].map((s) => ({ p: [s * 0.36, -21.6, 6.4], s: 2.1, side: s }))) };
  }
  // a 707: low swept wing with four pods on pylons, the tail with the thin probe; dome: the radar (two dark halves, a light middle)
  function sentry(d, dome) {
    const F = [[22.7, 0.08, 0.08, -0.72], [22.0, 0.72, 0.7, -0.66], [20.6, 1.32, 1.34, -0.44], [18.6, 1.74, 1.88, -0.12], [16.4, 1.88, 2.14, 0], [0, 1.88, 2.16, 0], [-9, 1.88, 2.14, 0], [-14.5, 1.52, 1.72, 0.36], [-19.5, 0.86, 1.02, 0.94], [-23.2, 0.28, 0.38, 1.42], [-23.8, 0.12, 0.16, 1.5]], P = [[loft(F, 34, 44), 'paint', d.paint]], WZ = (x) => -1.15 + (x - 1.5) * 0.119;
    for (const m of [false, true]) {
      const s = m ? -1 : 1;
      P.push([wing([[1.2, 9.6, -3.5, WZ(1.2), 0.1], [3.2, 7.2, -3.5, WZ(3.2), 0.12], [8.3, 3.3, -3.7, WZ(8.3), 0.11], [14.2, -1.3, -6.5, WZ(14.2), 0.1], [21.2, -6.7, -9.9, WZ(21.2), 0.09], [22.2, -7.9, -10.3, WZ(22.2), 0.05]], m), 'paint', d.paint]);
      for (const [x, y] of [[8.3, 3.3], [14.2, -1.3]]) {
        const q = dome ? 1 : 1.42, z = WZ(x) - (dome ? 1.12 : 1.42), N = loft([[2.3, 0.6 * q, 0.6 * q, 0], [2.0, 0.7 * q, 0.7 * q, 0], [0.6, 0.76 * q, 0.76 * q, 0], [-0.9, 0.66 * q, 0.66 * q, 0], [-2.7, 0.42 * q, 0.42 * q, 0]], 22, 14); N.translate(s * x, y + 0.9, z);
        P.push([N, 'paint', d.paint], [disc(0.58 * q, s * x, y + 3.22, z, 22), 'dark', DARK], [tube(0.4 * q, 0.33 * q, 0.6, s * x, y - 2.0, z, 18, true), 'metal', 0x5b544b], [disc(0.34 * q, s * x, y - 1.95, z, 16), 'dark', DARK], [boxAt(0.2, 4.6, 0.72, s * x, y - 0.3, z + 0.86), 'paint', d.accent]);
      }
      for (const x of [5.2, 10.6, 16.4]) P.push([boxAt(0.18, 1.6, 0.28, s * x, (x < 8.3 ? -3.7 : -3.7 - (x - 8.3) * 0.475) - 0.1, WZ(x) - 0.2), 'paint', d.accent]);
      P.push([wing([[0.2, -16.8, -21.4, 0.95, 0.1], [2.4, -18.2, -22.0, 1.1, 0.09], [6.97, -21.4, -23.4, 1.45, 0.07]], m, 0), 'paint', d.paint]);
      if (dome) P.push([boxAt(0.26, 2.3, 3.5, s * 0.95, -7.4, 3.6), 'paint', d.accent]);
      // the row of doors and windows of the crew cabin, the long antenna blister on the belly's side
      P.push([boxAt(0.04, 1.0, 1.7, s * 1.86, 15.6, 0.15), 'paint', d.accent], [boxAt(0.04, 0.95, 1.6, s * 1.86, -8.8, 0.15), 'paint', d.accent]);
      if (dome) { const B = loft([[4.5, 0.05, 0.05, 0], [3.6, 0.26, 0.42, 0], [-3.6, 0.26, 0.42, 0], [-4.5, 0.05, 0.05, 0]], 14, 12); B.translate(s * 1.86, 10.6, -0.5); P.push([B, 'paint', d.accent]); }
    }
    P.push([fin([[1.5, -14.2, -21.9, 0.09], [3.0, -15.9, -22.2, 0.09], [8.6, -20.2, -23.2, 0.08], [8.9, -20.8, -23.2, 0.05]]), 'paint', d.paint], [tube(0.05, 0.04, 2.6, 0, -19.2, 8.72, 8), 'dark', 0x33383b]);
    if (dome) {
      const S = (r, k) => { const G = new THREE.SphereGeometry(1, 56, 20); G.rotateX(PI / 2); G.scale(r, r, k); return G; }, R = S(4.57, 0.92); R.translate(0, -7.4, 5.75); P.push([R, 'paint', 0x33383c]);
      const M = S(4.6, 0.945), q = M.attributes.position; for (let i = 0; i < q.count; i++) q.setX(i, Math.max(-0.95, Math.min(0.95, q.getX(i)))); M.computeVertexNormals(); M.rotateZ(PI / 2 * 0.0); M.translate(0, -7.4, 5.75); P.push([M, 'paint', 0xb4babd]);
    }
    if (!dome) P.push([loft([[2.9, 0.05, 0.05, 0.16], [1.6, 0.44, 0.42, 0.06], [-0.6, 0.5, 0.46, 0], [-2.2, 0.34, 0.34, 0.16], [-3.0, 0.08, 0.1, 0.34]], 18, 14).translate(0, -15.6, -1.02), 'paint', d.accent], [boxAt(0.62, 0.5, 0.2, 0, -14.5, -1.42), 'dark', DARK], [boxAt(0.62, 5.2, 0.05, -0.95, 4.5, -2.17), 'paint', 0xb7a14a], [boxAt(0.62, 5.2, 0.05, 0.95, 4.5, -2.17), 'paint', 0xb7a14a]);          // the boom's root, the operator's window, the guide lights on the belly
    for (const [a, b] of [[34, 62], [64, 89], [91, 116], [118, 146]]) P.push([patch(F, 20.5, 19.3, a, b, 0.03, 4, 6), 'glass', GLASS]);
    P.push([boxAt(0.08, 1.1, 0.42, 0, 12.4, 2.32), 'paint', d.accent], [boxAt(0.08, 0.9, 0.36, 0, 6.5, 2.3), 'paint', d.accent], [boxAt(0.08, 1.1, 0.44, 0, 9, -2.32), 'paint', d.accent], [patch(F, 22.65, 21.2, 0, 360, 0.012, 6, 28), 'dark', 0x3b4145]);
    return { parts: P, body: F, props: [], marks: [-1, 1].flatMap((s) => [1, 0].map((u) => ({ p: [s * 16.2, -5.6, WZ(16.2) + (u ? 0.26 : -0.26)], s: 1.6, up: !!u }))).concat([-1, 1].map((s) => ({ p: [s * 1.9, -3.6, 0.35], s: 1.15, side: s }))) };
  }
  // co: two rotors on one mast (Kamov), side by side seats; else a slim body, tandem seats, a tail rotor
  function attack(d, { co, R, n, L }) {
    const w = co ? 1 : 0.66, F = co ? [[6.5, 0.12, 0.12, -0.35], [6.0, 0.62, 0.56, -0.24], [4.8, 0.96, 0.98, 0], [2.8, 1.04, 1.18, 0.08], [0, 0.96, 1.16, 0.12], [-2.6, 0.7, 0.86, 0.24], [-5, 0.38, 0.46, 0.44], [-7.6, 0.18, 0.28, 0.62]]
      : [[6.6, 0.1, 0.12, -0.55], [6.1, 0.42, 0.42, -0.46], [4.6, 0.6, 0.86, -0.12], [2.4, 0.66, 1.12, 0.12], [0, 0.72, 1.02, 0.06], [-2.4, 0.52, 0.74, 0.22], [-5, 0.28, 0.4, 0.42], [-L, 0.14, 0.24, 0.62]], P = [[loft(F, 22, 30), 'paint', d.paint]];
    for (const m of [false, true]) {
      const s = m ? -1 : 1, N = loft([[1.8, 0.34, 0.36, 0], [1.3, 0.42, 0.44, 0], [-1.0, 0.42, 0.42, 0], [-1.9, 0.28, 0.28, 0]], 16, 12); N.translate(s * w * 0.98, -0.2, 0.98); P.push([N, 'paint', d.accent], [disc(0.3, s * w * 0.98, 1.62, 0.98, 14), 'dark', DARK], [tube(0.24, 0.24, 0.5, s * w * 1.12, -2.1, 1.02, 12), 'metal', 0x4c4640]);
      P.push([wing([[w * 0.8, 0.95, -0.55, -0.06, 0.13], [3.3, 0.6, -0.55, -0.16, 0.11], [3.5, 0.45, -0.5, -0.17, 0.06]], m, 0), 'paint', d.paint]);
      const pod = tube(0.3, 0.3, 1.9, s * 1.75, 0.15, -0.52, 14); P.push([pod, 'paint', 0x3e443c], [disc(0.27, s * 1.75, 1.11, -0.52, 14), 'dark', 0x1b1d1c]); for (const q of [-0.2, 0.2]) P.push([tube(0.09, 0.09, 1.8, s * 2.85 + q, 0.1, -0.42, 8), 'paint', 0x777d70], [tube(0.09, 0.09, 1.8, s * 2.85 + q, 0.1, -0.64, 8), 'paint', 0x777d70]);
      P.push([wing([[0.1, -5.6, -6.5, 0.62, 0.1], [co ? 2.4 : 1.7, -5.8, -6.5, 0.62, 0.08]], m, 0), 'paint', d.paint]); if (co) P.push([boxAt(0.08, 1.2, 1.5, s * 2.4, -6.3, 0.75), 'paint', d.accent]);
      // skids of the main wheels
      P.push([boxAt(0.1, 0.12, 0.7, s * w * 1.1, 0.9, -1.35), 'metal', 0x6a6f68], [tube(0.3, 0.3, 0.2, 0, 0, 0, 14).rotateZ(PI / 2).translate(s * w * 1.2, 0.9, -1.68), 'dark', 0x161716]);
    }
    P.push([fin([[0.6, -L + 1.5, -L - 0.2, 0.1], [co ? 1.9 : 2.7, -L + 0.5, -L - 0.55, 0.08]]), 'paint', d.paint], [boxAt(0.5, 1.5, co ? 1.1 : 0.8, 0, -0.1, 1.5), 'paint', d.accent], [tube(0.13, 0.13, 1.2, 0, 0, 0, 10).rotateX(PI / 2).translate(0, 0, co ? 2.5 : 1.9), 'metal', 0x5d615c]);
    P.push(co ? [patch(F, 5.6, 3.5, 34, 146, 0.03, 8, 12), 'glass', GLASS] : [patch(F, 5.4, 4.1, 28, 152, 0.03, 6, 10), 'glass', GLASS]); if (!co) P.push([loft([[1.1, 0.08, 0.06, 0], [0.7, 0.46, 0.42, 0], [-0.7, 0.5, 0.5, 0.06], [-1.2, 0.3, 0.3, 0]], 16, 10).translate(0, 2.9, 1.02), 'glass', GLASS]);
    P.push([new THREE.SphereGeometry(0.32, 14, 10).translate(0, 5.9, -0.75), 'dark', 0x1f2322], co ? [tube(0.06, 0.06, 1.7, 1.05, 3.9, -0.5, 8), 'dark', 0x1e2120] : [tube(0.06, 0.06, 1.6, 0, 4.6, -1.25, 8), 'dark', 0x1e2120]);
    if (!co) { for (let k = 0; k < 4; k++) { const b = boxAt(0.04, 0.2, 2.5, 0, 0, 0); b.rotateX(k * PI / 4); P.push([b.translate(0.3, -L - 0.1, 1.9), 'dark', 0x2a2d2b]); } }
    if (d.nation === 'us') P.push([new THREE.CylinderGeometry(0.5, 0.42, 0.42, 20).rotateX(PI / 2).translate(0, 0, 2.75), 'paint', d.accent]);          // the Longbow radar over the rotor
    return { parts: P, body: F, props: [], rotors: co ? [{ p: [0, 0, 2.35], R, n, dir: 1 }, { p: [0, 0, 3.25], R, n, dir: -1 }] : [{ p: [0, 0, 2.35], R, n, dir: 1 }], marks: [-1, 1].map((s) => ({ p: [s * (co ? 0.6 : 0.42), -3.6, 0.36], s: 0.7, side: s })) };
  }
  return { ka52: (d) => attack(d, { co: true, R: 7.25, n: 3, L: 7.6 }), z10: (d) => attack(d, { R: 6.5, n: 5, L: 7.3 }), ah64: (d) => attack(d, { R: 7.3, n: 4, L: 7.6 }), geran, kh101: (d) => cruise(d, 7.4, 0.37, true), cj20: (d) => cruise(d, 6.8, 0.38, false), a50: (d) => awacs(d, 5.1), kj2000: (d) => awacs(d, 6.6), e3: (d) => sentry(d, true), kc135: (d) => sentry(d, false), il76: (d) => awacs(d, 0), y20: (d) => awacs(d, 0) };
}
