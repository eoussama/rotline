import type { TNullable } from "@eoussama/core";
import type { TBarrelId } from "../content/barrels";
import type { TTolls } from "../core/flow-field";
import type { TAdded } from "../core/fragment";
import type { TGrid, TTile } from "../core/grid";
import type { TLedgerKey, TLedgerSection } from "../core/ledger";
import type { TBlocker, TBulk, TDoor, TLevel, TLevelState, TMover, TWindow } from "../core/level";
import type { TShade } from "../core/shade";
import type { TBox, TVec } from "../core/vec";

import { isDefined } from "@eoussama/core";

import { BoxIndex } from "../core/box-index";
import { hitsWall } from "../core/collision";
import { isSolid, tileAt, tileCenter, tilesBox } from "../core/grid";
import { ledgerSection } from "../core/ledger";
import { barrelAt, barrelsWithin, changeBoards, createLevelState, explodeBarrel, liftBulk, moverGrid, openDoor, spawnsByReach, standBarrel } from "../core/level";
import { recordOf } from "../core/record";
import { ShotPath, traceShot } from "../core/shot";
import { boxAround, boxAroundAll, boxesOverlap, closest, closestInBox, distance, inBox, length, normalize, sub } from "../core/vec";



/**
 * Every kind of mover, for building their grids together.
 */
const MOVERS: readonly TMover[] = ["player", "zombie", "path", "bullet"];

/**
 * How wide the buckets boxes are filed in are, in world units: a couple of tiles, about a prop.
 */
const BUCKET = 64;

/**
 * How far inside a box's right and bottom edges to look for the tiles under it, so a box that ends
 * right on a tile's edge doesn't count the tile past it.
 */
const EDGE = 0.001;

/**
 * How many tiles around a point zombies can't stand on to look for ground they can.
 */
const GROUND_REACH = 2;

/**
 * The step the way between two points is checked in, finer than any bigger prop's base.
 */
const CLEAR_STEP = 4;

/**
 * Where those who play along start, in tiles from the first player, best first, and how clear of anything
 * solid each spot must be.
 */
const STARTS: readonly TTile[] = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }, { x: 1, y: 1 }, { x: -1, y: 1 }, { x: 1, y: -1 }, { x: -1, y: -1 }, { x: 2, y: 0 }, { x: -2, y: 0 }, { x: 0, y: 2 }];
const START_ROOM = 12;

/**
 * How finely a line of sight is followed, in world units.
 */
const SIGHT_STEP = 6;

/**
 * A piece of the base the player built, as the level sees it: the ground it blocks, whether it blocks it
 * now, which a gate doesn't while it's open, and how long a way round zombies would rather walk than
 * break through it, in tiles.
 */
export interface TBuilt {
  readonly tile: TTile;
  readonly boxes: readonly TBox[];
  readonly solid: boolean;
  readonly toll: number;
}

/**
 * Something big that stands free of the ground the town came with, such as a car someone drove off: the ground it
 * blocks, the ground it's drawn over behind it, and how long a way round zombies would rather walk than
 * break through it, in tiles. On the move it has none, as it's gone by the time they'd have walked round it.
 */
export interface TLoose {
  readonly boxes: readonly TBox[];
  readonly covers: readonly TBox[];
  readonly toll: TNullable<number>;
}

/**
 * Something big that stops shots, where it stands now.
 */
interface TBig extends Pick<TBulk, "boxes" | "tiles">, Pick<TLoose, "covers"> {
  /** How far down the screen the ground it blocks starts, for which of two that hide the same spot is the front one */
  readonly front: number;
  /** The ground it's looked for by, a box for each part: every tile it's on, as far as the town stands it there */
  readonly spread: readonly TBox[];
}

/**
 * The spawns that send zombies at the player, and of those, the ones behind windows.
 */
interface TSpawns {
  readonly all: readonly TTile[];
  readonly behind: readonly TTile[];
}

/**
 * How much of a tile something that stands free covers for zombies to walk round it.
 */
const LOOSE_COVER = 0.25;

/**
 * No tiles that something stops shots all over, as with what stands free of the town's ground: its own sides do.
 */
const NO_TILES: ReadonlySet<number> = new Set();

/**
 * A level in play: its doors and windows as they stand this run, the grid each kind of mover
 * sees, and the spawns that send zombies at the player. Everything derived is rebuilt only when
 * something that blocks movement changes, such as a door opening or a window losing its last
 * board, and then only once, when next read, however many changes came in between.
 */
export class Level {
  #data: TLevel;
  /** Each barrel's base and body where the map stands it, by its index in the level's list */
  readonly #homeBarrels: Pick<TBlocker, "box" | "body">[] = [];
  /** Each barrel's base and body where it stands now, moved as the player carries it */
  #barrels: Pick<TBlocker, "box" | "body">[] = [];
  /** The barrels being carried, which stand nowhere until set down or burst */
  readonly #lifted = new Set<number>();
  /** The small props where they stand now, by map object: moved or lifted as the player carries them */
  readonly #props = new Map<number, TBlocker>();
  /** The bases of every bigger prop, filed as the town grows, each with the whole base it's a part of */
  readonly #bases = new BoxIndex<TBox>(BUCKET);
  /** The bigger props that stop shots, by map object, where they stand now: their bases, their covers and the ground they're looked for by, filed */
  readonly #bigs = new Map<number, TBig>();
  readonly #shields = new BoxIndex<number>(BUCKET);
  readonly #covers = new BoxIndex<number>(BUCKET);
  readonly #spreads = new BoxIndex<number>(BUCKET);
  /** Which of the town's own each of them is */
  readonly #bulkOf = new Map<number, number>();
  /** Those of them that stand free of the ground the town came with, and the ground they block, filed */
  readonly #loose = new Map<number, TLoose>();
  readonly #free = new BoxIndex<number>(BUCKET);
  /** How much of the town's own is filed so far, which only ever grows */
  #filed = { bases: 0, bulks: 0, barrels: 0 };
  /** The bases of props smaller than a tile and of standing barrels, which block walkers on their own, and the small props that stop shots, filed as the town grows, and afresh whenever one moves */
  readonly #walkers = new BoxIndex<number>(BUCKET);
  readonly #shots = new BoxIndex<number>(BUCKET);
  /** The small props the town grew by, not filed yet, or `null` once one moved, for all of them to be */
  #fresh: TNullable<TBlocker[]> = null;
  /** What the player built, by its tile's index, the ground it blocks, filed, and what that and what stands free cost zombies to go through */
  readonly #built = new Map<number, TBuilt>();
  readonly #standing = new BoxIndex<number>(BUCKET);
  #tolls: TTolls = new Map();
  #state: TLevelState;
  #grids!: Readonly<Record<TMover, TGrid>>;
  /** The spawns that send zombies now, and of those, the ones behind windows, out of the player's open ground: worked out as they're asked for */
  #spawns: TNullable<TSpawns> = null;
  /** Whether what's derived needs working out again before it's next read, and whether only what's filed does, as when something small moved, which is on no grid */
  #stale = true;
  #unfiled = true;

  /**
   * Starts a level with every door closed and every window boarded.
   *
   * @param data The level, which may go on growing
   */
  constructor(data: TLevel) {
    this.#data = data;
    this.#state = createLevelState(data);
    this.#placeProps();
    this.#stale = true;
  }

  /**
   * The level: its walls, doors, windows and everything placed in it, growing as the town does.
   *
   * @returns The level
   */
  get data(): TLevel {
    return this.#data;
  }

  /**
   * Starts over on another level, such as a new run's town, with every door closed and every
   * window boarded.
   *
   * @param data The level
   */
  start(data: TLevel): void {
    this.#data = data;
    this.#bases.clear();
    this.#bigs.clear();
    this.#shields.clear();
    this.#covers.clear();
    this.#spreads.clear();
    this.#bulkOf.clear();
    this.#loose.clear();
    this.#free.clear();
    this.#filed = { bases: 0, bulks: 0, barrels: 0 };
    this.#homeBarrels.length = 0;
    this.#barrels.length = 0;
    this.#lifted.clear();
    this.#fresh = null;
    this.#built.clear();
    this.#fileBuilt();
    this.#state = createLevelState(data);
    this.#placeProps();
    this.#stale = true;
  }

  /**
   * Stands something the player built on a tile, or changes what stands there. It works out nothing
   * else again, as walls go up one after another and a gate opens and shuts all the time.
   *
   * @param built The piece
   */
  build(built: TBuilt): void {
    this.#built.set(this.#indexOf(built.tile), built);
    this.#fileBuilt();
  }

  /**
   * Takes away what the player built on a tile.
   *
   * @param tile The tile
   */
  unbuild(tile: TTile): void {
    this.#built.delete(this.#indexOf(tile));
    this.#fileBuilt();
  }

  /**
   * Stands something big, such as a car, somewhere else than the town did, free of its ground, which opens up where
   * it stood. Or puts it back there.
   *
   * @param id Its map object
   * @param loose How it stands now, or `null` for as the town stood it
   */
  move(id: number, loose: TNullable<TLoose>): void {
    this.#settle();

    const before = this.#loose.get(id);
    const bulk = this.#bulkOf.get(id) ?? -1;
    const { [bulk]: home } = this.#data.bulks;

    if (!home || (!loose && !before)) {
      return;
    }

    this.#unfile(id);

    for (const box of (before ?? home).boxes) {
      this.#bases.remove(box);
      this.#free.remove(box);
    }

    if (loose) {
      const whole = boxAroundAll(loose.boxes);

      this.#loose.set(id, loose);
      this.#file(id, { ...loose, front: whole.top, tiles: NO_TILES, spread: loose.boxes });

      for (const box of loose.boxes) {
        this.#bases.add(box, whole);
        this.#free.add(box, id);
      }
    }
    else {
      this.#loose.delete(id);
      this.#file(id, this.#homeOf(home));
      home.bases.forEach(({ box, whole }) => this.#bases.add(box, whole));
    }

    // Only as it leaves the ground the town stood it on, or comes back to it, does that change.
    if (!loose || !before) {
      this.#state = liftBulk(this.#state, bulk, loose !== null);
      this.#stale = true;
    }

    // Zombies only think again about their way when it comes to rest, or no longer does.
    if (isDefined(before?.toll) || isDefined(loose?.toll)) {
      this.#levyTolls();
    }
  }

  /**
   * Finds how the town stands one of its bigger props.
   *
   * @param bulk The prop
   * @returns How
   */
  #homeOf(bulk: TBulk): TBig {
    const { tileSize } = this.#data.grid;
    const spread = bulk.boxes.map(({ left, top, right, bottom }) => ({
      left: Math.floor(left / tileSize) * tileSize,
      top: Math.floor(top / tileSize) * tileSize,
      right: Math.ceil(right / tileSize) * tileSize,
      bottom: Math.ceil(bottom / tileSize) * tileSize,
    }));

    return { ...bulk, front: boxAroundAll(bulk.boxes).top, spread };
  }

  /**
   * Files something big that stops shots where it stands.
   *
   * @param id Its map object
   * @param big How it stands
   */
  #file(id: number, big: TBig): void {
    this.#bigs.set(id, big);
    big.covers.forEach(box => this.#covers.add(box, id));
    big.boxes.forEach(box => this.#shields.add(box, id));
    big.spread.forEach(box => this.#spreads.add(box, id));
  }

  /**
   * Takes something big that stops shots from where it stood.
   *
   * @param id Its map object
   */
  #unfile(id: number): void {
    const big = this.#bigs.get(id);

    if (!big) {
      return;
    }

    big.covers.forEach(box => this.#covers.remove(box));
    big.boxes.forEach(box => this.#shields.remove(box));
    big.spread.forEach(box => this.#spreads.remove(box));
  }

  /**
   * What going through what the player built, or a car left in the way, costs zombies, by tile, for their routes. It's
   * another map once any of it changed.
   *
   * @returns The tolls, in tiles
   */
  get tolls(): TTolls {
    return this.#tolls;
  }

  /**
   * Finds a tile's index in the level's grids.
   *
   * @param tile The tile
   * @returns The index
   */
  #indexOf(tile: TTile): number {
    return tile.y * this.#data.grid.width + tile.x;
  }

  /**
   * Files the ground that what the player built blocks now, and what it costs to go through.
   */
  #fileBuilt(): void {
    this.#standing.clear();

    for (const [index, { boxes, solid }] of this.#built) {
      for (const box of solid ? boxes : []) {
        this.#standing.add(box, index);
      }
    }

    this.#levyTolls();
  }

  /**
   * Works out what going through what the player built and what stands free costs.
   */
  #levyTolls(): void {
    const tolls = new Map<number, number>();

    for (const [index, { solid, toll }] of this.#built) {
      if (solid) {
        tolls.set(index, toll);
      }
    }

    for (const { boxes, toll } of this.#loose.values()) {
      for (const index of isDefined(toll) ? this.#tilesUnder(boxes) : []) {
        tolls.set(index, Math.max(toll ?? 0, tolls.get(index) ?? 0));
      }
    }

    this.#tolls = tolls;
  }

  /**
   * Lists the tiles something that stands free covers enough of to be walked round.
   *
   * @param boxes The ground it blocks, no part of it twice
   * @returns The tiles' indices
   */
  #tilesUnder(boxes: readonly TBox[]): number[] {
    const { tileSize } = this.#data.grid;
    const covered = new Map<number, number>();

    for (const box of boxes) {
      for (let y = Math.floor(box.top / tileSize); y * tileSize < box.bottom; y++) {
        for (let x = Math.floor(box.left / tileSize); x * tileSize < box.right; x++) {
          const across = Math.min(box.right, (x + 1) * tileSize) - Math.max(box.left, x * tileSize);
          const down = Math.min(box.bottom, (y + 1) * tileSize) - Math.max(box.top, y * tileSize);
          const index = this.#indexOf({ x, y });

          covered.set(index, (covered.get(index) ?? 0) + (across * down) / tileSize ** 2);
        }
      }
    }

    return [...covered].filter(([, share]) => share >= LOOSE_COVER).map(([index]) => index);
  }

  /**
   * Takes in what the town grew by: its windows start boarded, its barrels standing and its small
   * props in place, and every grid and spawn is worked out again.
   *
   * @param added What the town grew by
   */
  grow(added: TAdded): void {
    const ids = new Set(added.props.map(prop => prop.id));

    this.#state = {
      ...this.#state,
      boards: new Map([...this.#state.boards, ...added.windows.map(window => [window.id, window.boards] as const)]),
      barrels: new Set([...this.#state.barrels, ...added.barrels]),
    };

    for (const prop of this.#data.blockers.filter(blocker => ids.has(blocker.id))) {
      this.#props.set(prop.id, prop);
      this.#fresh?.push(prop);
    }

    this.#stale = true;
  }

  /**
   * The small props where they stand now, such as for bullets to strike.
   *
   * @returns The props
   */
  get props(): Iterable<TBlocker> {
    return this.#props.values();
  }

  /**
   * Lifts a small prop off the ground: it blocks nothing until set down.
   *
   * @param id The prop's map object
   */
  liftProp(id: number): void {
    this.#props.delete(id);
    this.#shift();
  }

  /**
   * Sets a small prop down where it now stands.
   *
   * @param prop The prop, at its new place
   */
  setProp(prop: TBlocker): void {
    this.#props.set(prop.id, prop);
    this.#shift();
  }

  /**
   * Lifts a barrel off the ground without bursting it.
   *
   * @param index The barrel's index in the level's list
   */
  liftBarrel(index: number): void {
    this.#lifted.add(index);
    this.#state = explodeBarrel(this.#state, index);
    this.#shift();
  }

  /**
   * Stands a carried barrel where it was set down.
   *
   * @param index The barrel's index in the level's list
   * @param barrel Its base and body at the new place
   */
  setBarrel(index: number, barrel: Pick<TBlocker, "box" | "body">): void {
    this.#lifted.delete(index);
    this.#barrels[index] = barrel;
    this.#state = standBarrel(this.#state, index);
    this.#shift();
  }

  /**
   * Takes note that something small went from where it stood, or came to stand somewhere, so all of it is filed again.
   */
  #shift(): void {
    this.#fresh = null;
    this.#unfiled = true;
  }

  /**
   * Lets go of a carried barrel without standing it anywhere, such as when it's thrown
   * and blows up.
   *
   * @param index The barrel's index in the level's list
   */
  dropBarrel(index: number): void {
    this.#lifted.delete(index);
  }

  /**
   * Whether a barrel is being carried or thrown.
   *
   * @param index The barrel's index in the level's list
   * @returns Whether it is
   */
  lifted(index: number): boolean {
    return this.#lifted.has(index);
  }

  /**
   * The doors opened and boards left.
   *
   * @returns The state
   */
  get state(): TLevelState {
    return this.#state;
  }

  /**
   * Finds the blockers near a walker: props smaller than a tile, standing barrels, what the player
   * built and what stands free of the town's ground.
   *
   * @param center The walker's middle
   * @param radius How far around it to look
   * @returns Their bases
   */
  blockersNear(center: TVec, radius: number): TBox[] {
    this.#settle();

    const area = boxAround(center, radius);

    return [...this.#propsNear(area), ...this.#free.near(area)];
  }

  /**
   * Finds what blocks the player near them beyond their grid: the blockers, and the bigger props'
   * bases, which stand in for the tiles those props only partly cover.
   *
   * @param center The player's middle
   * @param radius How far around them to look
   * @returns The bases
   */
  playerBlockersNear(center: TVec, radius: number): TBox[] {
    this.#settle();

    const area = boxAround(center, radius);

    return [...this.#propsNear(area), ...this.#bases.near(area)];
  }

  /**
   * Lists what stops a car in some ground: walls, windows and closed doors, a row of their tiles at a time so it
   * slides along them, and whatever stops the player there, all but the cars.
   *
   * @param area The ground
   * @param cars The cars there, itself too, by their map objects
   * @returns The ground each takes up
   */
  roadblocks(area: TBox, cars: readonly number[]): TBox[] {
    this.#settle();

    const grid = this.grid("player");
    const { tileSize } = grid;
    const { bulks, shared } = this.#data;
    const rows: TBox[] = [];
    // The ground the cars take up, and the tiles those the town parked fill.
    const [taken, filled] = [new Set<TBox>(), new Set<number>()];

    for (const id of cars) {
      const loose = this.#loose.get(id);
      const { [this.#bulkOf.get(id) ?? -1]: home } = bulks;

      (loose ?? home)?.boxes.forEach(box => taken.add(box));

      for (const index of loose ? [] : home?.ground ?? []) {
        if (!shared.has(index)) {
          filled.add(index);
        }
      }
    }

    for (let y = Math.floor(area.top / tileSize); y * tileSize < area.bottom; y++) {
      for (let x = Math.floor(area.left / tileSize); x * tileSize < area.right; x++) {
        const row = rows.at(-1);
        const [left, top] = [x * tileSize, y * tileSize];

        if (!isSolid(grid, x, y) || filled.has(this.#indexOf({ x, y }))) {
          continue;
        }

        if (row?.right === left && row.top === top) {
          rows[rows.length - 1] = { ...row, right: left + tileSize };
        }
        else {
          rows.push({ left, top, right: left + tileSize, bottom: top + tileSize });
        }
      }
    }

    return [...rows, ...this.#propsNear(area), ...this.#bases.near(area).filter(box => !taken.has(box))];
  }

  /**
   * Finds the props smaller than a tile, standing barrels and solid pieces the player built in some
   * ground.
   *
   * @param area The ground
   * @returns Their bases
   */
  #propsNear(area: TBox): TBox[] {
    return [...this.#walkers.near(area), ...this.#standing.near(area)];
  }

  /**
   * Checks whether something set down fits on some ground: no wall, window, closed door, prop or piece
   * the player built under it, for the player or for zombies, and none of the other ground given.
   *
   * @param box The ground it would take
   * @param others Other ground it mustn't take, such as stands
   * @param own The tile of what the player built there, for turning it round where it stands
   * @returns Whether it fits
   */
  groundClear(box: TBox, others: readonly TBox[], own: TNullable<TTile> = null): boolean {
    const grids = [this.grid("player"), this.grid("zombie")];
    const { tileSize } = this.data.grid;
    const kept = own ? this.#indexOf(own) : null;

    for (let y = Math.floor(box.top / tileSize); y <= Math.floor((box.bottom - EDGE) / tileSize); y++) {
      for (let x = Math.floor(box.left / tileSize); x <= Math.floor((box.right - EDGE) / tileSize); x++) {
        const index = this.#indexOf({ x, y });

        if (grids.some(grid => isSolid(grid, x, y)) || (index !== kept && this.#built.has(index))) {
          return false;
        }
      }
    }

    return this.#walkers.near(box).length === 0 && this.#free.near(box).length === 0 && !others.some(other => boxesOverlap(box, other));
  }

  /**
   * Checks whether a point is somewhere nothing thrown passes: a wall, a window, a closed door or a
   * bigger prop's base.
   *
   * @param point The point
   * @param past A bigger prop left out, such as a car over something, or `null`
   * @returns Whether it is
   */
  solidAt(point: TVec, past: TNullable<number> = null): boolean {
    return (hitsWall(this.grid("player"), point) || this.#bases.holds(point)) && !(isDefined(past) && this.#standsAt(past, point));
  }

  /**
   * Checks whether a bigger prop stands on any of some ground.
   *
   * @param id Its map object
   * @param area The ground
   * @returns Whether it does
   */
  standsOn(id: number, area: TBox): boolean {
    return this.#bigs.get(id)?.spread.some(box => boxesOverlap(area, box)) === true;
  }

  /**
   * Finds the base of the bigger prop standing at a point, such as a wreck.
   *
   * @param point The point
   * @returns Its base, or `null` with none there
   */
  baseAt(point: TVec): TNullable<TBox> {
    this.#settle();

    return this.#bases.at(point)[0] ?? null;
  }

  /**
   * Finds what light meets at a point: it passes over whatever bullets do, stops right where a bigger prop
   * is drawn, not at the edge of its tiles, and shows no ground a tall prop is drawn over.
   *
   * @param point The point
   * @returns What it meets
   */
  shadeAt(point: TVec): TShade {
    const solid = this.#shields.holds(point) || (hitsWall(this.grid("bullet"), point) && !this.#data.edges.has(this.#indexOf(tileAt(this.#data.grid, point))));

    return solid ? "solid" : this.#covers.holds(point) ? "hidden" : "open";
  }

  /**
   * Finds the ground zombies walk nearest a point: the point itself, unless a prop's base partly
   * covers its tile, such as a parked car's edge, which the player steps into and zombies don't.
   * Then it's the nearest open ground around, on the point's own side of the prop.
   *
   * @param point The point, such as where the player stands
   * @returns The nearest ground, or the point itself when there's none around
   */
  groundNear(point: TVec): TVec {
    const grid = this.grid("path");
    const { x, y } = tileAt(grid, point);

    if (!isSolid(grid, x, y)) {
      return point;
    }

    const around: TVec[] = [];

    for (let row = y - GROUND_REACH; row <= y + GROUND_REACH; row++) {
      for (let column = x - GROUND_REACH; column <= x + GROUND_REACH; column++) {
        if (!isSolid(grid, column, row)) {
          const { left, top, right, bottom } = tilesBox(grid, [{ x: column, y: row }]);

          around.push(closestInBox(point, { left, top, right: right - EDGE, bottom: bottom - EDGE }));
        }
      }
    }

    return around.sort((a, b) => distance(a, point) - distance(b, point)).find(at => this.clearBetween(point, at)) ?? point;
  }

  /**
   * Checks whether a wall or a shut gate the player built stands on a tile.
   *
   * @param tile The tile
   * @returns Whether one does
   */
  walled(tile: TTile): boolean {
    return this.#tolls.has(this.#indexOf(tile));
  }

  /**
   * Finds the tile a way to or from a point starts at: its own, or, right up against a wall the player
   * built, which is thinner than the tile it takes, the open one beside it on the point's side.
   *
   * @param point The point
   * @returns The tile
   */
  wayTile(point: TVec): TTile {
    const { grid } = this.data;
    const own = tileAt(grid, point);

    if (!this.walled(own)) {
      return own;
    }

    const around = [-1, 0, 1].flatMap(dy => [-1, 0, 1].map(dx => ({ x: own.x + dx, y: own.y + dy })));
    const away = (tile: TTile): number => distance(point, tileCenter(grid, tile));

    return around.sort((a, b) => away(a) - away(b))
      .find(tile => !isSolid(this.grid("path"), tile.x, tile.y) && !this.walled(tile) && this.openBetween(point, tileCenter(grid, tile))) ?? own;
  }

  /**
   * Checks whether nothing big stands between two points: no wall, window, closed door or bigger
   * prop's base, however thin, such as a bench's.
   *
   * @param from The first point
   * @param to The second point
   * @returns Whether the way is clear
   */
  clearBetween(from: TVec, to: TVec): boolean {
    return this.#unbroken(from, to, at => this.#bases.holds(at));
  }

  /**
   * Checks whether someone could go straight from one point to another: nothing big between them, nor
   * anything the player built that stands shut.
   *
   * @param from The first point
   * @param to The second point
   * @returns Whether the way is open
   */
  openBetween(from: TVec, to: TVec): boolean {
    return this.#unbroken(from, to, at => this.#bases.holds(at) || this.#standing.holds(at));
  }

  /**
   * Follows the line between two points until something stops it: a wall, window or closed door, or
   * whatever else is asked about.
   *
   * @param from The first point
   * @param to The second point
   * @param stops Whether something else stops it at a point
   * @returns Whether nothing does
   */
  #unbroken(from: TVec, to: TVec, stops: (at: TVec) => boolean): boolean {
    const gap = sub(to, from);

    return !traceShot(this.grid("player"), from, normalize(gap), length(gap), CLEAR_STEP, () => null, stops).blocked;
  }

  /**
   * Finds the bigger props drawn over a point behind them.
   *
   * @param point The point
   * @returns Their map objects
   */
  coversAt(point: TVec): number[] {
    this.#settle();

    return [...new Set(this.#covers.at(point))];
  }

  /**
   * Checks whether something big stops shots at a point: a wall, a closed door or a bigger prop's
   * base, right up to its edge.
   *
   * @param point The point
   * @param ridden A bigger prop that doesn't, as whoever fires rides it, or `null`
   * @returns Whether it does
   */
  solidToShots(point: TVec, ridden: TNullable<number> = null): boolean {
    return (hitsWall(this.grid("bullet"), point) || this.#shields.holds(point)) && !(isDefined(ridden) && this.#standsAt(ridden, point));
  }

  /**
   * Checks whether a bigger prop is what stands at a point: its base, over every tile it stops shots on.
   *
   * @param id Its map object
   * @param point The point
   * @returns Whether it is
   */
  #standsAt(id: number, point: TVec): boolean {
    const big = this.#bigs.get(id);

    return big?.tiles.has(this.#indexOf(tileAt(this.#data.grid, point))) === true || big?.boxes.some(box => inBox(point, box)) === true;
  }

  /**
   * Finds the bigger prop that stops a shot at a point: the one standing there, over every tile it stops shots
   * on, or else the one drawn over it. The front one of several.
   *
   * @param point The point, on the ground under the shot
   * @param past Those it flew past, by map object, as with a prop its shooter stands behind
   * @param ridden The one its shooter rides, which never stops it, or `null`
   * @returns The prop's map object, or `null` when it's a wall or nothing that stops it
   */
  stoppedBy(point: TVec, past: ReadonlySet<number>, ridden: TNullable<number> = null): TNullable<number> {
    this.#settle();

    const standing = this.#spreads.at(point).filter(id => id !== ridden && this.#standsAt(id, point));
    const stops = standing.length > 0 || this.solidToShots(point, ridden) ? standing : this.#covers.at(point).filter(id => !past.has(id));

    return closest(stops, id => -(this.#bigs.get(id)?.front ?? 0), Infinity)?.item ?? null;
  }

  /**
   * Checks whether a shot from one point reaches another, with no wall or bigger prop in its way.
   *
   * @param from Where it's fired from, as drawn
   * @param feet Where whoever fires it stands
   * @param to The point
   * @param ridden The bigger prop whoever fires it rides, which isn't in its way, or `null`
   * @returns Whether it does
   */
  clearShot(from: TVec, feet: TVec, to: TVec, ridden: TNullable<number> = null): boolean {
    const path = new ShotPath(from, feet, position => this.solidToShots(position, ridden));

    return !traceShot(null, from, normalize(sub(to, from)), distance(from, to), SIGHT_STEP, () => null, position => path.reach(position)).blocked;
  }

  /**
   * Checks whether a small prop that bullets don't fly over stops them at a point: its body, not the
   * top of a pole over their heads.
   *
   * @param point The point
   * @returns Whether one does
   */
  stopsShots(point: TVec): boolean {
    this.#settle();

    return this.#shots.holds(point);
  }

  /**
   * Adds where new barrels stand, once they're drawn: each one's base, which blocks
   * walkers, and its body, which bullets strike.
   *
   * @param barrels Each new barrel's base and body, in the order of the level's list
   */
  addBarrels(barrels: readonly Pick<TBlocker, "box" | "body">[]): void {
    this.#homeBarrels.push(...barrels);
    this.#barrels.push(...barrels);
    this.#stale = true;
  }

  /**
   * Gets where a barrel's base is now.
   *
   * @param index The barrel's index in the level's list
   * @returns Its base, or `null` before barrels are stood up
   */
  barrelBase(index: number): TNullable<TBox> {
    return this.#barrels[index]?.box ?? null;
  }

  /**
   * Gets what's in a barrel.
   *
   * @param index The barrel's index in the level's list
   * @returns Its kind
   */
  barrelKind(index: number): TBarrelId {
    return this.data.barrels[index]?.kind ?? "explosive";
  }

  /**
   * Finds the standing barrel a point strikes.
   *
   * @param point The point, such as where a bullet flies
   * @returns The barrel's index, or `null`
   */
  barrelAt(point: TVec): TNullable<number> {
    return barrelAt(this.#barrels, this.#state, point);
  }

  /**
   * Finds the standing barrels within reach of a point.
   *
   * @param center The point
   * @param reach How far from it still counts
   * @returns Their indices
   */
  barrelsWithin(center: TVec, reach: number): number[] {
    return barrelsWithin(this.#barrels, this.#state, center, reach);
  }

  /**
   * The spawns that send zombies at the player now.
   *
   * @returns The spawn tiles
   */
  get spawns(): readonly TTile[] {
    return this.#reach.all;
  }

  /**
   * The spawns that send zombies at the player from behind windows, out of the open ground they
   * walk.
   *
   * @returns The spawn tiles
   */
  get spawnsBehind(): readonly TTile[] {
    return this.#reach.behind;
  }

  /**
   * Which spawns send zombies at the player now, worked out again only once someone asks after something changed: it
   * takes a walk through the whole town.
   *
   * @returns All of them, and those behind windows
   */
  get #reach(): TSpawns {
    this.#settle();

    if (!this.#spawns) {
      const { open, behind } = spawnsByReach(this.data, this.#state, this.data.playerSpawn);

      this.#spawns = { all: [...open, ...behind], behind };
    }

    return this.#spawns;
  }

  /**
   * Gets the grid one kind of mover sees now.
   *
   * @param mover Who the grid is for
   * @returns The grid
   */
  grid(mover: TMover): TGrid {
    this.#settle();

    return this.#grids[mover];
  }

  /**
   * Puts every small prop back where the map stands it.
   */
  #placeProps(): void {
    this.#props.clear();

    for (const prop of this.data.blockers) {
      this.#props.set(prop.id, prop);
    }
  }

  /**
   * Opens a door.
   *
   * @param door The door
   */
  open(door: TDoor): void {
    this.#state = openDoor(this.#state, door);
    this.#stale = true;
  }

  /**
   * Adds or removes boards on a window.
   *
   * @param window The window
   * @param change Boards to add, or remove when negative
   */
  changeBoards(window: TWindow, change: number): void {
    const before = this.#state.boards.get(window.id) ?? 0;

    this.#state = changeBoards(this.#state, window, change);

    // Zombies are only stopped by a window with boards, so only its last board changes the grids.
    if ((before === 0) !== ((this.#state.boards.get(window.id) ?? 0) === 0)) {
      this.#stale = true;
    }
  }

  /**
   * The doors open, as everyone who plays along must agree on.
   */
  readonly doors: TLedgerSection = ledgerSection<true>({
    list: () => [...this.#state.open].map(id => [id, true]),
    put: (id) => {
      const door = this.#data.doors.find(found => found.id === id);

      if (door && !this.#state.open.has(door.id)) {
        this.open(door);
      }

      return door !== undefined;
    },
  });

  /**
   * How many boards are left on each window that isn't whole.
   */
  readonly boards: TLedgerSection = ledgerSection<number>({
    list: () => this.#data.windows.flatMap(({ id, boards }) => (this.#state.boards.get(id) === boards ? [] : [[id, this.#state.boards.get(id) ?? 0] as const])),
    put: (id, left) => this.#board(id, left),
    drop: id => this.#board(id, Infinity),
  });

  /**
   * Has a window hold just so many boards.
   *
   * @param id The window
   * @param left How many, or more than it holds for a whole one
   * @returns Whether there's such a window yet
   */
  #board(id: TLedgerKey, left: number): boolean {
    const window = this.#data.windows.find(found => found.id === id);

    if (window) {
      this.changeBoards(window, Math.min(left, window.boards) - (this.#state.boards.get(window.id) ?? 0));
    }

    return window !== undefined;
  }

  /**
   * Bursts a barrel, clearing its tile.
   *
   * @param barrel The barrel's index in the level's list
   */
  explode(barrel: number): void {
    this.#state = explodeBarrel(this.#state, barrel);
    this.#shift();
  }

  /**
   * Files the boxes lookups need: those of what the town grew by, and once something small moved, of everything
   * small afresh.
   */
  #fileBoxes(): void {
    const { bases, bulks } = this.#data;

    for (; this.#filed.bases < bases.length; this.#filed.bases++) {
      const { box, whole } = bases[this.#filed.bases]!;

      this.#bases.add(box, whole);
    }

    for (const bulk of bulks.slice(this.#filed.bulks)) {
      this.#bulkOf.set(bulk.id, this.#filed.bulks++);
      this.#file(bulk.id, this.#homeOf(bulk));
    }

    if (!this.#fresh) {
      this.#walkers.clear();
      this.#shots.clear();
      this.#filed.barrels = 0;
    }

    for (const prop of this.#fresh ?? this.#props.values()) {
      this.#walkers.add(prop.box, prop.id);

      if (!prop.low) {
        this.#shots.add(prop.body, prop.id);
      }
    }

    for (; this.#filed.barrels < this.#barrels.length; this.#filed.barrels++) {
      const { [this.#filed.barrels]: barrel } = this.#barrels;

      if (barrel && this.#state.barrels.has(this.#filed.barrels)) {
        this.#walkers.add(barrel.box, this.#filed.barrels);
      }
    }

    this.#fresh = [];
  }

  /**
   * Finds where the players of a run start: the first on the level's own spot, everyone else on the clear
   * tiles around it.
   *
   * @param count How many play
   * @returns Their tiles
   */
  startsFor(count: number): TTile[] {
    const { playerSpawn } = this.data;

    return [playerSpawn, ...this.clearOf(STARTS.map(({ x, y }) => ({ x: playerSpawn.x + x, y: playerSpawn.y + y })))].slice(0, count);
  }

  /**
   * Keeps the tiles a player can be put down on, with nothing solid on them or close by.
   *
   * @param tiles The tiles
   * @returns Those that are clear
   */
  clearOf(tiles: readonly TTile[]): TTile[] {
    const grid = this.grid("player");

    return tiles.filter(tile => !isSolid(grid, tile.x, tile.y) && this.playerBlockersNear(tileCenter(grid, tile), START_ROOM).length === 0);
  }

  /**
   * Works out what's derived again if something changed since it was last read.
   */
  #settle(): void {
    if (this.#stale) {
      this.#stale = false;
      this.#unfiled = true;
      this.#grids = recordOf(MOVERS, mover => moverGrid(this.data, this.#state, mover));
      this.#spawns = null;
    }

    if (this.#unfiled) {
      this.#unfiled = false;
      this.#fileBoxes();
    }
  }
}
