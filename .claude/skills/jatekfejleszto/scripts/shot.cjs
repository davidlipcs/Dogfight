// Drive a browser game from a JSON plan and take screenshots (Playwright, works headless with SwiftShader).
// usage: node shot.cjs plan.json
// plan: { url, viewport: [w, h], out: "/abs/dir", gpu: false, steps: [ ... ] }
// steps (one key each, plus options):
//   {waitFor: "js expression", timeout}   {click: "css selector"}   {sleep: ms}   {key: "KeyV"}
//   {eval: "js code"}   {evalFile: "/abs/file.js"}   {log: "js expression"}  (prints the value)
//   {hold: true|false}  freeze / release requestAnimationFrame;   {step: n}  run n frames while held
//   {shot: "name", clip: {x, y, width, height}}
//   {stepShots: {name, times: [s...], dt: 0.1}}  step (while held) and shoot at those times
// Page errors are printed at the end; the exit code is 1 if there were any.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

(async () => {
  const plan = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  const out = plan.out || process.cwd();
  fs.mkdirSync(out, { recursive: true });
  const args = plan.gpu ? [] : ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  const browser = await chromium.launch({ args });
  const [vw, vh] = plan.viewport || [1280, 720];
  const page = await browser.newPage({ viewport: { width: vw, height: vh } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  // frame stepping: while held, rAF callbacks queue up and run only when the test steps them
  await page.addInitScript(() => {
    window.__hold = false; const q = []; const orig = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => { if (!window.__hold) return orig(cb); q.push(cb); return 0; };
    window.__step = async (n, dtMs = 100) => {
      for (let i = 0; i < n; i++) {
        const cbs = q.splice(0);
        await new Promise((r) => setTimeout(r, dtMs));
        for (const cb of cbs) cb(performance.now());
      }
    };
  });
  await page.goto(plan.url);
  for (const s of plan.steps || []) {
    if (s.waitFor) await page.waitForFunction(s.waitFor, null, { timeout: s.timeout || 120000, polling: 250 });
    else if (s.click) await page.click(s.click);
    else if (s.sleep) await page.waitForTimeout(s.sleep);
    else if (s.key) await page.keyboard.press(s.key);
    else if (s.eval) await page.evaluate(s.eval);
    else if (s.evalFile) await page.evaluate(fs.readFileSync(s.evalFile, 'utf8'));
    else if (s.log) console.log(s.log, '=>', JSON.stringify(await page.evaluate(s.log)));
    else if ('hold' in s) await page.evaluate((h) => { window.__hold = h; }, !!s.hold);
    else if (s.step) await page.evaluate((n) => window.__step(n), s.step);
    else if (s.shot) {
      const file = path.join(out, s.shot + '.png');
      await page.screenshot({ path: file, clip: s.clip });
      console.log('shot', file);
    } else if (s.stepShots) {
      const { name, times, dt = 0.1 } = s.stepShots;
      let t = 0;
      for (const want of times) {
        const n = Math.max(0, Math.round((want - t) / dt)); t = want;
        await page.evaluate(([n, ms]) => window.__step(n, ms), [n, dt * 1000]);
        const file = path.join(out, `${name}_${want}.png`);
        await page.screenshot({ path: file, clip: s.clip });
        console.log('shot', file);
      }
    }
  }
  console.log('page errors:', errors.length);
  for (const e of errors.slice(0, 10)) console.log('  ', e);
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => { console.error('CRASH', e); process.exit(2); });
