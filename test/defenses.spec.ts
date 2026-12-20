import { describe, expect, it } from "vitest";

import { DEFENSE_RULES, DEFENSES } from "../src/content/defenses";
import { pickTarget, spikesReach } from "../src/core/defenses";



describe("pickTarget", () => {
  const at = (x: number, y: number): { bodyCenter: { x: number; y: number } } => ({ bodyCenter: { x, y } });

  it("shoots the nearest zombie it can see", () => {
    const near = at(20, 0);
    const far = at(90, 0);

    expect(pickTarget({ x: 0, y: 0 }, [far, near], () => true)).toBe(near);
  });

  it("passes over those behind walls", () => {
    const hidden = at(20, 0);
    const seen = at(90, 0);

    expect(pickTarget({ x: 0, y: 0 }, [hidden, seen], zombie => zombie !== hidden)).toBe(seen);
    expect(pickTarget({ x: 0, y: 0 }, [hidden], () => false)).toBeNull();
  });
});

describe("spikesReach", () => {
  it("reaches along its length and a little down", () => {
    const size = DEFENSE_RULES.spikes;

    expect(spikesReach({ x: 0, y: 0 }, { x: size.width / 2 - 1, y: 0 }, size)).toBe(true);
    expect(spikesReach({ x: 0, y: 0 }, { x: 0, y: size.depth }, size)).toBe(false);
  });
});

describe("defenses", () => {
  it("each wear out, and the cheapest opens first", () => {
    const all = Object.values(DEFENSES);

    expect(all.every(defense => defense.wear > 0)).toBe(true);
    expect(DEFENSES.spikes.scoreGate).toBe(Math.min(...all.map(defense => defense.scoreGate)));
  });
});
