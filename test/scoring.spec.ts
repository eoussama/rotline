import { describe, expect, it } from "vitest";

import { createScore, earlyBonus, multiplier, refund, scoreEarly, scoreKill, scorePickup, scoreRound, spend, tickScore } from "../src/core/scoring";



const RULES = { killPoints: 10, comboWindow: 3, comboStep: 0.1, maxMultiplier: 2, roundBonus: 50, earlyBonus: 5 };

describe("scoring", () => {
  it("scores a lone kill at its base points", () => {
    const score = scoreKill(createScore(), RULES);

    expect(score.score).toBe(10);
    expect(score.kills).toBe(1);
    expect(multiplier(score, RULES)).toBe(1);
  });

  it("raises the multiplier with each kill in a combo", () => {
    let score = createScore();

    for (let kill = 0; kill < 3; kill++) {
      score = scoreKill(score, RULES);
    }

    expect(multiplier(score, RULES)).toBeCloseTo(1.2);
    expect(score.score).toBe(10 + 11 + 12);
    expect(score.bestCombo).toBe(3);
  });

  it("caps the multiplier", () => {
    let score = createScore();

    for (let kill = 0; kill < 50; kill++) {
      score = scoreKill(score, RULES);
    }

    expect(multiplier(score, RULES)).toBe(2);
  });

  it("ends a combo when its window passes without a kill, keeping the best", () => {
    const score = tickScore(scoreKill(scoreKill(createScore(), RULES), RULES), 3.5);

    expect(score.combo).toBe(0);
    expect(multiplier(score, RULES)).toBe(1);
    expect(score.bestCombo).toBe(2);
  });

  it("keeps a combo alive while kills come inside the window", () => {
    const score = tickScore(scoreKill(createScore(), RULES), 2);

    expect(score.combo).toBe(1);
  });

  it("earns nothing for time alone", () => {
    expect(tickScore(createScore(), 10).score).toBe(0);
  });

  it("pays a bonus per round number for clearing a round", () => {
    expect(scoreRound(createScore(), 4, RULES).score).toBe(200);
    expect(scoreRound(createScore(), 5, RULES, 3).score).toBe(750);
  });
});

describe("the score as currency", () => {
  it("adds pickups to the score", () => {
    expect(scorePickup(createScore(), 15)).toMatchObject({ score: 15, earned: 15 });
  });

  it("spends from the score, but keeps what was earned", () => {
    const rich = scorePickup(scoreKill(createScore(), RULES), 500);
    const spent = spend(rich, 300);

    expect(spent.score).toBe(rich.score - 300);
    expect(spent.earned).toBe(rich.earned);
  });

  it("gives back what was spent, without counting it as earned again", () => {
    const rich = scorePickup(scoreKill(createScore(), RULES), 500);
    const back = refund(spend(rich, 300), 300);

    expect(back).toEqual(rich);
  });

  it("counts every kind of gain as earned", () => {
    const score = tickScore(scoreRound(scorePickup(scoreKill(createScore(), RULES), 15), 1, RULES), 2);

    expect(score.earned).toBe(score.score);
  });
});

describe("scoreKill worth", () => {
  it("pays more for tougher kinds", () => {
    expect(scoreKill(createScore(), RULES, 4).score).toBe(scoreKill(createScore(), RULES).score * 4);
  });
});

describe("starting early", () => {
  it("pays more for more of the break skipped, and for later rounds", () => {
    expect(earlyBonus(4, 8, RULES)).toBe(160);
    expect(earlyBonus(4, 2, RULES)).toBeLessThan(earlyBonus(4, 8, RULES));
    expect(earlyBonus(9, 8, RULES)).toBeGreaterThan(earlyBonus(4, 8, RULES));
    expect(earlyBonus(4, 0, RULES)).toBe(0);
  });

  it("adds the bonus to what can be spent and what was earned", () => {
    const score = scoreEarly(createScore(), 2, 6.5, RULES);

    expect(score).toMatchObject({ score: 65, earned: 65 });
  });
});
