import type { TNullable } from "@eoussama/core";
import type { TMood, TVoiceRules } from "../core/mix";
import type { TGunId } from "./weapons";



/**
 * Each line the announcer can say, and its file under `announcer/`.
 */
export const ANNOUNCER = {
  start: "start",
  firstBlood: "first-blood",
  rampage: "rampage",
  dominating: "dominating",
  unstoppable: "unstoppable",
  finalStand: "final-stand",
  lastManStanding: "last-man-standing",
  elimination: "elimination",
  annihilation: "annihilation",
  eradication: "eradication",
  targetLocked: "target-locked",
  enemyEliminated: "enemy-eliminated",
  payback: "payback",
  missionFailed: "mission-failed",
  missionAccomplished: "mission-accomplished",
  gameOver: "game-over",
} as const;

/**
 * A line the announcer can say.
 */
export type TAnnouncerLine = keyof typeof ANNOUNCER;

/**
 * The sound that says an announcer's line.
 */
export type TVoiceId = `voice:${TAnnouncerLine}`;

/**
 * Every sound effect the game plays. Guns are named after their weapon, and the announcer's lines
 * after what they say.
 */
export type TSoundId
  = | TGunId
    | TVoiceId
    | "dryFire"
    | "reloadPistol"
    | "reloadSmg"
    | "reloadShotgun"
    | "reloadRifle"
    | "rack"
    | "meleeHit"
    | "casing"
    | "step"
    | "zombieStep"
    | "boardTear"
    | "bodySlam"
    | "doorOpen"
    | "swing"
    | "zombieHit"
    | "zombieDeath"
    | "zombieGroan"
    | "growl"
    | "bellow"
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
    | "houndDeath"
    | "pugBark"
    | "pugBite"
    | "pugDeath"
    | "pugHit"
    | "spit"
    | "splat"
    | "scream"
    | "roar"
    | "cache"
    | "pop"
    | "farCrow"
    | "farMoan"
    | "farThunder"
    | "farSiren"
    | "farBlast"
    | "farCreak"
    | "farHelicopter";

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
  /**
   * Whether it's a far-off sound of the town around, which plays on the ambiance volume, muffled
   * and off to one side, rather than with the effects
   */
  readonly distant?: boolean;
  /**
   * Whether it's the announcer, who speaks clear over the fight: never dulled by a blast or a
   * wound, never deepened by slow motion
   */
  readonly voiceover?: boolean;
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
 * Every line the announcer says: one at a time, loud and clear, with the street's echo behind it.
 */
const VOICES = Object.fromEntries((Object.entries(ANNOUNCER) as [TAnnouncerLine, string][]).map(([line, file]) => [
  `voice:${line}`,
  sound({ volume: 0.95, maxVoices: 1, minGap: 0, steal: true, pitchSpread: 0, echo: 0.3, voiceover: true }, [`announcer/${file}.wav`]),
])) as Record<TVoiceId, TSound>;

/**
 * Every sound effect. A sound without files stays silent.
 */
export const SOUNDS: Readonly<Record<TSoundId, TSound>> = {
  ...VOICES,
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
  // Three crisp cracks, a rifle's played quicker.
  burstRifle: sound({ volume: 0.8, maxVoices: 6, minGap: 0.02, steal: true, pitchSpread: 0.03, echo: 0.3, thump: 0.3, rate: 1.14 }, numbered("guns/rifle", 7)),
  sweeper: sound({ volume: 0.75, maxVoices: 5, minGap: 0.04, steal: true, pitchSpread: 0.05, echo: 0.35, thump: 0.5, rate: 1.16 }, numbered("guns/shotgun", 4)),
  // One report that rolls down the street.
  sniper: sound({ volume: 1, maxVoices: 2, minGap: 0.1, steal: true, pitchSpread: 0.03, echo: 0.85, thump: 0.85, rate: 1.08 }, numbered("guns/rail-gun", 4)),
  // A saw blade thrown: a swing's whoosh, quick and thin.
  ripper: sound({ volume: 0.8, maxVoices: 4, minGap: 0.06, steal: true, pitchSpread: 0.06, rate: 1.35, thump: 0.35 }, numbered("weapons/swing", 4)),
  // Gas let out under pressure: a flame's roar, thinned to a hiss.
  cryoGun: sound({ volume: 0.2, maxVoices: 3, minGap: 0.08, steal: true, pitchSpread: 0.1, rate: 2.5 }, numbered("guns/flamethrower", 3)),
  // Its crackle is synthesized; this is only the snap under it.
  arcCaster: sound({ volume: 0.22, maxVoices: 4, minGap: 0.04, steal: true, pitchSpread: 0.12, rate: 2.1 }, numbered("guns/nail-gun", 2)),
  vortex: sound({ volume: 0.9, maxVoices: 2, minGap: 0.1, steal: true, pitchSpread: 0.04, echo: 0.5, thump: 0.9, rate: 0.72 }, numbered("guns/launcher", 2)),
  // A deep cough out of the tube; the rush as it flies off is synthesized.
  rocketLauncher: sound({ volume: 1, maxVoices: 2, minGap: 0.05, steal: true, pitchSpread: 0.04, echo: 0.55, thump: 0.8, rate: 0.85 }, numbered("guns/launcher", 2)),
  // The machine gun's crack, lighter and closer together, so held it tears like cloth.
  minigun: sound({ volume: 0.55, maxVoices: 9, minGap: 0.024, steal: true, pitchSpread: 0.04, echo: 0.25, thump: 0.25, rate: 1.12 }, numbered("guns/machine-gun", 4)),
  dryFire: sound({ volume: 0.5, maxVoices: 1, minGap: 0.15, pitchSpread: 0 }, numbered("weapons/dry", 6)),
  reloadPistol: sound({ volume: 0.6, maxVoices: 1, minGap: 0.1, pitchSpread: 0 }, numbered("weapons/reload-pistol", 1)),
  reloadSmg: sound({ volume: 0.6, maxVoices: 1, minGap: 0.1, pitchSpread: 0 }, numbered("weapons/reload-smg", 2)),
  reloadShotgun: sound({ volume: 0.6, maxVoices: 1, minGap: 0.1, pitchSpread: 0 }, numbered("weapons/reload-shotgun", 2)),
  reloadRifle: sound({ volume: 0.6, maxVoices: 1, minGap: 0.1, pitchSpread: 0 }, numbered("weapons/reload-rifle", 2)),
  // The slide racked as a run starts.
  rack: sound({ volume: 0.42, maxVoices: 1, minGap: 0.5, pitchSpread: 0, rate: 0.82, echo: 0.5 }, numbered("weapons/rack", 1)),
  meleeHit: sound({ volume: 0.6, maxVoices: 3, minGap: 0.05, pitchSpread: 0.1 }, numbered("weapons/melee-hit", 6)),
  casing: sound({ volume: 0.25, maxVoices: 3, minGap: 0.05, pitchSpread: 0.15 }, numbered("weapons/casing", 5)),
  step: sound({ volume: 0.3, maxVoices: 1, minGap: 0.12, pitchSpread: 0.08 }, numbered("player/step", 5)),
  zombieStep: sound({ volume: 0.22, maxVoices: 3, minGap: 0.07, pitchSpread: 0.12, rate: 0.8 }, numbered("zombies/step", 4)),
  boardTear: sound({ volume: 0.55, maxVoices: 2, minGap: 0.15, pitchSpread: 0.1 }, numbered("world/board-tear", 7)),
  doorOpen: sound({ volume: 0.8, maxVoices: 1, minGap: 0.5, pitchSpread: 0 }, numbered("world/door", 2)),
  swing: sound({ volume: 0.5, maxVoices: 2, minGap: 0.08, pitchSpread: 0.08 }, numbered("weapons/swing", 4)),
  zombieHit: sound({ volume: 0.35, maxVoices: 4, minGap: 0.06, pitchSpread: 0.12 }, numbered("zombies/hit", 5)),
  // A body thrown into a wall: a heavy, low thud.
  bodySlam: sound({ volume: 0.6, maxVoices: 3, minGap: 0.06, pitchSpread: 0.12, rate: 0.6, thump: 0.55 }, numbered("zombies/hit", 5)),
  zombieDeath: sound({ volume: 0.55, maxVoices: 4, minGap: 0.08, pitchSpread: 0.1 }, numbered("zombies/death", 4)),
  zombieGroan: sound({ volume: 0.3, maxVoices: 3, minGap: 0.6, pitchSpread: 0.15 }, numbered("zombies/groan", 6)),
  // The blow itself, under the voice of whoever took it.
  playerHurt: sound({ volume: 0.5, maxVoices: 1, minGap: 0.25, pitchSpread: 0.05 }, numbered("player/hurt", 3)),
  // A grunt as the blow lands, but not for every hit in a swarm.
  playerVoice: sound({ volume: 0.7, maxVoices: 1, minGap: 0.6, pitchSpread: 0.03 }, numbered("player/voice", 6)),
  explosion: sound({ volume: 0.9, maxVoices: 3, minGap: 0.05, pitchSpread: 0.05, echo: 0.6, thump: 0.9 }, numbered("world/explosion", 3)),
  coin: sound({ volume: 0.4, maxVoices: 3, minGap: 0.04, pitchSpread: 0.1 }, numbered("pickups/coin", 2)),
  ammo: sound({ volume: 0.5, maxVoices: 2, minGap: 0.05, pitchSpread: 0 }, numbered("pickups/ammo", 2)),
  powerUp: sound({ volume: 0.8, maxVoices: 1, minGap: 0.2, pitchSpread: 0 }, numbered("pickups/power-up", 1)),
  buy: sound({ volume: 0.6, maxVoices: 1, minGap: 0.1, pitchSpread: 0 }, numbered("ui/buy", 1)),
  // The power-up chime, a little deeper and with weight under it, as a gun levels up.
  upgrade: sound({ volume: 0.85, maxVoices: 1, minGap: 0.2, pitchSpread: 0, rate: 0.85, thump: 0.4 }, numbered("pickups/power-up", 1)),
  denied: sound({ volume: 0.5, maxVoices: 1, minGap: 0.2, pitchSpread: 0 }, numbered("ui/denied", 1)),
  board: sound({ volume: 0.5, maxVoices: 1, minGap: 0.1, pitchSpread: 0.08 }, numbered("world/board", 3)),
  // A war horn as the horde comes, echoing down the streets.
  roundStart: sound({ volume: 0.75, maxVoices: 1, minGap: 1, pitchSpread: 0, echo: 0.45 }, numbered("world/horn", 1)),
  roundCleared: sound({ volume: 0.8, maxVoices: 1, minGap: 1, pitchSpread: 0 }, numbered("ui/round-cleared", 1)),
  menuMove: sound({ volume: 0.4, maxVoices: 2, minGap: 0.04, pitchSpread: 0 }, numbered("ui/menu-move", 1)),
  menuConfirm: sound({ volume: 0.6, maxVoices: 1, minGap: 0.08, pitchSpread: 0 }, numbered("ui/menu-confirm", 1)),
  // Hounds bark as they come, growl when hit, snarl as they bite and whine as they die.
  houndBark: sound({ volume: 0.45, maxVoices: 2, minGap: 0.35, pitchSpread: 0.12 }, numbered("hounds/bark", 4)),
  houndHit: sound({ volume: 0.4, maxVoices: 3, minGap: 0.08, pitchSpread: 0.1 }, numbered("hounds/hit", 3)),
  houndBite: sound({ volume: 0.55, maxVoices: 2, minGap: 0.3, pitchSpread: 0.08 }, numbered("hounds/bite", 1)),
  houndDeath: sound({ volume: 0.55, maxVoices: 3, minGap: 0.1, pitchSpread: 0.1 }, numbered("hounds/death", 2)),
  // The pug has the hounds' voice, much higher and lighter: a yap as it brings something, a nip as it bites, and a yelp as it's hurt.
  pugBark: sound({ volume: 0.2, maxVoices: 1, minGap: 5, pitchSpread: 0.08, rate: 1.75 }, numbered("hounds/bark", 4)),
  pugBite: sound({ volume: 0.3, maxVoices: 1, minGap: 0.5, pitchSpread: 0.08, rate: 1.6 }, numbered("hounds/bite", 1)),
  pugHit: sound({ volume: 0.3, maxVoices: 1, minGap: 0.4, pitchSpread: 0.08, rate: 1.7 }, numbered("hounds/hit", 3)),
  pugDeath: sound({ volume: 0.4, maxVoices: 2, minGap: 0.1, pitchSpread: 0.08, rate: 1.6 }, numbered("hounds/death", 2)),
  // A spitter's hawk, the wet slap of acid landing, a screamer's shriek, and a boss's roar.
  spit: sound({ volume: 0.55, maxVoices: 3, minGap: 0.1, pitchSpread: 0.1 }, numbered("zombies/spit", 2)),
  splat: sound({ volume: 0.5, maxVoices: 3, minGap: 0.05, pitchSpread: 0.12 }, numbered("zombies/splat", 2)),
  scream: sound({ volume: 0.75, maxVoices: 2, minGap: 0.5, pitchSpread: 0.08, rate: 0.85, echo: 0.4 }, numbered("zombies/scream", 2)),
  // The horde's own voices, played deep: what warns of a special attack, and what comes with it.
  growl: sound({ volume: 0.6, maxVoices: 3, minGap: 0.12, pitchSpread: 0.08, rate: 0.5, echo: 0.25 }, numbered("zombies/groan", 6)),
  bellow: sound({ volume: 0.85, maxVoices: 2, minGap: 0.3, steal: true, pitchSpread: 0.06, rate: 0.72, echo: 0.45, thump: 0.5 }, numbered("zombies/roar", 3)),
  roar: sound({ volume: 0.9, maxVoices: 1, minGap: 1, pitchSpread: 0.05, rate: 0.7, echo: 0.5, thump: 0.6 }, numbered("zombies/roar", 3)),
  // The power-up chime, deeper and with weight under it, as a cache is opened.
  cache: sound({ volume: 0.9, maxVoices: 1, minGap: 0.3, pitchSpread: 0, rate: 0.75, thump: 0.5 }, numbered("pickups/power-up", 1)),
  // Small bursts, such as explosive tips', on the explosion's files but with their own voices, so
  // a fast gun's pops never crowd out a real blast, and without its thump or echo.
  pop: sound({ volume: 0.35, maxVoices: 4, minGap: 0.04, steal: true, pitchSpread: 0.1 }, numbered("world/explosion", 3)),
  // The town around, far off: crows, the dead moaning, thunder, sirens, a blast, creaking and a
  // helicopter that never lands.
  farCrow: sound({ volume: 0.4, maxVoices: 1, minGap: 2, pitchSpread: 0.1, distant: true }, numbered("ambience/crow", 3)),
  farMoan: sound({ volume: 0.35, maxVoices: 1, minGap: 3, pitchSpread: 0.15, rate: 0.85, distant: true }, numbered("ambience/moan", 2)),
  farThunder: sound({ volume: 0.55, maxVoices: 1, minGap: 10, pitchSpread: 0.08, distant: true }, numbered("ambience/thunder", 1)),
  farSiren: sound({ volume: 0.3, maxVoices: 1, minGap: 10, pitchSpread: 0.04, distant: true }, numbered("ambience/siren", 2)),
  farBlast: sound({ volume: 0.5, maxVoices: 1, minGap: 10, pitchSpread: 0.1, distant: true }, numbered("ambience/blast", 1)),
  farCreak: sound({ volume: 0.35, maxVoices: 1, minGap: 5, pitchSpread: 0.1, rate: 0.8, distant: true }, numbered("ambience/creak", 1)),
  farHelicopter: sound({ volume: 0.45, maxVoices: 1, minGap: 30, pitchSpread: 0.03, distant: true }, numbered("ambience/helicopter", 1)),
};

/**
 * The wind that blows through the town the whole time, under the music, on the ambiance volume.
 * It loops seamlessly, so it plays from memory rather than streaming.
 */
export const BED = "ambience/wind.ogg";

/**
 * How likely each far-off sound is to be the next one heard, between rounds and while fighting:
 * crows and creaks in the quiet, the dead and the blasts of others' fights in the thick of it.
 */
export const DISTANT: readonly { readonly id: TSoundId; readonly weight: Readonly<Record<TMood, number>> }[] = [
  { id: "farCrow", weight: { calm: 4, tense: 1 } },
  { id: "farMoan", weight: { calm: 2, tense: 3 } },
  { id: "farThunder", weight: { calm: 2, tense: 2 } },
  { id: "farSiren", weight: { calm: 1.5, tense: 1 } },
  { id: "farBlast", weight: { calm: 0.5, tense: 2 } },
  { id: "farCreak", weight: { calm: 2, tense: 0.5 } },
  { id: "farHelicopter", weight: { calm: 0.6, tense: 0.3 } },
];

/**
 * The music track for each mood, under `public/audio`, or `null` for silence.
 */
export const MUSIC: Readonly<Record<TMood, TNullable<string>>> = {
  calm: "music/ambient-horror-track-01.ogg",
  tense: "music/insistent.ogg",
};
