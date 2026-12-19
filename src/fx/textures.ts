import { ImageSource } from "excalibur";



/**
 * Small images the effects draw with, painted once at startup.
 */
export interface TFxTextures {
  /** A soft gray puff of smoke, for smoke particles */
  readonly smoke: ImageSource;
  /** A soft ball of flame, white-hot in the middle, for fire particles */
  readonly fireball: ImageSource;
  /** Muzzle flashes seen from above, pointing right, in a few shapes */
  readonly flashes: readonly HTMLCanvasElement[];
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
  /** A blackened blast mark */
  readonly scorch: HTMLCanvasElement;
}

/**
 * Paints a square canvas.
 *
 * @param size Its width and height, in pixels
 * @param paint Draws on it
 * @returns The canvas
 */
function canvas(size: number, paint: (context: CanvasRenderingContext2D, size: number) => void): HTMLCanvasElement {
  const created = document.createElement("canvas");
  const context = created.getContext("2d");

  created.width = size;
  created.height = size;

  if (context) {
    paint(context, size);
  }

  return created;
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
 * Fills a radial gradient circle.
 *
 * @param context The canvas
 * @param x Its center, across
 * @param y Its center, down
 * @param radius Its radius
 * @param stops The gradient's colors from the center out
 */
function blob(context: CanvasRenderingContext2D, x: number, y: number, radius: number, stops: readonly string[]): void {
  const gradient = context.createRadialGradient(x, y, 0, x, y, radius);

  stops.forEach((color, index) => gradient.addColorStop(index / Math.max(1, stops.length - 1), color));
  context.fillStyle = gradient;
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fill();
}

/**
 * Paints a muzzle flash: a bright core and flame tongues bursting forward.
 *
 * @param seed Varies the tongues
 * @returns The canvas, pointing right
 */
function flash(seed: number): HTMLCanvasElement {
  const roll = dice(seed);

  return canvas(64, (context, size) => {
    const middle = size / 2;

    context.translate(middle - 14, middle);
    context.globalCompositeOperation = "lighter";

    for (let tongue = 0; tongue < 5; tongue++) {
      const angle = (roll() - 0.5) * (tongue === 0 ? 0.1 : 1.3);
      const reach = (tongue === 0 ? 40 : 18 + roll() * 16);
      const width = tongue === 0 ? 7 : 3 + roll() * 3;

      context.save();
      context.rotate(angle);

      const gradient = context.createLinearGradient(0, 0, reach, 0);

      gradient.addColorStop(0, "rgba(255,250,220,1)");
      gradient.addColorStop(0.35, "rgba(255,210,90,0.95)");
      gradient.addColorStop(1, "rgba(255,110,20,0)");
      context.fillStyle = gradient;
      context.beginPath();
      context.moveTo(0, -width);
      context.quadraticCurveTo(reach * 0.6, -width * 0.6, reach, 0);
      context.quadraticCurveTo(reach * 0.6, width * 0.6, 0, width);
      context.closePath();
      context.fill();
      context.restore();
    }

    blob(context, 0, 0, 10, ["rgba(255,255,240,1)", "rgba(255,220,120,0.6)", "rgba(255,160,40,0)"]);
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
    smoke: ImageSource.fromHtmlCanvasElement(canvas(64, (context, size) => {
      const roll = dice(7);

      // Several overlapping puffs make a lumpy cloud rather than a perfect disc.
      for (let puff = 0; puff < 7; puff++) {
        const angle = roll() * Math.PI * 2;
        const reach = roll() * size * 0.16;

        blob(context, size / 2 + Math.cos(angle) * reach, size / 2 + Math.sin(angle) * reach, size * (0.2 + roll() * 0.14), ["rgba(150,146,140,0.55)", "rgba(120,116,110,0.25)", "rgba(100,96,90,0)"]);
      }
    })),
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
    flashes: [flash(11), flash(23), flash(37)],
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
    scorch: canvas(96, (context, size) => {
      const roll = dice(41);

      blob(context, size / 2, size / 2, size / 2, ["rgba(20,16,14,0.85)", "rgba(30,24,20,0.55)", "rgba(40,32,26,0)"]);

      // Soot streaks thrown out from the middle.
      context.strokeStyle = "rgba(18,14,12,0.5)";
      context.lineCap = "round";

      for (let streak = 0; streak < 14; streak++) {
        const angle = roll() * Math.PI * 2;
        const reach = size * (0.3 + roll() * 0.18);

        context.lineWidth = 2 + roll() * 3;
        context.beginPath();
        context.moveTo(size / 2, size / 2);
        context.lineTo(size / 2 + Math.cos(angle) * reach, size / 2 + Math.sin(angle) * reach);
        context.stroke();
      }
    }),
  };

  return textures;
}
