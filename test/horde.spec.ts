import type { Scene } from "excalibur";
import type { Player } from "../src/actors/characters/player";
import type { Zombie } from "../src/actors/characters/zombie";
import type { TBodyLook } from "../src/systems/looks";

import { Vector } from "excalibur";
import { afterEach, describe, expect, it, vi } from "vitest";

import { OUT } from "../src/core/digging";
import { isSolid } from "../src/core/grid";
import { Turn } from "../src/core/turn";
import { distance, offset } from "../src/core/vec";
import { Horde } from "../src/systems/horde";
import { openGround } from "./open-ground";



vi.mock("../src/fx/materials", () => ({ shaderMaterial: () => ({}) }));
vi.mock("../src/art/wardrobe", () => ({ zombieSkin: () => ({ bodyOffset: { x: 0, y: -20 }, attach: () => {}, show: () => {} }) }));

const FRAME = 1 / 60;

/**
 * A horde after a player who stands in the open, and the heaves it told of.
 */
interface TStreet {
  readonly horde: Horde;
  readonly heaves: { readonly who: Zombie; readonly heave: number }[];
  /** Whether a zombie of some size stands in the wall there is */
  readonly walled: (zombie: Zombie) => boolean;
  /** Lets some time pass */
  readonly pass: (seconds: number) => void;
}

/**
 * Sends a horde after a player.
 *
 * @returns The street
 */
function street(): TStreet {
  const { level } = openGround([]);
  const heaves: { readonly who: Zombie; readonly heave: number }[] = [];
  const pos = new Vector(320, 320);
  const player = { pos, footing: pos, nearest: () => pos, dead: false, health: 100, hurt: () => {}, shove: () => {} } as unknown as Player;
  const on = new Proxy({}, { get: (_, id) => (...about: readonly unknown[]) => {
    if (id === "heaved") {
      heaves.push({ who: about[0] as Zombie, heave: about[1] as number });
    }
  } }) as ConstructorParameters<typeof Horde>[3];
  const horde = new Horde({ add: () => {}, remove: () => {} } as unknown as Scene, level, new Turn(), on);
  const grid = level.grid("zombie");

  return {
    horde,
    heaves,
    walled: ({ pos: { x, y } }) => isSolid(grid, Math.floor(x / grid.tileSize), Math.floor(y / grid.tileSize)),
    pass: (seconds) => {
      for (let frame = 0; frame < Math.round(seconds / FRAME); frame++) {
        horde.update([{ id: 0, player }], FRAME, [{ left: 0, top: 0, right: 640, bottom: 640 }], { near: () => [] } as unknown as Parameters<Horde["update"]>[3], { near: () => [], strike: () => {}, stands: () => false } as unknown as Parameters<Horde["update"]>[4], []);
      }
    },
  };
}

/**
 * Gets the only zombie there is.
 *
 * @param horde The horde
 * @returns It
 */
function only(horde: Horde): Zombie {
  const [zombie] = horde.zombies;

  if (!zombie) {
    throw new Error("There's none");
  }

  return zombie;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("zombies digging themselves out", () => {
  it("come up beside whoever calls them, never in a wall", () => {
    const { horde, walled, pass } = street();

    // Right by the wall, which is at 64 to 96 both ways.
    horde.spawnAt("gravecaller", 1e6, 1, { x: 112, y: 80 });
    pass(FRAME);

    const caller = only(horde);
    const spots = Array.from({ length: 12 }, (_, index) => horde.beside(caller, offset(caller.pos, (index / 12) * Math.PI * 2, 40), "walker"));

    spots.forEach(spot => horde.spawnAt("walker", 10, 1, spot, true));
    pass(FRAME);

    expect(horde.zombies).toHaveLength(13);
    expect(horde.zombies.filter(walled)).toEqual([]);
    // With nothing in the way, they're where they were called to.
    expect(distance(spots[0] ?? caller.pos, caller.pos)).toBeCloseTo(40);
  });

  it("aren't dragged about by a vortex till they're out", () => {
    const { horde, pass } = street();

    horde.spawnAt("walker", 10, 1, { x: 500, y: 320 });
    pass(0.5);

    const zombie = only(horde);
    const { x } = zombie.pos;

    horde.drag({ x: 400, y: 320 }, 200, 200, FRAME);
    expect(zombie.dug).toBeLessThan(1);
    expect(zombie.pos.x).toBe(x);

    pass(1);

    const out = zombie.pos.x;

    horde.drag({ x: 400, y: 320 }, 200, 200, FRAME);
    expect(zombie.pos.x).toBeLessThan(out);
  });

  it("carry on from where they were as they break down, telling only of the heave they're on", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);

    const { horde, heaves, pass } = street();

    horde.spawnAt("walker", 100, 1, { x: 500, y: 320 });
    pass(0.8);

    const walker = only(horde);

    horde.hit(walker, 60, { x: 1, y: 0 }, 50);
    pass(FRAME);

    const broken = only(horde);

    expect(broken).not.toBe(walker);
    expect(broken.dug).toBeGreaterThan(0.75);
    expect(heaves.filter(({ who }) => who === broken).map(({ heave }) => heave)).toEqual([2]);

    pass(0.5);
    expect(heaves.filter(({ who }) => who === broken).map(({ heave }) => heave)).toEqual([2, OUT]);
  });

  it("never break down into a kind that was left out", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);

    const { horde, pass } = street();

    horde.off = ["runner"];
    horde.spawnAt("walker", 100, 1, { x: 500, y: 320 });
    pass(0.8);
    horde.hit(only(horde), 60, { x: 1, y: 0 }, 50);
    pass(FRAME);

    expect(only(horde).kind).toBe("walker");
  });

  it("are shown by another device from wherever it first hears of them", () => {
    const { horde, heaves } = street();
    const look: TBodyLook = { id: 9, kind: "walker", at: { x: 500, y: 320 }, facing: 0, pose: "attack", elite: null, glow: null, burning: false, hop: 0, dug: 0.82, winds: null, health: null };

    horde.follow([look], 1, () => 10, FRAME);
    horde.follow([{ ...look, dug: 0.9 }], 1, () => 10, FRAME);
    horde.follow([{ ...look, dug: 1 }], 1, () => 10, FRAME);

    expect(heaves.map(({ heave }) => heave)).toEqual([2, OUT]);
  });
});
