"""Rebuild the small orbital probe with Blender in background mode."""
from pathlib import Path
from math import pi, cos, sin
import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
parts = []

def finish(obj, color, bevel=0):
    # Vertex colors keep the whole probe in a single draw call.
    bpy.context.view_layer.objects.active = obj
    if bevel:
        mod = obj.modifiers.new("edge", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        bpy.ops.object.modifier_apply(modifier=mod.name)
    paint = obj.data.color_attributes.new(name="Color", type="BYTE_COLOR", domain="CORNER")
    rgb = tuple(int(color[i:i+2], 16) / 255 for i in (0, 2, 4))
    for corner in paint.data:
        corner.color_srgb = (*rgb, 1.)
    parts.append(obj)
    return obj

def box(loc, size, color, bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    obj = bpy.context.object
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(obj, color, bevel)

def disc(loc, r, depth, color, r2=None, rotation=(0,0,0)):
    bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=r, radius2=r if r2 is None else r2,
                                    depth=depth, location=loc, rotation=rotation)
    return finish(bpy.context.object, color)

white, gold, dark, blue, mint = "f6fbff","ffaf40","1d345a","376ed9","74fff0"
box((0,0,0), (1.85,1.55,1.85), white, .29)
box((0,0,-.42), (1.89,1.59,.51), gold, .12)
box((0,-.78,.24),(1.36,.24,.72),dark,.11)
for x in (-.31,.31):
    disc((x,-.914,.24),.105,.05,mint,rotation=(pi/2,0,0))
disc((0,0,-1), .67,.25,dark,.51)
disc((0,0,-1.22), .56,.21,gold,.45)
disc((0,0,-1.35), .4,.07,mint)
disc((0,0,1.02),.28,.4,dark)
disc((0,0,1.34),.31,.33,white,1.06)
disc((0,0,1.52),1.06,.07,gold)
disc((0,0,1.57),.97,.04,white)
disc((0,0,1.84),.06,.62,dark)
disc((0,0,2.13),.13,.16,gold)
for side in (-1,1):
    box((side*1.23,0,0),(.86,.24,.29),gold,.04)
    box((side*3.,0,0),(3.2,.19,1.59),white,.07)
    box((side*3.,-.1,0),(3.1,.06,1.47),dark)
    for j in range(5):
        for row in (-1,1):
            box((side*(1.79+.605*j),-.15,row*.36),(.552,.047,.658),
                blue if (j+row)%3 else "628cf2",.02)
    box((side*4.61,0,0),(.09,.20,1.52),gold)
bpy.ops.object.select_all(action="SELECT")
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
probe = bpy.context.object
probe.name = "Drift Observatory"
bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
target = Path(__file__).resolve().parents[2] / "public/assets/observatory.glb"
bpy.ops.export_scene.gltf(filepath=str(target),export_format="GLB",export_vertex_color="ACTIVE",
                         export_materials="NONE",export_texcoords=False,export_yup=True)
