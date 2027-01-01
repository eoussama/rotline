import type { TSnapshot, TSnapshotPiece } from "../src/net/snapshot";
import type { TBodyLook, TPetLook, TPlayerLook, TRideLook } from "../src/systems/looks";

import { describe, expect, it } from "vitest";

import { LARGEST_PACK } from "../src/content/perks";
import { seededRandom } from "../src/core/random";
import { Reader } from "../src/net/bytes";
import { Mirror } from "../src/net/mirror";
import { PIECE_SIZE, readSnapshotPiece, writeSnapshot } from "../src/net/snapshot";



function body(id: number, x: number, more: Partial<TBodyLook> = {}): TBodyLook {
  return { id, kind: "walker", at: { x, y: 2000 }, facing: 0, pose: "move", elite: null, glow: null, burning: false, hop: 0, dug: 1, winds: null, health: null, ...more };
}

function player(seat: number, x: number, more: Partial<TPlayerLook> = {}): TPlayerLook {
  return { seat, at: { x, y: 3000 }, facing: 1, pose: "idle", health: 0.5, gun: "smg", level: 7, evolved: false, melee: "bat", sawing: false, carrying: true, guarded: false, burning: false, loud: false, standing: "up", due: false, bleed: 0, helped: 0, pets: [], ...more };
}

function pet(slot: number, x: number, more: Partial<TPetLook> = {}): TPetLook {
  return { slot, inside: false, health: 1, at: { x, y: 3010 }, facing: 1, pose: "rush", ...more };
}

function car(id: number, x: number, more: Partial<TRideLook["motion"]> = {}): TRideLook {
  return { id, motion: { at: { x, y: 2500 }, heading: 0, velocity: { x: 400, y: 0 }, spin: 0, fuel: 1, ...more }, asked: { move: { x: 1, y: 0 }, keys: true, handbrake: false } };
}

function snapshot(time: number, bodies: readonly TBodyLook[], players: readonly TPlayerLook[] = [player(0, 5000)], cars: readonly TRideLook[] = []): TSnapshot {
  return {
    time,
    ack: 70_000,
    speed: 1,
    alive: 42,
    near: { x: 5000.25, y: 3000.5 },
    core: { at: { x: 5000.25, y: 3000.5 }, health: 87.5, sinceDamage: Infinity },
    aboard: null,
    spent: { rev: 200, counts: [1.5, 0, 0.25, 1, Infinity, 2, 0, 12, 90, 0, 300] },
    players,
    cars,
    bodies,
  };
}

function through(sent: TSnapshot): TSnapshotPiece[] {
  return writeSnapshot([1], sent).map((bytes) => {
    const reader = new Reader(bytes);

    reader.u8();

    return readSnapshotPiece(bytes, reader);
  });
}

describe("snapshots", () => {
  it("come through as they were, near enough not to see", () => {
    const special = body(65_535, 5400.3, { kind: "butcher", pose: "attack", elite: "bounty", hop: 40, dug: 0.4, winds: { move: "slam", angle: 2, left: 0.5, pace: 48 }, burning: true, health: 0.75 });
    const sent = snapshot(90_000, [body(1, 4000.13), special], [player(0, 5000), player(3, 9000, { standing: "down", bleed: 21.5, helped: 0.5, pets: [pet(0, 8990), pet(3, 9010, { inside: true, health: 0.001 })] }), player(2, 7000, { standing: "out", due: true })]);
    const [piece] = through(sent);

    expect(piece?.count).toBe(1);
    expect(piece?.head?.core).toEqual(sent.core);
    expect(piece?.head?.spent).toEqual(sent.spent);
    expect(piece?.head?.alive).toBe(42);
    expect(piece?.bodies[0]?.at.x).toBeCloseTo(4000.13, 0);
    expect(piece?.bodies[1]).toMatchObject({ id: 65_535, kind: "butcher", pose: "attack", elite: "bounty", hop: 40, burning: true, winds: { move: "slam", left: 0.5, pace: 48 } });
    expect(piece?.bodies[1]?.health).toBeCloseTo(0.75, 2);
    expect(piece?.head?.players[1]).toMatchObject({ seat: 3, standing: "down", bleed: 21.5, gun: "smg", level: 7, carrying: true });
    expect(piece?.head?.players.map(({ due }) => due)).toEqual([false, false, true]);
    expect(piece?.head?.players[1]?.pets).toMatchObject([{ slot: 0, inside: false, health: 1, pose: "rush" }, { slot: 3, inside: true }]);
    expect(piece?.head?.players[1]?.pets[0]?.at.x).toBeCloseTo(8990, 0);
    // One with next to nothing left isn't told to have fallen.
    expect(piece?.head?.players[1]?.pets[1]?.health).toBeGreaterThan(0);
  });

  it("tell of the cars on the go, and to the last digit of the one the player drives", () => {
    const motion = { at: { x: 5120.5, y: 2440.25 }, heading: -2.5, velocity: { x: -310.5, y: 44.25 }, spin: 1.75, fuel: 0.625 };
    const sent = snapshot(1, [body(1, 5000)], undefined, [car(70_000, 9000.2, { heading: -1.2, velocity: { x: -300.5, y: 12 }, spin: -2.345, fuel: 0.0001 })]);
    const [piece] = through({ ...sent, aboard: { car: 70_000, motion } });
    const [told] = piece?.head?.cars ?? [];

    expect(piece?.head?.aboard).toEqual({ car: 70_000, motion });
    expect(told).toMatchObject({ id: 70_000, asked: { move: { x: 1, y: 0 }, keys: true, handbrake: false }, motion: { velocity: { x: -300.5, y: 12 }, spin: -2.345 } });
    expect(told?.motion.at.x).toBeCloseTo(9000.2, 0);
    // With a drop left in the tank, it isn't told to have run dry.
    expect(told?.motion.fuel).toBeCloseTo(1 / 255, 6);
    expect(Math.cos((told?.motion.heading ?? 0) + 1.2)).toBeCloseTo(1, 6);
    expect(piece?.bodies).toHaveLength(1);
    expect(through({ ...sent, aboard: { car: 12, motion: null } })[0]?.head?.aboard).toEqual({ car: 12, motion: null });
    expect(through(sent)[0]?.head?.aboard).toBeNull();
    // No car goes faster than any could, or on more than a tank of gas, whatever's told.
    expect(through({ ...sent, aboard: { car: 1, motion: { ...motion, velocity: { x: 1e30, y: -1e30 }, spin: 1e9, fuel: 50 } } })[0]?.head?.aboard?.motion).toMatchObject({ velocity: { x: 4000, y: -4000 }, spin: 20, fuel: 1 });
  });

  it("split so each piece fits in one packet, whatever's in them", () => {
    const crowd = Array.from({ length: 160 }, (_, id) => body(id, 5000 + id, { elite: "armored", hop: 3, dug: 0.5, winds: { move: "leap", angle: 1, left: 1, pace: 50 }, health: 1 }));
    const pack = Array.from({ length: LARGEST_PACK }, (_, slot) => pet(slot, 1));
    const pieces = writeSnapshot([1], snapshot(1, crowd, [0, 1, 2, 3].map(seat => player(seat, 5000, { standing: "down", bleed: 1, pets: pack })), Array.from({ length: 16 }, (_, id) => car(id, 5000))));

    expect(Math.max(...pieces.map(({ length }) => length))).toBeLessThanOrEqual(PIECE_SIZE);
    expect(through(snapshot(1, crowd)).flatMap(({ bodies }) => bodies)).toHaveLength(160);
    // An everyday crowd takes one or two.
    expect(writeSnapshot([1], snapshot(1, Array.from({ length: 100 }, (_, id) => body(id, id)))).length).toBeLessThanOrEqual(2);
  });

  it("throw at nonsense instead of hanging", () => {
    const dice = seededRandom(9);

    for (let round = 0; round < 2000; round++) {
      const bytes = Uint8Array.from({ length: 1 + Math.floor(dice() * 200) }, () => Math.floor(dice() * 256));
      const reader = new Reader(bytes);

      reader.u8();

      try {
        readSnapshotPiece(bytes, reader);
      }
      catch (error) {
        expect(error).toBeInstanceOf(RangeError);
      }
    }
  });
});

describe("the mirror", () => {
  const fill = (mirror: Mirror, sent: TSnapshot): void => through(sent).forEach(piece => mirror.add(piece));

  it("shows things on their way from one snapshot to the next", () => {
    const mirror = new Mirror();

    fill(mirror, snapshot(1000, [body(1, 5000)], [player(0, 5000, { facing: 0.1 })]));
    fill(mirror, snapshot(1050, [body(1, 5010)], [player(0, 5020, { facing: 6.2 })]));

    const middle = mirror.at(1025);

    expect(middle?.bodies[0]?.at.x).toBeCloseTo(5005, 1);
    expect(middle?.players[0]?.at.x).toBeCloseTo(5010, 1);
    // The short way round, past zero.
    expect(Math.abs(Math.sin(middle?.players[0]?.facing ?? 2))).toBeLessThan(0.1);
  });

  it("shows cars on their way, turning the short way round, and one that comes to rest till then", () => {
    const mirror = new Mirror();

    fill(mirror, snapshot(1000, [], undefined, [car(4, 5000, { heading: 0.1 }), car(9, 100)]));
    fill(mirror, snapshot(1050, [], undefined, [car(4, 5020, { heading: 6.2, velocity: { x: 420, y: 0 }, spin: 1 }), car(5, 0)]));

    const cars = mirror.at(1025)?.cars;

    expect(cars?.map(({ id }) => id)).toEqual([4, 9]);
    expect(cars?.[0]?.motion.at.x).toBeCloseTo(5010, 1);
    expect(cars?.[0]?.motion.velocity.x).toBeCloseTo(410, 1);
    expect(cars?.[0]?.motion.spin).toBeCloseTo(0.5, 2);
    expect(Math.cos(cars?.[0]?.motion.heading ?? 2)).toBeGreaterThan(0.99);
    expect(cars?.[1]?.motion.at.x).toBeCloseTo(100, 1);
    expect(mirror.at(1050)?.cars.map(({ id }) => id)).toEqual([4, 5]);
  });

  it("doesn't slide what jumped", () => {
    const mirror = new Mirror();

    fill(mirror, snapshot(1000, [body(1, 5000)]));
    fill(mirror, snapshot(1050, [body(1, 5600)]));

    expect(mirror.at(1040)?.bodies[0]?.at.x).toBeCloseTo(5000, 1);
    expect(mirror.at(1050)?.bodies[0]?.at.x).toBeCloseTo(5600, 1);
  });

  it("brings a zombie up out of the ground on its way, but never sinks one back into it", () => {
    const mirror = new Mirror();

    fill(mirror, snapshot(1000, [body(1, 5000, { dug: 0.2 }), body(2, 5000)]));
    fill(mirror, snapshot(1050, [body(1, 5000, { dug: 0.4 }), body(2, 5600, { dug: 0.02 })]));

    expect(mirror.at(1025)?.bodies[0]?.dug).toBeCloseTo(0.3, 1);
    expect(mirror.at(1040)?.bodies[1]).toMatchObject({ dug: 1 });
    expect(mirror.at(1050)?.bodies[1]?.dug).toBeLessThan(0.05);
  });

  it("brings zombies in as they come and lets them go as they're gone", () => {
    const mirror = new Mirror();
    const ids = (time: number): number[] => mirror.at(time)?.bodies.map(({ id }) => id) ?? [];

    expect(mirror.at(1000)).toBe(null);

    fill(mirror, snapshot(1000, [body(1, 5000)]));
    fill(mirror, snapshot(1050, [body(1, 5000), body(2, 5000)]));
    fill(mirror, snapshot(1100, [body(2, 5000)]));

    expect(ids(1020)).toEqual([1]);
    expect(ids(1060)).toEqual([1, 2]);
    expect(ids(1100)).toEqual([2]);
  });

  it("keeps one that fell gone, though older snapshots still have it", () => {
    const mirror = new Mirror();

    fill(mirror, snapshot(1000, [body(1, 5000), body(2, 5000)]));
    fill(mirror, snapshot(1050, [body(1, 5000), body(2, 5000)]));
    mirror.fell(1);
    fill(mirror, snapshot(1100, [body(1, 5000), body(2, 5000)]));

    expect(mirror.at(1060)?.bodies.map(({ id }) => id)).toEqual([2]);
  });

  it("hides that a piece was lost", () => {
    const mirror = new Mirror();
    const crowd = (time: number): TSnapshotPiece[] => through(snapshot(time, Array.from({ length: 200 }, (_, id) => body(id, 5000 + (time - 1000) / 10))));

    crowd(1000).forEach(piece => mirror.add(piece));
    crowd(1050).slice(0, 1).forEach(piece => mirror.add(piece));
    crowd(1100).forEach(piece => mirror.add(piece));

    const shown = mirror.at(1025)?.bodies ?? [];

    expect(shown).toHaveLength(200);
    expect(Math.min(...shown.map(({ at }) => at.x))).toBeCloseTo(5002.5, 0);
    expect(Math.max(...shown.map(({ at }) => at.x))).toBeCloseTo(5002.5, 0);
    expect(mirror.at(1075)?.bodies).toHaveLength(200);
  });
});
