import { describe, expect, it } from "vitest";

import { COMBO_CALLS, MULTI_KILLS } from "../src/content/combos";
import { addTrauma, beatsBetween, comboCall, countBurst, decayTrauma, hurtFlash, kickTrauma, litShare, QUIET, rollToward, shakeOffset, shotTrauma, shownDamage, smoothDamp, smoothDampVec, squash, woundedness, zoomBy } from "../src/core/feel";
import { length } from "../src/core/vec";



describe("screen shake", () => {
  it("piles trauma up to 1 and drains it to 0", () => {
    expect(addTrauma(0.8, 0.5)).toBe(1);
    expect(addTrauma(0.2, -1)).toBe(0.2);
    expect(decayTrauma(0.5, 0.1, 2)).toBeCloseTo(0.3);
    expect(decayTrauma(0.1, 1, 2)).toBe(0);
  });

  it("doesn't move the camera without trauma, and moves it at most the full offset", () => {
    expect(length(shakeOffset(0, 1.3, 10, 30))).toBe(0);

    for (let time = 0; time < 2; time += 0.01) {
      const offset = shakeOffset(1, time, 10, 30);

      expect(Math.abs(offset.x)).toBeLessThanOrEqual(10);
      expect(Math.abs(offset.y)).toBeLessThanOrEqual(10);
    }
  });

  it("shakes far less at low trauma than at high", () => {
    let low = 0;
    let high = 0;

    for (let time = 0; time < 2; time += 0.01) {
      low = Math.max(low, length(shakeOffset(0.3, time, 10, 30)));
      high = Math.max(high, length(shakeOffset(1, time, 10, 30)));
    }

    expect(low).toBeLessThan(high / 5);
  });

  it("kicks up to a shot's trauma without piling shots up", () => {
    expect(kickTrauma(0.1, 0.3)).toBe(0.3);
    expect(kickTrauma(0.5, 0.3)).toBe(0.5);
    expect(kickTrauma(0.3, 0.3)).toBe(0.3);
  });

  it("kicks harder for heavier shots, up to a cap", () => {
    expect(shotTrauma(1, 1, 0.05, 0.2)).toBeCloseTo(0.05);
    expect(shotTrauma(1, 6, 0.05, 0.2)).toBe(0.2);
  });
});

describe("squash", () => {
  it("lands wide and short, and comes back to rest once its time is up", () => {
    const landed = squash(0, 0.2, 0.2);

    expect(landed.x).toBeCloseTo(1.2);
    expect(landed.y).toBeLessThan(1);
    expect(squash(0.2, 0.2, 0.2)).toEqual({ x: 1, y: 1 });
    expect(squash(5, 0.2, 0.2)).toEqual({ x: 1, y: 1 });
    expect(squash(0.05, 0.2, 0)).toEqual({ x: 1, y: 1 });
  });

  it("springs past its rest, tall and thin, before it settles", () => {
    let tallest = 1;

    for (let age = 0; age < 0.2; age += 0.005) {
      tallest = Math.max(tallest, squash(age, 0.2, 0.2).y);
    }

    expect(tallest).toBeGreaterThan(1.01);
    expect(tallest).toBeLessThan(1.2);
  });
});

describe("rolling counts", () => {
  it("rolls up toward the real count, quickly at first, and lands on it exactly", () => {
    const first = rollToward(0, 1000, 0.05, 12);

    expect(first).toBeGreaterThan(400);
    expect(first).toBeLessThan(1000);
    expect(rollToward(999.5, 1000, 0.016, 12)).toBe(1000);
    expect(rollToward(1000, 1000, 0.1, 12)).toBe(1000);
  });

  it("stays put for no time", () => {
    expect(rollToward(100, 200, 0, 12)).toBe(100);
  });
});

describe("heartbeat", () => {
  const heart = { rate: 1, beats: [0, 0.2] };

  it("finds each beat between two moments, once", () => {
    expect(beatsBetween(heart, 0.95, 1.05)).toEqual([0]);
    expect(beatsBetween(heart, 1.1, 1.25)).toEqual([1]);
    expect(beatsBetween(heart, 1.05, 1.1)).toEqual([]);
    expect(beatsBetween(heart, 0.9, 1.3)).toEqual([0, 1]);
  });
});

describe("combo calls", () => {
  it("calls a combo out when it reaches a call's length", () => {
    expect(comboCall(COMBO_CALLS, 9, 10)?.name).toBe("Rampage");
    expect(comboCall(COMBO_CALLS, 10, 11)).toBeNull();
    expect(comboCall(COMBO_CALLS, 0, 1)).toBeNull();
  });

  it("calls the biggest one passed when several kills land at once", () => {
    expect(comboCall(COMBO_CALLS, 8, 30)?.name).toBe("Dominating");
  });
});

describe("bursts of kills", () => {
  /**
   * Counts kills landing at the given moments into a burst.
   *
   * @param moments When each kill landed
   * @returns The calls made, by name
   */
  function calls(moments: readonly number[]): string[] {
    let burst = QUIET;
    const made: string[] = [];

    for (const at of moments) {
      const counted = countBurst(burst, at, 0.5, MULTI_KILLS);

      burst = counted.burst;

      if (counted.call) {
        made.push(counted.call.name);
      }
    }

    return made;
  }

  it("calls a burst out once enough kills land close together", () => {
    expect(calls([0, 0.1, 0.2])).toEqual([]);
    expect(calls([0, 0.1, 0.2, 0.3])).toEqual(["Elimination"]);
  });

  it("doesn't call a steady stream of kills out again and again", () => {
    expect(calls(Array.from({ length: 30 }, (_, index) => index * 0.15))).toEqual(["Elimination"]);
  });

  it("calls each bigger burst it reaches, and starts over once kills let up", () => {
    expect(calls(Array.from({ length: 12 }, (_, index) => index * 0.02))).toEqual(["Elimination", "Annihilation", "Eradication"]);
    expect(calls([0, 0.1, 0.2, 0.3, 2, 2.1, 2.2, 2.3])).toEqual(["Elimination", "Elimination"]);
  });
});

describe("damage numbers", () => {
  it("scales damage into whole numbers of at least 1", () => {
    expect(shownDamage(0.8, 10)).toBe(8);
    expect(shownDamage(0.01, 10)).toBe(1);
  });
});

describe("springs", () => {
  /**
   * Runs a spring from 0 toward 100 for a time, at a frame rate.
   *
   * @param seconds How long it runs
   * @param fps The frame rate
   * @returns Where it ends up
   */
  function run(seconds: number, fps: number): number {
    let state = { value: 0, velocity: 0 };

    for (let frame = 0; frame < Math.round(seconds * fps); frame++) {
      state = smoothDamp(state.value, 100, state.velocity, 0.15, 1 / fps);
    }

    return state.value;
  }

  it("eases toward a still target without passing it", () => {
    expect(run(0.05, 60)).toBeGreaterThan(0);
    expect(run(0.05, 60)).toBeLessThan(run(0.2, 60));
    expect(run(1, 60)).toBeLessThanOrEqual(100);
    expect(run(1, 60)).toBeCloseTo(100, 0);
  });

  it("moves about the same at any frame rate", () => {
    expect(Math.abs(run(0.15, 60) - run(0.15, 165))).toBeLessThan(3);
  });

  it("stays put for no time", () => {
    expect(smoothDamp(5, 100, 2, 0.15, 0)).toEqual({ value: 5, velocity: 2 });
  });

  it("eases a point on both axes", () => {
    const { value } = smoothDampVec({ x: 0, y: 0 }, { x: 10, y: -10 }, { x: 0, y: 0 }, 0.1, 1);

    expect(value.x).toBeCloseTo(10, 0);
    expect(value.y).toBeCloseTo(-10, 0);
  });
});

describe("wounds on screen", () => {
  it("flashes harder for heavier hits, never weaker than a flash still fading, and no more than full", () => {
    expect(hurtFlash(0, 10, 0.35, 0.02)).toBeCloseTo(0.55);
    expect(hurtFlash(0.8, 5, 0.35, 0.02)).toBe(0.8);
    expect(hurtFlash(0, 100, 0.35, 0.02)).toBe(1);
  });

  it("shows nothing while healthy, fully when near death, and eases in between", () => {
    expect(woundedness(0.8, 0.45, 0.15)).toBe(0);
    expect(woundedness(0.45, 0.45, 0.15)).toBe(0);
    expect(woundedness(0.3, 0.45, 0.15)).toBeCloseTo(0.5);
    expect(woundedness(0.1, 0.45, 0.15)).toBe(1);
  });
});

describe("zoom", () => {
  it("zooms in for a scroll up and out for a scroll down, by the same factor either way", () => {
    const zoomedIn = zoomBy(1, 100, 0.002, 0.5, 2);

    expect(zoomedIn).toBeGreaterThan(1);
    expect(zoomBy(zoomedIn, -100, 0.002, 0.5, 2)).toBeCloseTo(1);
  });

  it("stays within its limits", () => {
    expect(zoomBy(1, 10000, 0.002, 0.5, 2)).toBe(2);
    expect(zoomBy(1, -10000, 0.002, 0.5, 2)).toBe(0.5);
  });
});

describe("litShare", () => {
  it("shows all up close, none past the light's edge, and eases between", () => {
    expect(litShare(10, 100, 200)).toBe(1);
    expect(litShare(100, 100, 200)).toBe(1);
    expect(litShare(150, 100, 200)).toBeCloseTo(0.5);
    expect(litShare(200, 100, 200)).toBe(0);
    expect(litShare(900, 100, 200)).toBe(0);
    expect(litShare(120, 100, 200)).toBeGreaterThan(litShare(180, 100, 200));
  });
});
