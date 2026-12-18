import type { TPlacedStation } from "../core/stations";



/**
 * A map as authored: its tiles as rows of text (see `parseMap`), and the stations on its walls.
 */
export interface TMapLayout {
  readonly rows: readonly string[];
  readonly stations: readonly TPlacedStation[];
}
