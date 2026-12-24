import type { TBox } from "../core/vec";
import type { TCue, TFlight } from "./cues";
import type { Seat, TOrder, TProfile } from "./seat";



/**
 * What someone else asks for over a frame, and what their screen shows meanwhile.
 */
export interface TAsk {
  readonly orders: readonly TOrder[];
  readonly view: TBox;
}

/**
 * Who else is in a run, and what each of them does: others over the network, or stand-ins that dev mode
 * tries a run out with.
 */
export interface TCompany {
  /** What each brings, by seat from the one after the player's */
  readonly profiles: readonly TProfile[];

  /**
   * Asks what one of them does over a frame.
   *
   * @param seat Their seat
   * @param own The frame time by the players' own clocks
   * @param seconds The frame time by the world's
   * @returns What they do
   */
  readonly ask: (seat: Seat, own: number, seconds: number) => TAsk;

  /**
   * Tells them of something that happened.
   *
   * @param cue What
   */
  readonly tell: (cue: TCue | TFlight) => void;
}
