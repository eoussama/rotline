import type { TPerkId, TPerkRank } from "../content/perks";
import type { TStock } from "./armory";
import type { TLoadout } from "./loadout";
import type { TScore } from "./scoring";
import type { TOffer } from "./stations";

import { PACK_PERK, perkEffect, PERKS } from "../content/perks";
import { FULL_STOCK, inStock } from "./armory";
import { roman } from "./format";
import { atRank } from "./ranks";



/**
 * The ranks of the perks bought this run: none for a perk not bought.
 */
export type TPerkRanks = ReadonlyMap<TPerkId, number>;

/**
 * Gets how many ranks a perk has.
 *
 * @param perk The perk
 * @returns How many
 */
export function perkRanks(perk: TPerkId): number {
  return PERKS[perk].ranks.length;
}

/**
 * Checks whether a rank of Pack Leader brings one more along, rather than only making those already there tougher.
 *
 * @param rank Which, from 1
 * @returns Whether it does
 */
function growsPack(rank: number): boolean {
  return rank === 1 || perkEffect(PACK_PERK, rank).pugs > perkEffect(PACK_PERK, rank - 1).pugs;
}

/**
 * Gets what a perk machine offers: its perk, then once that's owned its next rank, stronger and
 * dearer; once every rank is owned, nothing more.
 *
 * @param perk The machine's perk
 * @param ranks The ranks of the perks bought this run
 * @param score The run's score, which pays for it
 * @param stock What the player can buy; everything by default
 * @param wiped Whether all that came along with them fell, whom being tougher does no good
 * @returns The offer
 */
export function perkOffer(perk: TPerkId, ranks: TPerkRanks, score: TScore, stock: TStock = FULL_STOCK, wiped = false): TOffer {
  const rank = Math.min((ranks.get(perk) ?? 0) + 1, perkRanks(perk));
  const { description, price } = perkRank(perk, rank);
  const blocked = !inStock(stock, "perk", perk) ? "armory" : (ranks.get(perk) ?? 0) >= perkRanks(perk) ? "owned" : score.score < price ? "points" : perk === PACK_PERK && wiped && !growsPack(rank) ? "fallen" : null;

  return { action: "buyPerk", label: perkName(perk, rank), detail: description, price, color: PERKS[perk].color, scoreGate: 0, blocked };
}

/**
 * Gets one of a perk's ranks.
 *
 * @param perk The perk
 * @param rank Which, from 1; past its last, its last
 * @returns What it does then, and what it costs
 */
export function perkRank(perk: TPerkId, rank: number): TPerkRank {
  return atRank(PERKS[perk].ranks, rank);
}

/**
 * Names a perk at a rank, such as "Tough Skin II".
 *
 * @param perk The perk
 * @param rank Its rank
 * @returns The name
 */
export function perkName(perk: TPerkId, rank: number): string {
  return rank >= 2 ? `${PERKS[perk].name} ${roman(rank)}` : PERKS[perk].name;
}

/**
 * Applies a perk's effect on the loadout: Pack Mule adds gun slots, and
 * Tinkerer makes defenses cheaper. Other perks work through the
 * player and the arsenal.
 *
 * @param loadout The loadout
 * @param perk The perk bought
 * @param rank Its rank
 * @returns The new loadout
 */
export function perkLoadout(loadout: TLoadout, perk: TPerkId, rank = 1): TLoadout {
  switch (perk) {
    case "packMule":
      return { ...loadout, slots: perkEffect("slots", rank) };

    case "tinkerer":
      return { ...loadout, defenseDiscount: perkEffect("tinkerer", rank).price };

    default:
      return loadout;
  }
}
