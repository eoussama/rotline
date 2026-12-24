import type { Player } from "../src/actors/characters/player";
import type { TVersusRules } from "../src/content/versus";
import type { TLedgerSection } from "../src/core/ledger";
import type { TMatchEvent } from "../src/core/versus";
import type { TDuelSeat, TFall } from "../src/systems/versus";

import { describe, expect, it } from "vitest";
import { MATCH, MATCH_PAY, MATCH_POINTS, VERSUS_RULES } from "../src/content/versus";
import { FULL_STOCK, stockOf } from "../src/core/armory";
import { UP } from "../src/core/downs";
import { tileCenter } from "../src/core/grid";
import { addFall, FEED, stepFeed } from "../src/core/kill-feed";
import { createLoadout, rearm, spendExplosive, takeGun } from "../src/core/loadout";
import { NO_PROGRESS } from "../src/core/progress";
import { seededRandom } from "../src/core/random";
import { Turn } from "../src/core/turn";
import { matchProfile } from "../src/systems/profiles";
import { Versus } from "../src/systems/versus";
import { matchStock } from "../src/world/arena";



const STEP = 0.1;
const GRID = { width: 20, height: 20, tileSize: 32, solid: Array.from<boolean>({ length: 400 }).fill(false) };
const SPOTS = [{ x: 1, y: 1 }, { x: 18, y: 1 }, { x: 1, y: 18 }, { x: 18, y: 18 }, { x: 10, y: 10 }];

/**
 * Someone in a match: only what it asks of a player.
 *
 * @param id Their seat
 * @returns Their seat, on their feet
 */
function seatOf(id: number): TDuelSeat {
  const pos = {
    x: 0,
    y: 0,
    setTo(x: number, y: number): void {
      pos.x = x;
      pos.y = y;
    },
  };
  const player = {
    seat: id,
    pos,
    health: { current: 100, max: 100 },
    shielded: 0,
    get dead(): boolean {
      return player.health.current <= 0;
    },
    revive(share: number): void {
      player.health = { ...player.health, current: player.health.max * share };
    },
    shield(seconds: number): void {
      player.shielded = seconds;
    },
  };

  return { id, player: player as unknown as Player, arsenal: { loadout: createLoadout() } as unknown as TDuelSeat["arsenal"], standing: UP, triggerSpent: false };
}

/**
 * Has players meet in a match.
 *
 * @param rules How it's played
 * @param players How many there are
 * @returns The match, who's in it, and all that came of it
 */
function meet(rules: TVersusRules, players: number) {
  const turn = new Turn();
  const seats = Array.from({ length: players }, (_, id) => seatOf(id));
  const falls: TFall[] = [];
  const events: TMatchEvent[] = [];
  const backs: number[] = [];
  const paid = { wages: 0 };
  const versus = new Versus({ turn, rules, pairing: 0, from: seats.map(({ id }) => id), seats: () => seats, zombies: () => [], spots: () => SPOTS, grid: () => GRID, random: seededRandom(3) }, {
    fell: fall => falls.push(fall),
    back: () => backs.push(turn.seat),
    wage: points => (paid.wages += points),
    turned: event => events.push(event),
  });
  const pass = (seconds: number): void => {
    for (let left = Math.round(seconds / STEP); left > 0; left--) {
      versus.update(STEP);
    }
  };
  const hit = (by: number, to: number, amount: number): void => {
    const { player } = seats[to] as TDuelSeat;

    player.health = { ...player.health, current: Math.max(0, player.health.current - amount) };
    turn.as(by, () => versus.blame(to, amount, "pistol"));
  };

  return { turn, versus, seats, falls, events, backs, paid, pass, hit };
}

/**
 * Tells another device's match what the host's stands at.
 *
 * @param from The host's
 * @param to The other's
 */
function tell(from: Versus, to: Versus): void {
  const theirs = new Map(to.ledger);

  for (const [name, section] of from.ledger) {
    for (const [key, what, when] of section.list()) {
      (theirs.get(name) as TLedgerSection).put(key, what, when);
    }
  }
}

describe("a match", () => {
  it("harms no one until it starts, and has everyone start apart", () => {
    const { versus, seats, pass, events } = meet(VERSUS_RULES.deathmatch, 3);

    pass(1);
    expect(versus.on).toBe(false);
    expect(versus.foes(0, 1)).toBe(false);
    expect(seats.every(({ player }) => (player as unknown as { shielded: number }).shielded > 0)).toBe(true);
    pass(MATCH.ready);
    expect(events).toEqual(["begun"]);
    expect(versus.foes(0, 1)).toBe(true);
    expect(new Set([...versus.starts(seededRandom(1)).values()]).size).toBe(3);
  });

  it("has whoever fell back on their feet a little later, with everything filled up, and counts it for whoever did it", () => {
    const { versus, seats, pass, hit, falls, backs } = meet(VERSUS_RULES.deathmatch, 3);
    const [, second] = seats as [TDuelSeat, TDuelSeat, TDuelSeat];
    const fresh = second.arsenal.loadout;

    pass(MATCH.ready + 1);
    second.arsenal.loadout = spendExplosive(fresh, "grenade") as typeof fresh;
    hit(2, 1, 30);
    hit(0, 1, 70);
    pass(STEP);
    expect(falls).toEqual([{ seat: 1, by: 0, means: "pistol", helped: [2], leader: false }]);
    expect(second.standing.state).toBe("out");
    expect(versus.backIn(1)).toBeGreaterThan(MATCH.back - 0.5);
    expect(versus.tally(0)).toMatchObject({ kills: 1, deaths: 0, dealt: 70 });
    expect(versus.tally(1)).toMatchObject({ kills: 0, deaths: 1 });
    expect(versus.tally(2)).toMatchObject({ assists: 1, dealt: 30 });
    pass(MATCH.back + STEP);
    expect(backs).toEqual([1]);
    expect(second.standing).toEqual(UP);
    expect(second.player.dead).toBe(false);
    expect(second.arsenal.loadout).toEqual(rearm(fresh));
    expect(versus.backIn(1)).toBeNull();
    expect(SPOTS.map(tile => tileCenter(GRID, tile))).toContainEqual({ x: second.player.pos.x, y: second.player.pos.y });
  });

  it("counts a fall no one's to blame for as nobody's", () => {
    const { versus, seats, pass, hit, falls } = meet(VERSUS_RULES.infested, 2);
    const [first] = seats as [TDuelSeat, TDuelSeat];

    pass(MATCH.ready + 1);
    hit(1, 0, 10);
    pass(MATCH.blame + 1);
    first.player.health = { ...first.player.health, current: 0 };
    pass(STEP);
    expect(falls).toMatchObject([{ seat: 0, by: null, means: null }]);
    expect(versus.tally(1).kills).toBe(0);
  });

  it("pays everyone for staying in it, but only while it's on", () => {
    const { pass, paid } = meet(VERSUS_RULES.deathmatch, 2);

    pass(MATCH.ready - 0.5);
    expect(paid.wages).toBe(0);
    pass(MATCH_POINTS.every * 2 + 1);
    expect(paid.wages).toBe(MATCH_POINTS.wage * 2);
  });

  it("goes by rounds with one life each, until someone has won enough of them", () => {
    const { versus, seats, pass, hit, events } = meet(VERSUS_RULES.lastStanding, 2);
    const wins = VERSUS_RULES.lastStanding.wins as number;

    for (let round = 1; round <= wins; round++) {
      pass(MATCH.ready + 1);
      expect(versus.state).toMatchObject({ phase: "on", round });
      hit(0, 1, 100);
      pass(MATCH.back + 0.5);
      expect(versus.backIn(1)).toBeNull();
      expect(seats[1]?.standing.state).toBe("out");
      expect(versus.tally(0).wins).toBe(round);
      pass(MATCH.settled - MATCH.back);
    }

    expect(versus.state).toMatchObject({ phase: "over", winner: 0, final: true });
    expect(events.filter(event => event === "again")).toHaveLength(wins - 1);
    expect([versus.place(0), versus.place(1)]).toEqual([1, 2]);
  });

  it("keeps a side's own from being each other's foes, and adds up what they did", () => {
    const { versus, pass, hit } = meet(VERSUS_RULES.teams, 4);

    pass(MATCH.ready + 1);
    const mate = [1, 2, 3].find(id => versus.mates(0, id)) as number;
    const [foe, other] = [1, 2, 3].filter(id => id !== mate) as [number, number];

    expect(versus.foes(0, mate)).toBe(false);
    expect(versus.foes(0, foe)).toBe(true);
    hit(0, foe, 100);
    hit(mate, other, 100);
    pass(STEP);
    expect(versus.score(versus.tally(0).side)).toBe(2);
    expect(versus.place(mate)).toBe(1);
    expect(versus.place(foe)).toBe(2);
  });

  it("lets someone late in, but only for the next round where there's one life", () => {
    const open = meet(VERSUS_RULES.deathmatch, 2);
    const strict = meet(VERSUS_RULES.lastStanding, 2);

    for (const { pass, seats, versus } of [open, strict]) {
      pass(MATCH.ready + 1);
      const late = seatOf(2);

      seats.push(late);
      versus.admit(late, true);
    }

    expect(open.seats[2]?.standing.state).toBe("up");
    expect(open.versus.tally(2).side).toBe(2);
    expect(strict.seats[2]?.standing.state).toBe("out");
    strict.hit(0, 1, 100);
    strict.pass(MATCH.settled + 0.5);
    expect(strict.seats[2]?.standing.state).toBe("up");
  });

  it("starts a newcomer from nothing in the seat of someone who left, but not whoever comes back to theirs", () => {
    const { versus, seats, pass, hit, falls } = meet(VERSUS_RULES.deathmatch, 3);
    const leaver = seats[2] as TDuelSeat;

    pass(MATCH.ready + 1);
    hit(2, 0, 100);
    pass(MATCH.back + 1);
    hit(2, 1, 30);
    seats.pop();
    pass(1);
    seats.push(leaver);
    versus.admit(leaver, false);
    expect(versus.tally(2)).toMatchObject({ side: 2, kills: 1, dealt: 130 });
    seats.pop();
    seats.push(seatOf(2));
    versus.admit(seats[2] as TDuelSeat, true);
    expect(versus.tally(2)).toMatchObject({ side: 2, kills: 0, dealt: 0 });
    expect(versus.score(2)).toBe(0);
    // Nor is what the other one did before counted for them.
    hit(1, 1, 70);
    pass(STEP);
    expect(falls.at(-1)).toMatchObject({ seat: 1, by: 1, helped: [] });
  });

  it("leaves a side what someone who left did for it", () => {
    const { versus, seats, pass, hit } = meet(VERSUS_RULES.teams, 4);
    const { side } = versus.tally(3);
    const foe = [0, 1, 2].find(seat => !versus.mates(seat, 3)) ?? 0;

    pass(MATCH.ready + 1);
    hit(3, foe, 100);
    pass(STEP);
    seats.pop();
    seats.push(seatOf(3));
    versus.admit(seats[3] as TDuelSeat, true);
    expect(versus.tally(3)).toMatchObject({ side, kills: 0 });
    expect(versus.score(side)).toBe(1);

    const other = meet(VERSUS_RULES.teams, 4).versus;

    tell(versus, other);
    expect(other.score(side)).toBe(1);
  });

  it("is soon over once everyone else has left, and won by whoever's still here", () => {
    const { versus, seats, pass } = meet(VERSUS_RULES.deathmatch, 3);

    pass(MATCH.ready + 1);
    expect(versus.sides.size).toBe(3);
    seats.splice(1);
    expect([...versus.sides]).toEqual([0]);
    pass(MATCH.alone + 1);
    expect(versus.state).toMatchObject({ winner: 0, final: true });
    expect(versus.place(0)).toBe(1);
  });

  it("brings zombies one by one, up to so many, only while it's on and only where they belong", () => {
    const { versus, pass } = meet(VERSUS_RULES.infested, 2);
    const bare = meet(VERSUS_RULES.deathmatch, 2);
    const count = (seconds: number, alive: number): number => Array.from({ length: Math.round(seconds / STEP) }, () => versus.summons(alive, STEP)).filter(Boolean).length;

    expect(versus.summons(0, 10)).toBe(false);
    pass(MATCH.ready + 1);
    bare.pass(MATCH.ready + 1);
    expect(count(10, 0)).toBeGreaterThan(4);
    expect(count(10, versus.intruders?.most ?? 0)).toBe(0);
    expect(bare.versus.intruders).toBeNull();
    expect(bare.versus.summons(0, 10)).toBe(false);
  });

  it("pays by time, place and part in it", () => {
    const { versus, pass, hit } = meet({ ...VERSUS_RULES.deathmatch, seconds: 120 }, 2);

    expect(versus.pay(0)).toBe(0);
    pass(MATCH.ready + 1);
    hit(0, 1, 100);
    pass(60);
    const midway = versus.pay(0);

    expect(midway).toBeGreaterThan(0);
    expect(midway).toBeLessThanOrEqual(MATCH_PAY.minute * 1.1);
    pass(70);
    expect(versus.state.phase).toBe("over");
    expect(versus.pay(0)).toBeGreaterThan(midway + MATCH_PAY.minute * 0.8);
  });

  it("stands the same on every device, and goes on by itself between one word and the next", () => {
    const host = meet(VERSUS_RULES.deathmatch, 3);
    const guest = meet(VERSUS_RULES.deathmatch, 3);

    host.pass(MATCH.ready + 2);
    host.hit(1, 2, 100);
    host.pass(0.5);
    tell(host.versus, guest.versus);
    expect(guest.versus.on).toBe(true);
    expect(guest.versus.left).toBeCloseTo(host.versus.left as number, 1);
    expect([0, 1, 2].map(seat => guest.versus.tally(seat))).toEqual([0, 1, 2].map(seat => host.versus.tally(seat)));
    const [left, back] = [guest.versus.left as number, guest.versus.backIn(2) as number];

    guest.versus.follow(1);
    expect(guest.versus.left).toBeCloseTo(left - 1);
    expect(guest.versus.backIn(2)).toBeCloseTo(back - 1);
    host.pass(MATCH.back);
    tell(host.versus, guest.versus);
    expect(guest.versus.backIn(2)).toBeNull();
  });
});

describe("the kill feed", () => {
  it("holds a few lines at most, each for a while", () => {
    const fall = { by: 0, seat: 1, means: "pistol" } as const;
    const feed = Array.from({ length: FEED.most + 2 }).fill(fall).reduce<ReturnType<typeof addFall>>(lines => addFall(lines, fall), []);

    expect(feed).toHaveLength(FEED.most);
    expect(new Set(feed.map(({ id }) => id)).size).toBe(FEED.most);
    const later = addFall(stepFeed(feed, FEED.seconds - 1), fall);

    expect(stepFeed(later, 1.1)).toMatchObject([{ id: later.at(-1)?.id, age: 1.1 }]);
    expect(stepFeed([], 1)).toEqual([]);
  });
});

describe("getting back into a match", () => {
  it("fills every gun, but hands out no more explosives than one starts with", () => {
    const start = createLoadout();
    const spent = { ...takeGun(start, "smg"), explosives: { grenade: 0, mine: start.explosives.mine + 1 } };
    const { guns, explosives } = rearm(spent);

    expect(guns.every(({ ammo }) => ammo.magazine === ammo.magazineSize && ammo.reserve === ammo.maxReserve)).toBe(true);
    expect(explosives).toEqual({ grenade: start.explosives.grenade, mine: start.explosives.mine + 1 });
    expect(rearm(createLoadout(stockOf(NO_PROGRESS))).explosives).toEqual({ grenade: 0, mine: 0 });
  });
});

describe("what a player brings to a match", () => {
  const profile = { survivor: "nia", rank: 4, boons: new Set(["deepPockets"] as const), stock: stockOf(NO_PROGRESS) } as const;

  it("is the same for all on equal footing, but for who they are", () => {
    expect(matchProfile(profile, true)).toEqual({ survivor: "nia", rank: 1, boons: new Set(), stock: matchStock(FULL_STOCK) });
  });

  it("is their own progress otherwise", () => {
    const { rank, boons, stock } = matchProfile(profile, false);

    expect({ rank, boons }).toEqual({ rank: 4, boons: profile.boons });
    expect([...profile.stock.locked].every(key => stock.locked.has(key))).toBe(true);
  });
});
