# Performance and quality presets

## Budgets (per frame, 60 fps target = 16.6 ms)
| Tier | Device | Draw calls | Triangles | Pixel ratio | Post |
|---|---|---|---|---|---|
| low | old/mid phones, iGPU on battery | < 250 | < 600 k | 0.75 | none (direct to screen, MSAA from the context) |
| medium | mid phones, laptops | < 400 | < 1.5 M | 1.0 | MSAA 2-4x HDR target, bloom from half res, grading |
| high | gaming laptops, desktops | < 700 | < 3 M | up to 2 | + shadows 2048, more clouds, full bloom |
| ultra | strong GPUs | < 1000 | < 6 M | 1.5x supersampling | + shadows 4096, max anisotropy, volumetric extras |

Check with `renderer.info.render.calls / triangles` and `renderer.info.programs.length`.

## Auto-detect
1. Before the first game: a short benchmark (8 s of a real scene, wall-clock frame times, ignore the first
   1.5 s, use mean and 90th percentile). Pick the highest tier whose 90th percentile stays under ~20 ms.
2. Hints when there is no time to benchmark: `navigator.hardwareConcurrency`, `deviceMemory`, the
   `WEBGL_debug_renderer_info` renderer string (e.g. "Mali-G52" → low, "Apple GPU" → medium/high,
   "RTX" → ultra), touch device → at most medium.
3. Dynamic resolution as a safety net: if the moving average frame time > 22 ms for 2 s, lower pixel ratio
   by 0.1 (floor 0.6); raise again slowly when < 12 ms.

## Techniques that pay off
- **InstancedMesh / InstancedBufferGeometry** for anything repeated (particles, clouds, trees, bullets).
  One draw call per material. Update only `updateRange` of the instance attributes.
- **LOD and distance culling**: hide jets beyond ~14 km (1-2 px); THREE.LOD for terrain chunks with skirts
  to hide cracks; billboards (impostors) for far objects.
- **Merge static geometry** (BufferGeometryUtils.mergeGeometries) per material.
- **Textures**: power-of-two, mipmaps, anisotropy 4-8 (max on ultra), KTX2/Basis for big sets, ≤ 2048
  on mobile. Draco or meshopt compressed glTF for large models.
- **Shaders**: compile all at load (`renderer.compile`), keep the number of distinct programs low (share
  materials, avoid per-object onBeforeCompile variants with different code; use `customProgramCacheKey`).
- **No per-frame allocations** in hot loops: reuse vectors/matrices; pool particles; avoid closures in
  update loops. GC pauses show up as 30-100 ms hitches.
- **Post chain cost**: one HDR MSAA target + a 5-level bloom mip chain at half res costs ~1-2 ms on a
  mid GPU at 1080p. Do not add passes that sample the full-res target many times on low/medium.
- **Shadows**: one directional light, a box that follows the camera (snap to texels), only near objects
  cast; `receiveShadow` only on the finest terrain LOD.
- **Transparent sorting**: group particles by material and set `renderOrder`; disable depthWrite.

## Mobile specifics
- Cap pixel ratio at 2 (3x screens are not worth it), lower on low.
- Half-float render targets need `EXT_color_buffer_half_float` on WebGL1; on WebGL2 `EXT_color_buffer_float`
  is needed for float targets, half float is core. Fall back to the direct path when unsupported.
- iOS Safari: WebGL2 since 15; watch memory (keep total textures < ~300 MB); handle `webglcontextlost`.
- Touch: requestPointerLock is unavailable; use virtual sticks.
