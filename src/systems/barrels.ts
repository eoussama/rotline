import type { TNullable } from "@eoussama/core";
import type { TiledResource } from "@excaliburjs/plugin-tiled";
import type { Scene } from "excalibur";
import type { TVec } from "../core/vec";
import type { Level } from "./level";

import { Actor, Color, vec } from "excalibur";

import { depthAt } from "../art/depth";
import { propSprite } from "../art/tiled-map";
import { tileAt } from "../core/grid";



/**
 * How much bigger than the kit's barrel an explosive one is drawn.
 */
const BARREL_SCALE = 1.4;

/**
 * Explosive barrels are tinted red, so they read as dangerous.
 */
const TINT = Color.fromHex("#ff8a7a");

/**
 * The level's explosive barrels: standing until shot, then gone until they're set up again.
 */
export class Barrels {
  readonly #level: Level;
  readonly #views: Actor[];

  /**
   * Stands every barrel up.
   *
   * @param scene The scene
   * @param level The level, which tracks which barrels still stand
   * @param map The loaded map, whose props tileset has the barrel
   */
  constructor(scene: Scene, level: Level, map: TiledResource) {
    const { tileSize } = level.data.grid;
    const mapScale = tileSize / map.map.tilewidth;
    const sprite = propSprite(map, "barrel");

    sprite.tint = TINT;
    this.#level = level;
    this.#views = level.data.barrels.map((tile) => {
      const bottom = (tile.y + 1) * tileSize - 4;
      const view = new Actor({ pos: vec((tile.x + 0.5) * tileSize, bottom), anchor: vec(0.5, 1), z: depthAt(bottom) });

      view.graphics.use(sprite.clone());
      view.scale = vec(mapScale * BARREL_SCALE, mapScale * BARREL_SCALE);
      scene.add(view);

      return view;
    });
  }

  /**
   * Finds the standing barrel on the tile a position lies in.
   *
   * @param position The position, such as where a bullet struck
   * @returns The barrel's index, or `null`
   */
  standingAt(position: TVec): TNullable<number> {
    const tile = tileAt(this.#level.data.grid, position);
    const index = this.#level.data.barrels.findIndex(barrel => barrel.x === tile.x && barrel.y === tile.y);

    return index !== -1 && this.#level.state.barrels.has(index) ? index : null;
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
    this.#views.forEach((view, index) => {
      view.graphics.isVisible = this.#level.state.barrels.has(index);
    });
  }
}
