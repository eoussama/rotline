import type { TNullable } from "@eoussama/core";
import type { TMood, TVoiceRules } from "../core/mix";
import type { TGunId } from "./weapons";



/**
 * Every sound effect the game plays. Guns are named after their weapon.
 */
export type TSoundId
  = | TGunId
    | "dryFire"
    | "reload"
    | "swing"
    | "zombieHit"
    | "zombieDeath"
    | "zombieGroan"
    | "playerHurt"
    | "explosion"
    | "coin"
    | "ammo"
    | "powerUp"
    | "buy"
    | "denied"
    | "board"
    | "roundStart"
    | "roundCleared"
    | "menuMove"
    | "menuConfirm";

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
}

/**
 * Builds a sound's entry.
 *
 * @param volume Its loudness
 * @param maxVoices The most copies at once
 * @param minGap The fewest seconds between starts
 * @param pitchSpread How far its pitch strays
 * @param files Its files, if sourced yet
 * @returns The sound
 */
function sound(volume: number, maxVoices: number, minGap: number, pitchSpread: number, files: readonly string[] = []): TSound {
  return { files, volume, maxVoices, minGap, pitchSpread };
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
 * Every sound effect. A sound without files stays silent, as the melee swing does for now.
 */
export const SOUNDS: Readonly<Record<TSoundId, TSound>> = {
  pistol: sound(0.55, 4, 0.03, 0.05, numbered("guns/pistol", 2)),
  smg: sound(0.45, 6, 0.02, 0.06, numbered("guns/smg", 2)),
  shotgun: sound(0.75, 3, 0.05, 0.04, numbered("guns/shotgun", 2)),
  rifle: sound(0.65, 4, 0.03, 0.04, numbered("guns/rifle", 1)),
  dryFire: sound(0.5, 1, 0.15, 0, numbered("weapons/dry", 1)),
  reload: sound(0.6, 1, 0.1, 0, numbered("weapons/reload", 2)),
  swing: sound(0.5, 2, 0.08, 0.08),
  zombieHit: sound(0.35, 4, 0.06, 0.12, numbered("zombies/hit", 5)),
  zombieDeath: sound(0.55, 4, 0.08, 0.1, numbered("zombies/death", 4)),
  zombieGroan: sound(0.3, 3, 0.6, 0.15, numbered("zombies/groan", 6)),
  playerHurt: sound(0.7, 1, 0.25, 0.05, numbered("player/hurt", 3)),
  explosion: sound(0.9, 3, 0.05, 0.05, numbered("world/explosion", 2)),
  coin: sound(0.4, 3, 0.04, 0.1, numbered("pickups/coin", 2)),
  ammo: sound(0.5, 2, 0.05, 0, numbered("pickups/ammo", 2)),
  powerUp: sound(0.8, 1, 0.2, 0, numbered("pickups/power-up", 1)),
  buy: sound(0.6, 1, 0.1, 0, numbered("ui/buy", 1)),
  denied: sound(0.5, 1, 0.2, 0, numbered("ui/denied", 1)),
  board: sound(0.5, 1, 0.1, 0.08, numbered("world/board", 3)),
  roundStart: sound(0.8, 1, 1, 0, numbered("ui/round-start", 1)),
  roundCleared: sound(0.8, 1, 1, 0, numbered("ui/round-cleared", 1)),
  menuMove: sound(0.4, 2, 0.04, 0, numbered("ui/menu-move", 1)),
  menuConfirm: sound(0.6, 1, 0.08, 0, numbered("ui/menu-confirm", 1)),
};

/**
 * The music track for each mood, under `public/audio`, or `null` for silence.
 */
export const MUSIC: Readonly<Record<TMood, TNullable<string>>> = {
  calm: "music/ambient-horror-track-01.ogg",
  tense: "music/insistent.ogg",
};
