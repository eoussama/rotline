import type { TNullable } from "@eoussama/core";
import type { Actor, Material, Scene } from "excalibur";

import { Color } from "excalibur";

import { setTone, shaderMaterial } from "./materials";



/**
 * The outline's colors: gold when the thing can be used, gray when something stops it, such as
 * not having the points.
 */
const READY = Color.fromHex("#ffd24a");
const BLOCKED = Color.fromHex("#9a948c");

/**
 * Outlines whatever the player can use while it's in reach: one material, moved from thing to
 * thing. Without WebGL there's no outline; the prompt still shows.
 */
export class Highlight {
  readonly #material: TNullable<Material>;
  #target: TNullable<Actor> = null;

  /**
   * Builds the outline.
   *
   * @param scene The scene, whose engine draws it
   */
  constructor(scene: Scene) {
    this.#material = shaderMaterial(scene, "outline", { u_tone: READY });
  }

  /**
   * Outlines a thing, or nothing.
   *
   * @param target What's in reach, or `null`
   * @param usable Whether it can be used now
   */
  show(target: TNullable<Actor>, usable: boolean): void {
    if (target !== this.#target) {
      if (this.#target) {
        this.#target.graphics.material = null;
      }

      this.#target = target;

      if (target && this.#material) {
        target.graphics.material = this.#material;
      }
    }

    setTone(this.#material, usable ? READY : BLOCKED);
  }
}
