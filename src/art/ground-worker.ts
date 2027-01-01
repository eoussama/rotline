import type { TNullable } from "@eoussama/core";
import type { TPieces } from "./ground-paint";
import type { TGroundAsked, TGroundPainted, TPiecesAt } from "./side-painter";

import { tryCatch } from "@eoussama/core";

import { groundSize, paintGround } from "./ground-paint";



/**
 * The street pieces, on their way or there, or `null` until it's told where they are.
 */
let pieces: TNullable<Promise<TPieces>> = null;

/**
 * Downloads the street pieces, which the browser still has from the page.
 *
 * @param at Where they are
 * @returns The pieces
 */
async function fetchPieces(at: TPiecesAt): Promise<TPieces> {
  const { url, tile, columns } = at;
  const file = await fetch(url);

  return { image: await createImageBitmap(await file.blob()), tile, columns };
}

/**
 * Paints a cell's ground.
 *
 * @param asked The cell
 * @returns Its pixels, or `null` where there's nothing to paint with
 */
async function paint(asked: TGroundAsked): Promise<TGroundPainted["pixels"]> {
  const laid = await pieces;

  if (!laid) {
    return null;
  }

  const size = groundSize(laid.tile);
  const context = new OffscreenCanvas(size, size).getContext("2d", { willReadFrequently: true });

  if (!context) {
    return null;
  }

  paintGround(context, asked.ground, laid);

  return context.getImageData(0, 0, size, size).data;
}

addEventListener("message", async ({ data }: MessageEvent<TGroundAsked | TPiecesAt>) => {
  if ("url" in data) {
    pieces = fetchPieces(data);

    return;
  }

  const [, pixels] = await tryCatch(paint(data));
  const painted: TGroundPainted = { id: data.id, pixels: pixels ?? null };

  postMessage(painted, { transfer: pixels ? [pixels.buffer] : [] });
});
