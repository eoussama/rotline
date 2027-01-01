import type { TNullable } from "@eoussama/core";
import type { CameraStrategy } from "excalibur";
import type { TVec } from "../core/vec";

import { vec } from "excalibur";

import { smoothDampVec } from "../core/feel";
import { add, clampLength, scale, ZERO } from "../core/vec";
import { isUpright } from "../core/view";
import { SETTINGS } from "../settings";



/**
 * Follows the player with a little lag, like a camera on a spring, looking a little ahead the
 * way they aim so more of what they shoot at is in view.
 */
export class CameraRig {
  /** Where the camera looks, once it has started following */
  #focus: TNullable<TVec> = null;
  #velocity: TVec = ZERO;
  #target: TVec = ZERO;
  /** Whether it's taken about by hand, and follows no one */
  #roams = false;

  /**
   * A camera strategy that eases the camera toward the target. It goes first, before shake and
   * the map's bounds, and keeps its own focus so their offsets never feed back into it. On an
   * upright screen it looks lower, so the player stands higher, clear of the thumbs.
   *
   * @returns The strategy
   */
  get follow(): CameraStrategy<CameraRig> {
    return {
      target: this,
      action: (rig, camera, _engine, elapsed) => {
        const focus = rig.#ease(elapsed / 1000, SETTINGS.camera.smoothTime);
        const lift = !rig.#roams && isUpright(camera.viewport) ? camera.viewport.height * SETTINGS.camera.uprightLift : 0;

        return vec(focus.x, focus.y + lift);
      },
    };
  }

  /**
   * Sets what the camera follows this frame.
   *
   * @param position Where the player stands
   * @param aim The way they aim, at most length 1
   */
  track(position: TVec, aim: TVec): void {
    this.#target = add(position, scale(clampLength(aim, 1), SETTINGS.camera.aimLead));
  }

  /**
   * Sets what the camera follows this frame, and how far past it to look.
   *
   * @param position Where it is
   * @param ahead How far past it, and which way
   */
  lead(position: TVec, ahead: TVec): void {
    this.#target = add(position, ahead);
  }

  /**
   * Lets go of what the camera follows, to be taken about by hand from where it is.
   *
   * @param from The middle of what it shows
   */
  roam(from: TVec): void {
    this.#roams = true;
    this.#focus = { x: from.x, y: from.y };
    this.#target = this.#focus;
    this.#velocity = ZERO;
  }

  /**
   * Takes the camera some way by hand. It's moved here, as the world may be standing still, and everything in it.
   *
   * @param by How far
   * @param within Keeps where it goes in town
   * @param seconds The real time passed
   */
  pan(by: TVec, within: (at: TVec) => TVec, seconds: number): void {
    this.#target = within(add(this.#target, by));
    this.#ease(seconds, SETTINGS.camera.look.smoothTime);
  }

  /**
   * Jumps the camera straight to what it follows, such as at the start of a run.
   */
  snap(): void {
    this.#roams = false;
    this.#focus = null;
    this.#velocity = ZERO;
  }

  /**
   * Eases the focus toward the target.
   *
   * @param seconds The frame time
   * @param smoothTime Roughly how many seconds it takes to catch up
   * @returns The new focus
   */
  #ease(seconds: number, smoothTime: number): TVec {
    if (!this.#focus) {
      this.#focus = this.#target;

      return this.#focus;
    }

    const eased = smoothDampVec(this.#focus, this.#target, this.#velocity, smoothTime, seconds);

    this.#focus = eased.value;
    this.#velocity = eased.velocity;

    return this.#focus;
  }
}
