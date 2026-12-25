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
 * box stands on, an upgrade bench, a supply chest, a repair station, a stand with whatever weapon suits
 * it or one melee weapon, or a supply crate selling a defense.
 */
export type TLandmark
  = | { readonly kind: "perk"; readonly perk: TPerkId }
    | { readonly kind: "box" }
    | { readonly kind: "bench" }
    | { readonly kind: "chest" }
    | { readonly kind: "garage" }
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

    case "garage":
      return inStock(stock, "station", landmark.kind);

    default:
      return true;
  }
}

/**
 * What a repair station's bay is painted with.
 */
const BAY_LINES = "garage-bay";

/**
 * How far a repair station's bay reaches along the curb, either way from its middle, and over how many rows of the
 * street, in tiles.
 */
const BAY_SIZE = { aside: 2, rows: 2 } as const;

/**
 * Finds the middle of a repair station's bay, on the street past the sidewalk.
 *
 * @param slot The station's spot
 * @returns The bay's middle, in tiles
 */
function bayAt(slot: TTile): TTile {
  return { x: slot.x + 0.5, y: slot.y + 1 + BAY_SIZE.rows / 2 };
}

/**
 * Lists the tiles a repair station's bay takes up.
 *
 * @param slot The station's spot
 * @returns The tiles
 */
export function bayTiles(slot: TTile): TTile[] {
  const { aside, rows } = BAY_SIZE;

  return Array.from({ length: rows }, (_, row) => slot.y + 1 + row).flatMap(y => Array.from({ length: aside * 2 + 1 }, (_, index) => ({ x: slot.x - aside + index, y })));
}

/**
 * Puts a landmark on its spot before a lot's wall: a perk machine or the box's spot on the ground,
 * a bench, a chest, a stand or a supply crate on the wall behind, or a repair station there with its bay
 * painted along the curb.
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

    case "garage": {
      const { x, y } = bayAt(slot);
      const { width, depth } = builder.baseOf(BAY_LINES);

      builder.station({ kind: "garage" }, wall).placeBase(BAY_LINES, x - width / 2, y - depth / 2);
      break;
    }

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
