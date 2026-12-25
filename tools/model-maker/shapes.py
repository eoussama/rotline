"""
The shapes the model maker builds with: side outlines cut from plate, turned rounds, bent tubes,
ground blades, and parts taken off the gun pack's own models, in the pack's colors.

Everything stands the way Blender does: x to the right, z up. A gun's barrel runs along x.
"""

import math
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

# The gun pack's materials, in Blender's linear color, then the few the new weapons add.
COLORS = {
    "Black": (0.027, 0.027, 0.029),
    "DarkMetal": (0.047, 0.047, 0.046),
    "Metal": (0.067, 0.068, 0.067),
    "LightMetal": (0.114, 0.117, 0.125),
    "Grey": (0.041, 0.042, 0.044),
    "Main": (0.02, 0.025, 0.03),
    "MainDark": (0.012, 0.017, 0.025),
    "MainLight": (0.028, 0.036, 0.042),
    "Wood": (0.133, 0.09, 0.068),
    "DarkWood": (0.102, 0.072, 0.055),
    "Steel": (0.36, 0.38, 0.4),
    "Edge": (0.68, 0.71, 0.74),
    "Brass": (0.42, 0.25, 0.07),
    "Copper": (0.38, 0.13, 0.045),
    "Ceramic": (0.5, 0.5, 0.46),
    "Orange": (0.55, 0.12, 0.012),
    "OrangeDark": (0.24, 0.05, 0.01),
    "Red": (0.35, 0.022, 0.02),
    "RedDark": (0.13, 0.012, 0.014),
    "Yellow": (0.55, 0.32, 0.025),
    "Frost": (0.5, 0.58, 0.62),
    "FrostDark": (0.2, 0.27, 0.31),
    "Violet": (0.09, 0.045, 0.17),
    "VioletDark": (0.035, 0.02, 0.07),
}

# What characters wear, in the kit's brighter, softer colors, as they'd be picked on screen.
CLOTHES = {
    "Olive": "#5c6547",
    "OliveDark": "#414a31",
    "Canvas": "#8a7f5c",
    "Leather": "#6b4327",
    "LeatherDark": "#432a19",
    "Rubber": "#1b1c20",
    "Webbing": "#2a2d33",
    "FireRed": "#c5281c",
    "FireRedDark": "#8f1a12",
    "Gold": "#e0ac2b",
    "GoldDark": "#a8761b",
    "Navy": "#24324a",
    "NavyDark": "#141d2e",
    "Visor": "#9cc4d8",
    "White": "#eef0ec",
    "WhiteDark": "#c4cac4",
    "Cross": "#d3252b",
    "Pink": "#ff3f8e",
    "PinkLight": "#ff86ba",
    "Shroud": "#3d3155",
    "ShroudDark": "#2a2140",
    "Bone": "#e4d9bd",
    "Iron": "#565a5e",
    "IronDark": "#303336",
    "Blood": "#7c1d18",
    "Chrome": "#c9ccd0",
}


def picked(color):
    """A color picked on screen, such as `#5c6547`, as Blender keeps it: linear."""
    parts = [int(color[at:at + 2], 16) / 255 for at in (1, 3, 5)]

    return tuple(part / 12.92 if part <= 0.04045 else ((part + 0.055) / 1.055) ** 2.4 for part in parts)


COLORS.update({name: picked(color) for name, color in CLOTHES.items()})

# Colors that give off light, such as a tank of cold.
GLOWS = {
    "Ice": (0.2, 0.75, 1.0),
    "Spark": (0.3, 0.5, 1.0),
    "Void": (0.45, 0.13, 1.0),
    "Grave": (0.12, 1.0, 0.18),
    "Ember": (1.0, 0.26, 0.02),
    "Flame": (1.0, 0.68, 0.18),
}


def start():
    """Empties the file, ready for the next model."""
    bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name):
    """Finds or makes a material by its color's name."""
    found = bpy.data.materials.get(name)

    if found:
        return found

    made = bpy.data.materials.new(name)
    made.use_nodes = True
    shader = next(node for node in made.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    color = (*(GLOWS.get(name) or COLORS[name]), 1)
    made.diffuse_color = color
    shader.inputs["Base Color"].default_value = color
    shader.inputs["Roughness"].default_value = 0.65

    if name in GLOWS:
        shader.inputs["Emission Color"].default_value = color
        shader.inputs["Emission Strength"].default_value = 0.8

    return made


def add(name, mesh, bevel=0.0, segments=1, crease=35):
    """
    Puts a mesh in the model with its edges beveled, smooth but for edges sharper than `crease`
    degrees: how the packs' own models are shaded.
    """
    made = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(made)

    if not mesh.materials:
        mesh.materials.append(material(name))

    if bevel > 0:
        shaped = made.modifiers.new("bevel", "BEVEL")
        shaped.width = bevel
        shaped.segments = segments
        shaped.limit_method = "ANGLE"
        shaped.angle_limit = math.radians(30)
        made.data = bpy.data.meshes.new_from_object(made.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        made.modifiers.clear()

    for face in made.data.polygons:
        face.use_smooth = True

    made.data.set_sharp_from_angle(angle=math.radians(crease))

    return made


def built(name, build, **shading):
    """Makes a part out of whatever `build` adds to an empty bmesh."""
    shape = bmesh.new()
    build(shape)
    bmesh.ops.recalc_face_normals(shape, faces=shape.faces)
    mesh = bpy.data.meshes.new(name)
    shape.to_mesh(mesh)
    shape.free()

    return add(name, mesh, **shading)


def moved(part, at=(0, 0, 0), turn=(0, 0, 0), scale=1.0):
    """Scales a part, turns it, in degrees about x, y and z, then moves it."""
    turned = Matrix.Identity(4)

    for axis, angle in zip("XYZ", turn):
        turned = Matrix.Rotation(math.radians(angle), 4, axis) @ turned

    size = scale if isinstance(scale, tuple) else (scale,) * 3
    part.data.transform(Matrix.Translation(at) @ turned @ Matrix.Diagonal((*size, 1)))

    return part


def narrow(scale):
    """Stretches everything in the file made so far, across, deep and high."""
    for part in bpy.data.objects:
        moved(part, scale=scale)


def plate(name, outline, width, y=0.0, bevel=0.025, segments=1, flat="y"):
    """
    An outline cut from plate: points in x and z as seen from the side, `width` thick, centered on
    `y`; or with `flat` "z", points in x and y, lying flat, centered on that height.
    """
    def build(shape):
        def at(a, b, depth):
            return (a, depth, b) if flat == "y" else (a, b, depth)

        near, far = ([shape.verts.new(at(a, b, y + side * width / 2)) for a, b in outline] for side in (-1, 1))
        shape.faces.new(near)
        shape.faces.new(far)

        for index in range(len(outline)):
            after = (index + 1) % len(outline)
            shape.faces.new((near[index], near[after], far[after], far[index]))

    return built(name, build, bevel=bevel, segments=segments)


def box(name, size, at, bevel=0.02, turn=(0, 0, 0), segments=1):
    """A box with its edges beveled."""
    x, z = size[0] / 2, size[2] / 2

    return moved(plate(name, [(-x, -z), (x, -z), (x, z), (-x, z)], size[1], bevel=bevel, segments=segments), at, turn)


def turned(name, rings, sides=14, at=(0, 0, 0), axis="x", crease=35, oval=1.0):
    """
    A round part turned on a lathe: rings as (distance along the axis, radius), a radius of 0
    closing it to a point. `oval` squeezes it from side to side.
    """
    def build(shape):
        loops = []

        for along, radius in rings:
            if radius <= 0:
                loops.append([shape.verts.new((along, 0, 0))])
                continue

            angles = [(step + 0.5) / sides * math.tau for step in range(sides)]
            loops.append([shape.verts.new((along, math.cos(angle) * radius * oval, math.sin(angle) * radius)) for angle in angles])

        for near, far in zip(loops, loops[1:]):
            for step in range(sides):
                after = (step + 1) % sides
                corners = [near[step % len(near)], near[after % len(near)], far[after % len(far)], far[step % len(far)]]
                shape.faces.new(list(dict.fromkeys(corners)))

        for loop in (loops[0], loops[-1]):
            if len(loop) > 1:
                shape.faces.new(loop)

    part = built(name, build, crease=crease)
    angles = {"x": (0, 0, 0), "y": (0, 0, 90), "z": (0, -90, 0)}

    return moved(part, at, angles[axis])


def tube(name, start_at, end_at, radius, at=(0, 0), sides=14, rim=0.02):
    """A barrel along x between two points, its ends' rims chamfered."""
    rings = [(start_at, radius - rim), (start_at + rim, radius), (end_at - rim, radius), (end_at, radius - rim)]

    return turned(name, rings, sides, (0, *at))


def bent(name, path, radius, sides=8, closed=False):
    """A tube bent along a path of points; a list of radii tapers it."""
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = 1.0
    curve.bevel_resolution = max(0, sides // 4 - 1)
    curve.use_fill_caps = True
    line = curve.splines.new("POLY")
    line.points.add(len(path) - 1)
    line.use_cyclic_u = closed

    for index, (point, place) in enumerate(zip(line.points, path)):
        point.co = (*place, 1)
        point.radius = radius[index] if isinstance(radius, (list, tuple)) else radius

    holder = bpy.data.objects.new(name, curve)
    bpy.context.scene.collection.objects.link(holder)
    bpy.context.view_layer.update()
    mesh = bpy.data.meshes.new_from_object(holder.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(holder)
    mesh.materials.clear()

    return add(name, mesh, crease=50)


def round_corners(points, reach=0.12, steps=3):
    """Rounds a path's inner corners, so a tube bent along it doesn't kink."""
    path = [Vector(point) for point in points]
    smooth = [path[0]]

    for before, corner, after in zip(path, path[1:], path[2:]):
        into, out = (before - corner), (after - corner)
        first = corner + into.normalized() * min(reach, into.length / 2)
        last = corner + out.normalized() * min(reach, out.length / 2)
        smooth += [first.lerp(corner, step / steps).lerp(corner.lerp(last, step / steps), step / steps) for step in range(steps + 1)]

    return [*smooth, path[-1]]


def coil(name, start_at, end_at, radius, wire, turns, at=(0, 0), sides=12):
    """Wire wound round a barrel along x."""
    steps = turns * sides
    path = [(start_at + (end_at - start_at) * step / steps, at[0] + math.cos(step / sides * math.tau) * radius, at[1] + math.sin(step / sides * math.tau) * radius) for step in range(steps + 1)]

    return bent(name, path, wire, sides=8)


def ball(name, radius, at, detail=2, stretch=(1, 1, 1), crease=35):
    """A ball, or with little detail a cut stone."""
    part = built(name, lambda shape: bmesh.ops.create_icosphere(shape, subdivisions=detail, radius=radius), crease=crease)

    return moved(part, at, scale=stretch)


def blade(name, edge, stations, thick, bevel_at=0.6):
    """
    A ground blade along x: stations as (x, back z, edge z). Its flats are `name`, and the bevel
    down to its edge is the color `edge`.
    """
    def build(shape):
        rows = []

        for x, back, front in stations:
            line = back + (front - back) * bevel_at
            rows.append([shape.verts.new(point) for point in ((x, -thick / 2, back), (x, -thick / 2, line), (x, 0, front), (x, thick / 2, line), (x, thick / 2, back))])

        for near, far in zip(rows, rows[1:]):
            for step in range(5):
                after = (step + 1) % 5
                face = shape.faces.new((near[step], near[after], far[after], far[step]))
                face.material_index = 1 if step in (1, 2) else 0

        shape.faces.new(rows[0])
        shape.faces.new(rows[-1])
        bmesh.ops.remove_doubles(shape, verts=shape.verts, dist=1e-4)

    part = built(name, build, crease=12)
    part.data.materials.append(material(edge))

    return part


def saw(name, tooth, radius, thick, teeth, at, hub="OrangeDark", flat=True):
    """A round saw blade lying flat, its teeth raked round its rim, on a hub."""
    outline = []

    for index in range(teeth):
        for turn, reach in ((0, 1.0), (0.18, 1.2), (0.42, 1.03), (0.8, 0.97)):
            angle = (index + turn) / teeth * math.tau
            outline.append((math.cos(angle) * radius * reach, math.sin(angle) * radius * reach))

    parts = [
        plate(name, outline, thick, bevel=0.008, flat="z"),
        turned(tooth, [(-thick * 0.7, radius * 0.8), (thick * 0.7, radius * 0.8)], 24, axis="z"),
        turned(name, [(-thick * 0.75, radius * 0.72), (thick * 0.75, radius * 0.72)], 24, axis="z"),
        turned(hub, [(-thick * 1.6, radius * 0.3), (thick * 1.2, radius * 0.3), (thick * 1.8, radius * 0.22)], 12, axis="z"),
        turned("LightMetal", [(-thick * 1.8, radius * 0.12), (thick * 2.6, radius * 0.12)], 6, axis="z"),
    ]

    return [moved(part, at, (0, 0, 0) if flat else (90, 0, 0)) for part in parts]


def rail(name, start_at, end_at, at, width=0.16, tooth=0.055):
    """A notched sight rail along the top of a gun."""
    parts = [box(name, (end_at - start_at, width * 0.7, 0.05), ((start_at + end_at) / 2, at[0], at[1]), bevel=0.008)]
    count = int((end_at - start_at) / (tooth * 2))

    return parts + [box(name, (tooth, width, 0.06), (start_at + tooth * (2 * index + 1), at[0], at[1] + 0.05), bevel=0.008) for index in range(count)]


def screws(name, spots, y, radius=0.035):
    """Screw heads on both sides of a gun, at points in x and z."""
    return [turned(name, [(side * (y - 0.01), radius), (side * (y + 0.018), radius * 0.8)], 6, (x, 0, z), "y") for x, z in spots for side in (-1, 1)]


def taken(folder, gun, keep, paint=None, at=(0, 0, 0), scale=1.0):
    """
    Takes parts off one of the gun pack's models: `keep` says which, given each loose part's
    number. `paint` repaints them, from the pack's color to another.
    """
    known = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(Path(folder) / f"{gun}.glb"))
    loaded = [item for item in bpy.data.objects if item not in known]
    source = next(item for item in loaded if item.type == "MESH")
    shape = bmesh.new()
    shape.from_mesh(source.data)
    shape.transform(source.matrix_world)
    bmesh.ops.remove_doubles(shape, verts=shape.verts, dist=1e-4)
    colors = [slot.name.split(".")[0] for slot in source.data.materials]
    seen, number = set(), 0

    for face in list(shape.faces):
        if face in seen:
            continue

        island, waiting = [], [face]
        seen.add(face)

        while waiting:
            current = waiting.pop()
            island.append(current)

            for near in {other for edge in current.edges for other in edge.link_faces} - seen:
                seen.add(near)
                waiting.append(near)

        if not keep(number):
            bmesh.ops.delete(shape, geom=island, context="FACES")

        number += 1

    mesh = bpy.data.meshes.new(gun)
    shape.to_mesh(mesh)
    shape.free()

    for color in colors:
        mesh.materials.append(material((paint or {}).get(color, color)))

    for item in loaded:
        bpy.data.objects.remove(item)

    return moved(add(gun, mesh, crease=30), at, scale=scale)


def shell(name, rings, sides=24, front=0.0, back=0.0, crease=40, gap=0.0):
    """
    A shell round a head, open below: rings from its rim to its crown as (height, radius, how much
    the ring is moved by the lifts), its front and back rims lifted by `front` and `back`. A `gap`
    leaves that much of its front open, in degrees. The front faces -y.
    """
    def build(shape):
        rows = []
        steps = sides if gap <= 0 else sides + 1

        for height, radius, share in rings:
            row = []

            for step in range(steps):
                angle = math.radians(gap / 2) + step / sides * math.radians(360 - gap)
                facing = math.cos(angle)
                lift = share * (front * max(0, facing) ** 1.5 + back * max(0, -facing) ** 1.5)
                row.append(shape.verts.new((math.sin(angle) * radius, -facing * radius, height + lift)))

            rows.append(row)

        for near, far in zip(rows, rows[1:]):
            for step in range(sides):
                after = (step + 1) % steps
                shape.faces.new((near[step], near[after], far[after], far[step]))

        if gap <= 0:
            shape.faces.new(rows[-1])

    return built(name, build, crease=crease)


def wrapped(name, outline, radius, thick, deep=1.0, bevel=0.0):
    """
    An outline cut from sheet and bent round the front of a body: points as (degrees from straight
    ahead, height), `radius` away from the middle, squashed front to back by `deep`.
    """
    def build(shape):
        rows = []

        # Cut into narrow strips first, so the sheet bends smoothly.
        flat = bmesh.new()
        flat.faces.new([flat.verts.new((angle, 0, height)) for angle, height in outline])

        for cut in range(-170, 180, 10):
            if min(angle for angle, _ in outline) < cut < max(angle for angle, _ in outline):
                bmesh.ops.bisect_plane(flat, geom=[*flat.verts, *flat.edges, *flat.faces], plane_co=(cut, 0, 0), plane_no=(1, 0, 0))

        for away in (radius, radius + thick):
            spots = {}

            for point in flat.verts:
                angle = math.radians(point.co.x)
                spots[point] = shape.verts.new((math.sin(angle) * away, -math.cos(angle) * away * deep, point.co.z))

            rows.append(spots)
            [shape.faces.new([spots[point] for point in face.verts]) for face in flat.faces]

        for edge in flat.edges:
            if len(edge.link_faces) == 1:
                first, last = edge.verts
                shape.faces.new((rows[0][first], rows[0][last], rows[1][last], rows[1][first]))

        flat.free()

    return built(name, build, bevel=bevel, crease=45)


def save(folder, name, fit=(1, 1, 1)):
    """
    Joins everything in the file into one model and saves it. A piece made to be worn says the size
    it was fitted round, and is saved for a size of 1 by 1 by 1.
    """
    parts = [item for item in bpy.data.objects if item.type == "MESH"]

    for part in parts:
        part.data.transform(Matrix.Diagonal((*(1 / size for size in fit), 1)))

    with bpy.context.temp_override(active_object=parts[0], selected_editable_objects=parts, selected_objects=parts):
        bpy.ops.object.join()

    parts[0].name = name
    path = Path(folder) / f"{name}.glb"
    bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", export_yup=True)
    print("MADE", name, len(parts[0].data.polygons), "faces")
