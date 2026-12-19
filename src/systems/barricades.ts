import type { TNullable } from "@eoussama/core";
import type { TiledResource } from "@excaliburjs/plugin-tiled";
import type { Actor, Scene } from "excalibur";
import type { TDoor, TWindow } from "../core/level";
import type { TScore } from "../core/scoring";
import type { TOffer } from "../core/stations";
import type { TVec } from "../core/vec";
import type { Level } from "./level";

import { isDefined } from "@eoussama/core";

import { DoorView } from "../actors/door-view";
import { WindowView } from "../actors/window-view";
import { propPiece, propSprite } from "../art/tiled-map";
import { tileCenter } from "../core/grid";
import { ALONG_WINDOW_LENGTHS, boardsLeft, doorOffer, isDamaged, MAX_BOARDS, nearestCovering, windowOffer } from "../core/level";
import { distance } from "../core/vec";
import { SETTINGS } from "../settings";



/**
 * A door or window the player can use, what it offers, and how far away it is.
 */
export type TBarricadeInReach
  = | { readonly kind: "door"; readonly door: TDoor; readonly offer: TOffer; readonly distance: number; readonly view: Actor }
    | { readonly kind: "window"; readonly window: TWindow; readonly offer: TOffer; readonly distance: number; readonly view: Actor };

/**
 * The level's doors and windows on screen: barricades that vanish once a door is bought, and
 * planks that come and go as zombies tear them off and the player nails them back.
 */
export class Barricades {
  readonly #scene: Scene;
  readonly #level: Level;
  readonly #doors: DoorView[];
  readonly #windows: WindowView[];

  /**
   * Puts up every door and window.
   *
   * @param scene The scene
   * @param level The level
   * @param map The loaded map, whose props draw the doors
   */
  constructor(scene: Scene, level: Level, map: TiledResource) {
    const grid = level.data.grid;
    const scale = grid.tileSize / map.map.tilewidth;
    const sprites = { across: [propSprite(map, "barrier-striped-0")], along: [propSprite(map, "barrier-slant-0"), propSprite(map, "barrier-slant-1")] };

    this.#scene = scene;
    this.#level = level;
    this.#doors = level.data.doors.map(door => new DoorView(grid, door, sprites, scale));
    const boards = Array.from({ length: MAX_BOARDS + 1 }, (_, count) => count);
    const pieces = {
      across: boards.map(count => propPiece(map, `window-across-${count}`)),
      along: Object.keys(ALONG_WINDOW_LENGTHS).map(size => boards.map(count => propPiece(map, `window-along-${size}-${count}`))),
    };

    this.#windows = level.data.windows.map(window => new WindowView(level.data, window, pieces, scale));

    for (const view of [...this.#doors, ...this.#windows]) {
      scene.add(view);
    }
  }

  /**
   * Shows the doors and windows as they stand: opened doors gone, and each window's boards.
   */
  update(): void {
    for (const view of this.#doors) {
      const open = this.#level.state.open.has(view.door.id);

      // An opened door clears itself away, then leaves the scene; a fresh run stands it again.
      if (open && view.scene && !view.opening) {
        view.open();
      }
      else if (!open && !view.scene) {
        view.close();
        this.#scene.add(view);
      }
    }

    for (const view of this.#windows) {
      view.show(boardsLeft(this.#level.state, view.window));
    }
  }

  /**
   * Finds the closed door or damaged window closest to the player, within reach.
   *
   * @param feet Where the player stands
   * @param score The run's score, which pays for doors and boards
   * @param range How far the player can reach
   * @param occupied Whether a zombie stands in a window's gap, which holds off rebuilding it
   * @returns The door or window and its offer, or `null`
   */
  nearest(feet: TVec, score: TScore, range: number, occupied: (window: TWindow) => boolean): TNullable<TBarricadeInReach> {
    const { data, state } = this.#level;
    const distanceTo = (tile: { x: number; y: number }): number => distance(tileCenter(data.grid, tile), feet);
    const door = nearestCovering(this.#doors.filter(view => !state.open.has(view.door.id)), distanceTo, range);
    const window = nearestCovering(this.#windows.filter(view => isDamaged(state, view.window)), distanceTo, range);

    if (isDefined(window) && (!isDefined(door) || window.distance < door.distance)) {
      const offer = windowOffer(state, window.item.window, score, SETTINGS.windows.boardPrice, occupied(window.item.window));

      return offer ? { kind: "window", window: window.item.window, offer, distance: window.distance, view: window.item } : null;
    }

    return door ? { kind: "door", door: door.item.door, offer: doorOffer(door.item.door, score), distance: door.distance, view: door.item } : null;
  }
}
