import type { Color, Engine, ImageSource, Sprite } from "excalibur";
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
 * How a character is drawn.
 */
export interface TCharacterLook {
  /** The sprite sheet image, laid out as {@link SPRITE_LAYOUT} */
  readonly sheet: ImageSource;
  /** How much larger than the sheet the character is drawn */
  readonly scale: number;
  /** A color multiplied into the sprites, if any */
  readonly tint?: Color;
}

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
 * A character drawn from a directional sprite sheet. Subclasses set {@link direction} and
 * {@link state}; the matching graphic is shown after every update.
 */
export class Character extends Actor {
  protected direction: TDirection = "down";
  protected state: TCharacterState = "idle";

  readonly #look: TCharacterLook;

  /**
   * Creates a character.
   *
   * @param look How the character is drawn
   */
  constructor(look: TCharacterLook) {
    super({ scale: vec(look.scale, look.scale) });
    this.#look = look;
  }

  /**
   * Registers the character's graphics.
   *
   * @param _engine The engine object
   */
  override onInitialize(_engine: Engine): void {
    const sheet = SpriteSheet.fromImageSource({
      image: this.#look.sheet,
      grid: {
        columns: SPRITE_LAYOUT.columns,
        rows: SPRITE_LAYOUT.rows,
        spriteWidth: SPRITE_LAYOUT.frameWidth,
        spriteHeight: SPRITE_LAYOUT.frameHeight,
      },
    });
    const sprites = sheet.sprites.map(sprite => this.#tinted(sprite));

    for (const direction of DIRECTIONS) {
      const idle = sprites[idleFrame(direction)];

      invariant(idle, `The sprite sheet has no idle frame for "${direction}"`);

      this.graphics.add(graphicName("idle", direction), idle);
      this.graphics.add(graphicName("move", direction), new Animation({
        frames: walkFrames(direction).map((index) => {
          const graphic = sprites[index];

          invariant(graphic, `The sprite sheet has no walk frame ${index}`);

          return { graphic, duration: SPRITE_LAYOUT.frameDurationMs };
        }),
      }));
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

  /**
   * Copies a sprite with the character's tint, if it has one.
   *
   * @param sprite The sprite
   * @returns The sprite to draw
   */
  #tinted(sprite: Sprite): Sprite {
    const tint = this.#look.tint;

    if (!tint) {
      return sprite;
    }

    const copy = sprite.clone();

    copy.tint = tint;

    return copy;
  }
}
