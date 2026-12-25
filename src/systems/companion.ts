import type { TNullable } from "@eoussama/core";
import type { Scene } from "excalibur";
import type { Zombie } from "../actors/characters/zombie";
import type { Pickup } from "../actors/pickup";
import type { TCompanion, TCompanionId } from "../content/companions";
import type { TErrand } from "../core/companion";
import type { TBox, TVec } from "../core/vec";
import type { Horde } from "./horde";
import type { Level } from "./level";
import type { TPetLook } from "./looks";
import type { Pickups } from "./pickups";

import { Follower } from "../actors/characters/follower";
import { companionSkin } from "../art/wardrobe";
import { COMPANIONS } from "../content/companions";
import { ZOMBIES } from "../content/zombies";
import { slideCircle } from "../core/collision";
import { errandOf, paceOf } from "../core/companion";
import { add, distance, hopping, length, normalize, offset, scale, sub } from "../core/vec";



/**
 * What a companion works with.
 */
export interface TCompanionWorld {
  readonly level: Level;
  readonly horde: Horde;
  readonly pickups: Pickups;
  /** The share of its pace a walker keeps on what lies on the ground somewhere, such as glue */
  readonly grip: (at: TVec) => number;
  /** The ground machines and stands take up near a position */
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
 * counts as getting somewhere, and the seconds it then leaves what lies about alone.
 */
const STUCK_AFTER = 0.6;
const GETTING_THERE = 0.25;
const SULK_SECONDS = 2;

/**
 * A companion along on a run: what it's like, and it, on the ground.
 */
interface TAlong {
  readonly companion: TCompanion;
  readonly body: Follower;
}

/**
 * The player's companion: it follows them around, brings what zombies drop and bites those that get
 * close. Nothing in the game can hurt it or gets in its way.
 */
export class Companion {
  readonly #scene: Scene;
  readonly #world: TCompanionWorld;
  readonly #on: TCompanionListeners;
  /** The followers made so far, kept from run to run */
  readonly #followers = new Map<TCompanionId, Follower>();
  /** Who's along on this run */
  #along: TNullable<TAlong> = null;
  #errand: TErrand<Zombie, Pickup> = { kind: "settle" };
  /** Seconds until it looks at what to do next, until it can bite again, and it leaves drops alone */
  #thinking = 0;
  #resting = 0;
  #sulking = 0;
  /** Seconds it has got nowhere */
  #stuck = 0;
  /** How it got onto what its owner rides: where it jumped from, and how long ago, up to when it was on */
  #hop: TNullable<{ readonly from: TVec; spent: number }> = null;

  /**
   * Starts with no one along.
   *
   * @param scene The scene companions are added to
   * @param world What it works with
   * @param on What to call as it helps
   */
  constructor(scene: Scene, world: TCompanionWorld, on: TCompanionListeners) {
    this.#scene = scene;
    this.#world = world;
    this.#on = on;
  }

  /**
   * Starts a run with a companion by the player, or with none.
   *
   * @param id The companion, whose art has loaded, or `null` for none
   * @param owner Where the player starts
   */
  join(id: TNullable<TCompanionId>, owner: TVec): void {
    if (this.#along) {
      this.#along.body.graphics.isVisible = false;
      this.#along.body.mounted = null;
    }

    this.#along = null;
    this.#errand = { kind: "settle" };
    this.#thinking = 0;
    this.#resting = 0;
    this.#sulking = 0;
    this.#stuck = 0;
    this.#hop = null;

    if (id) {
      const body = this.#followers.get(id) ?? new Follower(companionSkin(id));

      if (!this.#followers.has(id)) {
        this.#followers.set(id, body);
        this.#scene.add(body);
      }

      body.graphics.isVisible = true;
      this.#along = { companion: COMPANIONS[id], body };
      this.#rejoin(this.#along, owner);
    }
  }

  /**
   * Takes every companion it ever brought out of the scene, once whoever they went with is gone for good.
   */
  leave(): void {
    for (const body of this.#followers.values()) {
      this.#scene.remove(body);
    }

    this.#followers.clear();
    this.#along = null;
  }

  /**
   * Lets the companion go about its errand for one frame.
   *
   * @param owner What the player is up to
   * @param walkerHealth A walker's health this round, which its bite is measured against
   * @param seconds The frame time
   */
  update(owner: TOwner, walkerHealth: number, seconds: number): void {
    if (!this.#along) {
      return;
    }

    const along = this.#along;
    const { companion, body } = along;

    // Off what its owner rode, back by their side.
    if (this.#hop) {
      this.#hop = null;
      body.mounted = null;
      this.#rejoin(along, owner.pos);
    }

    this.#resting = Math.max(0, this.#resting - seconds);
    this.#sulking = Math.max(0, this.#sulking - seconds);
    this.#thinking -= seconds;

    if (this.#thinking <= 0) {
      this.#thinking = THINK_EVERY;
      this.#errand = errandOf(companion, {
        at: body.pos,
        owner: owner.pos,
        settled: this.#errand.kind === "settle",
        zombies: this.#resting > 0 || owner.dead ? [] : this.#world.horde.bodiesWithin(owner.pos, companion.bite.guard).filter(zombie => !zombie.leap),
        drops: this.#sulking > 0 || owner.dead ? [] : this.#world.pickups.waiting(owner.pos, owner.hurt),
        clear: to => this.#world.level.openBetween(body.pos, to),
      });
    }

    const errand = this.#errand;

    if (errand.kind === "lost") {
      this.#rejoin(along, owner.pos);

      return;
    }

    if (errand.kind === "bite" && errand.target.health > 0 && distance(body.pos, errand.target.pos) <= companion.bite.reach + ZOMBIES[errand.target.kind].radius) {
      this.#bite(along, errand.target, walkerHealth);
    }

    if (errand.kind === "fetch" && distance(body.pos, errand.target.pos) <= FETCH_REACH) {
      this.#world.pickups.fetch(body.pos, FETCH_REACH * 2, owner.hurt);
      this.#on.fetched(body.pos);
      this.#thinking = 0;
    }

    this.#walk(along, owner.pos, seconds);
  }

  /**
   * What it looks like, for another device to show.
   *
   * @returns It, or `null` with none along
   */
  get seen(): TNullable<TPetLook> {
    return this.#along?.body.seen ?? null;
  }

  /**
   * Shows it as whoever runs the game last told of it.
   *
   * @param look What it looks like
   * @param seconds The frame time
   */
  mimic(look: TPetLook, seconds: number): void {
    if (this.#along) {
      const { body } = this.#along;

      this.#hop = null;
      body.mounted = null;
      body.mimic(look, seconds);
    }
  }

  /**
   * Has the companion turn up by the player, such as once they're back on the ground.
   *
   * @param owner Where the player stands
   */
  settle(owner: TVec): void {
    this.#errand = { kind: "settle" };

    if (this.#along) {
      this.#rejoin(this.#along, owner);
    }
  }

  /**
   * Sits the companion by the player on what they ride, such as a boat's deck: it jumps on, or turns up there from
   * too far off for that.
   *
   * @param at Where it sits
   * @param depth How deep it's drawn there, or `null` for as deep as where it is
   * @param seconds The frame time
   */
  ride(at: TVec, depth: TNullable<number>, seconds: number): void {
    if (!this.#along) {
      return;
    }

    const { body } = this.#along;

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
    body.step(hopping(from, at, share, HOP.high), share < 1 ? "rush" : "idle", seconds);
  }

  /**
   * Bites a zombie: it hurts a little, and holds one light enough where it stands.
   *
   * @param along The companion
   * @param along.companion What it's like
   * @param along.body It, on the ground
   * @param zombie The zombie
   * @param walkerHealth A walker's health this round
   */
  #bite({ companion, body }: TAlong, zombie: Zombie, walkerHealth: number): void {
    const { damage, cooldown, hold, heaviest } = companion.bite;
    const { horde } = this.#world;

    this.#resting = cooldown;
    this.#thinking = 0;
    this.#errand = { kind: "settle" };
    body.bite(zombie.pos, BITE_SECONDS);
    this.#on.bit(zombie);

    if (!horde.hit(zombie, damage * walkerHealth, normalize(sub(zombie.pos, body.pos)), BITE_SHOVE) && ZOMBIES[zombie.kind].mass <= heaviest) {
      horde.stun(zombie, hold);
    }
  }

  /**
   * Walks toward what it's after: straight there with nothing in the way, else the way the horde
   * would come at the player.
   *
   * @param along The companion
   * @param owner Where the player is
   * @param seconds The frame time
   */
  #walk(along: TAlong, owner: TVec, seconds: number): void {
    const { companion, body } = along;
    const { level, horde, fixtures } = this.#world;
    const errand = this.#errand;
    const pace = paceOf(companion, errand.kind, distance(body.pos, owner)) * this.#world.grip(body.pos);
    const goal = errand.kind === "bite" || errand.kind === "fetch" ? errand.target.pos : owner;
    const straight = errand.kind !== "heel" || level.openBetween(body.pos, goal);
    const round = straight ? null : horde.wayToPlayer(body.pos);
    const heading = round && length(round) > 0 ? round : normalize(sub(goal, body.pos));
    const step = Math.min(pace * seconds, straight ? distance(body.pos, goal) : Infinity);
    const to = slideCircle(level.grid("player"), body.pos, add(body.pos, scale(heading, step)), companion.radius, [...level.playerBlockersNear(body.pos, LOOK_AROUND), ...fixtures()]);

    this.#stuck = pace > 0 && distance(body.pos, to) < step * GETTING_THERE ? this.#stuck + seconds : 0;
    body.step(to, pace === 0 ? "idle" : pace < RUNS_FROM ? "move" : "rush", seconds);

    if (this.#stuck > STUCK_AFTER) {
      this.#stuck = 0;
      this.#sulking = SULK_SECONDS;
      this.#thinking = 0;

      // Nothing leads it to its owner from here, so it turns up by them.
      if (errand.kind === "heel") {
        this.#rejoin(along, owner);
      }
    }
  }

  /**
   * Turns up beside the player, on ground it can stand on.
   *
   * @param along The companion
   * @param along.companion What it's like
   * @param along.body It, on the ground
   * @param owner Where the player is
   */
  #rejoin({ companion, body }: TAlong, owner: TVec): void {
    const { radius, heel } = companion;
    const { level, fixtures } = this.#world;

    body.appear(slideCircle(level.grid("player"), owner, offset(owner, Math.PI * 0.8, heel.near), radius, [...level.playerBlockersNear(owner, LOOK_AROUND), ...fixtures()]));
    this.#errand = { kind: "settle" };
    this.#thinking = THINK_EVERY;
  }
}
