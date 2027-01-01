import type { TNullable } from "@eoussama/core";
import type { Follower } from "../actors/characters/follower";
import type { Zombie } from "../actors/characters/zombie";
import type { Pickup } from "../actors/pickup";
import type { TCompanion } from "../content/companions";
import type { TErrand } from "../core/companion";
import type { TBox, TVec } from "../core/vec";
import type { Horde } from "./horde";
import type { Level } from "./level";
import type { TPetLook } from "./looks";
import type { Pickups } from "./pickups";

import { ZOMBIES } from "../content/zombies";
import { slideCircle } from "../core/collision";
import { errandOf, isWary, makeRoom, paceOf, postOf, sideOf } from "../core/companion";
import { add, circleTouchesBox, distance, hopping, length, normalize, offset, scale, sub, ZERO } from "../core/vec";



/**
 * What a companion works with.
 */
export interface TCompanionWorld {
  readonly level: Pick<Level, "grid" | "openBetween" | "playerBlockersNear">;
  readonly horde: Pick<Horde, "bodiesWithin" | "hit" | "provoke" | "stun" | "wayToPlayer">;
  readonly pickups: Pick<Pickups, "fetch" | "waiting">;
  /** The share of its pace a walker keeps on what lies on the ground somewhere, such as glue */
  readonly grip: (at: TVec) => number;
  /** Whether what lies on the ground somewhere hurts whoever steps there */
  readonly perilous: (at: TVec) => boolean;
  /** The ground machines and stands take up all over town */
  readonly fixtures: () => readonly TBox[];
}

/**
 * What a companion tells the scene.
 */
export interface TCompanionListeners {
  /** It brought something */
  readonly fetched: (at: TVec) => void;
  /** It bit a zombie */
  readonly bit: (zombie: Zombie) => void;
}

/**
 * What a companion's owner is up to this frame.
 */
export interface TOwner {
  readonly pos: TVec;
  /** Whether they're hurt, so healing is worth bringing */
  readonly hurt: boolean;
  readonly dead: boolean;
}

/**
 * What a companion makes up its mind by, besides its owner.
 */
export interface TAround {
  /** Lists the zombies near its owner that it could bite, and what lies about for it to bring, but for what others of its pack are after */
  readonly zombies: () => readonly Zombie[];
  readonly drops: () => readonly Pickup[];
  /** Where the others of its pack are */
  readonly others: readonly TVec[];
  /** The ground machines and stands take up all over town */
  readonly fixtures: readonly TBox[];
  /** The damage its bite does */
  readonly bite: number;
}

/**
 * How far around it a companion looks for what blocks it, how near a drop it has to get to bring
 * it, and how fast it goes before it breaks into a run.
 */
const LOOK_AROUND = 48;
const FETCH_REACH = 14;
const RUNS_FROM = 95;

/**
 * Seconds its bite plays, how hard it shoves, and the seconds between its looks at what to do next,
 * which are too few to notice and spare looking down every line each frame.
 */
const BITE_SECONDS = 0.32;
const BITE_SHOVE = 40;
const THINK_EVERY = 0.12;

/**
 * How a companion jumps onto what its owner rides: how long that takes it, how high it goes, and how far off it can
 * be and still make it, in world units.
 */
const HOP = { seconds: 0.35, high: 26, from: 150 } as const;

/**
 * Seconds a companion gets nowhere before it gives up on what it's after, how much of its pace
 * counts as getting somewhere, and the seconds it then leaves what lies about alone, as it does once something hurt it.
 */
const STUCK_AFTER = 0.6;
const GETTING_THERE = 0.25;
const SULK_SECONDS = 2;

/**
 * How much farther apart than their bodies are wide those of a pack keep, in world units.
 */
const ELBOW_ROOM = 3;

/**
 * One of those that came along with a player: it follows them around, brings what zombies drop and bites those that get
 * close, and lies where it fell once it's had too much.
 */
export class Companion {
  readonly body: Follower;
  readonly #companion: TCompanion;
  /** Which of its pack it is, from 0 */
  readonly #slot: number;
  readonly #world: TCompanionWorld;
  readonly #on: TCompanionListeners;
  #errand: TErrand<Zombie, Pickup> = { kind: "settle" };
  /** Seconds until it looks at what to do next, until it can bite again, and it leaves drops alone */
  #thinking = 0;
  #resting = 0;
  #sulking = 0;
  /** Seconds it has got nowhere */
  #stuck = 0;
  /** Its place by its owner, from where they are: right by them, while its own is one it can't get to from them */
  #post: TVec = ZERO;
  /** Whether it stays out of trouble, with little left */
  #wary = false;
  /** How it got onto what its owner rides: where it jumped from, and how long ago, up to when it was on */
  #hop: TNullable<{ readonly from: TVec; spent: number }> = null;

  /**
   * Has one come along.
   *
   * @param companion What it's like
   * @param slot Which of its pack it is, from 0
   * @param body It, on the ground
   * @param world What it works with
   * @param on What to call as it helps
   */
  constructor(companion: TCompanion, slot: number, body: Follower, world: TCompanionWorld, on: TCompanionListeners) {
    this.#companion = companion;
    this.#slot = slot;
    this.body = body;
    this.#world = world;
    this.#on = on;
  }

  /**
   * What it's after, for the others of its pack to leave to it.
   *
   * @returns The zombie or the drop, or `null`
   */
  get after(): TNullable<Pickup | Zombie> {
    return this.#errand.kind === "bite" || this.#errand.kind === "fetch" ? this.#errand.target : null;
  }

  /**
   * Whether it's up and about on the ground, where things can get at it.
   *
   * @returns Whether it is
   */
  get afoot(): boolean {
    return !this.body.fallen && !this.#hop;
  }

  /**
   * What it looks like, for another device to show.
   *
   * @returns It
   */
  get seen(): TPetLook {
    return { ...this.body.seen, slot: this.#slot, inside: this.body.inside, health: this.body.share };
  }

  /**
   * Something hurt it, which has it leave what lies about alone a while and come back to its owner's side.
   */
  shy(): void {
    this.#sulking = SULK_SECONDS;
    this.#thinking = 0;
  }

  /**
   * Lets the companion go about its errand for one frame.
   *
   * @param owner What the player is up to
   * @param around What else it makes up its mind by
   * @param seconds The frame time
   */
  update(owner: TOwner, around: TAround, seconds: number): void {
    const { body } = this;
    const companion = this.#companion;

    if (body.fallen) {
      this.#land();
      body.lie(seconds);

      return;
    }

    // Off what its owner rode, back by their side.
    if (this.#hop) {
      this.settle(owner.pos);
    }

    this.#resting = Math.max(0, this.#resting - seconds);
    this.#sulking = Math.max(0, this.#sulking - seconds);
    this.#thinking -= seconds;
    this.#wary = isWary(companion, body.share, this.#wary);

    if (this.#thinking <= 0) {
      this.#thinking = THINK_EVERY;
      this.#post = this.#postBy(owner.pos);
      this.#errand = errandOf(companion, {
        at: body.pos,
        owner: owner.pos,
        post: add(owner.pos, this.#post),
        settled: this.#errand.kind === "settle",
        zombies: this.#resting > 0 || this.#wary || owner.dead ? [] : around.zombies(),
        drops: this.#sulking > 0 || this.#wary || owner.dead ? [] : around.drops(),
        clear: to => this.#world.level.openBetween(body.pos, to),
      });

      // It doesn't sit down in a fire, but where its owner stands clear of it.
      if (this.#errand.kind === "settle" && this.#world.perilous(body.pos) && !this.#world.perilous(owner.pos)) {
        this.#errand = { kind: "heel" };
      }
    }

    const errand = this.#errand;

    if (errand.kind === "lost") {
      this.settle(owner.pos);

      return;
    }

    if (errand.kind === "bite" && errand.target.health > 0 && distance(body.pos, errand.target.pos) <= companion.bite.reach + ZOMBIES[errand.target.kind].radius) {
      this.#bite(errand.target, around.bite);
    }

    if (errand.kind === "fetch" && distance(body.pos, errand.target.pos) <= FETCH_REACH) {
      this.#world.pickups.fetch(body.pos, FETCH_REACH * 2, owner.hurt);
      this.#on.fetched(body.pos);
      this.#thinking = 0;
    }

    this.#walk(owner.pos, around, seconds);
  }

  /**
   * Shows it as whoever runs the game last told of it.
   *
   * @param look What it looks like
   * @param seconds The frame time
   */
  mimic(look: TPetLook, seconds: number): void {
    this.#land();
    this.body.mimic(look, seconds);
  }

  /**
   * Has the companion turn up by the player, on ground it can stand on, such as once they're back on the ground.
   *
   * @param owner Where the player stands
   */
  settle(owner: TVec): void {
    const { radius, heel } = this.#companion;
    const { level, fixtures } = this.#world;

    this.#land();
    this.body.appear(slideCircle(level.grid("player"), owner, offset(owner, sideOf(this.#slot), heel.near), radius, [...level.playerBlockersNear(owner, LOOK_AROUND), ...fixtures()]));
    this.#errand = { kind: "settle" };
    this.#thinking = THINK_EVERY;
  }

  /**
   * Sits the companion by the player on what they ride, such as a boat's deck: it jumps on, or turns up there from
   * too far off for that. All but one of a pack go inside, where there's room for them.
   *
   * @param at Where it sits
   * @param depth How deep it's drawn there, or `null` for as deep as where it is
   * @param within Whether it goes inside
   * @param seconds The frame time
   */
  ride(at: TVec, depth: TNullable<number>, within: boolean, seconds: number): void {
    const { body } = this;

    if (body.fallen) {
      body.lie(seconds);

      return;
    }

    if (!this.#hop) {
      const from = { x: body.pos.x, y: body.pos.y };
      const near = distance(from, at) <= HOP.from;

      this.#hop = { from, spent: near ? 0 : HOP.seconds };

      if (!near) {
        body.appear(at);
      }
    }

    const { from, spent } = this.#hop;
    const share = Math.min(1, (spent + seconds) / HOP.seconds);

    this.#hop.spent = share * HOP.seconds;
    body.mounted = depth;
    body.inside = within && share === 1;
    body.step(hopping(from, at, share, HOP.high), share < 1 ? "rush" : "idle", seconds);
  }

  /**
   * Finds its place by its owner: its own, if that's in the open from them with nothing there to hurt it, or else right
   * by them.
   *
   * @param owner Where the player is
   * @returns How far off them, and which way
   */
  #postBy(owner: TVec): TVec {
    const post = postOf(this.#slot);
    const at = add(owner, post);

    return this.#world.level.openBetween(owner, at) && !this.#world.perilous(at) ? post : ZERO;
  }

  /**
   * It's off whatever carried it.
   */
  #land(): void {
    this.#hop = null;
    this.body.mounted = null;
  }

  /**
   * Bites a zombie: it hurts a little, and holds one light enough where it stands, which turns on it for it.
   *
   * @param zombie The zombie
   * @param damage How hard
   */
  #bite(zombie: Zombie, damage: number): void {
    const { body } = this;
    const { cooldown, hold, heaviest, grudge } = this.#companion.bite;
    const { horde } = this.#world;

    this.#resting = cooldown;
    this.#thinking = 0;
    this.#errand = { kind: "settle" };
    body.bite(zombie.pos, BITE_SECONDS);
    this.#on.bit(zombie);

    if (!horde.hit(zombie, damage, normalize(sub(zombie.pos, body.pos)), BITE_SHOVE)) {
      horde.provoke(zombie, body, grudge);

      if (ZOMBIES[zombie.kind].mass <= heaviest) {
        horde.stun(zombie, hold);
      }
    }
  }

  /**
   * Walks toward what it's after: straight there with nothing in the way, else the way the horde
   * would come at the player.
   *
   * @param owner Where the player is
   * @param around The others of its pack, whom it keeps off, and what stands about
   * @param seconds The frame time
   */
  #walk(owner: TVec, around: TAround, seconds: number): void {
    const { body } = this;
    const { radius } = this.#companion;
    const { level, horde } = this.#world;
    const errand = this.#errand;
    const post = add(owner, this.#post);
    const pace = paceOf(this.#companion, errand.kind, distance(body.pos, post)) * this.#world.grip(body.pos);
    const goal = errand.kind === "bite" || errand.kind === "fetch" ? errand.target.pos : post;
    const straight = errand.kind !== "heel" || level.openBetween(body.pos, goal);
    const round = straight ? null : horde.wayToPlayer(body.pos);
    const heading = round && length(round) > 0 ? round : normalize(sub(goal, body.pos));
    const step = Math.min(pace * seconds, straight ? distance(body.pos, goal) : Infinity);
    const moved = add(add(scale(heading, step), body.thrown(seconds)), makeRoom(this.#slot, body.pos, around.others, radius * 2 + ELBOW_ROOM));
    const near = around.fixtures.filter(box => circleTouchesBox(body.pos, LOOK_AROUND, box));
    const to = slideCircle(level.grid("player"), body.pos, add(body.pos, moved), radius, [...level.playerBlockersNear(body.pos, LOOK_AROUND), ...near]);

    this.#stuck = pace > 0 && distance(body.pos, to) < step * GETTING_THERE ? this.#stuck + seconds : 0;
    body.step(to, pace === 0 ? "idle" : pace < RUNS_FROM ? "move" : "rush", seconds);

    if (this.#stuck > STUCK_AFTER) {
      this.#stuck = 0;
      this.#sulking = SULK_SECONDS;
      this.#thinking = 0;

      // Nothing leads it to its owner from here, so it turns up by them.
      if (errand.kind === "heel") {
        this.settle(owner);
      }
    }
  }
}
