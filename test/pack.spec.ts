import type { Zombie } from "../src/actors/characters/zombie";
import type { Pickup } from "../src/actors/pickup";
import type { TCharacterSkin } from "../src/art/skin";
import type { TVec } from "../src/core/vec";
import type { TPackMakeup, TPackWorld } from "../src/systems/pack";

import { Vector } from "excalibur";
import { describe, expect, it } from "vitest";

import { Follower } from "../src/actors/characters/follower";
import { COMPANIONS } from "../src/content/companions";
import { LARGEST_PACK, PERK_EFFECTS } from "../src/content/perks";
import { distance } from "../src/core/vec";
import { Pack } from "../src/systems/pack";
import { openGround } from "./open-ground";



const { pug } = COMPANIONS;
const SKIN: TCharacterSkin = { bodyOffset: { x: 0, y: 0 }, attach: () => {}, show: () => {} };
const HOME: TVec = { x: 320, y: 320 };
const FRAME = 1 / 60;

/**
 * A player's pack on open ground, and all it told of.
 */
interface TKennel {
  readonly pack: Pack;
  readonly told: string[];
  /** The zombies about and what lies about, and where it's no good to step */
  readonly zombies: Zombie[];
  readonly drops: Pickup[];
  readonly bad: { at: (at: TVec) => boolean };
  /** What whoever they're with makes of them, and whether another device runs the game and tells how they fare */
  makeup: TPackMakeup;
  follows: boolean;
  /** The bites that landed, and how many of them were in the scene at once */
  readonly bites: { zombie: Zombie; damage: number }[];
  readonly scene: Set<unknown>;
  /** Lets some time pass with the player somewhere */
  readonly pass: (seconds: number, owner?: TVec, more?: { hurt?: boolean; dead?: boolean }) => void;
}

/**
 * Sets a player up with a pug.
 *
 * @returns The kennel
 */
function kennel(): TKennel {
  const { level } = openGround([]);
  const told: string[] = [];
  const scene = new Set<unknown>();
  const bites: TKennel["bites"] = [];
  const zombies: Zombie[] = [];
  const drops: Pickup[] = [];
  const bad: TKennel["bad"] = { at: () => false };
  const kept: { makeup: TPackMakeup; follows: boolean } = { makeup: { pugs: 1, health: 1, bite: 1 }, follows: false };
  const world: TPackWorld = {
    level,
    horde: {
      bodiesWithin: (at: TVec, reach: number) => zombies.filter(({ pos, health }) => health > 0 && distance(pos, at) <= reach),
      hit: (zombie: Zombie, damage: number) => {
        bites.push({ zombie, damage });

        return false;
      },
      provoke: (zombie: Zombie, pet: object) => {
        zombie.grudge = { pet, reach: 1, left: 1 };
      },
      stun: () => {},
      wayToPlayer: () => null,
    } as unknown as TPackWorld["horde"],
    pickups: {
      waiting: () => drops,
      fetch: (at: TVec, reach: number) => {
        drops.splice(0, drops.length, ...drops.filter(({ pos }) => distance(pos, at) > reach));
      },
    } as unknown as TPackWorld["pickups"],
    grip: () => 1,
    perilous: at => bad.at(at),
    fixtures: () => [],
    skin: () => SKIN,
    makeup: () => kept.makeup,
    told: () => kept.follows,
  };
  const pack = new Pack({ add: (thing: unknown) => scene.add(thing), remove: (thing: unknown) => scene.delete(thing) } as never, world, {
    fetched: () => told.push("fetched"),
    bit: () => told.push("bit"),
    came: () => told.push("came"),
    winced: () => told.push("winced"),
    fell: () => told.push("fell"),
    down: (id, count) => told.push(`down ${id} ${count}`),
  });

  pack.join("pug", HOME);

  return {
    pack,
    told,
    zombies,
    drops,
    bad,
    bites,
    scene,
    get makeup() {
      return kept.makeup;
    },
    set makeup(makeup) {
      kept.makeup = makeup;
    },
    get follows() {
      return kept.follows;
    },
    set follows(follows) {
      kept.follows = follows;
    },
    pass: (seconds, owner = HOME, { hurt = false, dead = false } = {}) => {
      for (let left = seconds; left > 0; left -= FRAME) {
        pack.update({ pos: owner, hurt, dead }, 100, FRAME);
      }
    },
  };
}

/**
 * Has another device take the run over, told of those that fell and of what's seen of the rest.
 *
 * @param from Whoever ran it
 * @param to Whoever runs it next
 */
function hand(from: TKennel, to: TKennel): void {
  to.follows = true;
  from.pack.lost.forEach(slot => to.pack.mourn(slot, true));
  to.pack.mimic(from.pack.seen, false, FRAME);
  to.follows = false;
}

/**
 * Stands a zombie somewhere.
 *
 * @param x How far along
 * @param y How far down
 * @returns It
 */
function walker(x: number, y: number): Zombie {
  return { kind: "walker", pos: new Vector(x, y), health: 100, leap: null, grudge: null } as unknown as Zombie;
}

describe("a player's pack", () => {
  it("is one pug, and as many more as the perk brings, each with ground of its own by the player", () => {
    const den = kennel();

    den.pass(1);
    expect(den.pack.afoot).toHaveLength(1);
    expect(den.told).toEqual([]);

    den.makeup = PERK_EFFECTS.packLeader[4];
    den.pass(3);
    expect(den.pack.afoot).toHaveLength(LARGEST_PACK);
    expect(den.told).toEqual(["came", "came", "came", "came"]);

    for (const [index, body] of den.pack.afoot.entries()) {
      expect(distance(body.pos, HOME)).toBeLessThan(90);

      for (const other of den.pack.afoot.slice(index + 1)) {
        expect(distance(body.pos, other.pos)).toBeGreaterThan(pug.radius * 1.5);
      }
    }
  });

  it("falls once it's had too much, lies there, and is gone for the rest of the run", () => {
    const den = kennel();
    const [body] = den.pack.afoot;

    den.pass(1);
    body!.hurt(pug.health / 2);
    expect(den.told).toEqual(["winced"]);
    body!.hurt(pug.health);
    // What falls takes no more.
    body!.hurt(pug.health);
    expect(den.told).toEqual(["winced", "fell", "down pug 1"]);
    expect(den.pack.afoot).toEqual([]);
    den.pass(1);
    expect(den.pack.seen).toMatchObject([{ pose: "death", health: 0 }]);
    den.pass(6);
    expect(den.pack.seen).toEqual([]);
    expect(body!.graphics.isVisible).toBe(false);

    den.pass(30);
    expect(den.pack.afoot).toEqual([]);
    expect(body!.graphics.isVisible).toBe(false);

    // The perk brings others, never that one.
    den.makeup = PERK_EFFECTS.packLeader[1];
    den.pass(1);
    expect(den.pack.afoot).toHaveLength(2);
    expect(den.pack.afoot).not.toContain(body);
  });

  it("only tells of all of them being down as the last one falls", () => {
    const den = kennel();

    den.makeup = PERK_EFFECTS.packLeader[0];
    den.pass(1);

    const [first, second] = den.pack.afoot;

    first!.hurt(1e6);
    expect(den.told).toEqual(["came", "fell"]);
    den.pass(1);
    expect(den.pack.afoot).toEqual([second]);
    second!.hurt(1e6);
    expect(den.told.at(-1)).toBe("down pug 2");
  });

  it("gets over what it took on its own, and takes more with the perk, keeping its share", () => {
    const den = kennel();
    const [body] = den.pack.afoot;

    body!.hurt(pug.health / 2);
    den.makeup = { pugs: 1, health: 2, bite: 1 };
    den.pass(FRAME);
    expect(body!.health.max).toBe(pug.health * 2);
    expect(body!.share).toBeCloseTo(0.5, 6);
    den.pass(pug.regen.delay + 8);
    expect(body!.share).toBe(1);
  });

  it("bites as hard as the perk has it, no two at the same zombie, and has it turn on it", () => {
    const den = kennel();

    den.makeup = { pugs: 2, health: 1, bite: 1.5 };
    den.zombies.push(walker(360, 320));
    den.pass(0.5);

    const [bite] = den.bites;

    expect(bite?.damage).toBeCloseTo(pug.bite.damage * 1.5 * 100, 6);
    expect(den.pack.afoot).toContain(den.zombies[0]!.grudge?.pet);
    expect(den.bites).toHaveLength(1);
  });

  it("stays by the player with little left, or with them down", () => {
    const den = kennel();
    const [body] = den.pack.afoot;

    den.zombies.push(walker(360, 320));
    body!.hurt(pug.health * 0.7);
    den.pass(1);
    expect(den.bites).toEqual([]);

    const other = kennel();

    other.zombies.push(walker(360, 320));
    other.pass(1, HOME, { dead: true });
    expect(other.bites).toEqual([]);
  });

  it("brings what lies about, but nothing out of a fire", () => {
    const den = kennel();

    den.drops.push({ pos: new Vector(420, 320) } as unknown as Pickup, { pos: new Vector(220, 320) } as unknown as Pickup);
    den.bad.at = ({ x }) => x < HOME.x;
    den.pass(3);
    expect(den.told.filter(what => what === "fetched")).toHaveLength(1);
    expect(den.drops.map(({ pos }) => pos.x)).toEqual([220]);
  });

  it("gets out of a fire by itself, unless whoever it's with stands in it too", () => {
    const den = kennel();
    const [body] = den.pack.afoot;
    const spot = { x: HOME.x + pug.heel.near, y: HOME.y };
    const burns = (from: number) => ({ x }: TVec): boolean => x > from;

    body!.appear(spot);
    den.bad.at = burns(HOME.x + 8);
    den.pass(1);
    expect(body!.pos.x).toBeLessThan(HOME.x + 9);

    body!.appear(spot);
    den.bad.at = burns(0);
    den.pass(1);
    expect(body!.pos.x).toBeCloseTo(spot.x, 6);
  });

  it("is thrown by a blast, never through a wall", () => {
    const den = kennel();
    const [body] = den.pack.afoot;

    // The one wall stands at 64 to 96 both ways.
    body!.appear({ x: 120, y: 80 });
    body!.shove({ x: -1, y: 0 }, 900);
    den.pass(0.3, { x: 120, y: 80 });
    expect(body!.pos.x).toBeGreaterThan(96);
  });

  it("rides along with the first on top and the rest inside, where nothing gets at them, and all are back after", () => {
    const den = kennel();

    den.makeup = PERK_EFFECTS.packLeader[1];
    den.pass(1);

    for (let left = 1; left > 0; left -= FRAME) {
      den.pack.ride({ x: 330, y: 330 }, 5, FRAME);
    }

    expect(den.pack.afoot).toEqual([]);
    expect(den.pack.seen.map(({ inside }) => inside)).toEqual([false, true, true]);
    den.pass(1);
    expect(den.pack.afoot).toHaveLength(3);
    expect(den.pack.seen.every(({ inside }) => !inside)).toBe(true);

    // With the first gone, the next one takes its place on top.
    den.pack.afoot[0]!.hurt(1e6);
    den.pass(7);
    den.pack.ride({ x: 330, y: 330 }, 5, 1);
    expect(den.pack.seen.map(({ slot, inside }) => [slot, inside])).toEqual([[1, false], [2, true]]);

    // Whoever was in a car that blew up fell with it, each thrown somewhere else.
    den.pack.perish({ x: 400, y: 330 });
    den.pass(1);
    expect(den.pack.afoot).toEqual([]);

    const lie = den.pack.seen.map(({ at }) => at);

    expect(lie).toHaveLength(2);
    expect(distance(lie[0]!, lie[1]!)).toBeGreaterThan(pug.radius);
  });

  it("starts the next run as one again, and leaves nothing behind once its player is gone for good", () => {
    const den = kennel();

    den.makeup = PERK_EFFECTS.packLeader[4];
    den.pass(1);
    den.pack.afoot[0]!.hurt(1e6);
    expect(den.scene.size).toBe(LARGEST_PACK);

    den.makeup = { pugs: 1, health: 1, bite: 1 };
    den.pack.forget();
    den.pack.join("pug", HOME);
    den.pass(1);
    expect(den.pack.afoot).toHaveLength(1);
    expect(den.pack.afoot[0]!.share).toBe(1);
    expect([...den.scene].filter(body => body instanceof Follower && body.graphics.isVisible)).toHaveLength(1);
    den.pack.leave();
    expect(den.scene.size).toBe(0);
    expect(den.pack.seen).toEqual([]);
  });

  it("shows on another device as whoever runs the game tells of it, and tells nobody of it itself", () => {
    const here = kennel();
    const there = kennel();
    const tell = (riding = false): void => there.pack.mimic(here.pack.seen, riding, FRAME);

    here.makeup = PERK_EFFECTS.packLeader[0];
    there.makeup = here.makeup;
    there.follows = true;
    here.pass(1);
    tell();
    expect(there.pack.seen).toHaveLength(2);
    expect(there.pack.seen[1]!.at).toEqual(here.pack.seen[1]!.at);

    here.pack.afoot[1]!.hurt(20);
    tell();
    expect(there.pack.seen[1]!.health).toBeCloseTo(here.pack.seen[1]!.health, 6);
    expect(there.told).toEqual(["winced"]);

    // What happens here doesn't count till it's told of.
    there.pack.afoot[1]!.hurt(1e6);
    expect(there.pack.afoot).toHaveLength(2);

    // One that falls is seen to, and gone once it's told of no more.
    here.pack.afoot[1]!.hurt(1e6);
    here.pass(1);
    tell();
    expect(there.pack.seen[1]).toMatchObject({ pose: "death", health: 0 });
    here.pass(6);
    tell();
    expect(there.pack.seen).toHaveLength(1);
    expect(there.told).toEqual(["winced"]);
  });

  it("yelps on another device as fire eats at it, however little that takes of one that takes a lot", () => {
    const here = kennel();
    const there = kennel();

    here.makeup = { ...PERK_EFFECTS.packLeader[4], pugs: 1 };
    there.makeup = here.makeup;
    there.follows = true;
    here.pass(1);

    for (let frame = 0; frame < 120; frame++) {
      here.pack.afoot[0]!.hurt(14 * FRAME);
      here.pass(FRAME);
      there.pack.mimic(here.pack.seen, false, FRAME);
    }

    const [yelps, heard] = [here, there].map(({ told }) => told.filter(what => what === "winced").length);

    expect(yelps).toBeGreaterThan(2);
    expect(Math.abs(yelps! - heard!)).toBeLessThanOrEqual(1);
  });

  it("goes on as told by whoever ran the game, for whoever runs it next", () => {
    const here = kennel();
    const next = kennel();

    here.makeup = PERK_EFFECTS.packLeader[0];
    next.makeup = here.makeup;
    here.pass(1);
    here.pack.afoot[0]!.hurt(1e6);
    here.pack.afoot[0]!.hurt(30);
    // By now the one that fell is gone.
    here.pass(6);
    here.pack.afoot[0]!.hurt(30);
    hand(here, next);
    next.pass(FRAME);

    // The one that fell stays down, and the other is hurt still.
    expect(next.pack.afoot).toHaveLength(1);
    expect(next.pack.afoot[0]!.share).toBeCloseTo(here.pack.afoot[0]!.share, 1);
    expect(next.told).not.toContain("came");
    next.pass(30);
    expect(next.pack.afoot).toHaveLength(1);
  });

  it("has those that fell before whoever runs the game next came along stay gone", () => {
    const here = kennel();
    const late = kennel();
    const perk = PERK_EFFECTS.packLeader[4];

    here.makeup = perk;
    here.pass(1);
    here.pack.afoot.slice(1).forEach(pet => pet.hurt(1e6));
    here.pass(8);
    hand(here, late);
    // What another player's perks are is only known once this device runs the game.
    late.makeup = perk;
    late.told.length = 0;
    late.pass(1);
    expect(late.pack.afoot).toHaveLength(1);
    expect(late.pack.seen).toHaveLength(1);
    expect(late.told).toEqual([]);
    late.pass(30);
    expect(late.pack.afoot).toHaveLength(1);
  });

  it("has one that had only just joined be there for whoever runs the game next, though no word of it had come", () => {
    const here = kennel();
    const next = kennel();

    here.pass(1);
    next.makeup = PERK_EFFECTS.packLeader[0];
    hand(here, next);
    expect(next.pack.afoot).toHaveLength(1);
    next.pass(1);
    expect(next.pack.afoot).toHaveLength(2);
    expect(next.pack.lost).toEqual([]);
  });

  it("has one still lying where it fell stay gone for whoever runs the game next, in a car too", () => {
    const here = kennel();
    const next = kennel();

    here.pass(1);
    here.pack.afoot[0]!.hurt(1e6);
    here.pass(1);
    next.follows = true;
    next.pack.mimic(here.pack.seen, false, FRAME);
    next.follows = false;

    for (let left = 8; left > 0; left -= FRAME) {
      next.pack.ride(HOME, 5, FRAME);
    }

    next.pass(1);
    expect(next.pack.afoot).toEqual([]);
    expect(next.pack.lost).toEqual([0]);
  });

  it("has one told to have fallen be gone for whoever runs the game next, though it was still shown on its feet", () => {
    const here = kennel();
    const next = kennel();

    here.pass(1);
    next.follows = true;
    next.pack.mimic(here.pack.seen, false, FRAME);
    next.pack.mourn(0, true);
    next.follows = false;
    next.pass(1);
    expect(next.pack.afoot).toEqual([]);
    expect(next.told).toEqual([]);
  });

  it("isn't given anew to whoever comes back to a device that never saw them, till they start another run", () => {
    const { pack } = kennel();

    pack.leave();
    pack.forget();
    pack.mourn(0, true);
    expect(pack.resume(HOME)).toBe(false);
    pack.join("pug", HOME);
    expect(pack.afoot).toEqual([]);
    expect(pack.wiped).toBe(true);

    pack.forget();
    pack.join("pug", HOME);
    expect(pack.afoot).toHaveLength(1);
  });

  it("waits while its player is away, and those that fell aren't back for it", () => {
    const den = kennel();

    den.makeup = PERK_EFFECTS.packLeader[4];
    den.pass(1);
    den.pack.afoot.slice(2).forEach(pet => pet.hurt(1e6));
    den.pack.afoot[0]!.hurt(30);

    const { share } = den.pack.afoot[0]!;

    den.pack.rest();
    expect([...den.scene].filter(body => body instanceof Follower && body.graphics.isVisible)).toHaveLength(0);
    expect(den.pack.resume({ x: HOME.x + 64, y: HOME.y })).toBe(true);
    den.pass(FRAME, { x: HOME.x + 64, y: HOME.y });
    expect(den.pack.afoot).toHaveLength(2);
    expect(den.pack.afoot[0]!.share).toBeCloseTo(share, 1);
    expect(distance(den.pack.afoot[0]!.pos, { x: HOME.x + 64, y: HOME.y })).toBeLessThan(64);

    // Nor with all of them gone, or whoever came back would be given a new one.
    den.pack.afoot.forEach(pet => pet.hurt(1e6));
    den.pack.rest();
    expect(den.pack.resume(HOME)).toBe(true);
    den.pass(1);
    expect(den.pack.afoot).toEqual([]);
    den.pack.join(null, HOME);
    expect(den.pack.resume(HOME)).toBe(false);
  });

  it("tells of those who fall in a car that whoever's in it came to run the game in", () => {
    const here = kennel();
    const next = kennel();

    here.pass(1);
    next.follows = true;
    next.pack.mimic(here.pack.seen, false, FRAME);
    next.pack.ride(HOME, 5, 1);
    next.pack.mimic(here.pack.seen, true, FRAME);
    next.follows = false;
    next.pack.ride(HOME, 5, FRAME);
    next.pack.perish(HOME);
    expect(next.told).toEqual(["fell", "down pug 1"]);
  });
});
