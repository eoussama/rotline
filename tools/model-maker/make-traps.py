"""
Makes the defenses a supply crate sells, in the gun pack's style: a sentry turret, a spike strip, a
flame vent, a blade trap, a tesla coil, a rigged boombox and a mortar. What turns on its own is
saved apart from what it stands on, so the sprite baker can draw it from every side.

One unit is the kit's: a survivor stands 1.8 tall. Everything stands on the ground at the origin,
its front toward -y, but for a turret's gun, a mortar's tube and a trap's blades, which turn about
the origin where they're mounted. A gun and a tube point along x.

Run it with Blender, which brings its own Python; with names after the folder, only those are made:

    blender --background --python tools/model-maker/make-traps.py -- <output folder> [name ...]
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from shapes import ball, bent, box, coil, moved, plate, round_corners, save, screws, start, turned  # noqa: E402


def round_about(count, start_at=0.0):
    """Angles, in degrees, evenly round a circle."""
    return [start_at + step / count * 360 for step in range(count)]


def set_round(part, angle, out=0.0, lift=0.0):
    """Swings a part made pointing along x round the middle, so far out and up."""
    turn = math.radians(angle)

    return moved(part, (math.cos(turn) * out, math.sin(turn) * out, lift), (0, 0, angle))


def turret_base():
    """Three braced legs under a column, ringed in hazard yellow where the gun turns."""
    for angle in round_about(3, 90):
        set_round(plate("DarkMetal", [(0.08, 0.3), (0.1, 0.42), (0.2, 0.42), (0.56, 0.13), (0.6, 0.05), (0.5, 0.04)], 0.11, bevel=0.018), angle)
        set_round(plate("Olive", [(0.17, 0.36), (0.22, 0.4), (0.5, 0.18), (0.47, 0.13)], 0.14, bevel=0.015), angle)
        set_round(bent("LightMetal", [(0.08, 0, 0.14), (0.38, 0, 0.17)], 0.028), angle)
        set_round(turned("Black", [(0, 0.12), (0.03, 0.13), (0.06, 0.1), (0.08, 0.05)], 12, axis="z"), angle, 0.57)

    turned("DarkMetal", [(0.08, 0.1), (0.12, 0.14), (0.3, 0.14), (0.34, 0.18), (0.44, 0.18)], 16, axis="z")
    turned("Yellow", [(0.43, 0.2), (0.44, 0.22), (0.49, 0.22), (0.5, 0.2)], 20, axis="z")
    turned("Metal", [(0.49, 0.17), (0.56, 0.17), (0.57, 0.14)], 16, axis="z")
    # The battery it runs on, cabled to the column.
    box("Olive", (0.3, 0.2, 0.22), (0.36, -0.26, 0.13), bevel=0.03)
    box("Black", (0.32, 0.12, 0.05), (0.36, -0.26, 0.24), bevel=0.012)
    box("Ember", (0.05, 0.02, 0.05), (0.29, -0.365, 0.16), bevel=0.004)
    bent("Black", round_corners([(0.3, -0.24, 0.24), (0.24, -0.16, 0.36), (0.12, -0.12, 0.3)], 0.1), 0.022)


def turret_gun():
    """Twin shrouded barrels between armored cheeks, a drum on one side and a lit eye on top."""
    turned("Metal", [(0, 0.15), (0.04, 0.16), (0.1, 0.13)], 16, axis="z")
    plate("Olive", [(-0.4, 0.12), (-0.44, 0.3), (-0.34, 0.42), (0.2, 0.42), (0.34, 0.34), (0.34, 0.14), (0.26, 0.08), (-0.32, 0.08)], 0.26, bevel=0.03, segments=2)

    # Cheeks angled to turn blows aside, chipped yellow at their edges.
    for side in (-1, 1):
        plate("OliveDark", [(-0.26, 0.06), (-0.32, 0.36), (-0.22, 0.44), (0.16, 0.44), (0.42, 0.3), (0.42, 0.12), (0.3, 0.04)], 0.05, side * 0.18, bevel=0.018)
        plate("Yellow", [(0.24, 0.12), (0.3, 0.12), (0.22, 0.34), (0.16, 0.34)], 0.055, side * 0.182, bevel=0.006)
        plate("Yellow", [(0.34, 0.12), (0.4, 0.13), (0.34, 0.29), (0.28, 0.32)], 0.055, side * 0.182, bevel=0.006)

    screws("LightMetal", [(-0.22, 0.14), (-0.24, 0.34), (0.1, 0.12)], 0.205, 0.022)

    for side in (-1, 1):
        at = (0, side * 0.075, 0.24)
        turned("DarkMetal", [(0.3, 0.05), (0.32, 0.068), (0.38, 0.068), (0.4, 0.052)], 12, at)

        for step in range(4):
            x = 0.41 + step * 0.065
            turned("DarkMetal", [(x, 0.044), (x + 0.008, 0.062), (x + 0.036, 0.062), (x + 0.044, 0.044)], 12, at)

        turned("Metal", [(0.3, 0.04), (0.86, 0.036)], 12, at)
        turned("DarkMetal", [(0.8, 0.038), (0.82, 0.056), (0.93, 0.056), (0.95, 0.044), (0.95, 0.024), (0.88, 0.02)], 12, at)

    box("DarkMetal", (0.05, 0.25, 0.09), (0.7, 0, 0.24), bevel=0.014)
    # The drum, and the belt of brass it feeds in.
    turned("Black", [(-0.1, 0.14), (-0.08, 0.17), (0.08, 0.17), (0.1, 0.14)], 18, (-0.06, -0.31, 0.2), "y")
    turned("Olive", [(-0.12, 0.08), (-0.11, 0.1), (0.11, 0.1), (0.12, 0.08)], 14, (-0.06, -0.31, 0.2), "y")

    for step in range(6):
        turn = math.radians(20 + step * 26)
        moved(turned("Brass", [(-0.06, 0.018), (0.03, 0.018), (0.06, 0.006)], 8, axis="y"), (-0.06 + math.cos(turn) * 0.19, -0.25, 0.22 + math.sin(turn) * 0.2))

    # Its eye, on a stalk of a sight, and an aerial.
    box("Black", (0.2, 0.13, 0.11), (-0.02, 0.0, 0.48), bevel=0.022)
    turned("DarkMetal", [(0.07, 0.05), (0.12, 0.052), (0.13, 0.042)], 12, (0, 0, 0.485))
    ball("Ember", 0.04, (0.12, 0, 0.485), 2)
    bent("Black", [(-0.3, 0.08, 0.4), (-0.34, 0.09, 0.62), (-0.4, 0.09, 0.78)], [0.014, 0.01, 0.007], 6)
    ball("Red", 0.022, (-0.4, 0.09, 0.79), 1)

    # Cooling fins behind.
    for step in range(4):
        box("DarkMetal", (0.028, 0.2, 0.2), (-0.45 - step * 0.045, 0, 0.23), bevel=0.008)

    box("Black", (0.18, 0.12, 0.1), (-0.5, 0, 0.23), bevel=0.02)


def spikes():
    """Steel bars bolted into a frame and set with rows of raked spikes, striped at both ends."""
    half = 1.14

    for y in (-0.36, 0, 0.36):
        box("DarkMetal", (half * 2, 0.13, 0.06), (0, y, 0.04), bevel=0.014)

    for x in (-1.06, -0.36, 0.36, 1.06):
        box("Metal", (0.12, 0.92, 0.05), (x, 0, 0.05), bevel=0.012)
        [turned("LightMetal", [(0.07, 0.034), (0.1, 0.03)], 6, (x, y, 0), "z") for y in (-0.36, 0, 0.36)]

    for x in (-1, 1):
        box("Yellow", (0.2, 0.96, 0.075), (x * 1.08, 0, 0.055), bevel=0.016)

        for step in range(4):
            moved(plate("Black", [(-0.09, -0.05), (0.09, 0.02), (0.09, 0.1), (-0.09, 0.03)], 0.012, flat="z", bevel=0.002), (x * 1.08, -0.36 + step * 0.22, 0.095))

    for row, y in enumerate((-0.36, 0, 0.36)):
        for step in range(8):
            x = -0.84 + step * 0.24 + (0.08 if row % 2 else -0.02)

            if abs(x) > 0.92:
                continue

            spike = turned("Steel", [(0, 0.055), (0.03, 0.052), (0.34, 0)], 6, axis="z")
            moved(spike, (x, y, 0.06), (14 if step % 2 else -14, 10 if (step + row) % 2 else -10, 0))
            turned("DarkMetal", [(0.05, 0.075), (0.09, 0.07), (0.1, 0.05)], 8, (x, y, 0), "z")

    # What it's caught already.
    for x, y in ((-0.3, -0.02), (0.55, 0.32), (0.16, -0.34)):
        ball("Blood", 0.07, (x, y, 0.075), 2, (1.4, 1, 0.35))


def vent(lit):
    """An iron grate over a burner, striped at its corners and fed by a gas bottle."""
    rim = [(math.cos(math.radians(angle)) * 0.54, math.sin(math.radians(angle)) * 0.54) for angle in round_about(8, 22.5)]
    plate("DarkMetal", rim, 0.12, 0.06, bevel=0.03, flat="z")
    plate("Black", [(x * 0.78, y * 0.78) for x, y in rim], 0.03, 0.12, bevel=0.0, flat="z")
    plate("Ember" if lit else "RedDark", [(x * 0.7, y * 0.7) for x, y in rim], 0.02, 0.128, bevel=0.0, flat="z")

    for step in range(7):
        y = -0.33 + step * 0.11
        reach = min(0.4, 0.54 - abs(y) * 0.55)
        box("Metal", (reach * 2, 0.05, 0.05), (0, y, 0.155), bevel=0.012, turn=(24, 0, 0))

    box("LightMetal", (0.07, 0.8, 0.05), (0, 0, 0.18), bevel=0.012)

    for angle in round_about(4, 45):
        set_round(box("Yellow", (0.09, 0.3, 0.05), (0, 0, 0), bevel=0.012), angle, 0.45, 0.125)
        set_round(box("Black", (0.095, 0.07, 0.052), (0, 0, 0), bevel=0.004), angle, 0.45, 0.127)

    for angle in round_about(4, 0):
        set_round(turned("LightMetal", [(0.1, 0.035), (0.15, 0.03)], 6, axis="z"), angle, 0.47)

    # The bottle, and the hose into the burner.
    turned("Red", [(-0.2, 0.05), (-0.18, 0.09), (-0.14, 0.105), (0.14, 0.105), (0.19, 0.08), (0.22, 0.03)], 14, (0.0, 0.52, 0.11))
    turned("Brass", [(0.2, 0.03), (0.27, 0.03), (0.28, 0.045), (0.31, 0.045)], 8, (0.0, 0.52, 0.11))
    turned("WhiteDark", [(-0.05, 0.106), (-0.045, 0.109), (0.045, 0.109), (0.05, 0.106)], 14, (0.0, 0.52, 0.11))
    bent("Black", round_corners([(0.3, 0.52, 0.11), (0.42, 0.5, 0.12), (0.42, 0.3, 0.1)], 0.1), 0.022)

    if lit:
        for x, y, tall in ((-0.24, -0.16, 0.3), (-0.06, 0.1, 0.46), (0.14, -0.12, 0.38), (0.28, 0.12, 0.28), (-0.2, 0.2, 0.26), (0.04, -0.24, 0.26)):
            turned("Ember", [(0.12, 0.05), (0.16, 0.08), (0.12 + tall * 0.5, 0.055), (0.12 + tall, 0)], 7, (x, y, 0), "z")
            turned("Flame", [(0.12, 0.03), (0.15, 0.05), (0.12 + tall * 0.35, 0.034), (0.12 + tall * 0.62, 0)], 7, (x, y - 0.05, 0), "z")


def blade_base():
    """A squat motor bolted down on four feet, striped round its rim, an axle on top."""
    turned("DarkMetal", [(0.02, 0.36), (0.06, 0.4), (0.16, 0.4), (0.22, 0.34), (0.3, 0.3), (0.34, 0.22)], 20, axis="z")

    for step, angle in enumerate(round_about(12)):
        set_round(box("Yellow" if step % 2 else "Black", (0.04, 0.2, 0.08), (0, 0, 0), bevel=0.008), angle, 0.39, 0.11)

    for angle in round_about(4, 45):
        set_round(plate("Metal", [(0.28, 0.02), (0.28, 0.14), (0.38, 0.12), (0.56, 0.06), (0.58, 0.0)], 0.16, bevel=0.018), angle)
        set_round(turned("LightMetal", [(0.05, 0.036), (0.1, 0.03)], 6, axis="z"), angle, 0.5)

    for angle in round_about(8):
        set_round(box("Black", (0.02, 0.05, 0.05), (0, 0, 0), bevel=0.006), angle, 0.315, 0.26)

    turned("LightMetal", [(0.32, 0.1), (0.42, 0.09), (0.44, 0.07)], 12, axis="z")


def blades():
    """Four hooked blades on a spiked hub, ground sharp along the edge that leads."""
    for angle in round_about(4):
        outline = [(0.08, -0.09), (0.34, -0.13), (0.62, -0.06), (0.84, 0.14), (0.68, 0.09), (0.42, 0.07), (0.08, 0.08)]
        edge = [(0.3, -0.135), (0.62, -0.068), (0.86, 0.16), (0.63, -0.012), (0.34, -0.085)]
        set_round(plate("Steel", outline, 0.05, 0.0, bevel=0.012, flat="z"), angle)
        set_round(plate("Edge", edge, 0.056, 0.0, bevel=0.01, flat="z"), angle)
        set_round(box("DarkMetal", (0.2, 0.13, 0.08), (0, 0, 0), bevel=0.016), angle, 0.2)
        set_round(turned("LightMetal", [(0.03, 0.03), (0.06, 0.026)], 6, axis="z"), angle, 0.22)
        set_round(ball("Blood", 0.05, (0, 0, 0), 2, (1.7, 0.8, 0.3)), angle, 0.55 if angle < 180 else 0.68, 0.024)

    turned("DarkMetal", [(-0.05, 0.12), (-0.03, 0.15), (0.05, 0.15), (0.1, 0.1)], 14, axis="z")
    turned("Red", [(0.08, 0.1), (0.12, 0.09), (0.15, 0.05), (0.2, 0)], 10, axis="z")


def tesla(lit):
    """A coil wound in copper between ceramic rings, a fat steel ring round its crown."""
    glow = "Spark" if lit else "Steel"
    plate("DarkMetal", [(math.cos(math.radians(angle)) * 0.44, math.sin(math.radians(angle)) * 0.44) for angle in round_about(8, 22.5)], 0.12, 0.08, bevel=0.03, flat="z")

    for angle in round_about(4, 45):
        set_round(box("Yellow", (0.06, 0.2, 0.08), (0, 0, 0), bevel=0.012), angle, 0.41, 0.09)
        set_round(plate("Metal", [(0.1, 0.12), (0.1, 0.46), (0.15, 0.46), (0.36, 0.14)], 0.05, bevel=0.012), angle)

    for step in range(3):
        turned("Ceramic", [(0.14 + step * 0.08, 0.14), (0.16 + step * 0.08, 0.22 - step * 0.02), (0.2 + step * 0.08, 0.22 - step * 0.02), (0.22 + step * 0.08, 0.14)], 18, axis="z")

    turned("DarkMetal", [(0.3, 0.09), (1.2, 0.075)], 14, axis="z")
    moved(coil("Copper", 0.4, 1.02, 0.12, 0.034, 9), turn=(0, -90, 0))

    for step in range(2):
        turned("Ceramic", [(1.04 + step * 0.07, 0.09), (1.05 + step * 0.07, 0.17), (1.09 + step * 0.07, 0.17), (1.1 + step * 0.07, 0.09)], 16, axis="z")

    bent("LightMetal", [(math.cos(math.radians(angle)) * 0.24, math.sin(math.radians(angle)) * 0.24, 1.26) for angle in round_about(24)], 0.075, 10, closed=True)

    for angle in round_about(3, 90):
        set_round(box("DarkMetal", (0.22, 0.05, 0.035), (0, 0, 0), bevel=0.01), angle, 0.12, 1.26)

    turned("DarkMetal", [(1.18, 0.07), (1.32, 0.05), (1.36, 0.03)], 12, axis="z")
    ball(glow, 0.1, (0, 0, 1.44), 2)
    # The box that charges it, its dial lit.
    box("Black", (0.24, 0.16, 0.26), (0.3, -0.28, 0.2), bevel=0.025)
    box("Spark" if lit else "FrostDark", (0.14, 0.02, 0.07), (0.3, -0.365, 0.25), bevel=0.006)
    bent("Black", round_corners([(0.3, -0.24, 0.33), (0.24, -0.14, 0.46), (0.08, -0.08, 0.42)], 0.1), 0.022)

    if lit:
        for step, angle in enumerate(round_about(6, 15)):
            out = 0.36 + 0.06 * (step % 3)
            path = [(0.29, 0, 1.26), (0.29 + out * 0.3, 0.05, 1.32), (0.29 + out * 0.6, -0.04, 1.24), (0.29 + out, 0.02, 1.32 - 0.05 * (step % 2))]
            set_round(bent("Spark", path, [0.024, 0.02, 0.016, 0.004], 4), angle)


def boombox(beat):
    """A boombox on a crate, turned up loud, with sticks of dynamite taped round the back."""
    push = 0.035 if beat else 0.0

    # The crate, slatted.
    for z in (0.06, 0.18, 0.3):
        for side in (-1, 1):
            box("Wood", (0.74, 0.04, 0.09), (0, side * 0.2, z), bevel=0.01)
            box("Wood", (0.04, 0.4, 0.09), (side * 0.35, 0, z), bevel=0.01)

    for x in (-1, 1):
        for y in (-1, 1):
            box("DarkWood", (0.06, 0.06, 0.36), (x * 0.33, y * 0.18, 0.18), bevel=0.01)

    box("Wood", (0.76, 0.44, 0.03), (0, 0, 0.36), bevel=0.008)
    # The box itself: two cones, a tape deck and a row of lights.
    box("MainLight", (1.06, 0.26, 0.5), (0, 0, 0.64), bevel=0.05, segments=2)
    box("Chrome", (1.08, 0.2, 0.05), (0, 0, 0.88), bevel=0.012)
    box("Chrome", (0.98, 0.02, 0.42), (0, -0.13, 0.62), bevel=0.008)

    for side in (-1, 1):
        at = (side * 0.32, -0.13 - push, 0.6)
        turned("Black", [(-0.03, 0.17), (0.0, 0.18), (0.06, 0.18)], 20, at, "y")
        turned("Red" if beat else "RedDark", [(-0.035, 0.14), (-0.02, 0.145), (0.05, 0.145)], 20, at, "y")
        turned("Black", [(-0.05, 0.07), (-0.02, 0.11), (0.05, 0.11)], 16, at, "y")
        turned("Chrome", [(-0.065, 0.02), (-0.05, 0.045), (0.02, 0.05)], 12, at, "y")

    box("Black", (0.24, 0.03, 0.16), (0, -0.145, 0.58), bevel=0.01)
    [turned("WhiteDark", [(-0.165, 0.028), (-0.14, 0.03)], 8, (x, 0, 0.58), "y") for x in (-0.05, 0.05)]

    for step in range(5):
        lively = (step + (2 if beat else 0)) % 3 != 0
        box("Grave" if lively else "OliveDark", (0.035, 0.025, 0.05), (-0.1 + step * 0.05, -0.145, 0.76), bevel=0.004)

    bent("Black", round_corners([(-0.44, 0, 0.88), (-0.44, 0, 1.08), (0.44, 0, 1.08), (0.44, 0, 0.88)], 0.1), 0.03)
    bent("Chrome", [(0.4, 0.08, 0.9), (0.62, 0.1, 1.38)], [0.014, 0.007], 6)
    ball("Chrome", 0.02, (0.62, 0.1, 1.39), 1)

    # The surprise.
    for step in range(5):
        turned("Red", [(0.44, 0.052), (0.46, 0.06), (0.84, 0.06), (0.86, 0.052)], 10, (-0.24 + step * 0.12, 0.19, 0), "z")

    for z in (0.54, 0.76):
        box("Black", (0.64, 0.14, 0.045), (0, 0.19, z), bevel=0.01)

    bent("Canvas", round_corners([(0, 0.19, 0.86), (0.04, 0.2, 0.98), (0.14, 0.12, 0.96), (0.16, 0.05, 0.9)], 0.06), 0.014, 6)


def mortar_base():
    """A round plate dug in at the heel, a crate of shells beside it."""
    turned("DarkMetal", [(0.0, 0.42), (0.03, 0.44), (0.07, 0.42), (0.09, 0.3)], 18, axis="z")

    for angle in round_about(6):
        set_round(plate("Metal", [(0.12, 0.08), (0.12, 0.14), (0.4, 0.09), (0.4, 0.06)], 0.04, bevel=0.008), angle)

    turned("LightMetal", [(0.06, 0.13), (0.16, 0.13), (0.2, 0.09)], 14, axis="z")
    box("Olive", (0.34, 0.26, 0.2), (0.5, 0.22, 0.1), bevel=0.02)
    box("OliveDark", (0.36, 0.28, 0.05), (0.5, 0.22, 0.05), bevel=0.012)

    for x in (-0.1, 0, 0.1):
        turned("Metal", [(0.12, 0.045), (0.24, 0.045), (0.32, 0.02), (0.34, 0)], 10, (0.5 + x, 0.18, 0), "z")
        turned("Yellow", [(0.21, 0.046), (0.215, 0.049), (0.24, 0.049), (0.245, 0.046)], 10, (0.5 + x, 0.18, 0), "z")
        turned("Metal", [(0.12, 0.045), (0.24, 0.045), (0.32, 0.02), (0.34, 0)], 10, (0.5 + x, 0.28, 0), "z")


def mortar_tube():
    """A stout tube leaning on two legs, banded in yellow, a sight on its flank."""
    lean = -56
    rings = [(0, 0.07), (0.03, 0.12), (0.1, 0.135), (0.16, 0.12), (0.2, 0.105), (0.8, 0.1), (0.84, 0.125), (0.94, 0.125), (0.96, 0.11), (0.96, 0.078), (0.7, 0.07)]
    moved(turned("Olive", rings, 16), (0, 0, 0.06), (0, lean, 0))
    moved(turned("Black", [(0.88, 0.0), (0.89, 0.075)], 16), (0, 0, 0.06), (0, lean, 0))

    for along in (0.34, 0.6):
        moved(turned("Yellow" if along > 0.5 else "OliveDark", [(along, 0.1), (along + 0.01, 0.116), (along + 0.06, 0.116), (along + 0.07, 0.1)], 16), (0, 0, 0.06), (0, lean, 0))

    # The legs brace it from in front, where it points.
    collar = (math.cos(math.radians(56)) * 0.62, math.sin(math.radians(56)) * 0.62 + 0.06)

    for side in (-1, 1):
        bent("Metal", [(collar[0] + 0.06, side * 0.08, collar[1]), (0.66, side * 0.3, 0.05)], [0.032, 0.026], 8)
        turned("Black", [(0, 0.075), (0.03, 0.075), (0.05, 0.05)], 10, (0.67, side * 0.3, 0), "z")

    bent("LightMetal", [(0.52, -0.2, 0.26), (0.52, 0.2, 0.26)], 0.02, 6)
    box("Black", (0.1, 0.06, 0.12), (0.2, -0.15, 0.5), bevel=0.014)
    turned("DarkMetal", [(0.0, 0.03), (0.14, 0.034)], 10, (0.18, -0.19, 0.54))


MODELS = {
    "turretBase": turret_base,
    "turretGun": turret_gun,
    "spikes": spikes,
    "vent": lambda: vent(False),
    "ventLit": lambda: vent(True),
    "bladeBase": blade_base,
    "blades": blades,
    "tesla": lambda: tesla(False),
    "teslaLit": lambda: tesla(True),
    "boombox": lambda: boombox(False),
    "boomboxBeat": lambda: boombox(True),
    "mortarBase": mortar_base,
    "mortarTube": mortar_tube,
}


def main():
    folder, *names = sys.argv[sys.argv.index("--") + 1:]
    Path(folder).mkdir(parents=True, exist_ok=True)

    for name in names or MODELS:
        start()
        MODELS[name]()
        save(folder, name)


main()
