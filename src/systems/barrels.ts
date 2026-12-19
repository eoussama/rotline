import type { TPlacedPiece, TPropPiece } from "../art/map-art";
import type { Stage } from "../art/stage";
import type { TVec } from "../core/vec";
import type { Level } from "./level";

import { Actor, Color, vec } from "excalibur";

import { artScale, placePiece, propPiece, showPiece } from "../art/map-art";
import { boxMiddle } from "../core/vec";



/**
 * Explosive barrels are tinted red, so they read as dangerous.
 */
const TINT = Color.fromHex("#ff8a7a");

/**
 * The level's explosive barrels: standing until shot, then gone until they're set up again.
 */
export class Barrels {
  readonly #stage: Stage;
  readonly #level: Level;
  readonly #piece: TPropPiece;
  readonly #views: TPlacedPiece[] = [];

  /**
   * Starts with no barrels; the town adds them as it's built.
   *
   * @param stage The town's stage
   * @param level The level, which tracks which barrels still stand
   */
  constructor(stage: Stage, level: Level) {
    this.#stage = stage;
    this.#level = level;
    this.#piece = propPiece("barrel");
    this.#piece.sprite.tint = TINT;
  }

  /**
   * Stands new barrels up, each base centered on its tile like the barrels the map places, blocking
   * with its base the same as theirs.
   *
   * @param indices The new barrels' indices in the level's list
   * @returns Each new barrel as drawn
   */
  add(indices: readonly number[]): readonly TPlacedPiece[] {
    const { barrels, grid } = this.#level.data;
    const { tileSize } = grid;
    const piece = this.#piece;
    const scale = artScale(tileSize);
    const placed = indices.flatMap((index) => {
      const tile = barrels[index];

      return tile ? [placePiece(this.#stage, new Actor({ pos: vec((tile.x + 0.5) * tileSize, (tile.y + 0.5) * tileSize + (piece.depth * scale) / 2) }), piece, scale)] : [];
    });

    this.#views.push(...placed);
    this.#level.addBarrels(placed.map(({ base, top }) => ({ box: base, body: { ...base, top } })));

    return placed;
  }

  /**
   * Gets where a barrel's middle is, wherever it stands now.
   *
   * @param index The barrel's index
   * @returns The position
   */
  center(index: number): TVec {
    const base = this.#level.barrelBase(index);

    return base ? boxMiddle(base) : { x: 0, y: 0 };
  }

  /**
   * Each barrel as drawn, by its index, for carrying.
   *
   * @returns The barrels
   */
  get pieces(): readonly TPlacedPiece[] {
    return this.#views;
  }

  /**
   * Shows the barrels still standing, and those carried or thrown, which cast no shadow off the ground.
   */
  update(): void {
    this.#views.forEach((view, index) => {
      const standing = this.#level.state.barrels.has(index);

      showPiece(view, standing || this.#level.lifted(index), standing);
    });
  }
}
