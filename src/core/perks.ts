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
 * Gets what a perk machine offers: its perk, unless already bought this run.
 *
 * @param perk The machine's perk
 * @param owned The perks bought this run
 * @param score The run's score, which pays for it
 * @returns The offer
 */
export function perkOffer(perk: TPerkId, owned: ReadonlySet<TPerkId>, score: TScore): TOffer {
  const { name, description, price } = PERKS[perk];
  const blocked = owned.has(perk) ? "owned" : score.score < price ? "points" : null;

  return { action: "buyPerk", label: `${name}: ${description}`, price, scoreGate: 0, blocked };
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
