import type { TNullable } from "@eoussama/core";
import type { Actor, Material, Scene } from "excalibur";
import type { TVec } from "../core/vec";

import { vec } from "excalibur";

import { shaderMaterial } from "./materials";



/**
 * How far apart the colors pull at the start of a dash, in the graphic's own pixels. The material
 * leaves a little more room than this around the graphic.
 */
const SPLIT = 10;

/**
 * The dash's look on the character: its colors split apart along the way it goes, settling back
 * together as the dash runs out.
 */
export class ChromaSplit {
  readonly #material: TNullable<Material>;

  /**
   * Creates the effect.
   *
   * @param scene The scene, whose engine draws it
   */
  constructor(scene: Scene) {
    this.#material = shaderMaterial(scene, "chroma", { u_split: vec(0, 0) });
  }

  /**
   * Splits an actor's colors while a dash runs, and puts them back once it's over.
   *
   * @param actor The character
   * @param left How much of the dash is left, from 1 to 0
   * @param direction The way it goes, a unit vector
   */
  show(actor: Actor, left: number, direction: TVec): void {
    const material = this.#material;

    if (!material) {
      return;
    }

    if (left <= 0) {
      if (actor.graphics.material === material) {
        actor.graphics.material = null;
      }

      return;
    }

    // Eased, so it holds wide through the burst and snaps back at the end.
    const reach = SPLIT * Math.sqrt(left);

    material.uniforms.u_split = vec(direction.x * reach, direction.y * reach);
    actor.graphics.material = material;
  }
}
