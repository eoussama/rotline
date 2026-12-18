import type { TControl } from "../src/actors/characters/intent";

import { describe, expect, it } from "vitest";

import { readIntent } from "../src/actors/characters/intent";



/**
 * Builds an `isHeld` check where only the given controls are held.
 *
 * @param held The controls held down
 * @returns A check that is true for the held controls only
 */
function holding(...held: TControl[]): (control: TControl) => boolean {
  return control => held.includes(control);
}

describe("readIntent", () => {
  it("is idle when nothing is held", () => {
    expect(readIntent(holding())).toEqual({ action: "idle" });
  });

  it.each(["up", "down", "left", "right"] as const)("moves %s when only that key is held", (direction) => {
    expect(readIntent(holding(direction))).toEqual({ action: "move", direction });
  });

  it("attacks when only the attack key is held", () => {
    expect(readIntent(holding("attack"))).toEqual({ action: "attack" });
  });

  it("never moves diagonally, preferring up, then down, then left, then right", () => {
    expect(readIntent(holding("right", "up"))).toEqual({ action: "move", direction: "up" });
    expect(readIntent(holding("left", "down"))).toEqual({ action: "move", direction: "down" });
    expect(readIntent(holding("right", "left"))).toEqual({ action: "move", direction: "left" });
  });

  it("moves rather than attacks when both are held", () => {
    expect(readIntent(holding("attack", "right"))).toEqual({ action: "move", direction: "right" });
  });
});
