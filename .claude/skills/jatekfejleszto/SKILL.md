---
name: jatekfejleszto
description: "Build new games and upgrade existing ones to present-day (2025-2026) visual and gameplay quality, mainly browser 3D games (three.js / WebGL / WebGPU, also canvas 2D): HDR and tone mapping, PBR with sky reflections, bloom and grading, atmospheric sky, height fog, lit clouds, water, explosions, game feel, instant-fun onboarding, quality presets, screenshot checks in a real browser. Use when the user wants a game written, or a game to look or feel modern / AAA / next-gen, more professional, more spectacular, better graphics, effects, lighting, sky, water, or smoother FPS. Hungarian triggers: 'csinálj játékot', 'írj egy játékot', 'legyen szebb a grafika', 'mai játékok szintjén', 'legújabb játékok szintjére', 'profibb', 'látványosabb', 'jobb effektek', 'akadozik', 'Dogfight'. Make sure to use it for any game-building or game-graphics work, even small tweaks: it holds the user's taste rules (no full-screen flash, no blinding colours) and the screenshot checks. For Roblox use the roblox-* skills."
---

# Játékfejlesztő: present-day games in the browser

This skill turns "make it look and feel like a modern game" into concrete, checkable work. It was built from
real work on **Dogfight Plus** (a three.js air-combat game, repo `davidlipcs/Dogfight`), including every
correction the user had to make. Talk to the user in Hungarian, short and simple, result first.

## The user's taste (read before touching visuals)

These came from real corrections. Each one cost a round-trip, so treat them as requirements.

- **No full-screen flash, ever.** Explosions, hits and muzzle flashes stay local. A white or coloured frame
  over the whole screen was rejected as "tök szar". Darkening at the screen edges is fine if it is gradual.
- **No blinding colours.** Nothing may burn out to flat white: fireballs use normal blending with orange to
  dark-red stops, not additive white; bloom is subtle and only on real light sources (sun, flames, tracers).
- **Natural, not washed out.** Greys and paint must keep their tone in sunlight. If a change brightens the
  whole picture, it is wrong, even if it "looks more HDR".
- **Real things look like the real thing.** Real aircraft, cars, places: match dimensions and photos
  (see `references/art-pipeline.md`). "Close enough" shapes were sent back three times.
- **When the user lists choices, follow them exactly.** E.g. "no shockwave ring" means none at all, not a
  smaller one. If the request is open ("make it perfect"), interview first with AskUserQuestion (short options).
- **Fun for people who do not like the genre.** One-click start, forgiving controls, big readable feedback.
- **Never go live without asking.** Work on the branch; ask in its own paragraph before publishing.

## Workflow

1. **Survey what exists.** Renderer setup, color pipeline, materials, lights, sky/fog, effects, camera,
   quality settings, the render loop, the build/offline/test commands. Note the engine version: APIs differ
   (see the version table in `references/rendering.md`).
2. **Score it against the modern bar** (table below). Pick the 4-6 changes with the largest visible gain
   per hour. In a flight or driving game the sky, fog and lighting fill 70% of the screen, so they come first.
3. **Gate everything by a quality preset.** The lowest preset must look like before and run like before;
   new costs go into medium/high/ultra. Auto-pick the preset from a short benchmark or GPU hints.
4. **Implement in small, testable modules** (e.g. `post.js`, `sky.js`), one feature at a time, with a
   switch to turn each off. Keep the old path working for the low preset and for WebGL1.
5. **Look at it.** Take screenshots in a real browser for each change: same camera, before/after, several
   times of day, close and far, inside effects. Run `scripts/pixel_check.py` for white-out and flash.
   Fix what you see before telling the user it is done. See `references/verification.md`.
6. **Measure cost.** Frame time on the low and high presets; draw calls; no shader compile stalls mid-game.
7. **Finish properly.** Tests, offline build if the project has one, docs and changelog, cache-version bump
   for service workers, commit, push to the work branch. Report with a before/after image.

## The modern bar (2025-2026)

| Area | Present-day level | Where |
|---|---|---|
| Color pipeline | linear HDR rendering, filmic tone mapping (ACES / AgX / Neutral), sRGB output, exposure per scene | rendering.md §1 |
| Materials | PBR (metal/rough), image-based lighting from the actual sky (PMREM), normal maps, no flat Lambert on hero objects | rendering.md §2 |
| Lighting | sun + sky ambient that match the sky colour, soft shadows near the camera (cascades or a following box), contact darkening | rendering.md §3 |
| Post | MSAA or SMAA/FXAA, selective bloom, color grading, subtle vignette; optional SSAO, motion blur, DoF in menus | rendering.md §4 |
| Atmosphere | per-pixel sky with sun disc and glow, altitude-dependent sky, aerial perspective and height fog that match the sky exactly at the horizon | rendering.md §5 |
| Clouds | lit (sun side bright, base dark, silver lining against the sun), soft near the camera; volumetric raymarch only on ultra | rendering.md §6 |
| Water | layered moving normals, Fresnel, sun glitter, shore/depth tint, roughness rising with distance | rendering.md §7 |
| Effects | atlas-textured particles with rotation and size curves, glowing streaks, debris, smoke that lingers; budgeted counts | rendering.md §8, lessons.md |
| Game feel | camera spring and shake, speed FOV, hit-stop-free feedback (sparks, decals, sound, controller rumble), readable HUD | game-feel.md |
| Onboarding | playable within 1-2 clicks, assist options, short goals, instant restart | game-feel.md |
| Audio | layered engine, distance-attenuated explosions, doppler, UI sounds, music ducking | game-feel.md |
| Performance | 60 fps on mid phones at low, instancing, LOD, frustum/distance culling, compressed textures, no GC spikes | performance.md |

## Reference files (read when needed)

- `references/rendering.md` – the rendering ladder: colour pipeline and the three.js version traps, PMREM
  sky reflections, post chain (MSAA HDR target, mip-chain bloom, grading, vignette), per-pixel sky, height
  fog that matches the sky, lit billboard clouds, water, particles, and the checking order. Read before any
  graphics work.
- `references/game-feel.md` – camera, feedback, audio, controls, onboarding for non-gamers. Read when the ask
  is "more fun", "more professional", "my friends should like it", or controls/camera/HUD work.
- `references/performance.md` – budgets, quality presets with auto-detect, instancing, LOD, mobile. Read when
  adding anything with a per-frame cost, or when the user says it stutters.
- `references/verification.md` – Playwright + swiftshader screenshots, frame stepping, pixel checks,
  before/after sheets, what to look at. Read before declaring any visual change done.
- `references/art-pipeline.md` – scripted Blender models, matching a model to photos by solving the camera
  from known sizes, glTF export and in-game checks. Read when a model's shape is wrong or a new model is needed.
- `references/lessons.md` – the full list of past mistakes and fixes (effects, models, camera, UX). Skim it
  before a big change.

## Scripts and assets

- `scripts/shot.cjs` – drive a browser game from a JSON plan: click, wait, run code, freeze/step frames,
  screenshot. `node scripts/shot.cjs plan.json`.
- `scripts/pixel_check.py` – white-out, clipping and flash check on screenshots; exits non-zero on failure.
- `scripts/sheet.py` – labelled contact sheet or before/after strip from images.
- `scripts/cam_solve.py`, `scripts/cam_render_blender.py`, `scripts/cam_overlay.py` – solve a photo's camera
  from known model points, render the model through it, overlay its edges on the photo.
- `assets/post.js` – tested post-processing module for three.js: WebGL2 MSAA HDR target, bloom mip chain,
  colour grade per time of day, vignette, dither; falls back to the direct path on WebGL1 or the low preset.
- `assets/atmosphere.js` – per-pixel sky (glow, sun disc, cirrus), fog chunk replacement with height fog
  that matches the sky, sky reflections (PMREM capture kept in one texture), lit billboard clouds.
  Both are for three.js r149; their header says what to change for newer versions.

## Starting a new game

When the user wants a new game, settle these in one short AskUserQuestion round unless they are obvious:
genre and camera, platform (phone / PC / both), single player or with friends, art style (realistic or
stylized). Then default to: a single `index.html` + ES modules, three.js from a pinned local copy (school
networks block CDNs), no build step unless needed, an offline single-file build if the user shares it with
friends, and the quality presets from day one. Get a playable loop on screen first (move, goal, feedback,
restart), then raise the visuals with the ladder above.

## Report format

Reply in Hungarian, simple words, outcome first:

```
Kész: <one sentence: what changed for the player>.
- <change 1, in player terms>
- <change 2>
Ellenőrzés: <what was tested and the result, numbers if any>.
<before/after image sent>
<question to go live, in its own paragraph, if relevant>
```
