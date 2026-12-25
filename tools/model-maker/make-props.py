"""
Makes the town's props that the kit has no model for: its supply chest, opened, and what a car needs to go again, a can
of gas and an engine.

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

from shapes import bent, box, material, moved, plate, save, start, turned  # noqa: E402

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


def gas_can():
    """A can of gas: a stout body with one shoulder cut for its spout, a plain label, and a single thick grip on top."""
    wide, high = 0.36, 0.66
    plate("Gold", [(-wide, 0.02), (wide, 0.02), (wide, high - 0.2), (wide - 0.2, high), (-wide, high)], 0.42, bevel=0.07, segments=3)
    # Its foot, a little darker, and a label on either side.
    box("GoldDark", (wide * 2 + 0.03, 0.45, 0.09), (0, 0, 0.055), bevel=0.03, segments=2)

    for side in (-1, 1):
        box("Bone", (0.4, 0.02, 0.24), (-0.05, side * 0.212, 0.33), bevel=0.02)

    # One grip, thick enough to read from afar.
    bent("GoldDark", [(-0.27, 0, high - 0.04), (-0.25, 0, high + 0.15), (-0.17, 0, high + 0.19), (0.0, 0, high + 0.19), (0.07, 0, high + 0.15), (0.09, 0, high - 0.04)], 0.052, sides=10)
    # The spout, out of the cut shoulder, with its cap.
    moved(turned("Iron", [(0, 0.075), (0.16, 0.06)], 14, axis="z"), (wide - 0.12, 0, high - 0.12), (0, 45, 0))
    moved(turned("FireRed", [(0, 0.085), (0.085, 0.085)], 14, axis="z"), (wide - 0.02, 0, high - 0.02), (0, 45, 0))


def engine():
    """
    A car's engine lifted out: its block, two banks of cylinders under red covers, a fan and belt in front, and pipes
    down its sides.
    """
    box("Iron", (0.86, 0.42, 0.34), (0, 0, 0.25), bevel=0.03)
    box("IronDark", (0.7, 0.32, 0.12), (0, 0, 0.06), bevel=0.03)

    for side in (-1, 1):
        moved(box("Iron", (0.82, 0.26, 0.24), (0, 0, 0), bevel=0.02), (0, side * 0.19, 0.46), (side * -32, 0, 0))
        moved(box("FireRed", (0.78, 0.2, 0.1), (0, 0, 0), bevel=0.035, segments=2), (0, side * 0.285, 0.6), (side * -32, 0, 0))

        # Its exhaust pipes, one from each cylinder into one that runs back.
        for x in (-0.3, -0.1, 0.1, 0.3):
            bent("Chrome", [(x, side * 0.3, 0.42), (x, side * 0.4, 0.38), (x - 0.03, side * 0.41, 0.24)], 0.034, sides=8)

        bent("Chrome", [(0.36, side * 0.41, 0.23), (-0.46, side * 0.41, 0.2)], 0.046, sides=8)

    # The air filter on top.
    turned("Chrome", [(0, 0.2), (0.03, 0.215), (0.09, 0.215), (0.12, 0.19)], 18, (0, 0, 0.62), "z")
    turned("IronDark", [(0, 0.12), (0.08, 0.12)], 12, (0, 0, 0.55), "z")
    turned("FireRedDark", [(0, 0.05), (0.035, 0.04)], 8, (0, 0, 0.74), "z")
    # In front: pulleys, the belt round them, and the fan.
    turned("Rubber", [(0, 0.12), (0.05, 0.12)], 14, (0.43, 0, 0.2), "x")

    for side in (-1, 1):
        turned("Rubber", [(0, 0.075), (0.05, 0.075)], 12, (0.43, side * 0.15, 0.42), "x")

    turned("Chrome", [(0, 0.06), (0.09, 0.04)], 10, (0.47, 0, 0.36), "x")

    for step in range(6):
        moved(box("IronDark", (0.015, 0.075, 0.2), (0, 0, 0.13), bevel=0.004, turn=(0, 0, 25)), (0.52, 0, 0.36), (step * 60, 0, 0))


MODELS = {"chestOpen": chest_open, "gasCan": gas_can, "engine": engine}


def main():
    global KIT
    KIT, folder, *names = sys.argv[sys.argv.index("--") + 1:]
    Path(folder).mkdir(parents=True, exist_ok=True)

    for name in names or MODELS:
        start()
        MODELS[name]()
        save(folder, name)


main()
