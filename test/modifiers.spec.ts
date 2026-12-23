import { describe, expect, it } from "vitest";

import { MODIFIERS } from "../src/content/modifiers";
import { availableModifiers, fairModifiers, modifiedPlan, MODIFIER_RULES, rollModifier } from "../src/core/modifiers";
import { seededRandom } from "../src/core/random";
import { castRun, specialRound } from "../src/core/roster";
import { roundPlan } from "../src/core/rounds";



describe("round modifiers", () => {
  const all = availableModifiers(new Set(Object.keys(MODIFIERS) as (keyof typeof MODIFIERS)[]));

  it("never come before their round, in a special round, or twice in a row", () => {
    expect(rollModifier(MODIFIER_RULES.from - 1, all, null, () => 0)).toBeNull();
    expect(rollModifier(5, all, null, () => 0)).toBeNull();
    expect(specialRound(5)).not.toBeNull();
    expect(rollModifier(6, all, "bloodMoon", () => 0)).toBeNull();
    expect(rollModifier(6, all, null, () => 0)).not.toBeNull();
  });

  it("never send only kinds the player hasn't met", () => {
    const cast = castRun(seededRandom(4));
    const debut = cast.debuts.leaper ?? 0;

    expect(fairModifiers(all, debut - 1, cast)).not.toContain("leapfrog");
    expect(fairModifiers(all, debut, cast)).toContain("leapfrog");
    // Everyone has met runners by the first round with a modifier.
    expect(fairModifiers(all, MODIFIER_RULES.from, cast)).toContain("stampede");
    expect(fairModifiers(all, 20, cast)).toEqual(all);
  });

  it("come with some regular rounds, not all", () => {
    const random = seededRandom(4);
    const rolled = Array.from({ length: 1000 }, () => rollModifier(11, all, null, random)).filter(found => found !== null).length / 1000;

    expect(rolled).toBeGreaterThan(MODIFIER_RULES.chance - 0.05);
    expect(rolled).toBeLessThan(MODIFIER_RULES.chance + 0.05);
  });

  it("only come from those unlocked, the starters from the first run", () => {
    const starters = availableModifiers(new Set());

    expect(starters).toEqual(Object.values(MODIFIERS).filter(spec => spec.starter).map(spec => spec.id));
    expect(availableModifiers(new Set(["volatile"]))).toContain("volatile");

    for (let roll = 0; roll < 200; roll++) {
      const found = rollModifier(6, starters, null, seededRandom(roll));

      expect(found === null || MODIFIERS[found].starter).toBe(true);
    }
  });

  it("change how many come, how tough, and how fast they arrive, but never how many at once or how fast they walk", () => {
    const plan = roundPlan(12);
    const rush = modifiedPlan(plan, MODIFIERS.rushHour);
    const heavy = modifiedPlan(plan, MODIFIERS.heavyweights);

    expect(rush.total).toBe(Math.round(plan.total * 1.5));
    expect(rush.spawnInterval).toBeCloseTo(plan.spawnInterval / 2);
    expect(heavy.zombieHealth).toBe(Math.round(plan.zombieHealth * 2));
    expect(heavy.total).toBeLessThan(plan.total);

    for (const spec of Object.values(MODIFIERS)) {
      const changed = modifiedPlan(plan, spec);

      expect(changed.maxAlive).toBe(plan.maxAlive);
      expect(changed.speedFactor).toBe(plan.speedFactor);
    }

    expect(modifiedPlan(plan, null)).toBe(plan);
  });

  it("each pay something for what they make harder", () => {
    for (const spec of Object.values(MODIFIERS)) {
      const pays = spec.points > 1 || spec.coins > 1 || spec.bonus > 1 || spec.bounty;

      expect(pays).toBe(true);
    }
  });
});
