import type { Actor, Scene } from "excalibur";
import type { TBucket } from "../core/spatial-hash";
import type { TBox } from "../core/vec";

import { bucketKey, bucketOf } from "../core/spatial-hash";



/**
 * How far past the camera's view the town comes into the scene, in world units: a little, since
 * each actor is filed under all the ground its image covers, and enters before it's seen.
 */
const SHOW_MARGIN = 96;

/**
 * How far past the camera's view the town leaves the scene, in world units: farther than it comes
 * in, so walking back and forth over a seam doesn't swap the same stretch in and out.
 */
const HIDE_MARGIN = 288;

/**
 * A range of chunks, both ends included.
 */
interface TChunkRange {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/**
 * Where one town's actors go: the scene, though only the stretch of town near the camera is in it
 * at a time, so the engine's work each frame stays the same however far the town has grown. Each
 * actor is filed under every chunk its image covers, so a wide building or a long shadow is in the
 * scene as soon as any of it could show. The whole town comes out of the scene together when a new
 * run builds the next one.
 */
export class Stage {
  readonly scene: Scene;
  /** How long what's added now takes to fade in, in seconds; 0 shows it at once */
  fadeIn = 0;
  /** What's fading in, with how much of it there is to show, how far it is, and how long it takes */
  readonly #fading = new Map<Actor, { readonly opacity: number; readonly over: number; age: number }>();
  /** How wide and tall a chunk of town is, in world units */
  readonly #chunkSize: number;
  /** Every actor the town added, by the chunks its image covers */
  readonly #chunks = new Map<number, Set<Actor>>();
  /** The chunks each actor is filed under */
  readonly #homes = new Map<Actor, readonly number[]>();
  /** Actors kept in the scene wherever they are, such as the box's sign, which moves with the box */
  readonly #pinned = new Set<Actor>();
  /** What those that have to get ready for it do as they come into the scene */
  readonly #entering = new Map<Actor, () => void>();
  /** The chunks in the scene */
  readonly #shown = new Set<number>();
  /** The chunks the camera last wanted, so the stage only changes when they do */
  #wanted: TChunkRange | null = null;

  /**
   * Creates an empty stage.
   *
   * @param scene The scene the town is shown in
   * @param chunkSize How wide and tall a chunk of town is, in world units: the stretch that comes
   * and goes from the scene together
   */
  constructor(scene: Scene, chunkSize: number) {
    this.scene = scene;
    this.#chunkSize = chunkSize;
  }

  /**
   * Adds an actor to the town, and to the scene if any of it is near the camera.
   *
   * @param actor The actor
   * @param pinned Whether it stays in the scene wherever it goes, for an actor that moves about
   * the town on its own, such as the box's sign
   * @param entering What it does each time it comes into the scene, a little before it's seen
   * @returns The actor
   */
  add<T extends Actor>(actor: T, pinned = false, entering?: () => void): T {
    // The town never moves by velocity: asleep, the engine skips moving its actors each frame,
    // while carrying and the box still place them by hand.
    actor.body.sleep();

    if (entering) {
      this.#entering.set(actor, entering);
    }

    if (pinned) {
      this.#pinned.add(actor);
      this.scene.add(actor);
    }
    else {
      this.#file(actor);
    }

    if (this.fadeIn > 0) {
      this.#fading.set(actor, { opacity: actor.graphics.opacity, over: this.fadeIn, age: 0 });
      actor.graphics.opacity = 0;
    }

    return actor;
  }

  /**
   * Takes an actor out of the town for good, such as a door once it has cleared away.
   *
   * @param actor The actor
   */
  remove(actor: Actor): void {
    this.#unfile(actor);
    this.#pinned.delete(actor);
    this.#fading.delete(actor);
    this.#entering.delete(actor);
    this.#leave(actor);
  }

  /**
   * Files an actor again under where it is now, such as a prop set down after being carried: it's
   * in the scene if that's near the camera, and out of it if not.
   *
   * @param actor The actor
   */
  moved(actor: Actor): void {
    if (this.#homes.has(actor)) {
      this.#unfile(actor);
      this.#file(actor);

      if (!this.#isShown(actor)) {
        this.#leave(actor);
      }
    }
  }

  /**
   * Brings the chunks near the camera into the scene and takes those far from it out. Actors that
   * moved without saying so, such as a prop being carried, are filed again under where they are
   * as one of their chunks leaves. What fades in does so whether or not the world stands still, as the town grows then too.
   *
   * @param view What the camera shows, in world units
   * @param seconds The real time passed
   */
  update(view: TBox, seconds: number): void {
    for (const [actor, fading] of this.#fading) {
      fading.age += seconds;
      actor.graphics.opacity = fading.opacity * Math.min(1, fading.age / fading.over);

      if (fading.age >= fading.over) {
        this.#fading.delete(actor);
      }
    }

    const wanted = this.#range(view, SHOW_MARGIN);

    if (this.#wanted && sameRange(wanted, this.#wanted)) {
      return;
    }

    this.#wanted = wanted;

    const kept = this.#range(view, HIDE_MARGIN);

    for (const key of [...this.#shown]) {
      if (!inRange(kept, bucketOf(key))) {
        this.#hide(key);
      }
    }

    for (let row = wanted.top; row <= wanted.bottom; row++) {
      for (let column = wanted.left; column <= wanted.right; column++) {
        this.#show(bucketKey(column, row));
      }
    }
  }

  /**
   * Takes every actor the town added out of the scene.
   */
  clear(): void {
    for (const actor of [...this.#homes.keys(), ...this.#pinned]) {
      this.#leave(actor);
    }

    this.#chunks.clear();
    this.#homes.clear();
    this.#pinned.clear();
    this.#fading.clear();
    this.#entering.clear();
    this.#shown.clear();
    this.#wanted = null;
  }

  /**
   * Files an actor under the chunks its image covers now, and puts it in the scene if one of them
   * is in it.
   *
   * @param actor The actor
   */
  #file(actor: Actor): void {
    const keys = this.#chunksOf(actor);

    for (const key of keys) {
      let chunk = this.#chunks.get(key);

      if (!chunk) {
        chunk = new Set();
        this.#chunks.set(key, chunk);
      }

      chunk.add(actor);
    }

    this.#homes.set(actor, keys);

    if (this.#isShown(actor)) {
      this.#enter(actor);
    }
  }

  /**
   * Takes an actor off the chunks it's filed under.
   *
   * @param actor The actor
   */
  #unfile(actor: Actor): void {
    for (const key of this.#homes.get(actor) ?? []) {
      this.#chunks.get(key)?.delete(actor);
    }

    this.#homes.delete(actor);
  }

  /**
   * Puts a chunk's actors in the scene.
   *
   * @param key The chunk
   */
  #show(key: number): void {
    if (this.#shown.has(key)) {
      return;
    }

    this.#shown.add(key);

    for (const actor of this.#chunks.get(key) ?? []) {
      this.#enter(actor);
    }
  }

  /**
   * Takes a chunk's actors out of the scene, except those still on a chunk in it, filing again
   * those that moved.
   *
   * @param key The chunk
   */
  #hide(key: number): void {
    this.#shown.delete(key);

    for (const actor of [...this.#chunks.get(key) ?? []]) {
      this.#unfile(actor);
      this.#file(actor);

      if (!this.#isShown(actor)) {
        this.#leave(actor);
      }
    }
  }

  /**
   * Checks whether any chunk an actor is filed under is in the scene.
   *
   * @param actor The actor
   * @returns Whether one is
   */
  #isShown(actor: Actor): boolean {
    return (this.#homes.get(actor) ?? []).some(key => this.#shown.has(key));
  }

  /**
   * Puts an actor in the scene, unless it's there already.
   *
   * @param actor The actor
   */
  #enter(actor: Actor): void {
    if (!inScene(actor)) {
      this.#entering.get(actor)?.();
      this.scene.add(actor);
    }
  }

  /**
   * Takes an actor out of the scene, if it's in it.
   *
   * @param actor The actor
   */
  #leave(actor: Actor): void {
    if (inScene(actor)) {
      actor.scene?.remove(actor);
    }
  }

  /**
   * Lists the chunks an actor's image covers, or the one its position falls in if it shows nothing.
   *
   * @param actor The actor
   * @returns The chunks
   */
  #chunksOf(actor: Actor): number[] {
    const { left, top, right, bottom } = actor.graphics.bounds;
    const empty = !(right > left && bottom > top);
    const range = this.#range(empty ? { left: actor.pos.x, top: actor.pos.y, right: actor.pos.x, bottom: actor.pos.y } : { left, top, right, bottom }, 0);
    const keys: number[] = [];

    for (let row = range.top; row <= range.bottom; row++) {
      for (let column = range.left; column <= range.right; column++) {
        keys.push(bucketKey(column, row));
      }
    }

    return keys;
  }

  /**
   * Finds the chunks a box reaches, widened on every side.
   *
   * @param box The box, in world units
   * @param margin How far to widen it, in world units
   * @returns The chunks
   */
  #range(box: TBox, margin: number): TChunkRange {
    const size = this.#chunkSize;

    return {
      left: Math.floor((box.left - margin) / size),
      top: Math.floor((box.top - margin) / size),
      right: Math.floor((box.right + margin) / size),
      bottom: Math.floor((box.bottom + margin) / size),
    };
  }
}

/**
 * Checks whether an actor is in a scene, and not on its way out: the stage takes the town's
 * actors out of the scene while they're far from the camera.
 *
 * @param actor The actor
 * @returns Whether it is
 */
export function inScene(actor: Actor): boolean {
  return actor.isActive && actor.scene !== null;
}

/**
 * Checks whether a chunk lies in a range.
 *
 * @param range The range
 * @param chunk The chunk
 * @returns Whether it does
 */
function inRange(range: TChunkRange, chunk: TBucket): boolean {
  return chunk.column >= range.left && chunk.column <= range.right && chunk.row >= range.top && chunk.row <= range.bottom;
}

/**
 * Checks whether two ranges are the same.
 *
 * @param a One range
 * @param b The other
 * @returns Whether they are
 */
function sameRange(a: TChunkRange, b: TChunkRange): boolean {
  return a.left === b.left && a.top === b.top && a.right === b.right && a.bottom === b.bottom;
}
