import type { TWallTier } from "../../src/content/building";

import { Group } from "three";
import { CHARACTER_SCALE } from "../../src/art/wardrobe";
import { BUILD_RULES } from "../../src/content/building";
import { armsOf, EDGES } from "../../src/core/building";
import { SETTINGS } from "../../src/settings";
import { CAMERA_ELEVATION, PIXELS_PER_UNIT } from "./jobs";
import { box, COLORS, drum, hazard } from "./set-pieces";



/**
 * How far a piece of the player's walls reaches across the ground, in model units: a tile across the
 * screen, and a tile up and down it, which the slanted camera squeezes, so it's longer; and how thick it
 * stands each way.
 */
const PER_UNIT = PIXELS_PER_UNIT * CHARACTER_SCALE;
const SLANT = Math.sin((CAMERA_ELEVATION * Math.PI) / 180);

export const TILE_UNITS = SETTINGS.tileSize / PER_UNIT;
const LONG = { across: TILE_UNITS, along: TILE_UNITS / SLANT } as const;
const THICK = { across: BUILD_RULES.thickness / PER_UNIT / SLANT, along: BUILD_RULES.thickness / PER_UNIT } as const;

/**
 * How high walls stand, in model units: chest high, so guns fire over them.
 */
const HIGH = 1.05;

/**
 * The colors of the walls' own: weathered paint and fresh cuts, beside the set pieces'.
 */
const PAINT = {
  steelLight: "#aab3b9",
  steelDark: "#5b656c",
  rust: "#8a5a3c",
  cast: "#a19b90",
  castLight: "#bab3a6",
  castDark: "#7f7a71",
} as const;

/**
 * The way a strip of wall runs: across the screen, or up and down it.
 */
type TRun = keyof typeof LONG;

/**
 * A piece to draw: what shows, what only casts a shadow, such as the walls it joins, and the sides those
 * stand on, where its shadow is cut off for the next piece's to carry on.
 */
export interface TWallModel {
  readonly body: Group;
  readonly shade: Group;
  readonly joined: number;
}

/**
 * Lays a strip built running left to right the way it runs.
 *
 * @param strip The strip
 * @param run The way it runs
 * @returns The strip
 */
function laid(strip: Group, run: TRun): Group {
  if (run === "along") {
    strip.rotation.y = Math.PI / 2;
  }

  return strip;
}

/**
 * Draws straws for a plank, the same for the same plank, so each bake comes out alike.
 *
 * @param index Which plank
 * @param salt Which straw
 * @returns A number from 0 to 1
 */
function straw(index: number, salt: number): number {
  const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;

  return value - Math.floor(value);
}

/**
 * Builds a strip of a make of wall, running left to right with its middle at the origin.
 */
const STRIPS: Readonly<Record<TWallTier, (long: number, thick: number, seed: number) => Group>> = {
  // Upright planks on both sides of a packed core, no two as tall, held by rails.
  wood: (long, thick, seed) => {
    const strip = new Group();
    const count = Math.max(1, Math.round(long / 0.27));
    const wide = long / count;

    strip.add(box([long, HIGH * 0.84, thick - 0.16], COLORS.woodDark, [0, HIGH * 0.42, 0]));
    strip.add(box([long, 0.05, thick - 0.12], COLORS.plank, [0, HIGH * 0.86, 0]));

    for (const side of [-1, 1]) {
      for (let plank = 0; plank < count; plank++) {
        const tall = HIGH * (0.93 + straw(plank + seed, side) * 0.16);
        const color = [COLORS.plank, COLORS.plankLight, COLORS.wood][Math.floor(straw(plank + seed, side + 5) * 3)] ?? COLORS.plank;

        strip.add(box([wide - 0.025, tall, 0.08], color, [-long / 2 + (plank + 0.5) * wide, tall / 2, side * (thick / 2 - 0.05)]));
      }

      for (const height of [0.26, 0.74]) {
        strip.add(box([long, 0.11, 0.05], COLORS.woodDark, [0, HIGH * height, side * (thick / 2)]));
      }
    }

    for (let plank = 0; plank < count; plank++) {
      strip.add(box([0.045, 0.045, 0.02], COLORS.nail, [-long / 2 + (plank + 0.5) * wide, HIGH * 0.74, thick / 2 + 0.03]));
    }

    return strip;
  },
  // Corrugated sheets on a frame, capped with a folded rail, a rust streak here and there.
  steel: (long, thick, seed) => {
    const strip = new Group();
    const count = Math.max(1, Math.round(long / 0.16));
    const wide = long / count;

    strip.add(box([long, HIGH, thick - 0.14], PAINT.steelDark, [0, HIGH / 2, 0]));

    for (const side of [-1, 1]) {
      for (let rib = 0; rib < count; rib++) {
        const rusty = straw(rib + seed, side + 9) > 0.86;

        strip.add(box([wide * 0.55, HIGH * 0.9, 0.07], rusty ? PAINT.rust : COLORS.steel, [-long / 2 + (rib + 0.5) * wide, HIGH * 0.5, side * (thick / 2 - 0.05)]));
      }

      strip.add(box([long, 0.13, 0.07], COLORS.iron, [0, 0.065, side * (thick / 2 - 0.02)]));
    }

    strip.add(box([long, 0.09, thick + 0.05], PAINT.steelLight, [0, HIGH + 0.03, 0]));
    strip.add(box([long, 0.02, thick * 0.4], COLORS.steel, [0, HIGH + 0.08, 0]));

    return strip;
  },
  // A cast block, wider at its foot, with a lighter cap and the marks of its mold.
  concrete: (long, thick) => {
    const strip = new Group();

    strip.add(box([long, 0.3, thick], PAINT.castDark, [0, 0.15, 0]));
    strip.add(box([long, HIGH - 0.26, thick - 0.14], PAINT.cast, [0, 0.28 + (HIGH - 0.26) / 2, 0]));
    strip.add(box([long, 0.12, thick - 0.04], PAINT.castLight, [0, HIGH + 0.05, 0]));
    strip.add(box([0.03, HIGH - 0.3, thick - 0.12], PAINT.castDark, [-long / 2 + 0.015, 0.3 + (HIGH - 0.3) / 2, 0]));

    for (const x of [-0.25, 0.25]) {
      strip.add(box([0.07, 0.07, thick - 0.12], COLORS.concreteDark, [x * long, HIGH * 0.72, 0]));
    }

    return strip;
  },
};

/**
 * Builds a post of a make of wall: where walls end or meet, and on either side of a gate.
 *
 * @param tier The make
 * @param thick How thick the wall stands, deep into the screen
 * @param tall How tall it is
 * @returns The post
 */
function post(tier: TWallTier, thick: number, tall: number): Group {
  const group = new Group();

  switch (tier) {
    case "wood":
      group.add(box([0.24, tall, Math.min(thick, 0.36)], COLORS.woodDark, [0, tall / 2, 0]));
      group.add(box([0.28, 0.06, Math.min(thick, 0.36) + 0.05], COLORS.plankLight, [0, tall, 0]));
      break;

    case "steel":
      group.add(box([0.22, tall, thick], PAINT.steelDark, [0, tall / 2, 0]));
      group.add(box([0.27, 0.08, thick + 0.08], PAINT.steelLight, [0, tall, 0]));
      group.add(box([0.27, 0.1, thick + 0.08], COLORS.iron, [0, 0.05, 0]));
      break;

    case "concrete":
      group.add(box([0.34, tall, thick], PAINT.cast, [0, tall / 2, 0]));
      group.add(box([0.4, 0.3, thick + 0.06], PAINT.castDark, [0, 0.15, 0]));
      group.add(box([0.4, 0.1, thick + 0.06], PAINT.castLight, [0, tall, 0]));
      break;
  }

  return group;
}

/**
 * Finds how long a strip is and where its middle goes, from the ways it reaches.
 *
 * @param long A tile's length the way it runs
 * @param back Whether it reaches back to its tile's edge, left or up
 * @param on Whether it reaches on to its tile's edge, right or down
 * @param thick How thick what it meets in the middle is
 * @returns Its length and its middle
 */
function reachOf(long: number, back: boolean, on: boolean, thick: number): { readonly long: number; readonly middle: number } {
  const from = back ? -long / 2 : -thick / 2;
  const to = on ? long / 2 : thick / 2;

  return { long: to - from, middle: (from + to) / 2 };
}

/**
 * Builds the shadow the walls either side of a piece cast onto its tile: plain slabs standing on the
 * tiles they carry on over.
 *
 * @param joined The sides they stand on, as edge bits
 * @returns The slabs
 */
function neighbors(joined: number): Group {
  const shade = new Group();

  for (const [edge, x, z] of [[EDGES.left, -1, 0], [EDGES.right, 1, 0], [EDGES.up, 0, -1], [EDGES.down, 0, 1]] as const) {
    if ((joined & edge) !== 0) {
      shade.add(x !== 0
        ? box([LONG.across, HIGH, THICK.across], COLORS.iron, [x * LONG.across, HIGH / 2, 0])
        : box([THICK.along, HIGH, LONG.along], COLORS.iron, [0, HIGH / 2, z * LONG.along]));
    }
  }

  return shade;
}

/**
 * Builds a wall as it joins those around it.
 *
 * @param tier What it's made of
 * @param edges The sides it carries on from, as edge bits
 * @param turned Whether it runs up and down the screen with nothing to join
 * @returns The wall
 */
function wallModel(tier: TWallTier, edges: number, turned: boolean): TWallModel {
  const body = new Group();
  const arms = armsOf(edges, turned);
  const has = (edge: number): boolean => (arms & edge) !== 0;
  const across = has(EDGES.left) || has(EDGES.right);
  const along = has(EDGES.up) || has(EDGES.down);

  if (along) {
    const { long, middle } = reachOf(LONG.along, has(EDGES.up), has(EDGES.down), across ? THICK.across : 0);
    const strip = laid(STRIPS[tier](long, THICK.along, edges), "along");

    strip.position.z = middle;
    body.add(strip);
  }

  if (across) {
    const { long, middle } = reachOf(LONG.across, has(EDGES.left), has(EDGES.right), along ? THICK.along : 0);
    const strip = laid(STRIPS[tier](long, THICK.across, edges + 3), "across");

    strip.position.x = middle;
    body.add(strip);
  }

  // A post where walls meet, and at each end nothing carries on from.
  if (across && along) {
    body.add(post(tier, THICK.across, HIGH + 0.2));
  }

  for (const [edge, x, z] of [[EDGES.left, -1, 0], [EDGES.right, 1, 0], [EDGES.up, 0, -1], [EDGES.down, 0, 1]] as const) {
    if (has(edge) && (edges & edge) === 0) {
      const end = post(tier, x !== 0 ? THICK.across : 0.3, HIGH + 0.14);

      end.position.set(x * (LONG.across / 2 - 0.15), 0, z * (LONG.along / 2 - 0.18));
      body.add(end);
    }
  }

  return { body, shade: neighbors(edges), joined: edges };
}

/**
 * Builds the leaf that shuts a gate, running left to right with its middle at the origin.
 */
const LEAVES: Readonly<Record<TWallTier, (long: number) => Group>> = {
  wood: (long) => {
    const leaf = new Group();
    const wide = long / 4;

    for (let plank = 0; plank < 4; plank++) {
      leaf.add(box([wide - 0.02, HIGH * 0.94, 0.12], plank % 2 === 0 ? COLORS.plankLight : COLORS.plank, [-long / 2 + (plank + 0.5) * wide, HIGH * 0.5, 0]));
    }

    for (const height of [0.22, 0.8]) {
      leaf.add(box([long, 0.13, 0.2], COLORS.woodDark, [0, HIGH * height, 0]));
      leaf.add(box([long * 0.4, 0.07, 0.23], COLORS.iron, [-long * 0.3, HIGH * height, 0]));
    }

    leaf.add(box([long * 1.02, 0.1, 0.18], COLORS.woodDark, [0, HIGH * 0.51, 0], 0.52));

    return leaf;
  },
  steel: (long) => {
    const leaf = new Group();

    leaf.add(box([long, HIGH * 0.96, 0.14], COLORS.steel, [0, HIGH * 0.5, 0]));
    leaf.add(box([long, 0.18, 0.17], hazard(), [0, HIGH * 0.62, 0]));

    for (const height of [0.08, 0.95]) {
      leaf.add(box([long, 0.1, 0.2], PAINT.steelDark, [0, HIGH * height, 0]));
    }

    return leaf;
  },
  concrete: (long) => {
    const leaf = new Group();

    leaf.add(box([long, HIGH, 0.24], PAINT.steelDark, [0, HIGH * 0.5, 0]));
    leaf.add(box([long, 0.16, 0.27], hazard(), [0, HIGH * 0.2, 0]));
    leaf.add(box([long, 0.16, 0.27], hazard(), [0, HIGH * 0.86, 0]));

    for (const x of [-0.3, 0, 0.3]) {
      leaf.add(box([0.09, HIGH * 0.4, 0.3], PAINT.steelLight, [x * long, HIGH * 0.52, 0]));
    }

    return leaf;
  },
};

/**
 * Builds a gate between its posts: shut, or open with its leaf sunk into the ground.
 *
 * @param tier What it's made of
 * @param turned Whether it runs up and down the screen, to be walked through sideways
 * @param open Whether it's open
 * @returns The gate
 */
function gateModel(tier: TWallTier, turned: boolean, open: boolean): TWallModel {
  const body = new Group();
  const run = turned ? "along" : "across";
  const long = LONG[run];
  const inside = long - 0.4;
  const joined = turned ? EDGES.up | EDGES.down : EDGES.left | EDGES.right;
  const strip = new Group();

  for (const side of [-1, 1]) {
    const end = post(tier, THICK[run], HIGH + 0.3);

    end.position.x = side * (long / 2 - 0.13);
    end.add(drum(0.06, 0.1, 6, open ? "#8fe06a" : "#ff6a3a", [0, HIGH + 0.38, 0]));
    strip.add(end);
  }

  // The rail it slides in, all that shows of it when it's down.
  strip.add(box([inside, 0.05, 0.34], COLORS.iron, [0, 0.025, 0]));

  if (!open) {
    strip.add(LEAVES[tier](inside));
  }

  body.add(laid(strip, run));

  return { body, shade: neighbors(joined), joined };
}

/**
 * Lists what a make of wall looks like, in order: joined on every mix of sides, by their edge bits, then
 * on its own up and down the screen.
 *
 * @param tier The make
 * @returns The models
 */
export function wallModels(tier: TWallTier): TWallModel[] {
  return [...Array.from({ length: 16 }, (_, edges) => wallModel(tier, edges, false)), wallModel(tier, 0, true)];
}

/**
 * Lists what a make of gate looks like, in order: across the screen shut and open, then up and down it.
 *
 * @param tier The make
 * @returns The models
 */
export function gateModels(tier: TWallTier): TWallModel[] {
  return [false, true].flatMap(turned => [false, true].map(open => gateModel(tier, turned, open)));
}
