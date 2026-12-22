import type { BoundingBox, Engine } from "excalibur";
import type { TVec } from "../core/vec";

import { BloomEffect, Color, ExcaliburGraphicsContextWebGL, glsl, ShaderPass, ShaderPipelinePostProcessor, Vector, Vector3, Vector4 } from "excalibur";

import { decayTrauma, hurtFlash, woundedness } from "../core/feel";
import { SETTINGS } from "../settings";



/**
 * How many shockwaves ripple over the screen at once; a new one past these replaces the oldest.
 */
const WAVES = 3;

/**
 * The look over the whole game: a grade that ties the baked art and effects together (a little
 * less color, a little more contrast, cool shadows and warm highlights), a vignette that frames
 * the middle, wounds (a red flash at the edges on each hit, and with low health the world draining
 * of color under a slow red heartbeat), and a white flash on a blast. Over that, the fight's heat
 * (richer color and hot, burning edges in the thick of it), slow motion's stark grade, shockwaves
 * bending the screen out from blasts, colors splitting at the edges on big hits, and black bars for
 * cinematic moments.
 */
const GRADE = glsl`#pragma excalibur premultiply(off)
in vec2 v_uv;
uniform sampler2D u_image;
uniform vec2 u_resolution;
uniform float u_hurt;
uniform float u_heal;
uniform float u_flash;
uniform float u_wounded;
uniform float u_clock;
uniform float u_heart;
uniform float u_second;
uniform float u_heat;
uniform float u_slow;
uniform vec3 u_mood;
uniform float u_moodAmount;
uniform float u_dark;
uniform vec2 u_light;
uniform vec2 u_lightSize;
uniform float u_aberration;
uniform float u_bars;
uniform float u_waveWidth;
uniform vec4 u_wave0;
uniform vec4 u_wave1;
uniform vec4 u_wave2;
out vec4 fragColor;

// Bends the screen around a shockwave's ring: pushed out ahead of it, pulled in behind.
vec2 ripple(vec2 uv, vec4 wave, vec2 shape) {
  if (wave.w <= 0.0) {
    return vec2(0.0);
  }

  vec2 away = (uv - wave.xy) * shape;
  float reach = length(away);
  float across = (reach - wave.z) / u_waveWidth;
  vec2 way = reach > 0.0001 ? away / reach : vec2(0.0);

  return way * across * exp(-across * across) * wave.w / shape;
}

void main() {
  // The screen's sides, its short one being 1, so distances across it are the same held either way.
  vec2 shape = u_resolution / min(u_resolution.x, u_resolution.y);
  vec2 uv = v_uv + ripple(v_uv, u_wave0, shape) + ripple(v_uv, u_wave1, shape) + ripple(v_uv, u_wave2, shape);
  vec4 color = texture(u_image, uv);

  // Colors split apart toward the edges, more the farther out.
  if (u_aberration > 0.0) {
    vec2 split = (uv - 0.5) * u_aberration;

    color.r = texture(u_image, uv + split).r;
    color.b = texture(u_image, uv - split).b;
  }

  vec3 tone = color.rgb;
  float luma = dot(tone, vec3(0.2126, 0.7152, 0.0722));

  tone = mix(vec3(luma), tone, 0.9 - 0.65 * u_wounded + 0.22 * u_heat - 0.5 * u_slow);
  tone = (tone - 0.5) * (1.07 + 0.08 * u_heat + 0.12 * u_slow) + 0.5;
  tone *= mix(vec3(0.93, 1.0, 0.97), vec3(1.04, 1.0, 0.95), smoothstep(0.1, 0.9, luma));

  vec2 point = (v_uv - 0.5) * shape;
  float distance = length(point);

  // A round's modifier tints the town its color.
  tone = mix(tone, tone * u_mood * 1.25, u_moodAmount);

  // With the lights out the town falls dark past the player's light.
  tone *= 1.0 - u_dark * smoothstep(u_lightSize.x, u_lightSize.y, length((v_uv - u_light) * shape));

  // Slow motion closes the frame in.
  tone *= 1.0 - (0.42 + 0.3 * u_slow) * smoothstep(0.42 - 0.12 * u_slow, 1.05, distance);

  // Two quick beats, then a rest.
  float beat = fract(u_clock * u_heart);
  float heart = exp(-beat * 16.0) + 0.6 * exp(-max(beat - u_second, 0.0) * 16.0) * step(u_second, beat);
  float red = clamp(u_hurt + u_wounded * (0.25 + 0.35 * heart), 0.0, 1.0) * smoothstep(0.28, 0.95, distance);

  tone = mix(tone, vec3(0.5, 0.02, 0.02), red * 0.65);
  // Healing glows green at the edges for a moment.
  tone = mix(tone, vec3(0.36, 0.95, 0.5), u_heal * 0.4 * smoothstep(0.3, 1.0, distance));

  // In the thick of the fight the edges burn, flickering.
  float hot = smoothstep(0.45, 0.95, u_heat) * smoothstep(0.5, 1.1, distance) * (0.85 + 0.15 * sin(u_clock * 7.0) * sin(u_clock * 2.3));

  tone = mix(tone, vec3(1.0, 0.42, 0.1), hot * 0.38);
  tone = mix(tone, vec3(1.0, 0.96, 0.88), u_flash);

  // Black bars over the top and bottom, once they slide in at all.
  tone *= 1.0 - step(min(v_uv.y, 1.0 - v_uv.y) * shape.y, u_bars) * step(0.0001, u_bars);
  fragColor = vec4(clamp(tone, 0.0, 1.0), color.a);
}`;

/**
 * A shockwave rippling out: where it began in the world, and how far along it is, from 0 to 1.
 */
interface TWave {
  readonly at: TVec;
  /** How hard it bends, from 0 to 1 */
  readonly strength: number;
  age: number;
}

/**
 * What the screen shows each frame, beyond what fades on its own.
 */
export interface TPostState {
  /** The share of health the player has left, from 0 to 1 */
  readonly health: number;
  /** How hot the fight runs, from 0 to 1 */
  readonly heat: number;
  /** How deep slow motion holds the world, from 0 to 1 */
  readonly slow: number;
  /** Whether the black bars of a cinematic moment show */
  readonly bars: boolean;
  /** What the camera sees, in world units, which shockwaves are placed by */
  readonly view: BoundingBox;
  /** The color a round's modifier tints the town, as CSS, and how strongly, or `null` for none */
  readonly mood: { readonly color: string; readonly amount: number } | null;
  /** How dark the town falls outside the player's light, from 0 to 1 */
  readonly dark: number;
  /** Where the player's light shines from, in the world */
  readonly light: TVec;
}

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
 * grade, vignette, wounds, heat, slow motion, shockwaves, split colors and bars. The HUD and menus
 * are page elements, so they stay crisp. Without WebGL there's none.
 */
export class PostFx {
  readonly #chain: TChain | null;
  #bloomOn = false;
  #hurt = 0;
  /** How strongly the edges glow green from healing, fading */
  #heal = 0;
  /** How bright the white flash of a blast is, fading fast */
  #flash = 0;
  /** How far colors split at the edges, fading */
  #aberration = 0;
  /** How far the bars have slid in, from 0 to 1 */
  #bars = 0;
  #waves: TWave[] = [];
  #clock = 0;
  /** The modifier's tint and darkness as shown, easing toward the round's, and the tint's color */
  #mood = 0;
  #dark = 0;
  #moodColor = new Vector3(1, 1, 1);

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

    const { heartbeat, wave } = SETTINGS.post;
    const gradePass = new ShaderPass({
      graphicsContext: context,
      name: "grade",
      fragmentSource: GRADE,
      uniforms: {
        u_hurt: 0,
        u_heal: 0,
        u_flash: 0,
        u_wounded: 0,
        u_clock: 0,
        u_heart: heartbeat.rate,
        u_second: heartbeat.beats[1],
        u_heat: 0,
        u_slow: 0,
        u_mood: new Vector3(1, 1, 1),
        u_moodAmount: 0,
        u_dark: 0,
        u_light: new Vector(0.5, 0.5),
        u_lightSize: new Vector(SETTINGS.post.light.lit, SETTINGS.post.light.dark),
        u_aberration: 0,
        u_bars: 0,
        u_waveWidth: wave.width,
        u_wave0: Vector4.Zero,
        u_wave1: Vector4.Zero,
        u_wave2: Vector4.Zero,
      },
    });

    this.#chain = {
      context,
      bloom: new ShaderPipelinePostProcessor({ name: "bloom", passes: new BloomEffect({ graphicsContext: context, ...SETTINGS.post.bloom }) }),
      grade: new ShaderPipelinePostProcessor({ name: "grade", passes: [gradePass] }),
      gradePass,
    };
    this.#attach();
  }

  /**
   * The clock the screen's heartbeat follows, in seconds, for sounds to beat with it.
   *
   * @returns The clock
   */
  get clock(): number {
    return this.#clock;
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
   * The player was healed: the screen's edges glow green for a moment.
   *
   * @param amount How strongly, from 0 to 1
   */
  heal(amount: number): void {
    this.#heal = Math.min(1, Math.max(this.#heal, amount));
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
   * A big hit split the colors at the screen's edges, as hard as the hardest still fading.
   *
   * @param amount How far, from 0 to 1
   */
  aberrate(amount: number): void {
    this.#aberration = Math.min(1, Math.max(this.#aberration, amount));
  }

  /**
   * A shockwave starts rippling out over the screen from somewhere in the world.
   *
   * @param at Where
   * @param strength How hard it bends, from 0 to 1
   */
  wave(at: TVec, strength: number): void {
    this.#waves = [...this.#waves, { at: { x: at.x, y: at.y }, strength: Math.min(1, strength), age: 0 }].slice(-WAVES);
  }

  /**
   * Fades what fades, moves the shockwaves on, slides the bars, and shows the fight's heat, slow
   * motion and how badly the player is hurt.
   *
   * @param seconds The real time passed
   * @param state What to show
   */
  update(seconds: number, state: TPostState): void {
    const { hurt, wounded, flash, aberration, wave, bars } = SETTINGS.post;

    this.#hurt = decayTrauma(this.#hurt, seconds, hurt.fade);
    this.#heal = decayTrauma(this.#heal, seconds, hurt.fade);
    this.#flash = decayTrauma(this.#flash, seconds, flash.fade);
    this.#aberration = decayTrauma(this.#aberration, seconds, aberration.fade);
    this.#bars = Math.min(1, Math.max(0, this.#bars + (state.bars ? 1 : -1) * bars.speed * seconds));
    // Kept small, so the shader's float stays precise.
    this.#clock = (this.#clock + seconds) % 1000;

    for (const each of this.#waves) {
      each.age += seconds / wave.seconds;
    }

    this.#waves = this.#waves.filter(each => each.age < 1);

    const uniforms = this.#chain?.gradePass.uniforms;

    if (!uniforms) {
      return;
    }

    // A round's mood fades in and out over a second or so, rather than snapping.
    const ease = Math.min(1, seconds * 1.5);

    this.#mood += ((state.mood?.amount ?? 0) - this.#mood) * ease;
    this.#dark += (state.dark - this.#dark) * ease;

    if (state.mood) {
      const { r, g, b } = Color.fromHex(state.mood.color);

      this.#moodColor = new Vector3(r / 255, g / 255, b / 255);
    }

    // Colors split more for the slow motion's stark look too.
    const split = Math.min(1, this.#aberration + state.slow * 0.35);
    // The bars ease in and out rather than sliding at a constant rate.
    const slid = this.#bars * this.#bars * (3 - 2 * this.#bars);

    uniforms.u_hurt = this.#hurt;
    uniforms.u_heal = this.#heal;
    uniforms.u_flash = this.#flash;
    uniforms.u_wounded = woundedness(state.health, wounded.from, wounded.to);
    uniforms.u_clock = this.#clock;
    uniforms.u_heat = state.heat;
    uniforms.u_slow = state.slow;
    uniforms.u_mood = this.#moodColor;
    uniforms.u_moodAmount = this.#mood;
    uniforms.u_dark = this.#dark;
    uniforms.u_light = this.#light(state.light, state.view);
    uniforms.u_aberration = split * aberration.most;
    uniforms.u_bars = slid * bars.size;
    uniforms.u_wave0 = this.#ripple(0, state.view);
    uniforms.u_wave1 = this.#ripple(1, state.view);
    uniforms.u_wave2 = this.#ripple(2, state.view);
  }

  /**
   * Clears every flash, wave and bar, for a fresh run.
   */
  reset(): void {
    this.#hurt = 0;
    this.#heal = 0;
    this.#flash = 0;
    this.#aberration = 0;
    this.#bars = 0;
    this.#waves = [];
  }

  /**
   * Places a shockwave on the screen: its middle, as a share of the screen from its bottom left,
   * how far its ring has spread and how hard it bends, fading as it spreads.
   *
   * @param index Which wave
   * @param view What the camera sees, in world units
   * @returns The wave, or nothing for none
   */
  #ripple(index: number, view: BoundingBox): Vector4 {
    const each = this.#waves[index];

    if (!each || view.width <= 0 || view.height <= 0) {
      return Vector4.Zero;
    }

    const { reach, bend } = SETTINGS.post.wave;
    // Eased out: the ring races off its center and slows as it spreads.
    const spread = 1 - (1 - each.age) ** 3;

    return new Vector4((each.at.x - view.left) / view.width, 1 - (each.at.y - view.top) / view.height, spread * reach, bend * each.strength * (1 - each.age) ** 2);
  }

  /**
   * Places the player's light on the screen, as a share of the screen from its bottom left.
   *
   * @param at Where it shines from, in the world
   * @param view What the camera sees, in world units
   * @returns Where it shines from on the screen
   */
  #light(at: TVec, view: BoundingBox): Vector {
    if (view.width <= 0 || view.height <= 0) {
      return new Vector(0.5, 0.5);
    }

    // The screen's up is the world's down.
    return new Vector((at.x - view.left) / view.width, 1 - (at.y - view.top) / view.height);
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
