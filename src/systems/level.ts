import type { TNullable } from "@eoussama/core";
import type { TGrid, TTile } from "../core/grid";
import type { TBlocker, TDoor, TLevel, TLevelState, TMover, TWindow } from "../core/level";
import type { TBox, TVec } from "../core/vec";

import { activeSpawns, barrelAt, barrelsWithin, changeBoards, createLevelState, explodeBarrel, moverGrid, openDoor, restoreBarrels, standBarrel, standingBases } from "../core/level";
import { recordOf } from "../core/record";



/**
 * Every kind of mover, for building their grids together.
 */
const MOVERS: readonly TMover[] = ["player", "zombie", "path", "bullet"];

/**
 * A level in play: its doors and windows as they stand this run, the grid each kind of mover
 * sees, and the spawns that send zombies at the player. Everything derived is rebuilt only when
 * a door opens or a window gains or loses its last board.
 */
export class Level {
  readonly data: TLevel;
  /** Each explosive barrel's base and body where the map stands it, by its index in the level's list */
  #homeBarrels: readonly Pick<TBlocker, "box" | "body">[] = [];
  /** Each explosive barrel's base and body where it stands now, moved as the player carries it */
  #barrels: Pick<TBlocker, "box" | "body">[] = [];
  /** The explosive barrels being carried, which stand nowhere until set down or blown up */
  readonly #lifted = new Set<number>();
  /** The small props where they stand now, by map object: moved or lifted as the player carries them */
  readonly #props = new Map<number, TBlocker>();
  /** The bases of props smaller than a tile and of standing barrels, which block walkers on their own */
  #blockers: readonly TBox[] = [];
  #playerBlockers: readonly TBox[] = [];
  #state: TLevelState;
  #grids!: Readonly<Record<TMover, TGrid>>;
  #spawns: readonly TTile[] = [];
  #version = 0;

  /**
   * Starts a level with every door closed and every window boarded.
   *
   * @param data The parsed level
   */
  constructor(data: TLevel) {
    this.data = data;
    this.#state = createLevelState(data);
    this.#placeProps();
    this.#rebuild();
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
    this.#rebuild();
  }

  /**
   * Sets a small prop down where it now stands.
   *
   * @param prop The prop, at its new place
   */
  setProp(prop: TBlocker): void {
    this.#props.set(prop.id, prop);
    this.#rebuild();
  }

  /**
   * Lifts an explosive barrel off the ground without blowing it up.
   *
   * @param index The barrel's index in the level's list
   */
  liftBarrel(index: number): void {
    this.#lifted.add(index);
    this.#state = explodeBarrel(this.#state, index);
    this.#rebuild();
  }

  /**
   * Stands a carried explosive barrel where it was set down.
   *
   * @param index The barrel's index in the level's list
   * @param barrel Its base and body at the new place
   */
  setBarrel(index: number, barrel: Pick<TBlocker, "box" | "body">): void {
    this.#lifted.delete(index);
    this.#barrels[index] = barrel;
    this.#state = standBarrel(this.#state, index);
    this.#rebuild();
  }

  /**
   * Lets go of a carried explosive barrel without standing it anywhere, such as when it's thrown
   * and blows up.
   *
   * @param index The barrel's index in the level's list
   */
  dropBarrel(index: number): void {
    this.#lifted.delete(index);
  }

  /**
   * Whether an explosive barrel is being carried or thrown.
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
   * Counts changes to what blocks movement, so systems can tell when to refresh what they cache.
   *
   * @returns The version
   */
  get version(): number {
    return this.#version;
  }

  /**
   * The ground small props and standing barrels block, on top of the grid's walls.
   *
   * @returns Their bases
   */
  get blockers(): readonly TBox[] {
    return this.#blockers;
  }

  /**
   * What blocks the player beyond their grid: the blockers, and the bigger props' bases, which
   * stand in for the tiles those props only partly cover.
   *
   * @returns The bases
   */
  get playerBlockers(): readonly TBox[] {
    return this.#playerBlockers;
  }

  /**
   * Sets where each explosive barrel stands, once they're drawn: its base, which blocks walkers,
   * and its body, which bullets strike.
   *
   * @param barrels Each barrel's base and body, by its index in the level's list
   */
  standBarrels(barrels: readonly Pick<TBlocker, "box" | "body">[]): void {
    this.#homeBarrels = barrels;
    this.#barrels = [...barrels];
    this.#rebuild();
  }

  /**
   * Gets where an explosive barrel's base is now.
   *
   * @param index The barrel's index in the level's list
   * @returns Its base, or `null` before barrels are stood up
   */
  barrelBase(index: number): TNullable<TBox> {
    return this.#barrels[index]?.box ?? null;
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
    return this.#spawns;
  }

  /**
   * Gets the grid one kind of mover sees now.
   *
   * @param mover Who the grid is for
   * @returns The grid
   */
  grid(mover: TMover): TGrid {
    return this.#grids[mover];
  }

  /**
   * Closes every door, boards up every window and puts every prop and barrel back where the map
   * stands it, for a new run.
   */
  reset(): void {
    this.#state = createLevelState(this.data);
    this.#lifted.clear();
    this.#barrels = [...this.#homeBarrels];
    this.#placeProps();
    this.#rebuild();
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
    this.#rebuild();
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
      this.#rebuild();
    }
  }

  /**
   * Blows up an explosive barrel, clearing its tile.
   *
   * @param barrel The barrel's index in the level's list
   */
  explode(barrel: number): void {
    this.#state = explodeBarrel(this.#state, barrel);
    this.#rebuild();
  }

  /**
   * Stands every explosive barrel up again.
   */
  restoreBarrels(): void {
    // One still being carried stays in the player's hands.
    this.#state = [...this.#lifted].reduce(explodeBarrel, restoreBarrels(this.data, this.#state));
    this.#rebuild();
  }

  /**
   * Rebuilds the grids, blockers and active spawns from the state.
   */
  #rebuild(): void {
    this.#grids = recordOf(MOVERS, mover => moverGrid(this.data, this.#state, mover));
    this.#blockers = [...[...this.#props.values()].map(prop => prop.box), ...standingBases(this.#barrels, this.#state)];
    this.#playerBlockers = [...this.#blockers, ...this.data.bases];
    this.#spawns = activeSpawns(this.data, this.#state, this.data.playerSpawn);
    this.#version++;
  }
}
