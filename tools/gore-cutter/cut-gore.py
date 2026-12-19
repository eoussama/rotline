"""
Cuts gore pieces from the Quaternius zombie kit for the sprite baker: each zombie's head, forearms
and lower legs, cut along its skeleton's weights, every wound capped with raw flesh and a bone stub,
plus loose flesh chunks and bone shards. Each piece is scaled to the game's units, the same as its
zombie's baked sheet, and saved as its own .glb.

Run it with Blender, which brings its own Python:

    blender --background --python tools/gore-cutter/cut-gore.py -- <kit glTF folder> <output folder>
"""

import math
import random
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

# Each zombie model, by the game's name for its look, and how tall the sprite baker draws it.
MODELS = {
    "walker": ("Zombie_Basic.gltf", 1.8),
    "bloater": ("Zombie_Chubby.gltf", 2.0),
    "brute": ("Zombie_Arm.gltf", 2.8),
    "runner": ("Zombie_Ribcage.gltf", 1.7),
}

# Each piece, and the bones whose weight puts a vertex in it; their children come along.
PIECES = {
    "head": ["Head"],
    "arm-left": ["LowerArm.L"],
    "arm-right": ["LowerArm.R"],
    "leg-left": ["LowerLeg.L", "Foot.L"],
    "leg-right": ["LowerLeg.R", "Foot.R"],
}

# Raw flesh, its darker shade, and bone, in Blender's linear color.
FLESH = (0.36, 0.015, 0.02)
FLESH_DARK = (0.16, 0.006, 0.01)
BONE = (0.78, 0.72, 0.56)


def material(name, color, roughness=0.75):
    """A plain material of one color, made once."""
    found = bpy.data.materials.get(name)

    if found:
        return found

    made = bpy.data.materials.new(name)
    shader = made.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1.0)
    shader.inputs["Roughness"].default_value = roughness

    return made


def start_over():
    """An empty scene."""
    bpy.ops.wm.read_factory_settings(use_empty=True)


def bone_tree(armature, roots):
    """The names of some bones and all their children."""
    names = set()

    for root in roots:
        bone = armature.data.bones.get(root)

        if bone:
            names.add(bone.name)
            names.update(child.name for child in bone.children_recursive)

    return names


def model_height(meshes):
    """How tall the model stands, over every mesh, the way the sprite baker measures it."""
    heights = [(mesh.matrix_world @ vertex.co).z for mesh in meshes for vertex in mesh.data.vertices]

    return max(heights) - min(heights)


def cut_part(mesh, bones):
    """
    One mesh's share of a piece: the faces whose vertices mostly follow the bones, with the wound
    the cut leaves capped in flesh. Returns the part's bmesh in world space, the cap's middle and
    which way it faces, and its area, or nothing when the mesh has no share.
    """
    groups = {group.index: group.name for group in mesh.vertex_groups}
    part = bmesh.new()
    part.from_mesh(mesh.data)
    part.transform(mesh.matrix_world)
    weights = part.verts.layers.deform.active

    if weights is None:
        part.free()
        return None

    def follows(vertex):
        weight = vertex[weights]

        if not weight:
            return False

        strongest = max(weight.items(), key=lambda item: item[1])[0]

        return groups.get(strongest) in bones

    def spot(edge):
        return frozenset(tuple(round(axis, 5) for axis in vertex.co) for vertex in edge.verts)

    inside = {vertex.index: follows(vertex) for vertex in part.verts}
    # Edges already open in the model, such as an eyelid's rim, stay open: only the cut is capped.
    already_open = {spot(edge) for edge in part.edges if edge.is_boundary}
    dropped = [face for face in part.faces if sum(inside[vertex.index] for vertex in face.verts) * 2 < len(face.verts)]

    bmesh.ops.delete(part, geom=dropped, context="FACES_ONLY")
    bmesh.ops.delete(part, geom=[vertex for vertex in part.verts if not vertex.link_faces], context="VERTS")

    if not part.faces:
        part.free()
        return None

    flesh = len(mesh.data.materials)
    cut = [edge for edge in part.edges if edge.is_boundary and spot(edge) not in already_open]
    caps = bmesh.ops.holes_fill(part, edges=cut, sides=0)["faces"]
    caps = bmesh.ops.triangulate(part, faces=caps)["faces"] if caps else []

    for face in caps:
        face.material_index = flesh

    area = sum(face.calc_area() for face in caps)
    middle = Vector()
    facing = Vector()

    for face in caps:
        middle += face.calc_center_median() * face.calc_area()
        facing += face.normal * face.calc_area()

    if area > 0:
        middle /= area

    part.verts.layers.deform.remove(weights)

    return part, middle, facing.normalized() if facing.length > 0 else Vector((0, 0, 1)), area


def add_stub(part, middle, facing, area, bone_index):
    """A bone sticking out of a wound, sized to it."""
    radius = max(0.004, math.sqrt(area / math.pi) * 0.32)
    length = radius * 3.2
    turn = facing.to_track_quat("Z", "Y").to_matrix().to_4x4()
    placed = Matrix.Translation(middle + facing * length * 0.25) @ turn
    made = bmesh.ops.create_cone(part, cap_ends=True, segments=6, radius1=radius, radius2=radius * 0.75, depth=length, matrix=placed)

    for face in {face for vertex in made["verts"] for face in vertex.link_faces}:
        face.material_index = bone_index


def save_piece(name, part, materials, scale, folder):
    """Turns a bmesh into a centered object in the game's units and exports it alone."""
    part.transform(Matrix.Scale(scale, 4))
    data = bpy.data.meshes.new(name)
    part.to_mesh(data)
    part.free()

    for used in materials:
        data.materials.append(used)

    for polygon in data.polygons:
        polygon.use_smooth = False

    piece = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(piece)
    corners = [piece.matrix_world @ Vector(corner) for corner in piece.bound_box]
    middle = sum(corners, Vector()) / len(corners)
    data.transform(Matrix.Translation(-middle))

    bpy.ops.object.select_all(action="DESELECT")
    piece.select_set(True)
    bpy.context.view_layer.objects.active = piece
    bpy.ops.export_scene.gltf(filepath=str(folder / f"{name}.glb"), export_format="GLB", use_selection=True)
    print(f"saved {name}")


def cut_model(look, file, height, kit, folder):
    """Cuts every piece a zombie model has from it."""
    start_over()
    bpy.ops.import_scene.gltf(filepath=str(kit / file))
    armature = next(item for item in bpy.data.objects if item.type == "ARMATURE")
    meshes = [item for item in bpy.data.objects if item.type == "MESH"]
    scale = height / model_height(meshes)
    flesh = material("Flesh", FLESH)
    bone = material("Bone", BONE, 0.55)

    for piece, roots in PIECES.items():
        bones = bone_tree(armature, roots)

        if not bones:
            continue

        joined = bmesh.new()
        materials = []
        wounds = []

        # Each mesh's share, merged into one, each keeping its own materials and a flesh cap.
        for mesh in (item for item in meshes if item.vertex_groups):
            result = cut_part(mesh, bones)

            if result is None:
                continue

            part, middle, facing, area = result
            offset = len(materials)
            materials.extend([*mesh.data.materials, flesh])

            for face in part.faces:
                face.material_index += offset

            wounds.append((middle, facing, area))
            data = bpy.data.meshes.new("part")
            part.to_mesh(data)
            part.free()
            joined.from_mesh(data)
            bpy.data.meshes.remove(data)

        if not wounds:
            joined.free()
            continue

        middle, facing, area = max(wounds, key=lambda wound: wound[2])

        if area > 0:
            materials.append(bone)
            add_stub(joined, middle, facing, area, len(materials) - 1)

        save_piece(f"{look}-{piece}", joined, materials, scale, folder)


def lump(part, radius, seed, flesh_index, dark_index):
    """A torn chunk of flesh: a rough ball, dented and stretched, darker in its folds."""
    rolls = random.Random(seed)
    made = bmesh.ops.create_icosphere(part, subdivisions=2, radius=radius)

    for vertex in made["verts"]:
        vertex.co *= 0.7 + rolls.random() * 0.55

    for vertex in made["verts"]:
        vertex.co.x *= 1.25
        vertex.co.z *= 0.8

    for face in {face for vertex in made["verts"] for face in vertex.link_faces}:
        face.material_index = dark_index if rolls.random() < 0.3 else flesh_index


def shard(part, length, radius, seed, bone_index, flesh_index):
    """A broken bone: a shaft with a knob at one end, snapped off at the other, flesh clinging to it."""
    rolls = random.Random(seed)
    shaft = bmesh.ops.create_cone(part, cap_ends=True, segments=6, radius1=radius, radius2=radius * 0.8, depth=length, matrix=Matrix.Rotation(math.pi / 2, 4, "Y"))
    knob = bmesh.ops.create_icosphere(part, subdivisions=1, radius=radius * 1.9, matrix=Matrix.Translation((length / 2, 0, 0)))
    tatters = bmesh.ops.create_icosphere(part, subdivisions=1, radius=radius * 1.5, matrix=Matrix.Translation((-length / 2, 0, 0)))

    # The snapped end is jagged.
    for vertex in tatters["verts"]:
        vertex.co.x += (rolls.random() - 0.5) * radius * 1.4

    for made, index in ((shaft, bone_index), (knob, bone_index), (tatters, flesh_index)):
        for face in {face for vertex in made["verts"] for face in vertex.link_faces}:
            face.material_index = index


def cut_loose(folder):
    """Flesh chunks and bone shards, for every zombie."""
    start_over()
    flesh = material("Flesh", FLESH)
    dark = material("FleshDark", FLESH_DARK)
    bone = material("Bone", BONE, 0.55)

    for index, (radius, seed) in enumerate([(0.07, 3), (0.09, 7), (0.06, 11)], start=1):
        part = bmesh.new()
        lump(part, radius, seed, 0, 1)
        save_piece(f"chunk-{index}", part, [flesh, dark], 1, folder)

    for index, (length, seed) in enumerate([(0.26, 5), (0.18, 9)], start=1):
        part = bmesh.new()
        shard(part, length, 0.022, seed, 0, 1)
        save_piece(f"bone-{index}", part, [bone, flesh], 1, folder)


def main():
    kit, folder = (Path(argument) for argument in sys.argv[sys.argv.index("--") + 1:][:2])
    folder.mkdir(parents=True, exist_ok=True)

    for look, (file, height) in MODELS.items():
        cut_model(look, file, height, kit, folder)

    cut_loose(folder)


main()
