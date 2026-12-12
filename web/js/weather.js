// Weather (War Thunder plan 4.2): clear, rain, storm and fog.  The weather changes the time of day's light
// (greyer, darker sky, weaker sun, thicker haze), draws rain around the camera and drops on the canopy, and in
// a storm lights the clouds from inside (lightning stays in the cloud: nothing flashes over the screen).  How far
// the eye reaches (spot.js) follows the same haze that is drawn.  The lowest quality keeps only the free part
// (light and haze): no rain particles, no canopy drops.
import { THREE } from './util.js';
import { CLOUD } from './atmo.js';

// grey: how much the colours lose their hue (0..1); dark: how much darker the sky gets; fog: haze density
// (the FogExp2 density, ~1.9e-5 on a clear day); haze: the haze's scale height (m, thinner higher up);
// sunK / hemiK: the sunlight and the sky light; cloudK: the clouds' brightness; zen: the sky overhead against the
// horizon (a rain deck is darker above); rain: drops (0 none, 1 normal); eye: how far the eye picks out a jet
// in the gloom (spot.js; the haze limits it further)
export const WEATHER = {
  clear: { name: 'Tiszta' },
  rain: { name: 'Eső', grey: 0.6, dark: 0.56, zen: 0.82, fog: 1.05e-4, haze: 4000, sunK: 0.32, hemiK: 0.95, cloudK: 0.55, rain: 1, eye: 0.75 },
  storm: { name: 'Vihar', grey: 0.75, dark: 0.37, zen: 0.7, fog: 1.35e-4, haze: 4500, sunK: 0.15, hemiK: 0.72, cloudK: 0.34, rain: 1.6, lightning: true, eye: 0.6 },
  fog: { name: 'Köd', grey: 0.5, dark: 0.8, zen: 1, fog: 3.0e-4, haze: 2000, sunK: 0.5, hemiK: 1.05, cloudK: 0.9, rain: 0, eye: 1 },
};
const lum = (r, g, b) => 0.3 * r + 0.59 * g + 0.11 * b;

// the time-of-day preset (render.js TIMES) as this weather makes it
export function weatherTime(t, key) {
  const w = WEATHER[key];
  if (!w || !w.fog) return t;
  const grey3 = (a, k = 1) => { const L = lum(...a); return a.map((v) => (v + (L - v) * w.grey) * w.dark * k); };
  const greyHex = (hex, k = 1) => {
    const c = new THREE.Color(hex), L = lum(c.r, c.g, c.b);
    c.setRGB((c.r + (L - c.r) * w.grey) * k, (c.g + (L - c.g) * w.grey) * k, (c.b + (L - c.b) * w.grey) * k);
    return c.getHex();
  };
  const greyCss = (css) => '#' + new THREE.Color(greyHex(new THREE.Color(css).getHex(), w.dark)).getHexString();
  const hor = grey3(t.hor);
  return {
    ...t,
    hor, zen: grey3(t.zen.map((v, i) => v + (t.hor[i] - v) * w.grey * 0.7), w.zen), below: grey3(t.below),
    glow: t.glow, glowK: t.glowK * (w.rain ? 0.15 : 0.45),
    sunCol: greyHex(t.sunCol), sunI: t.sunI * w.sunK,
    sky: greyHex(t.sky, w.dark), ground: greyHex(t.ground, 0.85 + 0.15 * w.dark), hemiI: t.hemiI * w.hemiK,
    sea: greyHex(t.sea, w.dark), cloud: greyHex(t.cloud, w.cloudK),
    sprite: w.rain ? null : t.sprite, spriteS: t.spriteS * 0.6, disc: w.rain ? 0 : (t.disc || 0) * 0.5, cirrus: 0,
    fog: Math.max(t.fog, w.fog), haze: w.haze, stars: false,               // (a cloud deck or fog hides them)
    env: t.env.map(greyCss),
  };
}

// how far one sees at this height through the drawn haze (m): where the fog takes 90% of the picture
// (the same law as atmo.js fog_fragment: density squared, thinning with height)
export function visibility(density, haze, alt) {
  const k = Math.exp(-Math.max(0, alt) / haze);
  return Math.sqrt(Math.log(10) / (density * density * Math.max(k, 1e-3)));
}

// a drop on the canopy: what it bends looks darker at its rim and lighter on the far side, with a small
// highlight; soft edges, nothing brighter than the sky behind it
function dropSprite() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d');
  // a drop is a tiny lens: it shows the world upside down - the ground (dark) in its top, the sky (light) below
  let gr = g.createLinearGradient(0, 3, 0, 29);
  gr.addColorStop(0, 'rgba(38,46,40,0.42)'); gr.addColorStop(0.55, 'rgba(120,130,135,0.22)'); gr.addColorStop(1, 'rgba(225,232,238,0.38)');
  g.fillStyle = gr; g.beginPath(); g.arc(16, 16, 14, 0, Math.PI * 2); g.fill();
  // soft edge
  g.globalCompositeOperation = 'destination-in';
  gr = g.createRadialGradient(16, 16, 9, 16, 16, 15);
  gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
  g.globalCompositeOperation = 'source-over';
  gr = g.createRadialGradient(12, 10, 0, 12, 10, 3.5);
  gr.addColorStop(0, 'rgba(240,245,250,0.5)'); gr.addColorStop(1, 'rgba(240,245,250,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
  return c;
}

// ------------------------------------------------------------------ rain around the camera
// One set of line segments in a box that wraps around the camera (the drops stay where they are in the world,
// the box only decides which are drawn); each drop is a streak along its speed relative to the camera, so at
// 900 km/h the rain flies at you, on the ground it falls.
const RAIN_VS = `
  uniform vec3 uCam; uniform vec3 uFall; uniform vec3 uRel; uniform float uBox;
  attribute float aEnd;
  varying float vA;
  void main() {
    vec3 p = mod(position + uFall - uCam, uBox) - 0.5 * uBox;   // the drop, relative to the camera
    vec3 s = uRel * 0.022;                                      // ~ one frame of motion blur
    float l = length(s);
    s *= clamp(l, 0.45, 3.2) / max(l, 1e-4);
    vec3 w = uCam + p - s * aEnd;
    gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
    float d = length(p);
    vA = (1.0 - 0.85 * aEnd) * smoothstep(0.5 * uBox, 0.18 * uBox, d) * smoothstep(2.5, 7.0, d);
  }`;
const RAIN_FS = `
  uniform vec3 uCol; uniform float uOpacity;
  varying float vA;
  void main() { gl_FragColor = vec4(uCol, vA * uOpacity); }`;
const RAIN_COUNT = { low: 0, medium: 1400, high: 2400, ultra: 3600 };
const BOX = 64;

export class WeatherFx {
  constructor(scene) {
    this.scene = scene; this.key = 'clear'; this.quality = 'high';
    this.fall = new THREE.Vector3(); this.lastCam = null; this.camVel = new THREE.Vector3();
    this.bolt = null; this.nextBolt = 4; this.onBolt = null;     // lightning: the one now, when the next comes
    this.drops = []; this.canvas = null;
  }
  get w() { return WEATHER[this.key] || WEATHER.clear; }
  set(key, quality) {
    this.key = WEATHER[key] ? key : 'clear'; this.quality = quality;
    this.buildRain();
    if (!this.w.lightning) { this.bolt = null; CLOUD.flash.value.w = 0; }
  }
  buildRain() {
    const n = Math.round((RAIN_COUNT[this.quality] || 0) * (this.w.rain || 0));
    if (this.rain && this.rainN === n) return;
    if (this.rain) { this.scene.remove(this.rain); this.rain.geometry.dispose(); this.rain = null; }
    this.rainN = n;
    if (!n) return;
    const pos = new Float32Array(n * 6), end = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const x = Math.random() * BOX, y = Math.random() * BOX, z = Math.random() * BOX;
      pos.set([x, y, z, x, y, z], i * 6); end[i * 2 + 1] = 1;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    this.uniforms = { uCam: { value: new THREE.Vector3() }, uFall: { value: this.fall }, uRel: { value: new THREE.Vector3() },
      uBox: { value: BOX }, uCol: { value: new THREE.Color(0.7, 0.74, 0.8) }, uOpacity: { value: 0.32 } };
    const m = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: RAIN_VS, fragmentShader: RAIN_FS,
      transparent: true, depthWrite: false, fog: false });
    this.rain = new THREE.LineSegments(g, m);
    this.rain.frustumCulled = false; this.rain.renderOrder = 2;
    this.scene.add(this.rain);
  }
  // the drops take the light of the scene (the haze colour): bright grey by day, dark at night
  setLight(fogColor) {
    if (this.uniforms) this.uniforms.uCol.value.copy(fogColor).multiplyScalar(1.25).addScalar(0.06);
  }
  // per rendered frame: cam = the camera, clouds = the drawn cloud cores (lightning lives in them)
  update(dt, cam, clouds, cockpit) {
    const w = this.w, p = cam.position;
    if (this.lastCam && dt > 0) {
      const v = this.camVel.copy(p).sub(this.lastCam).divideScalar(dt);
      if (v.length() > 1500) v.set(0, 0, 0);                 // a jump (respawn, another camera)
    }
    this.lastCam = (this.lastCam || new THREE.Vector3()).copy(p);
    if (this.rain) {
      const wind = this.key === 'storm' ? [7, 3] : [2.5, 1];
      const fallV = new THREE.Vector3(wind[0], wind[1], -9);
      this.fall.addScaledVector(fallV, dt);
      if (Math.abs(this.fall.z) > 1e5) this.fall.set(0, 0, 0);
      this.uniforms.uCam.value.copy(p);
      this.uniforms.uRel.value.copy(fallV).sub(this.camVel);
    }
    this.lightning(dt, p, clouds);
    this.canopy(dt, cockpit);
  }
  // a storm: every few seconds a cloud near-ish lights up from inside, two or three flickers in half a second
  lightning(dt, p, clouds) {
    const f = CLOUD.flash.value;
    if (!this.w.lightning || !clouds || !clouds.length) { f.w = 0; return; }
    this.nextBolt -= dt;
    if (!this.bolt && this.nextBolt <= 0) {
      const near = clouds.filter((c) => { const d = Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z); return d > 1500 && d < 22000; });
      const c = near.length ? near[Math.floor(Math.random() * near.length)] : null;
      this.nextBolt = 3 + Math.random() * 8;
      if (c) {
        this.bolt = { t: 0, len: 0.35 + Math.random() * 0.4, pulses: 2 + Math.floor(Math.random() * 2), seed: Math.random() * 6 };
        f.x = c.x + (Math.random() - 0.5) * c.r * 0.6; f.y = c.y + (Math.random() - 0.5) * c.r * 0.6; f.z = c.z - c.r * 0.2;
        CLOUD.flashR.value = c.r * 1.6;
        if (this.onBolt) this.onBolt(Math.hypot(f.x - p.x, f.y - p.y, f.z - p.z));
      }
    }
    if (this.bolt) {
      const b = this.bolt;
      b.t += dt;
      if (b.t > b.len) { this.bolt = null; f.w = 0; return; }
      const ph = b.t / b.len * b.pulses;                       // flickers that fade
      f.w = Math.pow(Math.max(0, Math.sin(ph * Math.PI)), 2) * (1 - 0.5 * b.t / b.len) * (0.75 + 0.25 * Math.sin(b.seed + b.t * 70));
    }
  }
  // drops on the canopy (cockpit view only): they land, sit on the glass, and the airflow drives them up and
  // off it; a 2D layer under the HUD, at half resolution
  canopy(dt, on) {
    on = on && this.w.rain > 0 && this.quality !== 'low';
    const cv = this.canvas || (this.canvas = document.getElementById('rainfx'));
    if (!cv) return;
    if (!on) { if (this.dropsOn) { cv.style.display = 'none'; this.drops.length = 0; this.dropsOn = false; } return; }
    if (!this.dropsOn) { cv.style.display = 'block'; this.dropsOn = true; }
    const W = Math.max(1, Math.round(innerWidth / 2)), H = Math.max(1, Math.round(innerHeight / 2));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const g = cv.getContext('2d'), sp = this.camVel.length(), wind = Math.min(1, sp / 120);
    // new drops: more of them standing still, fewer at speed (the airflow keeps the glass clearer)
    let n = dt * this.w.rain * (30 - 18 * wind);
    while (n > 0) { if (Math.random() < n) this.drops.push({ x: Math.random() * W, y: Math.random() * H, r: 1.5 + Math.random() * 3, life: 0, trail: 0 }); n -= 1; }
    if (this.drops.length > 160) this.drops.splice(0, this.drops.length - 160);
    g.clearRect(0, 0, W, H);
    const cx = W / 2, cy = H * 0.6;
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.life += dt;
      // at speed: up and outwards from the middle (the windscreen's flow), standing: a slow slide down
      const vx = (d.x - cx) / W * 160 * wind, vy = -(60 + d.r * 30) * wind * wind + (1 - wind) * (d.life > 1.5 ? 6 : 0);
      d.x += vx * dt; d.y += vy * dt;
      d.trail = Math.min(18, Math.hypot(vx, vy) * 0.06);
      if (d.y < -10 || d.x < -10 || d.x > W + 10 || d.y > H + 10 || d.life > 9) { this.drops.splice(i, 1); continue; }
      const a = Math.min(1, d.life * 6) * (d.life > 7 ? Math.max(0, (9 - d.life) / 2) : 1);
      // a water drop on glass (dropSprite): stretched along its run when the airflow drives it
      const ang = Math.atan2(vy, vx), lw = d.r * 2 + d.trail, lh = d.r * 2;
      g.globalAlpha = a;
      g.save(); g.translate(d.x, d.y); g.rotate(d.trail > 1 ? ang : 0);
      g.drawImage(this.sprite || (this.sprite = dropSprite()), -lw + d.r, -lh / 2, lw, lh);
      g.restore();
    }
    g.globalAlpha = 1;
  }
  hide(v) { if (this.rain) this.rain.visible = !v; }
}
