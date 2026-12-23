import type { TSheetData } from "../src/art/sheet";
import type { TCrop } from "../tools/sprite-baker/reach";

import { readdirSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { DEFAULT_DIRECTIONS } from "../src/art/sheet";
import { GUNS } from "../src/content/weapons";
import { crownOf, tipOf } from "../tools/sprite-baker/reach";



/**
 * Draws a frame from rows of text: `#` for a solid pixel, `+` for the soft edge round it.
 *
 * @param rows The rows
 * @param left Where its left edge is from the feet
 * @param top Where its top edge is
 * @returns The frame
 */
function frame(rows: readonly string[], left: number, top: number): TCrop {
  const width = rows[0]?.length ?? 0;
  const data = new Uint8ClampedArray(rows.join("").split("").flatMap(mark => [0, 0, 0, mark === "#" ? 255 : mark === "+" ? 90 : 0]));

  return { pixels: { data, width, height: rows.length }, left, top };
}

/**
 * Lists the baked sheets whose name matches.
 *
 * @param name What the name looks like
 * @returns The sheets, by name
 */
function sheets(name: RegExp): (readonly [string, TSheetData])[] {
  return readdirSync("assets/baked").filter(file => name.test(file)).map(file => [file, JSON.parse(readFileSync(`assets/baked/${file}`, "utf8")) as TSheetData] as const);
}

describe("how far a baked frame reaches", () => {
  const gun = frame([
    "......",
    ".####+",
    ".#....",
  ], -2, -10);

  it("finds the farthest solid pixel each way, from the feet, past the soft edge", () => {
    expect(tipOf(gun, 0)).toEqual({ x: 2, y: -9 });
    expect(tipOf(gun, Math.PI / 2)).toEqual({ x: -1, y: -8 });
  });

  it("finds the middle of what's on top, from edge to edge", () => {
    expect(crownOf(frame(["#.....", "#....#"], -3, -20))).toEqual({ x: -0.5, y: -20 });
  });

  it("stays at the feet for an empty frame", () => {
    const empty = frame(["..", ".."], 5, 5);

    expect(tipOf(empty, 0)).toEqual({ x: 0, y: 0 });
    expect(crownOf(empty)).toEqual({ x: 0, y: 0 });
  });
});

describe("the baked survivors", () => {
  it("know where each gun ends, whichever way it points and whatever it has turned into", () => {
    const guns = [...Object.keys(GUNS).flatMap(gun => sheets(new RegExp(`^weapon-${gun}\\.json$`))), ...sheets(/^look-.*\.json$/)];

    expect(guns.length).toBeGreaterThan(Object.keys(GUNS).length);

    for (const [name, { directions = DEFAULT_DIRECTIONS, tips }] of guns) {
      expect(tips, name).toHaveLength(directions);
      expect(tips?.every(tip => Math.hypot(tip.x, tip.y) > 1), name).toBe(true);
    }
  });

  it("know where their raised hands are, over their feet", () => {
    const bodies = sheets(/^survivor-body.*\.json$/);

    expect(bodies.length).toBeGreaterThan(5);

    for (const [name, { directions = DEFAULT_DIRECTIONS, hands }] of bodies) {
      expect(hands, name).toHaveLength(directions);
      expect(hands?.every(top => top.y < 0), name).toBe(true);
    }
  });
});
