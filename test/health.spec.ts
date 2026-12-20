import { describe, expect, it } from "vitest";

import { afterHit, createHealth, damage, heal, isDead, isFatal, spare, tick } from "../src/core/health";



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

describe("heal", () => {
  it("heals up to the most health, without restarting regeneration", () => {
    const hurt = damage(createHealth(100, 3, 25), 30);

    expect(heal(hurt, 10)).toMatchObject({ current: 80, sinceDamage: 0 });
    expect(heal(hurt, 500).current).toBe(100);
  });

  it("leaves the dead dead", () => {
    const dead = damage(createHealth(100, 3, 25), 100);

    expect(heal(dead, 50).current).toBe(0);
  });
});

describe("second wind", () => {
  it("knows a killing blow from one that isn't", () => {
    const health = damage(createHealth(100, 3, 25), 80);

    expect(isFatal(health, 20)).toBe(true);
    expect(isFatal(health, 19)).toBe(false);
    expect(isFatal(damage(health, 20), 5)).toBe(false);
  });

  it("picks the player back up at a share of their most health", () => {
    const health = damage(createHealth(150, 3, 25), 149);

    expect(spare(health, 0.35)).toMatchObject({ current: 52.5, sinceDamage: 0 });
  });
});
