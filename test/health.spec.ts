import { describe, expect, it } from "vitest";

import { afterHit, createHealth, damage, isDead, tick } from "../src/core/health";



describe("health", () => {
  const full = createHealth(100, 3, 20);

  it("starts full", () => {
    expect(full.current).toBe(100);
    expect(isDead(full)).toBe(false);
  });

  it("takes damage, never below zero", () => {
    expect(damage(full, 30).current).toBe(70);
    expect(damage(full, 500).current).toBe(0);
    expect(isDead(damage(full, 500))).toBe(true);
  });

  it("waits out the delay before regenerating", () => {
    const hurt = damage(full, 50);

    expect(tick(hurt, 2.9).current).toBe(50);
    expect(tick(hurt, 4).current).toBeCloseTo(70);
  });

  it("restarts the delay on every hit", () => {
    const hurt = damage(tick(damage(full, 50), 2.5), 10);

    expect(tick(hurt, 2.9).current).toBe(40);
  });

  it("never regenerates past the maximum", () => {
    expect(tick(damage(full, 10), 60).current).toBe(100);
  });

  it("stays dead", () => {
    const dead = damage(full, 100);

    expect(tick(dead, 60).current).toBe(0);
    expect(damage(dead, 10)).toBe(dead);
  });
});

describe("afterHit", () => {
  it("takes the damage off", () => {
    expect(afterHit(3, 1)).toBe(2);
  });

  it("kills a 4-hit zombie in exactly five 0.8 hits, despite rounding", () => {
    let hitPoints = 4;

    for (let hit = 0; hit < 5; hit++) {
      hitPoints = afterHit(hitPoints, 0.8);
    }

    expect(hitPoints).toBe(0);
  });
});
