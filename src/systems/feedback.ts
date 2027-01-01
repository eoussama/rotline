import type { TNullable } from "@eoussama/core";
import type { BoundingBox, CameraStrategy, Engine, Scene } from "excalibur";
import type { TShot } from "../actors/bullet";
import type { Character } from "../actors/characters/character";
import type { Follower } from "../actors/characters/follower";
import type { Player } from "../actors/characters/player";
import type { Zombie } from "../actors/characters/zombie";
import type { TAbilityEffect } from "../content/abilities";
import type { TBarrelId } from "../content/barrels";
import type { TCallId } from "../content/calls";
import type { TCompanionId } from "../content/companions";
import type { TContractId } from "../content/contracts";
import type { TExplosive } from "../content/explosives";
import type { TPartId } from "../content/getaway";
import type { TModifierId, TModifierSpec } from "../content/modifiers";
import type { TPerkId } from "../content/perks";
import type { TAnnouncerLine, TSoundId } from "../content/sounds";
import type { TSurvivorId, TWho } from "../content/survivors";
import type { TTrapKind } from "../content/traps";
import type { TMeans } from "../content/versus";
import type { TGunId, TMeleeId } from "../content/weapons";
import type { TWeatherSpec } from "../content/weather";
import type { TProjectile, TZombieKind } from "../content/zombies";
import type { TCall, TCallKind } from "../core/callouts";
import type { TCarPart } from "../core/car-parts";
import type { TDropKind, THealKind } from "../core/drops";
import type { TBurst, TCallout } from "../core/feel";
import type { TGaragePick } from "../core/garage";
import type { TFeedLine } from "../core/kill-feed";
import type { TBenchPick, TOwnedGun } from "../core/loadout";
import type { TMood } from "../core/mix";
import type { TPreferences } from "../core/preferences";
import type { TRandom } from "../core/random";
import type { TShade } from "../core/shade";
import type { TWarp, TWarpShape } from "../core/time-warp";
import type { TBox, TVec } from "../core/vec";
import type { TLightning } from "../core/weather";
import type { TExplosion } from "../fx/fx";
import type { TTracer } from "../fx/gunfire";
import type { TDevice } from "../input/player-input";
import type { THit } from "./horde";
import type { TWound } from "./rivals";
import type { TTraffic } from "./wheels";

import { isDefined } from "@eoussama/core";
import { Color, vec } from "excalibur";
import { tierGlow } from "../art/tiers";

import { ABILITIES } from "../content/abilities";
import { COMBO_CALLS, MULTI_KILLS } from "../content/combos";
import { COMPANIONS } from "../content/companions";
import { CONTRACTS } from "../content/contracts";
import { BOUNTY_REWARD } from "../content/elites";
import { EXPLOSIVES } from "../content/explosives";
import { GETAWAY, PARTS } from "../content/getaway";
import { MODIFIERS } from "../content/modifiers";
import { MODS } from "../content/mods";
import { PERKS } from "../content/perks";
import { RACE } from "../content/race";
import { ANNOUNCER, DISTANT } from "../content/sounds";
import { survivorName } from "../content/survivors";
import { tierAt, tierFor } from "../content/tiers";
import { isBoss, ZOMBIES } from "../content/zombies";
import { addCall, callSeconds, hypeDue, NO_CALLS, stepCalls } from "../core/callouts";
import { isHeal } from "../core/drops";
import { addTrauma, beatsBetween, comboCall, countBurst, decayTrauma, kickTrauma, QUIET, shakeOffset, shotTrauma, smoothDamp, smoothDampVec, woundedness } from "../core/feel";
import { points } from "../core/format";
import { easeHeat, fadeKills, heatOf } from "../core/heat";
import { addFall, stepFeed } from "../core/kill-feed";
import { gunName, levelBrings, levelOf } from "../core/loadout";
import { falloff, strides } from "../core/mix";
import { perkName, perkRank } from "../core/perks";
import { pickWeighted } from "../core/random";
import { fadeToward } from "../core/see-through";
import { stepWarps, warp, warpDepth, warpedSpeed } from "../core/time-warp";
import { add, distance, ZERO } from "../core/vec";
import { boltGlow, NO_LIGHTNING, stepLightning } from "../core/weather";
import { inOrder, inSentence, t } from "../core/words";
import { Fx } from "../fx/fx";
import { HitMarks } from "../fx/hit-marks";
import { PostFx } from "../fx/post";
import { passWorldTime } from "../fx/world-time";
import { SETTINGS } from "../settings";
import { Attacks } from "./attacks";
import { Mixer } from "./mixer";
import { Rumble } from "./rumble";
import { Wheels } from "./wheels";



/**
 * The big moments that shake the screen and hold the world still for an instant.
 */
export type TImpact = "blast" | "slam" | "bigKill" | "bossKill" | "pulse" | "thud";

/**
 * How big each piece of good news is, in steps up the scale its chord climbs from: a gun's level, a
 * goal met, the box's prize, the ability ready, a round cleared, a second wind, a gun's new tier,
 * something unlocked, and a boss felled or a run seen through.
 */
const CHEERS = { level: 0, goal: 1, reveal: 1, ability: 2, cleared: 2, secondWind: 3, tierUp: 4, unlock: 5, boss: 6 } as const;

/**
 * How high each dark moment's stab is, in steps from its root: a boss arriving, the run lost, a new
 * threat or a round's twist, and the survivor's own ability let go.
 */
const STABS = { arrival: -3, fall: -1, twist: 0, ability: 4 } as const;

/**
 * The notes of each call to the team, in semitones from its first: up for "over here", back and forth for help,
 * and settling down for thanks.
 */
const CALL_NOTES: Readonly<Record<TCallId, readonly number[]>> = { here: [0, 7], help: [7, 3, 7, 3], thanks: [7, 4, 0] };

/**
 * The ring under someone who's back on their feet: how far it reaches, and its color.
 */
const UP_AGAIN = { radius: 70, color: Color.fromHex("#8fe39a") } as const;

/**
 * The ring under someone who got through a checkpoint: how far it reaches, and its color.
 */
const GATE = { radius: 130, color: Color.fromHex("#f2c230") } as const;

/**
 * How much each of the announcer's lines matters: one said while a line that matters as much or
 * more is still being said is left unsaid, and one that matters more cuts it off.
 */
const SAYING: Readonly<Record<TAnnouncerLine, number>> = {
  start: 1,
  firstBlood: 1,
  rampage: 2,
  dominating: 3,
  unstoppable: 4,
  finalStand: 5,
  lastManStanding: 6,
  elimination: 3,
  annihilation: 4,
  eradication: 5,
  targetLocked: 5,
  payback: 6,
  enemyEliminated: 8,
  missionFailed: 9,
  missionAccomplished: 9,
  gameOver: 9,
};

/**
 * The color a claimed bounty bursts in.
 */
const BOUNTY_GOLD = Color.fromHex("#ffd700");

/**
 * The color healing glows: a fresh, clean green.
 */
const HEAL_GREEN = Color.fromHex("#6fe08a");

/**
 * The color of the sparks that fly from a supply chest: the green of its glow.
 */
const SUPPLY_GREEN = Color.fromHex("#9fd46a");

/**
 * The color of what's collected without a tint of its own, such as ammo: warm white.
 */
const COLLECT_GLINT = Color.fromHex("#fff2c8");

/**
 * The ring round a car a repair station did something for, as its light.
 */
const GARAGE_GLOW = Color.fromHex("#7fd0c0");

/**
 * The color of a worn-out defense's bits: dark steel.
 */
const WORN_STEEL = Color.fromHex("#4a4f55");

/**
 * How coins picked up close together climb: semitones a rung, the highest rung, and the most
 * seconds between two coins on the same climb.
 */
const COIN_LADDER = { step: 1, most: 12, gap: 0.45 } as const;

/**
 * What an animal that came along can be heard doing, and with which sound.
 */
const COMPANION_SOUNDS = { bit: "pugBite", came: "pugBark", fell: "pugDeath", fetched: "pugBark" } as const satisfies Record<string, TSoundId>;

/**
 * What an animal that came along can be heard doing.
 */
type TCompanionNews = keyof typeof COMPANION_SOUNDS;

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
  burstRifle: "reloadRifle",
  sweeper: "reloadShotgun",
  sniper: "reloadRifle",
  rocketLauncher: "reloadShotgun",
  minigun: "reloadRifle",
  ripper: "reloadShotgun",
  cryoGun: "reloadSmg",
  arcCaster: "reloadSmg",
  vortex: "reloadShotgun",
};

/**
 * The shake and hit-stop each explosion brings, whether it booms, how hard its shockwave bends the
 * screen, and whether it lights the screen up.
 */
const EXPLOSIONS: Readonly<Record<TExplosion, { readonly impact: TNullable<TImpact>; readonly boom: boolean; readonly wave: number; readonly flash: boolean }>> = {
  barrel: { impact: "blast", boom: true, wave: 1, flash: true },
  // A bloater's acid bursts wetly: no flash.
  bloater: { impact: "blast", boom: true, wave: 0.6, flash: false },
  car: { impact: "blast", boom: true, wave: 1.35, flash: true },
  nuke: { impact: "blast", boom: true, wave: 1, flash: true },
  slam: { impact: "slam", boom: false, wave: 0.7, flash: false },
  // Small and often, such as from a fast gun's explosive tips: no shake, and a soft pop.
  pop: { impact: null, boom: false, wave: 0, flash: false },
};

/**
 * The color of bullets fired in a ring.
 */
const WHITE_HOT = "#ffe2a8";

/**
 * How brightly guns light up the town for players who turned screen shake off, whose screen
 * shouldn't flicker.
 */
const STILL_GLARE = 0.4;

/**
 * Seconds a shot's flash shows what a dark round hides.
 */
const GLARE_SECONDS = 0.14;

/**
 * Seconds a chainsaw's motor labors after its teeth last bit.
 */
const BITE_SECONDS = 0.14;

/**
 * How far off the boat's engine is heard, in world units: well past anything else, to find it by.
 */
const ENGINE_HEARD = 420;

/**
 * How far off a burst hydrant's water is heard, in world units.
 */
const GUSH_HEARD = 460;

/**
 * The least seconds between two clanks off a car.
 */
const CLANK_GAP = 0.07;

/**
 * How hard a car's crash hits at its worst: the thump under it, and how much it shakes the screen, at the least and most.
 */
const CRASH = { thump: 0.8, shape: { from: 120, to: 34, seconds: 0.28 }, trauma: { least: 0.14, most: 0.5 } } as const;

/**
 * How a car running into a zombie feels: how much it shakes the screen for how hard, and seconds between two thuds, so
 * a crowd is a rumble and not a blare.
 */
const MOWN = { trauma: { least: 0.05, most: 0.2 }, gap: 0.06 } as const;

/**
 * How dark smoke draws in round the player once it has all their breath, from 0 to 1.
 */
const CHOKED = 0.55;

/**
 * How loud a fire crackles right by the player, from 0 to 1, and how far off it's heard, in world units.
 */
const HEARTH = { level: 0.9, reach: 260 } as const;

/**
 * Seconds between the sounds of what goes off many times a second, such as a row of fire jets.
 */
const JET_GAP = 0.32;

/**
 * Seconds a call takes to leave the screen, at the end of its time.
 */
const CALL_EXIT = 0.22;

/**
 * The moments that take the world into slow motion.
 */
type TMoment = keyof typeof SETTINGS.feel.slowMotion;

/**
 * What the feedback asks of the world: the bullets in flight, for their streaks, whether a point is
 * in a wall, which stops a thrown body, and where everyone who throws a shadow stands.
 */
export interface TFeedbackWorld {
  readonly tracers: () => Iterable<TTracer>;
  readonly blocked: (point: TVec) => boolean;
  /** What light meets at a point */
  readonly shade: (point: TVec) => TShade;
  /** The base of the bigger prop standing at a point, or `null` with none there */
  readonly baseAt: (point: TVec) => TNullable<TBox>;
  readonly bodies: () => Iterable<{ readonly pos: TVec }>;
}

/**
 * How long the gray of someone's end takes to lift off the town as they look around it, in seconds.
 */
const CLEARS = 0.5;

/**
 * What the scene tells the feedback each frame.
 */
export interface TFeedbackScene {
  /** Whether the game is paused, which silences all but the menu */
  readonly paused: boolean;
  /** Whether the world stands still behind the pause menu, the cards or the results, and its weather with it */
  readonly still: boolean;
  /** Whether the player looks around the town once it's all over, with nothing of how they fell left over it */
  readonly cleared: boolean;
  /** What the player plays with, which may vibrate */
  readonly device: TDevice;
  /** Where the gun in hand's barrel ends, while one is out */
  readonly muzzle: TNullable<TVec>;
  /** Whether a chainsaw is running */
  readonly sawing: boolean;
  /** How fast a spinning gun's barrels turn, from 0, still, to 1 */
  readonly spin: number;
  /** The weather over the town */
  readonly weather: TWeatherSpec;
  /** The music's mood */
  readonly mood: TMood;
  /** How many zombies are alive, who groan now and then, and how many of them are hounds, who bark instead */
  readonly alive: { readonly zombies: number; readonly hounds: number };
  /** Where the player stands, who hears everything from there */
  readonly listener: TVec;
  /** The share of health the player has left, which the screen and the speakers show when low */
  readonly health: number;
  /** Whether a round is being fought, which the fight's heat runs in */
  readonly fighting: boolean;
  /** How many zombies are close to the player */
  readonly near: number;
  /** Whether a boss is out */
  readonly boss: boolean;
  /** How far the combo multiplier has climbed toward its most, from 0 to 1 */
  readonly combo: number;
  /** Whether the game runs on, so what's called out can be read, and whether a round's title is up instead */
  readonly calling: boolean;
  readonly titled: boolean;
  /** What the camera sees, in world units */
  readonly view: BoundingBox;
  /** The modifier the round being fought comes with, which tints and darkens the town, or `null` */
  readonly modifier: TNullable<TModifierSpec>;
  /** Where the player's light shines from, for a dark round, and how much farther than usual */
  readonly light: TVec;
  readonly sight: number;
  /** How much of the player's breath smoke has taken, from 0 to 1 */
  readonly choking: number;
  /** How far off the nearest fire burns, or `Infinity` */
  readonly fire: number;
  /** The boat's engine: how hard it runs, from 0 to 1, and where, or `null` without a boat */
  readonly engine: TNullable<{ readonly power: number; readonly at: TVec }>;
  /** The cars on the go */
  readonly traffic: TTraffic;
  /** The water shooting out of burst hydrants: how hard, from 0 to 1, and where */
  readonly gushing: readonly { readonly power: number; readonly at: TVec }[];
}

/**
 * Turns what happens in a fight into what the player sees, hears and feels: effects, sounds,
 * screen shake, hit-stop and combo calls. Each honors the player's preferences.
 */
export class Feedback {
  readonly #random: TRandom;
  readonly #mixer: Mixer;
  readonly #fx: Fx;
  readonly #attacks: Attacks;
  readonly #wheels: Wheels;
  readonly #hits: HitMarks;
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
  /** The hit-stops and slow motion slowing the world now */
  #warps: TWarp[] = [];
  /** Real seconds until slow motion lets go, when time sweeps back up */
  #release = 0;
  /** Real seconds the black bars stay over the screen */
  #bars = 0;
  /** Whether what's shown now is someone else's doing, which is seen and heard but never felt */
  #elsewhere = false;
  /**
   * Whether others play along, whose world can't stop for one player's blow: only moments they all share, such
   * as a round's last kill, slow it then
   */
  together = false;
  /** What the player feels in their hands */
  readonly #rumble = new Rumble();
  /** Whether the player is falling, which holds the world slow and the bars over it */
  #falling = false;
  /** How far what hung over the screen as they fell has lifted, from 0 to 1 */
  #cleared = 0;
  /** What's called out in the middle of the screen, one thing at a time */
  #calls = NO_CALLS;
  /** Who felled whom of late, in a match */
  #feed: readonly TFeedLine[] = [];
  /** How much the announcer's line being said matters, and until when it's said, on the real clock */
  #saying = { weight: 0, until: -Infinity };
  /** Whether this run has had its first kill, which the announcer calls */
  #blooded = false;
  /** Jolts timed to land on the beats of what's playing, such as the drums of a round starting: when each lands, on the real clock, and how hard */
  #jolts: { readonly at: number; readonly trauma: number }[] = [];
  /** The latest kills, on the real clock, for bursts of kills */
  #burst: TBurst = QUIET;
  /** Kills lately, fading, for the fight's heat */
  #recent = 0;
  /** How hot the fight runs, from 0 to 1 */
  #heat = 0;
  /** Where the latest kill fell, for the slow motion that ends a round */
  #lastKill: TVec = ZERO;
  /** When each sound that comes in streams last played, on the real clock */
  readonly #played = new Map<string, number>();
  /** When the player last fired */
  #lastShot = -Infinity;
  /** When a chainsaw last bit into something */
  #lastBite = -Infinity;
  /** The combo now, which kill sounds climb with */
  #combo = 0;
  /** The rung the coin ladder is on, and when the last coin came */
  #coinRung = 0;
  #lastCoin = -Infinity;
  #groan: number = SETTINGS.audio.groanEvery;
  #lightning: TLightning = NO_LIGHTNING;
  /** Thunder on its way from the last bolt */
  #thunder: TNullable<{ seconds: number; readonly loud: number }> = null;
  /** Seconds until the next far-off sound of the town */
  #distant: number = SETTINGS.audio.distant.every;
  /** Where the player stands, who hears everything from there */
  #listener: TVec = { x: 0, y: 0 };
  /** How far into the player's next stride they are */
  readonly #strides: number[] = [];

  /**
   * Creates the feedback.
   *
   * @param engine The engine, for WebGL effects
   * @param scene The scene effects are drawn in
   * @param random The random generator
   * @param preferences The player's preferences
   * @param world What it asks of the world
   */
  constructor(engine: Engine, scene: Scene, random: TRandom, preferences: TPreferences, world: TFeedbackWorld) {
    this.#random = random;
    this.#mixer = new Mixer(random);
    this.#fx = new Fx(engine, scene, random, world.tracers, {
      blocked: world.blocked,
      shade: world.shade,
      baseAt: world.baseAt,
      bodies: world.bodies,
      casing: position => this.#playAt("casing", position),
      slam: (at, speed) => this.#slam(at, speed),
    });
    this.#attacks = new Attacks({
      fx: this.#fx,
      synth: () => this.#mixer.synth,
      play: (id, volume, rate) => {
        if (volume > 0.02) {
          this.#mixer.play(id, volume, rate);
        }
      },
      // Someone else's doing is faded as a whole already.
      heard: (at, reach) => (this.#elsewhere ? 1 : this.#heard(at, reach)),
      shake: trauma => this.#shake(trauma),
      random,
    });
    this.#wheels = new Wheels({ fx: this.#fx, synth: () => this.#mixer.synth, heard: (at, reach) => this.#heard(at, reach), random });
    this.#hits = new HitMarks(scene);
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
    this.#post.useVision(preferences.colorVision);
    this.#rumble.on = preferences.vibration;
  }

  /**
   * How fast the world runs under hit-stops and slow motion.
   *
   * @returns The speed, from 0 for stopped to 1 for full speed
   */
  get timeScale(): number {
    return warpedSpeed(this.#warps);
  }

  /**
   * How hot the fight runs, for the HUD to show.
   *
   * @returns The heat, from 0 to 1
   */
  get heat(): number {
    return this.#heat;
  }

  /**
   * The call on screen, if any.
   *
   * @returns The call, or `null`
   */
  get call(): TNullable<TCallout> {
    const { up } = this.#calls;

    return up ? { name: up.call.name, detail: up.call.detail, tier: up.call.tier, color: up.call.color, id: up.id, leaving: up.seconds >= callSeconds(up.call, SETTINGS.calls) - CALL_EXIT } : null;
  }

  /**
   * How much the last shot's flash still lights the street, for what the dark hides.
   *
   * @returns The light, from 0 to 1
   */
  get glare(): number {
    return Math.max(0, 1 - (this.#clock - this.#lastShot) / GLARE_SECONDS);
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
   * Shows what someone else did, or what happened out of the player's sight: it's seen where it is and heard
   * from there, but shakes nothing, slows nothing, and isn't called out.
   *
   * @param at Where it happened
   * @param act Shows it
   */
  across(at: TVec, act: () => void): void {
    this.#elsewhere = true;

    try {
      this.#mixer.fade(this.#heard(at), act);
    }
    finally {
      this.#elsewhere = false;
    }
  }

  /**
   * Plays a sound effect.
   *
   * @param id The sound
   */
  sound(id: TSoundId): void {
    this.#mixer.play(id);

    // What was paid for clicks in the hand.
    if (!this.#elsewhere && (id === "buy" || id === "upgrade")) {
      this.#rumble.feel(SETTINGS.feel.rumble.buy);
    }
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

    if (!this.#elsewhere) {
      const shook = shotTrauma(damage, pellets, perDamage, maxShotTrauma);

      this.#lastShot = this.#clock;
      this.#trauma = kickTrauma(this.#trauma, shook);
      this.#rumble.kick(shook / maxShotTrauma);
    }

    const { kick, punch, report } = SETTINGS.feel.guns[gun];

    if (report > 0) {
      this.#mixer.synth?.gunshot(report);
    }

    if (gun === "rocketLauncher") {
      this.#mixer.synth?.whoosh(false, 0.7, 1.1);
    }

    this.#kickBack(angle, kick);

    if (punch > 0) {
      this.#punchIn(punch);
    }
  }

  /**
   * A rocket flew on, on its fire and smoke.
   *
   * @param at Where it is
   * @param angle The way it flies, in radians
   */
  rocket(at: TVec, angle: number): void {
    this.#fx.rocket(at, angle);
  }

  /**
   * Checks whether a sound that comes in streams can play again, and counts it as played if so.
   *
   * @param sound Which
   * @param gap The least seconds between two of it
   * @returns Whether it can
   */
  #due(sound: string, gap: number): boolean {
    if (this.#clock - (this.#played.get(sound) ?? -Infinity) < gap) {
      return false;
    }

    this.#played.set(sound, this.#clock);

    return true;
  }

  /**
   * Rings a critical hit's bell, but not for every one in a stream of them.
   */
  #ding(): void {
    if (this.#due("crit", SETTINGS.feel.tickGap)) {
      this.#mixer.synth?.crit();
    }
  }

  /**
   * Sparks and rings as a hit glances off armor.
   *
   * @param at Where
   * @param travel The way the hit went
   */
  #clank(at: TVec, travel: TVec): void {
    if (this.#due("clang", SETTINGS.feel.tickGap)) {
      this.#fx.deflect(at, travel);
      this.#mixer.synth?.clang();
    }
  }

  /**
   * A zombie was hit.
   *
   * @param zombie The zombie
   * @param hit How the hit landed
   */
  hit(zombie: Zombie, hit: THit): void {
    const { killed, travel, force, critical, armored } = hit;

    this.#fx.bleed(zombie, hit, this.#preferences.damageNumbers && !this.#elsewhere);

    if (critical) {
      this.#fx.critical(zombie.bodyCenter);
      this.#ding();
    }

    if (armored && travel && !killed) {
      this.#clank(zombie.bodyCenter, travel);
    }

    if (!killed) {
      const { least, most } = SETTINGS.feel.squash;

      this.#mixer.play(zombie.kind === "hound" ? "houndHit" : "zombieHit");
      zombie.squash(Math.min(most, least + (most - least) * force));

      return;
    }

    // A kill that bursts the whole body lands with a jolt.
    if (force >= SETTINGS.gore.overkill) {
      const { stop, trauma } = SETTINGS.feel.overkill;

      this.#stop(stop);
      this.#shake(trauma);
      this.#fx.pop(zombie.bodyCenter);
    }
  }

  /**
   * One of the player's own shots struck a zombie: a tick for a bullet's hit, a crunch for a kill,
   * and for the heavy guns a beat of hit-stop on the kill. Both climb with the combo. A stream of
   * flame licks too often to tick.
   *
   * @param killed Whether it killed
   * @param shot What the shot carried
   * @param _critical Whether it was a critical hit, which only the mark where the player aims shows
   */
  confirm(killed: boolean, shot: TShot, _critical = false): void {
    const synth = this.#mixer.synth;
    const pitch = 1 + Math.min(this.#combo * KILL_CLIMB.perKill, KILL_CLIMB.most);
    const { weight, stop } = SETTINGS.feel.guns[shot.gun];
    const { tickGap, crunchGap } = SETTINGS.feel;

    if (!killed) {
      if (shot.kind === "bullet" && this.#due("tick", tickGap)) {
        synth?.tick(pitch * (1 + (this.#random() - 0.5) * 0.06));
      }

      return;
    }

    if (this.#due("crunch", crunchGap)) {
      synth?.crunch(weight, pitch);
    }

    this.#stop(stop);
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
   * A melee swing landed: a meaty crack, a jolt and a beat of hit-stop, so every blow is felt.
   *
   * @param critical Whether any of it landed a critical hit, which stops longer
   */
  strike(critical: boolean): void {
    const { stop, trauma } = SETTINGS.feel.strike;

    this.#mixer.play("meleeHit");
    this.#mixer.synth?.crunch(0.8, 0.85 + this.#random() * 0.1);
    this.#stop(critical ? stop * 1.6 : stop);
    this.#shake(critical ? trauma * 1.5 : trauma);
  }

  /**
   * A frozen body burst into shards.
   *
   * @param at Where
   * @param radius How far they fly
   */
  shattered(at: TVec, radius: number): void {
    this.#fx.shards(at, radius);
    this.#playAt("boardTear", at, 1.9);
    this.#mixer.synth?.crit();
  }

  /**
   * A hammer's blow shook the ground.
   *
   * @param at Where
   * @param radius How far
   */
  quake(at: TVec, radius: number): void {
    this.#fx.quake(at, radius);
    this.#mixer.synth?.boom(0.4);
    this.impact("pulse");
  }

  /**
   * A chainsaw cut once: blood and sparks back over it, and a shudder in the hands.
   *
   * @param tip Where its teeth are
   * @param angle The way it points, in radians
   * @param bit Whether they bit
   */
  sawed(tip: TVec, angle: number, bit: boolean): void {
    const { stop, trauma } = SETTINGS.feel.sawing;

    this.#fx.saw(tip, angle, bit);

    if (bit && !this.#elsewhere) {
      this.#lastBite = this.#clock;
      this.#rumble.kick(trauma);
      this.#stop(stop);
      this.#trauma = Math.max(this.#trauma, trauma);
    }
  }

  /**
   * A zombie set off on a charge.
   *
   * @param zombie The zombie
   */
  charged(zombie: Zombie): void {
    this.#attacks.charged(zombie);
  }

  /**
   * A charge ended against something that didn't give, or someone.
   *
   * @param zombie The zombie
   */
  crashed(zombie: Zombie): void {
    this.#attacks.crashed(zombie);
  }

  /**
   * A zombie sprang into the air.
   *
   * @param zombie The zombie
   */
  leapt(zombie: Zombie): void {
    this.#attacks.leapt(zombie);
  }

  /**
   * A zombie came down from its leap.
   *
   * @param zombie The zombie
   */
  landed(zombie: Zombie): void {
    this.#attacks.landed(zombie);
  }

  /**
   * A zombie was called up from the ground.
   *
   * @param at Where
   * @param kind Which
   */
  raised(at: TVec, kind: TZombieKind): void {
    this.#attacks.raised(at, kind);
  }

  /**
   * A boss called others to it.
   *
   * @param zombie The boss
   */
  bellow(zombie: Zombie): void {
    this.#attacks.bellow(zombie);
  }

  /**
   * Shows the special attacks being readied and under way for a frame.
   *
   * @param zombies The zombies
   * @param seconds The frame time
   */
  menace(zombies: readonly Zombie[], seconds: number): void {
    this.#attacks.update(zombies, seconds);
  }

  /**
   * Shows what a zombie threw in flight for a frame.
   *
   * @param acid Whether it's acid
   * @param at Where it is
   * @param seconds The frame time
   */
  flying(acid: boolean, at: TVec, seconds: number): void {
    this.#attacks.flying(acid, at, seconds);
  }

  /**
   * A vortex drags the air in around it, humming as it opens.
   *
   * @param at Where
   * @param radius How far it reaches
   * @param share How near it is to closing, from 0 to 1
   */
  swirl(at: TVec, radius: number, share: number): void {
    this.#fx.swirl(at, radius, share);

    if (share < 0.1) {
      this.#mixer.synth?.whoosh(true, 0.9, 0.7);
    }
  }

  /**
   * A boombox thumped, luring the dead.
   *
   * @param at Where
   */
  thump(at: TVec): void {
    const loudness = this.#heard(at);

    this.#fx.thump(at);

    if (loudness > 0) {
      this.#mixer.synth?.boom(0.22 * loudness);
    }
  }

  /**
   * A turret fired: a flash at its muzzle, and a shot quieter than the player's own.
   *
   * @param muzzle Where its muzzle is
   * @param angle The way it fired, in radians
   */
  sentry(muzzle: TVec, angle: number): void {
    this.#fx.sentry(muzzle, angle);
    this.#playAt("smg", muzzle, 1.35, 0.4);
  }

  /**
   * A trap built into the street shot up a jet of flame or coolant.
   *
   * @param kind The trap
   * @param at Where
   */
  jet(kind: TTrapKind, at: TVec): void {
    const cold = kind === "frost";

    this.#fx.jet(at, cold);

    if (this.#due("jet", JET_GAP)) {
      this.#playAt("flamethrower", at, cold ? 1.9 : 1, 0.7);
    }
  }

  /**
   * A barrel burst and spilled what was in it.
   *
   * @param kind What was in it
   * @param at Where
   * @param radius How far it runs
   */
  spilled(kind: TBarrelId, at: TVec, radius: number): void {
    this.#fx.spilled(kind, at, radius);
    this.#playAt("boardTear", at, 0.7);

    switch (kind) {
      case "fuel":

      case "gas":
        this.impact("pulse");
        this.#playAt("pop", at, 0.55, 1.6);
        this.#playAt("flamethrower", at, 0.7, 2);
        break;

      case "frost":
        this.#playAt("flamethrower", at, 1.9, 2);
        break;

      case "hydrant":
        this.impact("pulse");
        this.#mixer.synth?.clang(this.#heard(at, GUSH_HEARD));
        this.#playAt("pop", at, 0.7, 2.2);
        this.#playAt("splat", at, 0.6, 1.4);
        break;

      default:
        this.#playAt("splat", at, kind === "sticky" ? 0.7 : 1, 1.3);
    }
  }

  /**
   * The rain put a fire out before it took: a hiss of steam.
   *
   * @param at Where
   */
  doused(at: TVec): void {
    this.#fx.steamed(at, 10);
    this.#playAt("flamethrower", at, 2.4, 0.8);
  }

  /**
   * Something on fire around town flickered.
   *
   * @param at Where its flames start
   * @param ground The ground they burn over
   */
  flicker(at: TVec, ground: TVec): void {
    this.#fx.flicker(at, ground);
  }

  /**
   * A shot or a blow landed on a car: a dull clank of its panels, though not for every shot in a stream of them.
   *
   * @param at Its middle
   */
  clanked(at: TVec): void {
    if (this.#due("car", CLANK_GAP)) {
      this.#playAt("meleeHit", at, 0.55 + this.#random() * 0.1, 0.55);
    }
  }

  /**
   * A car ran into something: a heavy crump of its panels, felt by whoever's at its wheel.
   *
   * @param at Where they touched
   * @param hard How hard, from 0 to 1
   */
  crunched(at: TVec, hard: number): void {
    const loud = 0.5 + 0.5 * hard;

    this.#fx.crunched(at, hard);
    this.#playAt("bodySlam", at, 0.62 + this.#random() * 0.08, loud);
    this.#playAt("meleeHit", at, 0.42 + this.#random() * 0.06, loud);
    this.#mixer.synth?.thump(CRASH.thump * hard * (this.#elsewhere ? 1 : this.#heard(at)), CRASH.shape);
    this.#shake(CRASH.trauma.least + (CRASH.trauma.most - CRASH.trauma.least) * hard);
    this.#punchIn(SETTINGS.feel.punch.blast * 0.5 * hard);
  }

  /**
   * A car ran into a zombie: a wet thud off its bumper, felt by whoever's at its wheel.
   *
   * @param at The zombie's body
   * @param hard How hard, from 0 to 1
   */
  ranOver(at: TVec, hard: number): void {
    if (this.#due("mown", MOWN.gap)) {
      this.#playAt("bodySlam", at, 0.85 + this.#random() * 0.2, 0.35 + 0.45 * hard);
      this.#shake(MOWN.trauma.least + (MOWN.trauma.most - MOWN.trauma.least) * hard);
    }
  }

  /**
   * A car caught fire under its hood.
   *
   * @param at Where its flames start
   * @param ground The ground they burn over
   */
  caughtFire(at: TVec, ground: TVec): void {
    this.#fx.kindle(at, ground);
    this.#playAt("flamethrower", at, 0.7, 1.4);
  }

  /**
   * A battered car smoked.
   *
   * @param at Where its smoke comes out
   * @param thick Whether it's on fire
   */
  smoked(at: TVec, thick: boolean): void {
    this.#fx.smolder(at, thick);
  }

  /**
   * A burned-out wreck steamed in the rain.
   *
   * @param at Where
   */
  steamed(at: TVec): void {
    this.#fx.steamed(at, 1);
  }

  /**
   * The boat's engine puffed.
   *
   * @param at Where its smoke comes out
   */
  chugged(at: TVec): void {
    this.#fx.chug(at, 2);
  }

  /**
   * The boat churned up the water behind it.
   *
   * @param at Where
   */
  washed(at: TVec): void {
    this.#fx.wash(at);
  }

  /**
   * A part went onto the boat: it's bolted down in a few sparks, and what's next is called.
   *
   * @param at Where
   * @param part Which
   * @param left How many parts are still missing
   */
  fitted(at: TVec, part: TPartId, left: number): void {
    this.#fx.ricochet(at, { x: 0, y: -1 });
    this.#playAt("meleeHit", at, 0.75);
    this.#playAt("board", at, 0.85);
    this.#announce("word", t("{name} fitted", { name: PARTS[part].title }), left === 0 ? 2 : 1, left === 0 ? t("Start the engine") : t("{count} to go", { count: left }), { shown: () => this.#mixer.synth?.cheer(left === 0 ? CHEERS.cleared : CHEERS.goal) });
  }

  /**
   * Someone got through a checkpoint in a race: a ring runs out from them, and for whoever did, it's called with the
   * time it put on the clock.
   *
   * @param at Where
   * @param passed How many that makes
   * @param gained The seconds it put on the clock, if it was the first to get there
   */
  gate(at: TVec, passed: number, gained: number): void {
    this.#fx.pulse(at, GATE.radius, GATE.color);

    if (!this.#elsewhere && passed < RACE.legs) {
      this.#announce("word", t("Checkpoint {count} of {all}", { count: passed, all: RACE.legs - 1 }), 1, gained > 0 ? t("+{seconds} seconds", { seconds: Math.round(gained) }) : null, { shown: () => this.#mixer.synth?.cheer(CHEERS.goal) });
    }
  }

  /**
   * The boat's engine turned over: it coughs black smoke, and the dead hear it.
   *
   * @param at Where its smoke comes out
   */
  engineStarted(at: TVec): void {
    this.#fx.chug(at, 14);
    this.#mixer.synth?.boom(0.7);
    this.#roar();
    this.#announce("word", t("Engine warming up"), 2, t("They heard it. Stay by the boat"), { shown: () => this.#mixer.synth?.sting(STABS.twist, true) });
  }

  /**
   * The boat's engine is warm.
   */
  engineWarm(): void {
    this.#announce("alarm", t("Ready to sail"), 3, t("Get on board"), { shown: () => this.#mixer.synth?.cheer(CHEERS.tierUp) });
  }

  /**
   * Someone got on the boat, which now waits a while for the rest.
   *
   * @param at Where they got on from
   * @param who Who
   */
  boarded(at: TVec, who: TWho): void {
    this.#playAt("board", at, 0.7);

    if (this.#elsewhere) {
      this.#callOut("reply", t("{name} is on board", { name: survivorName(...who) }), 0, null);
    }
  }

  /**
   * The boat cast off: the engine opens up, and for whoever's on it the run's end plays out under the bars.
   *
   * @param at Where its smoke comes out
   * @param aboard Whether the player is on it, rather than left behind
   */
  castOff(at: TVec, aboard: boolean): void {
    this.#fx.chug(at, 10);
    this.#playAt("board", at, 0.7);
    this.#mixer.synth?.whoosh(true, 0.9, 0.5);

    if (!aboard) {
      this.#announce("alarm", t("Left behind"), 3, t("The boat went without you"), { shown: () => this.#mixer.synth?.sting(STABS.fall, true) });

      return;
    }

    this.#mixer.synth?.cheer(CHEERS.secondWind);
    this.#bars = Math.max(this.#bars, GETAWAY.sail.seconds);
    // Whatever was being called, such as to get on board, is behind them now.
    this.#calls = NO_CALLS;
  }

  /**
   * The survivor's ability filled up.
   */
  abilityReady(): void {
    this.#mixer.synth?.cheer(CHEERS.ability);
  }

  /**
   * The survivor let their ability go: a boom, a ring in its color rolls out, and what it does shows. The HUD says its
   * name.
   *
   * @param survivor Whose it is
   * @param effect What it does
   * @param at Where
   */
  ability(survivor: TSurvivorId, effect: TAbilityEffect, at: TVec): void {
    const tint = Color.fromHex(ABILITIES[survivor].color);
    const reach = effect.kind === "heal" || effect.kind === "fire" || effect.kind === "stun" ? effect.radius : 110;

    this.#mixer.synth?.boom(0.9);
    this.#mixer.synth?.sting(STABS.ability);
    this.#mixer.duck(0.7);
    this.#fx.pulse(at, reach, tint);
    this.#bend(at, 0.9);
    this.#split(0.6);
    this.#punchIn(SETTINGS.feel.punch.blast * 1.4);
    this.impact("bigKill");

    if (effect.kind === "fire") {
      this.#fx.backdraft(at, effect.radius);
      this.#mixer.play("explosion");
    }

    if (effect.kind === "stun") {
      this.#fx.pulse(at, reach * 0.6, tint);
      this.#playAt("scream", at, 0.6);
    }

    if (effect.kind === "heal") {
      this.#mixer.synth?.heal(1, false);
      this.#fx.mend(at, 40);
      this.#glow(1);
    }

    if (effect.kind === "slow") {
      this.#mixer.synth?.whoosh(false, 0.8, 1);
    }
  }

  /**
   * What the ability did for a while is over.
   */
  abilityOver(): void {
    this.#mixer.synth?.whoosh(true, 0.4, 0.5);
  }

  /**
   * A ring of bullets burst out of the player.
   *
   * @param at Where
   */
  volley(at: TVec): void {
    this.#fx.pulse(at, 60, Color.fromHex(WHITE_HOT));
    this.#mixer.play("shotgun", 0.8, 1.15);
    this.#mixer.synth?.gunshot(0.8);
    this.#shake(SETTINGS.feel.trauma.thud);
  }

  /**
   * A round's goal was met: it's called with what it pays.
   *
   * @param contract Which it was
   * @param target How much of it was asked
   * @param pay The points it pays
   * @param inRow How many were met in a row with it
   */
  goalMet(contract: TContractId, target: number, pay: number, inRow: number): void {
    const goal = CONTRACTS[contract].goal(target);

    this.#announce("word", t("Goal met: +{points}", { points: points(pay) }), Math.min(4, 1 + inRow), inRow > 1 ? t("{goal} · {count} in a row", { goal, count: inRow }) : goal, { shown: () => this.#mixer.synth?.cheer(CHEERS.goal) });
  }

  /**
   * A round's goal was missed.
   */
  goalMissed(): void {
    this.#mixer.play("denied", 0.5, 0.8);
  }

  /**
   * A kind of zombie turned up for the first time this run: its name is called, with how to deal
   * with it.
   *
   * @param kind The kind
   */
  newcomer(kind: TZombieKind): void {
    const { name, tip } = ZOMBIES[kind];

    this.#announce("word", t("New threat: {name}", { name }), 2, tip ?? null, { shown: () => this.#mixer.synth?.sting(STABS.twist, true) });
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
   * A player walked: a faint footstep and a puff of dust every stride.
   *
   * @param from Where they stood
   * @param to Where they stand now
   * @param who Their seat
   */
  walk(from: TVec, to: TVec, who: number): void {
    const walked = strides(this.#strides[who] ?? 0, distance(from, to), SETTINGS.audio.playerStride);

    this.#strides[who] = walked.carry;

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
   * A zombie digging itself out of the ground heaved itself up, which every device sees for itself.
   *
   * @param zombie The zombie
   * @param heave Which heave it was
   */
  zombieHeave(zombie: Zombie, heave: number): void {
    this.#attacks.heaved(zombie, heave);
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
   * A wall or gate was made over into something tougher: sparks and a clank over the hammering.
   *
   * @param at Where it stands
   */
  reinforced(at: TVec): void {
    this.#fx.nailBoard(at);
    this.#fx.ricochet(at, { x: 0, y: -1 });
    this.#playAt("meleeHit", at, 0.75);
  }

  /**
   * A gate the player built swung open or shut.
   *
   * @param at Where it stands
   */
  swung(at: TVec): void {
    this.#playAt("board", at, 0.75);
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
   * @param path Where it was fired, then each point it turned at
   * @param to Where it stopped
   */
  trail(path: readonly TVec[], to: TVec): void {
    this.#fx.trail(path, to);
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
    const { impact, boom, wave, flash } = EXPLOSIONS[kind];

    this.#fx.explode(kind, position, radius);

    if (isDefined(impact)) {
      this.impact(impact);
    }

    // A fiery blast lights up the screen for an instant, but not for those who'd rather it held
    // still.
    if (flash && this.#preferences.screenShake && !this.#elsewhere) {
      this.#post.flash(SETTINGS.post.flash.blast);
    }

    if (wave > 0) {
      this.#bend(position, wave);
    }

    if (boom) {
      this.#mixer.play("explosion");
      this.#mixer.synth?.boom(0.45);

      if (!this.#elsewhere) {
        this.#nearBlast(position, radius);
      }
    }
    else if (kind === "pop") {
      this.#mixer.play("pop", 1, 2);
    }
    else if (kind === "slam") {
      this.#attacks.slammed(position);
    }

    if (kind === "nuke") {
      this.#moment("nuke");
      this.#mixer.duck(1);
    }
  }

  /**
   * A blast went off: the closer to the player, the more it dulls everything and splits the
   * screen's colors, and close enough, it leaves the ears ringing.
   *
   * @param at Where
   * @param radius How far it reaches
   */
  #nearBlast(at: TVec, radius: number): void {
    const { radii, ring } = SETTINGS.feel.blastNear;
    const closeness = Math.max(0, 1 - distance(this.#listener, at) / (radius * radii));

    if (closeness <= 0) {
      return;
    }

    this.#mixer.muffle(0.8 * closeness);
    this.#split(0.3 + 0.7 * closeness);

    if (closeness >= ring) {
      this.#mixer.synth?.ring(closeness);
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
    this.#mixer.synth?.zap();
  }

  /**
   * A zombie spat or threw.
   *
   * @param kind Which zombie
   * @param from Where from
   * @param to Where the middle of what it threw lands
   */
  hurl(kind: TZombieKind, from: TVec, to: TVec): void {
    this.#attacks.hurl(kind, from, to);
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
    this.#attacks.shattered(at);
    this.impact("pulse");
  }

  /**
   * A screamer screamed.
   *
   * @param at Its body
   */
  scream(at: TVec): void {
    this.#attacks.scream(at);
  }

  /**
   * Something big is on its way: a roar over the whole town, and the ground shakes.
   */
  #roar(): void {
    this.#mixer.play("roar");
    this.impact("pulse");
  }

  /**
   * A boss arrived to lead its round: the bars close in as it roars, the ground drops away under a
   * deep boom, and the ambiance falls back to let it be heard.
   */
  arrival(): void {
    this.#roar();
    this.#say("targetLocked");
    this.#bars = Math.max(this.#bars, SETTINGS.feel.bars.arrival);
    this.#mixer.synth?.boom(1);
    this.#mixer.synth?.sting(STABS.arrival);
    this.#mixer.duck(1);
    this.#split(0.6);
  }

  /**
   * A run began and the player dropped in: they rack their gun as air rushes in, then a deep hit lands
   * under a rising chord.
   *
   * @param modifier What the first round comes with, if anything
   */
  deployed(modifier: TNullable<TModifierId>): void {
    this.#mixer.play("rack");
    this.#mixer.synth?.deploy();
    this.roundAhead(modifier);
  }

  /**
   * A round began: a war horn sounds over the town as drums beat the horde in, the screen jolting
   * on every beat, and on a run's first round the announcer calls the start. A round with a
   * modifier sinks a dark chord under it, and a bounty round's target is called.
   *
   * @param first Whether it's the run's first round
   * @param modifier The round's modifier, if it has one
   */
  roundStarted(first: boolean, modifier: TNullable<TModifierId> = null): void {
    this.#mixer.play("roundStart");

    if (first) {
      this.#say("start");
    }

    if (modifier) {
      this.#mixer.synth?.sting(STABS.twist, true);

      if (MODIFIERS[modifier].bounty) {
        this.#say("targetLocked");
      }
    }

    this.#mixer.synth?.warDrums();
    this.#jolts = SETTINGS.audio.synth.warDrums.map(({ at, strength }) => ({ at: this.#clock + at, trauma: strength * SETTINGS.feel.drumTrauma }));
    this.#split(0.45);
  }

  /**
   * The break tells what the next round comes with: its modifier is called in its color, with what it
   * changes, while there's time to read it.
   *
   * @param modifier The modifier, if it has one
   */
  roundAhead(modifier: TNullable<TModifierId>): void {
    if (modifier) {
      const { name, description, color } = MODIFIERS[modifier];

      this.#announce("word", name, 2, description, { color });
    }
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
    const body = zombie.bodyCenter;

    this.#fx.fall(zombie);
    this.#fx.flare(body, big);
    this.#mixer.play(zombie.kind === "hound" ? "houndDeath" : "zombieDeath", 1, 1 + Math.min(this.#combo * KILL_CLIMB.perKill, KILL_CLIMB.most));
    this.#lastKill = { x: body.x, y: body.y };

    // Someone else's kill is theirs to celebrate.
    if (this.#elsewhere) {
      return;
    }

    this.#recent += 1;

    if (!this.#blooded) {
      this.#blooded = true;
      this.#say("firstBlood");
    }

    if (boss) {
      this.#felled(body);
    }
    else if (big) {
      this.impact("bigKill");
      this.#bend(body, 0.5);
      this.#split(0.4);
    }

    this.#countKill();
  }

  /**
   * A boss fell: the world nearly stops and drifts on in slow motion under the bars, a shockwave
   * bends the screen, the colors split and everything drops away under a deep boom and the
   * biggest stinger.
   *
   * @param at Its body
   */
  #felled(at: TVec): void {
    this.impact("bossKill");
    this.#moment("bossKill");
    this.#bars = Math.max(this.#bars, SETTINGS.feel.bars.bossKill);
    this.#bend(at, 1);
    this.#split(1);
    this.#punchIn(SETTINGS.feel.punch.blast * 2);
    this.#mixer.synth?.cheer(CHEERS.boss);
    this.#mixer.synth?.boom(1);
    this.#mixer.duck(1);
    this.#say("enemyEliminated");

    if (this.#preferences.screenShake) {
      this.#post.flash(SETTINGS.post.flash.blast * 0.7);
    }
  }

  /**
   * Counts a kill toward a burst: enough of them close together are called out, bigger bursts
   * louder, with a sting, a punch in and a beat of slow motion that grows with the burst.
   */
  #countKill(): void {
    const { burst, call } = countBurst(this.#burst, this.#clock, SETTINGS.feel.multiKillWindow, MULTI_KILLS);

    this.#burst = burst;

    if (!isDefined(call)) {
      return;
    }

    // Late rounds burst like this all the time: only a bigger burst, or one after a while, is called.
    if (hypeDue(this.#calls, call.tier, SETTINGS.calls)) {
      this.#announce("hype", call.name, call.tier, t("{count} kills at once", { count: call.kills }), { counts: "burst" });
      this.#mixer.synth?.hype(call.tier);
      this.#say(call.line);
    }

    this.impact("bigKill");
    this.#punchIn(SETTINGS.feel.punch.blast * (0.6 + MULTI_KILLS.indexOf(call) * 0.4));
    if (!this.together) {
      this.#slow(call.slow);
    }

    this.#split(0.35 + MULTI_KILLS.indexOf(call) * 0.25);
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
      const tier = COMBO_CALLS.indexOf(call);

      this.#announce("hype", call.name, tier, t("{count} kill streak", { count: call.kills }), { counts: "streak" });
      this.#mixer.synth?.hype(tier);
      this.#say(call.line);
    }
  }

  /**
   * The run's mode ended it: the round's sting and the biggest stinger, and the announcer calls
   * the mission done if the line held to the target round, or the game over if time ran out.
   *
   * @param held Whether the line held to the target, rather than time running out
   */
  ended(held: boolean): void {
    this.#mixer.play("roundCleared");
    this.#mixer.synth?.cheer(CHEERS.boss);
    this.#say(held ? "missionAccomplished" : "gameOver");
  }

  /**
   * A round was cleared: its last kill plays out in slow motion under the bars, a shockwave rolls
   * out from it, and the round's sting rings over a deep boom. When the last kill was already a
   * big moment, such as a boss felled or a nuke, that moment plays on alone.
   */
  roundCleared(): void {
    this.#mixer.play("roundCleared");

    if (this.#release > 0) {
      this.#bars = Math.max(this.#bars, SETTINGS.feel.bars.lastKill);

      return;
    }

    this.#mixer.synth?.cheer(CHEERS.cleared);
    this.#mixer.synth?.boom(0.8);
    this.#mixer.duck(0.8);
    this.impact("bigKill");
    this.#moment("lastKill");
    this.#bars = Math.max(this.#bars, SETTINGS.feel.bars.lastKill);
    this.#bend(this.#lastKill, 0.9);
    this.#split(0.7);
    this.#punchIn(SETTINGS.feel.punch.blast * 1.6);
  }

  /**
   * Something was collected: it flashes where it was, in its own color. Coins picked up close
   * together climb a scale, so a haul rings out.
   *
   * @param kind What
   * @param at Where
   * @param tint Its color, such as a coin's tier, or `null` for its own
   */
  collect(kind: TDropKind, at: TVec, tint: TNullable<Color>): void {
    if (isHeal(kind)) {
      this.#healed(kind, at);

      return;
    }

    this.#fx.collect(at, tint ?? COLLECT_GLINT);

    if (kind !== "coin" || this.#elsewhere) {
      this.#mixer.play(kind);

      return;
    }

    const { step, most, gap } = COIN_LADDER;

    this.#coinRung = this.#clock - this.#lastCoin <= gap ? Math.min(this.#coinRung + 1, most) : 0;
    this.#lastCoin = this.#clock;
    this.#mixer.play("coin", 1, 2 ** ((this.#coinRung * step) / 12));
  }

  /**
   * Something about an animal that came along with a player, such as a yap as it brings something: quieter than the
   * fight.
   *
   * @param did What
   * @param at Where it is
   */
  companion(did: TCompanionNews, at: TVec): void {
    this.#playAt(COMPANION_SOUNDS[did], at);
  }

  /**
   * An animal that came along yelps as something hurts it, and how much it has left shows.
   *
   * @param pet It
   */
  petHurt(pet: Follower): void {
    this.#playAt("pugHit", pet.pos);
    this.#fx.petHurt(pet);
  }

  /**
   * The last one standing of those that came along with the player fell.
   *
   * @param id Which companion they are
   * @param count How many of them there are
   */
  packDown(id: TCompanionId, count: number): void {
    this.#announce("reply", count > 1 ? t("All your pugs are down") : t("{name} is down", { name: COMPANIONS[id].name }), 0, t("Back when the next round starts"));
  }

  /**
   * Someone called to their team, which their words over them and the marks toward them show.
   *
   * @param call What they called
   */
  called(call: TCallId): void {
    this.#mixer.synth?.call(CALL_NOTES[call]);
  }

  /**
   * A milestone was reached for the first time: what it unlocked is called out, big, over the
   * brightest chord.
   *
   * @param name What it unlocked, such as "Volatile rounds"
   * @param goal What was reached, such as "Reach round 10"
   */
  unlocked(name: string, goal: string): void {
    this.#announce("news", t("Unlocked: {name}", { name }), 4, goal, { shown: () => this.#mixer.synth?.cheer(CHEERS.unlock) });
  }

  /**
   * One of the day's tasks was done: it's called with what it pays into the bank.
   *
   * @param goal What it asked, such as "Kill 150 zombies"
   * @param pay The points it banks
   */
  taskDone(goal: string, pay: number): void {
    this.#announce("news", t("Task done: +{points}", { points: points(pay) }), 3, goal, { shown: () => this.#mixer.synth?.cheer(CHEERS.unlock) });
  }

  /**
   * The run has earned enough for the next thing in the armory, to unlock once it's over.
   *
   * @param name What it is, such as "SMG"
   */
  inReach(name: string): void {
    this.#announce("news", t("In reach: {name}", { name }), 2, t("Unlock it in the Armory after this run"), { shown: () => this.#mixer.synth?.cheer(CHEERS.goal) });
  }

  /**
   * A bounty was claimed: a gold burst where it fell, a heavy hit and the call.
   *
   * @param at Where it fell
   */
  bounty(at: TVec): void {
    this.#fx.pulse(at, 70, BOUNTY_GOLD);
    this.#mixer.synth?.hype(3);
    this.#announce("word", t("Bounty claimed"), 3, t("{points} points and a medkit", { points: points(BOUNTY_REWARD.coins) }));
  }

  /**
   * Something that heals was taken: a soft rising chime, a syringe's hiss, a ring of green around
   * the player and the screen's edges glowing green for a moment.
   *
   * @param kind What healed
   * @param at Where the player is
   */
  #healed(kind: THealKind, at: TVec): void {
    const medkit = kind === "medkit";

    this.#mixer.synth?.heal(medkit ? 1 : 0.65, !medkit);
    this.#fx.pulse(at, medkit ? 48 : 32, HEAL_GREEN);
    this.#fx.collect(at, HEAL_GREEN);
    this.#fx.mend(at, medkit ? 26 : 14);
    this.#glow(medkit ? 1 : 0.6);
  }

  /**
   * Has the screen glow green as the player is healed.
   *
   * @param strength How strongly, from 0 to 1
   */
  #glow(strength: number): void {
    if (!this.#elsewhere) {
      this.#post.heal(strength);
    }
  }

  /**
   * The player fell: a falling sting as the world slows.
   */
  fall(): void {
    this.#falling = true;
    this.#say("missionFailed");
    this.#mixer.synth?.sting(STABS.fall, true);
    this.#mixer.synth?.boom(1);
    this.#mixer.synth?.whoosh(false, 1.2, 1);
    this.#mixer.duck(1);
    this.#split(0.8);
  }

  /**
   * A zombie's blow landed on the player.
   *
   * @param zombie The zombie
   */
  bite(zombie: Zombie): void {
    this.#attacks.struck(zombie);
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
    this.#backUp(at, radius, PERKS.secondWind.color, 0.8);
    this.#mixer.play("explosion", 0.5, 1.4);
    this.#announce("alarm", t("Second wind"), 2);
  }

  /**
   * The player paid to get back up: the world comes back to life around them, under a ring that throws the
   * zombies back.
   *
   * @param at Where the player stands
   * @param radius How far the blast reached
   * @param left How many more times they can this run
   */
  revived(at: TVec, radius: number, left: number): void {
    this.#falling = false;
    this.#backUp(at, radius, PERKS.bloodMoney.color, 1);
    this.#mixer.play("explosion", 0.6, 1.2);
    this.#announce("alarm", t("Back on your feet"), 3, left > 0 ? t("{left} more this run", { left }) : t("There's no next time"));
  }

  /**
   * Celebrates the player pulling through what would have ended the run: a ring that throws the zombies back
   * over a boom, a sting and a line.
   *
   * @param at Where the player stands
   * @param radius How far the blast reached
   * @param color The perk's color
   * @param boom How loud the boom is, from 0 to 1
   */
  #backUp(at: TVec, radius: number, color: string, boom: number): void {
    this.#fx.pulse(at, radius, Color.fromHex(color));
    this.#mixer.synth?.cheer(CHEERS.secondWind);
    this.#mixer.synth?.boom(boom);
    this.#say("payback");
    this.impact("bigKill");
    this.#moment("secondWind");
    this.#bend(at, 0.8);
    this.#split(0.8);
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
    this.sound("buy");
  }

  /**
   * Someone on fire took its damage: flames lick off them.
   *
   * @param body Who burns
   */
  burning(body: Character): void {
    this.#fx.burn(body);
  }

  /**
   * A player was hit by another: blood, a thud of flesh, and for whoever hit them the health it took.
   *
   * @param player Who was hit
   * @param wound How the hit landed
   */
  wound(player: Player, wound: TWound): void {
    this.#fx.wound(player, wound, this.#preferences.damageNumbers && !this.#elsewhere);
    this.#mixer.play("playerHurt");

    if (wound.critical) {
      this.#fx.critical(player.bodyCenter);
      this.#ding();
    }
  }

  /**
   * The player was hit by another: an arc around them shows from which side.
   *
   * @param travel The way the hit went
   */
  struck(travel: TVec): void {
    this.#hits.add(travel);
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
   * and a warm chord.
   *
   * @param at Where the prize shows
   * @param color The box's color
   */
  reveal(at: TVec, color: string): void {
    this.#fx.reveal(at, Color.fromHex(color));
    this.#mixer.synth?.cheer(CHEERS.reveal);
  }

  /**
   * A supply chest was opened: the lid knocks back, sparks fly and a warm chord rings, over what
   * went straight into the player's hands.
   *
   * @param at Where the chest stands
   * @param gained What went into their hands, if anything
   */
  supplies(at: TVec, gained: readonly TExplosive[]): void {
    const hands = gained.map(kind => `${inOrder("+1")} ${inSentence(EXPLOSIVES[kind].name)}`);

    this.#playAt("board", at, 0.8);
    this.#fx.reveal(at, SUPPLY_GREEN);
    this.#mixer.synth?.cheer(CHEERS.reveal);
    this.#announce("reply", t("Supplies"), 0, hands.length > 0 ? hands.join(", ") : null);
  }

  /**
   * The player turned what they hold: a soft clunk as it shifts in their hands.
   */
  turn(): void {
    this.#mixer.play("board", 0.6, 1.3);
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
   * Someone put something into a car: gas glugs down into its tank, and all else goes in with a wrench.
   *
   * @param at The car's middle
   * @param part What went in
   */
  serviced(at: TVec, part: TCarPart): void {
    if (part === "fuel") {
      this.#mixer.synth?.gurgle(0.8 * (this.#elsewhere ? 1 : this.#heard(at)), 0.75, 0.62);
    }
    else {
      this.#mixer.synth?.clang(this.#elsewhere ? 1 : this.#heard(at));
      this.#playAt("board", at, part === "engine" ? 0.6 : 0.8);
    }
  }

  /**
   * A repair station did something for a car: gas glugs down into its tank, and all else is hammered into shape, with
   * a ring round the car.
   *
   * @param at The car's middle
   * @param kind What it did
   */
  worked(at: TVec, kind: TGaragePick["kind"]): void {
    this.serviced(at, kind === "fill" ? "fuel" : "engine");
    this.#playAt("upgrade", at);
    this.#fx.upgrade(at, GARAGE_GLOW);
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
   * A prop was struck, and held. Iron rings, and water spits out of it.
   *
   * @param position Its middle
   * @param iron Whether it's a hydrant
   */
  knock(position: TVec, iron = false): void {
    if (iron) {
      if (this.#due("clang", SETTINGS.feel.tickGap)) {
        this.#mixer.synth?.clang(this.#heard(position, GUSH_HEARD));
      }

      this.#fx.leak(position);
    }
    else {
      this.#playAt("board", position);
    }
  }

  /**
   * A gun got something at the bench: a level, a mod, or a new form.
   *
   * @param position The player's middle
   * @param was The gun before
   * @param gun The gun after
   * @param pick What it got
   */
  leveled(position: TVec, was: TOwnedGun, gun: TOwnedGun, pick: TBenchPick): void {
    const level = levelOf(gun);
    const tierUp = tierAt(level) > tierAt(levelOf(was));
    const calls: Readonly<Record<TBenchPick["kind"], string>> = {
      upgrade: tierUp ? t("{tier} {gun}", { tier: tierFor(level).name, gun: gunName(gun) }) : t("Lv {level}", { level }),
      mod: pick.kind === "mod" ? MODS[pick.id].name : "",
      evolution: gunName(gun),
    };

    this.#improved(position, tierGlow(level, gun.evolved), calls[pick.kind], tierUp || pick.kind !== "upgrade", levelBrings(was, level, gun.evolved));
  }

  /**
   * A perk was bought. It lands like a gun leveling up, every rank past the first bigger.
   *
   * @param position The player's middle
   * @param perk Which
   * @param rank The rank it's at now
   */
  perked(position: TVec, perk: TPerkId, rank: number): void {
    this.#improved(position, Color.fromHex(PERKS[perk].color), perkName(perk, rank), rank >= 2, perkRank(perk, rank).description);
  }

  /**
   * Something the player has got better: a chime, a ring of its color around the player, and a call.
   *
   * @param position The player's middle
   * @param tone Its color
   * @param call What to call out, such as the new level or tier
   * @param big Whether it's a big step, such as a new tier, which rings out bigger
   * @param detail A line under the call, such as what the new tier brings
   */
  #improved(position: TVec, tone: Color, call: string, big: boolean, detail: TNullable<string>): void {
    this.sound("upgrade");
    this.#mixer.synth?.cheer(big ? CHEERS.tierUp : CHEERS.level);
    this.#fx.upgrade(position, tone);
    this.#announce("reply", call, big ? 1 : 0, detail);
  }

  /**
   * Has the announcer say a line, over the ambiance, unless a line that matters as much or more is
   * still being said; one that matters more cuts the line being said off.
   *
   * @param line What to say
   */
  #say(line: TAnnouncerLine): void {
    if (this.#elsewhere) {
      return;
    }

    const weight = SAYING[line];

    if (this.#clock < this.#saying.until && weight <= this.#saying.weight) {
      return;
    }

    for (const other of Object.keys(ANNOUNCER) as TAnnouncerLine[]) {
      this.#mixer.stop(`voice:${other}`);
    }

    this.#mixer.play(`voice:${line}`);
    this.#mixer.duck(SETTINGS.audio.voice.duck);
    this.#saying = { weight, until: this.#clock + SETTINGS.audio.voice.seconds };
  }

  /**
   * Has something called out over the game, once it's its turn.
   *
   * @param kind What it's about, which tells how much it matters
   * @param name What to call
   * @param tier How big a moment it is, from 0 up
   * @param detail A line under it, if any
   * @param more Its color, what it counts and what sounds with it, if any
   */
  #announce(kind: TCallKind, name: string, tier = 0, detail: TNullable<string> = null, more: Partial<Pick<TCall, "color" | "counts" | "shown">> = {}): void {
    if (!this.#elsewhere) {
      this.#callOut(kind, name, tier, detail, more);
    }
  }

  /**
   * Has something called out over the game as {@link Feedback.#announce} does, even someone else's doing.
   *
   * @param kind What it's about, which tells how much it matters
   * @param name What to call
   * @param tier How big a moment it is, from 0 up
   * @param detail A line under it, if any
   * @param more Its color, what it counts and what sounds with it, if any
   */
  #callOut(kind: TCallKind, name: string, tier: number, detail: TNullable<string>, more: Partial<Pick<TCall, "color" | "counts" | "shown">> = {}): void {
    this.#calls = addCall(this.#calls, { kind, name, tier, detail, color: null, counts: null, shown: null, ...more });
  }

  /**
   * Someone went down with teammates still standing: they feel it, and everyone else is told who needs help.
   *
   * @param who Who
   */
  downed(who: TWho): void {
    this.#mixer.synth?.sting(STABS.fall, true);
    this.#mixer.synth?.boom(0.8);

    if (this.#elsewhere) {
      this.#callOut("alarm", t("{name} is down", { name: survivorName(...who) }), 1, t("Stand by them and hold use to help"));

      return;
    }

    this.#mixer.duck(1);
    this.#split(0.7);
  }

  /**
   * Someone who fell is back on their feet.
   *
   * @param at Where they stand
   * @param who Who
   */
  gotUp(at: TVec, who: TWho): void {
    this.#fx.pulse(at, UP_AGAIN.radius, UP_AGAIN.color);
    this.#mixer.synth?.cheer(CHEERS.secondWind);

    if (this.#elsewhere) {
      this.#callOut("reply", t("{name} is back up", { name: survivorName(...who) }), 0, null);

      return;
    }

    this.#announce("alarm", t("Back on your feet"), 1);
  }

  /**
   * Someone bled out, and is out until the next round.
   *
   * @param who Who
   */
  bledOut(who: TWho): void {
    this.#mixer.synth?.boom(0.5);

    if (this.#elsewhere) {
      this.#callOut("alarm", t("{name} bled out", { name: survivorName(...who) }), 1, t("The next round brings them back"));
    }
  }

  /**
   * Someone came into the run while it was on.
   *
   * @param at Where they stand
   * @param who Who
   */
  came(at: TVec, who: TWho): void {
    this.#fx.pulse(at, UP_AGAIN.radius, UP_AGAIN.color);
    this.#mixer.synth?.cheer(CHEERS.secondWind);

    if (this.#elsewhere) {
      this.#callOut("reply", t("{name} joined", { name: survivorName(...who) }), 0, null);
    }
  }

  /**
   * Who felled whom of late in a match, oldest first.
   *
   * @returns The lines
   */
  get feed(): readonly TFeedLine[] {
    return this.#feed;
  }

  /**
   * Someone fell in a match, which everyone hears of.
   *
   * @param by The seat of whoever did it, or `null` for nobody
   * @param seat Whose seat fell
   * @param means With what
   */
  slain(by: TNullable<number>, seat: number, means: TNullable<TMeans>): void {
    this.#feed = addFall(this.#feed, { by, seat, means });
    this.#mixer.synth?.boom(0.35);
  }

  /**
   * The player felled another in a match.
   *
   * @param who Whom
   * @param leader Whether they were ahead of everyone
   */
  tookOut(who: TWho, leader: boolean): void {
    this.#mixer.synth?.cheer(leader ? CHEERS.secondWind : CHEERS.ability);
    this.#announce("reply", t("You got {name}", { name: survivorName(...who) }), leader ? 2 : 1, leader ? t("They were in the lead") : null);
    this.impact("bigKill");
  }

  /**
   * The player was felled in a match.
   */
  takenOut(): void {
    this.#mixer.synth?.sting(STABS.fall, true);
    this.#mixer.synth?.boom(0.9);
    this.#mixer.duck(1);
    this.#split(0.8);
    // What was being called to them is behind them now.
    this.#calls = NO_CALLS;
  }

  /**
   * Someone's back in a match.
   *
   * @param at Where
   */
  returned(at: TVec): void {
    this.#fx.pulse(at, UP_AGAIN.radius, UP_AGAIN.color);
    this.#mixer.synth?.cheer(CHEERS.level);
  }

  /**
   * A round of a match is settled, with more to come.
   *
   * @param won Whether the player won it
   */
  roundSettled(won: boolean): void {
    this.#mixer.play("roundCleared");

    if (won) {
      this.#mixer.synth?.cheer(CHEERS.cleared);
    }
    else {
      this.#mixer.synth?.sting(STABS.twist, true);
    }
  }

  /**
   * A second goes by that counts: one of the last few before a match is on, or before it's over.
   */
  countdown(): void {
    this.#mixer.synth?.boom(0.28);
  }

  /**
   * A match has a minute left.
   *
   * @param leader Who's ahead, or `null` with nobody ahead by themselves
   */
  lastMinute(leader: TNullable<string>): void {
    this.#announce("word", t("One minute left"), 2, leader, { shown: () => this.#mixer.synth?.sting(STABS.twist, true) });
  }

  /**
   * Someone left the run, or hasn't been heard from in long.
   *
   * @param who Who
   */
  went(who: TWho): void {
    this.#mixer.synth?.boom(0.4);

    if (this.#elsewhere) {
      this.#callOut("reply", t("{name} left", { name: survivorName(...who) }), 0, null);
    }
  }

  /**
   * The player was hurt.
   *
   * @param amount The damage
   * @param voice How high they grunt, as a share of the recording's pitch
   */
  hurt(amount: number, voice: number): void {
    if (this.#elsewhere) {
      this.#mixer.play("playerVoice", 1, voice);

      return;
    }

    const trauma = amount * SETTINGS.feel.hurtTrauma;

    this.#post.hurt(amount);
    this.#mixer.play("playerHurt");
    this.#mixer.play("playerVoice", 1, voice);
    this.#trauma = addTrauma(this.#trauma, trauma);
    // A blow is felt in the hand, however light.
    this.#rumble.feel(Math.max(SETTINGS.feel.rumble.hurt, trauma));
    this.#split(Math.min(0.8, amount * 0.025));

    // A heavy blow knocks the wind out: the world dulls for a moment.
    if (amount >= SETTINGS.player.reelDamage * 2) {
      this.#mixer.muffle(Math.min(0.6, amount * 0.012));
    }
  }

  /**
   * A big moment: shakes the screen and holds the world still for an instant.
   *
   * @param impact What happened
   */
  impact(impact: TImpact): void {
    const { trauma, hold } = SETTINGS.feel;

    this.#shake(trauma[impact]);
    this.#stop(hold[impact]);

    if (impact === "blast" || impact === "slam") {
      this.#punchIn(SETTINGS.feel.punch.blast);
    }
  }

  /**
   * Holds the world nearly still for an instant, as a hit lands.
   *
   * @param seconds How long, in real seconds
   */
  #stop(seconds: number): void {
    if (seconds > 0 && !this.#elsewhere && !this.together) {
      this.#warps.push(warp({ speed: SETTINGS.feel.holdSlow, hold: seconds, ease: 0 }));
    }
  }

  /**
   * Slows the world for a beat, easing back.
   *
   * @param shape How slow, and for how long
   */
  #slow(shape: TWarpShape): void {
    this.#warps.push(warp(shape, true));
  }

  /**
   * Takes the world into a big moment's slow motion: time sweeps down as it slows, and back up as
   * it lets go.
   *
   * @param moment What happened
   */
  #moment(moment: TMoment): void {
    if (this.#elsewhere || (this.together && moment === "secondWind")) {
      return;
    }

    const shape = SETTINGS.feel.slowMotion[moment];

    this.#slow(shape);
    this.#release = Math.max(this.#release, shape.hold);
    this.#mixer.synth?.whoosh(false, 0.45, 0.8);
  }

  /**
   * Starts a shockwave bending the screen out from somewhere, if the player doesn't mind the
   * screen moving.
   *
   * @param at Where
   * @param strength How hard, from 0 to 1
   */
  #bend(at: TVec, strength: number): void {
    if (this.#preferences.screenShake && !this.#elsewhere) {
      this.#post.wave(at, strength);
    }
  }

  /**
   * Splits the screen's colors at its edges for a moment, if the player doesn't mind the screen
   * moving.
   *
   * @param amount How far, from 0 to 1
   */
  #split(amount: number): void {
    if (this.#preferences.screenShake && !this.#elsewhere) {
      this.#post.aberrate(amount);
    }
  }

  /**
   * Knocks the camera back against a shot.
   *
   * @param angle The way the shot went, in radians
   * @param distance How far
   */
  #kickBack(angle: number, distance: number): void {
    if (this.#elsewhere) {
      return;
    }

    this.#kick = { x: this.#kick.x - Math.cos(angle) * distance, y: this.#kick.y - Math.sin(angle) * distance };
  }

  /**
   * Punches the camera in, on top of any punch still settling.
   *
   * @param amount How far, as a share of the zoom
   */
  #punchIn(amount: number): void {
    if (this.#elsewhere) {
      return;
    }

    this.#punch = Math.min(this.#punch + amount, SETTINGS.feel.punch.blast * 1.5);
  }

  /**
   * Advances everything on real time, so hit-stop ends and music fades even while the world is
   * slowed, and ages blood and numbers on game time. Heats the fight up or cools it, and beats the
   * heart when the player is badly hurt. While the game is paused, all of it waits but the screen's
   * flashes, which fade out rather than glare behind the menu.
   *
   * @param passed The real time passed
   * @param game The game time passed
   * @param scene What the scene tells the feedback
   */
  update(passed: number, game: number, scene: TFeedbackScene): void {
    const real = scene.paused ? 0 : passed;
    const moving = scene.still ? 0 : passed;
    const { heat: rules } = SETTINGS.feel;
    const { wounded } = SETTINGS.post;
    const hurt = woundedness(scene.health, wounded.from, wounded.to);

    // Read before the world's clock moves on, for the heart to beat in between.
    const beat = this.#post.clock;

    passWorldTime(moving);
    this.#mixer.hold(scene.paused);
    this.#mixer.hush(scene.still);
    this.#rumble.device = scene.device;
    this.#listener = { x: scene.listener.x, y: scene.listener.y };
    this.#clock += real;
    this.#warps = stepWarps(this.#warps, real);
    this.#bars = Math.max(0, this.#bars - real);
    this.#cleared = fadeToward(this.#cleared, scene.cleared ? 1 : 0, real / CLEARS);
    this.#jolt();
    this.#trauma = decayTrauma(this.#trauma, real, SETTINGS.feel.traumaDecay);
    this.#recent = fadeKills(this.#recent, real, rules.memory);
    this.#heat = easeHeat(this.#heat, scene.fighting ? heatOf({ kills: this.#recent, combo: scene.combo, near: scene.near, danger: hurt, boss: scene.boss }, rules) : 0, real, rules);

    // Slow motion lets go with a sweep back up.
    if (this.#release > 0) {
      this.#release -= real;

      if (this.#release <= 0) {
        this.#mixer.synth?.whoosh(true, 0.35, 0.6);
      }
    }

    const slowed = Math.max(warpDepth(this.#warps), this.#falling ? 0.7 : 0);
    const glare = this.#preferences.screenShake ? 1 : STILL_GLARE;

    this.#hits.update(scene.light, moving);
    this.#stormOn(moving, scene.weather);
    this.#mixer.hearth(HEARTH.level * Math.max(0, 1 - scene.fire / HEARTH.reach));

    this.#post.update(passed, { still: scene.still, health: scene.health + (1 - scene.health) * this.#cleared, heat: this.#heat, slow: slowed * (1 - this.#cleared), bars: !scene.cleared && (this.#bars > 0 || this.#falling), view: scene.view, mood: scene.modifier ? { color: scene.modifier.color, amount: scene.modifier.tint } : null, weather: scene.weather, bolt: scene.still ? 0 : boltGlow(this.#lightning.since) * glare, dark: Math.max(scene.modifier?.dark ?? 0, scene.weather.dark, scene.choking * CHOKED), light: scene.light, sight: scene.sight, lamps: this.#fx.lamps, glare });
    // The dead's heart is still.
    this.#heartbeat(beat, this.#post.clock, this.#falling ? 0 : hurt);

    const kick = smoothDampVec(this.#kick, ZERO, this.#kickVelocity, SETTINGS.feel.kickReturn, real);
    const punch = smoothDamp(this.#punch, 0, this.#punchVelocity, SETTINGS.feel.punchReturn, real);

    this.#kick = kick.value;
    this.#kickVelocity = kick.velocity;
    this.#punch = this.#preferences.screenShake ? punch.value : 0;
    this.#punchVelocity = punch.velocity;
    this.#mixer.update(scene.mood, real, { heat: this.#heat, wounded: hurt, slowed });
    this.#fx.update(game, scene.muzzle);
    this.#mixer.synth?.whir(scene.spin);
    this.#mixer.synth?.motor(scene.sawing, this.#clock - this.#lastBite < BITE_SECONDS);
    this.#mixer.synth?.gush(Math.max(0, ...scene.gushing.map(({ power, at }) => power * this.#heard(at, GUSH_HEARD))));
    this.#mixer.synth?.engine("boat", scene.engine && { loud: this.#heard(scene.engine.at, ENGINE_HEARD), power: scene.engine.power });
    this.#wheels.update(scene.traffic, scene.still ? 0 : game);

    this.#feed = stepFeed(this.#feed, real);

    // Calls wait while the game does, so none is missed behind a menu or the picker.
    if (scene.calling) {
      this.#calls = stepCalls(this.#calls, real, { taken: scene.titled, hot: this.#heat >= SETTINGS.calls.hot }, SETTINGS.calls);
    }

    this.#groan -= game;

    if (this.#groan <= 0) {
      this.#groan = SETTINGS.audio.groanEvery * (1 + this.#random());

      if (scene.alive.zombies > 0) {
        this.#mixer.play(this.#random() * scene.alive.zombies < scene.alive.hounds ? "houndBark" : "zombieGroan");
      }
    }

    this.#hearTown(moving, scene.mood);
  }

  /**
   * Shakes the screen, and what the player holds.
   *
   * @param trauma How hard, from 0 to 1
   */
  #shake(trauma: number): void {
    if (this.#elsewhere) {
      return;
    }

    this.#trauma = addTrauma(this.#trauma, trauma);
    this.#rumble.feel(trauma);
  }

  /**
   * Lands the jolts whose beat has come.
   */
  #jolt(): void {
    for (const jolt of this.#jolts) {
      if (jolt.at <= this.#clock) {
        this.#shake(jolt.trauma);
      }
    }

    this.#jolts = this.#jolts.filter(jolt => jolt.at > this.#clock);
  }

  /**
   * Beats the heart in the speakers on each beat the screen pulses to, harder the worse the
   * player is hurt, and not at all while they're well.
   *
   * @param from The screen's heartbeat clock before this frame
   * @param to Its clock now
   * @param hurt How badly the player is hurt, from 0 to 1
   */
  #heartbeat(from: number, to: number, hurt: number): void {
    // The clock wraps now and then; a beat lost there isn't missed.
    if (hurt <= 0 || to < from) {
      return;
    }

    for (const beat of beatsBetween(SETTINGS.post.heartbeat, from, to)) {
      this.#mixer.synth?.heartbeat(beat > 0, hurt);
    }
  }

  /**
   * Now and then, a far-off sound of the town around, picked to suit the mood. Slow motion leaves it be,
   * and it waits while the world stands still.
   *
   * @param moving The real time passed with the world moving
   * @param mood The music's mood
   */
  #hearTown(moving: number, mood: TMood): void {
    this.#distant -= moving;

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
   * Moves the weather on: its sounds, and lightning, with the thunder after it, sooner and louder the
   * nearer it struck. A storm waits while the world stands still.
   *
   * @param moving The real time passed with the world moving
   * @param weather The weather
   */
  #stormOn(moving: number, weather: TWeatherSpec): void {
    this.#mixer.setWeather(weather);

    if (weather.lightning === null) {
      this.#lightning = NO_LIGHTNING;
      this.#thunder = null;

      return;
    }

    if (moving === 0) {
      return;
    }

    this.#lightning = stepLightning(this.#lightning, weather.lightning, moving, this.#random);

    const { late, far, near } = SETTINGS.audio.weather.thunder;

    if (this.#lightning.since === 0) {
      const away = this.#random();

      this.#thunder = { seconds: late * away, loud: near + (far - near) * away };
    }

    if (isDefined(this.#thunder)) {
      this.#thunder.seconds -= moving;

      if (this.#thunder.seconds <= 0) {
        this.#mixer.play("farThunder", this.#thunder.loud);
        this.#thunder = null;
      }
    }
  }

  /**
   * Works out how loud something somewhere in the world is where the player stands.
   *
   * @param at Where it happens
   * @param reach How far it's heard
   * @returns How loud, from 1 beside it to 0 out of hearing
   */
  #heard(at: TVec, reach: number = SETTINGS.audio.hearing): number {
    return falloff(distance(this.#listener, at), reach);
  }

  /**
   * Plays a sound somewhere in the world, fainter the farther it is from the player, and not at
   * all out of hearing.
   *
   * @param id The sound
   * @param position Where it happens
   * @param rate How fast it plays: higher sounds higher
   * @param loudness How loud it is up close, from 0 to 1
   */
  #playAt(id: TSoundId, position: TVec, rate = 1, loudness = 1): void {
    // Someone else's doing is faded as a whole already.
    const volume = loudness * (this.#elsewhere ? 1 : this.#heard(position));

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
    this.#attacks.reset();
    this.#wheels.reset();
    this.#hits.clear();
    this.#post.reset();
    this.settle();
    this.#warps = [];
    this.#release = 0;
    this.#bars = 0;
    this.#falling = false;
    this.#cleared = 0;
    this.#calls = NO_CALLS;
    this.#feed = [];
    this.#jolts = [];
    this.#saying = { weight: 0, until: -Infinity };
    this.#blooded = false;
    this.#burst = QUIET;
    this.#recent = 0;
    this.#heat = 0;
    this.#combo = 0;
    this.#coinRung = 0;
  }
}
