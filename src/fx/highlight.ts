import type { TNullable } from "@eoussama/core";
import type { Actor, Material, Scene } from "excalibur";

import { Color } from "excalibur";

import { fadeToward } from "../core/see-through";
import { setTone, shaderMaterial } from "./materials";



/**
 * The outline's colors: gold when the thing can be used, red when something stops it, such as
 * not having the points.
 */
const READY = Color.fromHex("#ffd24a");
const BLOCKED = Color.fromHex("#e2604f");

/**
 * How long the outline takes to fade in when something comes into reach, and out when it leaves,
 * in seconds.
 */
const FADE = { in: 0.18, out: 0.25 } as const;

/**
 * How many outlines are made before play: one fading in while another fades out.
 */
const OUTLINES_STOCKED = 2;

/**
 * Something outlined, fading in or out.
 */
interface TLit {
  readonly target: Actor;
  readonly material: Material;
  strength: number;
}

/**
 * Outlines whatever the player can use while it's in reach, fading in as it comes into reach and
 * out as it leaves, so the old outline can fade while the next one appears. Each lit thing has a
 * material of its own, reused once its outline is gone. Without WebGL there's no outline; the
 * prompt still shows.
 */
export class Highlight {
  readonly #scene: Scene;
  readonly #spare: Material[] = [];
  #lit: TLit[] = [];

  /**
   * Readies the outline.
   *
   * @param scene The scene, whose engine draws it
   */
  constructor(scene: Scene) {
    this.#scene = scene;

    // Made before play, each compiling its shader then, rather than as the player walks up to
    // something.
    for (let count = 0; count < OUTLINES_STOCKED; count++) {
      const material = this.#outline();

      if (material) {
        this.#spare.push(material);
      }
    }
  }

  /**
   * Outlines a thing, or nothing, fading outlines in and out.
   *
   * @param target What's in reach, or `null`
   * @param usable Whether it can be used now
   * @param seconds The frame time
   */
  show(target: TNullable<Actor>, usable: boolean, seconds: number): void {
    if (target && !this.#lit.some(lit => lit.target === target)) {
      this.#light(target);
    }

    this.#lit = this.#lit.filter((lit) => {
      const shown = lit.target === target;

      lit.strength = fadeToward(lit.strength, shown ? 1 : 0, seconds / (shown ? FADE.in : FADE.out));
      lit.material.uniforms.u_strength = lit.strength;

      if (shown) {
        setTone(lit.material, usable ? READY : BLOCKED);
      }

      if (shown || lit.strength > 0) {
        return true;
      }

      // Faded out: the thing goes back to its own look.
      if (lit.target.graphics.material === lit.material) {
        lit.target.graphics.material = null;
      }

      this.#spare.push(lit.material);

      return false;
    });
  }

  /**
   * Makes an outline material.
   *
   * @returns The material, or `null` without WebGL
   */
  #outline(): TNullable<Material> {
    return shaderMaterial(this.#scene, "outline", { u_tone: READY, u_strength: 0, u_tint: Color.White });
  }

  /**
   * Starts outlining a thing, from nothing.
   *
   * @param target The thing
   */
  #light(target: Actor): void {
    const material = this.#spare.pop() ?? this.#outline();

    if (material) {
      material.uniforms.u_strength = 0;
      // A material draws the sprite without its tint, so the outline applies it.
      material.uniforms.u_tint = target.graphics.current?.tint ?? Color.White;
      target.graphics.material = material;
      this.#lit.push({ target, material, strength: 0 });
    }
  }
}
