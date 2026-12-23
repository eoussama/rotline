import { paintCanvas } from "../art/canvas";
import { diceFor } from "../core/seed";



/**
 * The shapes a muzzle flash comes in: a short star for small guns, a wide fan for shotguns, a long
 * tongue for rifles, one with jets out of the sides for the heaviest, and an even burst for what
 * throws shells and stranger things.
 */
export type TFlashShape = "star" | "fan" | "tongue" | "brake" | "burst";

/**
 * What a flash burns: powder, or the charge of a gun that has none.
 */
export type TFlashHeat = "powder" | "charge" | "arc" | "void";

/**
 * How many pictures a flash goes through as it burns out, and how many different ones each shape has, so
 * held fire flickers.
 */
export const FLASH_STAGES = 3;
export const FLASH_ROLLS = 3;

/**
 * How wide a flash's picture is, in pixels, and how long a spike of length 1 is in it. The muzzle is in
 * its middle.
 */
const SIZE = 192;

export const FLASH_UNIT = 60;

/**
 * Each shape's spikes: which way each points, in degrees off the barrel, on both sides but for the one
 * straight ahead, and how long it is.
 */
const SPIKES: Readonly<Record<TFlashShape, readonly (readonly [number, number])[]>> = {
  star: [[0, 1], [24, 0.6], [68, 0.34], [128, 0.16]],
  fan: [[0, 0.92], [13, 0.84], [27, 0.74], [43, 0.52], [78, 0.26], [130, 0.14]],
  tongue: [[0, 1.12], [12, 0.72], [38, 0.32], [90, 0.3], [135, 0.14]],
  brake: [[0, 1.15], [13, 0.68], [56, 0.58], [94, 0.36], [138, 0.16]],
  burst: [[0, 0.72], [28, 0.58], [60, 0.5], [96, 0.4], [138, 0.3], [180, 0.26]],
};

/**
 * Each heat's flat shades, from the dark line round it in to its core.
 */
const SHADES: Readonly<Record<TFlashHeat, { readonly line: string; readonly outer: string; readonly inner: string; readonly core: string }>> = {
  powder: { line: "#6b2a10", outer: "#dd7428", inner: "#f2b04a", core: "#fbe6b0" },
  charge: { line: "#0f3f52", outer: "#2f93b4", inner: "#74cde0", core: "#dcf6fa" },
  arc: { line: "#1d3560", outer: "#4a86c8", inner: "#93c4ee", core: "#e6f3ff" },
  void: { line: "#34184f", outer: "#7a45ad", inner: "#b283dc", core: "#efdfff" },
};

/**
 * How far in the valleys between spikes go, as a share of the shorter spike beside each, and how much
 * spikes stray, in degrees and as a share of their length.
 */
const VALLEY = 0.5;
const STRAY = { degrees: 5, length: 0.16 } as const;

/**
 * The bits a flash breaks into as it burns out: how far along its spikes each starts, is thickest and ends,
 * and how thick it is there, in spikes of length 1.
 */
const BITS = { from: 0.62, middle: 0.72, to: 0.92, thick: 0.04 } as const;

/**
 * A spike as it's drawn: which way it points, in radians, and how long it is.
 */
interface TSpike {
  readonly angle: number;
  readonly length: number;
}

/**
 * Rolls a flash's spikes, all the way round it.
 *
 * @param shape The flash's shape
 * @param roll Which of its rolls
 * @returns The spikes, in order round it
 */
function spikesOf(shape: TFlashShape, roll: number): readonly TSpike[] {
  const random = diceFor(roll + 1, shape.length, 17);
  const stray = (most: number): number => (random() * 2 - 1) * most;

  return SPIKES[shape]
    .flatMap(([degrees, length]) => (degrees === 0 || degrees === 180 ? [[degrees, length] as const] : [[degrees, length] as const, [-degrees, length] as const]))
    .map(([degrees, length]) => ({ angle: ((degrees + stray(STRAY.degrees)) * Math.PI) / 180, length: length * (1 + stray(STRAY.length)) }))
    .sort((a, b) => a.angle - b.angle);
}

/**
 * Traces a flash's outline: straight from each spike's tip down into the valley beside it.
 *
 * @param context The canvas, with the muzzle at its origin
 * @param spikes The spikes
 * @param size How big it is, as a share of its full size
 */
function trace(context: CanvasRenderingContext2D, spikes: readonly TSpike[], size: number): void {
  context.beginPath();

  spikes.forEach((spike, index) => {
    const next = spikes[(index + 1) % spikes.length] ?? spike;
    const turn = next.angle > spike.angle ? next.angle : next.angle + Math.PI * 2;
    const middle = (spike.angle + turn) / 2;
    const valley = Math.min(spike.length, next.length) * VALLEY;

    context.lineTo(Math.cos(spike.angle) * spike.length * size * FLASH_UNIT, Math.sin(spike.angle) * spike.length * size * FLASH_UNIT);
    context.lineTo(Math.cos(middle) * valley * size * FLASH_UNIT, Math.sin(middle) * valley * size * FLASH_UNIT);
  });
  context.closePath();
}

/**
 * Paints a flash at one stage: whole and hot, then smaller with its core dying, then broken into bits.
 *
 * @param shape Its shape
 * @param heat What it burns
 * @param roll Which of its rolls
 * @param stage How far it has burned out, from 0
 * @returns Its picture
 */
function paint(shape: TFlashShape, heat: TFlashHeat, roll: number, stage: number): HTMLCanvasElement {
  const spikes = spikesOf(shape, roll);
  const shades = SHADES[heat];

  return paintCanvas(SIZE, SIZE, (context) => {
    context.translate(SIZE / 2, SIZE / 2);
    context.lineJoin = "round";
    context.lineWidth = 3;
    context.strokeStyle = shades.line;

    if (stage >= FLASH_STAGES - 1) {
      for (const { angle, length } of spikes.filter(spike => spike.length > 0.5)) {
        context.save();
        context.rotate(angle);
        context.beginPath();
        context.moveTo(length * BITS.from * FLASH_UNIT, 0);
        context.lineTo(length * BITS.middle * FLASH_UNIT, -BITS.thick * FLASH_UNIT);
        context.lineTo(length * BITS.to * FLASH_UNIT, 0);
        context.lineTo(length * BITS.middle * FLASH_UNIT, BITS.thick * FLASH_UNIT);
        context.closePath();
        context.stroke();
        context.fillStyle = shades.outer;
        context.fill();
        context.restore();
      }

      return;
    }

    const [whole, inner, core] = stage === 0 ? [1, 0.7, 0.4] : [0.84, 0.52, 0.2];

    for (const [size, color] of [[whole, shades.outer], [inner, shades.inner], [core, shades.core]] as const) {
      trace(context, spikes, size);

      if (color === shades.outer) {
        context.stroke();
      }

      context.fillStyle = color;
      context.fill();
    }
  });
}

/**
 * The flashes painted so far.
 */
const PAINTED = new Map<string, HTMLCanvasElement>();

/**
 * Gets a flash's picture, painting it the first time. They're drawn in the town's own flat shades, with
 * its dark line round them.
 *
 * @param shape Its shape
 * @param heat What it burns
 * @param roll Which of its {@link FLASH_ROLLS} rolls
 * @param stage How far it has burned out, of {@link FLASH_STAGES}, from 0
 * @returns Its picture, pointing right, with the muzzle in its middle
 */
export function flashPicture(shape: TFlashShape, heat: TFlashHeat, roll: number, stage: number): HTMLCanvasElement {
  const key = `${shape} ${heat} ${roll} ${stage}`;
  const painted = PAINTED.get(key) ?? paint(shape, heat, roll, stage);

  PAINTED.set(key, painted);

  return painted;
}
