import type { TPerkId } from "../content/perks";
import type { TLoadout } from "./loadout";
import type { TScore } from "./scoring";
import type { TOffer } from "./stations";

import { PERKS } from "../content/perks";



/**
 * The extra gun slot Pack Mule adds.
 */
const PACK_MULE_SLOTS = 3;

/**
 * The ranks of the perks bought this run: none for a perk not bought.
 */
export type TPerkRanks = ReadonlyMap<TPerkId, number>;

/**
 * Gets how many ranks a perk has.
 *
 * @param perk The perk
 * @returns Its ranks, 1 or 2
 */
export function perkRanks(perk: TPerkId): number {
  return PERKS[perk].rankTwo ? 2 : 1;
}

/**
 * Gets what a perk machine offers: its perk, then once that's owned its second rank, stronger and
 * dearer; once every rank is owned, nothing more.
 *
 * @param perk The machine's perk
 * @param ranks The ranks of the perks bought this run
 * @param score The run's score, which pays for it
 * @returns The offer
 */
export function perkOffer(perk: TPerkId, ranks: TPerkRanks, score: TScore): TOffer {
  const { name, description, price, rankTwo, color } = PERKS[perk];
  const rank = ranks.get(perk) ?? 0;
  const next = rank >= 1 && rankTwo ? { label: `${name} II`, detail: rankTwo.description, price: rankTwo.price } : { label: name, detail: description, price };
  const blocked = rank >= perkRanks(perk) ? "owned" : score.score < next.price ? "points" : null;

  return { action: "buyPerk", ...next, color, scoreGate: 0, blocked };
}

/**
 * Names a perk at a rank, such as "Tough Skin II".
 *
 * @param perk The perk
 * @param rank Its rank
 * @returns The name
 */
export function perkName(perk: TPerkId, rank: number): string {
  return rank >= 2 ? `${PERKS[perk].name} II` : PERKS[perk].name;
}

/**
 * Applies a perk's effect on the loadout: Pack Mule adds a gun slot. Other perks work through the
 * player and the arsenal.
 *
 * @param loadout The loadout
 * @param perk The perk bought
 * @returns The new loadout
 */
export function perkLoadout(loadout: TLoadout, perk: TPerkId): TLoadout {
  return perk === "packMule" ? { ...loadout, slots: PACK_MULE_SLOTS } : loadout;
}
