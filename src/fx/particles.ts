import type { Engine, GpuParticleConfig, Scene } from "excalibur";
import type { TVec } from "../core/vec";

import { Color, EmitterType, ExcaliburGraphicsContextWebGL, GpuParticleEmitter, ParticleTransform, vec } from "excalibur";

import { fxTextures } from "./textures";



/**
 * The kinds of particle bursts.
 */
export type TParticleKind = "muzzleSmoke" | "barrelSmoke" | "muzzleSparks" | "steam" | "sparks" | "dust" | "footDust" | "blood" | "fire" | "smoke" | "soot" | "embers" | "acid" | "venom" | "glue" | "water" | "splinters" | "frost" | "arc" | "void" | "mend" | "wash" | "tireDust" | "spray" | "exhaust";

/**
 * How a kind of particle looks and moves. Sizes are in world units, lives in milliseconds.
 */
interface TPreset {
  readonly particle: GpuParticleConfig;
  /** The most of these alive at once */
  readonly max: number;
  readonly z: number;
  /** How far from the burst's center particles appear */
  readonly radius: number;
}

/**
 * Builds a round particle that fades from one color to another.
 *
 * @param from Its color when born
 * @param to Its color when it dies
 * @param options Its size, speed and life
 * @returns The particle
 */
function round(from: string, to: string, options: Omit<GpuParticleConfig, "beginColor" | "endColor">): GpuParticleConfig {
  return { beginColor: Color.fromHex(from), endColor: Color.fromHex(to), fade: true, transform: ParticleTransform.Global, ...options };
}

/**
 * Every kind of burst. Effects above the ground draw over characters, apart from dust kicked up by
 * feet; dust and smoke drift highest.
 */
const PRESETS: Readonly<Record<TParticleKind, () => TPreset>> = {
  muzzleSmoke: () => ({
    particle: { graphic: fxTextures().smoke.toSprite(), fade: true, transform: ParticleTransform.Global, life: 800, startSize: 6, endSize: 30, minSpeed: 15, maxSpeed: 55, randomRotation: true, angularVelocity: 1.5 },
    max: 500,
    z: 8.6,
    radius: 2,
  }),
  // Curls off a hot barrel once it stops firing, rising slowly.
  barrelSmoke: () => ({
    particle: { graphic: fxTextures().smoke.toSprite(), fade: true, transform: ParticleTransform.Global, life: 1300, startSize: 3, endSize: 26, minSpeed: 10, maxSpeed: 30, opacity: 0.5, randomRotation: true, angularVelocity: 0.8 },
    max: 300,
    z: 8.6,
    radius: 1,
  }),
  // Burning powder thrown ahead of a muzzle, gone in a blink.
  muzzleSparks: () => ({ particle: round("#fff8dc", "#ff8a1e", { life: 130, startSize: 2.6, endSize: 0.6, minSpeed: 180, maxSpeed: 520 }), max: 500, z: 8.72, radius: 1 }),
  // Cold vapor off a cryo gun's stream.
  steam: () => ({
    particle: { graphic: fxTextures().smoke.toSprite(), beginColor: Color.fromHex("#dff6ff"), endColor: Color.fromHex("#8fd0ff"), fade: true, transform: ParticleTransform.Global, life: 480, startSize: 6, endSize: 24, minSpeed: 10, maxSpeed: 50, opacity: 0.45, randomRotation: true, angularVelocity: 1 },
    max: 300,
    z: 8.6,
    radius: 3,
  }),
  sparks: () => ({ particle: round("#fff6c8", "#ff6a10", { life: 260, startSize: 2.4, endSize: 0.6, minSpeed: 140, maxSpeed: 340 }), max: 800, z: 8.7, radius: 1 }),
  dust: () => ({ particle: round("#9a9187", "#5e574f", { life: 520, startSize: 4, endSize: 11, minSpeed: 15, maxSpeed: 70, opacity: 0.55 }), max: 500, z: 8.5, radius: 2 }),
  // Kicked up by feet: low and faint, on the ground under everyone.
  footDust: () => ({ particle: round("#b3aa9e", "#857d72", { life: 450, startSize: 3, endSize: 10, minSpeed: 6, maxSpeed: 24, opacity: 0.35 }), max: 240, z: -0.3, radius: 3 }),
  blood: () => ({ particle: round("#c0181d", "#3d0508", { life: 360, startSize: 3.4, endSize: 1.4, minSpeed: 60, maxSpeed: 240 }), max: 1200, z: 8.55, radius: 3 }),
  fire: () => ({
    particle: { graphic: fxTextures().fireball.toSprite(), fade: true, transform: ParticleTransform.Global, life: 520, startSize: 30, endSize: 12, minSpeed: 30, maxSpeed: 190, randomRotation: true, angularVelocity: 2 },
    max: 700,
    z: 8.8,
    radius: 10,
  }),
  smoke: () => ({
    particle: { graphic: fxTextures().cloud.toSprite(), fade: true, transform: ParticleTransform.Global, life: 1700, startSize: 20, endSize: 64, minSpeed: 10, maxSpeed: 70, randomRotation: true, angularVelocity: 0.6 },
    max: 300,
    z: 8.9,
    radius: 14,
  }),
  // Off burning fuel and rubber: thick and black.
  soot: () => ({
    particle: { graphic: fxTextures().cloud.toSprite(), beginColor: Color.fromHex("#4a423d"), endColor: Color.fromHex("#2a2623"), fade: true, transform: ParticleTransform.Global, life: 1900, startSize: 14, endSize: 58, minSpeed: 34, maxSpeed: 74, opacity: 0.75, randomRotation: true, angularVelocity: 0.6 },
    max: 300,
    z: 8.9,
    radius: 5,
  }),
  embers: () => ({ particle: round("#ffe08a", "#ff3a08", { life: 950, startSize: 2.2, endSize: 0.4, minSpeed: 90, maxSpeed: 300 }), max: 500, z: 8.85, radius: 6 }),
  splinters: () => ({ particle: round("#d9a56b", "#5a3a1e", { life: 620, startSize: 3.2, endSize: 1.4, minSpeed: 60, maxSpeed: 230 }), max: 500, z: 8.6, radius: 6 }),
  // Ice off a chilled body, drifting slowly.
  frost: () => ({ particle: round("#effcff", "#5fb6ff", { life: 560, startSize: 3, endSize: 0.8, minSpeed: 20, maxSpeed: 110, opacity: 0.9 }), max: 500, z: 8.7, radius: 8 }),
  // Crackling sparks where an arc lands, quick and electric.
  arc: () => ({ particle: round("#ffffff", "#5ad1ff", { life: 200, startSize: 2.2, endSize: 0.5, minSpeed: 160, maxSpeed: 380 }), max: 600, z: 8.7, radius: 2 }),
  // Torn off the air by a vortex, sucked in as it fades.
  void: () => ({ particle: round("#e6d0ff", "#5a1fb8", { life: 420, startSize: 3.4, endSize: 0.8, minSpeed: 90, maxSpeed: 240 }), max: 500, z: 8.7, radius: 3 }),
  // Healing motes, drifting up.
  mend: () => ({ particle: round("#eafff0", "#4fd07a", { life: 900, startSize: 3, endSize: 0.8, minSpeed: 14, maxSpeed: 60 }), max: 300, z: 8.7, radius: 12 }),
  // Drops of water thrown wide as a hydrant bursts.
  water: () => ({ particle: round("#dbe6e7", "#4d6f7c", { life: 560, startSize: 5, endSize: 1.4, minSpeed: 70, maxSpeed: 300, opacity: 0.9 }), max: 400, z: 8.6, radius: 6 }),
  // Thick drops of glue slapping down, slow and heavy.
  glue: () => ({ particle: round("#8fc4e6", "#244e70", { life: 520, startSize: 8, endSize: 4, minSpeed: 40, maxSpeed: 170, opacity: 0.95 }), max: 200, z: -0.35, radius: 8 }),
  // The water a boat churns up behind it: curls of foam flat on the sea, spreading as they settle.
  wash: () => ({
    particle: { graphic: fxTextures().foam.toSprite(), fade: true, transform: ParticleTransform.Global, life: 1900, startSize: 9, endSize: 30, minSpeed: 3, maxSpeed: 20, opacity: 0.8 },
    max: 240,
    z: -0.72,
    radius: 13,
  }),
  // Off a sliding tire: pale and thick, close to the ground, under whoever stands there.
  tireDust: () => ({
    particle: { graphic: fxTextures().smoke.toSprite(), beginColor: Color.fromHex("#b9b1a6"), endColor: Color.fromHex("#8d867c"), fade: true, transform: ParticleTransform.Global, life: 760, startSize: 8, endSize: 34, minSpeed: 8, maxSpeed: 46, opacity: 0.42, randomRotation: true, angularVelocity: 1 },
    max: 300,
    z: -0.28,
    radius: 3,
  }),
  // Thrown off a wet street by a tire.
  spray: () => ({ particle: round("#d3dfe2", "#6f8893", { life: 340, startSize: 3.4, endSize: 7, minSpeed: 40, maxSpeed: 150, opacity: 0.4 }), max: 400, z: -0.28, radius: 4 }),
  exhaust: () => ({
    particle: { graphic: fxTextures().smoke.toSprite(), fade: true, transform: ParticleTransform.Global, life: 700, startSize: 4, endSize: 20, minSpeed: 12, maxSpeed: 40, opacity: 0.32, randomRotation: true, angularVelocity: 1 },
    max: 200,
    z: -0.27,
    radius: 1,
  }),
  // Drops of acid in the air: out of a mouth, or off a glob in flight.
  venom: () => ({ particle: round("#e6ff9e", "#4c9a1c", { life: 380, startSize: 4.4, endSize: 1.2, minSpeed: 18, maxSpeed: 130 }), max: 400, z: 8.6, radius: 3 }),
  // Acid splashes across the ground, under everyone standing in it.
  acid: () => ({ particle: round("#d8ff8a", "#2f7a12", { life: 640, startSize: 9, endSize: 2.5, minSpeed: 40, maxSpeed: 190, opacity: 0.9 }), max: 500, z: -0.35, radius: 8 }),
};

/**
 * How long past a burst's last particle its emitter goes on drawing, in milliseconds.
 */
const LINGER = 250;

/**
 * What fires a kind of burst, and how long until its last particle is gone, in milliseconds.
 */
interface TEmitter {
  readonly gpu: GpuParticleEmitter;
  left: number;
}

/**
 * Bursts of GPU particles: sparks, smoke, blood, fire. One emitter per kind is moved to each
 * burst and fires a batch, so thousands of particles cost a draw call per kind, and none once
 * they're gone. Without WebGL, bursts do nothing.
 */
export class Particles {
  readonly #emitters = new Map<TParticleKind, TEmitter>();
  readonly #scene: Scene;
  readonly #enabled: boolean;
  /** Scales every burst's count, lower on weaker devices */
  quality = 1;

  /**
   * Creates the particles. Emitters are made on first use.
   *
   * @param engine The engine, to check for WebGL
   * @param scene The scene they're drawn in
   */
  constructor(engine: Engine, scene: Scene) {
    this.#scene = scene;
    this.#enabled = engine.graphicsContext instanceof ExcaliburGraphicsContextWebGL;
  }

  /**
   * Fires a burst.
   *
   * @param kind What kind
   * @param position Where
   * @param count How many particles, before the quality scales it
   * @param angle The way they fly, in radians, or `null` for every way
   * @param spread How wide a fan they fly in around that way, in radians
   */
  burst(kind: TParticleKind, position: TVec, count: number, angle: number | null = null, spread = Math.PI * 2): void {
    const emitted = Math.round(count * this.quality);

    if (!this.#enabled || emitted <= 0) {
      return;
    }

    const emitter = this.#emitter(kind);
    const { gpu } = emitter;
    const half = angle === null ? Math.PI : spread / 2;

    gpu.pos = vec(position.x, position.y);
    gpu.rotation = angle ?? 0;
    gpu.particle.minAngle = -half;
    gpu.particle.maxAngle = half;
    gpu.emitParticles(emitted);
    gpu.graphics.isVisible = true;
    emitter.left = (gpu.particle.life ?? 0) + LINGER;
  }

  /**
   * Clears every particle in flight.
   */
  reset(): void {
    for (const { gpu } of this.#emitters.values()) {
      gpu.clearParticles();
    }
  }

  /**
   * Gets a kind's emitter, creating it the first time.
   *
   * @param kind The kind
   * @returns The emitter
   */
  #emitter(kind: TParticleKind): TEmitter {
    let emitter = this.#emitters.get(kind);

    if (!emitter) {
      const preset = PRESETS[kind]();
      const gpu = new GpuParticleEmitter({
        z: preset.z,
        isEmitting: false,
        emitRate: 0,
        emitterType: EmitterType.Circle,
        radius: preset.radius,
        maxParticles: preset.max,
        particle: preset.particle,
      });
      const made: TEmitter = { gpu, left: 0 };

      // Its particles fly far from where it last burst, so it must never be culled.
      gpu.graphics.forceOnScreen = true;
      // With none left there's nothing to draw, which takes the graphics card as long as a full load of them.
      gpu.on("postupdate", ({ elapsed }) => {
        made.left -= elapsed;
        gpu.graphics.isVisible = made.left > 0;
      });
      this.#scene.add(gpu);
      this.#emitters.set(kind, made);
      emitter = made;
    }

    return emitter;
  }
}
