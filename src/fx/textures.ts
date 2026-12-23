import { ImageSource } from "excalibur";

import { blob, paintCanvas } from "../art/canvas";
import { Resources } from "../resources";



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
  /** Muzzle flashes seen from above, pointing right, in a few shapes */
  readonly flashes: readonly HTMLImageElement[];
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
  /** A round saw blade in flight */
  readonly blade: HTMLCanvasElement;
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
    fireball: ImageSource.fromHtmlCanvasElement(canvas(64, (context, size) => {
      const roll = dice(13);

      // A lumpy flame: a few offset blobs, hotter toward the middle.
      for (let lick = 0; lick < 5; lick++) {
        const angle = roll() * Math.PI * 2;
        const reach = roll() * size * 0.12;

        blob(context, size / 2 + Math.cos(angle) * reach, size / 2 + Math.sin(angle) * reach, size * (0.26 + roll() * 0.1), ["rgba(255,190,80,0.75)", "rgba(240,90,20,0.45)", "rgba(160,30,10,0)"]);
      }

      blob(context, size / 2, size / 2, size * 0.2, ["rgba(255,250,220,0.95)", "rgba(255,210,110,0.6)", "rgba(255,160,60,0)"]);
    })),
    flashes: Resources.fx.muzzles.map(muzzle => muzzle.image),
    flare: Resources.fx.flare.image,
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
    scorches: Resources.fx.scorches.map(scorch => scorch.image),
  };

  return textures;
}
