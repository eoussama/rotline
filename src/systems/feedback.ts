import type { TNullable } from "@eoussama/core";
import type { CameraStrategy, Engine, Scene } from "excalibur";
import type { Zombie } from "../actors/characters/zombie";
import type { TSoundId } from "../content/sounds";
import type { TGunId, TMeleeId } from "../content/weapons";
import type { TProjectile } from "../content/zombies";
import type { TDropKind } from "../core/drops";
import type { TMood } from "../core/mix";
import type { TPreferences } from "../core/preferences";
import type { TRandom } from "../core/random";
import type { TVec } from "../core/vec";
import type { TExplosion } from "../fx/fx";
import type { TTracer } from "../fx/gunfire";

import { isDefined } from "@eoussama/core";
import { Color, vec } from "excalibur";

import { COMBO_CALLS } from "../content/combos";
import { PERKS } from "../content/perks";
import { DISTANT } from "../content/sounds";
import { isBoss } from "../content/zombies";
import { addTrauma, comboCall, decayTrauma, holdFor, kickTrauma, shakeOffset, shotTrauma, smoothDamp, smoothDampVec } from "../core/feel";
import { falloff, strides } from "../core/mix";
import { pickWeighted } from "../core/random";
import { add, distance, ZERO } from "../core/vec";
import { Fx } from "../fx/fx";
import { PostFx } from "../fx/post";
import { SETTINGS } from "../settings";
import { Mixer } from "./mixer";



/**
 * The big moments that shake the screen and hold the world still for an instant.
 */
export type TImpact = "blast" | "slam" | "bigKill" | "bossKill" | "pulse" | "thud";

/**
 * How big each moment's stinger is, in steps up from the lowest: a gun's level, a multi-kill, a new
 * tier and a boss felled, and the fall when the run is lost. Combo calls step up by their place in
 * the list.
 */
const STING_STEPS = { level: 1, reveal: 2, multiKill: 3, secondWind: 4, tierUp: 5, boss: 7, fall: -2 } as const;

/**
 * The color of a worn-out defense's bits: dark steel.
 */
const WORN_STEEL = Color.fromHex("#4a4f55");

/**
 * How far a scream's ring races out, and its color.
 */
const SCREAM_RING = 220;
const SCREAM_TINT = Color.fromHex("#d9e6f2");

/**
 * How many kills in how few seconds make a multi-kill.
 */
const MULTI_KILL = { count: 4, seconds: 0.35 } as const;

/**
 * How coins picked up close together climb: semitones a rung, the highest rung, and the most
 * seconds between two coins on the same climb.
 */
const COIN_LADDER = { step: 1, most: 12, gap: 0.45 } as const;

/**
 * How kill sounds climb with the combo: a share of pitch per kill, and the most.
 */
const KILL_CLIMB = { perKill: 0.006, most: 0.3 } as const;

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
const EXPLOSIONS: Readonly<Record<TExplosion, { readonly impact: TNullable<TImpact>; readonly boom: boolean }>> = {
  barrel: { impact: "blast", boom: true },
  bloater: { impact: "blast", boom: true },
  nuke: { impact: "blast", boom: true },
  slam: { impact: "slam", boom: false },
  // Small and often, such as from a fast gun's explosive tips: no shake, and a soft pop.
  pop: { impact: null, boom: false },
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
  /** When the latest kills happened, on the real clock, for multi-kills */
  #kills: readonly number[] = [];
  /** The combo now, which kill sounds climb with */
  #combo = 0;
  /** The rung the coin ladder is on, and when the last coin came */
  #coinRung = 0;
  #lastCoin = -Infinity;
  #groan: number = SETTINGS.audio.groanEvery;
  /** Seconds until the next far-off sound of the town */
  #distant: number = SETTINGS.audio.distant.every;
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
   * @param blocked Whether a point is in a wall, which stops a thrown body
   */
  constructor(engine: Engine, scene: Scene, random: TRandom, preferences: TPreferences, tracers: () => Iterable<TTracer>, blocked: (point: TVec) => boolean) {
    this.#random = random;
    this.#mixer = new Mixer(random);
    this.#fx = new Fx(engine, scene, random, tracers, {
      blocked,
      casing: position => this.#playAt("casing", position),
      slam: (at, speed) => this.#slam(at, speed),
    });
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
   * @param force How hard the hit was against the health it had left
   */
  hit(zombie: Zombie, dealt: number, killed: boolean, travel: TVec | null, force: number): void {
    this.#fx.bleed(zombie, dealt, killed, travel, this.#preferences.damageNumbers, force);

    if (!killed) {
      this.#mixer.play(zombie.kind === "hound" ? "houndHit" : "zombieHit");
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

    if (isDefined(impact)) {
      this.impact(impact);
    }

    // A fiery blast lights up the screen for an instant, but not for those who'd rather it held
    // still; a bloater's acid doesn't.
    if ((kind === "barrel" || kind === "nuke") && this.#preferences.screenShake) {
      this.#post.flash(SETTINGS.post.flash.blast);
    }

    if (boom) {
      this.#mixer.play("explosion");
    }
    else if (kind === "pop") {
      this.#mixer.play("pop", 1, 2);
    }
  }

  /**
   * A hit arced on to another zombie: a crackle of light and sound.
   *
   * @param from Where it left
   * @param to Where it landed
   */
  arc(from: TVec, to: TVec): void {
    this.#fx.arc(from, to);
    this.#mixer.zap();
  }

  /**
   * A zombie spat or threw: a spitter's hawk, or the whoosh of hurled rubble.
   *
   * @param projectile What it threw
   * @param from Where from
   * @param boss Whether a boss threw it, which roars as it does
   */
  hurl(projectile: TProjectile, from: TVec, boss: boolean): void {
    this.#playAt(projectile === "acid" ? "spit" : "swing", from, projectile === "acid" ? 1 : 0.6);

    if (boss) {
      this.roar();
    }
  }

  /**
   * What a zombie threw came down: acid splashes and hisses, rubble crashes in a cloud of dust.
   *
   * @param projectile What it was
   * @param at Where
   * @param radius How far it reaches
   */
  splash(projectile: TProjectile, at: TVec, radius: number): void {
    if (projectile === "acid") {
      this.#fx.splash(at, radius);
      this.#playAt("splat", at);

      return;
    }

    this.#fx.explode("slam", at, radius);
    this.#playAt("pop", at, 0.6);
    this.impact("pulse");
  }

  /**
   * A screamer screamed: a shriek, and a pale ring racing out over the zombies it rouses.
   *
   * @param at Its body
   */
  scream(at: TVec): void {
    this.#playAt("scream", at);
    this.#fx.pulse(at, SCREAM_RING, SCREAM_TINT);
  }

  /**
   * A boss arrived or called for more: a roar, and the ground shakes.
   */
  roar(): void {
    this.#mixer.play("roar");
    this.impact("pulse");
  }

  /**
   * A flame vent burst into flame under a zombie.
   *
   * @param at Where
   * @param radius How far its flames reach
   */
  vent(at: TVec, radius: number): void {
    this.#fx.vent(at, radius);
    this.#playAt("flamethrower", at);
  }

  /**
   * A spike strip or blade trap bit into the zombies in reach: sparks off the steel.
   *
   * @param at Where
   */
  shred(at: TVec): void {
    this.#fx.ricochet(at, { x: 0, y: -1 });
    this.#playAt("meleeHit", at, 1.3);
  }

  /**
   * A defense took a turn for the worse: a clank and a spray of sparks.
   *
   * @param at Where it stands
   */
  dent(at: TVec): void {
    this.#fx.ricochet(at, { x: 0, y: -1 });
    this.#playAt("meleeHit", at, 0.7);
  }

  /**
   * A defense wore out and fell apart in a scatter of steel.
   *
   * @param at Where it stood
   */
  worn(at: TVec): void {
    this.#fx.shatter(at, WORN_STEEL);
    this.#playAt("boardTear", at, 0.8);
  }

  /**
   * Cold took hold of a zombie.
   *
   * @param at Its body
   */
  chilled(at: TVec): void {
    this.#fx.frost(at);
  }

  /**
   * Shows the name and health of the zombie under the mouse.
   *
   * @param zombie The zombie, or `null` with none under it
   */
  hover(zombie: TNullable<Zombie>): void {
    this.#fx.hover(zombie);
  }

  /**
   * A zombie died.
   *
   * @param zombie The zombie
   */
  kill(zombie: Zombie): void {
    const boss = isBoss(zombie.kind);
    const big = zombie.kind === "brute" || boss;

    this.#fx.fall(zombie);
    this.#mixer.play(zombie.kind === "hound" ? "houndDeath" : "zombieDeath", 1, 1 + Math.min(this.#combo * KILL_CLIMB.perKill, KILL_CLIMB.most));

    if (boss) {
      this.impact("bossKill");
      this.#mixer.sting(STING_STEPS.boss);
    }
    else if (big) {
      this.impact("bigKill");
    }

    this.#countKill();
  }

  /**
   * Counts a kill toward a multi-kill: enough of them close together are called out, with a sting,
   * a beat of hit-stop and a punch in.
   */
  #countKill(): void {
    const { count, seconds } = MULTI_KILL;

    this.#kills = [...this.#kills.filter(at => this.#clock - at <= seconds), this.#clock];

    if (this.#kills.length === count) {
      this.#announce("Multi kill");
      this.#mixer.sting(STING_STEPS.multiKill);
      this.impact("bigKill");
      this.#punchIn(SETTINGS.feel.punch.blast * 0.6);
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

    this.#combo = after;

    if (isDefined(call)) {
      this.#announce(call.name);
      this.#mixer.sting(COMBO_CALLS.indexOf(call));
    }
  }

  /**
   * The run's mode ended it, the line held: the round's sting, and the biggest stinger.
   */
  ended(): void {
    this.#mixer.play("roundCleared");
    this.#mixer.sting(STING_STEPS.boss);
  }

  /**
   * A round was cleared: its sting, and a beat of slow motion on the last kill.
   */
  roundCleared(): void {
    this.#mixer.play("roundCleared");
    this.impact("bigKill");
  }

  /**
   * Something was collected. Coins picked up close together climb a scale, so a haul rings out.
   *
   * @param kind What
   */
  collect(kind: TDropKind): void {
    if (kind !== "coin") {
      this.#mixer.play(kind);

      return;
    }

    const { step, most, gap } = COIN_LADDER;

    this.#coinRung = this.#clock - this.#lastCoin <= gap ? Math.min(this.#coinRung + 1, most) : 0;
    this.#lastCoin = this.#clock;
    this.#mixer.play("coin", 1, 2 ** ((this.#coinRung * step) / 12));
  }

  /**
   * The player fell: a falling sting as the world slows.
   */
  fall(): void {
    this.#mixer.sting(STING_STEPS.fall, true);
  }

  /**
   * A zombie's blow landed on the player: a hound snarls as it bites.
   *
   * @param zombie The zombie
   */
  bite(zombie: Zombie): void {
    if (zombie.kind === "hound") {
      this.#playAt("houndBite", zombie.pos);
    }
  }

  /**
   * A reload blasted the zombies around back: a ring in the perk's color and a punchy pop.
   *
   * @param at Where the blast went off
   * @param radius How far it reached
   */
  kickback(at: TVec, radius: number): void {
    this.#fx.pulse(at, radius, Color.fromHex(PERKS.kickback.color));
    this.#mixer.play("pop", 1, 1.6);
    this.impact("pulse");
  }

  /**
   * A killing blow was spared: a bright ring that throws the zombies back, a sting, and the call.
   *
   * @param at Where the player stands
   * @param radius How far the blast reached
   */
  spared(at: TVec, radius: number): void {
    this.#fx.pulse(at, radius, Color.fromHex(PERKS.secondWind.color));
    this.#mixer.sting(STING_STEPS.secondWind);
    this.#mixer.play("explosion", 0.5, 1.4);
    this.#announce("Second wind");
    this.impact("bigKill");
  }

  /**
   * A dash went by in flames: fire licks off the ground behind it.
   *
   * @param at Where the player is
   */
  scorch(at: TVec): void {
    this.#fx.fireTrail(at);
  }

  /**
   * The next round was started early: the bonus rings up like a high coin.
   */
  rushed(): void {
    this.#mixer.play("coin", 1, 1.5);
    this.#mixer.play("buy");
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
   * The mystery box's reel moved on: a tick, rising in pitch as it slows toward the prize.
   *
   * @param at Where the reel shows
   * @param step How far along the reel is
   */
  reelTick(at: TVec, step: number): void {
    this.#playAt("menuMove", at, 1 + step * 0.03);
  }

  /**
   * The mystery box's reel landed on its prize: a flash and a burst of sparks in the box's color,
   * and a sting.
   *
   * @param at Where the prize shows
   * @param color The box's color
   */
  reveal(at: TVec, color: string): void {
    this.#fx.reveal(at, Color.fromHex(color));
    this.#mixer.sting(STING_STEPS.reveal);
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
   * A thrown body slammed into a wall: a thud, and a jolt when it struck hard.
   *
   * @param at Where
   * @param speed How fast it struck
   */
  #slam(at: TVec, speed: number): void {
    this.#playAt("bodySlam", at, 1 + (this.#random() - 0.5) * 0.1);

    if (speed >= SETTINGS.gore.hardSlam) {
      this.impact("thud");
    }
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
   * @param tierUp Whether it reached a new tier, which rings out bigger
   */
  upgrade(position: TVec, tone: Color, call: string, tierUp: boolean): void {
    this.#mixer.play("upgrade");
    this.#mixer.sting(tierUp ? STING_STEPS.tierUp : STING_STEPS.level);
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
   * @param alive How many zombies are alive, who groan now and then, and how many of them are
   * hounds, who bark instead
   * @param alive.zombies Every one alive
   * @param alive.hounds The hounds among them
   * @param listener Where the player stands, who hears everything from there
   * @param health The share of health the player has left, which the screen shows when low
   */
  update(real: number, game: number, mood: TMood, alive: { readonly zombies: number; readonly hounds: number }, listener: TVec, health: number): void {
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

      if (alive.zombies > 0) {
        this.#mixer.play(this.#random() * alive.zombies < alive.hounds ? "houndBark" : "zombieGroan");
      }
    }

    this.#hearTown(real, mood);
  }

  /**
   * Now and then, a far-off sound of the town around, picked to suit the mood. Runs on real time,
   * so the town goes on even while the game is paused.
   *
   * @param real The real time passed
   * @param mood The music's mood
   */
  #hearTown(real: number, mood: TMood): void {
    this.#distant -= real;

    if (this.#distant > 0) {
      return;
    }

    const { every } = SETTINGS.audio.distant;
    const picked = pickWeighted(DISTANT.map(sound => sound.weight[mood]), this.#random);
    const sound = isDefined(picked) ? DISTANT[picked] : undefined;

    this.#distant = every * (1 + this.#random());

    if (isDefined(sound)) {
      this.#mixer.play(sound.id);
    }
  }

  /**
   * Plays a sound somewhere in the world, fainter the farther it is from the player, and not at
   * all out of hearing.
   *
   * @param id The sound
   * @param position Where it happens
   * @param rate How fast it plays: higher sounds higher
   */
  #playAt(id: TSoundId, position: TVec, rate = 1): void {
    const volume = falloff(distance(this.#listener, position), SETTINGS.audio.hearing);

    if (volume > 0.02) {
      this.#mixer.play(id, volume, rate);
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
    this.#kills = [];
    this.#combo = 0;
    this.#coinRung = 0;
  }
}
