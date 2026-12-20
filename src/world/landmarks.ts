import type { TDefenseId } from "../content/defenses";
import type { TPerkId } from "../content/perks";
import type { TTile } from "../core/grid";
import type { TRandom } from "../core/random";
import type { FragmentBuilder } from "./builder";

import { hangStand } from "./stands";



/**
 * Something a seed puts at a chosen crossing or inside a lot: a perk machine, a spot the mystery
 * box stands on, an upgrade bench, a weapon stand, or a supply crate selling a defense.
 */
export type TLandmark
  = | { readonly kind: "perk"; readonly perk: TPerkId }
    | { readonly kind: "box" }
    | { readonly kind: "bench" }
    | { readonly kind: "stand" }
    | { readonly kind: "defense"; readonly defense: TDefenseId };

/**
 * Puts a landmark on its spot before a lot's wall: a perk machine or the box's spot on the ground,
 * a bench, a stand or a supply crate on the wall behind.
 *
 * @param builder The fragment
 * @param landmark The landmark
 * @param slot Its spot, the ground before the wall
 * @param ring How far out it is, for what a stand holds
 * @param random The dice
 */
export function placeLandmark(builder: FragmentBuilder, landmark: TLandmark, slot: TTile, ring: number, random: TRandom): void {
  const wall = { x: slot.x, y: slot.y - 1 };

  switch (landmark.kind) {
    case "perk":
      builder.perk(landmark.perk, slot);
      break;

    case "box":
      builder.box(slot);
      break;

    case "bench":
      builder.station({ kind: "bench" }, wall);
      break;

    case "stand":
      hangStand(builder, wall, ring, random);
      break;

    case "defense":
      builder.station({ kind: "defense", defense: landmark.defense }, wall);
      break;
  }
}
