// From Dogfight Plus (three.js r149, tested). Copy into a project and adapt:
//  - the import: this file expects THREE from ./util.js; use `import * as THREE from "three"` or your own path
//  - newer three.js: outputEncoding -> outputColorSpace (r152), encodings_fragment -> colorspace_fragment (r154)
//  - see references/rendering.md (section 4 and the version table) for why each choice was made

// Post-processing: the scene is drawn into a linear HDR picture (half float, multisampled) and finished in one
// pass to the screen: bloom on the real light sources only (sun, flames, tracers: everything brighter than the
// sunlit paint and clouds), a gentle colour grade per time of day, the same filmic tone curve as before (ACES),
// a slight vignette and a little dither against banding in the sky.  No full-screen flashes: the effects only
// add light where something is bright.
// Needs WebGL2 with float colour buffers; otherwise (and on the 'low' quality) the game draws straight to the
// screen as before.
import { THREE } from './util.js';

const VS = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';

// first step down (scene -> half size): 13 taps, Karis-weighted against single hot pixels, then the threshold
// with a soft knee
const DOWN_FS = `
uniform sampler2D src; uniform vec2 texel; uniform vec4 pre;   // threshold, knee, 1 = first step, 0
varying vec2 vUv;
vec3 s(vec2 o) { return texture2D(src, vUv + o * texel).rgb; }
float w(vec3 c) { return 1.0 / (1.0 + max(c.r, max(c.g, c.b))); }
void main() {
  vec3 a = s(vec2(-2.0, 2.0)), b = s(vec2(0.0, 2.0)), c = s(vec2(2.0, 2.0));
  vec3 d = s(vec2(-2.0, 0.0)), e = s(vec2(0.0, 0.0)), f = s(vec2(2.0, 0.0));
  vec3 g = s(vec2(-2.0, -2.0)), h = s(vec2(0.0, -2.0)), i = s(vec2(2.0, -2.0));
  vec3 j = s(vec2(-1.0, 1.0)), k = s(vec2(1.0, 1.0)), l = s(vec2(-1.0, -1.0)), m = s(vec2(1.0, -1.0));
  vec3 col;
  if (pre.z > 0.5) {
    vec3 g0 = (j + k + l + m) * 0.25, g1 = (a + b + d + e) * 0.25, g2 = (b + c + e + f) * 0.25, g3 = (d + e + g + h) * 0.25, g4 = (e + f + h + i) * 0.25;
    float w0 = w(g0) * 0.5, w1 = w(g1) * 0.125, w2 = w(g2) * 0.125, w3 = w(g3) * 0.125, w4 = w(g4) * 0.125;
    col = (g0 * w0 + g1 * w1 + g2 * w2 + g3 * w3 + g4 * w4) / (w0 + w1 + w2 + w3 + w4);
    float br = max(col.r, max(col.g, col.b));
    float soft = clamp(br - pre.x + pre.y, 0.0, 2.0 * pre.y);
    soft = soft * soft / (4.0 * pre.y + 1e-4);
    col *= max(soft, br - pre.x) / max(br, 1e-4);
  } else {
    col = e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;
  }
  gl_FragColor = vec4(col, 1.0);
}`;
// step up: a 3x3 tent from the smaller level, mixed with this level
const UP_FS = `
uniform sampler2D src; uniform sampler2D cur; uniform vec2 texel; uniform float scatter;
varying vec2 vUv;
void main() {
  vec3 t = texture2D(src, vUv + vec2(-1.0, 1.0) * texel).rgb + texture2D(src, vUv + vec2(1.0, 1.0) * texel).rgb
    + texture2D(src, vUv + vec2(-1.0, -1.0) * texel).rgb + texture2D(src, vUv + vec2(1.0, -1.0) * texel).rgb
    + 2.0 * (texture2D(src, vUv + vec2(0.0, 1.0) * texel).rgb + texture2D(src, vUv + vec2(0.0, -1.0) * texel).rgb
    + texture2D(src, vUv + vec2(-1.0, 0.0) * texel).rgb + texture2D(src, vUv + vec2(1.0, 0.0) * texel).rgb)
    + 4.0 * texture2D(src, vUv).rgb;
  gl_FragColor = vec4(mix(texture2D(cur, vUv).rgb, t / 16.0, scatter), 1.0);
}`;
const FINAL_FS = `
#include <common>
uniform sampler2D scene; uniform sampler2D bloom;
uniform vec4 grade;       // saturation, S-curve contrast (display space), bloom strength, vignette
uniform vec3 tint;        // white balance (multiplies the linear colour)
uniform vec2 res;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(scene, vUv).rgb;
  c += texture2D(bloom, vUv).rgb * grade.z;
  c *= tint;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = max(mix(vec3(l), c, grade.x), 0.0);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <encodings_fragment>
  // contrast as a gentle S-curve on the final picture: black, mid-grey and white stay where they are, so
  // nothing is pushed to white
  vec3 o = clamp(gl_FragColor.rgb, 0.0, 1.0);
  gl_FragColor.rgb = mix(o, o * o * (3.0 - 2.0 * o), grade.y);
  vec2 q = (vUv - 0.5) * vec2(res.x / res.y, 1.0);
  gl_FragColor.rgb *= 1.0 - grade.w * smoothstep(0.35, 1.25, length(q));
  gl_FragColor.rgb += (rand(gl_FragCoord.xy) - 0.5) / 255.0;
}`;

// the colour grade per time of day: saturation, contrast, white balance, vignette
export const GRADES = {
  day: { sat: 1.07, con: 0.14, tint: [1.0, 1.0, 1.0], vig: 0.14 },
  sunset: { sat: 1.18, con: 0.16, tint: [0.95, 0.84, 0.72], vig: 0.18 },   // golden: the tone curve would bleach the bright orange
  overcast: { sat: 1.0, con: 0.16, tint: [0.99, 1.0, 1.02], vig: 0.12 },
  night: { sat: 0.94, con: 0.1, tint: [0.97, 0.99, 1.04], vig: 0.2 },
};

export class Post {
  constructor(renderer) {
    this.r = renderer;
    const caps = renderer.capabilities, ext = renderer.extensions;
    this.supported = caps.isWebGL2 && ext.has('EXT_color_buffer_float');
    this.enabled = false; this.samples = 0; this.levels = [];
    this.size = new THREE.Vector2();
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)));
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(this.quad);
    const mat = (fs, uniforms) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false });
    this.down = mat(DOWN_FS, { src: { value: null }, texel: { value: new THREE.Vector2() }, pre: { value: new THREE.Vector4(1.15, 0.15, 0, 0) } });
    this.up = mat(UP_FS, { src: { value: null }, cur: { value: null }, texel: { value: new THREE.Vector2() }, scatter: { value: 0.72 } });
    this.final = mat(FINAL_FS, { scene: { value: null }, bloom: { value: null }, grade: { value: new THREE.Vector4(1.07, 0.14, 0.6, 0.14) },
      tint: { value: new THREE.Vector3(1, 1, 1) }, res: { value: new THREE.Vector2(1, 1) } });
    // bloom: only what is brighter than sunlit white paint (~1.0 in the linear picture) glows: the sun, the
    // afterburners, tracers, strobes, glints on the sea and the canopy
    this.bloomStrength = 0.6;
  }
  setQuality(q) {
    this.quality = q;
    this.enabled = this.supported && q !== 'low';
    this.wantSamples = { medium: 2, high: 4, ultra: 4 }[q] || 0;
    this.size.set(0, 0);                        // re-create the targets on the next frame
    if (!this.enabled) this.dispose();
  }
  setGrade(name) {
    const g = GRADES[name] || GRADES.day, u = this.final.uniforms;
    u.grade.value.x = g.sat; u.grade.value.y = g.con; u.grade.value.w = g.vig;
    u.tint.value.set(...g.tint);
  }
  dispose() {
    if (this.hdr) { this.hdr.dispose(); this.hdr = null; }
    for (const l of this.levels) { l.down.dispose(); l.up.dispose(); }
    this.levels = [];
  }
  resize(w, h) {
    this.dispose();
    this.size.set(w, h);
    // the multisampled HDR picture: fewer samples on big screens (memory and bandwidth)
    let s = this.wantSamples;
    while (s > 1 && w * h * s > 12e6) s >>= 1;
    this.samples = s > 1 ? s : 0;
    // (a stencil buffer too: without one three.js r149 gives a render target only 16-bit depth, and over 160 km
    // of view the sea and the coast fight in stripes; with it the depth is 24-bit like the screen's)
    this.hdr = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.samples, depthBuffer: true, stencilBuffer: true });
    this.hdr.texture.generateMipmaps = false;
    const opt = { type: THREE.HalfFloatType, depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    let lw = w, lh = h;
    for (let i = 0; i < 6; i++) {
      lw = Math.max(1, Math.floor(lw / 2)); lh = Math.max(1, Math.floor(lh / 2));
      this.levels.push({ w: lw, h: lh, down: new THREE.WebGLRenderTarget(lw, lh, opt), up: new THREE.WebGLRenderTarget(lw, lh, opt) });
      if (Math.min(lw, lh) < 12) break;
    }
    this.final.uniforms.res.value.set(w, h);
  }
  // the scene goes into the HDR picture from here on (both passes of the cockpit view)
  begin() {
    if (!this.enabled) return false;
    const v = this.r.getDrawingBufferSize(TMP);
    if (v.x !== this.size.x || v.y !== this.size.y || !this.hdr) this.resize(v.x, v.y);
    this.r.setRenderTarget(this.hdr);
    return true;
  }
  pass(material, target) {
    this.quad.material = material;
    this.r.setRenderTarget(target);
    this.r.render(this.scene, this.cam);
  }
  end() {
    const L = this.levels, d = this.down.uniforms, u = this.up.uniforms;
    // down the chain
    let src = this.hdr.texture, sw = this.size.x, sh = this.size.y;
    for (let i = 0; i < L.length; i++) {
      d.src.value = src; d.texel.value.set(1 / sw, 1 / sh); d.pre.value.z = i === 0 ? 1 : 0;
      this.pass(this.down, L[i].down);
      src = L[i].down.texture; sw = L[i].w; sh = L[i].h;
    }
    // and up again
    let low = L[L.length - 1].down;
    for (let i = L.length - 2; i >= 0; i--) {
      u.src.value = low.texture; u.cur.value = L[i].down.texture; u.texel.value.set(1 / L[i + 1].w, 1 / L[i + 1].h);
      this.pass(this.up, L[i].up);
      low = L[i].up;
    }
    const f = this.final.uniforms;
    f.scene.value = this.hdr.texture; f.bloom.value = low.texture; f.grade.value.z = this.bloomStrength;
    this.pass(this.final, null);
  }
}
const TMP = new THREE.Vector2();
