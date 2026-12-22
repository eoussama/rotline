/**
 * A screen's or a view's size, in any unit.
 */
export interface TViewSize {
  readonly width: number;
  readonly height: number;
}

/**
 * Finds how much to scale the world for a screen of any shape to show at least a given part of it.
 * The screen's long side is matched to the part's long side, so a screen held upright shows the same
 * part turned on its side, everything in it the same size.
 *
 * @param screen The screen's size
 * @param shown The size of the part of the world to show at least
 * @returns The scale, in screen units per world unit
 */
export function viewScale(screen: TViewSize, shown: TViewSize): number {
  return Math.min(longSide(screen) / longSide(shown), shortSide(screen) / shortSide(shown));
}

/**
 * Gets a view's short side: its height held sideways, its width held upright.
 *
 * @param view The view's size
 * @returns The length
 */
export function shortSide(view: TViewSize): number {
  return Math.min(view.width, view.height);
}

/**
 * Whether a view is upright, as on a phone held that way: at least as tall as it's wide, which is
 * when stylesheets take a screen for a portrait one too.
 *
 * @param view The view's size
 * @returns Whether it's upright
 */
export function isUpright(view: TViewSize): boolean {
  return view.height >= view.width;
}

/**
 * Gets a view's long side.
 *
 * @param view The view's size
 * @returns The length
 */
function longSide(view: TViewSize): number {
  return Math.max(view.width, view.height);
}
