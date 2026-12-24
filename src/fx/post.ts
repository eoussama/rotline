import type { BoundingBox, Engine } from "excalibur";
import type { TWeatherSpec } from "../content/weather";
import type { TColorVision } from "../core/preferences";
import type { TVec } from "../core/vec";
import type { Lamps } from "./lamps";

import { BloomEffect, Color, ExcaliburGraphicsContextWebGL, glsl, ShaderPass, ShaderPipelinePostProcessor, Vector, Vector3, Vector4 } from "excalibur";

import { colorShift } from "../core/color-vision";
import { decayTrauma, hurtFlash, woundedness } from "../core/feel";
import { RAYS } from "../core/shade";
import { SETTINGS } from "../settings";
import { LAMPS } from "./lamps";
import { WEATHER_GLSL } from "./weather";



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
 *
 * The weather lies over the town: its air, its fog, and the rain or ash that falls through it.
 *
 * Lamps, such as muzzle flashes and blasts, light the town near them: what's close brightens in its
 * own colors, the edges that face the light catching more of it, until a wall stops it. The weather
 * shows in it: it glows in fog, catches on the rain and ash falling through it, shines off wet ground,
 * and goes further the darker it is.
 */
const GRADE = glsl`#pragma excalibur premultiply(off)
precision highp float;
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
// What red, green and blue each become of a color's own, for players who don't tell them all apart.
uniform vec3 u_red;
uniform vec3 u_green;
uniform vec3 u_blue;
uniform float u_waveWidth;
uniform vec4 u_wave0;
uniform vec4 u_wave1;
uniform vec4 u_wave2;
uniform float u_lampCount;
// Each lamp's place on the screen, how far it reaches and how bright it is, then its color and the
// way it's thrown, past ALL_ROUND for one that shines every way.
uniform vec4 u_lamps[${LAMPS}];
uniform vec4 u_glows[${LAMPS}];
// How far each lamp shines each way before a wall stops it, in world units, one after another.
uniform vec4 u_walls[${LAMPS * RAYS / 4}];
out vec4 fragColor;
${WEATHER_GLSL}

const float ALL_ROUND = 10.0;

float luminance(vec2 uv) {
  return dot(textureLod(u_image, uv, 0.0).rgb, vec3(0.2126, 0.7152, 0.0722));
}

float wallAt(int lamp, int ray) {
  int slot = lamp * ${RAYS} + ray;

  return u_walls[slot / 4][slot % 4];
}

// How much of a lamp's light gets this far that way: all of it up to a wall, then a little way over
// it, further up those whose face the camera sees.
float past(int lamp, vec2 way, float span) {
  // The rays turn toward the screen's down.
  float turn = fract(atan(-way.y, way.x) / 6.2831853) * ${RAYS}.0;
  int ray = int(turn);
  float face = mix(6.0, 30.0, smoothstep(0.2, 0.8, way.y));
  vec2 over = span * min(u_frame.z, u_frame.w) - vec2(wallAt(lamp, ray % ${RAYS}), wallAt(lamp, (ray + 1) % ${RAYS}));
  vec2 gets = 1.0 - smoothstep(vec2(face * 0.35), vec2(face), over);

  return mix(gets.x, gets.y, turn - float(ray));
}

// The light that falls on a point from every lamp near it, and what hangs in the air there.
vec3 lamplight(vec2 at, vec2 shape, out vec3 air) {
  vec2 pixel = 1.5 / u_resolution;
  vec2 slope = vec2(0.0);
  bool sloped = false;
  vec3 lit = vec3(0.0);

  air = vec3(0.0);

  for (int index = 0; index < int(u_lampCount); index++) {
    vec4 lamp = u_lamps[index];
    vec4 glow = u_glows[index];
    vec2 away = (at - lamp.xy) * shape;
    float span = length(away);

    if (span >= lamp.z) {
      continue;
    }

    vec2 way = span > 0.0001 ? away / span : vec2(0.0);
    float open = past(index, way, span);

    if (open <= 0.0) {
      continue;
    }

    // Which way the picture brightens: the lit side of a body rises out of its dark outline. It's only
    // read where a lamp reaches, once.
    if (!sloped) {
      slope = vec2(luminance(at + vec2(pixel.x, 0.0)) - luminance(at - vec2(pixel.x, 0.0)), luminance(at + vec2(0.0, pixel.y)) - luminance(at - vec2(0.0, pixel.y)));
      sloped = true;
    }

    float fall = 1.0 - span / lamp.z;

    fall *= fall;

    float thrown = glow.a > ALL_ROUND ? 1.0 : 0.3 + 0.9 * smoothstep(-0.3, 0.95, dot(way, vec2(cos(glow.a), sin(glow.a))));
    float facing = 0.8 + clamp(dot(slope, way) * 2.6, -0.6, 1.5);
    float strength = fall * thrown * lamp.w * open;

    lit += glow.rgb * (strength * facing);
    air += glow.rgb * strength;
  }

  // However many shine on one spot, they never white it out.
  air /= 1.0 + 0.9 * max(air.r, max(air.g, air.b));

  return lit / (1.0 + 0.45 * max(lit.r, max(lit.g, lit.b)));
}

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

  // The weather hangs over that, clearest around the player.
  vec2 world = townAt(uv);
  float away = length((v_uv - u_light) * shape);

  // What things look like by their own colors, which a lamp brings back out of any weather.
  vec3 bare = tone;

  tone = weatherAir(tone, world, away);

  // In the dark the town dims past the player's light, but for what lamps light up, and lightning.
  float dim = 1.0 - u_dark * (1.0 - 0.75 * u_weather.w) * smoothstep(u_lightSize.x, u_lightSize.y, away);

  tone *= dim;
  tone += (tone * 0.95 + vec3(0.05, 0.07, 0.12)) * u_weather.w;

  vec3 hung = vec3(0.0);

  if (u_lampCount > 0.0) {
    // Lamps show more the darker it is, and never wash out what's bright already, such as the flash itself.
    vec3 lamps = lamplight(uv, shape, hung) * (0.85 + 1.3 * u_dark);

    tone += (mix(tone, bare, 0.7) * 1.5 + 0.03) * lamps * (1.0 - 0.75 * smoothstep(0.62, 0.95, max(tone.r, max(tone.g, tone.b))));
    tone = weatherGlow(tone, world, hung);
  }

  tone = weatherFall(tone, world, vec3(0.35 + 0.65 * dim + u_weather.w) + hung * 2.4);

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

  tone = vec3(dot(tone, u_red), dot(tone, u_green), dot(tone, u_blue));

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
  /** Whether the world stands still, and the weather, the heart and every wave with it */
  readonly still: boolean;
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
  /** The weather over the town, and how bright lightning is, from 0 to 1 */
  readonly weather: TWeatherSpec;
  readonly bolt: number;
  /** How dark the town falls outside the player's light, from 0 to 1 */
  readonly dark: number;
  /** Where the player's light shines from, in the world */
  readonly light: TVec;
  /** How much farther than usual it reaches, such as with a flashlight on the gun */
  readonly sight: number;
  /** The lamps that light up the town around them */
  readonly lamps: Lamps;
  /** How brightly those lamps burn, from 0 to 1: less for players who'd rather the screen held still */
  readonly glare: number;
}

/**
 * Stands for a lamp that shines every way, where the shader looks for the way it's thrown.
 */
const EVERY_WAY = 100;

/**
 * Reads a color as the shader takes it.
 *
 * @param hex The color
 * @returns Its red, green and blue, each from 0 to 1
 */
function shaderColor(hex: string): Vector3 {
  const { r, g, b } = Color.fromHex(hex);

  return new Vector3(r / 255, g / 255, b / 255);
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
  #sight = 1;
  #moodColor = new Vector3(1, 1, 1);
  /** The weather last shown, and its color, so it's only read once */
  #weather: TWeatherSpec | null = null;
  #air = new Vector3(1, 1, 1);
  /** The lamps as the shader takes them, four numbers each: where, reach and brightness; then color and way */
  readonly #lamps = new Float32Array(LAMPS * 4);
  readonly #glows = new Float32Array(LAMPS * 4);
  /** How far each lamp shines each way, in world units */
  readonly #walls = new Float32Array(LAMPS * RAYS);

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
        "u_hurt": 0,
        "u_heal": 0,
        "u_flash": 0,
        "u_wounded": 0,
        "u_clock": 0,
        "u_heart": heartbeat.rate,
        "u_second": heartbeat.beats[1],
        "u_heat": 0,
        "u_slow": 0,
        "u_mood": new Vector3(1, 1, 1),
        "u_moodAmount": 0,
        "u_dark": 0,
        "u_light": new Vector(0.5, 0.5),
        "u_lightSize": new Vector(SETTINGS.post.light.lit, SETTINGS.post.light.dark),
        "u_frame": Vector4.Zero,
        "u_weather": Vector4.Zero,
        "u_air": new Vector3(1, 1, 1),
        "u_airAmount": 0,
        "u_red": new Vector3(1, 0, 0),
        "u_green": new Vector3(0, 1, 0),
        "u_blue": new Vector3(0, 0, 1),
        "u_aberration": 0,
        "u_bars": 0,
        "u_waveWidth": wave.width,
        "u_wave0": Vector4.Zero,
        "u_wave1": Vector4.Zero,
        "u_wave2": Vector4.Zero,
        "u_lampCount": 0,
        "u_lamps[0]": this.#lamps,
        "u_glows[0]": this.#glows,
        "u_walls[0]": this.#walls,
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
   * Shifts every color for how the player sees them.
   *
   * @param vision How they do
   */
  useVision(vision: TColorVision): void {
    const uniforms = this.#chain?.gradePass.uniforms;

    if (uniforms) {
      const [red, green, blue] = colorShift(vision);

      uniforms.u_red = new Vector3(...red);
      uniforms.u_green = new Vector3(...green);
      uniforms.u_blue = new Vector3(...blue);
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

    const moving = state.still ? 0 : seconds;

    // Kept small, so the shader's float stays precise.
    this.#clock = (this.#clock + moving) % 1000;

    for (const each of this.#waves) {
      each.age += moving / wave.seconds;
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
    this.#sight += (state.sight - this.#sight) * ease;

    if (state.mood) {
      this.#moodColor = shaderColor(state.mood.color);
    }

    const { weather, view } = state;

    if (weather !== this.#weather) {
      this.#weather = weather;
      this.#air = shaderColor(weather.air);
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
    uniforms.u_lightSize = new Vector(SETTINGS.post.light.lit * this.#sight, SETTINGS.post.light.dark * this.#sight);
    uniforms.u_light = this.#light(state.light, state.view);
    uniforms.u_frame = new Vector4(view.left, view.top, view.width, view.height);
    uniforms.u_weather = new Vector4(weather.rain, weather.fog, weather.ash, state.bolt);
    uniforms.u_air = this.#air;
    uniforms.u_airAmount = weather.tint;
    uniforms.u_aberration = split * aberration.most;
    uniforms.u_bars = slid * bars.size;
    uniforms.u_wave0 = this.#ripple(0, state.view);
    uniforms.u_wave1 = this.#ripple(1, state.view);
    uniforms.u_wave2 = this.#ripple(2, state.view);
    uniforms.u_lampCount = this.#shine(state.lamps, state.glare, state.view);
  }

  /**
   * Places the lamps burning on the screen, for the shader.
   *
   * @param lamps The lamps
   * @param glare How brightly they burn, from 0 to 1
   * @param view What the camera sees, in world units
   * @returns How many there are
   */
  #shine(lamps: Lamps, glare: number, view: BoundingBox): number {
    const side = Math.min(view.width, view.height);

    if (side <= 0) {
      return 0;
    }

    const brightest = lamps.brightest(view);

    brightest.forEach(({ lamp, glow, walls }, index) => {
      const at = this.#light(lamp.at, view);

      this.#lamps.set([at.x, at.y, lamp.reach / side, glow * glare], index * 4);
      // The screen's up is the world's down, for the way it's thrown too.
      this.#glows.set([lamp.color.r / 255, lamp.color.g / 255, lamp.color.b / 255, lamp.way === null ? EVERY_WAY : -lamp.way], index * 4);
      this.#walls.set(walls, index * RAYS);
    });

    return brightest.length;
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
