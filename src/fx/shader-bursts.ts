import type { Material, Scene, UniformDictionary } from "excalibur";
import type { TVec } from "../core/vec";
import type { TShader } from "./materials";

import { invariant, isDefined } from "@eoussama/core";
import { Actor, ExcaliburGraphicsContextWebGL } from "excalibur";

import { ActorPool } from "../systems/actor-pool";
import { shaderMaterial, useShader } from "./materials";



/**
 * The size of the square a burst's shader draws in, before scaling to its radius.
 */
const SIZE = 128;

/**
 * How many bursts are made before play, each compiling its shader then, rather than mid-fight.
 */
const BURSTS_STOCKED = 4;

/**
 * One burst, with its own material so each runs at its own pace.
 */
class Burst extends Actor {
  readonly material: Material;
  life = 0;
  duration = 1;

  /**
   * Creates a burst.
   *
   * @param scene The scene, whose engine builds its shader
   * @param shader Which shader it draws
   * @param depth How high it draws
   */
  constructor(scene: Scene, shader: TShader, depth: number) {
    super({ z: depth });

    const material = shaderMaterial(scene, shader, { u_progress: 0 });

    invariant(isDefined(material), "Shader bursts need WebGL");
    this.material = material;
    useShader(this, material, SIZE, SIZE);
  }
}

/**
 * Short-lived shader effects drawn over a square around a point, such as shockwaves and melee
 * swings. Each plays once: its shader's `u_progress` runs from 0 to 1, then it's put away.
 * Without WebGL there are none.
 */
export class ShaderBursts {
  readonly #pool: ActorPool<Burst> | null;

  /**
   * Creates the bursts.
   *
   * @param scene The scene they're added to
   * @param shader Which shader they draw
   * @param depth How high they draw
   */
  constructor(scene: Scene, shader: TShader, depth: number) {
    this.#pool = scene.engine.graphicsContext instanceof ExcaliburGraphicsContextWebGL
      ? new ActorPool<Burst>(scene, () => new Burst(scene, shader, depth)).stock(BURSTS_STOCKED)
      : null;
  }

  /**
   * Plays a burst.
   *
   * @param position Its center
   * @param radius How far it reaches from the center
   * @param rotation Which way it faces, in radians
   * @param seconds How long it lasts
   * @param uniforms Its look, such as its tone
   */
  play(position: TVec, radius: number, rotation: number, seconds: number, uniforms: UniformDictionary): void {
    const burst = this.#pool?.acquire();

    if (!burst) {
      return;
    }

    burst.pos.setTo(position.x, position.y);
    burst.rotation = rotation;
    burst.scale.setTo((radius * 2) / SIZE, (radius * 2) / SIZE);
    burst.life = 0;
    burst.duration = seconds;
    Object.assign(burst.material.uniforms, uniforms, { u_progress: 0 });
  }

  /**
   * Ages the bursts, putting away those that are done.
   *
   * @param seconds The frame time
   */
  update(seconds: number): void {
    this.#pool?.sweep((burst) => {
      burst.life += seconds;
      burst.material.uniforms.u_progress = Math.min(1, burst.life / burst.duration);

      return burst.life < burst.duration;
    });
  }

  /**
   * Puts every burst away.
   */
  reset(): void {
    this.#pool?.reset();
  }
}
