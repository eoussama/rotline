import type { TDuelist, TMatch } from "../src/core/versus";

import { describe, expect, it } from "vitest";

import { MODES, RUN_MODES, VERSUS_MODES } from "../src/content/modes";
import { MATCH, MATCH_PAY, RIVAL_BLOWS, RIVAL_HARM, RIVAL_SHOTS, VERSUS_RULES } from "../src/content/versus";
import { GUNS, MELEE } from "../src/content/weapons";
import { seededRandom } from "../src/core/random";
import { blastHarm, blowHarm, createDuelist, createMatch, creditOf, intrusion, leaderOf, matchPay, pairingsOf, placings, safestSpot, shotHarm, sideForLate, sidesOf, spreadSpots, stepMatch, temper, waveHarm, winnerOf } from "../src/core/versus";
import { SETTINGS } from "../src/settings";



const { deathmatch, lastStanding, teams } = VERSUS_RULES;

/**
 * Makes a tally.
 *
 * @param side The side
 * @param made What they did
 * @returns The tally
 */
function duelist(side: number, made: Partial<TDuelist> = {}): TDuelist {
  return { ...createDuelist(side), ...made };
}

/**
 * Steps a match until something happens.
 *
 * @param match The match
 * @param step How it's stepped
 * @returns The match, what happened, and how long it took
 */
function until(match: TMatch, step: (match: TMatch) => ReturnType<typeof stepMatch>): ReturnType<typeof stepMatch> & { readonly took: number } {
  let took = 0;
  let now = match;

  while (took < 1000) {
    const stepped = step(now);

    took += 0.1;
    now = stepped.match;

    if (stepped.event) {
      return { ...stepped, took };
    }
  }

  throw new Error("Nothing ever happens");
}

describe("modes", () => {
  it("splits every mode into those played against zombies and those against players", () => {
    expect([...RUN_MODES, ...VERSUS_MODES].toSorted()).toEqual(Object.keys(MODES).toSorted());
  });
});

describe("stepMatch", () => {
  const two = [{ ...duelist(0), standing: true, here: true }, { ...duelist(1), standing: true, here: true }];

  it("plays a match against the clock from getting ready to its end", () => {
    const begun = until(createMatch(), match => stepMatch(match, deathmatch, two, 0.1));

    expect(begun.event).toBe("begun");
    expect(begun.took).toBeCloseTo(MATCH.ready, 0);

    const won = until(begun.match, match => stepMatch(match, deathmatch, [{ ...duelist(0, { kills: 2 }), standing: true, here: true }, { ...duelist(1, { kills: 5 }), standing: false, here: true }], 0.1));

    expect(won.event).toBe("won");
    expect(won.took).toBeCloseTo(deathmatch.seconds ?? 0, 0);
    expect(won.match).toMatchObject({ winner: 1, final: true });
    expect(until(won.match, match => stepMatch(match, deathmatch, two, 0.1)).event).toBe("over");
  });

  it("ends a round without a clock once one side is left, and goes on to the next", () => {
    const { match } = until(createMatch(), found => stepMatch(found, lastStanding, two, 0.1));

    expect(stepMatch(match, lastStanding, two, 300).event).toBeNull();

    const won = stepMatch(match, lastStanding, [{ ...duelist(0), standing: true, here: true }, { ...duelist(1), standing: false, here: true }], 0.1);

    expect(won).toMatchObject({ event: "won", match: { winner: 0, final: false } });

    const again = until(won.match, found => stepMatch(found, lastStanding, two, 0.1));

    expect(again).toMatchObject({ event: "again", match: { phase: "ready", round: 2 } });
  });

  it("gives a round nobody survived to no one", () => {
    const { match } = until(createMatch(), found => stepMatch(found, lastStanding, two, 0.1));

    expect(stepMatch(match, lastStanding, two.map(found => ({ ...found, standing: false, here: true })), 0.1)).toMatchObject({ event: "won", match: { winner: null, final: false } });
  });

  it("is over with the last round it takes", () => {
    const { match } = until(createMatch(), found => stepMatch(found, lastStanding, two, 0.1));
    const won = stepMatch(match, lastStanding, [{ ...duelist(0, { wins: 2 }), standing: true, here: true }, { ...duelist(1, { wins: 2 }), standing: false, here: true }], 0.1);

    expect(won.match).toMatchObject({ winner: 0, final: true });
  });

  it("is over soon once everyone else has left", () => {
    const { match } = until(createMatch(), found => stepMatch(found, deathmatch, two, 0.1));
    const won = until(match, found => stepMatch(found, deathmatch, two.slice(0, 1), 0.1));

    expect(won.took).toBeCloseTo(MATCH.alone, 0);
    expect(won.match).toMatchObject({ winner: 0, final: true });
    // Someone who was only gone for a moment is no reason to end it.
    expect(stepMatch({ ...match, alone: 5 }, deathmatch, two, 0.1).match.alone).toBe(0);
  });
});

describe("a side that's gone", () => {
  it("neither keeps a round going nor wins one", () => {
    const all = [{ ...duelist(0), standing: true, here: true }, { ...duelist(1), standing: false, here: true }, { ...duelist(2), standing: true, here: false }];
    const on: TMatch = { ...createMatch(), phase: "on", timer: 20 };
    const { match, event } = until(on, now => stepMatch(now, lastStanding, all, 0.1));

    expect(event).toBe("won");
    expect(match.winner).toBe(0);
  });
});

describe("placings", () => {
  it("goes by kills, then by damage, and shares a place only when it has to", () => {
    const duelists = [duelist(0, { kills: 3, dealt: 100 }), duelist(1, { kills: 5 }), duelist(2, { kills: 3, dealt: 240 }), duelist(3, { kills: 3, dealt: 100 })];

    expect(placings(duelists, deathmatch)).toEqual([{ side: 1, place: 1 }, { side: 2, place: 2 }, { side: 0, place: 3 }, { side: 3, place: 3 }]);
  });

  it("adds a side's kills up", () => {
    const duelists = [duelist(0, { kills: 1 }), duelist(1, { kills: 5 }), duelist(0, { kills: 6 }), duelist(1, { kills: 1 })];

    expect(winnerOf(duelists, teams)).toBe(0);
  });

  it("goes by rounds won in a match of rounds", () => {
    expect(winnerOf([duelist(0, { kills: 9, wins: 1 }), duelist(1, { wins: 3 })], lastStanding)).toBe(1);
  });

  it("has no winner in a draw", () => {
    expect(winnerOf([duelist(0), duelist(1)], deathmatch)).toBeNull();
  });
});

describe("leaderOf", () => {
  it("only names one who's ahead by themselves, with a few kills", () => {
    expect(leaderOf([{ kills: 4 }, { kills: 2 }])).toBe(0);
    expect(leaderOf([{ kills: 4 }, { kills: 4 }])).toBeNull();
    expect(leaderOf([{ kills: 1 }, { kills: 0 }])).toBeNull();
  });
});

describe("sidesOf", () => {
  it("puts everyone on their own side, or in twos three ways", () => {
    expect([...sidesOf([0, 1, 2], false, 0).values()]).toEqual([0, 1, 2]);

    const ways = Array.from({ length: pairingsOf(4) }, (_, pairing) => [...sidesOf([0, 1, 2, 3], true, pairing).values()].join(""));

    expect(ways).toEqual(["0011", "0101", "0110"]);
  });

  it("never leaves a side empty", () => {
    for (const seats of [[0, 1], [0, 2, 3], [0, 1, 2, 3]]) {
      for (let pairing = 0; pairing < 3; pairing++) {
        expect(new Set(sidesOf(seats, true, pairing).values()).size).toBe(2);
      }
    }
  });

  it("puts a latecomer where there are fewer", () => {
    expect(sideForLate([0, 0, 1], true, 3)).toBe(1);
    expect(sideForLate([0, 1, 1], true, 3)).toBe(0);
    expect(sideForLate([0, 1], false, 3)).toBe(3);
  });
});

describe("creditOf", () => {
  it("goes to whoever hurt them last, and thanks who helped", () => {
    expect(creditOf([{ by: 1, at: 8, amount: 40 }, { by: 2, at: 9, amount: 5 }, { by: 3, at: 10, amount: 10 }], 11)).toEqual({ by: 3, helped: [1] });
  });

  it("goes to no one after a while", () => {
    expect(creditOf([{ by: 1, at: 1, amount: 90 }], 20)).toEqual({ by: null, helped: [] });
  });
});

describe("harm", () => {
  const { health } = SETTINGS.player;

  it("knows what every weapon does to a player", () => {
    expect(Object.keys(RIVAL_SHOTS).toSorted()).toEqual(Object.keys(GUNS).toSorted());
    expect(Object.keys(RIVAL_BLOWS).toSorted()).toEqual(Object.keys(MELEE).toSorted());
  });

  it("never fells someone fresh with a single plain shot, nor takes ages", () => {
    for (const { id, damage, pellets, fireInterval, fire } of Object.values(GUNS).filter(gun => RIVAL_SHOTS[gun.id] > 0 && gun.fire.kind !== "rocket")) {
      const each = shotHarm(id, damage) * pellets;
      const shots = Math.ceil(health / each);
      const rounds = fire.burst?.rounds ?? 1;
      const seconds = (Math.ceil(shots / rounds) - 1) * fireInterval;

      expect(each, id).toBeLessThan(health);
      expect(seconds, id).toBeLessThanOrEqual(2.6);
    }
  });

  it("counts what makes a player stronger for much less, up to a cap", () => {
    expect(temper(1)).toBe(1);
    expect(temper(0.5)).toBe(0.5);
    expect(temper(2)).toBeLessThan(1.35);
    expect(temper(1000)).toBe(RIVAL_HARM.most);
    expect(shotHarm("pistol", 1000)).toBeCloseTo(RIVAL_SHOTS.pistol * RIVAL_HARM.most);
    expect(blowHarm("bat", MELEE.bat.damage)).toBe(RIVAL_BLOWS.bat);
    expect(shotHarm("pistol", 1, true)).toBeCloseTo(RIVAL_SHOTS.pistol * RIVAL_HARM.critical);
    expect(waveHarm(0)).toBe(0);
  });

  it("goes by what a blast does to its own, unless it says", () => {
    expect(blastHarm({ playerDamage: 30 })).toBeCloseTo(66);
    expect(blastHarm({ playerDamage: 100 })).toBe(RIVAL_HARM.blast.most);
    expect(blastHarm({ playerDamage: 0, rivalDamage: 24 })).toBe(24);
  });
});

describe("safestSpot", () => {
  it("picks among the farthest from everyone to fear", () => {
    const spots = Array.from({ length: 12 }, (_, x) => ({ x: x * 100, y: 0 }));
    const random = seededRandom(5);

    for (let count = 0; count < 20; count++) {
      expect(safestSpot(spots, [{ x: 0, y: 0 }], random)?.x).toBeGreaterThanOrEqual(900);
    }

    expect(safestSpot([], [], random)).toBeNull();
    expect(safestSpot(spots, [], random)).not.toBeNull();
  });
});

describe("spreadSpots", () => {
  const spots = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 400, y: 0 }, { x: 410, y: 0 }, { x: 0, y: 400 }, { x: 400, y: 400 }];

  it("keeps sides apart, and each together", () => {
    const [first, foe, mate, other] = spreadSpots(spots, [0, 1, 0, 1], seededRandom(2)) as [typeof spots[0], typeof spots[0], typeof spots[0], typeof spots[0]];
    const apart = (one: typeof first, two: typeof first): number => Math.hypot(one.x - two.x, one.y - two.y);

    expect(new Set([first, foe, mate, other]).size).toBe(4);
    expect(apart(first, foe)).toBeGreaterThan(apart(first, mate));
  });

  it("gives as many as there are", () => {
    expect(spreadSpots(spots.slice(0, 1), [0, 1], seededRandom(2))).toHaveLength(1);
    expect(spreadSpots([], [0, 1], seededRandom(2))).toEqual([]);
  });
});

describe("intrusion", () => {
  it("brings more and tougher zombies the longer a round lasts", () => {
    const { zombies } = lastStanding;
    const first = zombies && intrusion(zombies, 2, 0);
    const late = zombies && intrusion(zombies, 2, 180);

    expect(first).toEqual({ most: 3, round: 1 });
    expect(late?.most).toBeGreaterThan(15);
    expect(late?.round).toBe(11);
  });
});

describe("matchPay", () => {
  const seconds = 480;

  it("pays by time and place", () => {
    const [first, last] = [1, 4].map(place => matchPay({ seconds, dealt: 2000, zombies: 0, place }));

    expect(first).toBe(8 * MATCH_PAY.minute + MATCH_PAY.places[0]);
    expect(first).toBeGreaterThan(last ?? 0);
  });

  it("pays nothing for standing about, nor a whole prize for a match that hardly was one", () => {
    expect(matchPay({ seconds, dealt: 0, zombies: 0, place: 1 })).toBe(0);
    expect(matchPay({ seconds: 20, dealt: 500, zombies: 0, place: 1 })).toBeLessThan(300);
    expect(matchPay({ seconds: 0, dealt: 0, zombies: 0, place: null })).toBe(0);
  });

  it("counts zombies killed as taking part too", () => {
    const fought = matchPay({ seconds, dealt: 2000, zombies: 0, place: 2 });

    expect(matchPay({ seconds, dealt: 0, zombies: 60, place: 2 })).toBe(fought);
    expect(matchPay({ seconds, dealt: 0, zombies: 6, place: 2 })).toBeLessThan(fought);
  });
});
