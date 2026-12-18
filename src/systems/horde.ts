import type { TNonEmptyArray, TNullable } from "@eoussama/core";
import type { Scene } from "excalibur";
import type { Player } from "../actors/characters/player";
import type { TCharacterSkin } from "../art/skin";
import type { TFlowField } from "../core/flow-field";
import type { TVec } from "../core/vec";
import type { Level } from "./level";


import { Zombie } from "../actors/characters/zombie";
import { keepAway, resolveCircle } from "../core/collision";
import { computeFlowField, flowDirection, flowDistance } from "../core/flow-field";
import { tileAt, tileCenter } from "../core/grid";
import { afterHit } from "../core/health";
import { boardedWindowAhead } from "../core/level";
import { SpatialHash } from "../core/spatial-hash";
import { distance, normalize } from "../core/vec";
import { SETTINGS } from "../settings";
import { ActorPool } from "./actor-pool";



/**
 * Within this many tiles of the player, zombies walk straight at them instead of following tiles.
 */
const DIRECT_CHASE_TILES = 1.5;

/**
 * How strongly overlapping zombies push each other apart.
 */
const SEPARATION = 0.6;

/**
 * The farthest a skin draws a body from where the character stands, in world units. Zombies are
 * indexed by their feet, so body lookups search this much farther.
 */
const BODY_REACH = SETTINGS.tileSize;

/**
 * Zombies pick a variant number below this; it is reduced to however many skins there are,
 * so a multiple of every likely skin count keeps variants evenly spread.
 */
const ZOMBIE_VARIANTS = 12;

/**
 * Called when a zombie dies, with where it fell.
 */
export type TKillListener = (position: TVec) => void;

/**
 * Spawns zombies at the map's spawn tiles when asked, walks them to the player along a shared
 * flow field, keeps them from stacking up and lets them attack.
 */
export class Horde {
  readonly #level: Level;
  readonly #zombies: ActorPool<Zombie>;
  readonly #hash = new SpatialHash<Zombie>(SETTINGS.tileSize);
  #field: TNullable<TFlowField> = null;
  /** The level version the field was built for */
  #fieldVersion = -1;
  readonly #skins: TNonEmptyArray<TCharacterSkin>;
  readonly #onKill: TKillListener;

  /**
   * Creates the horde.
   *
   * @param scene The scene zombies are added to
   * @param level The level, whose grids route and stop zombies and whose spawns they come from
   * @param skins How zombies are drawn; each zombie wears one, for variety
   * @param onKill Called when a zombie dies
   */
  constructor(scene: Scene, level: Level, skins: TNonEmptyArray<TCharacterSkin>, onKill: TKillListener) {
    this.#level = level;
    this.#skins = skins;
    this.#onKill = onKill;
    this.#zombies = new ActorPool<Zombie>(scene, () => this.#createZombie());
  }

  /**
   * Picks the skin for a zombie variant.
   *
   * @param variant The zombie's variant
   * @returns The skin
   */
  #skinFor(variant: number): TCharacterSkin {
    return this.#skins[variant % this.#skins.length] ?? this.#skins[0];
  }

  /**
   * The zombies alive right now.
   *
   * @returns The active zombies
   */
  get zombies(): readonly Zombie[] {
    return this.#zombies.active;
  }

  /**
   * Removes every zombie.
   */
  reset(): void {
    this.#zombies.reset();
    this.#hash.clear();
    this.#field = null;
  }

  /**
   * Visits the zombies near a position, for hit checks. Uses the positions from the start
   * of the frame.
   *
   * @param position The position
   * @param radius How far to look, beyond each zombie's own radius
   * @param visit Called with each nearby zombie
   */
  near(position: TVec, radius: number, visit: (zombie: Zombie) => void): void {
    this.#hash.query(position.x, position.y, radius + SETTINGS.zombie.radius, visit);
  }

  /**
   * Finds a living zombie whose drawn body covers a position.
   *
   * @param position The position
   * @param reach How far from a body's center still counts
   * @param skip Zombies to pass over, such as those a piercing bullet already hit
   * @returns The zombie, or `null`
   */
  bodyAt(position: TVec, reach: number, skip: (zombie: Zombie) => boolean = () => false): TNullable<Zombie> {
    let found: TNullable<Zombie> = null;

    this.#eachBody(position, reach, (zombie) => {
      if (!found && !skip(zombie)) {
        found = zombie;
      }
    });

    return found;
  }

  /**
   * Lists the living zombies whose drawn bodies are within reach of a position, such as for a
   * melee swing.
   *
   * @param position The position
   * @param reach How far from a body's center still counts
   * @returns The zombies
   */
  bodiesWithin(position: TVec, reach: number): Zombie[] {
    const found: Zombie[] = [];

    this.#eachBody(position, reach, zombie => found.push(zombie));

    return found;
  }

  /**
   * Visits the living zombies whose drawn bodies are within reach of a position.
   *
   * @param position The position
   * @param reach How far from a body's center still counts
   * @param visit Called with each zombie
   */
  #eachBody(position: TVec, reach: number, visit: (zombie: Zombie) => void): void {
    this.near(position, reach + BODY_REACH, (zombie) => {
      if (zombie.health > 0 && distance(zombie.bodyCenter, position) <= reach) {
        visit(zombie);
      }
    });
  }

  /**
   * Damages a zombie, killing it when its health runs out.
   *
   * @param zombie The zombie
   * @param amount The damage
   * @returns Whether the zombie died
   */
  hit(zombie: Zombie, amount: number): boolean {
    if (zombie.health <= 0) {
      return false;
    }

    zombie.health = afterHit(zombie.health, amount);

    if (zombie.health > 0) {
      return false;
    }

    this.#zombies.release(zombie);
    this.#onKill(zombie.pos.clone());

    return true;
  }

  /**
   * Moves and attacks for one frame.
   *
   * @param player The player everything chases
   * @param seconds The frame time
   */
  update(player: Player, seconds: number): void {
    const path = this.#level.grid("path");
    const playerTile = tileAt(path, player.pos);

    // Routes change when the player moves to another tile, or a door opens.
    if (!this.#field || this.#fieldVersion !== this.#level.version || this.#field.target.x !== playerTile.x || this.#field.target.y !== playerTile.y) {
      this.#field = computeFlowField(path, playerTile);
      this.#fieldVersion = this.#level.version;
    }

    this.#rebuildHash();

    for (const zombie of this.#zombies.active) {
      this.#move(zombie, player.pos, this.#field, seconds);
      this.#attack(zombie, player, seconds);
    }
  }

  /**
   * Creates a zombie with a random variant, wearing that variant's skin.
   *
   * @returns The zombie
   */
  #createZombie(): Zombie {
    const variant = Math.floor(Math.random() * ZOMBIE_VARIANTS);

    return new Zombie(this.#skinFor(variant), variant);
  }

  /**
   * Spawns a zombie at a random active spawn tile.
   *
   * @param health Its health, in pistol hits
   * @param speedFactor Multiplies its walking speed
   */
  spawn(health: number, speedFactor: number): void {
    const spawns = this.#level.spawns;
    const tile = spawns[Math.floor(Math.random() * spawns.length)];

    if (!tile) {
      return;
    }

    const center = tileCenter(this.#level.grid("path"), tile);
    const jitter = SETTINGS.tileSize * 0.25;

    this.#zombies.acquire().revive(
      { x: center.x + (Math.random() - 0.5) * jitter, y: center.y + (Math.random() - 0.5) * jitter },
      (SETTINGS.zombie.speed + (Math.random() - 0.5) * 2 * SETTINGS.zombie.speedVariance) * speedFactor,
      health,
    );
  }

  /**
   * Indexes the zombies by position for neighbor and hit lookups.
   */
  #rebuildHash(): void {
    this.#hash.clear();

    for (const zombie of this.#zombies.active) {
      this.#hash.insert(zombie, zombie.pos.x, zombie.pos.y);
    }
  }

  /**
   * Walks a zombie toward the player, pushed apart from its neighbors and out of walls. A zombie
   * whose path leads into a boarded window stops there and tears the boards off one by one.
   *
   * @param zombie The zombie
   * @param target The player's position
   * @param field The flow field toward the player
   * @param seconds The frame time
   */
  #move(zombie: Zombie, target: TVec, field: TFlowField, seconds: number): void {
    const position = zombie.pos;
    const path = this.#level.grid("path");
    const tile = tileAt(path, position);
    const route = flowDirection(path, field, tile);
    const window = boardedWindowAhead(this.#level.data, this.#level.state, tile, route);

    if (window) {
      zombie.tearing += seconds;
      zombie.tear(route);

      if (zombie.tearing >= SETTINGS.windows.tearSeconds) {
        zombie.tearing = 0;
        this.#level.changeBoards(window, -1);
      }

      return;
    }

    zombie.tearing = 0;

    const heading = flowDistance(path, field, tile) <= DIRECT_CHASE_TILES
      ? normalize({ x: target.x - position.x, y: target.y - position.y })
      : route;
    const radius = SETTINGS.zombie.radius;
    let pushX = 0;
    let pushY = 0;

    this.#hash.query(position.x, position.y, radius * 2, (other) => {
      if (other === zombie) {
        return;
      }

      const dx = position.x - other.pos.x;
      const dy = position.y - other.pos.y;
      const gap = distance(position, other.pos);
      const overlap = radius * 2 - gap;

      if (overlap <= 0) {
        return;
      }

      if (gap === 0) {
        pushX += Math.random() - 0.5;
        pushY += Math.random() - 0.5;

        return;
      }

      pushX += (dx / gap) * overlap * SEPARATION;
      pushY += (dy / gap) * overlap * SEPARATION;
    });

    const step = zombie.speed * seconds;
    const moved = {
      x: position.x + heading.x * step + pushX,
      y: position.y + heading.y * step + pushY,
    };
    const next = resolveCircle(this.#level.grid("zombie"), keepAway(moved, target, radius + SETTINGS.player.radius), radius);

    zombie.pos.setTo(next.x, next.y);
    zombie.walk(heading);
  }

  /**
   * Lets a zombie hit the player while touching them: a wind-up after first contact, then one
   * hit per cooldown. Losing contact resets the wind-up.
   *
   * @param zombie The zombie
   * @param player The player
   * @param seconds The frame time
   */
  #attack(zombie: Zombie, player: Player, seconds: number): void {
    const reach = SETTINGS.zombie.radius + SETTINGS.player.radius + 2;

    if (player.pos.distance(zombie.pos) > reach) {
      zombie.attackCooldown = SETTINGS.zombie.windUp;

      return;
    }

    zombie.attackCooldown -= seconds;

    if (zombie.attackCooldown > 0) {
      return;
    }

    player.hurt(SETTINGS.zombie.damage);
    zombie.attackCooldown = SETTINGS.zombie.attackCooldown;
  }
}
