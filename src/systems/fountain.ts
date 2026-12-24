import type { TNullable } from "@eoussama/core";
import type { Material, Scene } from "excalibur";
import type { TPool } from "../core/hazards";

import { Actor, Color, Rectangle, vec } from "excalibur";

import { depthAt } from "../art/depth";
import { pressure } from "../core/hazards";
import { FOUNTAIN_FOOT } from "../fx/ground-shaders";
import { shaderMaterial, useShader } from "../fx/materials";
import { SETTINGS } from "../settings";



/**
 * How large the water is drawn, in world units; in how many widths, a unit apart, which has each fountain
 * fall its own way; and how far below it things may stand that its nearest drops still fall over.
 */
const SIZE = { width: 176, height: 172, sizes: 7, over: 96 } as const;

/**
 * How it's drawn without WebGL: a plain jet.
 */
const PLAIN = new Rectangle({ width: 10, height: 90, color: Color.fromHex("#8fb0bd") });

/**
 * The water shooting out of a burst hydrant: a jet that rises as it breaks, falls all round, and sinks
 * back as the main runs dry.
 */
export class Fountain extends Actor {
  /** Its own shader, since each fountain shoots as hard as its own main has it; `null` without WebGL */
  readonly #material: TNullable<Material>;
  /** The drops that fall before the jet */
  readonly #spray: TNullable<Material>;
  readonly #falling = new Actor({ anchor: vec(0.5, 1) });
  /** Where the water it shows lies */
  #shown: TNullable<TPool["position"]> = null;

  /**
   * Creates a fountain.
   *
   * @param scene The scene, whose engine draws its shader
   */
  constructor(scene: Scene) {
    super({ anchor: vec(0.5, 1) });
    this.#material = shaderMaterial(scene, "fountain", { u_power: 0 });
    this.#spray = shaderMaterial(scene, "spray", { u_power: 0 });
    this.addChild(this.#falling);
  }

  /**
   * Shows the fountain over the water it leaves on the ground.
   *
   * @param pool The water
   */
  show(pool: TPool): void {
    const { x, y } = pool.position;
    const power = pressure(pool, SETTINGS.pools.water);

    if (this.#shown !== pool.position) {
      this.#shown = pool.position;
      this.pos.setTo(x, y + (this.#material ? FOUNTAIN_FOOT : 0));
      // Whoever stands below it is in front of it.
      this.z = depthAt(y + 4);
      // What falls before it falls on whoever is there too, and over a wall beside it; a child's depth adds
      // to its parent's.
      this.#falling.z = depthAt(y + SIZE.over) - this.z;

      if (this.#material && this.#spray) {
        const width = SIZE.width + (Math.abs(Math.round(x * 3 + y * 5)) % SIZE.sizes);

        useShader(this, this.#material, width, SIZE.height);
        useShader(this.#falling, this.#spray, width, SIZE.height);
      }
      else {
        this.graphics.use(PLAIN);
      }
    }

    if (this.#material && this.#spray) {
      this.#material.uniforms.u_power = power;
      this.#spray.uniforms.u_power = power;
    }
    else {
      this.scale.setTo(1, power);
    }
  }
}
