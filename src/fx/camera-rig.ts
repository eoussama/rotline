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
        const focus = rig.#ease(elapsed / 1000);
        const lift = isUpright(camera.viewport) ? camera.viewport.height * SETTINGS.camera.uprightLift : 0;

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
   * Jumps the camera straight to what it follows, such as at the start of a run.
   */
  snap(): void {
    this.#focus = null;
    this.#velocity = ZERO;
  }

  /**
   * Eases the focus toward the target.
   *
   * @param seconds The frame time
   * @returns The new focus
   */
  #ease(seconds: number): TVec {
    if (!this.#focus) {
      this.#focus = this.#target;

      return this.#focus;
    }

    const eased = smoothDampVec(this.#focus, this.#target, this.#velocity, SETTINGS.camera.smoothTime, seconds);

    this.#focus = eased.value;
    this.#velocity = eased.velocity;

    return this.#focus;
  }
}
