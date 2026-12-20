import type { TNullable } from "@eoussama/core";
import type { TMood, TVoiceRules } from "../core/mix";
import type { TGunId } from "./weapons";



/**
 * Every sound effect the game plays. Guns are named after their weapon.
 */
export type TSoundId
  = | TGunId
    | "dryFire"
    | "reloadPistol"
    | "reloadSmg"
    | "reloadShotgun"
    | "reloadRifle"
    | "meleeHit"
    | "casing"
    | "step"
    | "zombieStep"
    | "boardTear"
    | "doorOpen"
    | "swing"
    | "zombieHit"
    | "zombieDeath"
    | "zombieGroan"
    | "playerHurt"
    | "playerVoice"
    | "explosion"
    | "coin"
    | "ammo"
    | "powerUp"
    | "buy"
    | "upgrade"
    | "denied"
    | "board"
    | "roundStart"
    | "roundCleared"
    | "menuMove"
    | "menuConfirm"
    | "houndBark"
    | "houndHit"
    | "houndBite"
    | "houndDeath";

/**
 * How a sound effect plays.
 */
export interface TSound extends TVoiceRules {
  /** Files under `public/audio`, one picked at random each time; none yet means silence */
  readonly files: readonly string[];
  /** Loudness before the effects volume, from 0 to 1 */
  readonly volume: number;
  /** How far each play's pitch strays, as a fraction, so repeats don't sound mechanical */
  readonly pitchSpread: number;
  /** How fast it plays, as a share of normal: lower sounds deeper */
  readonly rate?: number;
  /** How much of it echoes off the street, from 0 to 1 */
  readonly echo?: number;
  /** How hard a low thump hits under it, from 0 to 1, for weight */
  readonly thump?: number;
}

/**
 * Builds a sound's entry.
 *
 * @param rules How loud it is, how often it plays and how its pitch strays
 * @param files Its files, if sourced yet
 * @returns The sound
 */
function sound(rules: Omit<TSound, "files">, files: readonly string[] = []): TSound {
  return { ...rules, files };
}

/**
 * Names a numbered set of files, such as `guns/pistol-1.wav` and `guns/pistol-2.wav`.
 *
 * @param name The path before the number
 * @param count How many there are
 * @returns The files
 */
function numbered(name: string, count: number): readonly string[] {
  return Array.from({ length: count }, (_, index) => `${name}-${index + 1}.wav`);
}

/**
 * Every sound effect. A sound without files stays silent.
 */
export const SOUNDS: Readonly<Record<TSoundId, TSound>> = {
  // Every shot sounds: past the most copies, a new one cuts the oldest's tail short.
  pistol: sound({ volume: 0.65, maxVoices: 4, minGap: 0.03, steal: true, pitchSpread: 0.05, echo: 0.35, thump: 0.3 }, numbered("guns/pistol", 4)),
  smg: sound({ volume: 0.6, maxVoices: 6, minGap: 0.02, steal: true, pitchSpread: 0.06, echo: 0.25, thump: 0.18 }, numbered("guns/smg", 3)),
  shotgun: sound({ volume: 0.85, maxVoices: 3, minGap: 0.05, steal: true, pitchSpread: 0.04, echo: 0.45, thump: 0.6 }, numbered("guns/shotgun", 4)),
  rifle: sound({ volume: 0.9, maxVoices: 4, minGap: 0.03, steal: true, pitchSpread: 0.04, echo: 0.35, thump: 0.35 }, numbered("guns/rifle", 7)),
  // A real revolver, heavy and booming.
  revolver: sound({ volume: 0.95, maxVoices: 3, minGap: 0.05, steal: true, pitchSpread: 0.04, echo: 0.5, thump: 0.55, rate: 0.92 }, numbered("guns/revolver", 4)),
  sawedOff: sound({ volume: 0.95, maxVoices: 3, minGap: 0.05, steal: true, pitchSpread: 0.04, echo: 0.5, thump: 0.75, rate: 0.9 }, numbered("guns/sawed-off", 4)),
  // A light pistol pitched up into a pneumatic snap.
  nailGun: sound({ volume: 0.45, maxVoices: 5, minGap: 0.03, steal: true, pitchSpread: 0.08, rate: 1.55 }, numbered("guns/nail-gun", 2)),
  // A bowstring's whip: the swing whoosh, deeper.
  crossbow: sound({ volume: 0.75, maxVoices: 2, minGap: 0.1, steal: true, pitchSpread: 0.05, rate: 0.7, thump: 0.25 }, numbered("weapons/swing", 4)),
  machineGun: sound({ volume: 0.75, maxVoices: 7, minGap: 0.02, steal: true, pitchSpread: 0.05, echo: 0.3, thump: 0.3, rate: 0.9 }, numbered("guns/machine-gun", 4)),
  launcher: sound({ volume: 0.85, maxVoices: 3, minGap: 0.1, steal: true, pitchSpread: 0.05, echo: 0.3, thump: 0.6, rate: 1.25 }, numbered("guns/launcher", 2)),
  // A burst's crackle, quick and light, so a held stream roars.
  flamethrower: sound({ volume: 0.3, maxVoices: 3, minGap: 0.08, steal: true, pitchSpread: 0.15, rate: 1.6 }, numbered("guns/flamethrower", 3)),
  railGun: sound({ volume: 1, maxVoices: 2, minGap: 0.2, steal: true, pitchSpread: 0.03, echo: 0.7, thump: 0.9, rate: 0.82 }, numbered("guns/rail-gun", 4)),
  dryFire: sound({ volume: 0.5, maxVoices: 1, minGap: 0.15, pitchSpread: 0 }, numbered("weapons/dry", 6)),
  reloadPistol: sound({ volume: 0.6, maxVoices: 1, minGap: 0.1, pitchSpread: 0 }, numbered("weapons/reload-pistol", 1)),
  reloadSmg: sound({ volume: 0.6, maxVoices: 1, minGap: 0.1, pitchSpread: 0 }, numbered("weapons/reload-smg", 2)),
  reloadShotgun: sound({ volume: 0.6, maxVoices: 1, minGap: 0.1, pitchSpread: 0 }, numbered("weapons/reload-shotgun", 2)),
  reloadRifle: sound({ volume: 0.6, maxVoices: 1, minGap: 0.1, pitchSpread: 0 }, numbered("weapons/reload-rifle", 2)),
  meleeHit: sound({ volume: 0.6, maxVoices: 3, minGap: 0.05, pitchSpread: 0.1 }, numbered("weapons/melee-hit", 6)),
  casing: sound({ volume: 0.25, maxVoices: 3, minGap: 0.05, pitchSpread: 0.15 }, numbered("weapons/casing", 5)),
  step: sound({ volume: 0.3, maxVoices: 1, minGap: 0.12, pitchSpread: 0.08 }, numbered("player/step", 5)),
  zombieStep: sound({ volume: 0.22, maxVoices: 3, minGap: 0.07, pitchSpread: 0.12, rate: 0.8 }, numbered("zombies/step", 4)),
  boardTear: sound({ volume: 0.55, maxVoices: 2, minGap: 0.15, pitchSpread: 0.1 }, numbered("world/board-tear", 7)),
  doorOpen: sound({ volume: 0.8, maxVoices: 1, minGap: 0.5, pitchSpread: 0 }, numbered("world/door", 2)),
  swing: sound({ volume: 0.5, maxVoices: 2, minGap: 0.08, pitchSpread: 0.08 }, numbered("weapons/swing", 4)),
  zombieHit: sound({ volume: 0.35, maxVoices: 4, minGap: 0.06, pitchSpread: 0.12 }, numbered("zombies/hit", 5)),
  zombieDeath: sound({ volume: 0.55, maxVoices: 4, minGap: 0.08, pitchSpread: 0.1 }, numbered("zombies/death", 4)),
  zombieGroan: sound({ volume: 0.3, maxVoices: 3, minGap: 0.6, pitchSpread: 0.15 }, numbered("zombies/groan", 6)),
  playerHurt: sound({ volume: 0.7, maxVoices: 1, minGap: 0.25, pitchSpread: 0.05 }, numbered("player/hurt", 3)),
  // A grunt as the blow lands, but not for every hit in a swarm.
  playerVoice: sound({ volume: 0.6, maxVoices: 1, minGap: 0.45, pitchSpread: 0.04 }, numbered("player/voice", 6)),
  explosion: sound({ volume: 0.9, maxVoices: 3, minGap: 0.05, pitchSpread: 0.05, echo: 0.6, thump: 0.9 }, numbered("world/explosion", 3)),
  coin: sound({ volume: 0.4, maxVoices: 3, minGap: 0.04, pitchSpread: 0.1 }, numbered("pickups/coin", 2)),
  ammo: sound({ volume: 0.5, maxVoices: 2, minGap: 0.05, pitchSpread: 0 }, numbered("pickups/ammo", 2)),
  powerUp: sound({ volume: 0.8, maxVoices: 1, minGap: 0.2, pitchSpread: 0 }, numbered("pickups/power-up", 1)),
  buy: sound({ volume: 0.6, maxVoices: 1, minGap: 0.1, pitchSpread: 0 }, numbered("ui/buy", 1)),
  // The power-up chime, a little deeper and with weight under it, as a gun levels up.
  upgrade: sound({ volume: 0.85, maxVoices: 1, minGap: 0.2, pitchSpread: 0, rate: 0.85, thump: 0.4 }, numbered("pickups/power-up", 1)),
  denied: sound({ volume: 0.5, maxVoices: 1, minGap: 0.2, pitchSpread: 0 }, numbered("ui/denied", 1)),
  board: sound({ volume: 0.5, maxVoices: 1, minGap: 0.1, pitchSpread: 0.08 }, numbered("world/board", 3)),
  roundStart: sound({ volume: 0.8, maxVoices: 1, minGap: 1, pitchSpread: 0 }, numbered("ui/round-start", 1)),
  roundCleared: sound({ volume: 0.8, maxVoices: 1, minGap: 1, pitchSpread: 0 }, numbered("ui/round-cleared", 1)),
  menuMove: sound({ volume: 0.4, maxVoices: 2, minGap: 0.04, pitchSpread: 0 }, numbered("ui/menu-move", 1)),
  menuConfirm: sound({ volume: 0.6, maxVoices: 1, minGap: 0.08, pitchSpread: 0 }, numbered("ui/menu-confirm", 1)),
  // Hounds bark as they come, growl when hit, snarl as they bite and whine as they die.
  houndBark: sound({ volume: 0.45, maxVoices: 2, minGap: 0.35, pitchSpread: 0.12 }, numbered("hounds/bark", 4)),
  houndHit: sound({ volume: 0.4, maxVoices: 3, minGap: 0.08, pitchSpread: 0.1 }, numbered("hounds/hit", 3)),
  houndBite: sound({ volume: 0.55, maxVoices: 2, minGap: 0.3, pitchSpread: 0.08 }, numbered("hounds/bite", 1)),
  houndDeath: sound({ volume: 0.55, maxVoices: 3, minGap: 0.1, pitchSpread: 0.1 }, numbered("hounds/death", 2)),
};

/**
 * The music track for each mood, under `public/audio`, or `null` for silence.
 */
export const MUSIC: Readonly<Record<TMood, TNullable<string>>> = {
  calm: "music/ambient-horror-track-01.ogg",
  tense: "music/insistent.ogg",
};
