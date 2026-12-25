import type { TTile } from "./grid";
import type { TTileRect } from "./props";

import { CELL_TILES } from "./grid";



/**
 * How many steps a tile is looked at in, either way: things stand anywhere, not only on whole tiles.
 */
const STEPS = 2;

/**
 * How much of a step may be stood on before it's shut: walls stick out of their tiles a little, which narrows no way
 * enough to matter.
 */
const SLACK = 0.25;

/**
 * How many steps a cell is across.
 */
const CELL_STEPS = CELL_TILES * STEPS;

/**
 * The ways about some cells of town for something of a given width: where it fits, and from where it gets to where.
 * It tells whether something put down there closes any of them.
 */
export class Ways {
  readonly #cells: readonly TTile[];
  readonly #left: number;
  readonly #top: number;
  readonly #columns: number;
  readonly #rows: number;
  /** How many steps wide whatever goes there is */
  readonly #wide: number;
  /** Which steps are shut: 1 for those things stand on, or off the cells */
  readonly #shut: Uint8Array;
  /** Which part of the ground each spot it fits on belongs to, from 1, or 0 where it doesn't fit */
  readonly #before: Int32Array;

  /**
   * Works out the ways as things stand.
   *
   * @param cells The cells
   * @param solid What stands there, in tiles
   * @param width How wide whatever goes there is, in tiles
   * @param beyond Tiles off the cells it gets onto from them, such as those past a gap in the wall beside them
   */
  constructor(cells: readonly TTile[], solid: readonly TTileRect[], width: number, beyond: readonly TTile[] = []) {
    const [lefts, tops] = [[...cells.map(({ x }) => x * CELL_TILES), ...beyond.map(({ x }) => x)], [...cells.map(({ y }) => y * CELL_TILES), ...beyond.map(({ y }) => y)]];
    const [rights, bottoms] = [[...cells.map(({ x }) => (x + 1) * CELL_TILES), ...beyond.map(({ x }) => x + 1)], [...cells.map(({ y }) => (y + 1) * CELL_TILES), ...beyond.map(({ y }) => y + 1)]];

    this.#cells = cells;
    this.#left = Math.min(...lefts) * STEPS;
    this.#top = Math.min(...tops) * STEPS;
    this.#columns = Math.max(...rights) * STEPS - this.#left;
    this.#rows = Math.max(...bottoms) * STEPS - this.#top;
    this.#wide = Math.ceil(width * STEPS);
    this.#shut = new Uint8Array(this.#columns * this.#rows).fill(1);

    for (const [tiles, across] of [[cells, CELL_STEPS], [beyond, STEPS]] as const) {
      for (const { x, y } of tiles) {
        const from = x * across - this.#left;

        for (let row = y * across - this.#top; row < (y + 1) * across - this.#top; row++) {
          this.#shut.fill(0, row * this.#columns + from, row * this.#columns + from + across);
        }
      }
    }

    solid.forEach(box => this.#close(this.#shut, box));
    this.#before = this.#partsOf(this.#shut);
  }

  /**
   * Checks whether everywhere there was a way from and to still has one with something put down: from any spot left to
   * any other, and on past every side of a cell it led to.
   *
   * @param put What's put down, in tiles
   * @returns Whether it does
   */
  leftOpen(put: readonly TTileRect[]): boolean {
    const shut = this.#shut.slice();

    put.forEach(box => this.#close(shut, box));

    const after = this.#partsOf(shut);
    /** The part of the ground each part is now */
    const now = new Map<number, number>();

    for (const [spot, part] of after.entries()) {
      const was = this.#before[spot]!;

      if (part > 0 && now.get(was) !== part) {
        if (now.has(was)) {
          return false;
        }

        now.set(was, part);
      }
    }

    return this.#cells.every(cell => this.#sides(cell).every(side => !side.some(spot => this.#before[spot]! > 0) || side.some(spot => after[spot]! > 0)));
  }

  /**
   * Lists the spots along each side of a cell.
   *
   * @param cell The cell
   * @returns Their places in the grid, side by side
   */
  #sides(cell: TTile): number[][] {
    const last = CELL_STEPS - this.#wide;
    const from = (cell.y * CELL_STEPS - this.#top) * this.#columns + cell.x * CELL_STEPS - this.#left;
    const along = Array.from({ length: last + 1 }, (_, index) => index);

    return [along.map(step => from + step), along.map(step => from + last * this.#columns + step), along.map(step => from + step * this.#columns), along.map(step => from + step * this.#columns + last)];
  }

  /**
   * Shuts the steps a box reaches into, by more than a little.
   *
   * @param shut The steps
   * @param box The box, in tiles
   */
  #close(shut: Uint8Array, box: TTileRect): void {
    const left = Math.max(0, Math.floor(box.left * STEPS + SLACK) - this.#left);
    const right = Math.min(this.#columns, Math.ceil(box.right * STEPS - SLACK) - this.#left);

    const top = Math.max(0, Math.floor(box.top * STEPS + SLACK) - this.#top);
    const bottom = Math.min(this.#rows, Math.ceil(box.bottom * STEPS - SLACK) - this.#top);

    for (let row = top; row < bottom; row++) {
      if (right > left) {
        shut.fill(1, row * this.#columns + left, row * this.#columns + right);
      }
    }
  }

  /**
   * Splits the spots whatever goes there fits on into parts it gets about within.
   *
   * @param shut The steps that are shut
   * @returns The part of each spot, by its top left step
   */
  #partsOf(shut: Uint8Array): Int32Array {
    const [columns, rows, wide] = [this.#columns, this.#rows, this.#wide];
    const parts = new Int32Array(columns * rows);
    // How far each step is from the nearest shut one to its right and below, as the side of a square.
    const room = new Uint8Array((columns + 1) * (rows + 1));

    for (let y = rows - 1; y >= 0; y--) {
      for (let x = columns - 1; x >= 0; x--) {
        const at = y * (columns + 1) + x;

        room[at] = shut[y * columns + x] ? 0 : Math.min(room[at + 1]!, room[at + columns + 1]!, room[at + columns + 2]!) + 1;
      }
    }

    const fits = (spot: number): boolean => room[Math.floor(spot / columns) * (columns + 1) + (spot % columns)]! >= wide;
    let count = 0;

    for (let start = 0; start < parts.length; start++) {
      if (parts[start] !== 0 || !fits(start)) {
        continue;
      }

      const next = [start];

      count++;
      parts[start] = count;

      for (let spot = next.pop(); spot !== undefined; spot = next.pop()) {
        const x = spot % columns;

        for (const beside of [x > 0 ? spot - 1 : -1, x < columns - 1 ? spot + 1 : -1, spot - columns, spot + columns]) {
          if (beside >= 0 && beside < parts.length && parts[beside] === 0 && fits(beside)) {
            parts[beside] = count;
            next.push(beside);
          }
        }
      }
    }

    return parts;
  }
}
