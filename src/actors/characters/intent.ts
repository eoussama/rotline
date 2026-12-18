import type { TDirection } from "./direction";



/**
 * A control the player can hold.
 */
export type TControl = TDirection | "attack";

/**
 * What the player wants to do this frame.
 */
export type TIntent
  = | { readonly action: "move"; readonly direction: TDirection }
    | { readonly action: "attack" }
    | { readonly action: "idle" };

/**
 * Controls in the order they are checked. The first one held wins, so movement never goes diagonal.
 */
const PRIORITY: readonly TControl[] = ["up", "down", "left", "right", "attack"];

/**
 * Reads the player's intent from the controls held this frame.
 *
 * @param isHeld Whether a control is held down
 * @returns The intent of the first held control, or idle when none is held
 */
export function readIntent(isHeld: (control: TControl) => boolean): TIntent {
  const control = PRIORITY.find(candidate => isHeld(candidate));

  if (control === undefined) {
    return { action: "idle" };
  }

  if (control === "attack") {
    return { action: "attack" };
  }

  return { action: "move", direction: control };
}
