import type { TiledResource } from "@excaliburjs/plugin-tiled";
import type { Scene } from "excalibur";
import type { TPlacedPiece } from "../art/tiled-map";
import type { TVec } from "../core/vec";
import type { Level } from "./level";

import { Actor, Color, vec } from "excalibur";

import { placePiece, propPiece, showPiece } from "../art/tiled-map";



/**
 * Explosive barrels are tinted red, so they read as dangerous.
 */
const TINT = Color.fromHex("#ff8a7a");

/**
 * The level's explosive barrels: standing until shot, then gone until they're set up again.
 */
export class Barrels {
  readonly #level: Level;
  readonly #views: readonly TPlacedPiece[];

  /**
   * Stands every barrel up.
   *
   * @param scene The scene
   * @param level The level, which tracks which barrels still stand
   * @param map The loaded map, whose props tileset has the barrel
   */
  constructor(scene: Scene, level: Level, map: TiledResource) {
    const { tileSize } = level.data.grid;
    const scale = tileSize / map.map.tilewidth;

    const piece = propPiece(map, "barrel");

    piece.sprite.tint = TINT;
    this.#level = level;
    // Each base centered on its tile, like the barrels the map places; each blocks with its base,
    // the same as theirs.
    this.#views = level.data.barrels.map(tile => placePiece(scene, new Actor({ pos: vec((tile.x + 0.5) * tileSize, (tile.y + 0.5) * tileSize + (piece.depth * scale) / 2) }), piece, scale));
    level.standBarrels(this.#views.map(({ base, top }) => ({ box: base, body: { ...base, top } })));
  }

  /**
   * Gets where a barrel's middle is.
   *
   * @param index The barrel's index
   * @returns The position
   */
  center(index: number): TVec {
    const tile = this.#level.data.barrels[index] ?? { x: 0, y: 0 };
    const { tileSize } = this.#level.data.grid;

    return { x: (tile.x + 0.5) * tileSize, y: (tile.y + 0.5) * tileSize };
  }

  /**
   * Shows the barrels still standing.
   */
  update(): void {
    this.#views.forEach((view, index) => showPiece(view, this.#level.state.barrels.has(index)));
  }
}
