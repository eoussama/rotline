import type { Sprite } from "excalibur";

import { ImageSource } from "excalibur";

import { seedOf } from "../core/seed";
import { paintCanvas } from "./canvas";
import { paintWorn } from "./wear";



/**
 * What's drawn for a defense set down in the town: a turret's legs and its gun, a spike strip
 * across the ground or turned to run down it, a flame vent dark or burning, and a blade trap's base
 * and its spinning blades.
 */
export type TDefenseLook = "turretBase" | "turretGun" | "spikes" | "spikesTurned" | "vent" | "ventLit" | "bladeBase" | "blades";

/**
 * Their colors, from the kit's palette: dark steel, olive drab, brass and the hazard yellow.
 */
const COLORS = {
  outline: "rgba(26, 20, 16, 0.92)",
  steel: "#33363a",
  steelLight: "#6b7178",
  olive: "#4f5b38",
  oliveLight: "#6e7c4f",
  brass: "#b08a3c",
  hazard: "#e8b923",
  grate: "#1d1f22",
  ember: "#ff7a2a",
  flame: "#ffd27a",
  blade: "#c9ced3",
} as const;

/**
 * Each look's size, in image pixels, drawn at half size.
 */
const SIZES: Readonly<Record<TDefenseLook, readonly [number, number]>> = {
  turretBase: [36, 28],
  turretGun: [40, 18],
  spikes: [108, 30],
  spikesTurned: [30, 116],
  vent: [44, 32],
  ventLit: [44, 32],
  bladeBase: [40, 30],
  blades: [48, 48],
};

/**
 * Fills a polygon.
 *
 * @param context The canvas
 * @param color Its color
 * @param points Its corners
 */
function shape(context: CanvasRenderingContext2D, color: string, points: readonly (readonly [number, number])[]): void {
  context.fillStyle = color;
  context.beginPath();
  points.forEach(([x, y], index) => (index === 0 ? context.moveTo(x, y) : context.lineTo(x, y)));
  context.closePath();
  context.fill();
}

/**
 * Paints a vent's grate, dark or with fire glowing through it.
 *
 * @param context The canvas
 * @param lit Whether it's burning
 */
function vent(context: CanvasRenderingContext2D, lit: boolean): void {
  shape(context, COLORS.outline, [[4, 6], [40, 6], [44, 18], [40, 30], [4, 30], [0, 18]]);
  shape(context, COLORS.steel, [[6, 8], [38, 8], [41, 18], [38, 28], [6, 28], [3, 18]]);
  shape(context, lit ? COLORS.ember : COLORS.grate, [[9, 11], [35, 11], [37, 18], [35, 25], [9, 25], [7, 18]]);

  // Slats across the grate.
  context.fillStyle = COLORS.steelLight;

  for (let x = 12; x <= 32; x += 5) {
    context.fillRect(x, 11, 2, 14);
  }

  if (lit) {
    context.fillStyle = COLORS.flame;
    context.fillRect(15, 15, 14, 6);
  }
}

/**
 * Paints each look once.
 */
const PAINTERS: Readonly<Record<TDefenseLook, (context: CanvasRenderingContext2D) => void>> = {
  // Three splayed legs under a round mount.
  turretBase: (context) => {
    shape(context, COLORS.outline, [[2, 26], [16, 12], [20, 12], [34, 26], [30, 28], [18, 18], [6, 28]]);
    shape(context, COLORS.steel, [[4, 25], [16, 14], [20, 14], [32, 25], [30, 26], [18, 17], [6, 26]]);
    shape(context, COLORS.outline, [[10, 6], [26, 6], [29, 13], [26, 19], [10, 19], [7, 13]]);
    shape(context, COLORS.steelLight, [[11, 8], [25, 8], [27, 13], [25, 17], [11, 17], [9, 13]]);
  },
  // The gun, pointing right: an olive box with a long barrel and an ammo drum.
  turretGun: (context) => {
    shape(context, COLORS.outline, [[2, 3], [20, 3], [22, 6], [39, 6], [39, 12], [22, 12], [20, 15], [2, 15]]);
    shape(context, COLORS.olive, [[4, 5], [19, 5], [19, 13], [4, 13]]);
    shape(context, COLORS.oliveLight, [[5, 6], [12, 6], [12, 9], [5, 9]]);
    shape(context, COLORS.steel, [[20, 7], [38, 7], [38, 11], [20, 11]]);
    shape(context, COLORS.brass, [[7, 13], [14, 13], [14, 16], [7, 16]]);
  },
  // A folded steel strip set with rows of spikes, hazard-striped at the ends.
  spikes: (context) => {
    shape(context, COLORS.outline, [[2, 10], [106, 10], [106, 26], [2, 26]]);
    shape(context, COLORS.steel, [[4, 12], [104, 12], [104, 24], [4, 24]]);
    context.fillStyle = COLORS.hazard;
    context.fillRect(4, 12, 6, 12);
    context.fillRect(98, 12, 6, 12);

    for (let x = 14; x <= 92; x += 9) {
      shape(context, COLORS.outline, [[x, 18], [x + 4, 3], [x + 8, 18]]);
      shape(context, COLORS.blade, [[x + 1, 17], [x + 4, 6], [x + 7, 17]]);
    }
  },
  // The same strip turned to run down the ground: its spikes stand in two staggered rows, those
  // nearer the front drawn over those behind.
  spikesTurned: (context) => {
    shape(context, COLORS.outline, [[7, 12], [23, 12], [23, 114], [7, 114]]);
    shape(context, COLORS.steel, [[9, 14], [21, 14], [21, 112], [9, 112]]);
    context.fillStyle = COLORS.hazard;
    context.fillRect(9, 14, 12, 6);
    context.fillRect(9, 106, 12, 6);

    for (let y = 30, row = 0; y <= 100; y += 7, row++) {
      const x = row % 2 === 0 ? 12 : 18;

      shape(context, COLORS.outline, [[x - 4, y + 4], [x, y - 10], [x + 4, y + 4]]);
      shape(context, COLORS.blade, [[x - 3, y + 3], [x, y - 7], [x + 3, y + 3]]);
    }
  },
  vent: context => vent(context, false),
  ventLit: context => vent(context, true),
  // A squat steel drum with hazard stripes, the blades' axle.
  bladeBase: (context) => {
    shape(context, COLORS.outline, [[4, 8], [36, 8], [40, 18], [36, 28], [4, 28], [0, 18]]);
    shape(context, COLORS.steel, [[6, 10], [34, 10], [37, 18], [34, 26], [6, 26], [3, 18]]);
    context.fillStyle = COLORS.hazard;

    for (let x = 8; x <= 30; x += 8) {
      context.fillRect(x, 22, 4, 4);
    }
  },
  // Four curved blades around a hub, drawn flat to spin.
  blades: (context) => {
    for (let blade = 0; blade < 4; blade++) {
      context.save();
      context.translate(24, 24);
      context.rotate((blade * Math.PI) / 2);
      shape(context, COLORS.outline, [[-3, -2], [20, -6], [23, 0], [20, 4], [-3, 3]]);
      shape(context, COLORS.blade, [[-1, -1], [19, -4], [21, 0], [19, 2], [-1, 2]]);
      context.restore();
    }

    shape(context, COLORS.outline, [[19, 19], [29, 19], [29, 29], [19, 29]]);
    shape(context, COLORS.hazard, [[21, 21], [27, 21], [27, 27], [21, 27]]);
  },
};

/**
 * How much smaller than painted defenses are drawn in the world.
 */
const DRAWN = 0.5;

/**
 * Each look's sprite at each stage of wear, painted the first time it's asked for.
 */
const sprites = new Map<string, Sprite>();

/**
 * Gets a defense's sprite, at its size in the world, as worn as a stage: grimier, cracked and
 * chipped the more it's been through.
 *
 * @param look What it looks like
 * @param stage How worn, 0 for new up to the last of the wear stages
 * @returns The sprite
 */
export function defenseSprite(look: TDefenseLook, stage = 0): Sprite {
  const key = `${look}|${stage}`;
  let sprite = sprites.get(key);

  if (!sprite) {
    const [width, height] = SIZES[look];
    const whole = paintCanvas(width, height, PAINTERS[look]);
    const painted = stage > 0 ? paintWorn(whole, width, height, stage, seedOf(look)?.value ?? 1, Math.min(width, height)) : whole;

    sprite = ImageSource.fromHtmlCanvasElement(painted).toSprite();
    sprite.scale.setTo(DRAWN, DRAWN);
    sprites.set(key, sprite);
  }

  return sprite;
}

/**
 * Paints every look at every stage of wear ahead of time: a painted sprite takes a moment to load,
 * so painted only when first needed, a defense would show blank for that moment as it's bought,
 * turned or worn down.
 *
 * @param stages How many worn looks there are past new
 */
export function paintDefenses(stages: number): void {
  for (const look of Object.keys(PAINTERS) as TDefenseLook[]) {
    for (let stage = 0; stage <= stages; stage++) {
      defenseSprite(look, stage);
    }
  }
}

/**
 * Gets how tall a defense is drawn in the world.
 *
 * @param look What it looks like
 * @returns Its height, in world units
 */
export function defenseHeight(look: TDefenseLook): number {
  return SIZES[look][1] * DRAWN;
}
