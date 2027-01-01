import type { TRace, TRacer } from "../src/core/race";

import { describe, expect, it } from "vitest";

import { RACE, RACE_POINTS } from "../src/content/race";
import { AT_START, gatePay, legSeconds, LINED_UP, passGate, raceOrder, raceOutcome, stepRace } from "../src/core/race";
import { SLANT } from "../src/core/slant";
import { alongTrack, onTrack, trackThrough } from "../src/core/track";



const ON: TRace = { phase: "on", timer: 20, reached: 0, home: [], final: [] };

/**
 * Has someone get through checkpoints one after the other.
 *
 * @param race The race
 * @param seat Who
 * @param count How many
 * @returns How it stands then, and how they do
 */
function through(race: TRace, seat: number, count: number): { readonly race: TRace; readonly racer: TRacer } {
  let now: { readonly race: TRace; readonly racer: TRacer } = { race, racer: AT_START };

  for (let gate = 0; gate < count; gate++) {
    now = passGate(now.race, now.racer, seat, 10, 60 + gate);
  }

  return now;
}

describe("a race's clock", () => {
  it("has everyone wait, and then starts with the first leg's time and a little more", () => {
    const waiting = stepRace(LINED_UP, RACE.ready - 0.5, [0], 12);

    expect(waiting).toMatchObject({ phase: "ready", timer: 0.5 });
    expect(stepRace(waiting, 1, [0], 12)).toEqual({ phase: "on", timer: RACE.clock.start + 12, reached: 0, home: [], final: [] });
  });

  it("gets the next leg's time from whoever's first to a checkpoint, and nothing from those after them", () => {
    const first = passGate(ON, AT_START, 0, 11, 30);

    expect(first).toEqual({ race: { ...ON, timer: 31, reached: 1 }, racer: { ...AT_START, passed: 1 }, gained: 11 });
    expect(passGate(first.race, AT_START, 1, 11, 32)).toEqual({ race: first.race, racer: { ...AT_START, passed: 1 }, gained: 0 });
  });

  it("leaves the others only so long once someone's home", () => {
    const { race, racer } = through(ON, 2, RACE.legs);

    expect(race).toMatchObject({ reached: RACE.legs, home: [2], timer: RACE.clock.others });
    // And how long it took them is kept.
    expect(racer.homeAt).toBe(60 + RACE.legs - 1);
    expect(passGate({ ...ON, timer: 7, reached: RACE.legs - 1 }, { ...AT_START, passed: RACE.legs - 1 }, 0, 10, 90)).toMatchObject({ race: { timer: 7, home: [0] }, gained: 0 });
  });

  it("is over as it runs out, or once everyone still in the race is home", () => {
    expect(stepRace(ON, 21, [0], 10)).toEqual({ ...ON, phase: "over", timer: 0 });

    const { race } = through(ON, 0, RACE.legs);

    expect(stepRace(race, 0.1, [0, 1], 10).phase).toBe("on");
    expect(stepRace(race, 0.1, [0], 10).phase).toBe("over");
    // Once it is, nothing more happens to it.
    expect(stepRace({ ...race, phase: "over" }, 100, [0], 10)).toEqual({ ...race, phase: "over" });
  });

  it("leaves less time leg by leg, with more threat, and in a faster car", () => {
    const legs = Array.from({ length: RACE.legs }, (_, index) => legSeconds(3000, 400, index + 1, 0));

    expect(legs).toEqual(legs.toSorted((one, other) => other - one));
    expect(legs[0]).toBeCloseTo(3000 / (400 * RACE.pace.first));
    expect(legs.at(-1)).toBeCloseTo(3000 / (400 * RACE.pace.last));
    expect(legSeconds(3000, 400, 1, 3)).toBeLessThan(legSeconds(3000, 400, 1, 0));
    expect(legSeconds(3000, 350, 1, 0)).toBeGreaterThan(legSeconds(3000, 400, 1, 0));
    // Past what a town's turns let anyone use, a faster car only has more time to spare.
    expect(legSeconds(3000, RACE.pace.most + 100, 1, 0)).toBe(legSeconds(3000, RACE.pace.most, 1, 0));
    // No one could keep up a pace near the car's top speed.
    expect(legSeconds(3000, 400, RACE.legs, 10)).toBeGreaterThan((3000 / 400) * 1.2);
  });
});

describe("what a race pays", () => {
  it("is a little more for every checkpoint, and by far the most for getting home", () => {
    expect(gatePay(ON, 1, 0, 0, 20)).toBe(RACE_POINTS.gate);
    expect(gatePay(ON, 5, 0, 0, 20)).toBe(RACE_POINTS.gate + RACE_POINTS.more * 4);

    const { race } = through(ON, 0, RACE.legs);

    expect(gatePay(race, RACE.legs, 0, 0, 12.9)).toBe(RACE_POINTS.home + RACE_POINTS.second * 12);
  });

  it("goes by the place among others, and only among others", () => {
    const race = { ...ON, home: [2, 0] };

    expect(gatePay(race, RACE.legs, 2, 1, 0) - gatePay(race, RACE.legs, 2, 0, 0)).toBe(RACE_POINTS.places[0]);
    expect(gatePay(race, RACE.legs, 0, 1, 0) - gatePay(race, RACE.legs, 0, 0, 0)).toBe(RACE_POINTS.places[1]);
  });
});

describe("the places in a race", () => {
  it("go to those home first, as they got there, and then by how far the rest got", () => {
    const running = [
      { seat: 0, passed: 4, along: 900 },
      { seat: 1, passed: 10, along: 5000 },
      { seat: 2, passed: 4, along: 1200 },
      { seat: 3, passed: 10, along: 5001 },
    ];

    expect(raceOrder({ ...ON, home: [3, 1] }, running)).toEqual([3, 1, 2, 0]);
    // Whoever got home and left since still came in ahead.
    expect(raceOrder({ ...ON, home: [3, 1] }, running.slice(0, 3))).toEqual([3, 1, 2, 0]);
    // Who got through more checkpoints is ahead, wherever they've turned back to since.
    expect(raceOrder(ON, [{ seat: 0, passed: 3, along: 2000 }, { seat: 1, passed: 4, along: 1500 }])).toEqual([1, 0]);
  });

  it("have it end well only for those who got home", () => {
    expect(raceOutcome({ ...ON, home: [1] }, 1)).toBe("finished");
    expect(raceOutcome({ ...ON, home: [1] }, 0)).toBe("late");
  });
});

describe("a way through the world", () => {
  const track = trackThrough([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 200, y: 100 }]);

  it("is measured over the ground, where up and down is longer than it's drawn", () => {
    expect(track.marks[1]).toBeCloseTo(100);
    expect(track.marks[2]).toBeCloseTo(100 + 100 / SLANT);
    expect(track.marks[3]).toBeCloseTo(200 + 100 / SLANT);
  });

  it("tells how far along it anything is, by the stretch asked for", () => {
    expect(alongTrack(track, { x: 40, y: -30 })).toEqual({ along: 40, off: 30 });
    expect(alongTrack(track, { x: 120, y: 50 }).along).toBeCloseTo(100 + 50 / SLANT);
    expect(alongTrack(track, { x: -50, y: 0 })).toEqual({ along: 0, off: 50 });
    expect(alongTrack(track, { x: 40, y: 0 }, 2).along).toBeCloseTo(track.marks[2] ?? 0);
  });

  it("finds the point some way along it, and which way it goes on from there", () => {
    expect(onTrack(track, 40)).toEqual({ at: { x: 40, y: 0 }, way: { x: 1, y: 0 }, passed: 0 });
    expect(onTrack(track, 100 + 50 / SLANT)).toMatchObject({ at: { x: 100 }, way: { x: 0, y: 1 }, passed: 1 });
    expect(onTrack(track, 100 + 50 / SLANT).at.y).toBeCloseTo(50);
    expect(onTrack(track, 1e6)).toMatchObject({ at: { x: 200, y: 100 }, passed: 2 });
    expect(onTrack(track, -5).at).toEqual({ x: 0, y: 0 });
  });
});
