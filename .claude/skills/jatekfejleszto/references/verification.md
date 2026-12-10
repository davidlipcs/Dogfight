# Verifying visuals in a real browser

A visual change is done only after you have looked at screenshots of it in the game, at the game's own
lights, tone mapping and camera. Compiling or "the shader has no errors" proves nothing about the look.

## Setup (headless container)
- Serve the game: `cd web && python3 -m http.server 8765` (run in the background; stop it afterwards by its id).
- Chromium + Playwright are usually preinstalled: `require('playwright')`, `chromium.launch()`.
- WebGL without a GPU: launch with `args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader']`.
  SwiftShader is slow (2-10 fps) but pixel-correct; never judge performance from it.
- Collect `pageerror` and console errors and print them; a visual test with page errors has failed.

## The harness: `scripts/shot.cjs`
Plan file (JSON):
```json
{
  "url": "http://localhost:8765/index.html",
  "viewport": [1280, 720],
  "out": "/abs/path/shots",
  "steps": [
    {"waitFor": "document.querySelector('#q-play') && getComputedStyle(document.querySelector('#q-play')).display !== 'none'", "timeout": 240000},
    {"click": "#q-play"},
    {"waitFor": "window.game && window.game.player"},
    {"sleep": 2500},
    {"eval": "window.game.view.setTimeOfDay('sunset')"},
    {"hold": true},
    {"step": 10},
    {"shot": "sunset_chase"},
    {"evalFile": "/abs/path/setup_explosion.js"},
    {"stepShots": {"name": "blast", "times": [0.1, 0.3, 0.6, 1, 2, 4], "dt": 0.1}}
  ]
}
```
- `hold` freezes `requestAnimationFrame`; `step: n` runs n frames; `stepShots` steps and shoots at the given
  game times. Freeze-and-step makes slow software rendering produce the same frames as a fast GPU and lets
  you look at an explosion at exact moments.
- Expose the game object on `window` (e.g. `window.game`) in development builds; tests need it.

## Pixel checks: `scripts/pixel_check.py`
`python3 scripts/pixel_check.py shots/*.png --white 0.02 --flash 0.25`
- `white`: share of pixels with all channels ≥ 245 allowed (sky/sun excluded with `--ignore-top 0.0`
  if needed). Explosions that burn out to white fail here.
- `flash`: maximum allowed jump of mean luminance between consecutive frames (sorted by name). A full-screen
  flash fails here.
- Also prints mean luminance and the share of clipped channels per image; compare before/after: a big rise in
  mean luminance or clipping means the picture got washed out (user rule).

## What to look at (checklist)
- Same camera before/after, at least: chase view in the air, cockpit view, low over terrain, over water,
  looking towards the sun, away from the sun, each time of day (day, sunset, overcast, night).
- Horizon: no visible seam between sky, fog, sea and terrain; no sea-plane edge.
- Bright sources: sun, afterburner, tracers bloom a little; sunlit white paint and clouds do not.
- Effects at 0.1-8 s after a blast, from 200 m and from inside the smoke: no white frames, no screen fill.
- Low preset: looks and runs like before.
- No page errors; shader compile at load only (`renderer.info.programs.length` stable during play).

## Before/after sheets: `scripts/sheet.py`
`python3 scripts/sheet.py out.png --cols 2 --label "Előtte" a.png --label "Utána" b.png`
Send the sheet to the user with SendUserFile; captions in Hungarian.

## Performance numbers
Use a real GPU when possible (the game's own benchmark). In the container only compare relative cost:
`renderer.info.render.calls`, triangles, and frame time of the same scene with a feature on/off.
