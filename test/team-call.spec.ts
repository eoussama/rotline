import { describe, expect, it } from "vitest";

import { UP } from "../src/core/downs";
import { callFor, canCall, fadeCall, GRATEFUL, startCall } from "../src/core/team-call";



describe("calls to the team", () => {
  it("say what fits how the player is", () => {
    expect(callFor(UP, 0)).toBe("here");
    expect(callFor(UP, GRATEFUL)).toBe("thanks");
    expect(callFor({ state: "down", bleed: 20, helped: 0 }, GRATEFUL)).toBe("help");
    expect(callFor({ state: "out" }, 0)).toBeNull();
  });

  it("show for a while, and can't be strung together", () => {
    const calling = startCall("here");

    expect(canCall(null)).toBe(true);
    expect(canCall(calling)).toBe(false);
    expect(canCall(fadeCall(calling, 1))).toBe(false);
    expect(canCall(fadeCall(calling, 1.5))).toBe(true);
    expect(fadeCall(calling, 4)).toBeNull();
    expect(fadeCall(null, 1)).toBeNull();
  });
});
