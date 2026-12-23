import type { TZombieKind } from "../src/content/zombies";
import type { TContract } from "../src/core/contracts";

import { describe, expect, it } from "vitest";

import { CONTRACTS } from "../src/content/contracts";
import { ageContract, contractPay, countContract, endContract, rollContract } from "../src/core/contracts";
import { seededRandom } from "../src/core/random";



/**
 * Builds a goal under way.
 *
 * @param id Which goal
 * @param target How much of it to do
 * @returns The goal
 */
function goal(id: TContract["id"], target: number): TContract {
  return { id, target, done: 0, state: "open" };
}

describe("round goals", () => {
  it("roll one fit for the round, never the last one again", () => {
    const random = seededRandom(2);

    for (let step = 0; step < 200; step++) {
      const first = rollContract(1, null, random)!;

      expect(CONTRACTS[first.id].from).toBe(1);
      expect(rollContract(8, first.id, random)!.id).not.toBe(first.id);
    }
  });

  it("never ask for special zombies in a round that sends none", () => {
    const random = seededRandom(3);
    const unarmed = new Set(Array.from({ length: 200 }, () => rollContract(12, null, random, null, false)!.id));

    expect(unarmed.has("demolition")).toBe(false);
    expect(unarmed.has("precision")).toBe(true);

    const rolled = (kinds: TZombieKind[]): Set<string> => new Set(Array.from({ length: 200 }, () => rollContract(12, null, random, kinds)!.id));

    expect(rolled(["hound"]).has("hunter")).toBe(false);
    expect(rolled(["runner"]).has("hunter")).toBe(false);
    expect(rolled(["ember", "walker"]).has("hunter")).toBe(true);
  });

  it("are met by getting there, and count nothing after", () => {
    const met = countContract(countContract(goal("blades", 3), { kind: "felled", count: 2 }), { kind: "felled", count: 1 });

    expect(met).toMatchObject({ done: 3, state: "met" });
    expect(countContract(met, { kind: "felled", count: 1 })).toBe(met);
    expect(countContract(goal("blades", 3), { kind: "critical", count: 1 }).done).toBe(0);
  });

  it("keep the best streak, not every kill in it", () => {
    const run = countContract(countContract(goal("streak", 9), { kind: "combo", combo: 6 }), { kind: "combo", combo: 2 });

    expect(run).toMatchObject({ done: 6, state: "open" });
  });

  it("that last the round are met by its end, and missed by going over", () => {
    const hurt = countContract(goal("untouched", 30), { kind: "hurt", amount: 12 });

    expect(endContract(hurt).state).toBe("met");
    expect(countContract(hurt, { kind: "hurt", amount: 20 }).state).toBe("missed");
    expect(endContract(goal("coins", 5)).state).toBe("missed");
  });

  it("that race the clock are missed once it runs out", () => {
    const within = CONTRACTS.blitz.within!;

    expect(ageContract(goal("blitz", 5), within - 1).state).toBe("open");
    expect(ageContract(goal("blitz", 5), within + 1).state).toBe("missed");
    expect(ageContract(goal("blades", 5), 999).state).toBe("open");
    expect(countContract(ageContract(goal("blitz", 5), within + 1), { kind: "kill", zombie: "walker", elite: false, boss: false }).done).toBe(0);
  });

  it("that hunt special zombies count bosses and what the player is warned of", () => {
    const hunted = (zombie: TZombieKind, boss = false): number => countContract(goal("hunter", 5), { kind: "kill", zombie, elite: false, boss }).done;

    expect(hunted("walker")).toBe(0);
    expect(hunted("hound")).toBe(0);
    expect(hunted("bloater")).toBe(1);
    expect(hunted("butcher", true)).toBe(1);
  });

  it("pay more in later rounds and for goals met in a row, up to double", () => {
    const pay = (round: number, inRow: number): number => contractPay(goal("coins", 5), round, inRow);

    expect(pay(5, 0)).toBeGreaterThan(pay(1, 0));
    expect(pay(5, 1)).toBeGreaterThan(pay(5, 0));
    expect(pay(5, 50)).toBeCloseTo(pay(5, 0) * 2, -2);
    expect(pay(5, 50)).toBe(pay(5, 60));
  });
});
