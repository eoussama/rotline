import type { TNullable } from "@eoussama/core";
import type { CameraStrategy, Engine, Scene } from "excalibur";
import type { Zombie } from "../actors/characters/zombie";
import type { TSoundId } from "../content/sounds";
import type { TGunId, TMeleeId } from "../content/weapons";
import type { TMood } from "../core/mix";
import type { TPreferences } from "../core/preferences";
import type { TRandom } from "../core/random";
import type { TVec } from "../core/vec";
import type { TExplosion } from "../fx/fx";
import type { TTracer } from "../fx/gunfire";

import { isDefined } from "@eoussama/core";
import { Color, vec } from "excalibur";

import { COMBO_CALLS } from "../content/combos";
import { addTrauma, comboCall, decayTrauma, holdFor, kickTrauma, shakeOffset, shotTrauma, smoothDamp, smoothDampVec } from "../core/feel";
import { falloff, strides } from "../core/mix";
import { add, distance, ZERO } from "../core/vec";
import { Fx } from "../fx/fx";
import { PostFx } from "../fx/post";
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
  revolver: "reloadPistol",
  sawedOff: "reloadShotgun",
  nailGun: "reloadSmg",
  crossbow: "reloadRifle",
  machineGun: "reloadRifle",
  launcher: "reloadShotgun",
  flamethrower: "reloadSmg",
  railGun: "reloadRifle",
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
  readonly #post: PostFx;
  #preferences: TPreferences;
  #trauma = 0;
  /** How far shots have knocked the camera back, springing home */
  #kick: TVec = ZERO;
  #kickVelocity: TVec = ZERO;
  /** How far big moments have punched the camera in, as a share of its zoom, settling back */
  #punch = 0;
  #punchVelocity = 0;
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
    this.#post = new PostFx(engine);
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
    this.#post.useBloom(preferences.highEffects);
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
   * How much to zoom the camera in for big moments, as a factor of its zoom.
   *
   * @returns The factor, 1 when still
   */
  get zoom(): number {
    return 1 + this.#punch;
  }

  /**
   * A camera strategy that shakes the camera by the trauma and kicks it back with each shot, if
   * the player wants shake. It goes
   * after the strategy that follows the player and before the one that keeps the camera on the
   * map, so shake never shows past the map's edge.
   *
   * @returns The strategy
   */
  get shake(): CameraStrategy<Feedback> {
    return {
      target: this,
      action: (feedback, camera) => {
        if (!feedback.#preferences.screenShake) {
          return camera.pos;
        }

        const { maxShake, shakeFrequency } = SETTINGS.feel;
        const offset = add(shakeOffset(feedback.#trauma, feedback.#clock, maxShake, shakeFrequency), feedback.#kick);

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
    const { kick, punch } = SETTINGS.feel.guns[gun];

    this.#kickBack(angle, kick);

    if (punch > 0) {
      this.#punchIn(punch);
    }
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
   * A reload finished or was cut short: its sound stops with it, rather than running on over
   * the next shots, such as when a perk makes reloads quicker than their sounds.
   */
  reloadEnd(): void {
    for (const id of Object.values(RELOADS)) {
      this.#mixer.stop(id);
    }
  }

  /**
   * A melee weapon swung.
   *
   * @param melee The melee weapon
   * @param origin Where the swing comes from
   * @param angle The way it swung, in radians
   */
  swing(melee: TMeleeId, origin: TVec, angle: number): void {
    this.#mixer.play("swing");
    this.#fx.swing(melee, origin, angle);
  }

  /**
   * A melee swing landed.
   */
  strike(): void {
    this.#mixer.play("meleeHit");
  }

  /**
   * The player dashed: a whoosh and a burst of dust behind them.
   *
   * @param feet Where they stood
   * @param angle The way they dashed, in radians
   */
  dash(feet: TVec, angle: number): void {
    this.#mixer.play("swing");
    this.#fx.dash(feet, angle);
  }

  /**
   * The player walked: a faint footstep and a puff of dust every stride.
   *
   * @param from Where they stood
   * @param to Where they stand now
   */
  walk(from: TVec, to: TVec): void {
    const walked = strides(this.#stride, distance(from, to), SETTINGS.audio.playerStride);

    this.#stride = walked.carry;

    if (walked.steps > 0) {
      this.#mixer.play("step");
      this.#fx.footstep(to, Math.atan2(to.y - from.y, to.x - from.x));
    }
  }

  /**
   * A zombie took a step: heard only nearby, fainter the farther it is, and bleeding when badly hurt.
   *
   * @param zombie The zombie
   */
  zombieStep(zombie: Zombie): void {
    this.#playAt("zombieStep", zombie.pos);

    // Badly hurt, it bleeds where it goes.
    if (zombie.health / zombie.maxHealth < SETTINGS.gore.bleedingBelow) {
      this.#fx.bleedOnto(zombie);
    }
  }

  /**
   * A zombie broke down under its wounds: its head and flesh burst off, or its legs give out.
   *
   * @param zombie The zombie, as it was
   * @param crippled Whether it lost its legs
   */
  burst(zombie: Zombie, crippled: boolean): void {
    this.#mixer.play("zombieDeath");
    this.#fx.burst(zombie, crippled);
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
      this.#announce(call.name);
    }
  }

  /**
   * A burning zombie took its fire's damage: flames lick off it.
   *
   * @param zombie The zombie
   */
  burning(zombie: Zombie): void {
    this.#fx.burn(zombie);
  }

  /**
   * A beam gun fired: its line burns across the screen.
   *
   * @param from Where it started
   * @param to Where it ended
   * @param color Its color
   */
  beam(from: TVec, to: TVec, color: Color): void {
    this.#fx.beam(from, to, color);
  }

  /**
   * A gun is gathering its charge.
   *
   * @param muzzle Where its barrel ends
   * @param share How far charged, from 0 to 1
   */
  charging(muzzle: TVec, share: number): void {
    this.#fx.charge(muzzle, share);
  }

  /**
   * A grenade was thrown: the swish of the arm.
   *
   * @param from Where it left the hand
   */
  toss(from: TVec): void {
    this.#playAt("swing", from);
  }

  /**
   * A grenade or sensor bomb came down on the ground.
   *
   * @param at Where
   */
  clink(at: TVec): void {
    this.#playAt("casing", at);
  }

  /**
   * A sensor bomb armed: a short beep.
   *
   * @param at Where it lies
   */
  armed(at: TVec): void {
    this.#playAt("menuMove", at);
  }

  /**
   * A prop broke apart.
   *
   * @param position Its middle
   * @param chips The color of its bits, as CSS
   */
  shatter(position: TVec, chips: string): void {
    this.#playAt("boardTear", position);
    this.#fx.shatter(position, Color.fromHex(chips));
  }

  /**
   * A prop was struck, and held.
   *
   * @param position Its middle
   */
  knock(position: TVec): void {
    this.#playAt("board", position);
  }

  /**
   * A gun leveled up: a chime, a ring of its tier's color around the player, and a call.
   *
   * @param position The player's middle
   * @param tone The tier's color
   * @param call What to call out, such as the new level or tier
   */
  upgrade(position: TVec, tone: Color, call: string): void {
    this.#mixer.play("upgrade");
    this.#fx.upgrade(position, tone);
    this.#announce(call);
  }

  /**
   * Calls something out over the game for a moment.
   *
   * @param name What to call
   */
  #announce(name: string): void {
    this.#call = { name, seconds: SETTINGS.feel.callSeconds };
  }

  /**
   * The player was hurt.
   *
   * @param amount The damage
   */
  hurt(amount: number): void {
    this.#post.hurt(amount);
    this.#mixer.play("playerHurt");
    this.#mixer.play("playerVoice");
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

    if (impact === "blast" || impact === "slam") {
      this.#punchIn(SETTINGS.feel.punch.blast);
    }
  }

  /**
   * Knocks the camera back against a shot.
   *
   * @param angle The way the shot went, in radians
   * @param distance How far
   */
  #kickBack(angle: number, distance: number): void {
    this.#kick = { x: this.#kick.x - Math.cos(angle) * distance, y: this.#kick.y - Math.sin(angle) * distance };
  }

  /**
   * Punches the camera in, on top of any punch still settling.
   *
   * @param amount How far, as a share of the zoom
   */
  #punchIn(amount: number): void {
    this.#punch = Math.min(this.#punch + amount, SETTINGS.feel.punch.blast * 1.5);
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
   * @param health The share of health the player has left, which the screen shows when low
   */
  update(real: number, game: number, mood: TMood, alive: number, listener: TVec, health: number): void {
    this.#listener = { x: listener.x, y: listener.y };
    this.#post.update(real, health);
    this.#clock += real;
    this.#hold = Math.max(0, this.#hold - real);
    this.#trauma = decayTrauma(this.#trauma, real, SETTINGS.feel.traumaDecay);

    const kick = smoothDampVec(this.#kick, ZERO, this.#kickVelocity, SETTINGS.feel.kickReturn, real);
    const punch = smoothDamp(this.#punch, 0, this.#punchVelocity, SETTINGS.feel.punchReturn, real);

    this.#kick = kick.value;
    this.#kickVelocity = kick.velocity;
    this.#punch = this.#preferences.screenShake ? punch.value : 0;
    this.#punchVelocity = punch.velocity;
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
    this.#kick = ZERO;
    this.#punch = 0;
  }

  /**
   * Clears blood, numbers, shake and calls for a fresh run.
   */
  reset(): void {
    this.#fx.reset();
    this.#post.reset();
    this.settle();
    this.#hold = 0;
    this.#call = null;
  }
}
