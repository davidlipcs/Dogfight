"""Render a GLB through a solved pinhole camera (cam json from cam_solve.py), transparent background, k x resolution.
usage: blender-python cam_render_blender.py in.glb cam.json /abs/out.png k   (absolute output path)"""
import sys, json, math, bpy, mathutils
src, cj, out, k = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4])
c = json.load(open(cj))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 12
try: sc.cycles.use_denoising = True
except Exception: pass
W, H = int(c["W"] * k), int(c["H"] * k)
sc.render.resolution_x, sc.render.resolution_y = W, H
sc.render.film_transparent = True
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (0.7, 0.75, 0.8, 1)
sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 3.0
so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so); so.rotation_euler = (math.radians(35), math.radians(10), math.radians(30))
cam = bpy.data.cameras.new('cam'); cam.sensor_fit = 'HORIZONTAL'; cam.sensor_width = 36.0
cam.lens = c["f"] / c["W"] * 36.0; cam.clip_end = 2000
cam.shift_x = (c["cx"] - c["W"] / 2) / c["W"] * -1.0; cam.shift_y = (c["cy"] - c["H"] / 2) / c["W"]
co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
R, U, F = (mathutils.Vector(c[n]) for n in ("R", "U", "F"))
m = mathutils.Matrix((R, U, -F)).transposed()
co.matrix_world = mathutils.Matrix.Translation(c["C"]) @ m.to_4x4()
sc.render.filepath = out
bpy.ops.render.render(write_still=True)
print("done", out)
