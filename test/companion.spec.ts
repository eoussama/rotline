import type { TCompanionView } from "../src/core/companion";
import type { TVec } from "../src/core/vec";

import { existsSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { ARMORY } from "../src/content/armory";
import { COMPANIONS } from "../src/content/companions";
import { buyItem, companionOf, stockOf } from "../src/core/armory";
import { errandOf, isWary, makeRoom, paceOf, postOf } from "../src/core/companion";
import { NO_PROGRESS } from "../src/core/progress";
import { distance } from "../src/core/vec";



const { pug } = COMPANIONS;
const at = (x: number, y = 0): { pos: TVec } => ({ pos: { x, y } });

/**
 * Builds what the pug sees: sitting by a player at the origin, with nothing around.
 *
 * @param changes What's different
 * @returns The view
 */
function view(changes: Partial<TCompanionView<{ pos: TVec }, { pos: TVec }>> = {}): TCompanionView<{ pos: TVec }, { pos: TVec }> {
  return { at: { x: 20, y: 0 }, owner: { x: 0, y: 0 }, post: { x: 0, y: 0 }, settled: true, zombies: [], drops: [], clear: () => true, ...changes };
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

  it("keeps to its own place by the player, each of a pack to another", () => {
    const owner = { x: 100, y: 100 };
    const posts = [0, 1, 2, 3, 4].map(slot => postOf(slot, owner));

    expect(posts[0]).toEqual(owner);

    for (const [slot, post] of posts.entries()) {
      for (const other of posts.slice(slot + 1)) {
        expect(distance(post, other)).toBeGreaterThan(pug.radius * 2);
      }
    }

    // Right by the player, one whose place is across them still has a way to go.
    expect(errandOf(pug, view({ at: { x: 0, y: 0 }, post: { x: pug.heel.far + 1, y: 0 } })).kind).toBe("heel");
  });

  it("stays out of trouble from when it has little left, till it's well over that", () => {
    const { from, to } = pug.wary;

    expect(isWary(pug, 1, false)).toBe(false);
    expect(isWary(pug, from - 0.01, false)).toBe(true);
    expect(isWary(pug, (from + to) / 2, true)).toBe(true);
    expect(isWary(pug, (from + to) / 2, false)).toBe(false);
    expect(isWary(pug, to, true)).toBe(false);
  });

  it("makes room for the others of its pack, even for one right where it stands", () => {
    const spot = { x: 5, y: 5 };

    expect(makeRoom(0, spot, [{ x: 40, y: 5 }], 20)).toEqual({ x: 0, y: 0 });
    expect(makeRoom(0, spot, [{ x: 15, y: 5 }], 20)).toEqual({ x: -5, y: 0 });
    expect(distance(makeRoom(0, spot, [spot], 20), makeRoom(1, spot, [spot], 20))).toBeGreaterThan(5);
  });
});

describe("the pug in the armory", () => {
  it("comes along once it's unlocked", () => {
    const item = ARMORY.find(({ key }) => key === "companion:pug")!;

    expect(companionOf(stockOf(NO_PROGRESS))).toBeNull();
    expect(companionOf(stockOf(buyItem({ ...NO_PROGRESS, bank: item.price }, item)!))).toBe("pug");
  });

  it("has its art baked", () => {
    expect(["dog-pug.webp", "dog-pug.json", "portrait-pug.png"].filter(file => !existsSync(`assets/baked/${file}`))).toEqual([]);
  });
});
