import type { TGrid, TTile } from "../../core/grid";
import type { THealth } from "../../core/health";
import type { TVec } from "../../core/vec";

import { resolveCircle } from "../../core/collision";
import { tileCenter } from "../../core/grid";
import { createHealth, damage, isDead, tick } from "../../core/health";
import { add, scale } from "../../core/vec";
import { DEBUG } from "../../debug";
import { Resources } from "../../resources";
import { SETTINGS } from "../../settings";
import { Character } from "./character";
import { directionOf } from "./direction";



/**
 * Seconds the player flashes after being hit.
 */
const HURT_FLASH = 0.15;

/**
 * The character the player controls. Its logic is driven by the game scene through
 * {@link step}, not by the engine's physics.
 */
export class Player extends Character {
  #health: THealth = createHealth(SETTINGS.player.health, SETTINGS.player.regenDelay, SETTINGS.player.regenRate);
  #flash = 0;

  /**
   * Creates the player with the hero's sprite sheet.
   */
  constructor() {
    super({ sheet: Resources.hero, scale: SETTINGS.player.spriteScale });
    this.z = 10;
  }

  /**
   * The player's current health.
   *
   * @returns The health
   */
  get health(): THealth {
    return this.#health;
  }

  /**
   * Whether the player has died.
   *
   * @returns Whether health is gone
   */
  get dead(): boolean {
    return isDead(this.#health);
  }

  /**
   * Puts the player back at a tile with full health.
   *
   * @param grid The map grid
   * @param tile The spawn tile
   */
  reset(grid: TGrid, tile: TTile): void {
    const position = tileCenter(grid, tile);

    this.pos.setTo(position.x, position.y);
    this.#health = createHealth(SETTINGS.player.health, SETTINGS.player.regenDelay, SETTINGS.player.regenRate);
    this.#flash = 0;
    this.direction = "down";
    this.state = "idle";
    this.graphics.opacity = 1;
  }

  /**
   * Moves the player and updates its facing and health for one frame.
   *
   * @param grid The map grid, which blocks movement
   * @param move The movement input, at most length 1
   * @param aim The aim direction, or zero to face the way the player moves
   * @param seconds The frame time
   */
  step(grid: TGrid, move: TVec, aim: TVec, seconds: number): void {
    const next = add({ x: this.pos.x, y: this.pos.y }, scale(move, SETTINGS.player.speed * seconds));
    const resolved = resolveCircle(grid, next, SETTINGS.player.radius);

    this.pos.setTo(resolved.x, resolved.y);
    this.state = move.x === 0 && move.y === 0 ? "idle" : "move";
    this.direction = directionOf(aim.x === 0 && aim.y === 0 ? move : aim, this.direction);
    this.#health = tick(this.#health, seconds);
    this.#flash = Math.max(0, this.#flash - seconds);
    this.graphics.opacity = this.#flash > 0 ? 0.4 : 1;
  }

  /**
   * Hurts the player, unless the `?invincible` testing switch is on.
   *
   * @param amount The damage
   */
  hurt(amount: number): void {
    if (!DEBUG.invincible) {
      this.#health = damage(this.#health, amount);
    }

    this.#flash = HURT_FLASH;
  }
}
