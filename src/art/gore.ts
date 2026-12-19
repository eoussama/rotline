import type { TNullable } from "@eoussama/core";
import type { TGoreLook, TGorePart } from "../content/gore";
import type { TZombieKind } from "../content/zombies";
import type { TRandom } from "../core/random";

import { GORE_LOOK, GORE_PARTS, gorePiece, LOOSE_GORE } from "../content/gore";
import { pickOne } from "../core/random";
import { Resources, Sheets } from "../resources";
import { paintCanvas } from "./canvas";
import { zombieScale } from "./wardrobe";



/**
 * Where one pose of a gore piece sits in the gore sheet, in pixels.
 */
interface TGoreRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * The gore sheet's layout, saved by the sprite baker: how many times the characters' detail it's
 * baked at, and each piece's poses by name.
 */
export interface TGoreSheet {
  readonly detail: number;
  readonly pieces: Readonly<Record<string, readonly TGoreRect[]>>;
}

/**
 * How much larger than life gore is drawn, so a head or limb reads at a glance among the blood.
 */
const ENLARGE = 1.5;

/**
 * Each piece's poses as images, cut from the sheet once it's loaded.
 */
let poses: TNullable<ReadonlyMap<string, readonly HTMLCanvasElement[]>> = null;

/**
 * Cuts every piece's poses out of the gore sheet, once.
 *
 * @returns The poses, by piece
 */
function cutPoses(): ReadonlyMap<string, readonly HTMLCanvasElement[]> {
  poses ??= new Map(Object.entries(Sheets.gore.pieces).map(([name, rects]) => [
    name,
    rects.map(rect => paintCanvas(rect.width, rect.height, context => context.drawImage(Resources.gore.image, rect.x, rect.y, rect.width, rect.height, 0, 0, rect.width, rect.height))),
  ]));

  return poses;
}

/**
 * Picks one pose of a gore piece.
 *
 * @param name The piece, such as `walker-head`
 * @param random The dice
 * @returns The image, or `null` when there's no such piece
 */
function goreImage(name: string, random: TRandom): TNullable<HTMLCanvasElement> {
  return pickOne(cutPoses().get(name) ?? [], random);
}

/**
 * What a kind of zombie sheds: its own head and limbs, where its model has them, and loose flesh
 * and bone, all drawn at its size.
 */
export interface TGore {
  /** How large its pieces are drawn */
  readonly scale: number;
  /** A pose of a piece of its own, or `null` when its model has none such */
  readonly part: (part: TGorePart, random: TRandom) => TNullable<HTMLCanvasElement>;
  /** A pose of a random one of its limbs, or `null` when it has none */
  readonly limb: (random: TRandom) => TNullable<HTMLCanvasElement>;
  /** A pose of a random loose chunk of flesh or bone */
  readonly loose: (random: TRandom) => TNullable<HTMLCanvasElement>;
}

/**
 * Gets what a kind of zombie sheds.
 *
 * @param kind The kind
 * @returns Its gore
 */
export function goreOf(kind: TZombieKind): TGore {
  const look: TNullable<TGoreLook> = GORE_LOOK[kind];
  const parts = look ? GORE_PARTS[look] : [];
  const limbs = parts.filter(part => part !== "head");
  const piece = (part: TNullable<TGorePart>, random: TRandom): TNullable<HTMLCanvasElement> => (look && part && parts.includes(part) ? goreImage(gorePiece(look, part), random) : null);

  return {
    scale: (zombieScale(kind) * ENLARGE) / Sheets.gore.detail,
    part: (part, random) => piece(part, random),
    limb: random => piece(pickOne(limbs, random) ?? null, random),
    loose: random => goreImage(pickOne(LOOSE_GORE, random) ?? LOOSE_GORE[0], random),
  };
}
