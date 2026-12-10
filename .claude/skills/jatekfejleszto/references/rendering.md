# Rendering ladder: from "old WebGL game" to present-day

Working code lives in `assets/post.js` (post chain) and `assets/atmosphere.js` (sky, fog, reflections,
clouds). Both are the tested Dogfight Plus versions for three.js r149. This file explains the choices, the
traps that cost hours, and what changes in newer three.js.

Contents: version table · §1 colour pipeline · §2 sky reflections (PMREM) · §3 lighting · §4 post chain ·
§5 sky and fog · §6 clouds · §7 water · §8 particles and effects · §9 checking order

## Version table (check the project's three.js first: `grep -o 'REVISION="[0-9]*' three.min.js`)

| Topic | r149-r151 | r152+ | r155+ | r160+ (WebGPU era) |
|---|---|---|---|---|
| Output colour | `renderer.outputEncoding = sRGBEncoding` | `renderer.outputColorSpace = SRGBColorSpace` | same | same |
| Colour management | `ColorManagement.legacyMode = true` by default: `setHex` gives the raw value | enabled by default: `setHex` converts sRGB → linear | same | same |
| Light units | legacy (intensity ≈ ×π smaller) | legacy | physically correct by default (`useLegacyLights` false): multiply old intensities by π | same |
| Tone mappers | Linear, Reinhard, Cineon, ACES | + AgX (r160), Neutral (r162) | | prefer AgX/Neutral for less hue shift |
| Post | hand-written passes or examples/jsm EffectComposer | same | same | WebGPURenderer + TSL `PostProcessing`, `pass()`, `bloom()` nodes |

Port these modules to a newer version by: colour-space renames, removing `#include <encodings_fragment>`
(it became `colorspace_fragment` in r154), multiplying light intensities by π after r155, and re-checking the
chunk order in §1. On WebGPU, rewrite the shaders in TSL instead of patching GLSL chunks.

## §1 Colour pipeline (do this first, everything else depends on it)

- Render in **linear HDR**, tone map once, encode to sRGB once. Values above 1 are allowed and are what
  bloom feeds on (flames, sun, tracers, specular glints).
- Pick the tone mapper by look: ACES gives punchy contrast but bleaches bright saturated colours toward
  white (sunset orange turns beige) and shifts hues; AgX/Neutral keep hue better (r160+). On ACES, give the
  sunset a warmer, slightly darker grade (`GRADES.sunset` in post.js) instead of raising saturation of the
  inputs.
- Vertex colours and hand-picked hex colours from old engines are usually sRGB: convert with `pow(c, 2.2)`
  on load (or let ColorManagement do it on r152+).

**Traps found in r149 (they cost a full debugging round each):**
1. **Double tone mapping.** r149 applies the renderer's tone mapping inside materials *even when rendering
   into a render target*. With a post chain, set `renderer.toneMapping = NoToneMapping` for the scene pass
   and restore it for the final pass, or ACES runs twice (grey, flat, washed-out picture).
2. **Fog is mixed in after tone mapping.** In the built-in material shaders the order is
   `tonemapping_fragment → encodings_fragment → fog_fragment`, so on the direct path the fog colour reaches
   the screen untouched (raw display colour), while the surface under it was tone-mapped. With a post chain
   the fog colour *is* tone-mapped. Expect hazier, paler fog after switching; tune the grade, not the fog.
3. **`scene.background` colour is never tone-mapped on the direct path** (it is a clear colour), but is
   tone-mapped through a post chain. Use a sky mesh/shader as the background, not a colour.
4. **`cameraPosition` is only set for ShaderMaterial, Phong, Toon, Standard/Physical, or materials with an
   envMap.** On Lambert and Basic it stays 0: a shader patch that uses it silently computes distances from the
   world origin. Pass the camera position in your own uniform (`fogCam` in atmosphere.js).
5. **Render targets with `depthBuffer: true, stencilBuffer: false` got a 16-bit depth buffer** → stripes of
   z-fighting on large flat things (sea against coast) with far planes of 100+ km. Use `stencilBuffer: true`
   (24-bit depth + stencil), or a depth texture with `UnsignedIntType`.

## §2 Sky reflections (image-based lighting from the real sky)

- Render the sky shader (without the sun disc: the directional light already makes the highlight) with a
  small scene into `PMREMGenerator.fromScene(scene, 0, near, far)`. Use the result as `envMap` on all PBR
  materials (paint, glass, water). Re-capture when the time of day changes, not per frame.
- `fromScene` returns a **new** render target each time. To keep every material pointing at one texture,
  copy later captures into the first target with a fullscreen copy pass and dispose the new one
  (`SkyEnvironment` in atmosphere.js).
- Below the horizon the capture must see "ground" (a dark mix of land and sea), blended in softly; a hard
  edge at the horizon draws a bright line on every reflective surface.
- Typical `envMapIntensity`: paint 0.6-1.0, glass 1.0, water 1.0 (0.6 at night). If paint greys wash out
  in sunlight, darken the albedo and lower intensity; judge under the game's own lights and tone mapping.

## §3 Lighting

- Sun = DirectionalLight in the sky shader's sun direction and colour; ambient = HemisphereLight with sky
  colour on top and ground colour below. When the sky changes, both change with it.
- Shadows: one shadow box that follows the camera, its centre snapped to shadow-map texel steps (no
  shimmer). Cascades only on high/ultra.
- Light colours used for custom shaders (clouds): normalise the hex to max 1 and lerp toward white
  (`tintOf(hex, k)` in render.js) so tinted light never darkens the whole object.

## §4 Post chain (post.js)

Structure: scene → HDR target (HalfFloat, MSAA samples 2-4 on WebGL2) → bloom mip chain → final pass
(bloom add, white balance, saturation, tone map, sRGB, S-curve contrast, vignette, dither) → screen.

- Enable only when WebGL2 + `EXT_color_buffer_float` exist and the preset is not "low". The low preset keeps
  the old direct path, so it looks and runs like before.
- MSAA samples: medium 2, high/ultra 4; halve while `width × height × samples > 12e6`.
- **Bloom**: 13-tap downsample with a Karis average on the first step (kills single-pixel fireflies), tent
  upsample with scatter ~0.7, 6 levels, strength ~0.6. **Threshold so the sky never blooms**: the sky and
  fog are soft-clamped to ≤ 1, so use threshold 1.15 with knee 0.15 (starts at 1.0). A knee reaching down to
  0.6 made the bright sunset sky bloom over the mountains (haze, washed look). Lights that should glow
  (flames, sun disc, tracer cores, strobes) must output > 1 in HDR.
- **Grade per time of day** (`GRADES`): saturation 1.0-1.2, contrast as an S-curve in display space (black,
  grey, white stay put, nothing clips), vignette 0.12-0.2 with a soft start at r=0.35, dither ±0.5/255
  against banding. No grade may lift the whole picture's brightness.
- Render order inside the frame: `post.begin()` (sets the target, resizes to the drawing-buffer size,
  NoToneMapping) → warm-up `renderer.compile` if pending → scene → cockpit or overlay passes → restore tone
  mapping → `post.end()`.
- Count it: about 14 extra draw calls and 6 programs; check `renderer.info.programs.length` stays stable
  after warm-up.

## §5 Sky and fog that match (atmosphere.js)

A sky that does not match the fog shows a visible line where terrain meets sky; this is the most common
"old game" tell in flight and driving games.

- **Sky shader** on a BackSide sphere around the camera (depthTest/depthWrite off, renderOrder −10):
  horizon → zenith gradient, zenith deeper with altitude, the horizon dipping by `sqrt(2·alt/R_earth)`, a
  sun glow (`pow(dot(d, sun), 6)` plus a wide band along the horizon toward the sun), a sun disc with limb
  darkening, optional cirrus from tiled noise projected on a layer at 9 km. Soft-clamp the glow:
  `mix(min(c,1), c/max(1,maxc), 0.5)` keeps the hue instead of going white.
- Cirrus colour must follow the sky's brightness (`lit = max(hor)·1.1`), or it glows white at night.
- **Fog**: replace `fog_pars_vertex`, `fog_vertex`, `fog_pars_fragment`, `fog_fragment` in
  `THREE.ShaderChunk` before any material compiles. The fog colour is computed per pixel with the **same
  glow formula as the sky** (`atmoHorizon(dir)`), so far terrain melts into the sky exactly.
- **Height fog** (exponential haze with scale height ~3.2 km): mean density along the ray
  `exp(-b·h_cam)·(1-exp(-b·dz))/(b·dz)`; multiply the exp² fog exponent by it. Valleys stay hazy, high flight
  is clear. Also fade everything into the fog between 95 and 150 km so the edge of the world never shows.
- **Extra uniforms for every built-in material**: put plain JS objects `{x,y,z,w}` into
  `THREE.UniformsLib.fog` and into every `ShaderLib[k].uniforms` that has `fogColor`. three.js clones
  uniforms per material, but plain objects (not Vector/Color) are copied by reference, so one shared object
  updates all materials at once. Set the camera position into it every frame.

## §6 Clouds (billboards that look lit)

- Puff texture (256²): overlapping blobs plus noise, flat base, cauliflower top; **alpha = density, rgb =
  self-shadow** (density summed above each texel). `flipY = false` so row 0 is the bottom.
- Material: MeshBasicMaterial patched in `onBeforeCompile` (billboard in the vertex shader, near-camera
  fade). Lighting in the fragment: a sphere normal from the quad position, sun diffuse
  `dot(n, sunView)·0.55+0.45` × self-shadow, ambient rising with height in the cloud layer
  (`mix(0.58, 0.95, h)`), silver lining `pow(dot(viewDir, sunDir), 10)` for backlit edges.
- Check: sun side bright white, base and backlit side grey, silver edge against the sun, no hard quad edges
  when flying through (near fade by distance).
- Volumetric raymarched clouds only on ultra and only if the frame budget allows (2-4 ms on a mid GPU).

## §7 Water

- MeshStandardMaterial with the sky envMap, a tiled normal map moving slowly, roughness ~0.16 near and
  rising to 0.3 far (`smoothstep(2.5 km, 40 km)`), normals flattened with distance (`mix(1, 0.45, ...)`):
  far water becomes a smooth reflection of the sky, as it looks from the air.
- Darken the body colour (×0.4) once real sky reflections exist, or the sea turns white-blue at grazing
  angles. One normal sample is enough; a second layer added shimmer stripes at distance.
- Sun glitter comes from the directional light's specular on low roughness; it is the main thing that
  should bloom on water.

## §8 Particles and effects

The full list of effect lessons is in `lessons.md`. The rendering side:
- Fireballs and smoke: normal alpha blending, colour stops yellow-orange → dark red → grey-black smoke;
  additive only for small sparks, tracer cores and muzzle flashes. Overlapping additive layers sum to white.
- Glowing parts should reach HDR > 1 so the bloom picks them up; keep them small on screen.
- Near fade by screen size so effects never fill the view when the camera flies through them.
- After any effect change, step through it frame by frame and run `pixel_check.py` (no white-out, no
  frame-to-frame jump that reads as a flash).

## §9 Checking order (what to compare after a rendering change)

1. Same camera, before/after: sun side, away from the sun, low over terrain, high altitude, sunset, night,
   overcast, cockpit.
2. The low preset: must match the old look.
3. Explosion and gunfire step tests with `pixel_check.py`.
4. Brightness: mean luminance per scene within ±0.03 of before unless the change was meant to alter it.
5. When something differs between the post path and the direct path, A/B the same frame with
   `post.enabled = false`, then hide objects one at a time (sea, sky, clouds) to find who causes it.
