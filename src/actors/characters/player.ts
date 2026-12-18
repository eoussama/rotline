import type { SurvivorSkin, TGear } from "../../art/survivor-skin";
import type { TGrid, TTile } from "../../core/grid";
import type { THealth } from "../../core/health";
import type { TVec } from "../../core/vec";

import { resolveCircle } from "../../core/collision";
import { tileCenter } from "../../core/grid";
import { createHealth, damage, isDead, tick } from "../../core/health";
import { add, scale } from "../../core/vec";
import { DEBUG } from "../../debug";
import { SETTINGS } from "../../settings";
import { Character } from "./character";



/**
 * Seconds the player flashes after being hit.
 */
const HURT_FLASH = 0.15;

/**
 * The character the player controls. Its logic is driven by the game scene through
 * {@link step}, not by the engine's physics.
 */
export class Player extends Character {
  readonly #skin: SurvivorSkin;
  readonly #onHurt: (amount: number) => void;
  #health: THealth = createHealth(SETTINGS.player.health, SETTINGS.player.regenDelay, SETTINGS.player.regenRate);
  #flash = 0;
  #swing = 0;
  #gear: Omit<TGear, "swinging"> = { gun: "pistol", tier: 0, melee: "knife" };
  /** Multiplies walking speed, such as with a perk */
  #speedFactor = 1;

  /**
   * Creates the player.
   *
   * @param skin How the player is drawn; the player keeps its gear on it
   * @param onHurt Called with the damage whenever the player is hurt, for sound and screen shake
   */
  constructor(skin: SurvivorSkin, onHurt: (amount: number) => void) {
    super(skin);
    this.#skin = skin;
    this.#onHurt = onHurt;
  }

  /**
   * Whether a melee swing is still playing.
   *
   * @returns Whether the player is swinging
   */
  get swinging(): boolean {
    return this.#swing > 0;
  }

  /**
   * Shows what the player has in hand.
   *
   * @param gear The gun, its tier and the melee weapon; whether it's swinging comes from the player
   */
  equip(gear: Omit<TGear, "swinging">): void {
    this.#gear = gear;
    this.#showGear();
  }

  /**
   * Starts a melee swing with the melee weapon in hand.
   *
   * @param melee The melee weapon
   */
  swing(melee: TGear["melee"]): void {
    this.#swing = this.#skin.swingSeconds(melee);
    this.#showGear();
  }

  /**
   * Hands the skin the gear to show, swinging or not.
   */
  #showGear(): void {
    this.#skin.setGear({ ...this.#gear, swinging: this.swinging });
  }

  /**
   * Raises the player's most health, and heals them to it.
   *
   * @param factor Multiplies the base health
   */
  toughen(factor: number): void {
    this.#health = { ...this.#health, max: SETTINGS.player.health * factor, current: SETTINGS.player.health * factor };
  }

  /**
   * Speeds the player up.
   *
   * @param factor Multiplies the base walking speed
   */
  quicken(factor: number): void {
    this.#speedFactor = factor;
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
    this.#speedFactor = 1;
    this.#flash = 0;
    this.#swing = 0;
    this.#showGear();
    this.facing = { x: 0, y: 1 };
    this.pose = "idle";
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
    const next = add(this.pos, scale(move, SETTINGS.player.speed * this.#speedFactor * seconds));
    const resolved = resolveCircle(grid, next, SETTINGS.player.radius);

    this.pos.setTo(resolved.x, resolved.y);
    this.pose = move.x === 0 && move.y === 0 ? "idle" : "move";
    // Facing holds still mid-swing, so turning doesn't restart the swing in a new direction.
    if (!this.swinging) {
      this.face(aim.x === 0 && aim.y === 0 ? move : aim);
    }

    this.#health = tick(this.#health, seconds);
    this.#flash = Math.max(0, this.#flash - seconds);
    this.#swing = Math.max(0, this.#swing - seconds);
    this.#showGear();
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
    this.#onHurt(amount);
  }
}
