import type { TNullable } from "@eoussama/core";
import type { CameraStrategy, Scene } from "excalibur";
import type { Zombie } from "../actors/characters/zombie";
import type { TSoundId } from "../content/sounds";
import type { TGunId } from "../content/weapons";
import type { TMood } from "../core/mix";
import type { TPreferences } from "../core/preferences";
import type { TRandom } from "../core/random";
import type { TVec } from "../core/vec";

import { isDefined } from "@eoussama/core";
import { vec } from "excalibur";

import { COMBO_CALLS } from "../content/combos";
import { ZOMBIES } from "../content/zombies";
import { addTrauma, comboCall, decayTrauma, holdFor, kickTrauma, shakeOffset, shotTrauma } from "../core/feel";
import { SETTINGS } from "../settings";
import { DamageNumbers } from "./damage-numbers";
import { Gore } from "./gore";
import { Mixer } from "./mixer";



/**
 * The big moments that shake the screen and hold the world still for an instant.
 */
export type TImpact = "blast" | "slam" | "bigKill" | "bossKill";

/**
 * How a hit's blood compares to the zombie's size: a hit leaves a spot, a death a pool.
 */
const HIT_SPLASH = 0.5;
const KILL_SPLASH = 1.4;

/**
 * The sound each big moment makes, if any.
 */
const IMPACT_SOUNDS: Readonly<Partial<Record<TImpact, TSoundId>>> = {
  blast: "explosion",
};

/**
 * Turns what happens in a fight into what the player hears and feels: sounds, screen shake,
 * hit-stop, damage numbers, blood and combo calls. Each honors the player's preferences.
 */
export class Feedback {
  readonly #random: TRandom;
  readonly #mixer: Mixer;
  readonly #gore: Gore;
  readonly #numbers: DamageNumbers;
  #preferences: TPreferences;
  #trauma = 0;
  #clock = 0;
  #hold = 0;
  #call: TNullable<{ readonly name: string; seconds: number }> = null;
  #groan: number = SETTINGS.audio.groanEvery;

  /**
   * Creates the feedback.
   *
   * @param scene The scene blood and numbers are added to
   * @param random The random generator
   * @param preferences The player's preferences
   */
  constructor(scene: Scene, random: TRandom, preferences: TPreferences) {
    this.#random = random;
    this.#mixer = new Mixer(random);
    this.#gore = new Gore(scene, random);
    this.#numbers = new DamageNumbers(scene);
    this.#preferences = preferences;
    this.usePreferences(preferences);
  }

  /**
   * Applies changed preferences, such as new volumes.
   *
   * @param preferences The preferences
   */
  usePreferences(preferences: TPreferences): void {
    this.#preferences = preferences;
    this.#mixer.setVolumes(preferences.musicVolume, preferences.effectsVolume);
  }

  /**
   * Seconds of hit-stop left.
   *
   * @returns The hold
   */
  get hold(): number {
    return this.#hold;
  }

  /**
   * The combo call on screen, if any.
   *
   * @returns Its name, or `null`
   */
  get call(): TNullable<string> {
    return this.#call?.name ?? null;
  }

  /**
   * A camera strategy that shakes the camera by the trauma, if the player wants shake. It goes
   * after the strategy that follows the player and before the one that keeps the camera on the
   * map, so shake never shows past the map's edge.
   *
   * @returns The strategy
   */
  get shake(): CameraStrategy<Feedback> {
    return {
      target: this,
      action: (feedback, camera) => {
        if (feedback.#trauma === 0 || !feedback.#preferences.screenShake) {
          return camera.pos;
        }

        const { maxShake, shakeFrequency } = SETTINGS.feel;
        const offset = shakeOffset(feedback.#trauma, feedback.#clock, maxShake, shakeFrequency);

        return camera.pos.add(vec(offset.x, offset.y));
      },
    };
  }

  /**
   * Plays a sound effect.
   *
   * @param id The sound
   */
  sound(id: TSoundId): void {
    this.#mixer.play(id);
  }

  /**
   * A gun fired.
   *
   * @param gun The gun
   * @param damage One pellet's damage
   * @param pellets Pellets per shot
   */
  shot(gun: TGunId, damage: number, pellets: number): void {
    const { shotTrauma: perDamage, maxShotTrauma } = SETTINGS.feel;

    this.#mixer.play(gun);
    this.#trauma = kickTrauma(this.#trauma, shotTrauma(damage, pellets, perDamage, maxShotTrauma));
  }

  /**
   * A zombie was hit.
   *
   * @param zombie The zombie
   * @param dealt The damage it took
   * @param killed Whether the hit killed it
   */
  hit(zombie: Zombie, dealt: number, killed: boolean): void {
    const radius = ZOMBIES[zombie.kind].radius;

    if (this.#preferences.damageNumbers && dealt > 0) {
      const body = zombie.bodyCenter;

      this.#numbers.show(zombie, { x: body.x, y: body.y - radius }, dealt, killed);
    }

    if (!killed) {
      this.#gore.splash(this.#scatter(zombie.pos, radius), radius * HIT_SPLASH);
      this.#mixer.play("zombieHit");
    }
  }

  /**
   * A zombie died.
   *
   * @param zombie The zombie
   */
  kill(zombie: Zombie): void {
    const big = zombie.kind === "brute" || zombie.kind === "boss";

    this.#gore.splash(zombie.pos, ZOMBIES[zombie.kind].radius * KILL_SPLASH, big);
    this.#mixer.play("zombieDeath");

    if (zombie.kind === "boss") {
      this.impact("bossKill");
    }
    else if (big) {
      this.impact("bigKill");
    }
  }

  /**
   * Announces a combo that just reached a call's length.
   *
   * @param before The combo before the kill
   * @param after The combo after it
   */
  combo(before: number, after: number): void {
    const call = comboCall(COMBO_CALLS, before, after);

    if (isDefined(call)) {
      this.#call = { name: call.name, seconds: SETTINGS.feel.callSeconds };
    }
  }

  /**
   * The player was hurt.
   *
   * @param amount The damage
   */
  hurt(amount: number): void {
    this.#mixer.play("playerHurt");
    this.#trauma = addTrauma(this.#trauma, amount * SETTINGS.feel.hurtTrauma);
  }

  /**
   * A big moment: shakes the screen and holds the world still for an instant.
   *
   * @param impact What happened
   */
  impact(impact: TImpact): void {
    const { trauma, hold } = SETTINGS.feel;
    const sound = IMPACT_SOUNDS[impact];

    this.#trauma = addTrauma(this.#trauma, trauma[impact]);
    this.#hold = holdFor(this.#hold, hold[impact]);

    if (isDefined(sound)) {
      this.#mixer.play(sound);
    }
  }

  /**
   * Advances everything on real time, so hit-stop ends and music fades even while the world is
   * slowed or paused, and ages blood and numbers on game time.
   *
   * @param real The real time passed
   * @param game The game time passed
   * @param mood The music's mood
   * @param alive How many zombies are alive, who groan now and then
   */
  update(real: number, game: number, mood: TMood, alive: number): void {
    this.#clock += real;
    this.#hold = Math.max(0, this.#hold - real);
    this.#trauma = decayTrauma(this.#trauma, real, SETTINGS.feel.traumaDecay);
    this.#mixer.update(mood, real);
    this.#gore.update(game);
    this.#numbers.update(game);

    if (isDefined(this.#call)) {
      this.#call.seconds -= real;

      if (this.#call.seconds <= 0) {
        this.#call = null;
      }
    }

    this.#groan -= game;

    if (this.#groan <= 0) {
      this.#groan = SETTINGS.audio.groanEvery * (1 + this.#random());

      if (alive > 0) {
        this.#mixer.play("zombieGroan");
      }
    }
  }

  /**
   * Stills the camera, such as when the world stops for a menu.
   */
  settle(): void {
    this.#trauma = 0;
  }

  /**
   * Clears blood, numbers, shake and calls for a fresh run.
   */
  reset(): void {
    this.#gore.reset();
    this.#numbers.reset();
    this.#trauma = 0;
    this.#hold = 0;
    this.#call = null;
  }

  /**
   * Picks a spot near a position, so blood from repeated hits doesn't pile up in one place.
   *
   * @param position The position
   * @param radius How far to stray
   * @returns The spot
   */
  #scatter(position: TVec, radius: number): TVec {
    return { x: position.x + (this.#random() - 0.5) * radius, y: position.y + (this.#random() - 0.5) * radius };
  }
}
