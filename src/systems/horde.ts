import type { Scene } from "excalibur";
import type { Player } from "../actors/characters/player";
import type { TCharacterSkin } from "../art/skin";
import type { TFlowField } from "../core/flow-field";
import type { TGrid, TTile } from "../core/grid";
import type { TVec } from "../core/vec";

import { invariant } from "@eoussama/core";

import { Zombie } from "../actors/characters/zombie";
import { keepAway, resolveCircle } from "../core/collision";
import { computeFlowField, flowDirection, flowDistance } from "../core/flow-field";
import { tileAt, tileCenter } from "../core/grid";
import { SpatialHash } from "../core/spatial-hash";
import { normalize } from "../core/vec";
import { SETTINGS } from "../settings";



/**
 * Within this many tiles of the player, zombies walk straight at them instead of following tiles.
 */
const DIRECT_CHASE_TILES = 1.5;

/**
 * How strongly overlapping zombies push each other apart.
 */
const SEPARATION = 0.6;

/**
 * Each spawn tick adds one zombie, plus one more for every this many missing from the target.
 */
const SPAWN_BATCH_DIVISOR = 20;

/**
 * Zombies pick a variant number below this; it is reduced to however many skins there are,
 * so a multiple of every likely skin count keeps variants evenly spread.
 */
const ZOMBIE_VARIANTS = 12;

/**
 * Spawns zombies at the map's spawn tiles, walks them to the player along a shared flow field,
 * keeps them from stacking up and lets them attack.
 */
export class Horde {
  readonly #scene: Scene;
  readonly #grid: TGrid;
  readonly #spawns: readonly TTile[];
  readonly #active: Zombie[] = [];
  readonly #pool: Zombie[] = [];
  readonly #hash = new SpatialHash<Zombie>(SETTINGS.tileSize);
  #field: TFlowField | undefined;
  #spawnTimer = 0;
  #kills = 0;
  readonly #skins: readonly TCharacterSkin[];
  target: number;

  /**
   * Creates the horde.
   *
   * @param scene The scene zombies are added to
   * @param grid The map grid
   * @param spawns The tiles zombies appear on
   * @param target How many zombies to keep alive
   * @param skins How zombies are drawn; each zombie wears one, for variety
   */
  constructor(scene: Scene, grid: TGrid, spawns: readonly TTile[], target: number, skins: readonly TCharacterSkin[]) {
    this.#scene = scene;
    this.#grid = grid;
    this.#spawns = spawns;
    this.target = target;
    this.#skins = skins;
  }

  /**
   * Picks the skin for a zombie variant.
   *
   * @param variant The zombie's variant
   * @returns The skin
   */
  #skinFor(variant: number): TCharacterSkin {
    const skin = this.#skins[variant % this.#skins.length];

    invariant(skin, "The horde has no zombie skins");

    return skin;
  }

  /**
   * The zombies alive right now.
   *
   * @returns The active zombies
   */
  get zombies(): readonly Zombie[] {
    return this.#active;
  }

  /**
   * How many zombies have been killed since the last reset.
   *
   * @returns The kill count
   */
  get kills(): number {
    return this.#kills;
  }

  /**
   * Removes every zombie and resets the kill count.
   */
  reset(): void {
    for (const zombie of this.#active) {
      this.#scene.remove(zombie);
      this.#pool.push(zombie);
    }

    this.#active.length = 0;
    this.#hash.clear();
    this.#field = undefined;
    this.#spawnTimer = 0;
    this.#kills = 0;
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

    zombie.health -= amount;

    if (zombie.health > 0) {
      return false;
    }

    const index = this.#active.indexOf(zombie);

    if (index !== -1) {
      this.#active.splice(index, 1);
    }

    this.#scene.remove(zombie);
    this.#pool.push(zombie);
    this.#kills++;

    return true;
  }

  /**
   * Spawns, moves and attacks for one frame.
   *
   * @param player The player everything chases
   * @param seconds The frame time
   */
  update(player: Player, seconds: number): void {
    const playerPosition = { x: player.pos.x, y: player.pos.y };
    const playerTile = tileAt(this.#grid, playerPosition);

    if (!this.#field || this.#field.target.x !== playerTile.x || this.#field.target.y !== playerTile.y) {
      this.#field = computeFlowField(this.#grid, playerTile);
    }

    this.#spawn(seconds);
    this.#rebuildHash();

    for (const zombie of this.#active) {
      this.#move(zombie, playerPosition, this.#field, seconds);
      this.#attack(zombie, player, seconds);
    }
  }

  /**
   * Spawns a zombie every interval while fewer than the target are alive.
   *
   * @param seconds The frame time
   */
  #spawn(seconds: number): void {
    this.#spawnTimer -= seconds;

    if (this.#spawnTimer > 0 || this.#active.length >= this.target) {
      return;
    }

    this.#spawnTimer = SETTINGS.horde.spawnInterval;

    // One at a time near the target; in batches when far below it, such as a large `?zombies=`.
    const batch = Math.min(this.target - this.#active.length, 1 + Math.floor((this.target - this.#active.length) / SPAWN_BATCH_DIVISOR));

    for (let count = 0; count < batch; count++) {
      this.#spawnOne();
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
   * Spawns one zombie at a random spawn tile.
   */
  #spawnOne(): void {
    const tile = this.#spawns[Math.floor(Math.random() * this.#spawns.length)];

    if (!tile) {
      return;
    }

    const center = tileCenter(this.#grid, tile);
    const jitter = SETTINGS.tileSize * 0.25;
    const zombie = this.#pool.pop() ?? this.#createZombie();

    zombie.revive(
      { x: center.x + (Math.random() - 0.5) * jitter, y: center.y + (Math.random() - 0.5) * jitter },
      SETTINGS.zombie.speed + (Math.random() - 0.5) * 2 * SETTINGS.zombie.speedVariance,
    );
    this.#active.push(zombie);
    this.#scene.add(zombie);
  }

  /**
   * Indexes the zombies by position for neighbor and hit lookups.
   */
  #rebuildHash(): void {
    this.#hash.clear();

    for (const zombie of this.#active) {
      this.#hash.insert(zombie, zombie.pos.x, zombie.pos.y);
    }
  }

  /**
   * Walks a zombie toward the player, pushed apart from its neighbors and out of walls.
   *
   * @param zombie The zombie
   * @param target The player's position
   * @param field The flow field toward the player
   * @param seconds The frame time
   */
  #move(zombie: Zombie, target: TVec, field: TFlowField, seconds: number): void {
    const position = { x: zombie.pos.x, y: zombie.pos.y };
    const tile = tileAt(this.#grid, position);
    const heading = flowDistance(this.#grid, field, tile) <= DIRECT_CHASE_TILES
      ? normalize({ x: target.x - position.x, y: target.y - position.y })
      : flowDirection(this.#grid, field, tile);
    const radius = SETTINGS.zombie.radius;
    let pushX = 0;
    let pushY = 0;

    this.#hash.query(position.x, position.y, radius * 2, (other) => {
      if (other === zombie) {
        return;
      }

      const dx = position.x - other.pos.x;
      const dy = position.y - other.pos.y;
      const distance = Math.hypot(dx, dy);
      const overlap = radius * 2 - distance;

      if (overlap <= 0) {
        return;
      }

      if (distance === 0) {
        pushX += Math.random() - 0.5;
        pushY += Math.random() - 0.5;

        return;
      }

      pushX += (dx / distance) * overlap * SEPARATION;
      pushY += (dy / distance) * overlap * SEPARATION;
    });

    const step = zombie.speed * seconds;
    const moved = {
      x: position.x + heading.x * step + pushX,
      y: position.y + heading.y * step + pushY,
    };
    const next = resolveCircle(this.#grid, keepAway(moved, target, radius + SETTINGS.player.radius), radius);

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
