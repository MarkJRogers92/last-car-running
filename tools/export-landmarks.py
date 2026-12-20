"""Export the linked landmark library from the editable Build 16 Blender file.

blender -b file.blend --python-exit-code 1 --python tools/export-landmarks.py -- output.js
"""
import json
import re
import sys
from pathlib import Path

import bpy


def export_mesh(obj):
    mesh = obj.data
    vertices = [round(value) for point in mesh.vertices for value in point.co]
    palette = [material.name for material in mesh.materials]
    if any(not re.fullmatch(r"\+?[0-9a-f]{6}", color) for color in palette):
        raise ValueError(f"{obj.name} needs hex material names, with + for glow")
    faces = []
    for polygon in mesh.polygons:
        indices = list(polygon.vertices)
        points = {tuple(vertices[i*3:i*3+3]) for i in indices}
        if len(points) < 3:
            continue
        faces.extend([len(indices), polygon.material_index, *indices])
    return dict(v=vertices, p=palette, f=faces)


def export_library(path):
    source = next(s for s in bpy.data.scenes if "Roadside collection" in s.name)
    library = {o["asset_id"]: export_mesh(o) for o in source.objects if "asset_id" in o}
    if not library:
        raise ValueError("The roadside collection has no tagged assets")
    entries = [json.dumps(k) + ":" + json.dumps(v, separators=(",", ":"))
               for k, v in library.items()]
    path.write_text(
        "// Last Car Running  •  Roadside collection. Baked from the editable Blender scene.\n"
        "(function(root){root.LCRMeshes={\n" + ",\n".join(entries) +
        "\n};})(globalThis);\n",
        encoding="utf-8")
    print("Exported", len(library), "meshes")


if __name__ == "__main__":
    export_library(Path(sys.argv[sys.argv.index("--")+1]))
