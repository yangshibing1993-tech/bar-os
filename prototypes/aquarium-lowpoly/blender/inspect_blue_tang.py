import bpy
import json
from mathutils import Vector

report = []
for obj in bpy.context.scene.objects:
    if obj.type not in {'MESH', 'ARMATURE'}:
        continue
    item = {
        'name': obj.name,
        'type': obj.type,
        'parent': obj.parent.name if obj.parent else None,
        'materials': [mat.name if mat else None for mat in getattr(obj.data, 'materials', [])],
    }
    if obj.type == 'MESH':
        points = [obj.matrix_world @ vertex.co for vertex in obj.data.vertices]
        item.update({
            'vertices': len(obj.data.vertices),
            'polygons': len(obj.data.polygons),
            'uv_layers': [layer.name for layer in obj.data.uv_layers],
            'bounds_world': {
                'min': [min(point[i] for point in points) for i in range(3)],
                'max': [max(point[i] for point in points) for i in range(3)],
            },
            'material_face_counts': {
                mat.name if mat else 'None': sum(1 for poly in obj.data.polygons if poly.material_index == index)
                for index, mat in enumerate(obj.data.materials)
            },
        })
    report.append(item)
print('MODEL_REPORT ' + json.dumps(report, ensure_ascii=False, indent=2))
