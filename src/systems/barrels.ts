import type { Graphic } from "excalibur";
import type { TPlacedPiece } from "../art/map-art";
import type { Stage } from "../art/stage";
import type { TLedgerSection } from "../core/ledger";
import type { TVec } from "../core/vec";
import type { Level } from "./level";

import { Actor, vec } from "excalibur";

import { brokenPipe } from "../art/broken-pipe";
import { artScale, placePiece, propPiece, showPiece } from "../art/map-art";
import { BARRELS } from "../content/barrels";
import { ledgerSection } from "../core/ledger";
import { boxMiddle } from "../core/vec";



/**
 * What's left of a burst hydrant lies on the ground, over the water it lets out.
 */
const PIPE_DEPTH = -0.35;

/**
 * The level's barrels with something in them: standing until shot, then gone until they're set up again.
 */
export class Barrels {
  readonly #stage: Stage;
  readonly #level: Level;
  readonly #views: TPlacedPiece[] = [];
  /** What's left of a burst hydrant, painted ahead: the browser can take most of a second over it in a fight */
  readonly #pipe: Graphic;

  /**
   * Starts with no barrels; the town adds them as it's built.
   *
   * @param stage The town's stage
   * @param level The level, which tracks which barrels still stand
   */
  constructor(stage: Stage, level: Level) {
    this.#stage = stage;
    this.#level = level;
    this.#pipe = brokenPipe(level.data.grid.tileSize);
  }

  /**
   * Stands new barrels up, each base centered on its tile like the barrels the map places, blocking
   * with its base the same as theirs.
   *
   * @param indices The new barrels' indices in the level's list
   * @returns Each new barrel as drawn
   */
  add(indices: readonly number[]): readonly TPlacedPiece[] {
    const { barrels, grid } = this.#level.data;
    const { tileSize } = grid;
    const scale = artScale(tileSize);
    const placed = indices.flatMap((index) => {
      const tile = barrels[index];
      const piece = propPiece(BARRELS[this.#level.barrelKind(index)].prop);

      return tile ? [placePiece(this.#stage, new Actor({ pos: vec((tile.x + 0.5) * tileSize, (tile.y + 0.5) * tileSize + (piece.depth * scale) / 2) }), piece, scale)] : [];
    });

    this.#views.push(...placed);
    this.#level.addBarrels(placed.map(({ base, top }) => ({ box: base, body: { ...base, top } })));

    return placed;
  }

  /**
   * Gets where a barrel's middle is, wherever it stands now.
   *
   * @param index The barrel's index
   * @returns The position
   */
  center(index: number): TVec {
    const base = this.#level.barrelBase(index);

    return base ? boxMiddle(base) : { x: 0, y: 0 };
  }

  /**
   * Each barrel as drawn, by its index, for carrying.
   *
   * @returns The barrels
   */
  get pieces(): readonly TPlacedPiece[] {
    return this.#views;
  }

  /**
   * Shows the barrels still standing, and those carried or thrown, which cast no shadow off the ground.
   */
  update(): void {
    this.#views.forEach((view, index) => {
      const standing = this.#level.state.barrels.has(index);

      showPiece(view, standing || this.#level.lifted(index), standing);
    });
  }

  /**
   * The barrels that burst.
   */
  readonly ledger: TLedgerSection = ledgerSection<true>({
    list: () => this.#views.flatMap((_, index) => (this.#level.state.barrels.has(index) || this.#level.lifted(index) ? [] : [[index, true] as const])),
    put: (index) => {
      const there = typeof index === "number" && index < this.#views.length;

      if (there && (this.#level.state.barrels.has(index) || this.#level.lifted(index))) {
        this.#level.dropBarrel(index);
        this.burst(index);
      }

      return there;
    },
  });

  /**
   * Bursts a barrel where it stands. One bolted down leaves its pipe in the ground.
   *
   * @param index The barrel's index
   */
  burst(index: number): void {
    if (BARRELS[this.#level.barrelKind(index)].fixed) {
      const { x, y } = this.center(index);
      const pipe = new Actor({ pos: vec(x, y), z: PIPE_DEPTH });

      pipe.graphics.use(this.#pipe);
      this.#stage.add(pipe);
    }

    this.#level.explode(index);
  }
}
