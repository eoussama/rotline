import type { TNullable } from "@eoussama/core";
import type { TVec } from "../core/vec";
import type { TBodyLook, TPlayerLook, TRideLook } from "../systems/looks";
import type { TSnapshotPiece } from "./snapshot";

import { between, distance } from "../core/vec";



/**
 * How what comes in snapshots is shown between them.
 */
const RULES = {
  /** How long they're kept, in milliseconds */
  memory: 1000,
  /** Anything that's gone farther than this between two, for each second between them, didn't walk there */
  fastest: 2200,
  /** How long a zombie that fell stays gone, whatever the snapshots from before still say */
  mourned: 1500,
  most: 64,
} as const;

/**
 * What a guest's screen shows of the host's game at one moment.
 */
export interface TMirrored {
  readonly players: readonly TPlayerLook[];
  /** The cars on the go */
  readonly cars: readonly TRideLook[];
  readonly bodies: readonly TBodyLook[];
  /** How fast the world goes */
  readonly speed: number;
  readonly alive: number;
}

/**
 * Something with a place and a way it faces.
 */
interface TPlaced {
  readonly at: TVec;
  readonly facing: number;
}

/**
 * A snapshot as its pieces come.
 */
interface TGathered {
  readonly time: number;
  readonly pieces: Set<number>;
  count: number;
  head: TNullable<NonNullable<TSnapshotPiece["head"]>>;
  readonly bodies: Map<number, TBodyLook>;
}

/**
 * Turns from one angle toward another, the short way round.
 *
 * @param from One
 * @param to The other
 * @param share How far along
 * @returns The angle
 */
function turned(from: number, to: number, share: number): number {
  const gap = to - from;

  return from + (gap - Math.round(gap / (Math.PI * 2)) * Math.PI * 2) * share;
}

/**
 * Puts together what's on a guest's screen from the snapshots that came: what was between two of them, wherever
 * the moment to show falls between them.
 */
export class Mirror {
  #gathered: TGathered[] = [];
  readonly #fallen = new Map<number, number>();

  /**
   * Takes in a piece as it comes.
   *
   * @param piece The piece
   */
  add(piece: TSnapshotPiece): void {
    const { time, index, count, head, bodies } = piece;
    let into = this.#gathered.find(other => other.time === time);

    if (!into) {
      into = { time, pieces: new Set(), count, head: null, bodies: new Map() };
      // With the page out of sight nothing is shown, and none of it is needed once it's back.
      this.#gathered = [...this.#gathered, into].sort((a, b) => a.time - b.time).slice(-RULES.most);
    }

    into.pieces.add(index);
    into.head ??= head;
    bodies.forEach(body => into.bodies.set(body.id, body));
  }

  /**
   * The time of the newest snapshot had.
   *
   * @returns The host's time, or 0 before any came
   */
  get newest(): number {
    return this.#gathered.at(-1)?.time ?? 0;
  }

  /**
   * Has a zombie gone for good, as word came that it fell before the snapshots without it do.
   *
   * @param id Which
   */
  fell(id: number): void {
    this.#fallen.set(id, this.newest);
  }

  /**
   * Puts together what's to be seen at one moment.
   *
   * @param time The moment, in the host's time
   * @returns It, or `null` before anything came
   */
  at(time: number): TNullable<TMirrored> {
    // One before the moment is all that's kept, to go on from.
    const passed = this.#gathered.findLastIndex(({ time: then, head }) => then <= time && head !== null);

    this.#gathered = this.#gathered.filter(({ time: then }, index) => index >= passed && this.newest - then < RULES.memory);
    this.#fallen.forEach((then, id) => {
      if (this.newest - then > RULES.mourned) {
        this.#fallen.delete(id);
      }
    });

    const [first, ...later] = this.#gathered;
    const next = later.find(({ head }) => head !== null);

    if (!first?.head) {
      return null;
    }

    const { speed, alive } = first.head;
    const span = next ? next.time - first.time : 1;
    const share = next ? Math.min(1, Math.max(0, (time - first.time) / span)) : 0;
    const players = next?.head ? this.#players(first.head.players, next.head.players, share, span) : first.head.players;
    const cars = next?.head ? this.#cars(first.head.cars, next.head.cars, share, span) : first.head.cars;

    return { players, cars, speed, alive, bodies: this.#bodies(first, next, later, share, span).filter(({ id }) => !this.#fallen.has(id)) };
  }

  /**
   * Works out the players between two snapshots.
   *
   * @param before As they were
   * @param after As they're about to be
   * @param share How far along between the two
   * @param span The time between them
   * @returns The players
   */
  #players(before: readonly TPlayerLook[], after: readonly TPlayerLook[], share: number, span: number): TPlayerLook[] {
    return before.map((player) => {
      const then = after.find(({ seat }) => seat === player.seat);

      if (!then) {
        return player;
      }

      const pets = player.pets.map((pet) => {
        const later = then.pets.find(({ slot }) => slot === pet.slot);

        return later ? { ...pet, ...this.#moved(pet, later, share, span) } : pet;
      });

      return { ...player, ...this.#moved(player, then, share, span), pets };
    });
  }

  /**
   * Works out the cars on the go between two snapshots. One the later leaves out has come to rest by then, and one the
   * earlier does has only just set off.
   *
   * @param before As they were
   * @param after As they're about to be
   * @param share How far along between the two
   * @param span The time between them
   * @returns The cars
   */
  #cars(before: readonly TRideLook[], after: readonly TRideLook[], share: number, span: number): TRideLook[] {
    return before.map((car) => {
      const { motion } = car;
      const then = after.find(({ id }) => id === car.id)?.motion;

      if (!then) {
        return car;
      }

      const { at, facing } = this.#moved({ at: motion.at, facing: motion.heading }, { at: then.at, facing: then.heading }, share, span);

      return { ...car, motion: { ...motion, at, heading: facing, velocity: between(motion.velocity, then.velocity, share), spin: motion.spin + (then.spin - motion.spin) * share } };
    });
  }

  /**
   * Works out where something is on its way from one spot to another.
   *
   * @param before Where it was, and the way it faced
   * @param after Where it will be
   * @param share How far along
   * @param span The time it takes
   * @returns Where it is, and the way it faces
   */
  #moved(before: TPlaced, after: TPlaced, share: number, span: number): TPlaced {
    const jumped = distance(before.at, after.at) > (RULES.fastest * span) / 1000;

    return { at: jumped ? before.at : between(before.at, after.at, share), facing: turned(before.facing, after.facing, share) };
  }

  /**
   * Works out the zombies between two snapshots. One the later leaves out is gone by then, unless a piece of it
   * was lost: then it goes on to where the next puts it, or stays a moment.
   *
   * @param first The snapshot before
   * @param next The one after, if it's come
   * @param later All after the first
   * @param share How far along between the two
   * @param span The time between them
   * @returns The zombies
   */
  #bodies(first: TGathered, next: TGathered | undefined, later: readonly TGathered[], share: number, span: number): TBodyLook[] {
    const shown = [...first.bodies.values()].map((body) => {
      const then = next?.bodies.get(body.id);

      if (then) {
        const { winds, hop, dug } = body;
        const left = winds && then.winds ? winds.left + (then.winds.left - winds.left) * share : winds?.left ?? 0;
        // One that's back in the ground starts over somewhere else, rather than sinking away where it was.
        const climbed = Math.max(0, then.dug - dug);

        return { ...body, ...this.#moved(body, then, share, span), hop: hop + (then.hop - hop) * share, dug: dug + climbed * share, winds: winds && { ...winds, left } };
      }

      const whole = !next || next.pieces.size >= next.count;
      const found = whole ? undefined : later.find(({ bodies }) => bodies.has(body.id));
      const at = found?.bodies.get(body.id);

      return found && at ? { ...body, ...this.#moved(body, at, (share * span) / (found.time - first.time), found.time - first.time) } : body;
    });

    // One that was in a lost piece of the snapshot before is there in the one after.
    if (next && first.pieces.size < first.count) {
      shown.push(...[...next.bodies.values()].filter(({ id }) => !first.bodies.has(id)));
    }

    return shown;
  }
}
