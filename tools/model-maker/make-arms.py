"""
Makes the weapons no pack has, in the packs' style: parts taken off the gun pack's own models and
finished with new ones shaped to match, saved as one .glb each for the sprite baker.

A gun's barrel runs along x with its top up and its grip at the origin. A blade's length runs along
x with its edge up.

Run it with Blender, which brings its own Python; with names after the folders, only those are made:

    blender --background --python tools/model-maker/make-arms.py -- <gun pack folder> <output folder> [name ...]
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from shapes import ball, bent, blade, box, coil, moved, plate, rail, round_corners, save, saw, screws, start, taken, tube, turned  # noqa: E402

GUNS = ""


def sweeper():
    """A stubby automatic shotgun: a wide barrel, a shell drum as big as a plate, shells on its side."""
    # Its frame, grip, folding stock and rail; the magazine, front sight and muzzle come off.
    taken(GUNS, "SubmachineGun_5", lambda part: part not in (0, 3, 6), {"Metal": "Metal", "Grey": "Black"})
    tube("DarkMetal", 2.7, 3.62, 0.15, (0, 0.6))
    turned("Metal", [(3.5, 0.15), (3.54, 0.2), (3.66, 0.2), (3.7, 0.17), (3.78, 0.17), (3.82, 0.2), (3.94, 0.2), (3.97, 0.17), (3.97, 0.115), (3.8, 0.11)], 14, (0, 0, 0.6))
    tube("Metal", 2.8, 3.45, 0.075, (0, 0.38), 10)
    box("Black", (0.09, 0.2, 0.42), (3.4, 0, 0.5))
    # The drum, ribbed round its rim, with a red cap on its spindle.
    box("DarkMetal", (0.4, 0.2, 0.42), (0.86, 0, 0.16), bevel=0.03)
    turned("Black", [(-0.27, 0.42), (-0.22, 0.52), (-0.08, 0.52), (-0.06, 0.49), (0.06, 0.49), (0.08, 0.52), (0.22, 0.52), (0.27, 0.42)], 20, (0.9, 0, -0.42), "y")
    turned("Red", [(-0.32, 0.12), (-0.3, 0.17), (0.3, 0.17), (0.32, 0.12)], 12, (0.9, 0, -0.42), "y")

    for step in range(8):
        angle = step / 8 * math.tau
        turned("Metal", [(-0.29, 0.05), (0.29, 0.05)], 8, (0.9 + math.cos(angle) * 0.31, 0, -0.42 + math.sin(angle) * 0.31), "y")

    # Spare shells in a rack on its flanks.
    for side in (-1, 1):
        box("Black", (0.78, 0.05, 0.12), (0.62, side * 0.18, 0.66), bevel=0.012)

        for step in range(5):
            x = 0.32 + step * 0.15
            turned("Red", [(0.5, 0.05), (0.52, 0.058), (0.76, 0.058), (0.78, 0.045)], 10, (x, side * 0.235, 0.02), "z")
            turned("Brass", [(0.42, 0.064), (0.44, 0.064), (0.445, 0.058), (0.51, 0.058)], 10, (x, side * 0.235, 0.02), "z")

    plate("Red", [(1.36, 0.33), (2.6, 0.33), (2.6, 0.27), (2.5, 0.22), (1.46, 0.22), (1.36, 0.27)], 0.24)


def ripper():
    """A shop-built saw launcher: an orange body forking round the next blade, spares on its back."""
    taken(GUNS, "SubmachineGun_5", lambda part: part == 9, {"Metal": "DarkMetal"}, at=(-0.02, 0, 0.02))
    taken(GUNS, "Bullpup_2", lambda part: part in (8, 9, 31), {"MainDark": "Black", "Main": "Metal"})
    plate("Orange", [(-0.36, 0.38), (-0.4, 0.72), (-0.24, 0.9), (0.95, 0.9), (1.18, 0.78), (1.42, 0.74), (1.42, 0.44), (1.2, 0.34), (0.4, 0.34)], 0.36, bevel=0.045)
    plate("OrangeDark", [(-0.2, 0.46), (-0.2, 0.62), (0.55, 0.62), (0.68, 0.46)], 0.4, bevel=0.02)
    plate("DarkMetal", [(0.42, 0.36), (1.3, 0.4), (1.3, 0.24), (1.12, 0.14), (0.62, 0.14)], 0.3, bevel=0.03)
    screws("LightMetal", [(-0.24, 0.76), (0.86, 0.8), (1.26, 0.6), (0.86, 0.44)], 0.18, 0.04)
    # The fork the blade runs in, its arms chamfered to the tips.
    for side in (-1, 1):
        plate("DarkMetal", [(1.2, side * 0.12), (1.36, side * 0.3), (2.0, side * 0.86), (2.66, side * 0.86), (2.78, side * 0.76), (2.05, side * 0.72), (1.5, side * 0.12)], 0.12, 0.6, bevel=0.02, flat="z")
        box("Orange", (0.42, 0.13, 0.15), (2.34, side * 0.8, 0.6), bevel=0.02)

    box("DarkMetal", (0.9, 0.16, 0.09), (1.72, 0, 0.53), bevel=0.02)
    saw("Steel", "Edge", 0.56, 0.05, 18, (2.14, 0, 0.65))
    # The motor that spins it, and the stack of spares.
    turned("DarkMetal", [(0, 0.2), (0.05, 0.22), (0.09, 0.18), (0.13, 0.22), (0.17, 0.18), (0.21, 0.22), (0.25, 0.18), (0.3, 0.2), (0.34, 0.12)], 14, (1.02, 0, 0.84), "z")

    for step in range(3):
        saw("Steel" if step % 2 == 0 else "LightMetal", "Edge", 0.3, 0.035, 14, (0.25, 0, 0.96 + step * 0.075), "Black")

    bent("Black", round_corners([(1.02, 0.12, 0.95), (1.1, 0.27, 0.95), (1.5, 0.27, 0.86), (1.62, 0.1, 0.6)]), 0.032)


def cryo_gun():
    """A frosted shell round a glowing tank of cold, hoses down to a finned nozzle."""
    taken(GUNS, "AssaultRifle2_4", lambda part: part in (0, 4, 5, 6, 8), {"Main": "FrostDark", "MainDark": "Black"}, at=(0.04, 0, 0))
    plate("Frost", [(-0.24, 0.36), (-0.24, 0.66), (-0.1, 0.76), (1.3, 0.76), (1.62, 0.64), (1.62, 0.42), (1.4, 0.3), (0.62, 0.3), (0.5, 0.18), (-0.1, 0.18)], 0.32, bevel=0.045)
    plate("FrostDark", [(0.66, 0.34), (1.46, 0.34), (1.5, 0.22), (1.36, 0.12), (0.78, 0.12)], 0.26, bevel=0.03)
    plate("FrostDark", [(-0.06, 0.4), (-0.06, 0.54), (1.1, 0.54), (1.22, 0.4)], 0.345, bevel=0.015)
    screws("LightMetal", [(-0.12, 0.66), (1.28, 0.62)], 0.16, 0.035)
    # The tank along its back, held by two straps.
    turned("Ice", [(-0.22, 0), (-0.2, 0.12), (-0.1, 0.2), (0.02, 0.225), (1.02, 0.225), (1.14, 0.2), (1.22, 0.12), (1.24, 0)], 16, (0, 0, 1.0))

    for x in (0.08, 0.92):
        turned("DarkMetal", [(x - 0.07, 0.235), (x - 0.05, 0.255), (x + 0.05, 0.255), (x + 0.07, 0.235)], 16, (0, 0, 1.0))
        box("DarkMetal", (0.12, 0.2, 0.16), (x, 0, 0.78))

    turned("LightMetal", [(-0.38, 0.06), (-0.36, 0.09), (-0.28, 0.09), (-0.26, 0.05), (-0.2, 0.05)], 8, (0, 0, 1.0))
    turned("LightMetal", [(1.2, 0.07), (1.34, 0.07), (1.36, 0.05)], 8, (0, 0, 1.0))
    # The nozzle: a cone between cooling fins.
    turned("DarkMetal", [(1.58, 0.13), (1.6, 0.15), (2.2, 0.12), (2.3, 0.12)], 14, (0, 0, 0.54))

    for step in range(4):
        x = 1.72 + step * 0.14
        turned("Frost", [(x, 0.13), (x, 0.235 - step * 0.012), (x + 0.05, 0.235 - step * 0.012), (x + 0.05, 0.13)], 16, (0, 0, 0.54))

    turned("Ice", [(2.27, 0.12), (2.3, 0.15), (2.36, 0.15), (2.39, 0.12)], 14, (0, 0, 0.54))
    turned("FrostDark", [(2.36, 0.1), (2.4, 0.14), (2.66, 0.23), (2.7, 0.23), (2.7, 0.19), (2.5, 0.09)], 14, (0, 0, 0.54))

    for side in (-1, 1):
        bent("Black", round_corners([(1.3, side * 0.03, 1.0), (1.52, side * 0.14, 1.0), (1.72, side * 0.24, 0.84), (1.7, side * 0.15, 0.6)], 0.16), 0.036)


def arc_caster():
    """A rod wound in copper between a battery and two live prongs."""
    taken(GUNS, "AssaultRifle2_4", lambda part: part in (0, 3, 4, 5, 6, 8, 9, 10), {"Main": "Yellow", "MainDark": "Black", "MainLight": "DarkMetal"})
    # The battery where a magazine would go, its charge showing.
    plate("Black", [(0.52, 0.28), (1.0, 0.28), (1.06, -0.42), (0.58, -0.42)], 0.24, bevel=0.03)
    plate("Yellow", [(0.5, -0.36), (1.12, -0.36), (1.13, -0.52), (0.51, -0.52)], 0.28, bevel=0.03)

    for step in range(3):
        box("Spark", (0.3, 0.26, 0.07), (0.8, 0, -0.18 + step * 0.13), bevel=0.01)

    # The rod: ceramic insulators at both ends of the winding.
    tube("DarkMetal", 1.08, 2.62, 0.085, (0, 0.62), 12)

    for x in (1.14, 2.24):
        for step in range(3):
            at = x + step * 0.09
            turned("Ceramic", [(at, 0.1), (at + 0.015, 0.2 - 0.015 * step), (at + 0.055, 0.2 - 0.015 * step), (at + 0.07, 0.1)], 16, (0, 0, 0.62))

    coil("Copper", 1.44, 2.2, 0.15, 0.036, 9, (0, 0.62))
    bent("Black", round_corners([(1.0, 0, 0.12), (1.3, 0, 0.2), (1.5, 0, 0.36), (1.52, 0, 0.52)]), 0.036)
    # The prongs bow out, then lean in at their tips.
    turned("DarkMetal", [(2.5, 0.12), (2.54, 0.16), (2.68, 0.16), (2.72, 0.12)], 12, (0, 0, 0.62))

    for side in (-1, 1):
        bent("Steel", round_corners([(2.6, side * 0.06, 0.62), (2.72, side * 0.3, 0.62), (3.1, side * 0.32, 0.62), (3.34, side * 0.14, 0.62)], 0.12), [0.06] * 6 + [0.05] * 3 + [0.028])
        ball("Brass", 0.06, (3.35, side * 0.14, 0.62))
        bent("Steel", round_corners([(2.6, 0, 0.62 + side * 0.06), (2.7, 0, 0.62 + side * 0.24), (2.96, 0, 0.62 + side * 0.26), (3.1, 0, 0.62 + side * 0.16)], 0.1), [0.045] * 9 + [0.02])

    ball("Spark", 0.13, (3.02, 0, 0.62), 1, crease=10)


def vortex():
    """A cage of claws round a violet heart, on a body heavy enough to need two hands."""
    taken(GUNS, "Bullpup_2", lambda part: part not in (0, 3, 6, 10) and not 11 <= part <= 28, {"Main": "Violet", "MainDark": "Black", "MainLight": "VioletDark"})
    plate("VioletDark", [(-0.5, 0.94), (-0.36, 1.12), (1.5, 1.12), (1.72, 0.94)], 0.2, bevel=0.03)

    for step in range(4):
        box("Void", (0.2, 0.215, 0.06), (0.0 + step * 0.36, 0, 1.04), bevel=0.012)

    plate("Black", [(1.0, 0.42), (2.0, 0.42), (1.9, 0.22), (1.2, 0.22)], 0.24, bevel=0.03)
    # The collar the claws grow from, with the ring that holds the heart.
    turned("DarkMetal", [(2.2, 0.2), (2.24, 0.3), (2.34, 0.34), (2.52, 0.34), (2.58, 0.28), (2.66, 0.28)], 18, (0, 0, 0.78))
    turned("Void", [(2.4, 0.33), (2.42, 0.375), (2.48, 0.375), (2.5, 0.33)], 18, (0, 0, 0.78))
    ball("Void", 0.25, (3.02, 0, 0.78), 2)

    for step in range(4):
        angle = math.radians(45 + step * 90)
        path = round_corners([(2.5, 0.24), (2.72, 0.48), (3.2, 0.46), (3.52, 0.2)], 0.16)
        path = [(2.5, 0.24), (2.62, 0.38), (2.78, 0.47), (2.98, 0.5), (3.18, 0.46), (3.36, 0.36), (3.52, 0.2)]
        bent("Metal", [(x, math.cos(angle) * out, 0.78 + math.sin(angle) * out) for x, out in path], [0.075, 0.08, 0.08, 0.075, 0.065, 0.05, 0.02])
        ball("Black", 0.1, (2.62, math.cos(angle) * 0.37, 0.78 + math.sin(angle) * 0.37), 1)

    for side in (-1, 1):
        bent("Black", round_corners([(1.7, side * 0.12, 0.9), (1.95, side * 0.22, 0.98), (2.3, side * 0.24, 0.94)]), 0.034)


def rocket_launcher():
    """A shoulder tube with a flared back, a sight on top and a fat red warhead out front."""
    tube("Olive", -1.1, 1.9, 0.2, (0, 0.68), 16)
    turned("OliveDark", [(-1.14, 0.2), (-1.1, 0.235), (-0.9, 0.235), (-0.86, 0.2)], 16, (0, 0, 0.68))
    turned("OliveDark", [(1.2, 0.2), (1.23, 0.23), (1.42, 0.23), (1.45, 0.2)], 16, (0, 0, 0.68))
    turned("Yellow", [(1.0, 0.2), (1.01, 0.208), (1.09, 0.208), (1.1, 0.2)], 16, (0, 0, 0.68))
    # Wrapped in canvas where the cheek rests.
    turned("Canvas", [(-0.5, 0.2), (-0.47, 0.222), (0.12, 0.222), (0.15, 0.2)], 16, (0, 0, 0.68))

    for x in (-0.3, -0.1):
        turned("Leather", [(x, 0.22), (x + 0.01, 0.23), (x + 0.05, 0.23), (x + 0.06, 0.22)], 16, (0, 0, 0.68))

    # The back flares out where the blast leaves.
    turned("DarkMetal", [(-1.1, 0.19), (-1.16, 0.15), (-1.3, 0.15), (-1.6, 0.3), (-1.68, 0.31), (-1.68, 0.26), (-1.36, 0.1)], 16, (0, 0, 0.68))
    turned("DarkMetal", [(1.86, 0.2), (1.89, 0.25), (2.0, 0.25), (2.04, 0.21), (2.04, 0.12)], 16, (0, 0, 0.68))
    # The warhead, a brass ring round its widest.
    turned("DarkMetal", [(1.98, 0.09), (2.12, 0.1), (2.16, 0.18)], 14, (0, 0, 0.68))
    turned("Red", [(2.12, 0.14), (2.22, 0.27), (2.44, 0.3), (2.62, 0.25), (2.86, 0.12), (2.94, 0.06)], 14, (0, 0, 0.68))
    turned("Brass", [(2.36, 0.29), (2.38, 0.312), (2.47, 0.312), (2.49, 0.285)], 14, (0, 0, 0.68))
    turned("Brass", [(2.92, 0.06), (2.94, 0.075), (3.02, 0.06), (3.06, 0)], 12, (0, 0, 0.68))
    # Two grips, a trigger between its guard, and a rest for the shoulder.
    plate("Black", [(-0.12, 0.46), (0.2, 0.46), (0.06, -0.12), (-0.02, -0.18), (-0.22, -0.14), (-0.24, -0.06)], 0.17, bevel=0.035)
    plate("DarkMetal", [(-0.24, 0.56), (0.98, 0.56), (0.92, 0.42), (-0.18, 0.42)], 0.2, bevel=0.03)
    bent("DarkMetal", round_corners([(0.18, 0, 0.43), (0.2, 0, 0.2), (0.46, 0, 0.2), (0.5, 0, 0.43)]), 0.026)
    box("LightMetal", (0.04, 0.05, 0.14), (0.3, 0, 0.35), bevel=0.01)
    plate("Black", [(0.68, 0.44), (0.92, 0.44), (0.88, -0.02), (0.82, -0.06), (0.7, -0.06), (0.66, 0.0)], 0.17, bevel=0.035)
    plate("Black", [(-0.98, 0.52), (-0.4, 0.52), (-0.46, 0.36), (-0.62, 0.3), (-0.98, 0.3)], 0.26, bevel=0.04)
    # The sight, off to one side of the tube, and the post out front it lines up with.
    box("DarkMetal", (0.5, 0.09, 0.09), (0.44, 0, 0.92), bevel=0.02)
    box("Black", (0.36, 0.17, 0.2), (0.42, 0, 1.05), bevel=0.03)
    box("Ice", (0.02, 0.11, 0.12), (0.605, 0, 1.06), bevel=0.006)
    box("Red", (0.1, 0.18, 0.05), (0.32, 0, 1.13), bevel=0.012)
    box("DarkMetal", (0.07, 0.06, 0.26), (1.33, 0, 1.0), bevel=0.012)
    screws("LightMetal", [(-0.1, 0.49), (0.6, 0.49)], 0.1, 0.03)


def minigun():
    """Six barrels turning in their clamps, a drum of shells slung under, and a bar to carry it by."""
    axis = (0, 0, 0.42)

    for step in range(6):
        angle = math.radians(step * 60)
        tube("Metal", 1.0, 3.12, 0.066, (math.cos(angle) * 0.165, 0.42 + math.sin(angle) * 0.165), 10, rim=0.014)
        turned("Black", [(3.13, 0.046), (3.125, 0.046), (3.125, 0)], 10, (0, math.cos(angle) * 0.165, 0.42 + math.sin(angle) * 0.165))

    turned("DarkMetal", [(1.0, 0.07), (3.02, 0.07), (3.05, 0.04)], 12, axis)

    for x, out in ((1.28, 0.265), (2.12, 0.255), (2.88, 0.265)):
        turned("DarkMetal", [(x, 0.09), (x, out - 0.02), (x + 0.02, out), (x + 0.1, out), (x + 0.12, out - 0.02), (x + 0.12, 0.09)], 18, axis)

    # The housing they turn in, with the motor behind and a red band round it.
    turned("Olive", [(0.1, 0.24), (0.16, 0.32), (0.86, 0.32), (0.98, 0.28), (1.1, 0.28), (1.14, 0.24), (1.14, 0.1)], 18, axis)
    turned("Red", [(0.72, 0.32), (0.73, 0.33), (0.81, 0.33), (0.82, 0.32)], 18, axis)
    turned("DarkMetal", [(-0.36, 0.12), (-0.33, 0.19), (-0.04, 0.19), (0.0, 0.25), (0.12, 0.25)], 16, axis)

    for step in range(3):
        x = -0.28 + step * 0.09
        turned("Black", [(x, 0.18), (x + 0.01, 0.21), (x + 0.04, 0.21), (x + 0.05, 0.18)], 16, axis)

    # The grip behind, its trigger, and the bar over the top.
    plate("Black", [(-0.26, 0.26), (0.04, 0.26), (-0.04, -0.3), (-0.12, -0.35), (-0.32, -0.31), (-0.34, -0.23)], 0.17, bevel=0.035)
    bent("DarkMetal", round_corners([(0.0, 0, 0.2), (0.04, 0, 0.0), (0.22, 0, 0.0), (0.24, 0, 0.18)]), 0.026)

    for x in (0.3, 0.98):
        plate("DarkMetal", [(x - 0.07, 0.68), (x + 0.07, 0.68), (x + 0.045, 1.0), (x - 0.045, 1.0)], 0.1, bevel=0.02)

    tube("Black", 0.2, 1.08, 0.062, (0, 0.98), 12)
    turned("DarkMetal", [(0.44, 0.06), (0.45, 0.072), (0.5, 0.072), (0.51, 0.06)], 12, (0, 0, 0.98))
    turned("DarkMetal", [(0.77, 0.06), (0.78, 0.072), (0.83, 0.072), (0.84, 0.06)], 12, (0, 0, 0.98))
    # The drum, ribbed round its rim, and the belt that climbs out of it.
    turned("OliveDark", [(-0.25, 0.32), (-0.21, 0.41), (-0.08, 0.41), (-0.06, 0.38), (0.06, 0.38), (0.08, 0.41), (0.21, 0.41), (0.25, 0.32)], 20, (0.62, 0, -0.26), "y")
    turned("DarkMetal", [(-0.29, 0.09), (-0.27, 0.13), (0.27, 0.13), (0.29, 0.09)], 12, (0.62, 0, -0.26), "y")
    box("DarkMetal", (0.34, 0.2, 0.18), (0.56, 0, 0.1), bevel=0.03)

    for step in range(5):
        turned("Brass", [(-0.13, 0.026), (-0.12, 0.034), (0.08, 0.034), (0.13, 0.016)], 8, (0.92 + math.sin(step * 0.5) * 0.09, 0.03, -0.12 + step * 0.075), "y")

    screws("LightMetal", [(0.24, 0.42), (0.6, 0.42)], 0.31, 0.035)


def machete():
    """A long flat blade, broad toward its slanted tip, riveted to a black grip."""
    blade("Steel", "Edge", [(0.12, -0.075, 0.07), (0.2, -0.08, 0.1), (0.5, -0.085, 0.115), (0.85, -0.09, 0.15), (1.02, -0.08, 0.165), (1.12, -0.03, 0.14), (1.2, 0.05, 0.08)], 0.035)
    plate("Black", [(-0.3, -0.055), (-0.33, 0.0), (-0.31, 0.09), (-0.24, 0.1), (-0.2, 0.055), (-0.1, 0.06), (-0.04, 0.045), (0.04, 0.06), (0.12, 0.085), (0.16, 0.06), (0.16, -0.075), (0.1, -0.085), (-0.1, -0.06)], 0.085, bevel=0.022, segments=2)

    for x in (-0.22, -0.07, 0.08):
        turned("Brass", [(-0.052, 0.016), (-0.044, 0.024), (0.044, 0.024), (0.052, 0.016)], 10, (x, 0, 0.0), "y")

    # A groove along the back of the blade.
    plate("LightMetal", [(0.24, -0.055), (0.86, -0.06), (0.9, -0.045), (0.86, -0.03), (0.24, -0.028)], 0.041, bevel=0.004)


def sledge():
    """A block of iron with worn faces, wedged on a long haft bound in leather."""
    turned("Wood", [(-0.42, 0.04), (-0.4, 0.06), (-0.34, 0.06), (-0.28, 0.046), (0.2, 0.046), (0.7, 0.052), (1.3, 0.05), (1.33, 0.04)], 14)

    for step in range(9):
        x = -0.26 + step * 0.052
        turned("Black", [(x, 0.048), (x + 0.008, 0.06), (x + 0.04, 0.06), (x + 0.05, 0.048)], 14)

    turned("RedDark", [(0.94, 0.05), (0.95, 0.062), (1.0, 0.062), (1.01, 0.05)], 14)
    box("Metal", (0.27, 0.27, 0.44), (1.15, 0, 0), bevel=0.05, segments=2)

    # Each face is struck wider than the neck behind it.
    for turn in (0, 180):
        moved(turned("DarkMetal", [(0.2, 0.13), (0.23, 0.13), (0.27, 0.175)], 8, axis="z"), (1.15, 0, 0), (turn, 0, 0))
        moved(turned("Steel", [(0.26, 0.17), (0.28, 0.185), (0.36, 0.185), (0.39, 0.15)], 8, axis="z"), (1.15, 0, 0), (turn, 0, 0))

    box("Red", (0.285, 0.285, 0.1), (1.15, 0, 0), bevel=0.02)
    turned("Brass", [(1.28, 0.045), (1.33, 0.045), (1.345, 0.03)], 8)


def katana():
    """A slim curved blade behind a round guard, its grip bound in red over black."""
    stations = []

    for step in range(12):
        along = step / 11
        curve = -0.13 * along ** 2
        stations.append((0.2 + along * 1.22, curve - 0.036 + along * 0.004, curve + 0.036 - along * 0.006))

    stations.append((1.52, -0.175, -0.13))
    stations.append((1.58, -0.182, -0.18))
    blade("Steel", "Edge", stations, 0.03, 0.5)
    turned("Brass", [(0.15, 0.036), (0.24, 0.042), (0.25, 0.036)], 10, oval=0.6)
    turned("DarkMetal", [(0.115, 0.1), (0.125, 0.125), (0.15, 0.125), (0.16, 0.1)], 16)
    turned("Brass", [(0.108, 0.075), (0.168, 0.075)], 14)
    turned("Black", [(-0.42, 0.034), (-0.4, 0.044), (-0.15, 0.04), (0.08, 0.044), (0.115, 0.05)], 12, oval=0.75)
    turned("Brass", [(-0.45, 0.02), (-0.44, 0.045), (-0.4, 0.05), (-0.385, 0.045)], 12, oval=0.75)

    # The binding crosses over itself down the grip.
    for step in range(8):
        for lean in (-38, 38):
            box("Red", (0.024, 0.078, 0.112), (-0.35 + step * 0.058, 0, 0), bevel=0.006, turn=(0, lean, 0))


def baton():
    """A riot baton, ribbed at the grip, with two live prongs at the end."""
    turned("Black", [(-0.3, 0.05), (-0.28, 0.07), (-0.23, 0.07), (-0.21, 0.052)], 14)

    for step in range(7):
        x = -0.21 + step * 0.05
        turned("Black", [(x, 0.052), (x + 0.01, 0.062), (x + 0.036, 0.062), (x + 0.05, 0.052)], 14)

    turned("DarkMetal", [(0.13, 0.055), (0.14, 0.105), (0.17, 0.105), (0.18, 0.055)], 16)
    turned("Metal", [(0.17, 0.048), (0.62, 0.044), (0.8, 0.044)], 14)

    for x in (0.24, 0.52):
        turned("Yellow", [(x, 0.05), (x + 0.012, 0.06), (x + 0.07, 0.06), (x + 0.082, 0.05)], 14)

    for step in range(3):
        x = 0.36 + step * 0.05
        turned("Spark", [(x, 0.044), (x + 0.008, 0.054), (x + 0.022, 0.054), (x + 0.03, 0.044)], 14)

    turned("Black", [(0.72, 0.046), (0.74, 0.068), (0.84, 0.068), (0.86, 0.05)], 14)

    for side in (-1, 1):
        bent("Steel", [(0.83, 0, side * 0.03), (0.9, 0, side * 0.055), (0.97, 0, side * 0.055), (1.02, 0, side * 0.035)], [0.017, 0.017, 0.015, 0.008])

    ball("Spark", 0.042, (0.94, 0, 0), 1, crease=10)


def chainsaw():
    """An orange motor with a hooped handle, and a toothed bar nearly as long as an arm."""
    # The motor's housing, its lower case and the shroud over the clutch.
    plate("Orange", [(-0.52, 0.02), (-0.56, 0.34), (-0.42, 0.54), (0.1, 0.62), (0.44, 0.56), (0.62, 0.38), (0.62, 0.02)], 0.46, bevel=0.06, segments=2)
    plate("DarkMetal", [(-0.54, -0.18), (-0.54, 0.08), (0.66, 0.08), (0.66, -0.08), (0.5, -0.2)], 0.42, bevel=0.03)
    plate("OrangeDark", [(0.2, -0.1), (0.2, 0.32), (0.46, 0.4), (0.84, 0.32), (0.84, -0.06), (0.7, -0.14)], 0.1, 0.24, bevel=0.03)
    screws("LightMetal", [(0.34, 0.04), (0.66, 0.06)], 0.28, 0.04)
    # The pull start, vented all round.
    turned("Black", [(-0.29, 0.2), (-0.25, 0.24), (-0.2, 0.24)], 18, (-0.08, 0, 0.27), "y")

    for step in range(8):
        angle = step / 8 * math.tau
        box("Grey", (0.12, 0.03, 0.03), (-0.08 + math.cos(angle) * 0.14, -0.29, 0.27 + math.sin(angle) * 0.14), bevel=0.006, turn=(0, -math.degrees(angle), 0))

    turned("LightMetal", [(-0.33, 0.05), (-0.28, 0.06), (0, 0.06)], 10, (-0.08, 0, 0.27), "y")
    # The filter's cover, the fuel cap and the exhaust.
    plate("Black", [(-0.36, 0.5), (-0.32, 0.66), (0.02, 0.7), (0.12, 0.58)], 0.3, bevel=0.035)
    turned("Black", [(0, 0.08), (0.04, 0.09), (0.09, 0.09), (0.11, 0.07)], 8, (0.3, -0.08, 0.58), "z")
    box("Metal", (0.2, 0.16, 0.16), (0.68, -0.14, 0.2), bevel=0.03)
    bent("DarkMetal", [(0.72, -0.14, 0.2), (0.84, -0.2, 0.22), (0.9, -0.28, 0.24)], 0.04)
    # The rear handle loops back to the motor; the front one hoops over it, a guard before it.
    bent("Black", round_corners([(-0.46, 0, 0.42), (-0.82, 0, 0.46), (-1.1, 0, 0.32), (-1.12, 0, 0.02), (-0.92, 0, -0.12), (-0.48, 0, -0.1)], 0.16), 0.068)
    bent("DarkMetal", round_corners([(0.3, 0.27, 0.0), (0.2, 0.34, 0.42), (0.12, 0.26, 0.88), (0.12, -0.26, 0.88), (0.2, -0.34, 0.42), (0.3, -0.27, 0.0)], 0.18), 0.045)
    bent("Black", round_corners([(0.12, 0.2, 0.88), (0.12, -0.2, 0.88)]), 0.064)
    plate("Black", [(0.4, 0.5), (0.34, 0.86), (0.4, 0.92), (0.46, 0.88), (0.5, 0.52)], 0.44, bevel=0.02)
    box("Metal", (0.05, 0.05, 0.12), (-0.72, 0, 0.36), turn=(0, -20, 0))
    # The bar, its groove, and the chain running round it.
    bar = [(0.6, -0.04), (0.6, 0.26), (2.2, 0.27), (2.34, 0.23), (2.42, 0.12), (2.34, 0.0), (2.2, -0.05)]
    plate("Steel", bar, 0.06, 0.1, bevel=0.012)
    plate("LightMetal", [(0.9, 0.08), (0.9, 0.14), (2.0, 0.14), (2.0, 0.08)], 0.07, 0.1, bevel=0.01)
    turned("LightMetal", [(-0.045, 0.05), (0.045, 0.05)], 10, (2.26, 0.1, 0.11), "y")

    top, tip, below = [(0.66 + step * 0.13, 0.3, 0) for step in range(12)], [], []

    for step in range(6):
        angle = math.radians(72 - step * 29)
        tip.append((2.24 + math.cos(angle) * 0.215, 0.11 + math.sin(angle) * 0.2, 90 - math.degrees(angle)))

    below = [(2.1 - step * 0.13, -0.08, 180) for step in range(12)]

    for index, (x, z, turn) in enumerate([*top, *tip, *below]):
        box("DarkMetal", (0.12, 0.085, 0.05), (x, 0.1, z), bevel=0.01, turn=(0, turn, 0))

        if index % 2 == 0:
            away = math.radians(90 - turn)
            tooth = plate("Edge", [(-0.05, 0), (0.05, 0), (0.06, 0.075), (0.0, 0.045)], 0.07, bevel=0.006)
            moved(tooth, (x + math.cos(away) * 0.02, 0.1, z + math.sin(away) * 0.02), (0, turn, 0))


def staff():
    """The gravecaller's staff: a crooked branch, bound in cloth, a green light caught in its fork."""
    path, thick = [], []

    for step in range(12):
        x = -0.7 + step * 0.16
        path.append((x, math.sin(step * 1.9) * 0.022, math.sin(step * 1.3 + 1) * 0.026))
        thick.append(0.036 + 0.008 * math.sin(step * 2.3) + step * 0.0015)

    bent("DarkWood", path, thick, 8)
    ball("DarkWood", 0.075, (1.05, 0, 0.0), 1)
    bent("DarkWood", [(1.04, 0, 0.0), (1.16, 0.02, 0.1), (1.3, 0.02, 0.17), (1.46, 0, 0.14), (1.54, 0, 0.05)], [0.05, 0.045, 0.036, 0.028, 0.012])
    bent("DarkWood", [(1.04, 0, 0.0), (1.14, -0.02, -0.1), (1.26, -0.02, -0.16), (1.4, 0, -0.14)], [0.05, 0.04, 0.03, 0.012])
    bent("DarkWood", [(0.72, 0, 0.02), (0.82, 0.05, -0.06), (0.88, 0.06, -0.13)], [0.03, 0.022, 0.008])
    ball("Grave", 0.095, (1.29, 0, 0.0), 1, (1.35, 0.9, 0.9), crease=10)

    for step in range(5):
        x = 0.84 + step * 0.034
        turned("RedDark", [(x, 0.05), (x + 0.008, 0.062), (x + 0.026, 0.062), (x + 0.034, 0.05)], 10)

    # A small skull hangs where the cloth ends.
    ball("Ceramic", 0.07, (0.78, 0.075, 0.03), 2, (1, 0.9, 1))
    box("Ceramic", (0.075, 0.06, 0.05), (0.72, 0.085, 0.03), bevel=0.012)

    for side in (-1, 1):
        ball("Black", 0.018, (0.765, 0.135, 0.03 + side * 0.028), 1)


MODELS = {
    "sweeper": sweeper,
    "ripper": ripper,
    "cryoGun": cryo_gun,
    "arcCaster": arc_caster,
    "vortex": vortex,
    "rocketLauncher": rocket_launcher,
    "minigun": minigun,
    "machete": machete,
    "sledge": sledge,
    "katana": katana,
    "baton": baton,
    "chainsaw": chainsaw,
    "staff": staff,
}


def main():
    global GUNS

    GUNS, folder, *names = sys.argv[sys.argv.index("--") + 1:]
    Path(folder).mkdir(parents=True, exist_ok=True)

    for name in names or MODELS:
        start()
        MODELS[name]()
        save(folder, name)


main()
