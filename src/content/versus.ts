import type { TNullable } from "@eoussama/core";
import type { TRegen } from "../core/health";
import type { TDistrict } from "../world/districts";
import type { TFeatureId } from "./features";
import type { TVersusId } from "./modes";
import type { TPerkId } from "./perks";
import type { TGunId, TMeleeId } from "./weapons";



/**
 * How zombies come into a match: how many at once for each player, how often one comes, in seconds, the
 * round they're as tough as at first, how often they grow a round tougher, in seconds, and how many more
 * come at once each time they do.
 */
export interface TIntruders {
  readonly each: number;
  readonly every: number;
  readonly round: number;
  readonly tougher: number;
  readonly more: number;
}

/**
 * The rules of a mode played against others.
 */
export interface TVersusRules {
  /** Seconds a match lasts, or `null` for one played to so many rounds won */
  readonly seconds: TNullable<number>;

  /** Rounds to win it by, or `null` for one played for kills */
  readonly wins: TNullable<number>;

  /** Whether players are on sides of two */
  readonly paired: boolean;

  readonly zombies: TNullable<TIntruders>;
}

/**
 * The rules of each mode. The last one standing is alone against zombies that keep coming faster, so a round
 * can't be sat out.
 */
export const VERSUS_RULES: Readonly<Record<TVersusId, TVersusRules>> = {
  deathmatch: { seconds: 480, wins: null, paired: false, zombies: null },
  infested: { seconds: 480, wins: null, paired: false, zombies: { each: 3, every: 1.4, round: 2, tougher: 75, more: 0.4 } },
  teams: { seconds: 480, wins: null, paired: true, zombies: null },
  lastStanding: { seconds: null, wins: 3, paired: false, zombies: { each: 1.5, every: 2.2, round: 1, tougher: 18, more: 1 } },
};

/**
 * What a match's host settles before it starts.
 */
export interface TMatchSetup {
  /** The part of town it's played in, or `null` for wherever suits it best */
  readonly place: TNullable<TDistrict>;

  /** Whether everyone starts the same, with everything there is to buy, or brings what they've unlocked */
  readonly even: boolean;

  /** Which of the others the host is with, where they play in twos, from 0 */
  readonly pairing: number;
}

/**
 * A match as it's played: what was settled, and how many there were as it started, which its arena is as big
 * as.
 */
export interface TMatchPlan extends TMatchSetup {
  readonly players: number;
}

/**
 * How a match goes with nothing else settled: anywhere, on equal footing.
 */
export const USUAL_MATCH: TMatchSetup = { place: null, even: true, pairing: 0 };

/**
 * How a match goes: seconds everyone waits before it's on and between a round's end and the next, how long
 * someone's out before they're back, how long nothing touches them then, how long after a hit it still counts
 * toward the kill, how long nobody but one side may be there before it's over, how many it takes, and how many
 * times over a kill heals whoever has a perk for it, as there are fewer to be had than against zombies.
 */
export const MATCH = { ready: 5, settled: 4.5, back: 3, guard: 1.6, blame: 7, alone: 6, players: 2, feast: 6 } as const;

/**
 * What a match pays in points to spend while it's on: what everyone starts with, for a kill, for having helped
 * with one, on top for felling whoever's ahead, and to everyone every so many seconds, so nobody's left with
 * nothing to spend.
 */
export const MATCH_POINTS = { start: 500, kill: 500, assist: 200, leader: 250, wage: 50, every: 12 } as const;

/**
 * What a match puts in the bank: for each minute of it, by place at the end, the minutes that take to pay in
 * full, the damage a minute that shows a player took part, and the damage a zombie killed counts for. It goes
 * by time and place, never by kills, so trading them with a friend earns nothing.
 */
export const MATCH_PAY = { minute: 340, places: [2400, 1400, 800, 400], full: 6, effort: 60, zombie: 15 } as const;

/**
 * How everyone's health comes back in a match, there being no machine for it: some seconds after the last hit,
 * all the way.
 */
export const MATCH_REGEN: TRegen = { delay: 6, rate: 0.09, cap: 1 };

/**
 * What a round does to another player at its full strength, out of the 100 health they have, for each pellet.
 * Set apart from what guns do to zombies, so neither is balanced at the cost of the other. A gun whose shell
 * does it all with its burst hits for nothing by itself.
 */
export const RIVAL_SHOTS: Readonly<Record<TGunId, number>> = {
  pistol: 15,
  smg: 7.5,
  shotgun: 10,
  rifle: 12,
  revolver: 36,
  sawedOff: 7.5,
  nailGun: 6.5,
  crossbow: 62,
  machineGun: 7,
  launcher: 0,
  flamethrower: 2.2,
  railGun: 85,
  burstRifle: 15,
  sweeper: 6.5,
  sniper: 74,
  ripper: 30,
  cryoGun: 2.1,
  arcCaster: 6.5,
  vortex: 0,
  rocketLauncher: 15,
  minigun: 4.5,
};

/**
 * What a blow does to another player, out of the 100 health they have. The chainsaw's is each time it bites.
 */
export const RIVAL_BLOWS: Readonly<Record<TMeleeId, number>> = {
  knife: 32,
  bat: 40,
  spear: 38,
  axe: 52,
  guitar: 50,
  sawBat: 46,
  machete: 29,
  sledge: 72,
  baton: 33,
  katana: 36,
  chainsaw: 8,
};

/**
 * How players hurt each other. What makes them stronger against zombies counts for less here, by a power of how
 * much stronger, up to a cap; a critical hit does a set share more; and the rest is for a blast, by what it
 * would do to whoever set it off, and the most of that; for how hard hits shove, against what they do to a
 * walker; for how much of its shove a wave gives; and for burning, each second for at most so long, being
 * chilled and being stunned: how much of their speed is left, for how long.
 */
export const RIVAL_HARM = {
  temper: 0.35,
  most: 1.6,
  critical: 1.25,
  blast: { times: 2.2, most: 90 },
  shove: { shot: 0.12, blow: 0.5, wave: 0.55 },
  burn: { perSecond: 8, seconds: 3, beat: 0.5 },
  chill: { pace: 0.62, seconds: 1.4 },
  stun: { pace: 0.3, share: 0.6, most: 1.8 },
  guard: 1.5,
} as const;

/**
 * What a match has none of, of all that can be left out of a run: there's nothing to build or drive in one, no one comes
 * along, and no round ends with a boss.
 */
export const IDLE_FEATURES: readonly TFeatureId[] = ["building", "defenses", "cars", "pugs", "twists", "butcher", "bosses", "elites"];

/**
 * Perks a match has no machines for: those for what isn't built in one, and the ones it settles for everyone.
 */
export const IDLE_PERKS: readonly TPerkId[] = ["lifeline", "tinkerer", "bloodMoney", "luckyCharm", "afterburner", "packLeader"];

/**
 * What felled someone, for word of it: a weapon, or something else.
 */
export type TMeans = TGunId | TMeleeId | "blast" | "fire" | "trap" | "thrown" | "horde";

/**
 * What slowing the world down does in a match, where the world is everyone's: whoever does it moves and fires
 * this much faster instead.
 */
export const RUSH = { haste: 1.3, fireRate: 1.4 } as const;

/**
 * How much of the others' health a player has to take to charge their survivor's ability in full, and how much
 * of it comes back by itself each second.
 */
export const MATCH_CHARGE = { dealt: 420, trickle: 1 / 150 } as const;

/**
 * How long after they fire a player's place shows at the edge of the others' screens, in seconds.
 */
export const HEARD = 2.5;
