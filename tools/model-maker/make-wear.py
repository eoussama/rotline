"""
Makes what the kit's characters wear when they're dressed up as someone else: helmets, hoods, packs,
a shield. Each piece is shaped round the kit's own heads and backs, in its soft, rounded style, and
saved as one .glb for the sprite baker, sized for a head or a body 1 by 1 by 1; the baker stretches
it to the one it goes on.

Every piece faces -y with its top up, the middle of what it's worn on at the origin.

Run it with Blender, which brings its own Python; with names after the folder, only those are made:

    blender --background --python tools/model-maker/make-wear.py -- <output folder> [name ...]
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from shapes import ball, bent, box, built, moved, narrow, plate, round_corners, save, shell, start, turned, wrapped  # noqa: E402

# The sizes pieces are fitted round, width by depth by height: a head as it is, the kit survivors'
# back, a zombie's waist, and its chest.
HEAD = (1, 1, 1)
BACK = (0.48, 0.42, 0.4)
WAIST = (0.62, 0.46, 0.3)
CHEST = (0.6, 0.38, 0.44)
BELLY = (1, 1, 1)
HAND = (0.31, 0.16, 0.16)

# A head's crown under a helmet, from the brow up: height, radius, and how much a rim's lift moves it.
CROWN = [(0.3, 0.6, 0.5), (0.44, 0.53, 0.2), (0.56, 0.4, 0), (0.62, 0.22, 0), (0.64, 0.06, 0)]


def cross(color, at, size, thick=0.03, turn=0):
    """A medic's cross standing on the front."""
    for wide, tall in ((size, size * 0.32), (size * 0.32, size)):
        box(color, (wide, thick, tall), at, bevel=0.008, turn=(0, 0, turn))


def helmet():
    """A soldier's helmet, low over the ears, with a cloth band and a mount on the brow."""
    shell("Olive", [(-0.12, 0.6, 1), (-0.1, 0.64, 1), (0.1, 0.62, 0.9), *CROWN], front=0.2, back=0.02)
    shell("OliveDark", [(-0.14, 0.61, 1), (-0.13, 0.655, 1), (-0.07, 0.655, 1), (-0.05, 0.62, 1)], front=0.2, back=0.02)
    shell("OliveDark", [(0.06, 0.62, 0.8), (0.07, 0.64, 0.8), (0.17, 0.635, 0.75), (0.18, 0.61, 0.75)], front=0.16)
    box("Rubber", (0.2, 0.08, 0.16), (0, -0.6, 0.3), bevel=0.02, turn=(-12, 0, 0))
    box("Canvas", (0.16, 0.05, 0.07), (0.3, -0.55, 0.2), bevel=0.015, turn=(0, 0, 28))

    for side in (-1, 1):
        bent("Webbing", round_corners([(side * 0.56, 0.05, -0.08), (side * 0.5, -0.12, -0.36), (side * 0.2, -0.3, -0.53), (0, -0.33, -0.55)]), 0.022)
        box("Rubber", (0.05, 0.14, 0.1), (side * 0.63, 0, 0.02), bevel=0.015)


def fire_helmet():
    """A firefighter's helmet: a combed crown, a brim longest at the back, and a gold badge."""
    shell("FireRed", [(0.06, 0.63, 0.3), *CROWN], front=0.05)
    moved(shell("FireRedDark", [(0.04, 0.6, 1), (0.03, 0.8, 1.6), (0.055, 0.82, 1.6), (0.12, 0.63, 0.7)], front=0.02, back=-0.05), (0, 0.07, 0))
    shell("Rubber", [(0.1, 0.63, 0.3), (0.11, 0.65, 0.3), (0.17, 0.645, 0.3), (0.18, 0.62, 0.3)], front=0.05)

    # Combs from brow to nape, the middle one tallest.
    for x, tall in ((0, 0.07), (-0.26, 0.035), (0.26, 0.035)):
        reach = math.sqrt(1 - (x / 0.66) ** 2)
        over = [(math.cos(math.radians(turn)) * 0.61 * reach, 0.2 + math.sin(math.radians(turn)) * 0.45 * reach) for turn in range(10, 171, 16)]
        outline = [*[(y * (1 + tall), z + tall) for y, z in over], *reversed([(y * 0.92, z - 0.05) for y, z in over])]
        moved(plate("Gold" if x == 0 else "FireRedDark", outline, 0.07, bevel=0.015), (x, 0, 0), (0, 0, 90))

    badge = plate("Gold", [(-0.17, 0.5), (-0.19, 0.22), (0, 0.12), (0.19, 0.22), (0.17, 0.5), (0, 0.57)], 0.06, bevel=0.02)
    moved(badge, (0, -0.56, 0.05), (-14, 0, 0))
    moved(plate("FireRed", [(-0.08, 0.42), (-0.09, 0.28), (0, 0.22), (0.09, 0.28), (0.08, 0.42)], 0.03, bevel=0.01), (0, -0.6, 0.06), (-14, 0, 0))


def riot_helmet():
    """A riot helmet down over the neck, its visor lowered over the face."""
    shell("Navy", [(-0.36, 0.56, 1), (-0.34, 0.62, 1), (0.02, 0.63, 0.7), *CROWN], front=0.5)
    shell("NavyDark", [(-0.38, 0.57, 1), (-0.37, 0.64, 1), (-0.3, 0.64, 1), (-0.28, 0.6, 1)], front=0.5)
    shell("White", [(0.16, 0.615, 0.6), (0.17, 0.635, 0.6), (0.23, 0.625, 0.6), (0.24, 0.6, 0.6)], front=0.2)
    wrapped("Visor", [(-66, 0.2), (-70, -0.06), (-52, -0.3), (52, -0.3), (70, -0.06), (66, 0.2)], 0.66, 0.025, bevel=0.008)
    wrapped("Rubber", [(-72, 0.26), (-72, 0.17), (72, 0.17), (72, 0.26)], 0.65, 0.05, bevel=0.012)

    for turn in (0, 180):
        moved(turned("Rubber", [(0.58, 0.1), (0.66, 0.1), (0.69, 0.07)], 12), (0, -0.05, 0.12), (0, 0, turn))

    # A crack across the visor, from whatever got through it.
    bent("White", [(-0.32, -0.6, 0.06), (-0.2, -0.665, -0.02), (-0.24, -0.655, -0.1), (-0.1, -0.69, -0.16)], 0.011, 4)


def hood():
    """A hood pulled up over the head, its opening hemmed, its point fallen behind."""
    # Arches from the opening back to the point: how far back, half its width, its crown, its foot.
    arches = [(-0.54, 0.47, 0.5, -0.6), (-0.48, 0.54, 0.58, -0.62), (-0.2, 0.58, 0.63, -0.66), (0.15, 0.57, 0.63, -0.72), (0.4, 0.5, 0.57, -0.76), (0.56, 0.38, 0.45, -0.78), (0.66, 0.2, 0.3, -0.76), (0.7, 0.06, 0.12, -0.74)]
    ring = 16

    def arch(back, half, crown, foot):
        points = []

        for step in range(ring + 1):
            angle = math.radians(-28 + step / ring * 236)
            across = math.cos(angle) * half
            height = math.sin(angle)
            points.append((across, back - (0.1 if back < -0.3 else 0) * max(0, height), crown * height if height > 0 else -foot * height / math.sin(math.radians(28))))

        return points

    rows = [arch(*row) for row in arches]

    def build(shape):
        made = [[shape.verts.new(point) for point in row] for row in rows]

        for near, far in zip(made, made[1:]):
            for step in range(ring):
                shape.faces.new((near[step], near[step + 1], far[step + 1], far[step]))

        shape.faces.new(made[-1])

    built("Shroud", build, crease=50)
    bent("ShroudDark", rows[0], 0.045, 8)
    # The cowl it hangs from, lying in folds round the neck.
    shell("ShroudDark", [(-0.84, 0.5, 1), (-0.82, 0.55, 1), (-0.7, 0.57, 1), (-0.58, 0.5, 0.5), (-0.5, 0.36, 0)], front=-0.04, back=-0.1, crease=60)


def mohawk():
    """A stiff crest of dyed hair from brow to nape."""
    base, tips = [], []

    for step in range(8):
        angle = math.radians(158 - step * 24)
        base.append((math.cos(angle) * 0.46, math.sin(angle) * 0.46))

        if step < 7:
            tip = math.radians(158 - step * 24 - 10)
            tall = 0.9 + (0.1 if step in (2, 3) else 0) - (0.12 if step == 6 else 0)
            root = math.radians(158 - step * 24 - 22)
            tips += [(math.cos(tip + 0.12) * tall * 0.94, math.sin(tip + 0.12) * tall * 0.94), (math.cos(tip) * tall, math.sin(tip) * tall), (math.cos(root) * 0.66, math.sin(root) * 0.66)]

    crest = [*tips[:-1], *reversed(base)]
    # Outlines run in y and z here, so the plate is turned to face along the head.
    moved(plate("Pink", [(-a, b) for a, b in crest], 0.13, bevel=0.035, segments=2), turn=(0, 0, -90))
    moved(plate("PinkLight", [(-a * 1.04, b * 1.04 + 0.01) for a, b in crest], 0.06, bevel=0.02), turn=(0, 0, -90))


def medic_cap():
    """A medic's soft white cap, snug on the head, with a stubby peak and a red cross."""
    crown = [(0.22, 0.51, 0.6), (0.38, 0.465, 0.2), (0.5, 0.35, 0), (0.555, 0.18, 0), (0.565, 0.04, 0)]
    shell("White", [(0.0, 0.49, 1), (0.01, 0.51, 1), (0.1, 0.52, 0.9), *crown], front=0.07, back=-0.06)
    shell("WhiteDark", [(-0.02, 0.49, 1), (-0.01, 0.53, 1), (0.055, 0.53, 1), (0.065, 0.5, 1)], front=0.07, back=-0.06)
    plate("WhiteDark", [(-0.38, -0.34), (-0.36, -0.5), (-0.22, -0.68), (0, -0.74), (0.22, -0.68), (0.36, -0.5), (0.38, -0.34), (0, -0.44)], 0.045, 0.07, bevel=0.016, flat="z")
    wrapped("Cross", [(-15, 0.27), (-15, 0.19), (15, 0.19), (15, 0.27)], 0.49, 0.045)
    wrapped("Cross", [(-5, 0.335), (-5, 0.125), (5, 0.125), (5, 0.335)], 0.47, 0.066)
    turned("WhiteDark", [(0.545, 0.045), (0.59, 0.045), (0.605, 0.025)], 10, axis="z")
    # Narrower than the ears stick out.
    narrow((0.93, 1, 1))


def welding_mask():
    """A welder's mask, scorched, with a lit slit to see through, on a strap round the head."""
    wrapped("Iron", [(-78, 0.46), (-84, 0.0), (-64, -0.42), (-30, -0.66), (30, -0.66), (64, -0.42), (84, 0.0), (78, 0.46), (30, 0.56), (-30, 0.56)], 0.58, 0.07, bevel=0.025)
    wrapped("IronDark", [(-44, 0.3), (-44, -0.02), (44, -0.02), (44, 0.3)], 0.63, 0.06, bevel=0.018)
    wrapped("Ember", [(-36, 0.24), (-36, 0.05), (36, 0.05), (36, 0.24)], 0.675, 0.03, bevel=0.006)
    plate("IronDark", [(-0.035, -0.1), (0.035, -0.1), (0.05, -0.6), (-0.05, -0.6)], 0.05, -0.66, bevel=0.012)

    for angle in (-34, -24, 24, 34):
        wrapped("IronDark", [(angle - 2, -0.2), (angle - 2, -0.42), (angle + 2, -0.42), (angle + 2, -0.2)], 0.64, 0.02)

    shell("IronDark", [(0.14, 0.48, 0), (0.15, 0.51, 0), (0.27, 0.5, 0), (0.28, 0.46, 0)])

    for side in (0, 180):
        moved(turned("Chrome", [(0.56, 0.09), (0.68, 0.09), (0.71, 0.06)], 10), (0, -0.04, 0.18), (0, 0, side))


def air_tanks():
    """Two air tanks on a back plate, their valves joined by a hose over the shoulder."""
    box("Rubber", (0.34, 0.06, 0.36), (0, 0.23, 0.0), bevel=0.02)

    for side in (-1, 1):
        turned("Gold", [(-0.27, 0.07), (-0.25, 0.1), (-0.21, 0.115), (0.17, 0.115), (0.22, 0.1), (0.25, 0.06)], 14, (side * 0.125, 0.33, 0), "z")
        turned("Chrome", [(0.24, 0.035), (0.3, 0.035), (0.32, 0.055), (0.35, 0.055), (0.36, 0.03)], 10, (side * 0.125, 0.33, 0), "z")

        for height in (-0.12, 0.1):
            turned("Rubber", [(height - 0.03, 0.118), (height - 0.02, 0.127), (height + 0.02, 0.127), (height + 0.03, 0.118)], 14, (side * 0.125, 0.33, 0), "z")

        # A harness strap over each shoulder.
        bent("Webbing", round_corners([(side * 0.15, 0.22, 0.14), (side * 0.16, 0.06, 0.225), (side * 0.15, -0.16, 0.16), (side * 0.12, -0.215, -0.1)]), 0.026)

    bent("Rubber", round_corners([(-0.125, 0.33, 0.33), (0, 0.4, 0.38), (0.125, 0.33, 0.33)]), 0.02)
    bent("Rubber", round_corners([(0.125, 0.33, 0.34), (0.24, 0.16, 0.3), (0.2, -0.12, 0.2), (0.12, -0.22, 0.06)], 0.1), 0.02)


def backpack():
    """A soldier's pack: a flap and two buckles, pouches at its sides, a bedroll strapped on top."""
    box("Olive", (0.42, 0.24, 0.46), (0, 0.32, -0.02), bevel=0.06, segments=2)
    box("OliveDark", (0.44, 0.27, 0.15), (0, 0.325, 0.16), bevel=0.05, segments=2)
    box("Olive", (0.28, 0.08, 0.18), (0, 0.46, -0.11), bevel=0.03, segments=2)
    turned("Canvas", [(-0.29, 0.05), (-0.28, 0.09), (0.28, 0.09), (0.29, 0.05)], 12, (0, 0.33, 0.31))

    for side in (-1, 1):
        turned("LeatherDark", [(side * 0.15 - 0.02, 0.09), (side * 0.15 - 0.015, 0.1), (side * 0.15 + 0.015, 0.1), (side * 0.15 + 0.02, 0.09)], 12, (0, 0.33, 0.31))
        box("LeatherDark", (0.04, 0.03, 0.26), (side * 0.12, 0.46, 0.08), bevel=0.008)
        box("Gold", (0.055, 0.035, 0.045), (side * 0.12, 0.465, 0.02), bevel=0.01)
        box("OliveDark", (0.1, 0.17, 0.24), (side * 0.25, 0.32, -0.1), bevel=0.035, segments=2)
        bent("Webbing", round_corners([(side * 0.15, 0.22, 0.14), (side * 0.16, 0.06, 0.225), (side * 0.15, -0.16, 0.16), (side * 0.13, -0.215, -0.12)]), 0.026)

    # A tin mug hangs from the side.
    turned("Chrome", [(-0.05, 0.04), (0.04, 0.045), (0.05, 0.04)], 10, (0.3, 0.42, -0.2), "z")


def medic_bag():
    """A medic's red pack with a white cross and a roll of bandage on top."""
    box("Cross", (0.42, 0.22, 0.4), (0, 0.31, 0), bevel=0.06, segments=2)
    box("FireRedDark", (0.44, 0.24, 0.07), (0, 0.31, 0.05), bevel=0.025)
    box("White", (0.24, 0.05, 0.24), (0, 0.41, -0.04), bevel=0.02)
    cross("Cross", (0, 0.44, -0.04), 0.17)
    turned("White", [(-0.12, 0.05), (-0.11, 0.065), (0.11, 0.065), (0.12, 0.05)], 12, (0, 0.31, 0.25))
    bent("Rubber", round_corners([(-0.08, 0.31, 0.2), (-0.08, 0.31, 0.34), (0.08, 0.31, 0.34), (0.08, 0.31, 0.2)], 0.06), 0.016)

    for side in (-1, 1):
        bent("WhiteDark", round_corners([(side * 0.14, 0.22, 0.12), (side * 0.15, 0.06, 0.225), (side * 0.14, -0.16, 0.16), (side * 0.12, -0.215, -0.1)]), 0.024)


def spikes():
    """Studded leather over both shoulders, bristling with spikes, and a chain across the chest."""
    for side in (-1, 1):
        lean = side * 24
        moved(turned("Rubber", [(-0.02, 0.15), (0.0, 0.165), (0.05, 0.145), (0.09, 0.09), (0.105, 0.03)], 12, axis="z"), (side * 0.21, 0.02, 0.14), (0, lean, 0))
        moved(turned("Webbing", [(-0.03, 0.15), (-0.02, 0.175), (0.005, 0.175), (0.015, 0.15)], 12, axis="z"), (side * 0.21, 0.02, 0.14), (0, lean, 0))

        for along, back, tall in ((0, 0.0, 0.17), (0.07, -0.08, 0.12), (0.07, 0.08, 0.12), (-0.08, -0.06, 0.11), (-0.08, 0.07, 0.11)):
            spot = moved(turned("Chrome", [(0.05, 0.034), (0.075, 0.03), (0.075 + tall, 0)], 8, axis="z"), (side * along, back, 0))
            moved(spot, (side * 0.21, 0.02, 0.14), (0, lean, 0))

    for step in range(9):
        along = step / 8
        x = -0.16 + along * 0.3
        moved(turned("Chrome", [(-0.012, 0.022), (0, 0.03), (0.012, 0.022)], 8, axis="y"), (x, -0.225, 0.06 - math.sin(along * math.pi) * 0.09), (0, 0, 25 if step % 2 else -25))


def robe():
    """A ragged robe hanging in folds from the waist, belted with rope."""
    folds = 30

    def build(shape):
        rows = []

        for height, wide, deep in ((0.15, 0.3, 0.24), (0.02, 0.34, 0.28), (-0.2, 0.42, 0.36), (-0.4, 0.5, 0.44)):
            row = []

            for step in range(folds):
                angle = step / folds * math.tau
                fold = 1 + (0.09 if step % 2 else -0.04) * max(0, 0.15 - height) * 2
                torn = (0.09 * math.sin(step * 2.7) - 0.03 * (step % 3)) if height < -0.3 else 0
                row.append(shape.verts.new((math.sin(angle) * wide * fold, -math.cos(angle) * deep * fold + 0.02, height + torn)))

            rows.append(row)

        for near, far in zip(rows, rows[1:]):
            for step in range(folds):
                after = (step + 1) % folds
                shape.faces.new((near[step], near[after], far[after], far[step]))

    built("Shroud", build, crease=70)

    for lift, lean in ((0.11, 3), (0.075, -3)):
        moved(bent("Canvas", [(math.sin(step / 24 * math.tau) * 0.325, -math.cos(step / 24 * math.tau) * 0.265 + 0.02, 0) for step in range(24)], 0.022, 6, closed=True), (0, 0, lift), (0, lean, 0))

    for x, low in ((-0.05, -0.2), (0.02, -0.14)):
        bent("Canvas", [(0.0, -0.27, 0.09), (x, -0.31, -0.02), (x * 1.3, -0.36, low)], 0.018, 6)

    ball("Bone", 0.05, (0.12, -0.28, 0.03), 2)
    box("Bone", (0.05, 0.05, 0.04), (0.12, -0.29, -0.02), bevel=0.01)


def apron():
    """A butcher's leather apron bowed over a belly, stitched, strapped and stained."""
    wrapped("Leather", [(-34, 0.52), (-42, 0.2), (-58, 0.1), (-60, -0.5), (-50, -0.62), (50, -0.62), (60, -0.5), (58, 0.1), (42, 0.2), (34, 0.52)], 0.53, 0.04, bevel=0.012)
    wrapped("LeatherDark", [(-26, -0.12), (-24, -0.36), (24, -0.36), (26, -0.12)], 0.565, 0.03, bevel=0.01)
    wrapped("Blood", [(-14, 0.36), (-22, 0.24), (-10, 0.14), (-12, -0.02), (-4, 0.06), (4, -0.06), (8, 0.12), (20, 0.18), (12, 0.3), (2, 0.4)], 0.566, 0.012)
    wrapped("Blood", [(28, -0.2), (24, -0.34), (30, -0.46), (34, -0.38), (42, -0.42), (40, -0.24)], 0.566, 0.012)
    bent("LeatherDark", [(math.sin(step / 28 * math.tau) * 0.5, -math.cos(step / 28 * math.tau) * 0.52, 0.02) for step in range(28)], 0.032, 6, closed=True)

    for side in (-1, 1):
        bent("LeatherDark", round_corners([(side * 0.3, -0.49, 0.48), (side * 0.32, -0.3, 0.66), (side * 0.2, 0.2, 0.7), (side * 0.02, 0.5, 0.4)], 0.16), 0.03, 6)

    # Tools in the pocket.
    turned("Chrome", [(-0.2, 0.022), (0.06, 0.022), (0.07, 0.01)], 8, (-0.1, -0.6, 0), "z")
    turned("Wood", [(-0.2, 0.028), (0.02, 0.034), (0.04, 0.02)], 8, (0.08, -0.6, 0), "z")


def vest():
    """A padded vest with plates front and back, magazine pouches and a radio."""
    moved(turned("Webbing", [(-0.2, 0.29), (-0.19, 0.31), (0.12, 0.32), (0.18, 0.29), (0.2, 0.26)], 20, axis="z"), scale=(1, 0.72, 1))

    for side in (-1, 1):
        box("Navy", (0.34, 0.07, 0.27), (0, side * 0.225, 0.0), bevel=0.03, segments=2)
        bent("Webbing", round_corners([(side * 0.15, 0.2, 0.12), (side * 0.17, 0.0, 0.25), (side * 0.15, -0.2, 0.12)], 0.1), 0.045)

    for step in range(3):
        box("NavyDark", (0.09, 0.06, 0.13), (-0.11 + step * 0.11, -0.28, -0.07), bevel=0.018)

    box("White", (0.22, 0.02, 0.05), (0, -0.265, 0.075), bevel=0.006)
    box("White", (0.24, 0.02, 0.06), (0, 0.265, 0.06), bevel=0.006)
    box("Rubber", (0.06, 0.05, 0.12), (0.2, -0.22, 0.1), bevel=0.012)
    turned("Rubber", [(0.15, 0.008), (0.29, 0.006)], 6, (0.215, -0.22, 0), "z")


def embers():
    """Cracks of fire across a burned chest and back."""
    for facing in (0, 180):
        for path in (
            [(-0.2, 0.12), (-0.12, 0.05), (-0.13, -0.02), (-0.03, -0.08), (-0.05, -0.17)],
            [(-0.12, 0.05), (-0.02, 0.07), (0.05, 0.02), (0.16, 0.08)],
            [(0.05, 0.02), (0.08, -0.08), (0.17, -0.13)],
        ):
            points = [(x, -0.195 * math.sqrt(max(0.1, 1 - (x / 0.34) ** 2)), z) for x, z in path]
            moved(bent("Ember", points, [0.012, *[0.024] * (len(points) - 2), 0.01], 6), turn=(0, 0, facing))


def shield():
    """A riot shield bowed round whoever holds it, with a window to see through and a stripe."""
    def sheet(color, outline, away, thick, bevel):
        moved(wrapped(color, outline, 1.15 + away, thick, bevel=bevel), (0, 0.42, 0))

    sheet("Navy", [(-25, 0.32), (-27, 0.24), (-27, -0.7), (-23, -0.8), (23, -0.8), (27, -0.7), (27, 0.24), (25, 0.32)], 0, 0.045, 0.015)
    # Its frame, bolted round the edge.
    sheet("Iron", [(-28, 0.36), (-28, 0.27), (28, 0.27), (28, 0.36)], -0.01, 0.075, 0.018)
    sheet("Iron", [(-25, -0.74), (-24, -0.83), (24, -0.83), (25, -0.74)], -0.01, 0.075, 0.018)

    for side in (-1, 1):
        sheet("Iron", [(side * 28.5, 0.34), (side * 28.5, -0.74), (side * 26, -0.78), (side * 26, 0.34)], -0.01, 0.07, 0.015)

    sheet("NavyDark", [(-17, 0.23), (-17, -0.02), (17, -0.02), (17, 0.23)], 0.02, 0.05, 0.015)
    sheet("Visor", [(-15, 0.2), (-15, 0.01), (15, 0.01), (15, 0.2)], 0.05, 0.03, 0.006)
    sheet("White", [(-20, -0.13), (-20, -0.26), (20, -0.26), (20, -0.13)], 0.03, 0.025, 0.006)
    sheet("NavyDark", [(-16, -0.17), (-16, -0.22), (16, -0.22), (16, -0.17)], 0.04, 0.022, 0.004)
    # Handprints dragged down it.
    sheet("Blood", [(6, -0.34), (4, -0.46), (6, -0.62), (8, -0.52), (10, -0.68), (12, -0.5), (15, -0.56), (14, -0.38), (10, -0.32)], 0.035, 0.016, 0)
    sheet("Blood", [(-16, 0.06), (-18, -0.04), (-15, -0.12), (-13, 0.0)], 0.06, 0.03, 0)


def claws():
    """Long bone claws, hooked past the fingers."""
    for side in (-1, 0, 1):
        reach = 1.12 if side == 0 else 1.0
        bent("Bone", [(0.08, side * 0.055, 0.0), (0.18 * reach, side * 0.07, 0.025), (0.29 * reach, side * 0.08, 0.02), (0.38 * reach, side * 0.08, -0.03)], [0.03, 0.028, 0.019, 0.004], 6)


PIECES = {
    "helmet": (helmet, HEAD),
    "fireHelmet": (fire_helmet, HEAD),
    "riotHelmet": (riot_helmet, HEAD),
    "hood": (hood, HEAD),
    "mohawk": (mohawk, HEAD),
    "medicCap": (medic_cap, HEAD),
    "weldingMask": (welding_mask, HEAD),
    "airTanks": (air_tanks, BACK),
    "backpack": (backpack, BACK),
    "medicBag": (medic_bag, BACK),
    "spikes": (spikes, BACK),
    "robe": (robe, WAIST),
    "apron": (apron, BELLY),
    "vest": (vest, CHEST),
    "embers": (embers, CHEST),
    "shield": (shield, CHEST),
    "claws": (claws, HAND),
}


def main():
    folder, *names = sys.argv[sys.argv.index("--") + 1:]
    Path(folder).mkdir(parents=True, exist_ok=True)

    for name in names or PIECES:
        make, fit = PIECES[name]
        start()
        make()
        save(folder, name, fit)


main()
