import type { ImageSource, Sprite } from "excalibur";

import type { TRandom } from "../core/random";

import { pickOne, seededRandom } from "../core/random";
import { seedOf } from "../core/seed";
import { blob, paintCanvas, paintedImage } from "./canvas";



/**
 * How many battered looks a breakable prop goes through before it breaks.
 */
export const WEAR_STAGES = 3;

/**
 * How a prop wears, stage by stage: grime darkening it, cracks across it, and chunks knocked off
 * its edges, each stage keeping the last one's damage and adding more.
 */
const WEAR = {
  /** How much darker each stage makes it */
  grime: 0.16,
  /** Cracks added each stage */
  cracks: 2,
  /** How thick cracks are, as a share of the image's width */
  crackWidth: 1 / 11,
  /** Chunks missing at each stage, and how big, as a share of the image's width */
  chunks: [0, 1, 3, 5],
  chunkSize: 0.17,
  crack: "rgba(24, 18, 14, 0.85)",
  /** The light edge along each crack, so it reads as a split in a faceted surface */
  glint: "rgba(255, 244, 228, 0.25)",
} as const;

/**
 * How a car wears, stage by stage: dents in its panels, how many and how big, in its image's pixels, and how they're
 * shaded; soot over them from the second stage on; and holes shot through, with the bare metal around each.
 */
const DENTS = {
  panels: 3,
  size: 15,
  hollow: "rgba(20, 18, 20, 0.34)",
  rim: "rgba(255, 246, 232, 0.3)",
  soot: 3,
  holes: 5,
  hole: 2,
  bare: "rgba(214, 208, 198, 0.75)",
  dark: "#171412",
} as const;

/**
 * Each prop image's battered looks, by its path and stage, painted once and shared.
 */
const worn = new Map<string, ImageSource>();

/**
 * Gets a prop's sprite as battered as a stage: the same sprite, size and tint, its image grimier,
 * cracked and chipped.
 *
 * @param whole The prop's sprite, undamaged
 * @param stage How battered, 0 for whole up to {@link WEAR_STAGES}
 * @returns The sprite
 */
export function wornSprite(whole: Sprite, stage: number): Sprite {
  return batteredSprite(whole, stage, paintWorn);
}

/**
 * Gets a car's sprite as battered as a stage: panels stove in, holes shot through them, and soot spreading over
 * them.
 *
 * @param whole The car's sprite, undamaged
 * @param stage How battered, 0 for whole up to {@link WEAR_STAGES}
 * @returns The sprite
 */
export function dentedSprite(whole: Sprite, stage: number): Sprite {
  return batteredSprite(whole, stage, paintDented);
}

/**
 * Gets a sprite as battered as a stage, its image painted the first time it's asked for.
 *
 * @param whole The sprite, undamaged
 * @param stage How battered, 0 for whole up to {@link WEAR_STAGES}
 * @param paint What paints the damage over its image, with dice of its own
 * @returns The sprite
 */
function batteredSprite(whole: Sprite, stage: number, paint: (image: CanvasImageSource, width: number, height: number, stage: number, seed: number) => HTMLCanvasElement): Sprite {
  if (stage <= 0) {
    return whole;
  }

  const { path, image } = whole.image;
  const key = `${path}|${stage}`;
  let source = worn.get(key);

  if (!source) {
    source = paintedImage(paint(image, image.naturalWidth, image.naturalHeight, stage, seedOf(path)?.value ?? 1));
    worn.set(key, source);
  }

  const sprite = whole.clone();

  sprite.image = source;

  return sprite;
}

/**
 * Paints a prop's battered looks ahead of the first blow, unless they are already: the browser can take
 * most of a second to ready a picture painted in the middle of a fight.
 *
 * @param whole The prop's sprite, undamaged
 */
export function readyWorn(whole: Sprite): void {
  if (!worn.has(`${whole.image.path}|1`)) {
    void whole.image.ready.then(() => {
      for (let stage = 1; stage <= WEAR_STAGES; stage++) {
        wornSprite(whole, stage);
      }
    });
  }
}

/**
 * Paints a car's first dents ahead of the first blow, unless they are already, for the same reason. The next look
 * after those can wait until they show.
 *
 * @param whole The car's sprite, undamaged
 */
export function readyDented(whole: Sprite): void {
  if (!worn.has(`${whole.image.path}|1`)) {
    void whole.image.ready.then(() => dentedSprite(whole, 1));
  }
}

/**
 * Paints an image battered: the same dice for every stage, so each adds to the one before. Its
 * cracks and chips are sized by its width, or by a size given for a long, low image whose width
 * would make them too big.
 *
 * @param image The image
 * @param width Its width
 * @param height Its height
 * @param stage How battered
 * @param seed Its own dice
 * @param size What its cracks and chips are sized by
 * @returns The battered image
 */
export function paintWorn(image: CanvasImageSource, width: number, height: number, stage: number, seed: number, size = width): HTMLCanvasElement {
  return paintCanvas(width, height, (context) => {
    context.drawImage(image, 0, 0);

    const edges = edgesOf(context, width, height);
    const cracks = seededRandom(seed);
    const chunks = seededRandom(seed + 1);

    // Grime and cracks only over the prop itself.
    context.globalCompositeOperation = "source-atop";
    context.fillStyle = `rgba(32, 26, 22, ${WEAR.grime * stage})`;
    context.fillRect(0, 0, width, height);

    for (let crack = 0; crack < WEAR.cracks * stage; crack++) {
      crackAcross(context, cracks, width, height, size);
    }

    // Chunks knocked off its outline.
    context.globalCompositeOperation = "destination-out";

    for (let chunk = 0; chunk < (WEAR.chunks[stage] ?? 0); chunk++) {
      const at = pickOne(edges, chunks);

      if (at) {
        chipOff(context, chunks, at, size);
      }
    }
  }, true);
}

/**
 * Paints a car's image battered: the same dice for every stage, so each adds to the one before.
 *
 * @param image The image
 * @param width Its width
 * @param height Its height
 * @param stage How battered
 * @param seed Its own dice
 * @returns The battered image
 */
function paintDented(image: CanvasImageSource, width: number, height: number, stage: number, seed: number): HTMLCanvasElement {
  return paintCanvas(width, height, (context) => {
    const dents = seededRandom(seed);
    const holes = seededRandom(seed + 1);
    const soot = seededRandom(seed + 2);

    context.drawImage(image, 0, 0);
    // Only over the car itself.
    context.globalCompositeOperation = "source-atop";

    for (let dent = 0; dent < DENTS.panels * stage; dent++) {
      const at = { x: width * (0.08 + dents() * 0.84), y: height * (0.1 + dents() * 0.72) };
      const corners = Array.from({ length: 5 }, (_, corner) => {
        const angle = ((corner + dents() * 0.7) / 5) * Math.PI * 2;
        const reach = DENTS.size * (0.55 + dents() * 0.6);

        return { x: at.x + Math.cos(angle) * reach, y: at.y + Math.sin(angle) * reach * 0.72 };
      });

      // The light catches its lower rim.
      facet(context, corners, 0, 2.4, DENTS.rim);
      facet(context, corners, 0, 0, DENTS.hollow);
    }

    for (let smear = 0; smear < DENTS.soot * (stage - 1); smear++) {
      const radius = DENTS.size * (1.6 + soot());

      blob(context, width * (0.08 + soot() * 0.84), height * (0.05 + soot() * 0.75), radius, ["rgba(24, 20, 18, 0.62)", "rgba(24, 20, 18, 0.4)", "rgba(24, 20, 18, 0)"]);
    }

    for (let hole = 0; hole < DENTS.holes * stage; hole++) {
      const at = { x: width * (0.06 + holes() * 0.88), y: height * (0.12 + holes() * 0.74) };

      for (const [radius, color] of [[DENTS.hole * 1.75, DENTS.bare], [DENTS.hole, DENTS.dark]] as const) {
        context.fillStyle = color;
        context.beginPath();
        context.arc(at.x, at.y, radius, 0, Math.PI * 2);
        context.fill();
      }
    }
  });
}

/**
 * Fills an angular patch.
 *
 * @param context The canvas
 * @param corners Its corners
 * @param x How far to draw it off them, across
 * @param y How far to draw it off them, down
 * @param color Its color
 */
function facet(context: CanvasRenderingContext2D, corners: readonly { readonly x: number; readonly y: number }[], x: number, y: number, color: string): void {
  context.fillStyle = color;
  context.beginPath();
  corners.forEach((corner, index) => (index === 0 ? context.moveTo(corner.x + x, corner.y + y) : context.lineTo(corner.x + x, corner.y + y)));
  context.closePath();
  context.fill();
}

/**
 * Lists points along an image's outline, above its foot, where chunks can come off.
 *
 * @param context The canvas holding the image
 * @param width Its width
 * @param height Its height
 * @returns The points
 */
function edgesOf(context: CanvasRenderingContext2D, width: number, height: number): { x: number; y: number }[] {
  const { data } = context.getImageData(0, 0, width, height);
  const solid = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < width && y < height && (data[(y * width + x) * 4 + 3] ?? 0) > 160;
  const edges: { x: number; y: number }[] = [];

  for (let y = 0; y < height * 0.85; y += 2) {
    for (let x = 0; x < width; x += 2) {
      if (solid(x, y) && !(solid(x + 2, y) && solid(x - 2, y) && solid(x, y + 2) && solid(x, y - 2))) {
        edges.push({ x, y });
      }
    }
  }

  return edges;
}

/**
 * Draws a crack: a few straight, jagged segments, dark with a light edge.
 *
 * @param context The canvas
 * @param random The dice
 * @param width The image's width
 * @param height The image's height
 * @param size What the crack is sized by
 */
function crackAcross(context: CanvasRenderingContext2D, random: TRandom, width: number, height: number, size: number): void {
  const points = [{ x: width * (0.2 + random() * 0.6), y: height * (0.1 + random() * 0.7) }];
  let angle = random() * Math.PI * 2;

  for (let segment = 0; segment < 3 + Math.floor(random() * 3); segment++) {
    const last = points.at(-1)!;
    const length = size * (0.08 + random() * 0.08);

    angle += (random() - 0.5) * 1.4;
    points.push({ x: last.x + Math.cos(angle) * length, y: last.y + Math.sin(angle) * length });
  }

  const line = Math.max(2, size * WEAR.crackWidth);

  for (const [color, offset] of [[WEAR.glint, line * 0.6], [WEAR.crack, 0]] as const) {
    context.strokeStyle = color;
    context.lineWidth = line;
    context.lineJoin = "miter";
    context.beginPath();
    points.forEach((point, index) => (index === 0 ? context.moveTo(point.x + offset, point.y + offset) : context.lineTo(point.x + offset, point.y + offset)));
    context.stroke();
  }
}

/**
 * Knocks a chunk off: an angular bite out of the image around a point on its outline.
 *
 * @param context The canvas, erasing
 * @param random The dice
 * @param at The point
 * @param at.x Across
 * @param at.y Down
 * @param size What the chunk is sized by
 */
function chipOff(context: CanvasRenderingContext2D, random: TRandom, at: { x: number; y: number }, size: number): void {
  const radius = size * WEAR.chunkSize * (0.8 + random() * 0.5);
  const corners = 5;

  context.beginPath();

  for (let corner = 0; corner < corners; corner++) {
    const angle = (corner / corners) * Math.PI * 2 + random() * 0.6;
    const reach = radius * (0.6 + random() * 0.6);
    const x = at.x + Math.cos(angle) * reach;
    const y = at.y + Math.sin(angle) * reach;

    if (corner === 0) {
      context.moveTo(x, y);
    }
    else {
      context.lineTo(x, y);
    }
  }

  context.closePath();
  context.fill();
}
