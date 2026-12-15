# Lessons from Dogfight Plus (mistakes that cost a round-trip)

Each item: what went wrong → what fixed it → why it matters in general.

## Effects and explosions
- **Full-screen white flash on explosions** → removed entirely; the flash is a local light and a small
  star sprite. *A screen-wide flash reads as a bug and hurts the eyes; the user called it "tök szar".*
- **Fireball burned out to flat white** → normal (alpha) blending, colour stops from yellow-orange to
  dark red to smoke, alpha capped; additive only for small sparks and tracer cores. *Additive layers add
  up to white wherever particles overlap, and overlap is guaranteed in the dense centre.*
- **Shockwave ring** was explicitly not wanted → no ring at all. *Follow the user's list literally.*
- **Streak quads vanished from some angles** → `side: DoubleSide` on camera-facing streak quads.
  *Their winding flips with the view direction.*
- **Smoke trail looked like beads** → puff size tied to the spacing between puffs (spawn by distance
  travelled, not per frame). *Per-frame spawning leaves gaps at high speed and clumps at low speed.*
- **Effects filled the screen when the camera flew through them** → fade particles by their size on
  screen (near fade); additive ones fade out completely when they would cover the view.
- **Explosion "pieces" flew apart like confetti** → break the real model into 7-9 large chunks by part
  groups (wing, tail, nose...) plus small burning shards; pilot always ejects with a parachute.
- **Hit feedback**: panels tearing off + metal clang + sparks reads better than any screen effect.

## Models and shapes
- **See-through intakes and nozzles** → close the ducts with dark inner walls and a fan face.
- **Floating tail surfaces** (fins hovering above the fuselage) → extend roots into the body, then check
  the roots do not poke through nozzles. *Check from below and behind, not only the side.*
- **Greys washed out in game light** → darker linear albedo, lower envMapIntensity on paint, check under
  the game's own lights and tone mapping, not in Blender's viewer.
- **Wrong proportions on real aircraft** (sent back three times) → measure against published dimensions
  from top/side/front orthographic renders; then solve the camera of a real photo from parts of known size
  (wheels) and overlay the model's edges on the photo. Fix until the edges sit on the photo.
- **Wheels floating or sunk** after changing gear length → the game places the model by
  `gearHeight + wheel offset`; update the spec and check lowest-wheel height = 0.00-0.01 m in game.

## Rendering pipeline
- Panda3D-era vertex colours were sRGB values fed into a linear pipeline → convert with pow 2.2 on load.
- Shader compile stalls when an effect first appeared mid-fight → compile everything once at start
  (`renderer.compile` with every object made visible temporarily).
- Shadow shimmer when the camera moves → snap the shadow box centre to shadow-map texel steps.
- **Grey, washed-out picture after adding post-processing** → three.js r149 tone-maps inside render targets
  too; ACES ran twice. Scene pass with `NoToneMapping`, final pass with ACES.
- **Height fog did nothing** → the patch used `cameraPosition`, which r149 leaves at 0 on Lambert/Basic
  materials. Own camera uniform, shared by reference across all materials.
- **Stripes on the sea near the coast** → the HDR render target had a 16-bit depth buffer; `stencilBuffer:
  true` gives 24-bit depth.
- **Sea too white** once it reflected the real sky → body colour ×0.42, one normal sample, roughness rising
  with distance.
- **Sunset bleached to beige with post on** → not the bloom: r149 mixes fog in after tone mapping, so the
  old direct path showed the fog colour raw (saturated orange); through the post chain it is tone-mapped
  and ACES bleaches it. Fixed with a warmer, slightly darker sunset grade. Found by A/B of the same frame
  (`post.enabled = false`) and hiding objects one by one.
- **Bloom haze over the horizon** → the soft knee reached down to 0.6, so the bright sky fed the bloom.
  Threshold 1.15, knee 0.15: only lights above the sky's brightness glow.
- **Night cirrus glowed white** → cirrus colour scaled by the sky's brightness.

## Game design / UX
- Friends who do not like flight games bounced off → a start screen with two big buttons (instant fight,
  play with friends), 8 jets one click away, assists on by default (ground avoidance, auto throttle, auto
  lock, auto weapon choice, infinite fuel, auto respawn), enemies within 6.5 km after 4 s, big kill banner
  with streaks.
- Old start buttons got hidden by the new screen and broke the test scripts → keep test entry points
  (`#q-play`) stable, or update the scripts in the same change.

- A mission's last kill is drained from the event queue after the frame in which the fight was already judged over:
  the result must be updated by late kill events (Mission.onEvent), or the last kill / the rival's defeat is lost.
- Opening a screen from code (tests) can leave the quick-start screen over the flight: every full-screen panel hides
  the others it can sit on.

## Process
- Ask before going live (main / GitHub Pages) every time, in its own paragraph.
- Do not stop at "it compiles": look at screenshots, step frames through an explosion, compare before/after.
- Use absolute output paths for headless renders (Blender `render.filepath` ignored relative paths).
- `pytest` at the repo root also collected unrelated folders; run the project's test folder explicitly.
