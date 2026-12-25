import type { TDeed, TTipId, TTipScene } from "../src/content/tips";
import type { TTips } from "../src/core/tips";

import { describe, expect, it } from "vitest";

import { TIP_KEYS, TIPS, tipText } from "../src/content/tips";
import { readProgress } from "../src/core/progress";
import { NO_TIPS, readingTime, stepTips } from "../src/core/tips";



const QUIET: TTipScene = { seconds: 60, round: 0, onBreak: false, nearby: null, holding: null, magazine: 1, spare: true, health: 1, close: 0, kills: 0, grenades: 0, mines: 0, spareGun: false, charged: false, builds: false, goal: false, drives: false };
const CLEAR = { taken: false, hot: false };
const HOT = { taken: false, hot: true };
const NOTHING = new Set<TDeed>();

/**
 * Tips with all learned but some.
 *
 * @param {...any} ids Those not learned yet
 * @returns The tips
 */
function knowingAllBut(...ids: readonly TTipId[]): TTips {
  return { ...NO_TIPS, learned: new Set(TIPS.map(tip => tip.id).filter(id => !ids.includes(id))) };
}

/**
 * Lets time pass, a tenth of a second at a time.
 *
 * @param tips The tips
 * @param seconds How long
 * @param scene What's going on meanwhile
 * @param did What the player did
 * @param gate Whether another title is up, or the fight is hot
 * @returns The tips after it
 */
function after(tips: TTips, seconds: number, scene: TTipScene, did: ReadonlySet<TDeed> = NOTHING, gate = CLEAR): TTips {
  let now = tips;

  for (let step = 0; step < seconds * 10; step++) {
    now = stepTips(now, scene, did, 0.1, gate);
  }

  return now;
}

describe("tips", () => {
  it("teach moving and shooting before anything else, whatever is in reach", () => {
    const first = after(NO_TIPS, 0.1, { ...QUIET, nearby: "barrel" });

    expect(first.up?.tip.id).toBe("move");

    const second = after(first, 8, { ...QUIET, nearby: "barrel" }, new Set(["move"]));

    expect([...second.learned]).toEqual(["move"]);
    expect(second.up?.tip.id).toBe("shoot");
  });

  it("show one at a time, with a rest before the next", () => {
    const scene = { ...QUIET, kills: 9, spareGun: true };
    let tips = after(knowingAllBut("points", "swap"), 0.1, scene);

    expect(tips.up?.tip.id).toBe("swap");

    while (tips.up) {
      tips = after(tips, 0.1, scene);
    }

    expect(after(tips, 3, scene).up).toBeNull();
    expect(after(tips, 7, scene).up?.tip.id).toBe("points");
  });

  it("stay as long as they take to read once the player does what they ask, ticked", () => {
    const scene = { ...QUIET, spareGun: true };
    const up = after(knowingAllBut("swap"), 0.1, scene);
    const time = readingTime(up.up!.tip);
    const done = after(up, 0.2, scene, new Set(["swap"]));

    expect(done.up?.done).toBe(true);
    expect(after(done, time - 1, scene).up?.done).toBe(true);
    expect(after(done, time, scene).up).toBeNull();
    expect(after(done, time, scene).learned.has("swap")).toBe(true);
  });

  it("stay a moment more when what they ask is done right at their end, so the tick is seen", () => {
    const scene = { ...QUIET, spareGun: true };
    const up = after(knowingAllBut("swap"), 0.1, scene);
    const late = after(after(up, readingTime(up.up!.tip) - 0.3, scene), 0.1, scene, new Set(["swap"]));

    expect(after(late, 1.5, scene).up?.done).toBe(true);
    expect(after(late, 2.5, scene).up).toBeNull();
  });

  it("stay as long as they take to read once what they're about is left behind", () => {
    const up = after(knowingAllBut("bench"), 0.1, { ...QUIET, nearby: "bench" });
    const time = readingTime(up.up!.tip);

    expect(after(up, time - 1, QUIET).up?.tip.id).toBe("bench");
    expect(after(up, time + 0.1, QUIET).up).toBeNull();
    expect(after(up, time + 0.1, QUIET).learned.has("bench")).toBe(true);
  });

  it("wait with their time while something else has the player's attention", () => {
    const up = after(knowingAllBut("bench"), 0.1, { ...QUIET, nearby: "bench" });
    const waited = after(up, 30, QUIET, NOTHING, { taken: true, hot: false });

    expect(waited.up?.left).toBe(up.up?.left);
  });

  it("take longer to read the more they say, by whichever wording is longest, and Chinese more by the character", () => {
    expect(readingTime({ text: "Move" })).toBe(6);
    expect(readingTime({ text: "a".repeat(100) })).toBeCloseTo(12);
    expect(readingTime({ text: "Move", touch: "a".repeat(100) })).toBeCloseTo(12);
    expect(readingTime({ text: "水".repeat(50) })).toBeCloseTo(12);
  });

  it("wait while something else has the screen, and in the thick of a fight but for what helps in it", () => {
    const scene = { ...QUIET, kills: 9, magazine: 0.1 };

    expect(after(knowingAllBut("points"), 5, scene, NOTHING, { taken: true, hot: false }).up).toBeNull();
    expect(after(knowingAllBut("points"), 5, scene, NOTHING, HOT).up).toBeNull();
    expect(after(knowingAllBut("points", "reload"), 0.1, scene, NOTHING, HOT).up?.tip.id).toBe("reload");
  });

  it("never show again once learned", () => {
    expect(after(knowingAllBut(), 30, { ...QUIET, kills: 50, nearby: "bench" }).up).toBeNull();
  });

  it("name only keys that exist, and none by touch", () => {
    for (const tip of TIPS) {
      for (const device of ["keyboard", "gamepad"] as const) {
        for (const [, gap = ""] of tipText(tip, device).matchAll(/\{(\w+)\}/g)) {
          expect(gap in TIP_KEYS || gap === "move" || gap === "fire", `${tip.id} names {${gap}}`).toBe(true);
        }
      }

      expect(tipText(tip, "touch"), tip.id).not.toContain("{");
    }
  });

  it("are all learned already by someone who played before there were any", () => {
    expect(readProgress({ bought: ["gun:smg"], bank: 0 }).learned).toHaveLength(TIPS.length);
    expect(readProgress({ milestones: ["round5"], bank: 0 }).learned).toHaveLength(TIPS.length);
    expect(readProgress({ bank: 250 }).learned).toHaveLength(TIPS.length);
    expect(readProgress({ bank: 0, mastery: { sam: 90 } }).learned).toHaveLength(TIPS.length);
    expect(readProgress({ bank: 0 }).learned).toEqual([]);
    expect(readProgress({ bought: ["gun:smg"], learned: ["move", "nonsense", 4] }).learned).toEqual(["move"]);
  });
});
