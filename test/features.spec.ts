import type { TFeatureId } from "../src/content/features";
import type { TModeId } from "../src/content/modes";
import type { TModifierId } from "../src/content/modifiers";
import type { TStock } from "../src/core/armory";
import type { TCast } from "../src/core/roster";

import { describe, expect, it } from "vitest";

import { ARMORY } from "../src/content/armory";
import { FEATURE_IDS, FEATURES } from "../src/content/features";
import { MODIFIERS } from "../src/content/modifiers";
import { ZOMBIES } from "../src/content/zombies";
import { BARE_STOCK, FULL_STOCK } from "../src/core/armory";
import { inPlay, isEased, isPlayed, leavable, readFeatures, staysAway, stockWithout } from "../src/core/features";
import { availableModifiers, fairModifiers, rollModifier } from "../src/core/modifiers";
import { seededRandom } from "../src/core/random";
import { castRun, kindsFor, newcomer, pickKind, rollElite, specialRound } from "../src/core/roster";
import { roundPlan } from "../src/core/rounds";
import { matchStock } from "../src/world/arena";



/**
 * Every round worth looking at.
 */
const ROUNDS = Array.from({ length: 40 }, (_, index) => index + 1);

/**
 * All that can be left out that keeps some kind of zombie away.
 */
const WITH_KINDS = FEATURE_IDS.filter(id => FEATURES[id].kinds.length > 0);

/**
 * Casts a run with something left out.
 *
 * @param off What's left out
 * @param seed The run's seed
 * @returns Its cast
 */
function without(off: readonly TFeatureId[], seed = 7): TCast {
  return castRun(seededRandom(seed), off);
}

/**
 * Lists everything in the armory that's gone without something.
 *
 * @param off What's left out
 * @returns The keys
 */
function goneWithout(off: readonly TFeatureId[]): readonly string[] {
  return [...stockWithout(FULL_STOCK, off).locked];
}

describe("what a room leaves out", () => {
  it("takes it away from whoever brings it, and nothing else", () => {
    expect(goneWithout([])).toEqual([]);
    expect(goneWithout(["cars"])).toContain("vehicle:pickup");
    expect(goneWithout(["cars"])).toContain("station:garage");
    expect(goneWithout(["cars"]).every(key => key.startsWith("vehicle:") || key === "station:garage")).toBe(true);
    expect(goneWithout(["perks"])).toEqual([...BARE_STOCK.locked].filter(key => key.startsWith("perk:")));
    expect(goneWithout(["defenses"]).some(key => key.startsWith("perk:"))).toBe(true);
    expect(goneWithout(["runner", "bosses", "twists"])).toEqual([]);
  });

  it("keeps what a player has yet to unlock locked, and what's new to them unless it's out", () => {
    const stock: TStock = { locked: new Set(["gun:smg"]), fresh: ["perk:toughSkin", "vehicle:pickup"] };
    const left = stockWithout(stock, ["cars"]);

    expect(left.locked.has("gun:smg")).toBe(true);
    expect(left.fresh).toEqual(["perk:toughSkin"]);
  });

  it("covers all there is in the armory that a run holds", () => {
    const covered = new Set(goneWithout(FEATURE_IDS));
    const kept = ARMORY.filter(({ key }) => BARE_STOCK.locked.has(key) && !covered.has(key)).map(({ kind }) => kind);

    expect([...new Set(kept)].toSorted()).toEqual(["survivor", "threat"]);
  });

  it("names every zombie that can be left out just once, and never the walkers", () => {
    const kinds = FEATURE_IDS.flatMap(id => FEATURES[id].kinds);

    expect(new Set(kinds).size).toBe(kinds.length);
    expect(kinds).not.toContain("walker");
    expect(Object.values(ZOMBIES).filter(({ kind, weight }) => weight > 0 && kind !== "walker" && !kinds.includes(kind))).toEqual([]);
  });

  it("is only offered as far as the host has come", () => {
    expect(leavable(BARE_STOCK, 0)).toEqual([]);
    expect(leavable(BARE_STOCK, 3).every(id => FEATURES[id].dead)).toBe(true);
    expect(leavable({ locked: new Set([...BARE_STOCK.locked].filter(key => key !== "vehicle:pickup")), fresh: [] }, 0)).toEqual(["cars"]);
    expect(leavable(FULL_STOCK, 100)).toEqual(FEATURE_IDS);
  });

  it("has nothing in a match that no match holds", () => {
    const { locked } = matchStock(FULL_STOCK);
    const idle = (mode: TModeId): readonly TFeatureId[] => FEATURE_IDS.filter(id => !isPlayed(id, mode));

    expect(idle("survival")).toEqual([]);
    expect(idle("deathmatch")).toEqual(expect.arrayContaining(["cars", "building", "runner", "hounds", "bosses"]));
    expect(idle("infested")).not.toContain("runner");
    expect(idle("infested")).not.toContain("guns");

    // What's listed for a match has something in it there, and what isn't has nothing anyone could use.
    for (const id of FEATURE_IDS.filter(feature => FEATURES[feature].holds.length > 0)) {
      expect(goneWithout([id]).every(key => locked.has(key)), id).toBe(!isPlayed(id, "infested"));
    }
  });

  it("leaves a race its cars, and only lists what a race has any of", () => {
    expect(FEATURE_IDS.filter(id => !isPlayed(id, "race"))).toEqual(["cars", "twists", "butcher", "bosses"]);
    expect(inPlay(["cars", "hounds", "perks", "bosses"], "race")).toEqual(["hounds", "perks"]);
  });

  it("only eases a run when it's some of the dead", () => {
    expect(isEased([])).toBe(false);
    expect(isEased(["cars", "perks", "twists"])).toBe(false);
    expect(isEased(["cars", "crawler"])).toBe(true);
    expect(isEased(["elites"])).toBe(true);
  });
});

describe("a run with some of the dead left out", () => {
  it("is cast the same as ever with none of them out", () => {
    for (const seed of ROUNDS) {
      expect(without([], seed)).toEqual(castRun(seededRandom(seed)));
    }
  });

  it("never sends them, nor calls them out", () => {
    for (const off of WITH_KINDS) {
      const cast = without([off]);
      const random = seededRandom(3);

      for (const round of ROUNDS) {
        const sent = Array.from({ length: 30 }, () => pickKind(round, random, cast));

        expect(sent.some(kind => staysAway([off], kind)), `${off} in round ${round}`).toBe(false);
        expect(FEATURES[off].kinds).not.toContain(newcomer(round, cast)?.kind);
      }
    }
  });

  it("still has the walkers come with everyone else out", () => {
    const cast = without(FEATURE_IDS);
    const random = seededRandom(3);

    for (const round of ROUNDS) {
      expect(kindsFor(round, cast).map(({ kind }) => kind)).toEqual(["walker"]);
      expect(pickKind(round, random, cast)).toBe("walker");
      expect(specialRound(round, cast)).toBeNull();
      expect(roundPlan(round, cast).special).toBeNull();
      expect(roundPlan(round, cast).total).toBeGreaterThan(0);
      expect(rollElite(round, () => 0, 3, cast)).toBeNull();
    }
  });

  it("has an ordinary round, or hounds, where a boss would come", () => {
    const bossless = without(["bosses"]);

    expect(ROUNDS.every(round => specialRound(round, bossless) !== "boss")).toBe(true);
    expect(specialRound(10, without(["bosses"]))).toBe("hounds");
    expect(specialRound(10, without(["bosses", "hounds"]))).toBeNull();
    expect(specialRound(7, without(["butcher"]))).toBeNull();
    expect(specialRound(5, without(["hounds"]))).toBeNull();
    expect(specialRound(5, without(["bosses", "butcher"]))).toBe("hounds");
  });

  it("has no modifiers made of them, and none at all with those out", () => {
    const all = availableModifiers(new Set(Object.keys(MODIFIERS) as TModifierId[]));
    const fair = (off: readonly TFeatureId[]): readonly TModifierId[] => fairModifiers(all, 30, without(off));

    expect(fair([])).toEqual(all);
    expect(fair(["twists"])).toEqual([]);
    expect(fair(["elites"]).some(id => MODIFIERS[id].bounty)).toBe(false);

    for (const off of WITH_KINDS) {
      expect(fair([off]).some(id => MODIFIERS[id].kinds?.some(kind => FEATURES[off].kinds.includes(kind)))).toBe(false);
    }

    // A round that would have been special takes one like any other.
    expect(rollModifier(5, all, null, () => 0)).toBeNull();
    expect(rollModifier(5, all, null, () => 0, without(["hounds"]))).not.toBeNull();
  });
});

describe("what a host says is left out", () => {
  it("is read as what there is, each once, in one order", () => {
    expect(readFeatures([])).toEqual([]);
    expect(readFeatures(["runner", "cars", "runner", "nonsense", 7, null, { cars: true }])).toEqual(["cars", "runner"]);
    expect(readFeatures(Array.from({ length: 10_000 }).fill("elites"))).toEqual(["elites"]);
    expect(readFeatures(["__proto__", "constructor", "toString"])).toEqual([]);
  });

  it("is refused when it's no list", () => {
    for (const said of [undefined, null, "cars", { length: 1, 0: "cars" }, 7, true]) {
      expect(() => readFeatures(said)).toThrow(RangeError);
    }
  });
});
