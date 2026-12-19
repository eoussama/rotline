import type { Engine, ExcaliburGraphicsContext, Material, Scene } from "excalibur";
import type { TVec } from "../core/vec";

import { Actor, Color, ExcaliburGraphicsContextWebGL, Rectangle } from "excalibur";

import { ActorPool } from "../systems/actor-pool";
import { stamp } from "./draw-layer";
import { fxTextures } from "./textures";



/**
 * The size of the square a shockwave's shader draws in, before scaling to the blast.
 */
const RING_SIZE = 128;

/**
 * Shockwaves draw over everyone, under the fire and smoke.
 */
const RING_DEPTH = 8.75;

/**
 * A ring of pressure rushing out from a blast's center, thinning as it goes, with a faint haze
 * inside. Drawn by a shader over a square: `u_progress` runs from 0 to 1 over its life.
 */
const SHOCKWAVE_SHADER = `#version 300 es
precision mediump float;

in vec2 v_uv;
uniform float u_opacity;
uniform float u_progress;
uniform vec4 u_tone;
out vec4 fragColor;

void main() {
  vec2 point = v_uv * 2.0 - 1.0;
  float distance = length(point);
  float radius = mix(0.15, 1.0, sqrt(u_progress));
  float width = mix(0.22, 0.05, u_progress);
  float ring = smoothstep(width, 0.0, abs(distance - radius));
  float haze = smoothstep(radius, 0.0, distance) * 0.3;
  float alpha = (ring + haze) * (1.0 - u_progress) * u_opacity;

  fragColor = vec4(u_tone.rgb * alpha, alpha);
}
`;

/**
 * One shockwave, with its own shader instance so each runs at its own pace.
 */
class Shockwave extends Actor {
  readonly material: Material;
  life = 0;
  duration = 1;

  /**
   * Creates a shockwave.
   *
   * @param material Its shader
   */
  constructor(material: Material) {
    super({ z: RING_DEPTH });
    this.material = material;
    this.graphics.use(new Rectangle({ width: RING_SIZE, height: RING_SIZE, color: Color.White }));
    this.graphics.material = material;
  }
}

/**
 * A short burst of light, such as under an explosion.
 */
interface TLight {
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly tint: Color;
  readonly duration: number;
  life: number;
}

/**
 * The visible parts of blasts besides particles: shockwave rings and flashes of light.
 */
export class Blasts {
  readonly #rings: ActorPool<Shockwave> | null;
  readonly #lights: TLight[] = [];

  /**
   * Creates the blasts.
   *
   * @param engine The engine, whose graphics context builds the shaders
   * @param scene The scene rings are added to
   */
  constructor(engine: Engine, scene: Scene) {
    const context = engine.graphicsContext;

    this.#rings = context instanceof ExcaliburGraphicsContextWebGL
      ? new ActorPool<Shockwave>(scene, () => new Shockwave(context.createMaterial({ name: "shockwave", fragmentSource: SHOCKWAVE_SHADER, uniforms: { u_progress: 0, u_tone: Color.White } })))
      : null;
  }

  /**
   * Sends a shockwave out from a point.
   *
   * @param position Its center
   * @param radius How far it reaches
   * @param tone Its color
   * @param seconds How long it takes
   */
  ring(position: TVec, radius: number, tone: Color, seconds = 0.45): void {
    const ring = this.#rings?.acquire();

    if (!ring) {
      return;
    }

    ring.pos.setTo(position.x, position.y);
    ring.scale.setTo((radius * 2) / RING_SIZE, (radius * 2) / RING_SIZE);
    ring.life = 0;
    ring.duration = seconds;
    ring.material.uniforms.u_tone = tone;
    ring.material.uniforms.u_progress = 0;
  }

  /**
   * Flashes light on the ground.
   *
   * @param position Its center
   * @param size Its radius
   * @param tint Its color
   * @param seconds How long it lasts
   */
  light(position: TVec, size: number, tint: Color, seconds = 0.25): void {
    this.#lights.push({ x: position.x, y: position.y, size, tint, duration: seconds, life: seconds });
  }

  /**
   * Ages rings and lights.
   *
   * @param seconds The frame time
   */
  update(seconds: number): void {
    this.#rings?.sweep((ring) => {
      ring.life += seconds;
      ring.material.uniforms.u_progress = Math.min(1, ring.life / ring.duration);

      return ring.life < ring.duration;
    });

    let kept = 0;

    for (const light of this.#lights) {
      light.life -= seconds;

      if (light.life > 0) {
        this.#lights[kept++] = light;
      }
    }

    this.#lights.length = kept;
  }

  /**
   * Draws the lights.
   *
   * @param context The graphics context
   */
  drawLights(context: ExcaliburGraphicsContext): void {
    const glow = fxTextures().glow;

    for (const light of this.#lights) {
      const share = light.life / light.duration;

      stamp(context, glow, { x: light.x, y: light.y, rotation: 0, scale: (light.size * 2) / glow.width, opacity: share * 0.8, tint: light.tint });
    }
  }

  /**
   * Clears every ring and light.
   */
  reset(): void {
    this.#rings?.reset();
    this.#lights.length = 0;
  }
}
