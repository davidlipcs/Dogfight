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
      P.push([boxAt(0.34, 2.6, 3.4, s * 1.25, -7.6, 3.7), 'paint', d.accent]);                                     // the struts of the radar
    }
    P.push([fin([[1.4, -13.4, -23.6, 0.04], [2.9, -15.8, -24.0, 0.09], [9.6, -20.6, -25.4, 0.085]]), 'paint', d.paint], [loft([[1.7, 0.05, 0.05, 0], [1.2, 0.3, 0.32, 0], [-2.6, 0.32, 0.34, 0], [-4.6, 0.06, 0.06, 0]], 16, 12).translate(0, -21.6, 9.7), 'paint', d.accent]);
    const R = new THREE.SphereGeometry(1, 48, 16); R.rotateX(PI / 2); R.scale(dome, dome, 0.98); R.translate(0, -7.6, 5.7); P.push([R, 'paint', d.nation === 'cn' ? 0x969da0 : 0x757d80]);
    const band = new THREE.CylinderGeometry(dome * 0.985, dome * 0.985, 0.34, 48, 1, true); band.rotateX(PI / 2); band.translate(0, -7.6, 5.7); P.push([band, 'paint', d.nation === 'cn' ? 0x555d61 : 0x474f53]);
    for (const [a, b] of [[40, 66], [68, 89], [91, 112], [114, 140]]) P.push([patch(F, 19.7, 18.5, a, b, 0.03, 4, 6), 'glass', GLASS]);
    if (d.nation === 'ru') P.push([patch(F, 21.7, 19.9, 226, 314, 0.03, 6, 10), 'dark', 0x2a2f31]);
    P.push([patch(F, 22.35, 20.6, 0, 360, 0.012, 6, 28), 'paint', d.accent], [boxAt(0.3, 1.6, 0.5, 0, 11, 2.6), 'paint', d.accent], [boxAt(0.12, 4, 0.4, 0, 3, -2.6), 'paint', d.accent]);
    return { parts: P, body: F, props: [], marks: [-1, 1].flatMap((s) => [1, 0].map((u) => ({ p: [s * 19, -6.6, u ? 1.34 : 0.92], s: 1.9, up: !!u }))).concat([-1, 1].map((s) => ({ p: [s * 0.36, -21.6, 6.4], s: 2.1, side: s }))) };
  }
  return { geran, kh101: (d) => cruise(d, 7.4, 0.37, true), cj20: (d) => cruise(d, 6.8, 0.38, false), a50: (d) => awacs(d, 5.1), kj2000: (d) => awacs(d, 6.6) };
}
