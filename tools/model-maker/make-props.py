"""
Makes what the town's props turn into that the kit has no model for: its supply chest, opened.

The Zombie Apocalypse Kit's chest is one closed piece, so it's cut along the seam under its lid, the
lid swung back on its hinge, and the inside lined, with whatever was packed in it gone.

Run it with Blender, which brings its own Python; with names after the folders, only those are made:

    blender --background --python tools/model-maker/make-props.py -- <the kit's Environment/glTF folder> <output folder> [name ...]
"""

import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).parent))

from shapes import box, material, save, start  # noqa: E402

KIT = ""

# The seam between the chest and its lid, how far back its hinge is, and how far the lid swings.
SEAM = 0.285
HINGE = 0.21
SWING = 112


def half(source, name, keep_top):
    """One side of the seam, lined on the inside, which the kit never shows."""
    mesh = source.data.copy()
    mesh.transform(source.matrix_world)
    shape = bmesh.new()
    shape.from_mesh(mesh)
    everything = [*shape.verts, *shape.edges, *shape.faces]
    bmesh.ops.bisect_plane(shape, geom=everything, plane_co=(0, 0, SEAM), plane_no=(0, 0, 1), clear_inner=keep_top, clear_outer=not keep_top)
    lining = bmesh.ops.duplicate(shape, geom=[*shape.verts, *shape.edges, *shape.faces])
    inside = [item for item in lining["geom"] if isinstance(item, bmesh.types.BMFace)]
    bmesh.ops.reverse_faces(shape, faces=inside)

    for face in inside:
        face.material_index = len(mesh.materials)

    shape.to_mesh(mesh)
    shape.free()
    mesh.materials.append(material("OliveDark"))
    made = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(made)

    return made


def chest_open():
    bpy.ops.import_scene.gltf(filepath=str(Path(KIT) / "Chest.gltf"))
    source = next(item for item in bpy.data.objects if item.type == "MESH")
    lid = half(source, "lid", True)
    half(source, "body", False)
    bpy.data.objects.remove(source)

    # Hinged at the back, away from the game's camera, which looks from -y.
    hinge = Vector((0, HINGE, SEAM))
    lid.data.transform(Matrix.Translation(hinge) @ Matrix.Rotation(math.radians(-SWING), 4, "X") @ Matrix.Translation(-hinge))

    # The rim round the hole, so it reads as a box with sides rather than a flat black top.
    for size, at in (
        ((0.6, 0.035, 0.02), (0, -0.205, SEAM)),
        ((0.6, 0.035, 0.02), (0, 0.205, SEAM)),
        ((0.035, 0.44, 0.02), (-0.285, 0, SEAM)),
        ((0.035, 0.44, 0.02), (0.285, 0, SEAM)),
    ):
        box("Olive", size, at, bevel=0.004)


MODELS = {"chestOpen": chest_open}


def main():
    global KIT
    KIT, folder, *names = sys.argv[sys.argv.index("--") + 1:]
    Path(folder).mkdir(parents=True, exist_ok=True)

    for name in names or MODELS:
        start()
        MODELS[name]()
        save(folder, name)


main()
