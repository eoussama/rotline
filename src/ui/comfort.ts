import type { TPreferences } from "../core/preferences";

import { TEXT_SIZES } from "../core/preferences";



/**
 * Shows the interface the way the player reads it best: its text as large as they like, and what's good or
 * bad in colors they tell apart.
 *
 * @param preferences The player's preferences
 * @param preferences.textSize How large they like text
 * @param preferences.colorVision Which colors they tell apart
 */
export function applyComfort({ textSize, colorVision }: Pick<TPreferences, "textSize" | "colorVision">): void {
  const { dataset, style } = document.documentElement;

  dataset.vision = colorVision;
  style.setProperty("--type", String(TEXT_SIZES[textSize].scale));
}
