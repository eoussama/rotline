import type { TDistrict } from "../world/districts";
import { t } from "../core/words";



/**
 * The parts of town a match can be played in, as they're picked by name.
 */
export const ARENAS: Readonly<Record<TDistrict, { readonly name: string; readonly description: string }>> = {
  downtown: { name: t("Downtown"), description: t("Shops, squares and wide streets") },
  suburb: { name: t("Suburb"), description: t("Houses, hedges and gardens") },
  park: { name: t("Park"), description: t("Open and green, with little to hide behind") },
  roadworks: { name: t("Roadworks"), description: t("Dug up streets, full of cover") },
  wreck: { name: t("Pileup"), description: t("Wrecked cars, and fires still burning") },
  slum: { name: t("Shanty camp"), description: t("Tight and crowded, for fighting up close") },
  industrial: { name: t("Factories"), description: t("Yards, crates and barrels of acid") },
  docks: { name: t("Docks"), description: t("Freight stacked high by the water") },
};
