import type { Engine, ImageSource } from "excalibur";
import type { TDirection } from "./direction";

import { invariant } from "@eoussama/core";
import { Actor, Animation, SpriteSheet, vec } from "excalibur";

import { DIRECTIONS } from "./direction";
import { idleFrame, SPRITE_LAYOUT, walkFrames } from "./sprite-layout";



/**
 * What a character is doing, which picks its animation.
 */
export type TCharacterState = "idle" | "move";

/**
 * How much larger than the sprite sheet characters are drawn.
 */
const SCALE = 5;

/**
 * Gets the name a character graphic is registered under.
 *
 * @param state The character state
 * @param direction The direction faced
 * @returns The graphic name, such as `move-left`
 */
function graphicName(state: TCharacterState, direction: TDirection): string {
  return `${state}-${direction}`;
}

/**
 * A character drawn from a directional sprite sheet.
 */
export class Character extends Actor {
  protected direction: TDirection = "down";
  protected state: TCharacterState = "idle";

  readonly #sheet: ImageSource;

  /**
   * Creates a character drawn from a sprite sheet.
   *
   * @param sheet The sprite sheet image, laid out as {@link SPRITE_LAYOUT}
   */
  constructor(sheet: ImageSource) {
    super({ scale: vec(SCALE, SCALE) });
    this.#sheet = sheet;
  }

  /**
   * Places the character at the center of the screen and registers its graphics.
   *
   * @param engine The engine object
   */
  override onInitialize(engine: Engine): void {
    this.pos = engine.screen.center;

    const sheet = SpriteSheet.fromImageSource({
      image: this.#sheet,
      grid: {
        columns: SPRITE_LAYOUT.columns,
        rows: SPRITE_LAYOUT.rows,
        spriteWidth: SPRITE_LAYOUT.frameWidth,
        spriteHeight: SPRITE_LAYOUT.frameHeight,
      },
    });

    for (const direction of DIRECTIONS) {
      const idle = sheet.sprites[idleFrame(direction)];

      invariant(idle, `The sprite sheet has no idle frame for "${direction}"`);

      this.graphics.add(graphicName("idle", direction), idle);
      this.graphics.add(
        graphicName("move", direction),
        Animation.fromSpriteSheet(sheet, walkFrames(direction), SPRITE_LAYOUT.frameDurationMs),
      );
    }

    this.graphics.use(graphicName(this.state, this.direction));
  }

  /**
   * Shows the graphic for the current state and direction.
   */
  override onPostUpdate(): void {
    const name = graphicName(this.state, this.direction);

    if (this.graphics.current !== this.graphics.getGraphic(name)) {
      this.graphics.use(name);
    }
  }
}
