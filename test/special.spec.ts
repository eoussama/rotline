import type { TNullable } from "@eoussama/core";
import type { TSurvivorId } from "../src/content/survivors";
import type { TSpecial } from "../src/core/special";

import { describe, expect, it } from "vitest";

import { ABILITIES } from "../src/content/abilities";
import { RIVAL_HARM } from "../src/content/versus";
import { abilityEffect } from "../src/core/ability";
import { fadeSpecial, lastsFor, SPECIAL_TITLE, startSpecial } from "../src/core/special";



const EVERYONE = Object.keys(ABILITIES) as readonly TSurvivorId[];

/**
 * Lets an ability run out, a frame at a time.
 *
 * @param special The ability
 * @param pace How fast the world goes
 * @returns How long it had any time left, and how long it was there, in the players' seconds
 */
function runOut(special: TSpecial, pace: number): { readonly lasted: number; readonly shown: number } {
  let now: TNullable<TSpecial> = special;
  let lasted = 0;
  let shown = 0;

  while (now) {
    lasted += now.left > 0 ? 1 / 60 : 0;
    shown += 1 / 60;
    now = fadeSpecial(now, 1 / 60, pace / 60);
  }

  return { lasted, shown };
}

describe("a survivor's ability, once let go", () => {
  it("lasts longer the higher their rank", () => {
    for (const survivor of EVERYONE) {
      const lasts = [1, 5].map(rank => lastsFor(abilityEffect(ABILITIES[survivor], rank), false));

      expect(lasts[0]).toBeGreaterThan(0);
      expect(lasts[1]).toBeGreaterThan(lasts[0] ?? 0);
    }
  });

  it("holds rivals, burns them and keeps from harm for less in a match", () => {
    const lasts = (survivor: TSurvivorId): number => lastsFor(abilityEffect(ABILITIES[survivor], 5), true);

    expect(lasts("nia")).toBe(RIVAL_HARM.guard);
    expect(lasts("boone")).toBe(RIVAL_HARM.burn.seconds);
    expect(lasts("vex")).toBe(RIVAL_HARM.stun.most);
    expect(lasts("sam")).toBe(lastsFor(abilityEffect(ABILITIES.sam, 5), false));
  });

  it("runs out by the players' clock, or by the world's for what it did to the horde", () => {
    const sam = startSpecial("sam", abilityEffect(ABILITIES.sam, 1), false);
    const vex = startSpecial("vex", abilityEffect(ABILITIES.vex, 1), false);

    expect(runOut(sam, 1).lasted).toBeCloseTo(sam.lasts, 1);
    expect(runOut(sam, 0.5).lasted).toBeCloseTo(sam.lasts, 1);
    expect(runOut(vex, 1).lasted).toBeCloseTo(vex.lasts, 1);
    expect(runOut(vex, 0.5).lasted).toBeCloseTo(vex.lasts * 2, 1);
  });

  it("is named for as long as it takes to read, however soon it's over", () => {
    const shaun = startSpecial("shaun", abilityEffect(ABILITIES.shaun, 1), false);

    expect(shaun.lasts).toBeLessThan(SPECIAL_TITLE);
    expect(runOut(shaun, 1).lasted).toBeCloseTo(shaun.lasts, 1);
    expect(runOut(shaun, 1).shown).toBeCloseTo(SPECIAL_TITLE, 1);
    expect(fadeSpecial(null, 1, 1)).toBeNull();
  });
});
