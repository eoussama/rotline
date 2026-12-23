import type { TNullable } from "@eoussama/core";
import type { Scene } from "excalibur";
import type { TDefenseLook } from "../art/defenses";
import type { TDefenseId } from "../content/defenses";
import type { TVec } from "../core/vec";

import { Actor, vec } from "excalibur";

import { aimedFrame, defenseFoot, drawDefense, LIT, LOOKS, muzzleOf } from "../art/defenses";
import { depthAt } from "../art/depth";
import { DEFENSES } from "../content/defenses";



/**
 * How those that lie one way along the ground look turned a quarter turn. The rest, alike all round
 * or aiming on their own, don't turn.
 */
const TURNED: Readonly<Partial<Record<TDefenseId, TDefenseLook>>> = { spikes: "spikesTurned", vent: "ventTurned" };

/**
 * The way a gun points until it has something to aim at: toward the player, down the screen.
 */
const AT_REST = Math.PI / 2;

/**
 * What a defense looks like right now: how worn, whether it's lit, and which way its top points or
 * how far its blades have spun, by frame.
 */
export interface TDefenseShown {
  readonly stage: number;
  readonly lit: boolean;
  readonly aim: number;
}

/**
 * Checks whether a defense can be turned a quarter turn.
 *
 * @param id Which
 * @returns Whether it can
 */
export function turns(id: TDefenseId): boolean {
  return TURNED[id] !== undefined;
}

/**
 * Finds how far forward a defense standing at a spot is drawn: flat ones on the ground under
 * everyone, the rest among them.
 *
 * @param id Which
 * @param at Where it stands
 * @returns Its depth
 */
export function standingDepth(id: TDefenseId, at: TVec): number {
  return DEFENSES[id].flat ? -0.3 : depthAt(at.y);
}

/**
 * What's drawn for one defense: its base, and what moves on top of it.
 */
export class DefenseView {
  readonly base: Actor = new Actor();
  readonly #top: TNullable<Actor>;
  readonly #looks: readonly [TDefenseLook, TNullable<TDefenseLook>];
  /** How it was drawn last */
  #shown: TNullable<TDefenseShown> = null;

  /**
   * Draws a defense in the scene.
   *
   * @param scene The scene
   * @param id Which
   * @param turned Whether it's turned a quarter turn
   * @param stage How worn it looks
   * @param opacity How opaque it's drawn
   */
  constructor(scene: Scene, id: TDefenseId, turned: boolean, stage: number, opacity = 1) {
    const [base, top] = LOOKS[id];

    this.#looks = [turned ? (TURNED[id] ?? base) : base, top];
    this.#top = top ? new Actor() : null;
    this.dress({ stage, lit: false, aim: this.aimFor(AT_REST) });
    this.base.graphics.opacity = opacity;
    scene.add(this.base);

    if (this.#top) {
      this.#top.graphics.opacity = opacity;
      scene.add(this.#top);
    }
  }

  /**
   * Shows it as it looks now.
   *
   * @param shown How it looks
   */
  dress(shown: TDefenseShown): void {
    const [base, top] = this.#looks;
    const last = this.#shown;

    if (last && last.stage === shown.stage && last.lit === shown.lit && last.aim === shown.aim) {
      return;
    }

    this.#shown = shown;
    drawDefense(this.base, shown.lit ? (LIT[base] ?? base) : base, shown.stage);

    if (this.#top && top) {
      drawDefense(this.#top, top, shown.stage, shown.aim);
    }
  }

  /**
   * Finds which of its top's frames points a way.
   *
   * @param angle The way, in radians
   * @returns The frame, or 0 for one with nothing on top
   */
  aimFor(angle: number): number {
    const [, top] = this.#looks;

    return top ? aimedFrame(top, angle) : 0;
  }

  /**
   * Finds where its shots leave from.
   *
   * @param at Where it stands
   * @param aim Which way its top points, by frame
   * @returns The point, or where it stands for one with no barrel
   */
  muzzle(at: TVec, aim: number): TVec {
    const [, top] = this.#looks;
    const tip = top ? muzzleOf(top, aim) : null;

    return tip ? { x: at.x + tip.x, y: at.y + tip.y } : at;
  }

  /**
   * Stands it at a spot.
   *
   * @param at Where
   * @param depth How far forward it's drawn
   */
  stand(at: TVec, depth: number): void {
    this.base.pos = vec(at.x, at.y);
    this.base.z = depth;

    if (this.#top) {
      this.#top.pos = vec(at.x, at.y);
      this.#top.z = depth + 0.001;
    }
  }

  /**
   * Holds it up over a pair of raised hands, resting on them.
   *
   * @param hands The top of the hands
   * @param sink How far it settles into them
   * @param depth How far forward it's drawn
   */
  raise(hands: TVec, sink: number, depth: number): void {
    this.stand({ x: hands.x, y: hands.y + sink - defenseFoot(this.#looks[0]) }, depth);
  }

  /**
   * Shows or hides it.
   *
   * @param shown Whether it shows
   */
  reveal(shown: boolean): void {
    this.base.graphics.isVisible = shown;

    if (this.#top) {
      this.#top.graphics.isVisible = shown;
    }
  }

  /**
   * Takes it out of the scene.
   */
  remove(): void {
    this.base.kill();
    this.#top?.kill();
  }
}
