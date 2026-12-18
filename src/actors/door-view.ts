import type { Sprite } from "excalibur";
import type { TGrid } from "../core/grid";
import type { TDoor } from "../core/level";

import { Actor, GraphicsGroup, vec } from "excalibur";

import { depthAt } from "../art/depth";
import { tileCenter } from "../core/grid";



/**
 * The sprites a door is drawn with: one barrier per tile, turned to run along the door.
 */
export interface TDoorSprites {
  /** For a door running left to right */
  readonly across: Sprite;
  /** For a door running top to bottom */
  readonly along: Sprite;
}

/**
 * A closed door: a row of barricades across its tiles, which disappears once it's bought open.
 */
export class DoorView extends Actor {
  readonly door: TDoor;

  /**
   * Builds the barricade.
   *
   * @param grid The map grid
   * @param door The door
   * @param sprites The barrier sprites, at map art resolution
   * @param scale How large map art is drawn
   */
  constructor(grid: TGrid, door: TDoor, sprites: TDoorSprites, scale: number) {
    const bottom = Math.max(...door.tiles.map(tile => tile.y)) + 1;
    const left = Math.min(...door.tiles.map(tile => tile.x));
    const horizontal = new Set(door.tiles.map(tile => tile.y)).size === 1;
    const sprite = horizontal ? sprites.across : sprites.along;

    super({ pos: vec(left * grid.tileSize, bottom * grid.tileSize), anchor: vec(0, 0), z: depthAt(bottom * grid.tileSize) });
    this.door = door;

    // Each barrier sits centered on its tile, standing on the tile's bottom edge.
    this.graphics.use(new GraphicsGroup({
      useAnchor: false,
      members: door.tiles.map((tile) => {
        const center = tileCenter(grid, tile);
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
