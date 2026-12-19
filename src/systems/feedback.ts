import type { TNullable } from "@eoussama/core";
import type { CameraStrategy, Engine, Scene } from "excalibur";
import type { Zombie } from "../actors/characters/zombie";
import type { TSoundId } from "../content/sounds";
import type { TGunId } from "../content/weapons";
import type { TMood } from "../core/mix";
import type { TPreferences } from "../core/preferences";
import type { TRandom } from "../core/random";
import type { TVec } from "../core/vec";
import type { TExplosion } from "../fx/fx";
import type { TTracer } from "../fx/gunfire";

import { isDefined } from "@eoussama/core";
import { vec } from "excalibur";

import { COMBO_CALLS } from "../content/combos";
import { addTrauma, comboCall, decayTrauma, holdFor, kickTrauma, shakeOffset, shotTrauma } from "../core/feel";
import { falloff, strides } from "../core/mix";
import { distance } from "../core/vec";
import { Fx } from "../fx/fx";
import { SETTINGS } from "../settings";
import { Mixer } from "./mixer";



/**
 * The big moments that shake the screen and hold the world still for an instant.
 */
export type TImpact = "blast" | "slam" | "bigKill" | "bossKill";

/**
 * Each gun's reload sound.
 */
const RELOADS: Readonly<Record<TGunId, TSoundId>> = {
  pistol: "reloadPistol",
  smg: "reloadSmg",
  shotgun: "reloadShotgun",
  rifle: "reloadRifle",
};

/**
 * The shake and hit-stop each explosion brings, and whether it booms.
 */
const EXPLOSIONS: Readonly<Record<TExplosion, { readonly impact: TImpact; readonly boom: boolean }>> = {
  barrel: { impact: "blast", boom: true },
  bloater: { impact: "blast", boom: true },
  nuke: { impact: "blast", boom: true },
  slam: { impact: "slam", boom: false },
};

/**
 * Turns what happens in a fight into what the player sees, hears and feels: effects, sounds,
 * screen shake, hit-stop and combo calls. Each honors the player's preferences.
 */
export class Feedback {
  readonly #random: TRandom;
  readonly #mixer: Mixer;
  readonly #fx: Fx;
  #preferences: TPreferences;
  #trauma = 0;
  #clock = 0;
  #hold = 0;
  #call: TNullable<{ readonly name: string; seconds: number }> = null;
  #groan: number = SETTINGS.audio.groanEvery;
  /** Where the player stands, who hears everything from there */
  #listener: TVec = { x: 0, y: 0 };
  /** How far into the player's next stride they are */
  #stride = 0;

  /**
   * Creates the feedback.
   *
   * @param engine The engine, for WebGL effects
   * @param scene The scene effects are drawn in
   * @param random The random generator
   * @param preferences The player's preferences
   * @param tracers The bullets in flight, for their streaks
   */
  constructor(engine: Engine, scene: Scene, random: TRandom, preferences: TPreferences, tracers: () => Iterable<TTracer>) {
    this.#random = random;
    this.#mixer = new Mixer(random);
    this.#fx = new Fx(engine, scene, random, tracers, position => this.#playAt("casing", position));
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
    this.#fx.useQuality(preferences.highEffects);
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
   * @param muzzle Where its barrel ends
   * @param angle The way it fired, in radians
   * @param damage One pellet's damage
   * @param pellets Pellets per shot
   */
  shot(gun: TGunId, muzzle: TVec, angle: number, damage: number, pellets: number): void {
    const { shotTrauma: perDamage, maxShotTrauma } = SETTINGS.feel;

    this.#mixer.play(gun);
    this.#fx.muzzle(gun, muzzle, angle);
    this.#trauma = kickTrauma(this.#trauma, shotTrauma(damage, pellets, perDamage, maxShotTrauma));
  }

  /**
   * A zombie was hit.
   *
   * @param zombie The zombie
   * @param dealt The damage it took
   * @param killed Whether the hit killed it
   * @param travel The way the hit went, or `null`
   */
  hit(zombie: Zombie, dealt: number, killed: boolean, travel: TVec | null): void {
    this.#fx.bleed(zombie, dealt, killed, travel, this.#preferences.damageNumbers);

    if (!killed) {
      this.#mixer.play("zombieHit");
    }
  }

  /**
   * A reload started.
   *
   * @param gun The gun reloading
   */
  reload(gun: TGunId): void {
    this.#mixer.play(RELOADS[gun]);
  }

  /**
   * A melee swing landed.
   */
  strike(): void {
    this.#mixer.play("meleeHit");
  }

  /**
   * The player walked: a faint footstep every stride.
   *
   * @param moved How far they walked this frame
   */
  walk(moved: number): void {
    const walked = strides(this.#stride, moved, SETTINGS.audio.playerStride);

    this.#stride = walked.carry;

    if (walked.steps > 0) {
      this.#mixer.play("step");
    }
  }

  /**
   * A zombie took a step: heard only nearby, fainter the farther it is.
   *
   * @param zombie The zombie
   */
  zombieStep(zombie: Zombie): void {
    this.#playAt("zombieStep", zombie.pos);
  }

  /**
   * A zombie tore a board off a window.
   *
   * @param position The window's middle
   * @param angle The way the board is pulled, in radians
   */
  tearBoard(position: TVec, angle: number): void {
    this.#fx.tearBoard(position, angle);
    this.#playAt("boardTear", position);
  }

  /**
   * The player nailed a board back onto a window.
   *
   * @param position The window's middle
   */
  nailBoard(position: TVec): void {
    this.#fx.nailBoard(position);
    this.#mixer.play("board");
  }

  /**
   * A door was bought open.
   *
   * @param tiles The middle of each of its tiles
   */
  openDoor(tiles: readonly TVec[]): void {
    this.#fx.openDoor(tiles);
    this.#mixer.play("doorOpen");
  }

  /**
   * A bullet stopped: its smoke trail lingers.
   *
   * @param from Where it was fired
   * @param to Where it stopped
   */
  trail(from: TVec, to: TVec): void {
    this.#fx.trail(from, to);
  }

  /**
   * A bullet struck a wall.
   *
   * @param position Where
   * @param direction The way it flew
   */
  ricochet(position: TVec, direction: TVec): void {
    this.#fx.ricochet(position, direction);
  }

  /**
   * Something blew up: fire, smoke and debris, a boom, shake and a hit-stop.
   *
   * @param kind What
   * @param position Its center
   * @param radius How far it reaches
   */
  explode(kind: TExplosion, position: TVec, radius: number): void {
    const { impact, boom } = EXPLOSIONS[kind];

    this.#fx.explode(kind, position, radius);
    this.impact(impact);

    if (boom) {
      this.#mixer.play("explosion");
    }
  }

  /**
   * A zombie died.
   *
   * @param zombie The zombie
   */
  kill(zombie: Zombie): void {
    const big = zombie.kind === "brute" || zombie.kind === "boss";

    this.#fx.fall(zombie);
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

    this.#trauma = addTrauma(this.#trauma, trauma[impact]);
    this.#hold = holdFor(this.#hold, hold[impact]);
  }

  /**
   * Advances everything on real time, so hit-stop ends and music fades even while the world is
   * slowed or paused, and ages blood and numbers on game time.
   *
   * @param real The real time passed
   * @param game The game time passed
   * @param mood The music's mood
   * @param alive How many zombies are alive, who groan now and then
   * @param listener Where the player stands, who hears everything from there
   */
  update(real: number, game: number, mood: TMood, alive: number, listener: TVec): void {
    this.#listener = { x: listener.x, y: listener.y };
    this.#clock += real;
    this.#hold = Math.max(0, this.#hold - real);
    this.#trauma = decayTrauma(this.#trauma, real, SETTINGS.feel.traumaDecay);
    this.#mixer.update(mood, real);
    this.#fx.update(game);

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
   * Plays a sound somewhere in the world, fainter the farther it is from the player, and not at
   * all out of hearing.
   *
   * @param id The sound
   * @param position Where it happens
   */
  #playAt(id: TSoundId, position: TVec): void {
    const volume = falloff(distance(this.#listener, position), SETTINGS.audio.hearing);

    if (volume > 0.02) {
      this.#mixer.play(id, volume);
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
    this.#fx.reset();
    this.#trauma = 0;
    this.#hold = 0;
    this.#call = null;
  }
}
