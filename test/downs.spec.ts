import { describe, expect, it } from "vitest";

import { goDown, stepDown, UP } from "../src/core/downs";



const RULES = { bleed: 30, help: 3, keep: 0.5, guard: 2 };

describe("downs", () => {
  it("bleeds out when no one comes", () => {
    const down = goDown(RULES);

    expect(stepDown(down, 29, false, RULES).standing.state).toBe("down");
    expect(stepDown(down, 30, false, RULES).standing.state).toBe("out");
  });

  it("gets up with a teammate who holds on long enough, the bleeding waiting meanwhile", () => {
    let standing = goDown(RULES);
    let up = false;

    for (let step = 0; step < 4 && !up; step++) {
      ({ standing, up } = stepDown(standing, 1, true, RULES));
    }

    expect(up).toBe(true);
    expect(standing).toEqual(UP);
  });

  it("starts being helped up over when the teammate lets go", () => {
    const half = stepDown(goDown(RULES), 2, true, RULES).standing;
    const dropped = stepDown(half, 0.1, false, RULES).standing;

    expect(dropped).toMatchObject({ state: "down", helped: 0 });
  });

  it("leaves those who are up, or out, as they are", () => {
    expect(stepDown(UP, 5, false, RULES)).toEqual({ standing: UP, up: false });
    expect(stepDown({ state: "out" }, 5, true, RULES)).toEqual({ standing: { state: "out" }, up: false });
  });
});
