import type { TDefenseId } from "../content/defenses";
import type { TPerkId } from "../content/perks";
import type { TMeleeId } from "../content/weapons";
import type { TStock } from "../core/armory";
import type { TTile } from "../core/grid";
import type { TRandom } from "../core/random";
import type { FragmentBuilder } from "./builder";

import { inStock } from "../core/armory";
import { hasBox } from "../core/box";
import { hangStand } from "./stands";



/**
 * Something a seed puts at a chosen crossing or inside a lot: a perk machine, a spot the mystery
 * box stands on, an upgrade bench, a supply chest, a stand with whatever weapon suits it or one
 * melee weapon, or a supply crate selling a defense.
 */
export type TLandmark
  = | { readonly kind: "perk"; readonly perk: TPerkId }
    | { readonly kind: "box" }
    | { readonly kind: "bench" }
    | { readonly kind: "chest" }
    | { readonly kind: "stand" }
    | { readonly kind: "melee"; readonly melee: TMeleeId }
    | { readonly kind: "defense"; readonly defense: TDefenseId };

/**
 * Checks whether a run can bring a landmark: nothing it sells is locked, and the box has something
 * to give.
 *
 * @param landmark The landmark
 * @param stock What the player's runs can bring
 * @returns Whether it can
 */
export function isOpen(landmark: TLandmark, stock: TStock): boolean {
  switch (landmark.kind) {
    case "perk":
      return inStock(stock, "perk", landmark.perk);

    case "melee":
      return inStock(stock, "melee", landmark.melee);

    case "defense":
      return inStock(stock, "defense", landmark.defense);

    case "box":
      return hasBox(stock);

    case "bench":

    case "chest":
      return inStock(stock, "station", landmark.kind);

    default:
      return true;
  }
}

/**
 * Puts a landmark on its spot before a lot's wall: a perk machine or the box's spot on the ground,
 * a bench, a chest, a stand or a supply crate on the wall behind.
 *
 * @param builder The fragment
 * @param landmark The landmark
 * @param slot Its spot, the ground before the wall
 * @param ring How far out it is, for what a stand holds
 * @param random The dice
 * @param stock What the player's runs can bring
 */
export function placeLandmark(builder: FragmentBuilder, landmark: TLandmark, slot: TTile, ring: number, random: TRandom, stock: TStock): void {
  const wall = { x: slot.x, y: slot.y - 1 };

  switch (landmark.kind) {
    case "perk":
      builder.perk(landmark.perk, slot);
      break;

    case "box":
      builder.box(slot);
      break;

    case "bench":

    case "chest":
      builder.station({ kind: landmark.kind }, wall);
      break;

    case "stand":
      hangStand(builder, wall, ring, random, stock);
      break;

    case "melee":
      builder.melee(landmark.melee, wall);
      break;

    case "defense":
      builder.station({ kind: "defense", defense: landmark.defense }, wall);
      break;
  }
}
