import type { Actor, ExcaliburGraphicsContextWebGL } from "excalibur";
import type { TStreets } from "../src/art/atlas";
import type { TPixels } from "../src/art/canvas";
import type { TGroundAsked } from "../src/art/side-painter";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { shelf } from "../src/fx/shelf";



/**
 * More cells than can stay painted, and how many of them can.
 */
const CELLS = 260;
const KEPT = 192;

/**
 * Has nothing painted away from the page.
 *
 * @returns Nothing
 */
const NEVER = async (): Promise<null> => null;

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
 * Waits until everything that's been answered has been heard.
 *
 * @returns Once it has
 */
async function settle(): Promise<void> {
  await new Promise((resolve) => {
    setImmediate(resolve);
  });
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
    const cells = [0, 1, 2].map(cell => new GroundPicture(String(cell), 10, () => painted.push(cell), NEVER));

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
    const cells = Array.from({ length: CELLS }, (_, cell) => new GroundPicture(String(cell), 10, () => painted.push(cell), NEVER));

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
    const cells = Array.from({ length: CELLS }, (_, cell) => new GroundPicture(String(cell), 10, () => {}, NEVER));

    for (const cell of cells) {
      cell.want();
      paintNextGround();
    }

    expect(cells.every(({ dirty }) => !dirty)).toBe(true);
  });

  it("never lets go of what's in the scene, though it's been out of sight the longest, as nothing would want it again", async () => {
    fakePage();

    const { GroundPicture, paintNextGround } = await fresh();
    const cells = Array.from({ length: CELLS }, (_, cell) => new GroundPicture(String(cell), 10, () => {}, NEVER));
    const near = { isActive: true, scene: {} };

    for (const [index, cell] of cells.entries()) {
      cell.shownBy = (index < 5 ? near : { isActive: true, scene: null }) as unknown as Actor;
      cell.want();
      paintNextGround();
      vi.advanceTimersByTime(100);
    }

    expect(cells.filter(({ dirty }) => !dirty)).toEqual([...cells.slice(0, 5), ...cells.slice(5 - KEPT)]);
  });

  it("forgets what was waiting as its town goes", async () => {
    fakePage();

    const { GroundPicture, leaveUnpainted, paintNextGround } = await fresh();

    new GroundPicture("0", 10, () => {}, NEVER).want();
    leaveUnpainted();
    expect(paintNextGround()).toBe(false);
  });

  describe("with a worker to paint them", () => {
    const streets = { image: { src: "streets.png" }, tile: 1, columns: 30 } as unknown as TStreets;

    /**
     * Stands in for the page with a worker that answers only as it's told to.
     *
     * @returns The modules, cells to paint, what was painted on the page, and the worker: what it was asked for, and its answer
     */
    async function withWorker() {
      fakePage();

      const modules = await fresh();
      const [{ sidePainter }, loaded] = await Promise.all([import("../src/art/side-painter"), import("../src/fx/shelf")]);
      const asked: number[] = [];
      const gone: unknown[] = [];
      let hear: (event: unknown) => void = () => {};

      vi.stubGlobal("OffscreenCanvas", class {});
      vi.stubGlobal("Worker", class {
        terminate(): void {}

        addEventListener(kind: string, listener: (event: unknown) => void): void {
          if (kind === "message") {
            hear = listener;
          }
        }

        postMessage(message: object): void {
          if ("ground" in message) {
            asked.push((message as TGroundAsked).ground.cell.x);
          }
        }
      });
      loaded.shelf.attach({
        __gl: new Proxy({}, { get: (_, name) => name === "deleteTexture" ? (texture: unknown) => gone.push(texture) : () => ({}) }),
        textureLoader: { load: () => ({}), delete: () => {} },
      } as unknown as ExcaliburGraphicsContextWebGL);

      const painted: number[] = [];
      const lay = (x: number) => new modules.GroundPicture(String(x), 10, () => painted.push(x), async () => sidePainter.paint({ cell: { x, y: 0 }, piece: 0 }, streets));

      return {
        ...modules,
        asked,
        painted,
        gone,
        lay,
        answer: async (id: number, pixels: TPixels | null = new Uint8ClampedArray(400)) => {
          hear({ data: { id, pixels } });
          await settle();
        },
      };
    }

    it("leaves them to it a few at a time, those that asked first going first, and paints none on the page", async () => {
      const { lay, paintNextGround, paintedAlready, asked, painted, answer } = await withWorker();
      const cells = [0, 1, 2, 3, 4].map(lay);

      cells.forEach(cell => cell.want());
      expect(paintNextGround()).toBe(false);
      expect(paintNextGround()).toBe(false);
      expect(asked).toEqual([0, 1, 2]);

      await answer(0);
      expect(cells[0]?.dirty).toBe(false);
      expect(paintedAlready("0")).toBe(cells[0]);
      // Wanted again as it's on its way, it isn't asked for twice.
      cells[1]?.want();
      paintNextGround();
      expect(asked).toEqual([0, 1, 2, 3]);
      expect(painted).toEqual([]);
    });

    it("paints on the page what can't wait, and keeps that over what comes back later", async () => {
      const { lay, paintNextGround, asked, painted, answer } = await withWorker();
      const [away, now] = [lay(0), lay(1)];

      away.want();
      paintNextGround();
      away.rasterize();
      await answer(0);
      expect(painted).toEqual([0]);
      expect(away._bitmap.width).toBe(10);

      now.want();
      expect(paintNextGround(true)).toBe(true);
      expect(painted).toEqual([0, 1]);
      expect(asked).toEqual([0]);
    });

    it("paints everything on the page from then on once it fails", async () => {
      const { lay, paintNextGround, asked, painted, answer } = await withWorker();
      const cells = [0, 1, 2].map(lay);

      cells.forEach(cell => cell.want());
      paintNextGround();
      await answer(1, null);

      while (paintNextGround()) {
        // All of it.
      }

      expect(asked).toEqual([0, 1, 2]);
      expect(painted.toSorted()).toEqual([0, 1, 2]);
    });

    it("paints everything on the page where there can be no worker", async () => {
      const { lay, paintNextGround, painted } = await withWorker();

      vi.stubGlobal("Worker", class {
        constructor() {
          throw new Error("not here");
        }
      });
      [0, 1, 2].map(lay).forEach(cell => cell.want());
      paintNextGround();
      await settle();

      while (paintNextGround()) {
        // All of it.
      }

      expect(painted.toSorted()).toEqual([0, 1, 2]);
    });

    it("keeps nothing that comes back once its town is gone, where the next has a picture of the same ground", async () => {
      const { lay, paintNextGround, paintedAlready, leaveUnpainted, answer } = await withWorker();
      const [old, next] = [lay(0), lay(0)];

      old.want();
      paintNextGround();
      leaveUnpainted();
      next.want();
      paintNextGround();
      await answer(0);
      expect(old.dirty).toBe(true);
      expect(paintedAlready("0")).toBeUndefined();
      await answer(1);
      expect(paintedAlready("0")).toBe(next);
    });

    it("lets go of what it painted too once there's too much", async () => {
      const { lay, paintNextGround, gone, answer } = await withWorker();

      for (let x = 0; x < CELLS; x++) {
        lay(x).want();
        paintNextGround();
        await answer(x);
        vi.advanceTimersByTime(100);
      }

      expect(gone).toHaveLength(CELLS - KEPT);
    });
  });
});
