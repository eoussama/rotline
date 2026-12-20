/**
 * A zombie on fire: how long it keeps burning, and how much it takes each second.
 */
export interface TBurn {
  readonly seconds: number;
  readonly perSecond: number;
}

/**
 * Not burning.
 */
export const UNBURNT: TBurn = { seconds: 0, perSecond: 0 };

/**
 * Sets something alight, or feeds a fire already burning: it burns for the longer of the two
 * times, at the hotter of the two rates, so fresh flames never cool a hotter fire.
 *
 * @param burn How it burns now
 * @param seconds How long the new flames burn
 * @param perSecond How much they take each second
 * @returns How it burns
 */
export function ignite(burn: TBurn, seconds: number, perSecond: number): TBurn {
  return { seconds: Math.max(burn.seconds, seconds), perSecond: Math.max(burn.perSecond, perSecond) };
}

/**
 * Burns for a frame: the damage it takes, never past the fire's end, and the fire left.
 *
 * @param burn How it burns
 * @param seconds The frame time
 * @returns The fire left, and the damage taken this frame
 */
export function stepBurn(burn: TBurn, seconds: number): { readonly burn: TBurn; readonly damage: number } {
  if (burn.seconds <= 0) {
    return { burn: UNBURNT, damage: 0 };
  }

  const burnt = Math.min(seconds, burn.seconds);
  const left = burn.seconds - burnt;

  return { burn: left > 0 ? { ...burn, seconds: left } : UNBURNT, damage: burn.perSecond * burnt };
}
