import type { ExcaliburGraphicsContextWebGL } from "excalibur";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { shelf } from "../src/fx/shelf";



/**
 * More cells than can stay painted, and how many of them can.
 */
const CELLS = 260;
const KEPT = 192;

/**
 * Loads the module with nothing painted yet.
 *
 * @returns It
 */
async function fresh() {
  vi.resetModules();

  return import("../src/art/ground-picture");
}

/**
 * Stands in for the page's canvas and the graphics card, in a browser with neither.
 *
 * @returns The pictures the card was told to let go of
 */
function fakePage() {
  const gone: unknown[] = [];
  const context = new Proxy({}, { get: () => () => {}, set: () => true });

  vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, getContext: () => context, setAttribute: () => {} }) });
  shelf.attach({ textureLoader: { load: () => ({}), delete: (image: unknown) => gone.push(image) } } as unknown as ExcaliburGraphicsContextWebGL);

  return gone;
}

describe("the ground's pictures", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["performance"] });
  });

  it("paints each cell that wants it once, in the order they asked", async () => {
    fakePage();

    const { GroundPicture, paintNextGround } = await fresh();
    const painted: number[] = [];
    const cells = [0, 1, 2].map(cell => new GroundPicture(String(cell), 10, () => painted.push(cell)));

    cells.forEach(cell => cell.want());
    cells.forEach(cell => cell.want());

    while (paintNextGround()) {
      // All of it.
    }

    expect(painted).toEqual([0, 1, 2]);
    cells.forEach(cell => cell.want());
    expect(paintNextGround()).toBe(false);
  });

  it("lets go of those out of sight the longest once there are too many, and paints them again once they're wanted", async () => {
    fakePage();

    const { GroundPicture, paintedAlready, paintNextGround } = await fresh();
    const painted: number[] = [];
    const cells = Array.from({ length: CELLS }, (_, cell) => new GroundPicture(String(cell), 10, () => painted.push(cell)));

    for (const cell of cells) {
      cell.want();
      paintNextGround();
      vi.advanceTimersByTime(100);
    }

    const held = cells.filter(({ dirty }) => !dirty);

    expect(held).toHaveLength(KEPT);
    expect(held).toEqual(cells.slice(-KEPT));
    expect(cells.reduce((sum, { _bitmap: { width, height } }) => sum + width * height, 0)).toBe(KEPT * 100);
    // It still fills as much of the town as it did.
    expect(cells[0]?.width).toBe(10);
    expect(paintedAlready("0")).toBeUndefined();
    expect(paintedAlready(String(CELLS - 1))).toBe(cells.at(-1));

    cells[0]?.want();
    paintNextGround();
    expect(painted.filter(cell => cell === 0)).toHaveLength(2);
    expect(cells[0]?._bitmap.width).toBe(10);
  });

  it("never lets go of what's on screen, however much of it there is", async () => {
    fakePage();

    const { GroundPicture, paintNextGround } = await fresh();
    const cells = Array.from({ length: CELLS }, (_, cell) => new GroundPicture(String(cell), 10, () => {}));

    for (const cell of cells) {
      cell.want();
      paintNextGround();
    }

    expect(cells.every(({ dirty }) => !dirty)).toBe(true);
  });

  it("forgets what was waiting as its town goes", async () => {
    fakePage();

    const { GroundPicture, leaveUnpainted, paintNextGround } = await fresh();

    new GroundPicture("0", 10, () => {}).want();
    leaveUnpainted();
    expect(paintNextGround()).toBe(false);
  });
});
