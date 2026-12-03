import bpy
import json
import os
import sys

args = sys.argv[sys.argv.index('--') + 1:]
out = os.path.abspath(args[0])
body = bpy.data.objects.get('蓝吊')
if body and body.type == 'MESH':
    for polygon in body.data.polygons:
        polygon.use_smooth = False

for obj in bpy.context.selected_objects:
    obj.select_set(False)
for obj in bpy.context.scene.objects:
    if obj.type in {'MESH', 'ARMATURE'}:
        obj.select_set(True)

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, 'blue_tang.blend'))
glb = os.path.join(out, 'blue_tang.glb')
bpy.ops.export_scene.gltf(
    filepath=glb,
    export_format='GLB',
    use_selection=True,
    export_yup=True,
    export_apply=False,
    export_skins=True,
    export_animations=False,
    export_lights=False,
    export_cameras=False,
    export_draco_mesh_compression_enable=True,
)
mesh = bpy.data.objects.get('蓝吊')
report = {
    'objects': [obj.name for obj in bpy.context.scene.objects if obj.type in {'MESH', 'ARMATURE'}],
    'materials': [mat.name for mat in bpy.data.materials if mat.name.startswith('蓝吊')],
    'triangles': sum(len(poly.vertices) - 2 for poly in mesh.data.polygons) if mesh else 0,
    'bones': [bone.name for bone in bpy.data.armatures[0].bones] if bpy.data.armatures else [],
    'glb_bytes': os.path.getsize(glb),
}
print('REPORT ' + json.dumps(report, ensure_ascii=False))
