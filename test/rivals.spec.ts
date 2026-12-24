import type { Player } from "../src/actors/characters/player";
import type { TVec } from "../src/core/vec";
import type { TRival, TWound } from "../src/systems/rivals";
import { describe, expect, it } from "vitest";
import { RIVAL_HARM } from "../src/content/versus";
import { UP } from "../src/core/downs";
import { Turn } from "../src/core/turn";
import { Rivals } from "../src/systems/rivals";



/**
 * Someone to shoot at: only what the rivals ask of a player.
 *
 * @param seat Their seat
 * @param x Where they stand
 * @returns Them
 */
function playerAt(seat: number, x: number): Player {
  const pos = {
    x,
    y: 0,
    setTo(toX: number, toY: number): void {
      pos.x = toX;
      pos.y = toY;
    },
  };
  const player = {
    seat,
    pos,
    burning: false,
    untouchable: false,
    health: { current: 100, max: 100 },
    shoved: 0,
    slowed: 0,
    get dead(): boolean {
      return player.health.current <= 0;
    },
    get bodyCenter(): TVec {
      return { x: pos.x, y: pos.y };
    },
    hurt(amount: number): void {
      player.health = { ...player.health, current: Math.max(0, player.health.current - amount) };
    },
    shove(_: TVec, speed: number): void {
      player.shoved += speed;
    },
    chill(seconds: number): void {
      player.slowed = seconds;
    },
    stun(seconds: number): void {
      player.slowed = seconds;
    },
  };

  return player as unknown as Player;
}

/**
 * Sets players against each other: the first two a side, and the rest each their own.
 *
 * @param xs Where each stands
 * @param clear Whether nothing stands between them
 * @returns The rivals, and what came of it all
 */
function match(xs: readonly number[], clear = true): { readonly turn: Turn; readonly rivals: Rivals; readonly players: readonly Player[]; readonly wounds: (TWound & { readonly by: number; readonly to: number })[]; readonly blames: { readonly by: number; readonly to: number; readonly amount: number }[] } {
  const turn = new Turn();
  const players = xs.map((x, seat) => playerAt(seat, x));
  const seats = players.map((player, id): TRival => ({ id, player, standing: UP }));
  const wounds: (TWound & { readonly by: number; readonly to: number })[] = [];
  const blames: { readonly by: number; readonly to: number; readonly amount: number }[] = [];
  const side = (seat: number): number => Math.max(1, seat);
  const rivals = new Rivals({ turn, level: { clearShot: () => clear }, seats: () => seats, foes: (one, other) => side(one) !== side(other) }, {
    wounded: (player, wound) => wounds.push({ ...wound, by: turn.seat, to: player.seat }),
    blamed: (player, amount) => blames.push({ by: turn.seat, to: player.seat, amount }),
    burning: () => undefined,
  });

  return { turn, rivals, players, wounds, blames };
}

describe("players against each other", () => {
  it("are found by shots and blasts, but for oneself, one's own side, the dead and those nothing can touch", () => {
    const { rivals, players, turn } = match([0, 40, 80, 120]);

    expect(rivals.bodyAt({ x: 0, y: 0 })).toBeNull();
    expect(rivals.bodyAt({ x: 42, y: 3 })).toBeNull();
    expect(rivals.bodyAt({ x: 82, y: 3 })).toBe(players[2]);
    expect(rivals.bodiesWithin({ x: 0, y: 0 }, 500)).toEqual([players[2], players[3]]);
    turn.as(3, () => expect(rivals.bodiesWithin({ x: 0, y: 0 }, 500)).toHaveLength(3));

    Object.assign(players[2] ?? {}, { untouchable: true });
    players[3]?.hurt(100);
    expect(rivals.bodiesWithin({ x: 0, y: 0 }, 500)).toEqual([]);
  });

  it("are passed over by a piercing shot that struck them already", () => {
    const { rivals, players } = match([0, 40, 80]);

    expect(rivals.bodyAt({ x: 80, y: 0 }, player => player === players[2])).toBeNull();
  });

  it("aren't struck, nor aimed at, through a wall", () => {
    const open = match([0, 400, 30]);
    const walled = match([0, 400, 30], false);
    const caught = ({ rivals, players: [own] }: ReturnType<typeof match>): number => (own ? rivals.caught(own, { x: 1, y: 0 }, 44, Math.PI).length + rivals.inSight(own).length : 0);

    expect(caught(open)).toBe(2);
    expect(caught(walled)).toBe(0);
  });

  it("lose health to whoever hits them, who's told how it landed and whether it felled them", () => {
    const { rivals, players: [, , victim], wounds, blames, turn } = match([0, 40, 80]);

    if (!victim) {
      return;
    }

    expect(turn.as(1, () => rivals.hit(victim, 60, { means: "pistol", travel: { x: 1, y: 0 }, critical: true }))).toBe(false);
    expect(rivals.hit(victim, 60, { means: "knife" })).toBe(true);
    expect(rivals.hit(victim, 60, { means: "knife" })).toBe(false);
    expect(wounds).toEqual([
      { by: 1, to: 2, dealt: 60, killed: false, travel: { x: 1, y: 0 }, critical: true },
      { by: 0, to: 2, dealt: 40, killed: true, travel: null, critical: false },
    ]);
    expect(blames).toEqual([{ by: 1, to: 2, amount: 60 }, { by: 0, to: 2, amount: 40 }]);
  });

  it("only look hurt on a device that's told how it goes", () => {
    const { rivals, players: [, , victim], wounds, blames, turn } = match([0, 40, 80]);

    turn.follows = true;

    if (victim) {
      expect(rivals.hit(victim, 500, { means: "pistol" })).toBe(false);
      rivals.ignite(victim);
      expect(victim.health.current).toBe(100);
      expect(victim.burning).toBe(false);
    }

    expect(wounds).toMatchObject([{ dealt: 100, killed: false }]);
    expect(blames).toEqual([]);
  });

  it("burn for a while on whoever set them alight, then go out", () => {
    const { rivals, players: [, , victim], blames, turn } = match([0, 40, 80]);
    const { perSecond, seconds, beat } = RIVAL_HARM.burn;

    if (!victim) {
      return;
    }

    turn.as(1, () => rivals.ignite(victim));
    expect(victim.burning).toBe(true);

    for (let time = 0; time < seconds + 1; time += 0.05) {
      rivals.update(0.05);
    }

    expect(victim.burning).toBe(false);
    expect(new Set(blames.map(({ by }) => by))).toEqual(new Set([1]));
    expect(100 - victim.health.current).toBeGreaterThan(perSecond * (seconds - beat) - 1);
    expect(100 - victim.health.current).toBeLessThan(perSecond * (seconds + beat) + 1);
  });

  it("stand where a far-off shooter saw them for as long as it's judged, and are thrown from where they really are", () => {
    const { rivals, players: [own, , victim], turn } = match([0, 40, 80]);

    turn.lags[0] = 0;
    turn.lags[1] = 40;
    rivals.update(0.016);

    if (!victim || !own) {
      return;
    }

    const until = performance.now() + 60;

    while (performance.now() < until) {
      // Time passes.
    }

    victim.pos.setTo(200, 0);
    own.pos.setTo(20, 0);
    rivals.update(0.016);

    turn.as(1, () => rivals.rewound(() => {
      expect(victim.pos.x).toBe(80);
      expect(own.pos.x).toBe(0);
      victim.pos.setTo(85, 0);
    }));

    expect(victim.pos.x).toBe(205);
    expect(own.pos.x).toBe(20);
    turn.as(0, () => rivals.rewound(() => expect(victim.pos.x).toBe(205)));
  });

  it("are blamed for traps they switched on, but not for their own side's steps", () => {
    const { rivals, players, blames } = match([0, 40, 80]);

    players.forEach(player => rivals.blame(player, 5, "trap"));
    expect(blames).toEqual([{ by: 0, to: 2, amount: 5 }]);
  });
});
