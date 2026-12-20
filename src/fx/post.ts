import type { Engine } from "excalibur";

import { BloomEffect, ExcaliburGraphicsContextWebGL, glsl, ShaderPass, ShaderPipelinePostProcessor } from "excalibur";

import { decayTrauma, hurtFlash, woundedness } from "../core/feel";
import { SETTINGS } from "../settings";



/**
 * The look over the whole game: a grade that ties the baked art and effects together (a little
 * less color, a little more contrast, cool shadows and warm highlights), a vignette that frames
 * the middle, wounds (a red flash at the edges on each hit, and with low health the world draining
 * of color under a slow red heartbeat), and a white flash on a blast.
 */
const GRADE = glsl`#pragma excalibur premultiply(off)
in vec2 v_uv;
uniform sampler2D u_image;
uniform vec2 u_resolution;
uniform float u_hurt;
uniform float u_flash;
uniform float u_wounded;
uniform float u_clock;
out vec4 fragColor;

void main() {
  vec4 color = texture(u_image, v_uv);
  vec3 tone = color.rgb;
  float luma = dot(tone, vec3(0.2126, 0.7152, 0.0722));

  tone = mix(vec3(luma), tone, 0.9 - 0.65 * u_wounded);
  tone = (tone - 0.5) * 1.07 + 0.5;
  tone *= mix(vec3(0.93, 1.0, 0.97), vec3(1.04, 1.0, 0.95), smoothstep(0.1, 0.9, luma));

  vec2 point = (v_uv - 0.5) * vec2(u_resolution.x / u_resolution.y, 1.0);
  float distance = length(point);

  tone *= 1.0 - 0.42 * smoothstep(0.42, 1.05, distance);

  // Two quick beats, then a rest, about once a second.
  float beat = fract(u_clock * 1.1);
  float heart = exp(-beat * 16.0) + 0.6 * exp(-max(beat - 0.18, 0.0) * 16.0) * step(0.18, beat);
  float red = clamp(u_hurt + u_wounded * (0.25 + 0.35 * heart), 0.0, 1.0) * smoothstep(0.28, 0.95, distance);

  tone = mix(tone, vec3(0.5, 0.02, 0.02), red * 0.65);
  tone = mix(tone, vec3(1.0, 0.96, 0.88), u_flash);
  fragColor = vec4(clamp(tone, 0.0, 1.0), color.a);
}`;

/**
 * The full-screen passes, once WebGL is there to run them.
 */
interface TChain {
  readonly context: ExcaliburGraphicsContextWebGL;
  readonly bloom: ShaderPipelinePostProcessor;
  readonly grade: ShaderPipelinePostProcessor;
  readonly gradePass: ShaderPass;
}

/**
 * Post-processing over the game's canvas: bloom on bright light (with High effects), then the
 * grade, vignette and wounds. The HUD and menus are page elements, so they stay crisp. Without
 * WebGL there's none.
 */
export class PostFx {
  readonly #chain: TChain | null;
  #bloomOn = false;
  #hurt = 0;
  /** How bright the white flash of a blast is, fading fast */
  #flash = 0;
  #clock = 0;

  /**
   * Builds the passes and puts the grade over the screen.
   *
   * @param engine The engine, whose graphics context runs them
   */
  constructor(engine: Engine) {
    const context = engine.graphicsContext;

    if (!(context instanceof ExcaliburGraphicsContextWebGL)) {
      this.#chain = null;

      return;
    }

    const gradePass = new ShaderPass({ graphicsContext: context, name: "grade", fragmentSource: GRADE, uniforms: { u_hurt: 0, u_flash: 0, u_wounded: 0, u_clock: 0 } });

    this.#chain = {
      context,
      bloom: new ShaderPipelinePostProcessor({ name: "bloom", passes: new BloomEffect({ graphicsContext: context, ...SETTINGS.post.bloom }) }),
      grade: new ShaderPipelinePostProcessor({ name: "grade", passes: [gradePass] }),
      gradePass,
    };
    this.#attach();
  }

  /**
   * Turns bloom on or off, such as with the High effects setting.
   *
   * @param on Whether bright light glows
   */
  useBloom(on: boolean): void {
    if (this.#bloomOn !== on) {
      this.#bloomOn = on;
      this.#attach();
    }
  }

  /**
   * The player was wounded: the screen's edges flash red.
   *
   * @param damage The damage
   */
  hurt(damage: number): void {
    const { base, perPoint } = SETTINGS.post.hurt;

    this.#hurt = hurtFlash(this.#hurt, damage, base, perPoint);
  }

  /**
   * A blast lit up the screen: a white flash, as bright as the brightest still fading.
   *
   * @param amount How bright, from 0 to 1
   */
  flash(amount: number): void {
    this.#flash = Math.max(this.#flash, amount);
  }

  /**
   * Fades the flash and shows how badly the player is hurt.
   *
   * @param seconds The real time passed
   * @param health The share of health the player has left, from 0 to 1
   */
  update(seconds: number, health: number): void {
    const { hurt, wounded } = SETTINGS.post;

    this.#hurt = decayTrauma(this.#hurt, seconds, hurt.fade);
    this.#flash = decayTrauma(this.#flash, seconds, SETTINGS.post.flash.fade);
    // Kept small, so the shader's float stays precise.
    this.#clock = (this.#clock + seconds) % 1000;

    const uniforms = this.#chain?.gradePass.uniforms;

    if (uniforms) {
      uniforms.u_hurt = this.#hurt;
      uniforms.u_flash = this.#flash;
      uniforms.u_wounded = woundedness(health, wounded.from, wounded.to);
      uniforms.u_clock = this.#clock;
    }
  }

  /**
   * Clears the flash, for a fresh run.
   */
  reset(): void {
    this.#hurt = 0;
    this.#flash = 0;
  }

  /**
   * Puts the passes over the screen in order: bloom first, so the grade and vignette fall over
   * its glow too.
   */
  #attach(): void {
    if (!this.#chain) {
      return;
    }

    const { context, bloom, grade } = this.#chain;

    context.removePostProcessor(bloom);
    context.removePostProcessor(grade);

    if (this.#bloomOn) {
      context.addPostProcessor(bloom);
    }

    context.addPostProcessor(grade);
  }
}
