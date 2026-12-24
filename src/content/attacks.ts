import type { TZombieKind } from "./zombies";



/**
 * What a zombie's special attacks sound like, over what the attack itself does.
 */
export interface TAttackVoice {
  /** Its growl as it readies a move, in hertz: the bigger it is, the deeper */
  readonly growl: number;
  /** How fast its recorded growls and roars play, as a share of their own rate: the bigger it is, the slower */
  readonly rate: number;
  /** Whether it revs a chainsaw instead of growling */
  readonly revs?: boolean;
}

/**
 * The voice of whatever has none of its own.
 */
const COMMON: TAttackVoice = { growl: 88, rate: 1.2 };

/**
 * Those with a voice of their own, so each can be told by ear before it's seen.
 */
const VOICES: Partial<Readonly<Record<TZombieKind, TAttackVoice>>> = {
  brute: { growl: 66, rate: 1 },
  leaper: { growl: 124, rate: 1.7 },
  gravecaller: { growl: 74, rate: 0.85 },
  butcher: { growl: 56, rate: 0.94 },
  boss: { growl: 42, rate: 0.76 },
  matriarch: { growl: 52, rate: 1.14 },
  sawyer: { growl: 60, rate: 1.05, revs: true },
};

/**
 * Finds what a zombie's special attacks sound like.
 *
 * @param kind Which
 * @returns Its voice
 */
export function voiceOf(kind: TZombieKind): TAttackVoice {
  return VOICES[kind] ?? COMMON;
}
