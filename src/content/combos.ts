import type { TComboCall } from "../core/feel";
import type { TWarpShape } from "../core/time-warp";
import type { TAnnouncerLine } from "./sounds";
import { t } from "../core/words";



/**
 * A kill streak worth calling out: how long, its call, and the line the announcer says it with.
 */
export interface TStreakCall extends TComboCall {
  readonly line: TAnnouncerLine;
}

/**
 * The combo lengths announced on screen, from the smallest up.
 */
export const COMBO_CALLS: readonly TStreakCall[] = [
  { kills: 10, name: t("Rampage"), line: "rampage" },
  { kills: 25, name: t("Dominating"), line: "dominating" },
  { kills: 50, name: t("Unstoppable"), line: "unstoppable" },
  { kills: 100, name: t("Final stand"), line: "finalStand" },
  { kills: 200, name: t("Last man standing"), line: "lastManStanding" },
];

/**
 * A burst of kills almost at once worth calling out: how many, its call and the announcer's line
 * for it, how big a moment it is, from 1 up, and the beat of slow motion it brings.
 */
export interface TMultiKill extends TStreakCall {
  readonly tier: number;
  readonly slow: TWarpShape;
}

/**
 * The bursts of kills announced on screen, from the smallest up: the bigger the burst, the longer
 * the world slows to take it in.
 */
export const MULTI_KILLS: readonly TMultiKill[] = [
  { kills: 4, name: t("Elimination"), line: "elimination", tier: 1, slow: { speed: 0.4, hold: 0.08, ease: 0.2 } },
  { kills: 7, name: t("Annihilation"), line: "annihilation", tier: 2, slow: { speed: 0.25, hold: 0.16, ease: 0.3 } },
  { kills: 12, name: t("Eradication"), line: "eradication", tier: 3, slow: { speed: 0.15, hold: 0.28, ease: 0.4 } },
];
