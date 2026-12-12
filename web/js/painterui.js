// The paint editor screen (paint.js): the controls on the right, the chosen jet on the left turning slowly in
// the light (drag to turn it).  The picture is drawn by the game's own renderer into a corner of its canvas and
// copied into the editor's canvas right away (same shaders, same tone curve as in the air); the editor's
// backdrop is opaque, so that corner is never seen.
import { THREE } from './util.js';
import { PAINT_PATTERNS, PAINT_FINISH, EMBLEMS, DEFAULT_PAINT, cleanPaint, loadPaint, savePaint, paintSkin } from './paint.js';
import { AIRCRAFT, TRAINERS } from './specs.js';

const $ = (id) => document.getElementById(id);
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
const num = (s) => parseInt(s.slice(1), 16);
// paint colours of real air forces (a quick start; any colour can be picked)
const SWATCHES = [[0x8d959c, 'Szellemszürke'], [0x5d6670, 'Sötétszürke'], [0x9aa9b6, 'Világos kékesszürke'], [0x5b6340, 'Olívzöld'],
  [0x6f7a52, 'Erdőzöld'], [0xc2a878, 'Sivatagi homok'], [0x3a4a66, 'Tengerészkék'], [0x2b2d31, 'Éjfekete'], [0xe6e8ea, 'Sarkvidéki fehér'], [0xa8323a, 'Bemutató piros']];

export class PainterUI {
  constructor(onClose) {
    this.onClose = onClose;
    $('pt-save').addEventListener('click', () => this.close(true));
    $('pt-cancel').addEventListener('click', () => this.close(false));
    $('pt-reset').addEventListener('click', () => { this.p = { ...DEFAULT_PAINT, on: true }; this.form(); this.changed(); });
    $('painter').addEventListener('keydown', (e) => { if (e.key === 'Escape') this.close(false); });
    const cv = $('pt-canvas');
    let drag = null;
    cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, yaw: this.yaw, pitch: this.pitch, y: e.clientY }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => {
      if (!drag) return;
      this.yaw = drag.yaw + (e.clientX - drag.x) * 0.01; this.pitch = Math.max(-0.6, Math.min(0.9, drag.pitch + (e.clientY - drag.y) * 0.006)); this.idle = 0;
    });
    cv.addEventListener('pointerup', () => { drag = null; });
  }
  open(jet) {
    this.jet = AIRCRAFT[jet] || TRAINERS[jet] ? jet : 'f16';
    this.p = loadPaint();
    this.yaw = -0.95; this.pitch = 0.2; this.idle = 0;          // from the front left, a little above
    if (!this.p.on) this.p.on = true;                   // opening the editor means: I want my own paint
    this.saved = JSON.stringify(loadPaint());
    $('pt-jet').textContent = `előnézet: ${(AIRCRAFT[this.jet] || TRAINERS[this.jet]).name} – a festés minden gépedre kerül`;
    $('pt-msg').textContent = '';
    $('hangar').hidden = true; $('painter').hidden = false;
    this.form();
    this.changed();
    // the picture as sharp as the screen (at most 2 device pixels per CSS pixel), in the shape of the box
    const cv = $('pt-canvas'), k = Math.min(window.devicePixelRatio || 1, 2), cw = Math.max(280, cv.clientWidth || 560);
    cv.width = Math.round(cw * k); cv.height = Math.round(cw * k * 340 / 560);
    this.running = true;
    const loop = () => { if (!this.running) return; this.draw(); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    $('painter').scrollTop = 0;
    setTimeout(() => $('pt-save').focus({ preventScroll: true }), 30);      // (a phone keeps the picture in view)
  }
  close(save) {
    if (save) savePaint(this.p);
    this.running = false;
    this.dropModel();
    $('painter').hidden = true; $('hangar').hidden = false;
    if (this.onClose) this.onClose(save);
  }
  // ---- the controls
  form() {
    const p = this.p, f = $('pt-form');
    const sel = (id, list, v) => `<select id="${id}">${list.map(([k, t]) => `<option value="${k}"${k === v ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
    const seg = (name, list, v) => `<div class="seg">${list.map(([k, t]) => `<input type="radio" name="${name}" id="${name}-${k}" value="${k}"${k === v ? ' checked' : ''}><label for="${name}-${k}">${t}</label>`).join('')}</div>`;
    f.innerHTML = `
      <label class="pt-on"><input type="checkbox" id="pt-on"${p.on ? ' checked' : ''}> Saját festés használata <span class="hint">(kikapcsolva a hangárban választott festés látszik)</span></label>
      <div class="pt-row"><span class="label">Alapszín</span><input type="color" id="pt-base" value="${hex(p.base)}">
        <div class="pt-sw">${SWATCHES.map(([c, t]) => `<button type="button" class="sw${c === p.base ? ' on' : ''}" data-c="${c}" title="${t}" style="background:${hex(c)}"></button>`).join('')}</div></div>
      <div class="pt-row"><span class="label">Minta</span>${sel('pt-pattern', PAINT_PATTERNS, p.pattern)}
        <input type="color" id="pt-pc" value="${hex(p.pc)}" title="a minta színe"><input type="color" id="pt-pc2" value="${hex(p.pc2)}" title="második szín (csíkoknál)"></div>
      <div class="pt-row"><span class="label">Felület</span>${seg('pt-finish', PAINT_FINISH, p.finish)}</div>
      <div class="pt-row"><span class="label">Orrszám</span><input type="text" id="pt-num" inputmode="numeric" maxlength="3" placeholder="pl. 27" value="${p.num}">
        <span class="label">Betűk</span><input type="text" id="pt-code" maxlength="2" placeholder="pl. HU" value="${p.code}"></div>
      <div class="pt-row"><span class="label">Embléma</span>${sel('pt-emblem', EMBLEMS, p.emblem)}
        <span class="label">Matrica</span><input type="color" id="pt-dc" value="${hex(p.dc)}" title="a szám, a betűk és az embléma színe"></div>
      <p class="hint">A szám az orr két oldalára, az embléma és a betűk a függőleges vezérsíkra kerülnek. A barátaid a szobában ugyanígy látják a gépedet.</p>`;
    const on = (id, ev, fn) => $(id).addEventListener(ev, fn);
    on('pt-on', 'change', (e) => { p.on = e.target.checked; this.changed(); });
    on('pt-base', 'input', (e) => { p.base = num(e.target.value); this.marks(); this.changed(); });
    for (const b of f.querySelectorAll('.sw')) b.addEventListener('click', () => { p.base = Number(b.dataset.c); $('pt-base').value = hex(p.base); this.marks(); this.changed(); });
    on('pt-pattern', 'change', (e) => { p.pattern = e.target.value; this.changed(); });
    on('pt-pc', 'input', (e) => { p.pc = num(e.target.value); this.changed(); });
    on('pt-pc2', 'input', (e) => { p.pc2 = num(e.target.value); this.changed(); });
    for (const el of f.querySelectorAll('input[name=pt-finish]')) el.addEventListener('change', () => { p.finish = el.value; this.changed(); });
    on('pt-num', 'input', (e) => { e.target.value = e.target.value.replace(/[^0-9]/g, '').slice(0, 3); p.num = e.target.value; this.changed(); });
    on('pt-code', 'input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 2); p.code = e.target.value; this.changed(); });
    on('pt-emblem', 'change', (e) => { p.emblem = e.target.value; this.changed(); });
    on('pt-dc', 'input', (e) => { p.dc = num(e.target.value); this.changed(); });
    for (const el of f.querySelectorAll('input, select, button')) el.addEventListener('keydown', (e) => e.stopPropagation());
  }
  marks() { for (const b of $('pt-form').querySelectorAll('.sw')) b.classList.toggle('on', Number(b.dataset.c) === this.p.base); }
  // ---- the preview: rebuilt a moment after the last change (repainting the textures takes a little while)
  changed() {
    Object.assign(this.p, cleanPaint(this.p));            // in place: the form's handlers hold this object
    clearTimeout(this.rebuildT);
    this.rebuildT = setTimeout(() => this.rebuild(), 160);
  }
  rebuild() {
    const g = window.game;
    if (!g) { $('pt-msg').textContent = 'A 3D előnézet a játék betöltése után látszik.'; return; }
    const models = g.view.models, skin = paintSkin(this.p) || g.hangar.skin;
    const old = this.model;
    if (!this.scene) {
      const s = this.scene = new THREE.Scene();
      s.background = new THREE.Color(0x1b232b);
      // a hangar door's light: softer than the midday sun outside, so the colour reads as picked
      const hemi = new THREE.HemisphereLight(0xc9d6e6, 0x3a3c36, 0.8); hemi.position.set(0, 0, 1); s.add(hemi);
      const sun = new THREE.DirectionalLight(0xfff2e0, 1.35); sun.position.set(-6, 10, 12); s.add(sun);
      // the floor: dark, a soft shadow under the jet, fading into the backdrop at its edge (a canvas, sRGB)
      const fc = document.createElement('canvas'); fc.width = fc.height = 256;
      const fx = fc.getContext('2d'), gr = fx.createRadialGradient(128, 128, 0, 128, 128, 128);
      gr.addColorStop(0, 'rgba(10,12,14,1)'); gr.addColorStop(0.22, 'rgba(26,31,36,1)'); gr.addColorStop(0.6, 'rgba(34,40,46,0.9)'); gr.addColorStop(1, 'rgba(34,40,46,0)');
      fx.fillStyle = gr; fx.fillRect(0, 0, 256, 256);
      const ft = new THREE.CanvasTexture(fc); ft.encoding = THREE.sRGBEncoding;
      const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 48), new THREE.MeshStandardMaterial({ map: ft, roughness: 0.95, transparent: true, depthWrite: false }));
      this.floor = floor; s.add(floor);
      this.cam = new THREE.PerspectiveCamera(32, 560 / 340, 0.5, 400); this.cam.up.set(0, 0, 1);
    }
    try {
      const root = models.aircraft(this.jet, skin);
      const box = new THREE.Box3().setFromObject(root);
      this.size = Math.max(box.max.x - box.min.x, box.max.y - box.min.y);
      this.centre = box.getCenter(new THREE.Vector3());
      this.floor.position.set(this.centre.x, this.centre.y, box.min.z - 0.02);
      this.scene.add(root);
      this.model = root; this.skinId = skin && skin.id;
    } catch (e) { console.error(e); $('pt-msg').textContent = 'Az előnézet nem sikerült: ' + e.message; }
    if (old) { this.scene.remove(old); this.trim(); }
  }
  // the paints tried here and given up (each is a set of large canvases); the saved one stays for the next take-off
  trim() {
    const g = window.game;
    if (g) g.view.models.trim([g.view.scene, this.scene], [(paintSkin(loadPaint()) || {}).id]);
  }
  dropModel() {
    if (this.model && this.scene) this.scene.remove(this.model);
    this.model = null; this.skinId = null;
    this.trim();
  }
  draw() {
    const g = window.game, cv = $('pt-canvas');
    if (!g || !this.model || $('painter').hidden) return;
    const r = g.renderer, gl = r.domElement;
    this.idle += 1 / 60;
    if (this.idle > 2.5) this.yaw += 0.004;                // turns slowly by itself until it is dragged
    const d = this.size * 1.55, c = this.centre;
    this.cam.position.set(c.x + Math.sin(this.yaw) * Math.cos(this.pitch) * d, c.y + Math.cos(this.yaw) * Math.cos(this.pitch) * d, c.z + Math.sin(this.pitch) * d);
    this.cam.lookAt(c);
    const pr = r.getPixelRatio(), size = r.getSize(new THREE.Vector2());
    const sc = Math.min(1, gl.width / cv.width, gl.height / cv.height), w = Math.floor(cv.width * sc), h = Math.floor(cv.height * sc);
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    const ac = r.autoClear;
    r.setRenderTarget(null); r.autoClear = true; r.setScissorTest(true);
    r.setViewport(0, 0, w / pr, h / pr); r.setScissor(0, 0, w / pr, h / pr);
    r.render(this.scene, this.cam);
    r.autoClear = ac;
    const ctx = cv.getContext('2d');
    ctx.drawImage(gl, 0, gl.height - h, w, h, 0, 0, cv.width, cv.height);
    r.setScissorTest(false); r.setViewport(0, 0, size.x, size.y);
  }
}
