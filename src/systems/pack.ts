import type { TNullable } from "@eoussama/core";
import type { Scene } from "excalibur";
import type { Zombie } from "../actors/characters/zombie";
import type { Pickup } from "../actors/pickup";
import type { TCharacterSkin } from "../art/skin";
import type { TCompanionId } from "../content/companions";
import type { TVec } from "../core/vec";
import type { TAround, TCompanionListeners, TCompanionWorld, TOwner } from "./companion";
import type { TPetLook } from "./looks";

import { Follower } from "../actors/characters/follower";
import { COMPANIONS } from "../content/companions";
import { createHealth } from "../core/health";
import { distance, ZERO } from "../core/vec";
import { Companion } from "./companion";



/**
 * What a pack is made of: how many come along, how much more each takes than one by itself, and how much harder it bites.
 */
export interface TPackMakeup {
  readonly pugs: number;
  readonly health: number;
  readonly bite: number;
}

/**
 * What a pack needs from the rest of the game.
 */
export interface TPackWorld extends TCompanionWorld {
  /** How each of them is drawn */
  readonly skin: (id: TCompanionId) => TCharacterSkin;
  /** What whoever they're with makes of them by now */
  readonly makeup: () => TPackMakeup;
  /** Whether whoever runs the game tells how they fare, which is then not for this device to say */
  readonly told: () => boolean;
}

/**
 * What a pack tells the scene.
 */
export interface TPackListeners extends TCompanionListeners {
  /** One of them turned up, to join the pack or back after it fell */
  readonly came: (at: TVec) => void;
  /** Something hurt one of them, which every device sees for itself */
  readonly winced: (body: Follower) => void;
  /** One of them fell where the game is run, and whether that was the last one standing of how many */
  readonly fell: (at: TVec) => void;
  readonly down: (id: TCompanionId, count: number) => void;
}

/**
 * Those that come along with a player: one, or more with the perk for it. Each fetches and bites by itself, but for what
 * another is after already. What would hurt their owner hurts them too, and whoever fell is back as the next round starts.
 */
export class Pack {
  readonly #scene: Scene;
  readonly #world: TPackWorld;
  readonly #on: TPackListeners;
  /** The bodies made so far, by which companion they are and their place in the pack, kept from run to run */
  readonly #bodies = new Map<string, Follower>();
  /** Who's along on this run: which companion, and each of them, by their place in the pack */
  #along: TNullable<TCompanionId> = null;
  #members: readonly Companion[] = [];
  /** Whether whoever ran the game told of them last: one it didn't tell of fell, and was gone, before this device heard of any */
  #told = false;
  /** The round whoever they're with went away in, leaving them as they were */
  #left = 0;

  /**
   * Starts with no one along.
   *
   * @param scene The scene they're added to
   * @param world What they work with
   * @param on What to call as they help, and as things happen to them
   */
  constructor(scene: Scene, world: TPackWorld, on: TPackListeners) {
    this.#scene = scene;
    this.#world = world;
    this.#on = on;
  }

  /**
   * Those up and about on the ground, where things can get at them.
   *
   * @returns Their bodies
   */
  get afoot(): readonly Follower[] {
    return this.#members.filter(({ afoot }) => afoot).map(({ body }) => body);
  }

  /**
   * Those that fell, and aren't back yet.
   *
   * @returns Their bodies
   */
  get #fallen(): readonly Follower[] {
    return this.#members.filter(({ body: { fallen } }) => fallen).map(({ body }) => body);
  }

  /**
   * What they look like, for another device to show, but for those gone from where they fell.
   *
   * @returns Them
   */
  get seen(): readonly TPetLook[] {
    return this.#members.filter(({ body }) => !body.gone).map(({ seen }) => seen);
  }

  /**
   * Starts a run with one by the player, or with none.
   *
   * @param id The companion, whose art has loaded, or `null` for none
   * @param owner Where the player starts
   */
  join(id: TNullable<TCompanionId>, owner: TVec): void {
    this.#hide();
    this.#along = id;
    this.#members = [];
    this.#told = false;

    if (id) {
      this.#enlist(id, 1, owner);
    }
  }

  /**
   * Has them wait out of sight, as they are, while whoever they're with is away. Those that fell are gone at once.
   *
   * @param round The round it is
   */
  rest(round: number): void {
    this.#left = round;
    this.#fallen.forEach(body => body.vanish());
    this.#hide();
  }

  /**
   * Has them be back with whoever they're with, who was away. Those that fell are only back if it's another round by now.
   *
   * @param owner Where the player stands
   * @param round The round it is
   * @returns Whether any waited
   */
  resume(owner: TVec, round: number): boolean {
    if (round !== this.#left) {
      this.#fallen.forEach(body => body.recover());
    }

    this.#told &&= round === this.#left;
    this.settle(owner);

    return this.#members.length > 0;
  }

  /**
   * Takes everyone it ever brought out of the scene, once whoever they went with is gone for good.
   */
  leave(): void {
    for (const body of this.#bodies.values()) {
      this.#scene.remove(body);
    }

    this.#bodies.clear();
    this.#along = null;
    this.#members = [];
  }

  /**
   * Lets them all go about their errands for one frame.
   *
   * @param owner What the player is up to
   * @param walkerHealth A walker's health this round, which their bites are measured against
   * @param seconds The frame time
   */
  update(owner: TOwner, walkerHealth: number, seconds: number): void {
    if (!this.#along) {
      return;
    }

    const { pugs, health, bite } = this.#world.makeup();
    const { fetch, bite: { damage, guard } } = COMPANIONS[this.#along];

    for (const { body } of this.#enlist(this.#along, pugs, owner.pos)) {
      if (this.#told) {
        body.vanish();
      }
      else {
        this.#on.came(body.pos);
      }
    }

    this.#told = false;
    this.#toughen(this.#along, health);

    const fixtures = this.#world.fixtures();
    // What's around is looked at once for all of them, and only as one of them needs it.
    let zombies: TNullable<readonly Zombie[]> = null;
    let drops: TNullable<readonly Pickup[]> = null;

    for (const member of this.#members) {
      const others = this.#members.filter(other => other !== member && other.afoot);
      const taken = (thing: Pickup | Zombie): boolean => others.some(({ after }) => after === thing);
      const around: TAround = {
        zombies: () => (zombies ??= this.#world.horde.bodiesWithin(owner.pos, guard).filter(zombie => !zombie.leap)).filter(zombie => !taken(zombie)),
        drops: () => (drops ??= this.#world.pickups.waiting(owner.pos, owner.hurt).filter(({ pos }) => distance(pos, owner.pos) <= fetch && !this.#world.perilous(pos))).filter(drop => !taken(drop)),
        others: others.map(({ body }) => body.pos),
        fixtures,
        bite: damage * bite * walkerHealth,
      };

      member.update(owner, around, seconds);
    }
  }

  /**
   * Shows them as whoever runs the game last told of them. One it no longer tells of fell, and has gone since.
   *
   * @param looks What each of them looks like
   * @param riding Whether something carries them along here, which has them where it is
   * @param seconds The frame time
   */
  mimic(looks: readonly TPetLook[], riding: boolean, seconds: number): void {
    if (!this.#along) {
      return;
    }

    const { pugs, health } = this.#world.makeup();

    this.#told = true;
    // One that's gone already counts too, or it'd turn up again once this device is the one to run the game.
    this.#enlist(this.#along, Math.max(pugs, ...looks.map(({ slot }) => slot + 1)), looks[0]?.at ?? ZERO);
    this.#toughen(this.#along, health);

    for (const [slot, member] of this.#members.entries()) {
      const look = looks.find(told => told.slot === slot);

      if (!look) {
        member.body.vanish();
      }
      else if (riding) {
        member.body.told(look.health);
      }
      else {
        member.mimic(look, seconds);
      }
    }
  }

  /**
   * Has them turn up by the player, such as once they're back on the ground.
   *
   * @param owner Where the player stands
   */
  settle(owner: TVec): void {
    this.#members.filter(({ body }) => !body.fallen).forEach(member => member.settle(owner));
  }

  /**
   * Sits them by the player on what they ride, such as a boat's deck.
   *
   * @param at Where the first of them sits
   * @param depth How deep it's drawn there, or `null` for as deep as where it is
   * @param seconds The frame time
   */
  ride(at: TVec, depth: TNullable<number>, seconds: number): void {
    this.#members.forEach(member => member.ride(at, depth, seconds));
  }

  /**
   * Has whoever fell be back by the player's side, as a round starts.
   *
   * @param owner Where the player stands
   */
  muster(owner: TVec): void {
    this.#told = false;

    for (const member of this.#members.filter(({ body }) => body.fallen)) {
      member.body.recover();
      member.settle(owner);
      this.#on.came(member.body.pos);
    }
  }

  /**
   * Has none of them live through the car they were in blowing up, which throws them out of it.
   *
   * @param owner Where the player was thrown
   */
  perish(owner: TVec): void {
    for (const member of this.#members.filter(({ body }) => !body.fallen)) {
      member.settle(owner);
      member.body.hurt(member.body.health.max);
    }
  }

  /**
   * Has none of them seen, on anything or off it.
   */
  #hide(): void {
    for (const { body } of this.#members) {
      body.graphics.isVisible = false;
      body.mounted = null;
    }
  }

  /**
   * Has as many of them along as there should be.
   *
   * @param id Which companion
   * @param count How many
   * @param owner Where the player stands
   * @returns Those who only just joined
   */
  #enlist(id: TCompanionId, count: number, owner: TVec): readonly Companion[] {
    const { length: before } = this.#members;

    if (count <= before) {
      return [];
    }

    const joined = Array.from({ length: count - before }, (_, index) => this.#recruit(id, before + index, owner));

    this.#members = [...this.#members, ...joined];

    return joined;
  }

  /**
   * Has one more of them turn up by the player.
   *
   * @param id Which companion
   * @param slot Its place in the pack, from 0
   * @param owner Where the player stands
   * @returns It
   */
  #recruit(id: TCompanionId, slot: number, owner: TVec): Companion {
    const companion = COMPANIONS[id];
    const key = `${id}:${slot}`;
    const body = this.#bodies.get(key) ?? new Follower(this.#world.skin(id), companion.radius, createHealth(companion.health, companion.regen), {
      hurt: hurt => this.#wince(hurt),
      fell: fallen => this.#fall(fallen),
      told: this.#world.told,
    });

    if (!this.#bodies.has(key)) {
      this.#bodies.set(key, body);
      this.#scene.add(body);
    }

    const member = new Companion(companion, slot, body, this.#world, this.#on);

    body.recover();
    member.settle(owner);

    return member;
  }

  /**
   * Has each of them take as much as whoever they're with makes of them.
   *
   * @param id Which companion
   * @param factor How much more than one by itself
   */
  #toughen(id: TCompanionId, factor: number): void {
    this.#members.forEach(({ body }) => body.toughen(COMPANIONS[id].health * factor));
  }

  /**
   * Something hurt one of them.
   *
   * @param body It
   */
  #wince(body: Follower): void {
    this.#on.winced(body);
    this.#members.find(member => member.body === body)?.shy();
  }

  /**
   * One of them fell.
   *
   * @param body It
   */
  #fall(body: Follower): void {
    if (this.#world.told()) {
      return;
    }

    this.#on.fell(body.pos);

    if (this.#along && this.#members.every(({ body: { fallen } }) => fallen)) {
      this.#on.down(this.#along, this.#members.length);
    }
  }
}
