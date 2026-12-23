import type { Actor } from "excalibur";
import type { TPartId } from "../content/getaway";
import type { TLookSheet } from "./look-sheet";

import { Resources, Sheets } from "../resources";
import { LookSheet } from "./look-sheet";



/**
 * The sheet the boat's parts are drawn from. Each has a frame lying on the ground, and one without its
 * shadow, for held up.
 */
export type TPartSheet = TLookSheet<TPartId>;

/**
 * The sheet every part is drawn from.
 */
const SHEET = new LookSheet<TPartId>(Resources.parts, Sheets.parts);

/**
 * The pictures of parts for the page, painted as they're first asked for.
 */
const PICTURES = new Map<TPartId, string>();

/**
 * Draws a part, standing on where its actor is.
 *
 * @param actor The actor that shows it
 * @param part The part
 * @param held Whether it's held up, with no shadow of its own
 */
export function drawPart(actor: Actor, part: TPartId, held: boolean): void {
  SHEET.draw(actor, part, 0, held ? 1 : 0);
}

/**
 * Finds how far below where a part stands its picture goes on, such as to rest that edge in the player's
 * hands.
 *
 * @param part The part
 * @returns How far, in world units
 */
export function partFoot(part: TPartId): number {
  const { top, height } = SHEET.frame(part, 1);

  return (top + height) * SHEET.scale;
}

/**
 * Pictures a part, to show on the page.
 *
 * @param part The part
 * @returns The picture, as an image address
 */
export function partPicture(part: TPartId): string {
  const picture = PICTURES.get(part) ?? SHEET.picture([{ look: part, index: 1 }]);

  PICTURES.set(part, picture);

  return picture;
}
