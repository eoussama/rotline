import type { Actor } from "excalibur";
import type { TWallTier } from "../content/building";
import type { TLookSheet } from "./look-sheet";

import { Resources, Sheets } from "../resources";
import { LookSheet } from "./look-sheet";



/**
 * What's drawn for the walls the player builds, by what they're made of: a wall as it joins those around
 * it, and a gate.
 */
export type TWallLook = TWallTier | `${TWallTier}Gate`;

/**
 * The walls' sheet. A wall has a frame for each mix of sides it carries on from, by their edge bits, and
 * one more for standing on its own up and down the screen; a gate has one shut and one open across the
 * screen, then the same up and down it.
 */
export type TWallSheet = TLookSheet<TWallLook>;

/**
 * The frame of a wall on its own up and down the screen, after those for every mix of sides.
 */
const ALONE_ALONG = 16;

/**
 * The sheet every wall is drawn from.
 */
const SHEET = new LookSheet<TWallLook>(Resources.building, Sheets.building);

/**
 * How a piece stands: a wall by the sides it carries on from, or a gate, shut or open, and whether it
 * runs up and down the screen.
 */
export interface TPieceLook {
  readonly tier: TWallTier;
  readonly gate: boolean;
  readonly edges: number;
  readonly turned: boolean;
  readonly open: boolean;
}

/**
 * Draws a piece, standing on where its actor is.
 *
 * @param actor The actor that shows it
 * @param look How it stands
 * @param stage How worn, 0 for new up to the last of the wear stages
 */
export function drawPiece(actor: Actor, look: TPieceLook, stage = 0): void {
  if (look.gate) {
    SHEET.draw(actor, `${look.tier}Gate`, stage, (look.turned ? 2 : 0) + (look.open ? 1 : 0));
  }
  else {
    SHEET.draw(actor, look.tier, stage, look.edges === 0 && look.turned ? ALONE_ALONG : look.edges);
  }
}

/**
 * Pictures a make of wall, to show on the page.
 *
 * @param tier The make
 * @returns The picture, as an image address
 */
export function wallPicture(tier: TWallTier): string {
  return SHEET.picture([{ look: tier }]);
}

/**
 * Paints every wall at every stage of wear ahead of time, so each shows its wear as soon as it's worn down.
 *
 * @returns When they're all painted
 */
export async function paintWalls(): Promise<void> {
  await SHEET.paint();
}
