"""Apply the original illustrated UV texture and rebuild cartoon eyes.

Run against blender/out/blue_tang.blend. The source model is not overwritten:
an illustrated .blend and a separate Draco GLB are written instead.
"""
import bpy
import bmesh
import json
import math
import os
import sys
from mathutils import Matrix, Vector

args = sys.argv[sys.argv.index('--') + 1:]
root = os.path.abspath(args[0])
texture_path = os.path.join(root, 'public', 'textures', 'blue_tang_illustrated.png')
blend_out = os.path.join(root, 'blender', 'out', 'blue_tang_illustrated.blend')
glb_out = os.path.join(root, 'public', 'models', 'blue_tang_illustrated.glb')
preview_dir = os.path.join(root, 'blender', 'out')


def srgb_to_lin(hex_color):
    channels = [int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(((value + 0.055) / 1.055) ** 2.4 if value > 0.04045 else value / 12.92 for value in channels)


def solid_material(name, color, roughness=0.65, emission=0):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    shader = material.node_tree.nodes.get('Principled BSDF')
    rgb = srgb_to_lin(color)
    shader.inputs['Base Color'].default_value = (*rgb, 1)
    shader.inputs['Roughness'].default_value = roughness
    if 'Specular IOR Level' in shader.inputs:
        shader.inputs['Specular IOR Level'].default_value = 0.15
    if emission and 'Emission Color' in shader.inputs:
        shader.inputs['Emission Color'].default_value = (*rgb, 1)
        shader.inputs['Emission Strength'].default_value = emission
    material.diffuse_color = (*rgb, 1)
    return material


body = bpy.data.objects.get('蓝吊')
if body is None or body.type != 'MESH':
    raise RuntimeError('找不到蓝吊鱼体')

# Side-projection UVs: tail u=0, head u=1, belly v=0, back v=1.
# The source mesh uses Blender local (x width, -y forward, z up).
longitudes = [-vertex.co.y for vertex in body.data.vertices]
heights = [vertex.co.z for vertex in body.data.vertices]
u_min, u_max = min(longitudes), max(longitudes)
v_min, v_max = min(heights), max(heights)
uv = body.data.uv_layers.get('CartoonUV') or body.data.uv_layers.new(name='CartoonUV')
body.data.uv_layers.active = uv
for polygon in body.data.polygons:
    for loop_index in polygon.loop_indices:
        co = body.data.vertices[body.data.loops[loop_index].vertex_index].co
        uv.data[loop_index].uv = ((-co.y - u_min) / (u_max - u_min), (co.z - v_min) / (v_max - v_min))
    polygon.use_smooth = False
    polygon.material_index = 0

image = bpy.data.images.load(texture_path, check_existing=True)
image.name = '蓝吊 · 原创卡通插画贴图'
image.colorspace_settings.name = 'sRGB'
image.pack()
body_material = bpy.data.materials.new('蓝吊 · 参考插画 · UV贴图')
body_material.use_nodes = True
nodes = body_material.node_tree.nodes
nodes.clear()
output = nodes.new('ShaderNodeOutputMaterial')
shader = nodes.new('ShaderNodeBsdfPrincipled')
texture = nodes.new('ShaderNodeTexImage')
texture.image = image
texture.interpolation = 'Linear'
shader.inputs['Roughness'].default_value = 0.78
if 'Specular IOR Level' in shader.inputs:
    shader.inputs['Specular IOR Level'].default_value = 0.05
body_material.node_tree.links.new(texture.outputs['Color'], shader.inputs['Base Color'])
body_material.node_tree.links.new(shader.outputs['BSDF'], output.inputs['Surface'])
body_material.diffuse_color = (*srgb_to_lin('#69B7CE'), 1)
body.data.materials.clear()
body.data.materials.append(body_material)

# Reference-style eyes: a warm-white sclera, large dark pupil and one crisp glint.
eye_materials = [
    solid_material('蓝吊 · 眼白 · 暖白', '#F7F3E8', 0.5),
    solid_material('蓝吊 · 瞳孔 · 深墨', '#102B43', 0.42),
    solid_material('蓝吊 · 眼神 · 高光', '#FFFFFF', 0.3, 0.8),
]


def ellipsoid(bm, radii, material_index, at=(0, 0, 0), segments=24, rings=16):
    geometry = bmesh.ops.create_uvsphere(bm, u_segments=segments, v_segments=rings, radius=1)
    transform = Matrix.Translation(Vector(at)) @ Matrix.Diagonal((*radii, 1))
    bmesh.ops.transform(bm, matrix=transform, verts=geometry['verts'])
    for face in {face for vertex in geometry['verts'] for face in vertex.link_faces}:
        face.material_index = material_index
        face.smooth = True


rx, ry, dz = 0.0102, 0.0122, 0.0052
for eye_name in ('Eye_L', 'Eye_R'):
    eye = bpy.data.objects.get(eye_name)
    if eye is None:
        raise RuntimeError(f'找不到 {eye_name}')
    bm = bmesh.new()
    ellipsoid(bm, (rx, dz, ry), 0)
    ellipsoid(bm, (rx * 0.58, dz * 0.25, ry * 0.62), 1, (0, -dz * 0.86, 0), 24, 16)
    ellipsoid(bm, (rx * 0.17, dz * 0.09, ry * 0.17), 2, (-rx * 0.16, -dz * 1.075, ry * 0.19), 16, 10)
    mesh = bpy.data.meshes.new(f'{eye_name} · 卡通眼白与瞳孔')
    bm.to_mesh(mesh)
    bm.free()
    for material in eye_materials:
        mesh.materials.append(material)
    eye.data = mesh

# Render the actual UV result before exporting. These are working previews, not delivery cards.
scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE'
scene.render.resolution_x = scene.render.resolution_y = 720
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.view_settings.view_transform = 'Standard'
if scene.world is None:
    scene.world = bpy.data.worlds.new('卡通贴图检查 · 世界光')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.8, 0.84, 0.9, 1)
scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.85
camera = bpy.data.objects.get('Cam')
if camera is None:
    camera = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam'))
    scene.collection.objects.link(camera)
scene.camera = camera
camera.data.type = 'ORTHO'
bpy.context.view_layer.update()
objects = [body, bpy.data.objects['Eye_L'], bpy.data.objects['Eye_R']]
points = [obj.matrix_world @ vertex.co for obj in objects for vertex in obj.data.vertices]
lo = Vector([min(point[i] for point in points) for i in range(3)])
hi = Vector([max(point[i] for point in points) for i in range(3)])
mid = (lo + hi) / 2


def render_view(name, azimuth, elevation):
    a, e = math.radians(azimuth), math.radians(elevation)
    back = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
    rotation = (-back).to_track_quat('-Z', 'Y')
    right, up = rotation @ Vector((1, 0, 0)), rotation @ Vector((0, 1, 0))
    projected_r = [point.dot(right) for point in points]
    projected_u = [point.dot(up) for point in points]
    center_r = (min(projected_r) + max(projected_r)) / 2
    center_u = (min(projected_u) + max(projected_u)) / 2
    camera.data.ortho_scale = max(max(projected_r) - min(projected_r), max(projected_u) - min(projected_u)) / 0.76
    camera.location = right * center_r + up * center_u + back * (back.dot(mid) + 3 * (hi - lo).length)
    camera.rotation_euler = rotation.to_euler()
    camera.data.clip_end = 10 * (hi - lo).length + 10
    scene.render.filepath = os.path.join(preview_dir, name + '.png')
    bpy.ops.render.render(write_still=True)


render_view('illustrated_side', 90, 4)
render_view('illustrated_three_quarter', 48, 10)

for obj in bpy.context.selected_objects:
    obj.select_set(False)
for obj in bpy.context.scene.objects:
    if obj.type in {'MESH', 'ARMATURE'}:
        obj.select_set(True)

bpy.ops.wm.save_as_mainfile(filepath=blend_out)
bpy.ops.export_scene.gltf(
    filepath=glb_out,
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
report = {
    'uv_layer': uv.name,
    'uv_bounds': {'u': [u_min, u_max], 'v': [v_min, v_max]},
    'texture': os.path.relpath(texture_path, root),
    'texture_packed': bool(image.packed_file),
    'materials': [material.name for material in body.data.materials] + [material.name for material in eye_materials],
    'body_triangles': sum(len(poly.vertices) - 2 for poly in body.data.polygons),
    'bones': [bone.name for bone in bpy.data.armatures[0].bones],
    'blend': blend_out,
    'glb': glb_out,
    'glb_bytes': os.path.getsize(glb_out),
    'previews': [os.path.join(preview_dir, 'illustrated_side.png'), os.path.join(preview_dir, 'illustrated_three_quarter.png')],
}
print('ILLUSTRATED_REPORT ' + json.dumps(report, ensure_ascii=False, indent=2))
