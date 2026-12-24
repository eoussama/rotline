import type { TPose } from "../../art/skin";
import type { TVec } from "../../core/vec";
import type { TPetLook } from "../../systems/looks";

import { distance } from "../../core/vec";
import { Character } from "./character";



/**
 * Seconds a follower takes to fade in where it turns up.
 */
const FADE_IN = 0.35;

/**
 * An animal that comes along with the player. Its behavior lives in the companion system; the actor
 * only holds its state and draws it.
 */
export class Follower extends Character {
  /** Seconds of its bite left to play */
  #biting = 0;

  /**
   * Puts it somewhere, fading in.
   *
   * @param at Where
   */
  appear(at: TVec): void {
    this.pos.setTo(at.x, at.y);
    this.graphics.opacity = 0;
    this.#biting = 0;
  }

  /**
   * Turns it to what it bites, and plays the bite.
   *
   * @param at What it bites
   * @param seconds How long the bite plays
   */
  bite(at: TVec, seconds: number): void {
    this.face({ x: at.x - this.pos.x, y: at.y - this.pos.y });
    this.#biting = seconds;
  }

  /**
   * What it looks like, for another device to show.
   *
   * @returns It
   */
  get seen(): TPetLook {
    return { at: { x: this.pos.x, y: this.pos.y }, facing: Math.atan2(this.facing.y, this.facing.x), pose: this.pose };
  }

  /**
   * Shows it as whoever runs the game last told of it.
   *
   * @param look What it looks like
   * @param seconds The frame time
   */
  mimic(look: TPetLook, seconds: number): void {
    const { at, facing, pose } = look;

    this.graphics.opacity = Math.min(1, this.graphics.opacity + seconds / FADE_IN);
    this.pose = pose;
    this.face({ x: Math.cos(facing), y: Math.sin(facing) });
    this.pos.setTo(at.x, at.y);
  }

  /**
   * Moves it for one frame.
   *
   * @param to Where it goes
   * @param pose How it moves
   * @param seconds The frame time
   */
  step(to: TVec, pose: TPose, seconds: number): void {
    this.#biting = Math.max(0, this.#biting - seconds);
    this.graphics.opacity = Math.min(1, this.graphics.opacity + seconds / FADE_IN);
    this.pose = this.#biting > 0 ? "attack" : pose;

    // It keeps facing what it bites, and a nudge along a wall doesn't turn it.
    if (this.#biting === 0 && distance(this.pos, to) > 0.2) {
      this.face({ x: to.x - this.pos.x, y: to.y - this.pos.y });
    }

    this.pos.setTo(to.x, to.y);
  }
}
