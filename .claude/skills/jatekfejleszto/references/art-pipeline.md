# Art pipeline: scripted models and photo matching

## Scripted Blender models
- Build models from Python (`bpy`) scripts, not by hand: shape tables (cross-sections by station),
  helper modules for rings/lofts, one build script per model, export glTF (`.glb`) with named nodes for
  moving parts (gear, flaps, canopy, nozzles) and reference empties (`ref_gear_main_R`, `ref_gun`...).
- Run headless: a Blender Python env (`bpy` wheel) or `blender -b -P build.py`. Write outputs with absolute
  paths.
- Keep game-facing numbers (gear height, hardpoints, hitboxes, flame positions) in the game's spec file and
  update them in the same change when the model moves.
- Check the model in the game, not only in Blender: lighting, tone mapping and scale differ.

## Matching a real photo (when "the shape is still not right")
Measuring against dimension tables is not enough: perspective photos hide errors. Solve the photo's camera
and overlay the model:
1. Pick 6-12 points you can see in the photo and know on the model in model coordinates (wheel centres and
   contact points, nose tip, canopy corners, wing tips, fin tips). Wheels are ideal: their real size is known.
2. Write a config:
   ```json
   {"W": 1600, "H": 1067, "cx": 800, "cy": 533, "ppm": 50, "c0": [0, 0, 1.5],
    "dists": [20, 30, 45, 70, 100],
    "pts": {"nose_wheel": [[0, 7.9, -2.3], [812, 702]], "main_L": [[-2.2, -0.8, -2.3], [1103, 690]]},
    "check": {"fin_tip": [2.3, -7.0, 3.6]}}
   ```
   (`pts`: name → [model xyz, photo pixel]; `ppm` ≈ focal px per metre of distance for the first guess.)
3. `python3 scripts/cam_solve.py cfg.json cam.json` – Levenberg-Marquardt over position, yaw, pitch, roll,
   focal; tries several start distances; rejects mirror solutions (f ≤ 0) and points behind the camera.
   Aim for rms < 5 px.
4. `blender-python scripts/cam_render_blender.py model.glb cam.json render.png 0.5`
5. `python3 scripts/cam_overlay.py photo.jpg render.png 0.5 overlay.png` – the model's edges in red on the photo.
6. Change the shape tables, rebuild, re-render, until the edges sit on the photo. Keep a before/after overlay
   for the report.

## Orthographic checks
Render top, side and front orthographic views at the same scale as published three-view drawings and
compare span, length, height, and positions of wing, canopy, intakes and tail. Fix proportion errors first,
then local shape.

## glTF in three.js
- Convert glTF +Y up / -Z forward to the game frame once at load (e.g. `rotation.x = π/2` for +Z up).
- Use `MeshStandardMaterial` for everything visible up close; set `envMap` (or `scene.environment`) to the
  PMREM sky; keep paint `envMapIntensity` low (0.25-0.35) so greys do not wash out.
- Vertex colours from older pipelines may be sRGB: convert to linear on load.
- Cache models in the service worker cache-first, code network-first; bump the cache version on each release.
