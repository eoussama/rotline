import type { ImageSource } from "excalibur";
import type { TVec } from "../core/vec";
import type { TPit } from "./pits";

import { blob, paintCanvas, paintedImage } from "../art/canvas";
import { Resources } from "../resources";
import { paintPit } from "./pits";



/**
 * Small images the effects draw with: some painted once at startup, the rest from Kenney's
 * particle pack.
 */
export interface TFxTextures {
  /** A puff of gunsmoke, for smoke at the muzzle */
  readonly smoke: ImageSource;
  /** A billowing cloud, for smoke from blasts */
  readonly cloud: ImageSource;
  /** A soft ball of flame, white-hot in the middle, for fire particles */
  readonly fireball: ImageSource;
  /** A small star of light, for glints */
  readonly flare: HTMLImageElement;
  /** A soft round glow, tinted when drawn */
  readonly glow: HTMLCanvasElement;
  /** A brass shell casing */
  readonly casing: HTMLCanvasElement;
  /** A drop of blood */
  readonly droplet: HTMLCanvasElement;
  /** Small spatters for hits, in a few shapes */
  readonly spatters: readonly HTMLCanvasElement[];
  /** A jagged chunk of debris, tinted when drawn */
  readonly chunk: HTMLCanvasElement;
  /** Blackened blast marks, in a few shapes */
  readonly scorches: readonly HTMLImageElement[];
  /** Broken ground, cracked out from its middle */
  readonly cracks: readonly HTMLCanvasElement[];
  /** The ground broken open where something dug itself out of it, in a few shapes */
  readonly pits: readonly TPit[];
  /** A short curl of foam, as the sea's own ripples are drawn, for a boat's wash */
  readonly foam: ImageSource;
  /** A stretch of the mark a sliding tire leaves, soft at its sides, along x */
  readonly tread: HTMLCanvasElement;
  /** A round saw blade in flight */
  readonly blade: HTMLCanvasElement;
  /** A rocket in flight, its nose to the right */
  readonly rocket: HTMLCanvasElement;
}

/**
 * Paints a square canvas.
 *
 * @param size Its width and height, in pixels
 * @param paint Draws on it
 * @returns The canvas
 */
function canvas(size: number, paint: (context: CanvasRenderingContext2D, size: number) => void): HTMLCanvasElement {
  return paintCanvas(size, size, context => paint(context, size));
}

/**
 * A seeded random, so the effects look the same every visit.
 *
 * @param seed Any integer
 * @returns Numbers from 0 up to 1
 */
function dice(seed: number): () => number {
  let state = seed;

  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;

    return state / 4294967296;
  };
}

/**
 * Paints ground broken by something heavy, in the art's flat shades: splits run out from the middle and across from
 * one to the next, so it lies in plates, some sunk darker, each split with a paler lip where its edge catches the light.
 *
 * @param seed The dice's seed
 * @returns The canvas
 */
function cracks(seed: number): HTMLCanvasElement {
  const roll = dice(seed);

  return canvas(256, (context, size) => {
    const middle = size / 2;
    const count = 9;
    // How far out each arm's joints lie, as shares of its length.
    const joints = [0, 0.3, 0.62, 1] as const;
    const arms = Array.from({ length: count }, (_, arm) => {
      const angle = ((arm + (roll() - 0.5) * 0.5) / count) * Math.PI * 2;
      const length = size * (0.28 + roll() * 0.18);

      return joints.map((share) => {
        const way = angle + (share > 0 ? (roll() - 0.5) * 0.36 : 0);

        return { x: middle + Math.cos(way) * length * share, y: middle + Math.sin(way) * length * share };
      });
    });
    const splits: { readonly from: TVec; readonly to: TVec; readonly thick: number; readonly thin: number }[] = [];

    for (const [index, arm] of arms.entries()) {
      const next = arms[(index + 1) % count] ?? arm;

      for (let joint = 0; joint < joints.length - 1; joint++) {
        const { [joint]: from, [joint + 1]: to } = arm;
        const { [joint + 1]: across } = next;

        if (from && to && across) {
          splits.push({ from, to, thick: 9 - joint * 2.6, thin: 6.4 - joint * 2.6 });

          // The closer in, the more of the plates broke loose, and some sank.
          if (joint < 2 && roll() < 0.95 - joint * 0.45) {
            splits.push({ from: to, to: across, thick: 5 - joint * 1.6, thin: 4 - joint * 1.6 });
          }

          if (joint === 0 && roll() < 0.55) {
            context.fillStyle = "rgba(24, 20, 17, 0.4)";
            context.beginPath();
            [from, to, across].forEach(({ x, y }) => context.lineTo(x, y));
            context.closePath();
            context.fill();
          }
        }
      }
    }

    for (const [color, shift] of [["rgba(205, 196, 180, 0.42)", 3], ["rgba(26, 22, 19, 0.92)", 0]] as const) {
      context.fillStyle = color;

      for (const { from, to, thick, thin } of splits) {
        const side = Math.atan2(to.y - from.y, to.x - from.x) + Math.PI / 2;
        const [x, y] = [Math.cos(side) / 2, Math.sin(side) / 2];

        context.beginPath();
        context.moveTo(from.x + x * thick, from.y + y * thick + shift);
        context.lineTo(to.x + x * thin, to.y + y * thin + shift);
        context.lineTo(to.x - x * thin, to.y - y * thin + shift);
        context.lineTo(from.x - x * thick, from.y - y * thick + shift);
        context.closePath();
        context.fill();
      }
    }
  });
}

/**
 * Paints a ragged spatter of blood.
 *
 * @param seed Varies its shape
 * @returns The canvas
 */
function spatter(seed: number): HTMLCanvasElement {
  const roll = dice(seed);

  return canvas(48, (context, size) => {
    const middle = size / 2;

    context.fillStyle = "#6e0f10";

    for (let drop = 0; drop < 9; drop++) {
      const angle = roll() * Math.PI * 2;
      const reach = drop === 0 ? 0 : 4 + roll() * 15;
      const radius = drop === 0 ? 8 : 1.5 + roll() * 3.5;

      context.beginPath();
      context.ellipse(middle + Math.cos(angle) * reach, middle + Math.sin(angle) * reach, radius, radius * (0.7 + roll() * 0.3), angle, 0, Math.PI * 2);
      context.fill();
    }

    // A darker, wetter middle.
    context.fillStyle = "rgba(40, 4, 6, 0.45)";
    context.beginPath();
    context.arc(middle, middle, 5, 0, Math.PI * 2);
    context.fill();
  });
}

let textures: TFxTextures | undefined;

/**
 * Gets the effects' images, painting them the first time.
 *
 * @returns The images
 */
export function fxTextures(): TFxTextures {
  textures ??= {
    smoke: Resources.fx.smoke,
    cloud: Resources.fx.cloud,
    fireball: paintedImage(canvas(64, (context, size) => {
      const roll = dice(13);

      // A lumpy flame: a few offset blobs, hotter toward the middle.
      for (let lick = 0; lick < 5; lick++) {
        const angle = roll() * Math.PI * 2;
        const reach = roll() * size * 0.12;

        blob(context, size / 2 + Math.cos(angle) * reach, size / 2 + Math.sin(angle) * reach, size * (0.26 + roll() * 0.1), ["rgba(255,190,80,0.75)", "rgba(240,90,20,0.45)", "rgba(160,30,10,0)"]);
      }

      blob(context, size / 2, size / 2, size * 0.2, ["rgba(255,250,220,0.95)", "rgba(255,210,110,0.6)", "rgba(255,160,60,0)"]);
    })),
    flare: Resources.fx.flare.image,
    foam: paintedImage(canvas(48, (context, size) => {
      const middle = size / 2;

      context.strokeStyle = "#dfeeea";
      context.lineWidth = 5;
      context.lineCap = "round";
      context.beginPath();
      context.moveTo(size * 0.1, middle + 2);
      context.quadraticCurveTo(size * 0.3, middle - 9, middle, middle);
      context.quadraticCurveTo(size * 0.7, middle + 9, size * 0.9, middle - 2);
      context.stroke();
    })),
    glow: canvas(64, (context, size) => blob(context, size / 2, size / 2, size / 2, ["rgba(255,255,255,1)", "rgba(255,255,255,0.35)", "rgba(255,255,255,0)"])),
    casing: canvas(8, (context) => {
      context.fillStyle = "#5a3d12";
      context.fillRect(1, 2, 6, 4);
      context.fillStyle = "#d9a933";
      context.fillRect(1, 2, 5, 3);
      context.fillStyle = "#fff0b0";
      context.fillRect(2, 2, 3, 1);
    }),
    droplet: canvas(8, (context, size) => blob(context, size / 2, size / 2, size / 2, ["#8c1416", "#6e0f10", "rgba(110,15,16,0)"])),
    spatters: [spatter(3), spatter(5), spatter(9), spatter(17)],
    chunk: canvas(12, (context) => {
      context.fillStyle = "#ffffff";
      context.beginPath();
      context.moveTo(2, 1);
      context.lineTo(10, 3);
      context.lineTo(11, 9);
      context.lineTo(4, 11);
      context.lineTo(1, 6);
      context.closePath();
      context.fill();
      context.fillStyle = "rgba(0,0,0,0.3)";
      context.fillRect(5, 6, 5, 4);
    }),
    blade: canvas(32, (context, size) => {
      const middle = size / 2;
      const teeth = 10;

      // A toothed steel disk in the art's flat shades, outlined dark as everything is.
      context.beginPath();

      for (let tooth = 0; tooth < teeth; tooth++) {
        const angle = (tooth / teeth) * Math.PI * 2;
        const next = ((tooth + 0.75) / teeth) * Math.PI * 2;

        context.lineTo(middle + Math.cos(angle) * 14, middle + Math.sin(angle) * 14);
        context.lineTo(middle + Math.cos(next) * 10, middle + Math.sin(next) * 10);
      }

      context.closePath();
      context.fillStyle = "#c3ccd3";
      context.strokeStyle = "#1c2024";
      context.lineWidth = 2;
      context.fill();
      context.stroke();

      for (const [radius, color] of [[7.5, "#98a3ac"], [4.5, "#d3452f"], [1.8, "#1c2024"]] as const) {
        context.beginPath();
        context.arc(middle, middle, radius, 0, Math.PI * 2);
        context.fillStyle = color;
        context.fill();
      }
    }),
    // Painted in the launcher's own flat shades: a red nose, a brass band, an olive body and dark fins.
    rocket: canvas(48, (context, size) => {
      const middle = size / 2;
      const shape = (color: string, points: readonly (readonly [number, number])[]): void => {
        context.beginPath();
        points.forEach(([x, y]) => context.lineTo(x, middle + y));
        context.closePath();
        context.fillStyle = color;
        context.fill();
      };
      const body = [[4, -8], [13, -5], [27, -5], [30, -7], [36, -7], [45, 0], [36, 7], [30, 7], [27, 5], [13, 5], [4, 8]] as const;

      shape("#1c1a17", body);
      context.strokeStyle = "#1c1a17";
      context.lineWidth = 3;
      context.lineJoin = "round";
      context.stroke();
      shape("#33363a", [[4, -8], [13, -5], [13, 5], [4, 8]]);
      shape("#5c6547", [[11, -5], [28, -5], [28, 5], [11, 5]]);
      shape("#76805b", [[11, -5], [28, -5], [28, -1.5], [11, -1.5]]);
      shape("#c08a34", [[27, -5], [30, -7], [30, 7], [27, 5]]);
      shape("#a8281e", [[30, -7], [36, -7], [45, 0], [36, 7], [30, 7]]);
      shape("#d3452f", [[30, -7], [36, -7], [45, 0], [30, -1]]);
    }),
    tread: paintCanvas(16, 12, (context) => {
      const edge = context.createLinearGradient(0, 0, 0, 12);

      for (const [at, solid] of [[0, 0], [0.22, 0.75], [0.42, 1], [0.5, 0.62], [0.58, 1], [0.78, 0.75], [1, 0]] as const) {
        edge.addColorStop(at, `rgba(22, 19, 17, ${solid})`);
      }

      context.fillStyle = edge;
      context.fillRect(0, 0, 16, 12);
    }),
    scorches: Resources.fx.scorches.map(scorch => scorch.image),
    cracks: [cracks(7), cracks(21), cracks(34)],
    pits: [7, 20, 33].map(paintPit),
  };

  return textures;
}
