import { describe, expect, it } from "vitest";

import { goDown, noneStanding, stepDown, UP } from "../src/core/downs";



const RULES = { bleed: 30, revive: 3, keep: 0.5 };

describe("downs", () => {
  it("bleeds out when no one comes", () => {
    const down = goDown(RULES);

    expect(stepDown(down, 29, false, RULES).standing.state).toBe("down");
    expect(stepDown(down, 30, false, RULES).standing.state).toBe("out");
  });

  it("gets picked up by a partner who holds on long enough, the bleeding waiting meanwhile", () => {
    let standing = goDown(RULES);
    let revived = false;

    for (let step = 0; step < 4 && !revived; step++) {
      ({ standing, revived } = stepDown(standing, 1, true, RULES));
    }

    expect(revived).toBe(true);
    expect(standing).toEqual(UP);
  });

  it("starts the picking up over when the partner lets go", () => {
    const half = stepDown(goDown(RULES), 2, true, RULES).standing;
    const dropped = stepDown(half, 0.1, false, RULES).standing;

    expect(dropped).toMatchObject({ state: "down", revive: 0 });
  });

  it("leaves the standing alone", () => {
    expect(stepDown(UP, 5, false, RULES)).toEqual({ standing: UP, revived: false });
  });

  it("ends the run only once no one is left standing", () => {
    expect(noneStanding([UP, goDown(RULES)])).toBe(false);
    expect(noneStanding([goDown(RULES), { state: "out" }])).toBe(true);
  });
});
