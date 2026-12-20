import type { TNullable } from "@eoussama/core";
import type { Material, Scene } from "excalibur";
import type { Player } from "../actors/characters/player";
import type { TEliteKind } from "../content/elites";
import type { TBlast, TChill } from "../content/weapons";
import type { TZombieKind } from "../content/zombies";
import type { TBurn } from "../core/burn";
import type { TFlowField } from "../core/flow-field";
import type { TTile } from "../core/grid";
import type { TWindow } from "../core/level";
import type { TPowerMove, TPowerTarget } from "../core/powers";
import type { TBox, TVec } from "../core/vec";
import type { Carrying } from "./carrying";
import type { Level } from "./level";

import { isDefined } from "@eoussama/core";
import { Color } from "excalibur";

import { Zombie } from "../actors/characters/zombie";
import { zombieSkin } from "../art/wardrobe";
import { ELITE_BLAST, ELITE_SPLIT, ELITES } from "../content/elites";
import { isBoss, ZOMBIES } from "../content/zombies";
import { breakDown } from "../core/breakdown";
import { ignite, stepBurn } from "../core/burn";
import { keepAway, resolveCircle } from "../core/collision";
import { computeFlowField, flowDirection, flowDistance } from "../core/flow-field";
import { nearestTiles, tileAt, tileCenter } from "../core/grid";
import { afterHit } from "../core/health";
import { addPush, shove, stepPush } from "../core/knockback";
import { boardedWindowAhead, inWindow } from "../core/level";
import { strides } from "../core/mix";
import { endCharge, stepPowers } from "../core/powers";
import { pickOne } from "../core/random";
import { armoredDamage } from "../core/roster";
import { traceShot } from "../core/shot";
import { SpatialHash } from "../core/spatial-hash";
import { add, boxMiddle, distance, dot, inBox, length, normalize, rotate, scale, sub } from "../core/vec";
import { shaderMaterial } from "../fx/materials";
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
 * The farthest a skin draws a body from where the character stands, in world units, with room for
 * the boss. Zombies are indexed by their feet, so body lookups search this much farther.
 */
const BODY_REACH = SETTINGS.tileSize * 2;

/**
 * The biggest zombie's body radius, for neighbor lookups.
 */
const LARGEST_RADIUS = Math.max(...Object.values(ZOMBIES).map(spec => spec.radius));

/**
 * The step a big zombie's sight line is traced in, and how much of a charge's dash must be lost
 * to a wall for the charge to stop.
 */
const SIGHT_STEP = 8;

/**
 * How close a zombie's body must come to a window, past touching it, to tear at its boards.
 */
const TEAR_REACH = 4;

/**
 * The props the player set down, which zombies break through when they're held up against them.
 */
export type TBreakables = Pick<Carrying, "blocking" | "hit">;

/**
 * How far past a charging zombie's body a barrel's base middle can be and still be run into: about
 * half a barrel's width.
 */
const RAM_REACH = 10;
const STALLED = 0.5;

/**
 * What the horde reports as it fights.
 */
export interface THordeListeners {
  /**
   * A zombie took damage: how much it lost, whether it died, the way the hit went, and how hard it
   * was against the health it had left, past 1 for a hit harder than it needed
   */
  readonly hit: (zombie: Zombie, dealt: number, killed: boolean, travel: TNullable<TVec>, force: number) => void;
  /** A zombie died. It's already gone from the horde, but its state is intact */
  readonly kill: (zombie: Zombie) => void;
  /** A boss slammed the ground */
  readonly slam: (position: TVec) => void;
  /** A zombie spat or threw what it throws: from where, and where each lands */
  readonly hurl: (zombie: Zombie, targets: readonly TVec[]) => void;
  /** A screamer screamed, sending the zombies around into a frenzy */
  readonly scream: (zombie: Zombie) => void;
  /** A boss called more zombies to it: how many */
  readonly summon: (zombie: Zombie, count: number) => void;
  /** An explosive elite burst as it died: where, and its burst */
  readonly erupt: (at: TVec, blast: TBlast) => void;
  /** A zombie tore a board off a window, pulling it the way it faces */
  readonly tear: (window: TWindow, zombie: Zombie) => void;
  /** A zombie took a step */
  readonly step: (zombie: Zombie) => void;
  /** A zombie broke down under its wounds into another kind, which took its place */
  readonly broke: (zombie: Zombie, into: TZombieKind) => void;
  /** A charging zombie ran into a standing explosive barrel */
  readonly rammed: (barrel: number) => void;
  /** A burning zombie took its fire's damage, for flames */
  readonly burning: (zombie: Zombie) => void;
  /** A zombie's blow landed on the player */
  readonly struck: (zombie: Zombie) => void;
}

/**
 * Seconds between a burning zombie's ticks of damage: often enough to read as steady, seldom
 * enough not to flood the screen with numbers.
 */
const BURN_TICK = 0.25;

/**
 * How far a zombie burning with wildfire passes its flames as it falls.
 */
const WILDFIRE_REACH = 60;

/**
 * How far a scream carries, and the frenzy it sends zombies into: how many seconds, and how much
 * faster they go.
 */
const SCREAM = { reach: 220, seconds: 5, haste: 1.5 } as const;

/**
 * The frenzied's outline.
 */
const RAGE_COLOR = Color.fromHex("#ff3b2a");

/**
 * How far apart the zombies a splitting elite splits into appear.
 */
const SPLIT_GAP = 10;

/**
 * Checks whether two lists of tiles are the same, in order.
 *
 * @param a The first
 * @param b The second
 * @returns Whether they match
 */
function sameTiles(a: readonly TTile[], b: readonly TTile[]): boolean {
  return a.length === b.length && a.every((tile, index) => tile.x === b[index]?.x && tile.y === b[index]?.y);
}

/**
 * Finds the player nearest a point.
 *
 * @param players The players
 * @param from The point
 * @returns The nearest, or `undefined` for none
 */
function nearestPlayer(players: readonly Player[], from: TVec): Player | undefined {
  return players.reduce<Player | undefined>((best, player) => (!best || distance(player.pos, from) < distance(best.pos, from) ? player : best), undefined);
}

/**
 * Spawns zombies of every kind at the level's active spawns, walks them to the player along a
 * shared flow field, keeps them from stacking up and lets them attack. Big ones also charge and
 * slam, after a warning.
 */
export class Horde {
  /** Whether hits kill outright, from the instakill power-up */
  instakill = false;
  /** The round being fought, from 1: later rounds break zombies down more often */
  round = 1;
  readonly #scene: Scene;
  /** One white-out shared by every zombie flashing from a hit, or nothing without WebGL */
  readonly #flash: TNullable<Material>;
  readonly #level: Level;
  readonly #pools = new Map<TZombieKind, ActorPool<Zombie>>();
  readonly #hash = new SpatialHash<Zombie>(SETTINGS.tileSize);
  readonly #on: THordeListeners;
  #field: TNullable<TFlowField> = null;
  /** The level version the field was built for */
  #fieldVersion = -1;
  #zombies: readonly Zombie[] = [];
  /** Zombies sent but not yet appeared, waiting for a spawn out of the player's sight */
  #waiting: { readonly kind: TZombieKind; readonly health: number; readonly speed: number; readonly elite: TNullable<TEliteKind> }[] = [];
  /** Zombies to appear at a given spot on the next frame, such as those a splitting elite splits into */
  #arrivals: { readonly kind: TZombieKind; readonly health: number; readonly speed: number; readonly at: TVec }[] = [];
  /** The outlines elites and the frenzied glow in, made once each, by color and the sprite's tint */
  readonly #looks = new Map<string, TNullable<Material>>();

  /**
   * Creates the horde.
   *
   * @param scene The scene zombies are added to
   * @param level The level, whose grids route and stop zombies and whose spawns they come from
   * @param on What to call as the horde fights
   */
  constructor(scene: Scene, level: Level, on: THordeListeners) {
    this.#scene = scene;
    this.#flash = shaderMaterial(scene, "hitFlash");
    this.#level = level;
    this.#on = on;
  }

  /**
   * The zombies alive right now.
   *
   * @returns The active zombies
   */
  get zombies(): readonly Zombie[] {
    return this.#zombies;
  }

  /**
   * How many zombies are in play: those walking, and those about to appear.
   *
   * @returns The count
   */
  get count(): number {
    return this.#zombies.length + this.#waiting.length + this.#arrivals.length;
  }

  /**
   * Gets the pool for a kind of zombie, creating it the first time.
   *
   * @param kind The kind
   * @returns The pool
   */
  #pool(kind: TZombieKind): ActorPool<Zombie> {
    let pool = this.#pools.get(kind);

    if (!pool) {
      pool = new ActorPool<Zombie>(this.#scene, () => new Zombie(kind, zombieSkin(kind)));
      this.#pools.set(kind, pool);
    }

    return pool;
  }

  /**
   * Refreshes the list of living zombies after spawns and deaths.
   */
  #gather(): void {
    this.#zombies = [...this.#pools.values()].flatMap(pool => pool.active);
  }

  /**
   * Removes every zombie.
   */
  reset(): void {
    for (const pool of this.#pools.values()) {
      pool.reset();
    }

    this.#gather();
    this.#waiting = [];
    this.#arrivals = [];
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
    this.#hash.query(position.x, position.y, radius + LARGEST_RADIUS, visit);
  }

  /**
   * Finds a living zombie whose drawn body covers a position, by each kind's own size.
   *
   * @param position The position
   * @param skip Zombies to pass over, such as those a piercing bullet already hit
   * @returns The zombie, or `null`
   */
  bodyAt(position: TVec, skip: (zombie: Zombie) => boolean = () => false): TNullable<Zombie> {
    let found: TNullable<Zombie> = null;

    this.near(position, BODY_REACH, (zombie) => {
      if (!found && zombie.health > 0 && !skip(zombie) && distance(zombie.bodyCenter, position) <= ZOMBIES[zombie.kind].hitRadius) {
        found = zombie;
      }
    });

    return found;
  }

  /**
   * Finds every living zombie whose body covers a point, by each kind's own size, such as for a
   * beam that strikes everything along it.
   *
   * @param position The point
   * @returns The zombies
   */
  bodiesAt(position: TVec): Zombie[] {
    const found: Zombie[] = [];

    this.near(position, BODY_REACH, (zombie) => {
      if (zombie.health > 0 && distance(zombie.bodyCenter, position) <= ZOMBIES[zombie.kind].hitRadius) {
        found.push(zombie);
      }
    });

    return found;
  }

  /**
   * Sets a zombie burning, or feeds the fire it's already in.
   *
   * @param zombie The zombie
   * @param burn How long and how hard the new flames burn
   */
  ignite(zombie: Zombie, burn: TBurn): void {
    zombie.burn = ignite(zombie.burn, burn.seconds, burn.perSecond, burn.spreads);
  }

  /**
   * Chills a zombie, slowing it a while, or keeps an old chill going: the longer and the colder of
   * the two hold.
   *
   * @param zombie The zombie
   * @param chill How long and how much it slows
   */
  chill(zombie: Zombie, chill: TChill): void {
    zombie.slow = zombie.chill > 0 ? Math.min(zombie.slow, chill.slow) : chill.slow;
    zombie.chill = Math.max(zombie.chill, chill.seconds);
  }

  /**
   * Burns every zombie on fire for a frame: the damage gathers and lands a tick at a time,
   * without making them reel, so they keep coming as they burn.
   *
   * @param seconds The frame time
   */
  #burnAll(seconds: number): void {
    // A copy, since a zombie burnt to death leaves the horde.
    for (const zombie of this.#zombies.filter(found => found.burn.seconds > 0 || found.scorch > 0)) {
      const step = stepBurn(zombie.burn, seconds);

      zombie.burn = step.burn;
      zombie.scorch += step.damage;
      zombie.sinceScorch += seconds;

      if (zombie.sinceScorch >= BURN_TICK || zombie.burn.seconds <= 0) {
        const scorch = zombie.scorch;

        zombie.scorch = 0;
        zombie.sinceScorch = 0;
        this.#on.burning(zombie);
        this.hit(zombie, scorch, null, 0, true);
      }
    }
  }

  /**
   * Finds a living zombie standing within reach of a point on the ground, by each kind's own
   * size, such as for something thrown low enough to strike it.
   *
   * @param position The point on the ground
   * @param reach How far beyond each zombie's own size still counts
   * @param skip Zombies to pass over, such as those already struck
   * @returns The zombie, or `null`
   */
  standingAt(position: TVec, reach: number, skip: (zombie: Zombie) => boolean = () => false): TNullable<Zombie> {
    let found: TNullable<Zombie> = null;

    this.near(position, reach, (zombie) => {
      if (!found && zombie.health > 0 && !skip(zombie) && distance(zombie.pos, position) <= ZOMBIES[zombie.kind].radius + reach) {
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

    this.near(position, reach + BODY_REACH, (zombie) => {
      if (zombie.health > 0 && distance(zombie.bodyCenter, position) <= reach) {
        found.push(zombie);
      }
    });

    return found;
  }

  /**
   * Damages a zombie, killing it when its health runs out. Armored zombies take less from hits
   * to their front.
   *
   * @param zombie The zombie
   * @param amount The damage
   * @param travel The way the hit travels, for armor and knockback, or `null` to ignore both
   * @param knockback How hard the hit shoves a zombie of mass 1
   * @param steady Whether it keeps coming without reeling, such as through a trap's shocks
   * @param by The seat of the player who struck it, if one did, whose kill it is if it falls
   * @returns Whether the zombie died
   */
  hit(zombie: Zombie, amount: number, travel: TNullable<TVec> = null, knockback = 0, steady = false, by: TNullable<number> = null): boolean {
    if (zombie.health <= 0) {
      return false;
    }

    zombie.lastHitBy = by ?? zombie.lastHitBy;

    // Instakill fells anything but a boss in one hit.
    const dealt = this.instakill && !isBoss(zombie.kind) ? zombie.health : amount;

    const before = zombie.health;
    // An armored elite takes less from every hit.
    const landed = (isDefined(travel) ? armoredDamage(zombie.kind, zombie.facingTo, travel, dealt) : dealt) * (isDefined(zombie.elite) ? ELITES[zombie.elite].armor : 1);

    zombie.health = afterHit(zombie.health, landed);

    const killed = zombie.health <= 0;

    this.#on.hit(zombie, before - zombie.health, killed, travel, landed / before);

    if (!killed) {
      const into = breakDown(zombie.kind, before, zombie.health, zombie.maxHealth, this.round, SETTINGS.zombie.breakdown, Math.random);

      if (isDefined(into)) {
        this.#breakInto(zombie, into);

        return false;
      }

      zombie.blink = SETTINGS.zombie.hitFlash;
      zombie.graphics.material = this.#flash;
      if (!steady) {
        this.#reel(zombie, travel, knockback);
      }

      return false;
    }

    // A zombie burning with wildfire passes its flames to those around it as it falls.
    if (zombie.burn.seconds > 0 && zombie.burn.spreads) {
      for (const near of this.bodiesWithin(zombie.bodyCenter, WILDFIRE_REACH)) {
        this.ignite(near, zombie.burn);
      }
    }

    this.#fallElite(zombie);

    this.#pool(zombie.kind).release(zombie);
    this.#gather();
    this.#on.kill(zombie);

    return true;
  }

  /**
   * Fells every zombie a test picks, at once and without a fight: no hits or kills are reported,
   * so nothing bursts, bleeds or drops.
   *
   * @param pick Returns whether to fell a zombie
   * @returns The zombies felled, their state intact
   */
  cull(pick: (zombie: Zombie) => boolean): readonly Zombie[] {
    const felled = this.#zombies.filter(pick);

    for (const zombie of felled) {
      zombie.health = 0;
      this.#pool(zombie.kind).release(zombie);
    }

    this.#gather();

    return felled;
  }

  /**
   * Sends a zombie of a kind: it appears at one of the active spawns nearest the player, so a
   * sprawling town never sends them from far away, but out of the player's sight, as soon as one is.
   *
   * @param kind The kind
   * @param health Its health, in pistol hits
   * @param speedFactor Multiplies its walking speed
   * @param elite What makes it an elite, if it is one, which toughens and speeds it as it says
   */
  spawn(kind: TZombieKind, health: number, speedFactor: number, elite: TNullable<TEliteKind> = null): void {
    const boost = isDefined(elite) ? ELITES[elite] : { health: 1, speed: 1 };

    this.#waiting.push({ kind, health: health * boost.health, speed: this.#pace(kind, speedFactor) * boost.speed, elite });
  }

  /**
   * Sends a zombie of a kind to a spot on the next frame, such as one a boss calls to it.
   *
   * @param kind The kind
   * @param health Its health, in pistol hits
   * @param speedFactor Multiplies its walking speed
   * @param at Where it appears
   */
  spawnAt(kind: TZombieKind, health: number, speedFactor: number, at: TVec): void {
    this.#arrivals.push({ kind, health, speed: this.#pace(kind, speedFactor), at: { x: at.x, y: at.y } });
  }

  /**
   * Gets a new zombie's walking speed: the round's, a little faster or slower than the rest.
   *
   * @param kind The kind
   * @param speedFactor Multiplies its walking speed
   * @returns The speed
   */
  #pace(kind: TZombieKind, speedFactor: number): number {
    const walking = SETTINGS.zombie.speed + (Math.random() - 0.5) * 2 * SETTINGS.zombie.speedVariance;

    return walking * speedFactor * ZOMBIES[kind].speed;
  }

  /**
   * Brings in the zombies sent to a spot: each appears there, stepping out of the shadows.
   */
  #arrive(): void {
    for (const { kind, health, speed, at } of this.#arrivals.splice(0)) {
      const zombie = this.#pool(kind).acquire();

      zombie.revive(at, speed, health);
      zombie.emerge(SETTINGS.zombie.emergeSeconds);
    }

    this.#gather();
  }

  /**
   * Makes a zombie an elite: it glows in its elite's color.
   *
   * @param zombie The zombie
   * @param elite Its elite, or `null` for a plain zombie
   */
  #crown(zombie: Zombie, elite: TNullable<TEliteKind>): void {
    zombie.elite = elite;
    zombie.look = isDefined(elite) ? this.#outline(Color.fromHex(ELITES[elite].color), zombie) : null;
    zombie.graphics.material = zombie.look;
  }

  /**
   * Gets the glowing outline in a color, for a zombie's sprite, made the first time it's needed.
   *
   * @param color Its color
   * @param zombie The zombie, whose sprite's tint it keeps
   * @returns The material, or `null` without WebGL
   */
  #outline(color: Color, zombie: Zombie): TNullable<Material> {
    const tint = zombie.graphics.current?.tint ?? Color.White;
    const key = `${color.toHex()}|${tint.toHex()}`;

    if (!this.#looks.has(key)) {
      this.#looks.set(key, shaderMaterial(this.#scene, "outline", { u_tone: color, u_strength: 1, u_tint: tint }));
    }

    return this.#looks.get(key) ?? null;
  }

  /**
   * Lists the active spawns out of the player's sight: past the screen's edges by a margin.
   *
   * @param view What the camera shows, in world units
   * @returns The spawns
   */
  #hiddenSpawns(view: TBox): TTile[] {
    const margin = SETTINGS.zombie.hiddenMargin * SETTINGS.tileSize;
    const seen = { left: view.left - margin, top: view.top - margin, right: view.right + margin, bottom: view.bottom + margin };
    const grid = this.#level.grid("path");

    return this.#level.spawns.filter(tile => !inBox(tileCenter(grid, tile), seen));
  }

  /**
   * Picks where a zombie appears: one of the spawns out of sight nearest the player, a little off
   * the spawn's middle so a crowd doesn't stack.
   *
   * @param near Where the player is
   * @param hidden The spawns out of sight
   * @returns Where it appears, or `null` while every spawn is in sight
   */
  #spotNear(near: TVec, hidden: readonly TTile[]): TNullable<TVec> {
    const grid = this.#level.grid("path");
    const tile = pickOne(nearestTiles(hidden, tileAt(grid, near), SETTINGS.zombie.nearestSpawns), Math.random);

    if (!tile) {
      return null;
    }

    const center = tileCenter(grid, tile);
    const jitter = SETTINGS.tileSize * 0.25;

    return { x: center.x + (Math.random() - 0.5) * jitter, y: center.y + (Math.random() - 0.5) * jitter };
  }

  /**
   * Brings in the zombies waiting, each at a spawn out of sight near the player, or while every
   * spawn is in sight, behind a window, fading in as if stepping out of the shadows: never out in
   * the open in front of the player.
   *
   * @param near Where the player is
   * @param hidden The spawns out of sight
   */
  #appear(near: TVec, hidden: readonly TTile[]): void {
    let appeared = false;

    for (let next = this.#waiting[0]; next; next = this.#waiting[0]) {
      const unseen = this.#spotNear(near, hidden);
      const spot = unseen ?? this.#spotNear(near, this.#level.spawnsBehind);

      if (!spot) {
        break;
      }

      const zombie = this.#pool(next.kind).acquire();

      zombie.revive(spot, next.speed, next.health);
      this.#crown(zombie, next.elite);

      if (!unseen) {
        zombie.emerge(SETTINGS.zombie.emergeSeconds);
      }

      this.#waiting.shift();
      appeared = true;
    }

    if (appeared) {
      this.#gather();
    }
  }

  /**
   * Moves zombies long out of sight and a long walk away to a spawn nearer the player, still out
   * of sight, so stragglers left behind across the town come back into the fight.
   *
   * @param near Where the player is
   * @param view What the camera shows, in world units
   * @param hidden The spawns out of sight
   * @param field The flow field toward the player
   * @param seconds The frame time
   */
  #regroup(near: TVec, view: TBox, hidden: readonly TTile[], field: TFlowField, seconds: number): void {
    const grid = this.#level.grid("path");
    const { seconds: after, tiles: far } = SETTINGS.zombie.regroup;

    for (const zombie of this.#zombies) {
      if (inBox(zombie.pos, view)) {
        zombie.unseen = 0;
        continue;
      }

      zombie.unseen += seconds;

      if (zombie.unseen < after) {
        continue;
      }

      zombie.unseen = 0;

      const walk = flowDistance(grid, field, tileAt(grid, zombie.pos));
      const spot = walk > far ? this.#spotNear(near, hidden) : null;

      // Only ever nearer: half the way at least.
      if (spot && flowDistance(grid, field, tileAt(grid, spot)) < walk / 2) {
        zombie.relocate(spot);
      }
    }
  }

  /**
   * Moves and attacks for one frame, after bringing in the zombies waiting and regrouping those
   * left far behind out of sight.
   *
   * @param players The players, each zombie chasing the nearest still standing; zombies come in
   * and regroup around the first, whom the camera follows
   * @param seconds The frame time
   * @param view What the camera shows, in world units
   * @param breakables The props zombies break through when they're in the way
   */
  update(players: readonly Player[], seconds: number, view: TBox, breakables: TBreakables): void {
    const path = this.#level.grid("path");
    const [lead] = players;
    const standing = players.filter(player => !player.dead);
    const hunted = standing.length > 0 ? standing : players;
    const tiles = hunted.map(player => tileAt(path, player.pos));
    const hidden = this.#hiddenSpawns(view);

    if (!lead) {
      return;
    }

    this.#appear(lead.pos, hidden);
    this.#arrive();

    // Routes change when a player moves to another tile, or a door opens.
    if (!this.#field || this.#fieldVersion !== this.#level.version || !sameTiles(this.#field.targets, tiles)) {
      this.#field = computeFlowField(path, tiles, this.#field ?? undefined, SETTINGS.zombie.pathReach);
      this.#fieldVersion = this.#level.version;
    }

    this.#regroup(lead.pos, view, hidden, this.#field, seconds);
    this.#burnAll(seconds);
    this.#rebuildHash();

    for (const zombie of this.#zombies) {
      zombie.stepEmerging(seconds, SETTINGS.zombie.emergeSeconds);
      zombie.flinch = Math.max(0, zombie.flinch - seconds);
      zombie.chill = Math.max(0, zombie.chill - seconds);
      this.#calm(zombie, seconds);
      this.#fadeFlash(zombie, seconds);
      this.#shove(zombie, seconds);

      const player = nearestPlayer(hunted, zombie.pos) ?? lead;

      if (this.#usePowers(zombie, player, seconds)) {
        continue;
      }

      // One that fights from afar holds its ground once it has the player in its sights.
      if (!this.#holds(zombie, player)) {
        this.#move(zombie, player.pos, this.#field, seconds, breakables);
      }

      this.#attack(zombie, player, seconds);
    }
  }

  /**
   * Swaps a zombie for the kind it breaks down into, where it stood and the way it faced, with the
   * health it had left and the round's pace.
   *
   * @param zombie The zombie
   * @param kind The kind it becomes
   */
  #breakInto(zombie: Zombie, kind: TZombieKind): void {
    const next = this.#pool(kind).acquire();

    next.revive({ x: zombie.pos.x, y: zombie.pos.y }, (zombie.speed / ZOMBIES[zombie.kind].speed) * ZOMBIES[kind].speed, zombie.health);
    next.walk(zombie.facingTo);
    this.#pool(zombie.kind).release(zombie);
    this.#gather();
    this.#on.broke(zombie, kind);
  }

  /**
   * What an elite does as it dies: an explosive one bursts, and a splitting one splits in two.
   *
   * @param zombie The elite, as it dies
   */
  #fallElite(zombie: Zombie): void {
    if (zombie.elite === "explosive") {
      this.#on.erupt({ x: zombie.pos.x, y: zombie.pos.y }, ELITE_BLAST);
    }

    if (zombie.elite === "splitting") {
      const { count, health } = ELITE_SPLIT;
      const speed = zombie.speed / ELITES.splitting.speed;

      for (let index = 0; index < count; index++) {
        const side = rotate({ x: SPLIT_GAP, y: 0 }, (index / count) * Math.PI * 2);

        this.#arrivals.push({ kind: zombie.kind, health: Math.max(1, Math.round(zombie.maxHealth * health)), speed, at: add(zombie.pos, side) });
      }
    }
  }

  /**
   * Sends the zombies around a screamer into a frenzy: they rush, glowing red, a while.
   *
   * @param screamer The zombie that screamed
   */
  #enrage(screamer: Zombie): void {
    for (const zombie of this.bodiesWithin(screamer.bodyCenter, SCREAM.reach)) {
      if (zombie === screamer) {
        continue;
      }

      zombie.rage = SCREAM.seconds;

      // An elite keeps its own glow.
      if (!isDefined(zombie.elite)) {
        zombie.look = this.#outline(RAGE_COLOR, zombie);
        zombie.graphics.material = zombie.look;
      }
    }
  }

  /**
   * Counts down a zombie's frenzy, and takes its red glow away as it ends.
   *
   * @param zombie The zombie
   * @param seconds The frame time
   */
  #calm(zombie: Zombie, seconds: number): void {
    if (zombie.rage <= 0) {
      return;
    }

    zombie.rage -= seconds;

    if (zombie.rage <= 0 && !isDefined(zombie.elite)) {
      zombie.look = null;

      if (zombie.blink <= 0) {
        zombie.graphics.material = null;
      }
    }
  }

  /**
   * Checks whether a zombie that fights from afar holds its ground: it has the player in its
   * sights, near enough. It faces them as it waits for its next spit.
   *
   * @param zombie The zombie
   * @param player The player
   * @returns Whether it holds
   */
  #holds(zombie: Zombie, player: Player): boolean {
    const { keepAway } = ZOMBIES[zombie.kind];

    if (!isDefined(keepAway) || distance(zombie.pos, player.pos) > keepAway) {
      return false;
    }

    const sight = this.#sight(zombie, player);

    if (sight) {
      zombie.brace(sight.direction);
    }

    return isDefined(sight);
  }

  /**
   * Ends a zombie's hit flash once its time is up.
   *
   * @param zombie The zombie
   * @param seconds The frame time
   */
  #fadeFlash(zombie: Zombie, seconds: number): void {
    if (zombie.blink <= 0) {
      return;
    }

    zombie.blink -= seconds;

    if (zombie.blink <= 0) {
      zombie.graphics.material = zombie.look;
    }
  }

  /**
   * Shoves a zombie that survived a hit back along the hit's way, harder the lighter it is, and
   * makes it reel. A zombie mid-charge, or the boss, shrugs both off.
   *
   * @param zombie The zombie
   * @param travel The way the hit travels, or `null`
   * @param knockback How hard the hit shoves a zombie of mass 1
   */
  #reel(zombie: Zombie, travel: TNullable<TVec>, knockback: number): void {
    if (zombie.powers.phase === "active") {
      return;
    }

    if (isDefined(travel) && knockback > 0) {
      addPush(zombie.push, normalize(travel), shove(knockback, 1, ZOMBIES[zombie.kind].mass), SETTINGS.knockback.most);
    }

    if (!isBoss(zombie.kind)) {
      zombie.flinch = SETTINGS.zombie.flinch;
    }
  }

  /**
   * Moves a shoved zombie along its push, stopped by walls like any step.
   *
   * @param zombie The zombie
   * @param seconds The frame time
   */
  #shove(zombie: Zombie, seconds: number): void {
    if (zombie.push.x === 0 && zombie.push.y === 0) {
      return;
    }

    const moved = stepPush(zombie.push, seconds, SETTINGS.knockback.fade);
    const radius = ZOMBIES[zombie.kind].radius;
    const shoved = { x: zombie.pos.x + moved.x, y: zombie.pos.y + moved.y };
    const next = resolveCircle(this.#level.grid("zombie"), shoved, radius, this.#level.blockersNear(shoved, radius));

    zombie.pos.setTo(next.x, next.y);
  }

  /**
   * Indexes the zombies by position for neighbor and hit lookups.
   */
  #rebuildHash(): void {
    this.#hash.clear();

    for (const zombie of this.#zombies) {
      this.#hash.insert(zombie, zombie.pos.x, zombie.pos.y);
    }
  }

  /**
   * Sees the player the way a big zombie does: only along a line it could run, so never through a
   * boarded window or a closed door.
   *
   * @param zombie The zombie
   * @param player The player
   * @returns The player's direction and distance, or `null` when out of sight
   */
  #sight(zombie: Zombie, player: Player): TNullable<TPowerTarget> {
    const gap = sub(player.pos, zombie.pos);
    const span = length(gap);

    if (span === 0) {
      return null;
    }

    const direction = normalize(gap);
    const blocked = traceShot(this.#level.grid("zombie"), zombie.pos, direction, span, SIGHT_STEP, () => null).blocked;

    return blocked ? null : { direction, distance: span };
  }

  /**
   * Runs a big zombie's charge and slam. While one is warming up, landing or wearing off, the
   * zombie does nothing else.
   *
   * @param zombie The zombie
   * @param player The player
   * @param seconds The frame time
   * @returns Whether a move took the zombie's turn
   */
  #usePowers(zombie: Zombie, player: Player, seconds: number): boolean {
    const { moves, damage, radius } = ZOMBIES[zombie.kind];

    if (Object.keys(moves).length === 0) {
      return false;
    }

    const sight = this.#sight(zombie, player);
    const step = stepPowers(zombie.powers, moves, sight, seconds);

    zombie.powers = step.state;

    if (isDefined(step.lands)) {
      this.#land(zombie, step.lands, player, sight);
    }

    const { phase, move, direction } = zombie.powers;

    if (phase === "ready") {
      return false;
    }

    if (phase !== "active" || move !== "charge") {
      zombie.brace(phase === "windup" ? direction : normalize(sub(player.pos, zombie.pos)));

      return true;
    }

    // Charging: a straight dash, stopped by walls or by running into the player.
    const dash = zombie.speed * SETTINGS.powers.chargeSpeed * seconds;
    const ahead = add(zombie.pos, scale(direction, dash));
    const next = resolveCircle(this.#level.grid("zombie"), ahead, radius, this.#level.blockersNear(ahead, radius));
    const moved = distance(next, zombie.pos);

    zombie.pos.setTo(next.x, next.y);
    zombie.rush(direction);

    // Running into an explosive barrel sets it off.
    for (const barrel of this.#level.barrelsWithin(zombie.pos, radius + RAM_REACH)) {
      this.#on.rammed(barrel);
    }

    if (distance(zombie.pos, player.pos) <= radius + SETTINGS.player.radius + SETTINGS.powers.chargeGrace) {
      player.hurt(SETTINGS.zombie.damage * damage * SETTINGS.powers.chargeDamage);
      player.shove(direction, SETTINGS.powers.chargeShove);
      zombie.powers = endCharge(zombie.powers, moves);
    }
    else if (moved < dash * STALLED) {
      zombie.powers = endCharge(zombie.powers, moves);
    }

    return true;
  }

  /**
   * Lands a move the moment its warning ends: a slam shakes the ground, a spit or volley flies at
   * the player, a scream rouses the zombies around, and a summons calls more.
   *
   * @param zombie The zombie
   * @param move The move
   * @param player The player
   * @param sight The player, as the zombie sees them, if it does
   */
  #land(zombie: Zombie, move: TPowerMove, player: Player, sight: TNullable<TPowerTarget>): void {
    const rules = ZOMBIES[zombie.kind].moves[move];

    switch (move) {
      case "slam":
        this.#on.slam(zombie.pos.clone());
        break;

      case "spit":
        this.#on.hurl(zombie, [{ x: player.pos.x, y: player.pos.y }]);
        break;

      case "volley": {
        // A fan around the way to the player, as far as the player stands.
        const count = rules?.count ?? 1;
        const spread = rules?.spread ?? 0;
        const way = sight?.direction ?? zombie.facingTo;
        const reach = sight?.distance ?? distance(zombie.pos, player.pos);
        const targets = Array.from({ length: count }, (_, index) => add(zombie.pos, scale(rotate(way, count > 1 ? (index / (count - 1) - 0.5) * spread : 0), reach)));

        this.#on.hurl(zombie, targets);
        break;
      }

      case "scream":
        this.#enrage(zombie);
        this.#on.scream(zombie);
        break;

      case "summon":
        this.#on.summon(zombie, rules?.count ?? 1);
        break;

      case "charge":
        break;
    }
  }

  /**
   * Walks a zombie toward the player, pushed apart from its neighbors and out of walls. A zombie
   * whose path leads into a boarded window stops there and tears the boards off one by one, and
   * one held up against a prop strikes it until it breaks.
   *
   * @param zombie The zombie
   * @param target The player's position
   * @param field The flow field toward the player
   * @param seconds The frame time
   * @param breakables The props it can break through
   */
  #move(zombie: Zombie, target: TVec, field: TFlowField, seconds: number, breakables: TBreakables): void {
    const position = zombie.pos;
    const path = this.#level.grid("path");
    const tile = tileAt(path, position);
    const route = flowDirection(path, field, tile);
    const window = boardedWindowAhead(this.#level.data, this.#level.state, tile, route);
    const radius = ZOMBIES[zombie.kind].radius;

    // A zombie walks right up to a boarded window before it tears at the boards, swinging.
    if (window && inWindow(this.#level.data.grid, window, position, radius + TEAR_REACH)) {
      zombie.striking += seconds;
      zombie.strike(route);

      if (zombie.striking >= SETTINGS.windows.tearSeconds) {
        zombie.striking = 0;
        this.#level.changeBoards(window, -1);
        this.#on.tear(window, zombie);
      }

      return;
    }

    const heading = flowDistance(path, field, tile) <= DIRECT_CHASE_TILES
      ? normalize({ x: target.x - position.x, y: target.y - position.y })
      : route;

    if (this.#smash(zombie, heading, breakables, seconds)) {
      return;
    }

    zombie.striking = 0;
    let pushX = 0;
    let pushY = 0;

    this.#hash.query(position.x, position.y, radius + LARGEST_RADIUS, (other) => {
      if (other === zombie) {
        return;
      }

      const dx = position.x - other.pos.x;
      const dy = position.y - other.pos.y;
      const gap = distance(position, other.pos);
      const overlap = radius + ZOMBIES[other.kind].radius - gap;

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

    // A reeling zombie staggers forward slower, a chilled one drags its feet, and a frenzied one
    // rushes.
    const step = zombie.speed * seconds * (zombie.flinch > 0 ? SETTINGS.zombie.flinchSpeed : 1) * (zombie.chill > 0 ? zombie.slow : 1) * (zombie.rage > 0 ? SCREAM.haste : 1);
    const moved = {
      x: position.x + heading.x * step + pushX,
      y: position.y + heading.y * step + pushY,
    };
    const kept = keepAway(moved, target, radius + SETTINGS.player.radius);
    const next = resolveCircle(this.#level.grid("zombie"), kept, radius, this.#level.blockersNear(kept, radius));

    const walked = strides(zombie.stride, distance(position, next), SETTINGS.audio.zombieStride);

    zombie.stride = walked.carry;
    // Held up is getting nowhere the way it heads, however much the crowd jostles it aside.
    zombie.stalled = dot(sub(next, position), heading) < step * SETTINGS.zombie.smash.stallShare ? zombie.stalled + seconds : 0;

    if (walked.steps > 0) {
      this.#on.step(zombie);
    }

    zombie.pos.setTo(next.x, next.y);
    zombie.walk(heading);
  }

  /**
   * Has a zombie held up a while against a prop the player set down ahead strike it, a blow at a
   * time for its kind's damage, until it breaks. Held up by anything else, it walks on.
   *
   * @param zombie The zombie
   * @param heading The way it heads, a unit vector
   * @param breakables The props it can break through
   * @param seconds The frame time
   * @returns Whether it's striking a prop
   */
  #smash(zombie: Zombie, heading: TVec, breakables: TBreakables, seconds: number): boolean {
    const { stallSeconds, reach, blowSeconds } = SETTINGS.zombie.smash;

    if (zombie.stalled < stallSeconds) {
      return false;
    }

    const { radius, damage } = ZOMBIES[zombie.kind];
    const prop = breakables.blocking(zombie.pos, heading, radius + reach);

    // Held up by the crowd or a wall: it checks again only once it's been stuck a while longer.
    if (!prop) {
      zombie.stalled = 0;

      return false;
    }

    zombie.striking += seconds;
    zombie.strike(normalize(sub(boxMiddle(prop.base), zombie.pos)));

    if (zombie.striking >= blowSeconds) {
      zombie.striking = 0;
      breakables.hit(prop, damage);
    }

    return true;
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
    const { radius, damage } = ZOMBIES[zombie.kind];

    if (player.pos.distance(zombie.pos) > radius + SETTINGS.player.radius + 2) {
      zombie.attackCooldown = SETTINGS.zombie.windUp;

      return;
    }

    zombie.strike(normalize(sub(player.pos, zombie.pos)));
    zombie.attackCooldown -= seconds;

    if (zombie.attackCooldown > 0) {
      return;
    }

    player.hurt(SETTINGS.zombie.damage * damage);
    this.#on.struck(zombie);
    zombie.attackCooldown = SETTINGS.zombie.attackCooldown;
  }
}
