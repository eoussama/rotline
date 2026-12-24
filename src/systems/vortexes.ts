import type { TBlast, TPull } from "../content/weapons";
import type { Turn } from "../core/turn";
import type { TVec } from "../core/vec";
import type { Horde } from "./horde";



/**
 * What vortexes tell the scene.
 */
export interface TVortexListeners {
  /** One swirls, a few times a second: where, how far it reaches, and how near it is to closing, from 0 to 1 */
  readonly swirl: (at: TVec, radius: number, share: number) => void;
  /** One closed, bursting on whatever it dragged in */
  readonly close: (at: TVec, blast: TBlast) => void;
}

/**
 * A hole open in the air: where, whose, by their seat, what it bursts with as it closes, how it drags, and
 * the seconds it has been open.
 */
interface TVortex {
  readonly at: TVec;
  readonly owner: number;
  readonly blast: TBlast;
  readonly pull: TPull;
  age: number;
  swirled: number;
}

/**
 * Seconds between a vortex's swirls.
 */
const SWIRL_EVERY = 0.06;

/**
 * Holes in the air that drag zombies in from all around, then close with a burst.
 */
export class Vortexes {
  readonly #turn: Turn;
  readonly #on: TVortexListeners;
  #open: TVortex[] = [];

  /**
   * Starts with none open.
   *
   * @param turn Whose turn it is
   * @param on What to call as they swirl and close, the latter in the turn of whoever opened it
   */
  constructor(turn: Turn, on: TVortexListeners) {
    this.#turn = turn;
    this.#on = on;
  }

  /**
   * Opens one where a blast that drags lands.
   *
   * @param at Where
   * @param blast What it bursts with as it closes
   * @param pull How it drags until then
   */
  open(at: TVec, blast: TBlast, pull: TPull): void {
    const { pull: _, ...burst } = blast;

    this.#open.push({ at: { x: at.x, y: at.y }, owner: this.#turn.seat, blast: burst, pull, age: 0, swirled: SWIRL_EVERY });
  }

  /**
   * Drags the horde toward every open vortex, and closes those whose time is up.
   *
   * @param horde The horde
   * @param seconds The frame time
   */
  update(horde: Horde, seconds: number): void {
    const closing: TVortex[] = [];

    for (const vortex of this.#open) {
      const { at, pull } = vortex;

      vortex.age += seconds;
      vortex.swirled += seconds;
      horde.drag(at, pull.radius, pull.speed, seconds);

      if (vortex.swirled >= SWIRL_EVERY) {
        vortex.swirled = 0;
        this.#on.swirl(at, pull.radius, Math.min(1, vortex.age / pull.seconds));
      }

      if (vortex.age >= pull.seconds) {
        closing.push(vortex);
      }
    }

    // Closing one can open another, so they're let go of first.
    this.#open = this.#open.filter(vortex => !closing.includes(vortex));

    for (const { at, owner, blast } of closing) {
      this.#turn.as(owner, () => this.#on.close(at, blast));
    }
  }

  /**
   * Closes every one without a burst, for a fresh run.
   */
  reset(): void {
    this.#open = [];
  }
}
