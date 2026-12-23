import type { Sprite } from "excalibur";
import type { TGrid } from "../core/grid";
import type { TDoor } from "../core/level";

import { invariant } from "@eoussama/core";
import { GraphicsGroup, vec } from "excalibur";

import { depthAt } from "../art/depth";
import { tileCenter } from "../core/grid";
import { BarricadeView } from "./barricade-view";



/**
 * The sprites a door is drawn with: one barrier per tile, taken in turn from the list for its
 * direction.
 */
export interface TDoorSprites {
  /** For a door running left to right */
  readonly across: readonly Sprite[];
  /** For a door running top to bottom: barriers at a slant, since one seen edge-on is a thin rail */
  readonly along: readonly Sprite[];
}

/**
 * A closed door, or a stretch of one between the windows in its line: a row of barricades across
 * its tiles, which are thrown aside once it's bought open.
 */
export class DoorView extends BarricadeView {
  readonly door: TDoor;
  /** The tiles this stretch of it covers, which the player reaches it from */
  readonly tiles: TDoor["tiles"];

  /**
   * Builds the barricade.
   *
   * @param grid The map grid
   * @param door The door
   * @param tiles The tiles of it to cover
   * @param sprites The barrier sprites, at map art resolution
   * @param scale How large map art is drawn
   */
  constructor(grid: TGrid, door: TDoor, tiles: TDoor["tiles"], sprites: TDoorSprites, scale: number) {
    const bottom = Math.max(...tiles.map(tile => tile.y)) + 1;
    const left = Math.min(...tiles.map(tile => tile.x));
    const horizontal = new Set(door.tiles.map(tile => tile.y)).size === 1;
    const choices = horizontal ? sprites.across : sprites.along;

    super({ pos: vec(left * grid.tileSize, bottom * grid.tileSize), anchor: vec(0, 0), z: depthAt(bottom * grid.tileSize) });
    this.door = door;
    this.tiles = tiles;

    // Each barrier sits centered on its tile, standing on the tile's bottom edge.
    this.graphics.use(new GraphicsGroup({
      useAnchor: false,
      members: tiles.map((tile) => {
        const center = tileCenter(grid, tile);
        // Taken in turn along the whole door, so its slants still zigzag past a window.
        const sprite = choices[(horizontal ? tile.x : tile.y) % choices.length];

        invariant(sprite, "A door needs barrier sprites");

        const drawn = sprite.clone();

        drawn.scale = vec(scale, scale);

        return {
          graphic: drawn,
          offset: vec(center.x - this.pos.x - (sprite.width * scale) / 2, (tile.y + 1) * grid.tileSize - this.pos.y - sprite.height * scale),
        };
      }),
    }));
  }
}
