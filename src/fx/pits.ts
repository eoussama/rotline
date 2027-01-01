import type { ExcaliburGraphicsContext } from "excalibur";
import type { TPit } from "../art/pit";
import type { TBox, TVec } from "../core/vec";

import { PIT_ACROSS, PIT_SIZE } from "../art/pit";
import { circleTouchesBox, ZERO } from "../core/vec";
import { drawOver, stamp } from "./draw-layer";
import { fxTextures } from "./textures";



/**
 * How a pit opens and goes: the seconds it takes to open up, from how much of its size, how long it lasts and how long it
 * takes to fade away after, and how many there are at most.
 */
const OPENS = 0.22;
const OPENS_FROM = 0.4;
const LASTS = 5;
const FADES = 2;
const MOST = 24;

/**
 * A pit in the ground.
 */
interface THole {
  readonly pit: TPit;
  readonly at: TVec;
  /** How far its hole reaches from its middle, in world units */
  readonly radius: number;
  /** Seconds since it broke open */
  age: number;
}

/**
 * The pits what digs itself out of the ground leaves behind, oldest gone first. They're kept apart from the marks of the
 * fight, so no blood makes way for them.
 */
export class Pits {
  readonly #holes: THole[] = [];

  /**
   * Breaks the ground open, unless it just did there.
   *
   * @param at Where
   * @param radius How far the hole reaches from its middle, in world units
   * @param which Picks one of the looks a pit comes in
   * @returns Draws its near edge over whoever's in it, given the graphics context moved to them and how large they're drawn
   */
  open(at: TVec, radius: number, which: number): (context: ExcaliburGraphicsContext, scale: TVec) => void {
    const { pits } = fxTextures();
    const pit = pits[which % pits.length];
    let hole = this.#holes.find(({ at: { x, y }, age }) => x === at.x && y === at.y && age < LASTS);

    if (!hole && pit) {
      hole = { pit, at: { x: at.x, y: at.y }, radius, age: 0 };

      if (this.#holes.length >= MOST) {
        this.#holes.shift();
      }

      this.#holes.push(hole);
    }

    return (context, scale) => {
      if (hole) {
        const { pit: { brink } } = hole;

        drawOver(context, scale, () => show(context, brink, hole, ZERO));
      }
    };
  }

  /**
   * Ages the pits, dropping those that are gone.
   *
   * @param seconds The frame time
   */
  update(seconds: number): void {
    for (const hole of this.#holes) {
      hole.age += seconds;
    }

    while ((this.#holes[0]?.age ?? 0) > LASTS + FADES) {
      this.#holes.shift();
    }
  }

  /**
   * Draws those in view on the ground.
   *
   * @param context The graphics context
   * @param view What's in view
   */
  draw(context: ExcaliburGraphicsContext, view: TBox): void {
    for (const hole of this.#holes) {
      if (circleTouchesBox(hole.at, hole.radius * (PIT_SIZE.width / PIT_ACROSS), view)) {
        show(context, hole.pit.hole, hole);
        show(context, hole.pit.brink, hole);
      }
    }
  }

  /**
   * Closes them all.
   */
  reset(): void {
    this.#holes.length = 0;
  }
}

/**
 * Draws one of a pit's pictures as it is now.
 *
 * @param context The graphics context
 * @param image The picture
 * @param hole The pit
 * @param at Where to, if the context is moved to something else
 */
function show(context: ExcaliburGraphicsContext, image: HTMLCanvasElement, hole: THole, at: TVec = hole.at): void {
  const { radius, age } = hole;
  const open = OPENS_FROM + (1 - OPENS_FROM) * (1 - (1 - Math.min(1, age / OPENS)) ** 2);

  stamp(context, image, { x: at.x, y: at.y, rotation: 0, scale: ((radius * 2) / PIT_ACROSS) * open, opacity: 1 - Math.max(0, age - LASTS) / FADES });
}
