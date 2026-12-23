import type { TNullable } from "@eoussama/core";
import type { Actor } from "excalibur";
import type { BarricadeView } from "../actors/barricade-view";
import type { TDoorSprites } from "../actors/door-view";
import type { TWindowPieces } from "../actors/window-view";
import type { Stage } from "../art/stage";
import type { TTile } from "../core/grid";
import type { TDoor, TWindow } from "../core/level";
import type { TScore } from "../core/scoring";
import type { TOffer } from "../core/stations";
import type { TVec } from "../core/vec";
import type { Level } from "./level";

import { isDefined } from "@eoussama/core";

import { DoorView } from "../actors/door-view";
import { WindowView } from "../actors/window-view";
import { artScale, propPiece, propSprite } from "../art/map-art";
import { inScene } from "../art/stage";
import { BoxIndex } from "../core/box-index";
import { tileCenter, tilesBox } from "../core/grid";
import { boardsLeft, doorOffer, isDamaged, isStanding, MAX_BOARDS, nearestCovering, windowOffer } from "../core/level";
import { boxAround, distance } from "../core/vec";
import { SETTINGS } from "../settings";



/**
 * How wide the buckets doors and windows are filed in are, in world units: a few tiles.
 */
const REACH_BUCKET = 128;

/**
 * A door or window the player can use, what it offers, and how far away it is.
 */
export type TBarricadeInReach
  = | { readonly kind: "door"; readonly door: TDoor; readonly offer: TOffer; readonly distance: number; readonly view: Actor }
    | { readonly kind: "window"; readonly window: TWindow; readonly offer: TOffer; readonly distance: number; readonly view: Actor };

/**
 * Splits a door's tiles where windows in its line come between them.
 *
 * @param tiles The door's tiles, in order along its line
 * @returns Each stretch's tiles
 */
function stretchesOf(tiles: readonly TTile[]): TTile[][] {
  const stretches: TTile[][] = [];

  for (const tile of tiles) {
    const last = stretches.at(-1)?.at(-1);

    if (last && Math.abs(tile.x - last.x) + Math.abs(tile.y - last.y) === 1) {
      stretches.at(-1)?.push(tile);
    }
    else {
      stretches.push([tile]);
    }
  }

  return stretches;
}

/**
 * The level's doors and windows on screen: barricades that vanish once a door is bought, and
 * planks that come and go as zombies tear them off and the player nails them back.
 */
export class Barricades {
  readonly #stage: Stage;
  readonly #level: Level;
  #doors: DoorView[] = [];
  #windows: WindowView[] = [];
  /** The doors and windows filed by where they stand, so finding those in reach looks only nearby */
  readonly #doorsAt = new BoxIndex<DoorView>(REACH_BUCKET);
  readonly #windowsAt = new BoxIndex<WindowView>(REACH_BUCKET);
  readonly #sprites: TDoorSprites;
  readonly #pieces: TWindowPieces;
  readonly #scale: number;

  /**
   * Starts with no doors or windows; the town adds them as it's built.
   *
   * @param stage The town's stage
   * @param level The level
   */
  constructor(stage: Stage, level: Level) {
    const boards = Array.from({ length: MAX_BOARDS + 1 }, (_, count) => count);

    this.#stage = stage;
    this.#level = level;
    this.#scale = artScale(level.data.grid.tileSize);
    this.#sprites = { across: [propSprite("barrier-striped-0")], along: [propSprite("barrier-slant-0"), propSprite("barrier-slant-1")] };
    this.#pieces = {
      across: boards.map(count => propPiece(`window-across-${count}`)),
      along: boards.map(count => propPiece(`window-along-${count}`)),
    };
  }

  /**
   * Puts up new doors and windows.
   *
   * @param doors The doors
   * @param windows The windows
   */
  add(doors: readonly TDoor[], windows: readonly TWindow[]): void {
    const { data } = this.#level;

    for (const door of doors) {
      // Each stretch between its windows sorts on its own, so windows show in front of what's behind.
      for (const tiles of stretchesOf(door.tiles)) {
        const view = this.#stage.add(new DoorView(data.grid, door, tiles, this.#sprites, this.#scale));

        this.#doors.push(view);
        this.#doorsAt.add(tilesBox(data.grid, tiles), view);
      }
    }

    for (const window of windows) {
      const view = this.#stage.add(new WindowView(data.grid, window, this.#pieces, this.#scale));

      this.#windows.push(view);
      this.#windowsAt.add(tilesBox(data.grid, window.tiles), view);
    }
  }

  /**
   * Shows the doors and windows as they stand: opened doors gone, with the windows in their line,
   * and the boards of each window in the scene.
   */
  update(): void {
    const { state } = this.#level;

    this.#doors = this.#clear(this.#doors, view => state.open.has(view.door.id));
    this.#windows = this.#clear(this.#windows, view => !isStanding(state, view.window));

    for (const view of this.#windows) {
      if (inScene(view)) {
        view.show(boardsLeft(state, view.window));
      }
    }
  }

  /**
   * Starts clearing away what's been bought open, and takes out of the town what has cleared.
   *
   * @param views The doors or windows
   * @param opened Whether one has been bought open
   * @returns The ones still in the town
   */
  #clear<T extends BarricadeView>(views: T[], opened: (view: T) => boolean): T[] {
    let cleared = false;

    for (const view of views) {
      if (view.cleared) {
        this.#stage.remove(view);
        cleared = true;
      }
      else if (!view.opening && opened(view)) {
        view.open();
      }
    }

    return cleared ? views.filter(view => !view.cleared) : views;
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
    const reach = boxAround(feet, range);
    const door = nearestCovering(this.#doorsAt.itemsNear(reach).filter(view => !state.open.has(view.door.id)), distanceTo, range);
    const window = nearestCovering(this.#windowsAt.itemsNear(reach).filter(view => isDamaged(state, view.window) && isStanding(state, view.window)), distanceTo, range);

    if (isDefined(window) && (!isDefined(door) || window.distance < door.distance)) {
      const offer = windowOffer(state, window.item.window, score, SETTINGS.windows.boardPrice, occupied(window.item.window));

      return offer ? { kind: "window", window: window.item.window, offer, distance: window.distance, view: window.item } : null;
    }

    return door ? { kind: "door", door: door.item.door, offer: doorOffer(door.item.door, score), distance: door.distance, view: door.item } : null;
  }
}
