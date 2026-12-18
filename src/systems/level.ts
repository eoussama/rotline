import type { TGrid, TTile } from "../core/grid";
import type { TDoor, TLevel, TLevelState, TMover, TWindow } from "../core/level";

import { activeSpawns, changeBoards, createLevelState, explodeBarrel, moverGrid, openDoor, restoreBarrels } from "../core/level";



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
    this.#rebuild();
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
   * Closes every door and boards up every window again, for a new run.
   */
  reset(): void {
    this.#state = createLevelState(this.data);
    this.#rebuild();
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
    this.#state = restoreBarrels(this.data, this.#state);
    this.#rebuild();
  }

  /**
   * Rebuilds the grids and active spawns from the state.
   */
  #rebuild(): void {
    this.#grids = Object.fromEntries(MOVERS.map(mover => [mover, moverGrid(this.data, this.#state, mover)])) as Record<TMover, TGrid>;
    this.#spawns = activeSpawns(this.data, this.#state, this.data.playerSpawn);
    this.#version++;
  }
}
