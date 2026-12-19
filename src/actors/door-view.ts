import type { Engine, Sprite } from "excalibur";
import type { TGrid } from "../core/grid";
import type { TDoor } from "../core/level";

import { invariant } from "@eoussama/core";
import { Actor, GraphicsGroup, vec } from "excalibur";

import { depthAt } from "../art/depth";
import { tileCenter } from "../core/grid";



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
 * Seconds a door takes to clear out of the way once bought open.
 */
const OPEN_SECONDS = 0.55;

/**
 * How high its barriers jump as they're thrown aside, in world units.
 */
const OPEN_JUMP = 12;

/**
 * A closed door: a row of barricades across its tiles, which are thrown aside once it's bought
 * open.
 */
export class DoorView extends Actor {
  readonly door: TDoor;

  /**
   * The tiles the door covers, which the player reaches it from.
   *
   * @returns The tiles
   */
  get tiles(): TDoor["tiles"] {
    return this.door.tiles;
  }

  /** Seconds into clearing away once opened, or `null` while it stands */
  #opening: number | null = null;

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
    const choices = horizontal ? sprites.across : sprites.along;

    super({ pos: vec(left * grid.tileSize, bottom * grid.tileSize), anchor: vec(0, 0), z: depthAt(bottom * grid.tileSize) });
    this.door = door;

    // Each barrier sits centered on its tile, standing on the tile's bottom edge.
    this.graphics.use(new GraphicsGroup({
      useAnchor: false,
      members: door.tiles.map((tile, index) => {
        const center = tileCenter(grid, tile);
        const sprite = choices[index % choices.length];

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

  /**
   * Whether it is clearing away.
   *
   * @returns Whether it is opening
   */
  get opening(): boolean {
    return this.#opening !== null;
  }

  /**
   * Whether the door has cleared away, so it can leave the town.
   *
   * @returns Whether it has
   */
  get cleared(): boolean {
    return this.#opening !== null && this.#opening >= OPEN_SECONDS;
  }

  /**
   * Starts clearing the door away.
   */
  open(): void {
    this.#opening = 0;
  }

  /**
   * Stands the door again, for a fresh run.
   */
  close(): void {
    this.#opening = null;
    this.graphics.opacity = 1;
    this.graphics.offset.setTo(0, 0);
    this.rotation = 0;
  }

  /**
   * Plays the door clearing away: its barriers jump, tip and fade.
   *
   * @param _engine The engine object
   * @param elapsed The frame time in milliseconds
   */
  override onPreUpdate(_engine: Engine, elapsed: number): void {
    if (this.#opening === null) {
      return;
    }

    this.#opening += elapsed / 1000;

    const progress = Math.min(1, this.#opening / OPEN_SECONDS);

    this.graphics.opacity = 1 - progress * progress;
    this.graphics.offset.setTo(0, -Math.sin(progress * Math.PI) * OPEN_JUMP);
    this.rotation = progress * 0.08;
  }
}
