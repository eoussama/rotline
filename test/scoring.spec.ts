import { describe, expect, it } from "vitest";

import { createScore, multiplier, scoreBoard, scoreKill, scoreRound, tickScore } from "../src/core/scoring";



const RULES = { killPoints: 10, comboWindow: 3, comboStep: 0.1, maxMultiplier: 2, roundBonus: 50, pointsPerSecond: 1, boardPoints: 10, boardPointsPerRound: 25 };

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
    const score = tickScore(scoreKill(scoreKill(createScore(), RULES), RULES), 3.5, RULES);

    expect(score.combo).toBe(0);
    expect(multiplier(score, RULES)).toBe(1);
    expect(score.bestCombo).toBe(2);
  });

  it("keeps a combo alive while kills come inside the window", () => {
    const score = tickScore(scoreKill(createScore(), RULES), 2, RULES);

    expect(score.combo).toBe(1);
  });

  it("earns whole points for survival, carrying fractions", () => {
    let score = createScore();

    for (let frame = 0; frame < 10; frame++) {
      score = tickScore(score, 0.25, RULES);
    }

    expect(score.score).toBe(2);
    expect(score.survivalCarry).toBeCloseTo(0.5);
  });

  it("pays a bonus per round number for clearing a round", () => {
    expect(scoreRound(createScore(), 4, RULES).score).toBe(200);
  });
});

describe("scoreBoard", () => {
  it("pays for boards up to the cap for the round", () => {
    let score = createScore();

    for (let board = 0; board < 4; board++) {
      score = scoreBoard(score, RULES);
    }

    expect(score.score).toBe(25);
  });

  it("pays again after a round is cleared", () => {
    const capped = scoreBoard(scoreBoard(scoreBoard(createScore(), RULES), RULES), RULES);
    const cleared = scoreRound(capped, 1, RULES);

    expect(scoreBoard(cleared, RULES).score).toBe(cleared.score + 10);
  });
});
