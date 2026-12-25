import { describe, expect, it } from "vitest";

import { revsAt } from "../src/core/gears";



describe("a car's gears", () => {
  it("turns the engine over even with the car standing, in its lowest gear", () => {
    const { gear, revs } = revsAt(0, 0);

    expect(gear).toBe(0);
    expect(revs).toBeGreaterThan(0);
  });

  it("climbs through every gear on the way to top speed, dropping back at each change", () => {
    const run = [revsAt(0, 0)];

    for (let step = 1; step <= 100; step++) {
      run.push(revsAt(step / 100, run.at(-1)!.gear));
    }

    const changes = run.filter(({ gear }, step) => gear !== run[step - 1]?.gear);

    expect(changes.map(({ gear }) => gear)).toEqual([0, 1, 2, 3]);
    expect(run.at(-1)!.revs).toBe(1);

    for (const [step, { gear, revs }] of run.slice(1).entries()) {
      const before = run[step]!;

      expect(gear > before.gear ? revs < before.revs : revs >= before.revs).toBe(true);
    }
  });

  it("changes down later than it changed up, so it never hunts between two gears", () => {
    const up = [...Array.from({ length: 101 }).keys()].map(step => step / 100).find(speed => revsAt(speed, 0).gear === 1)!;

    expect(revsAt(up - 0.02, 1).gear).toBe(1);
    expect(revsAt(up * 0.7, 1).gear).toBe(0);
  });

  it("finds the right gear at once, whatever it was in", () => {
    expect(revsAt(1, 0).gear).toBe(3);
    expect(revsAt(0, 3).gear).toBe(0);
    expect(revsAt(5, 9)).toEqual({ gear: 3, revs: 1 });
  });
});
