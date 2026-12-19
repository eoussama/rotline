import type { TNullable } from "@eoussama/core";
import type { TiledResource } from "@excaliburjs/plugin-tiled";
import type { Scene } from "excalibur";
import type { TDoor, TWindow } from "../core/level";
import type { TScore } from "../core/scoring";
import type { TOffer } from "../core/stations";
import type { TVec } from "../core/vec";
import type { Level } from "./level";

import { isDefined } from "@eoussama/core";

import { DoorView } from "../actors/door-view";
import { WindowView } from "../actors/window-view";
import { propSprite } from "../art/tiled-map";
import { tileCenter } from "../core/grid";
import { boardsLeft, doorOffer, nearestCovering, windowOffer } from "../core/level";
import { distance } from "../core/vec";



/**
 * A door or window the player can use, what it offers, and how far away it is.
 */
export type TBarricadeInReach
  = | { readonly kind: "door"; readonly door: TDoor; readonly offer: TOffer; readonly distance: number }
    | { readonly kind: "window"; readonly window: TWindow; readonly offer: TOffer; readonly distance: number };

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
    const sprites = { across: propSprite(map, "barrier-striped-0"), along: propSprite(map, "barrier-striped-1") };

    this.#scene = scene;
    this.#level = level;
    this.#doors = level.data.doors.map(door => new DoorView(grid, door, sprites, scale));
    this.#windows = level.data.windows.map(window => new WindowView(grid, window));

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
   * @param score The run's score, which pays for doors
   * @param range How far the player can reach
   * @param occupied Whether a zombie stands in a window's gap, which holds off rebuilding it
   * @returns The door or window and its offer, or `null`
   */
  nearest(feet: TVec, score: TScore, range: number, occupied: (window: TWindow) => boolean): TNullable<TBarricadeInReach> {
    const { data, state } = this.#level;
    const distanceTo = (tile: { x: number; y: number }): number => distance(tileCenter(data.grid, tile), feet);
    const door = nearestCovering(data.doors.filter(candidate => !state.open.has(candidate.id)), distanceTo, range);
    const window = nearestCovering(data.windows.filter(candidate => isDefined(windowOffer(state, candidate))), distanceTo, range);

    if (isDefined(window) && (!isDefined(door) || window.distance < door.distance)) {
      const offer = windowOffer(state, window.item, occupied(window.item));

      return offer ? { kind: "window", window: window.item, offer, distance: window.distance } : null;
    }

    return door ? { kind: "door", door: door.item, offer: doorOffer(door.item, score), distance: door.distance } : null;
  }
}
