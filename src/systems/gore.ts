import type { Scene } from "excalibur";
import type { TRandom } from "../core/random";
import type { TVec } from "../core/vec";

import { Actor, Color, Polygon, vec } from "excalibur";

import { pickOne } from "../core/random";
import { SETTINGS } from "../settings";
import { ActorPool } from "./actor-pool";



/**
 * Blood lies on the ground: above floors, traps and shadows, under warnings and everyone standing.
 */
const DECAL_DEPTH = -0.47;

/**
 * Decals fade out over their last this many seconds.
 */
const DECAL_FADE = 4;

/**
 * How opaque fresh blood is.
 */
const DECAL_OPACITY = 0.85;

/**
 * The radius splat shapes are drawn at, before scaling.
 */
const SPLAT_RADIUS = 10;

/**
 * How many splat shapes there are to pick from, and the corners each has.
 */
const SHAPES = 6;
const CORNERS = 9;

/**
 * Blood colors: fresh, and the darker kind big zombies spill.
 */
const BLOOD = Color.fromHex("#5e0d0d");
const DARK_BLOOD = Color.fromHex("#2d1410");

/**
 * Makes a splat: a ragged blob, scaled to size when placed.
 *
 * @param random The random generator
 * @param color Its color
 * @returns The shape
 */
function splat(random: TRandom, color: Color): Polygon {
  const points = Array.from({ length: CORNERS }, (_, index) => {
    const angle = (index / CORNERS) * Math.PI * 2;
    // Spiky corners reach out like spatter; the rest stay round.
    const reach = index % 3 === 0 ? 1.2 + random() * 0.6 : 0.6 + random() * 0.3;

    return vec(Math.cos(angle) * reach * SPLAT_RADIUS, Math.sin(angle) * reach * SPLAT_RADIUS);
  });

  return new Polygon({ points, color });
}

/**
 * A blood stain on the ground.
 */
class Decal extends Actor {
  life = 0;

  /**
   * Creates a decal.
   */
  constructor() {
    super({ z: DECAL_DEPTH });
  }
}

/**
 * Blood on the ground where zombies are hit and die. A fixed number of decals is reused, the
 * oldest replaced first, and each fades out after a while.
 */
export class Gore {
  readonly #random: TRandom;
  readonly #shapes: { readonly fresh: readonly Polygon[]; readonly dark: readonly Polygon[] };
  readonly #decals: ActorPool<Decal>;

  /**
   * Creates the gore system.
   *
   * @param scene The scene decals are added to
   * @param random The random generator for shapes, sizes and turns
   */
  constructor(scene: Scene, random: TRandom) {
    this.#random = random;
    this.#decals = new ActorPool<Decal>(scene, () => new Decal());
    this.#shapes = {
      fresh: Array.from({ length: SHAPES }, () => splat(random, BLOOD)),
      dark: Array.from({ length: SHAPES }, () => splat(random, DARK_BLOOD)),
    };
  }

  /**
   * Leaves a stain.
   *
   * @param position Where
   * @param size Its radius, in world units
   * @param dark Whether it's the darker blood of big zombies
   */
  splash(position: TVec, size: number, dark = false): void {
    const decal = this.#decals.acquireWithin(SETTINGS.feel.maxDecals);
    const shapes = dark ? this.#shapes.dark : this.#shapes.fresh;
    const shape = pickOne(shapes, this.#random);
    const scale = size / SPLAT_RADIUS;

    if (shape) {
      decal.graphics.use(shape);
    }

    decal.pos.setTo(position.x, position.y);
    decal.scale.setTo(scale, scale * (0.7 + this.#random() * 0.3));
    decal.rotation = this.#random() * Math.PI * 2;
    decal.graphics.opacity = DECAL_OPACITY;
    decal.life = SETTINGS.feel.decalLife;
  }

  /**
   * Ages the stains, fading out the old ones and clearing the gone.
   *
   * @param seconds The frame time
   */
  update(seconds: number): void {
    this.#decals.sweep((decal) => {
      decal.life -= seconds;
      decal.graphics.opacity = DECAL_OPACITY * Math.min(1, decal.life / DECAL_FADE);

      return decal.life > 0;
    });
  }

  /**
   * Washes every stain away.
   */
  reset(): void {
    this.#decals.reset();
  }
}
