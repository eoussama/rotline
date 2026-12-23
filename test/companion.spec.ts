import type { TCompanionView } from "../src/core/companion";
import type { TVec } from "../src/core/vec";

import { existsSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { ARMORY } from "../src/content/armory";
import { COMPANIONS } from "../src/content/companions";
import { buyItem, companionOf, FULL_STOCK, stockOf } from "../src/core/armory";
import { errandOf, paceOf } from "../src/core/companion";
import { NO_PROGRESS } from "../src/core/progress";



const { pug } = COMPANIONS;
const at = (x: number, y = 0): { pos: TVec } => ({ pos: { x, y } });

/**
 * Builds what the pug sees: sitting by a player at the origin, with nothing around.
 *
 * @param changes What's different
 * @returns The view
 */
function view(changes: Partial<TCompanionView<{ pos: TVec }, { pos: TVec }>> = {}): TCompanionView<{ pos: TVec }, { pos: TVec }> {
  return { at: { x: 20, y: 0 }, owner: { x: 0, y: 0 }, settled: true, zombies: [], drops: [], clear: () => true, ...changes };
}

describe("the pug's errands", () => {
  it("settles by the player, and only gets up again once they've gone a few steps", () => {
    const between = { x: (pug.heel.near + pug.heel.far) / 2, y: 0 };

    expect(errandOf(pug, view()).kind).toBe("settle");
    expect(errandOf(pug, view({ at: between })).kind).toBe("settle");
    expect(errandOf(pug, view({ at: between, settled: false })).kind).toBe("heel");
    expect(errandOf(pug, view({ at: { x: pug.heel.far + 1, y: 0 } })).kind).toBe("heel");
  });

  it("goes for a zombie near the player before anything lying about", () => {
    const [near, far, coin] = [at(40), at(pug.bite.guard + 5), at(100)];

    expect(errandOf(pug, view({ zombies: [far, near], drops: [coin] }))).toEqual({ kind: "bite", target: near });
    expect(errandOf(pug, view({ zombies: [far], drops: [coin] }))).toEqual({ kind: "fetch", target: coin });
  });

  it("fetches the nearest thing it can get to, not too far from the player", () => {
    const [walled, open, away] = [at(90), at(-120), at(pug.fetch + 1)];

    expect(errandOf(pug, view({ drops: [away, open, walled], clear: to => to.x < 0 }))).toEqual({ kind: "fetch", target: open });
    expect(errandOf(pug, view({ drops: [away] })).kind).toBe("settle");
  });

  it("turns up at the player's side when it's been left far behind", () => {
    expect(errandOf(pug, view({ at: { x: pug.lost + 1, y: 0 }, drops: [at(10)] })).kind).toBe("lost");
  });

  it("outruns the player on an errand, and eases off as it comes up to them", () => {
    expect(paceOf(pug, "fetch", 20)).toBe(pug.pace.run);
    expect(paceOf(pug, "heel", 300)).toBe(pug.pace.run);
    expect(paceOf(pug, "heel", pug.heel.near + 1)).toBe(pug.pace.trot);
    expect(paceOf(pug, "settle", 20)).toBe(0);
  });
});

describe("the pug in the armory", () => {
  it("comes along once it's unlocked, and on every daily run", () => {
    const item = ARMORY.find(({ key }) => key === "companion:pug")!;

    expect(companionOf(stockOf(NO_PROGRESS))).toBeNull();
    expect(companionOf(stockOf(buyItem({ ...NO_PROGRESS, bank: item.price }, item)!))).toBe("pug");
    expect(companionOf(FULL_STOCK)).toBe("pug");
  });

  it("has its art baked", () => {
    expect(["dog-pug.webp", "dog-pug.json", "portrait-pug.png"].filter(file => !existsSync(`assets/baked/${file}`))).toEqual([]);
  });
});
