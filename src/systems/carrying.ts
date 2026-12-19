import type { TNullable } from "@eoussama/core";
import type { Actor, Vector } from "excalibur";
import type { TPlacedPiece, TShownProp } from "../art/tiled-map";
import type { TDebris } from "../core/debris";
import type { TBlocker } from "../core/level";
import type { TOffer } from "../core/stations";
import type { TBox, TVec } from "../core/vec";
import type { Horde } from "./horde";
import type { Level } from "./level";

import { isDefined } from "@eoussama/core";
import { vec } from "excalibur";

import { depthAt } from "../art/depth";
import { setDownSpots } from "../core/carry";
import { launch, stepDebris } from "../core/debris";
import { isSolid } from "../core/grid";
import { boxesOverlap, boxMiddle, circleTouchesBox, distance, inBox, moveBox, normalize, sub } from "../core/vec";
import { SETTINGS } from "../settings";



/**
 * How far a carried prop's drawn bottom sinks below the top of the player's raised hands, so its
 * base sits in their grip rather than floating over them.
 */
const IN_HANDS = 4;

/**
 * How opaque a carried prop is drawn, so the player shows through it.
 */
const HELD_OPACITY = 0.55;

/**
 * How much of its speed a thrown thing keeps, turned back, when it strikes a wall.
 */
const WALL_BOUNCE = 0.25;

/**
 * Something the player can pick up: a small map prop, or an explosive barrel.
 */
interface TCarryable {
  readonly name: string;
  readonly body: Actor;
  readonly shadow: TNullable<Actor>;
  /** For a small prop, the prop as the map stands it; `null` for an explosive barrel */
  readonly prop: TNullable<TBlocker>;
  /** For an explosive barrel, its index in the level's list */
  readonly barrel: TNullable<number>;
  /** Where its base lies now, and its body as drawn, in world units */
  base: TBox;
  top: TBox;
  /** Where the map first stood it, for a fresh run */
  readonly home: { readonly base: TBox; readonly top: TBox };
  /** How far its actor and its shadow sit from the middle of its base */
  readonly bodyOffset: TVec;
  readonly shadowOffset: TNullable<TVec>;
}

/**
 * What carrying tells the scene, for blasts and sound.
 */
export interface TCarryListeners {
  /** A thrown explosive barrel blew up */
  readonly blast: (center: TVec) => void;
  /** A thrown or set-down thing came to rest on the ground */
  readonly land: (at: TVec) => void;
}

/**
 * Something the player can pick up, in reach.
 */
export interface TCarryInReach {
  readonly offer: TOffer;
  readonly distance: number;
  readonly view: Actor;
  readonly item: TCarryable;
}

/**
 * Picking up small props and explosive barrels, carrying them over the head, setting them down
 * in the nearest clear spot, and throwing them: a thrown prop knocks down the first zombie it hits,
 * and an explosive barrel blows up where it hits or lands.
 */
export class Carrying {
  readonly #level: Level;
  readonly #horde: Horde;
  readonly #items: readonly TCarryable[];
  readonly #on: TCarryListeners;
  #held: TNullable<TCarryable> = null;
  /** How high the carried thing is held, from the last frame, for where a throw starts */
  #lift = 0;
  #flying: TNullable<{ readonly item: TCarryable; readonly debris: TDebris; readonly hit: Set<unknown> }> = null;

  /**
   * Gathers what can be carried.
   *
   * @param level The level, which tracks where props and barrels stand
   * @param props The map's props as drawn, by map object
   * @param barrels The explosive barrels as drawn, by index
   * @param horde The horde thrown props hit
   * @param on Called when a thrown barrel blows up and when a thing lands
   */
  constructor(level: Level, props: ReadonlyMap<number, TShownProp>, barrels: readonly TPlacedPiece[], horde: Horde, on: TCarryListeners) {
    const { carry } = SETTINGS;
    const items: TCarryable[] = [];

    for (const prop of level.data.blockers) {
      const shown = props.get(prop.id);
      const name = (carry.props as Readonly<Record<string, string>>)[prop.prop];

      if (shown && isDefined(name)) {
        items.push(carryable(name, shown.body, shown.shadow, prop, null, prop.box, prop.body));
      }
    }

    barrels.forEach((piece, index) => {
      const base = level.barrelBase(index);

      if (base) {
        items.push(carryable(carry.barrel, piece.body, piece.shadow, null, index, base, { ...base, top: piece.top }));
      }
    });

    this.#level = level;
    this.#horde = horde;
    this.#items = items;
    this.#on = on;
  }

  /**
   * Every carryable thing's actor, which moves, so it can't be measured once like the map's props.
   *
   * @returns The actors
   */
  get bodies(): readonly Actor[] {
    return this.#items.map(item => item.body);
  }

  /**
   * Whether the player is carrying something.
   *
   * @returns Whether they are
   */
  get carrying(): boolean {
    return isDefined(this.#held);
  }

  /**
   * What the prompt offers while carrying: setting it down.
   *
   * @returns The offer, or `null` with nothing carried
   */
  get heldOffer(): TNullable<TOffer> {
    return this.#held ? { ...offer("setDown", `Set down ${this.#held.name}`), throws: true } : null;
  }

  /**
   * Finds the nearest thing the player can pick up, while their hands are free.
   *
   * @param feet Where the player stands
   * @param range How far they reach
   * @returns It, or `null`
   */
  nearest(feet: TVec, range: number): TNullable<TCarryInReach> {
    if (this.#held || this.#flying) {
      return null;
    }

    let best: TNullable<TCarryInReach> = null;

    for (const item of this.#items) {
      const gap = distance(feet, boxMiddle(item.base));
      const standing = isDefined(item.barrel) ? this.#level.state.barrels.has(item.barrel) : true;

      if (standing && gap <= range && (!best || gap < best.distance)) {
        best = { offer: offer("pickUp", `Pick up ${item.name}`), distance: gap, view: item.body, item };
      }
    }

    return best;
  }

  /**
   * Picks a thing up: it leaves the ground and rides over the player's head.
   *
   * @param item The thing
   */
  pickUp(item: TCarryable): void {
    if (item.prop) {
      this.#level.liftProp(item.prop.id);
    }
    else if (isDefined(item.barrel)) {
      this.#level.liftBarrel(item.barrel);
    }

    if (item.shadow) {
      item.shadow.graphics.isVisible = false;
    }

    item.body.graphics.opacity = HELD_OPACITY;
    this.#held = item;
  }

  /**
   * Sets the carried thing down in the nearest clear spot ahead of the player.
   *
   * @param feet Where the player stands
   * @param facing The way they face
   * @param others Other ground it mustn't land on, such as stands
   * @returns Whether there was room
   */
  setDown(feet: TVec, facing: TVec, others: readonly TBox[]): boolean {
    const item = this.#held;

    if (!item) {
      return false;
    }

    const spot = setDownSpots(feet, facing, SETTINGS.carry.setDown).find(at => this.#clear(item, at, feet, others));

    if (!spot) {
      return false;
    }

    this.#held = null;
    item.body.graphics.opacity = 1;
    this.#settle(item, spot);

    return true;
  }

  /**
   * Throws the carried thing the way the player aims.
   *
   * @param feet Where the player stands
   * @param aim The way they aim, a unit vector
   */
  throw(feet: TVec, aim: TVec): void {
    const { throwSpeed, throwLift } = SETTINGS.carry;

    this.#launch(feet, Math.atan2(aim.y, aim.x), throwSpeed, throwLift);
  }

  /**
   * Lets the carried thing fall where the player stands, such as when they die.
   *
   * @param feet Where the player stands
   */
  drop(feet: TVec): void {
    this.#launch(feet, 0, 0, 0);
  }

  /**
   * Holds the carried thing over the player, and flies a thrown one: it knocks down the first
   * zombie it hits, then lands.
   *
   * @param feet Where the player stands
   * @param hands The top of the player's raised hands, which the thing rests on
   * @param depth How far forward the player is drawn
   * @param seconds The frame time
   * @param others Other ground a landing thing mustn't settle on
   */
  update(feet: TVec, hands: TVec, depth: number, seconds: number, others: readonly TBox[]): void {
    const held = this.#held;

    if (held) {
      // Centered over the hands, its drawn bottom (its base's front edge) settled into them.
      this.#lift = feet.y + held.bodyOffset.y - hands.y - IN_HANDS;
      show(held, { x: hands.x, y: feet.y }, this.#lift);
      held.body.z = depth + 0.001;
    }

    const flying = this.#flying;

    if (!flying) {
      return;
    }

    const { item, debris } = flying;
    const from = { x: debris.x, y: debris.y };

    stepDebris(debris, seconds, SETTINGS.fx.debris);

    // Walls and bigger props stop it, and it drops back off them.
    if (this.#walled(debris, others)) {
      debris.x = from.x;
      debris.y = from.y;
      debris.vx *= -WALL_BOUNCE;
      debris.vy *= -WALL_BOUNCE;
    }

    show(item, debris, debris.height);

    // It strikes the first zombie standing in its path along the ground: seen from above, its
    // arc passes through whatever it crosses.
    const reach = (item.base.right - item.base.left) / 2;
    const struck = this.#horde.standingAt(debris, reach, zombie => flying.hit.has(zombie));

    if (struck) {
      flying.hit.add(struck);

      if (isDefined(item.barrel)) {
        this.#blast(item);

        return;
      }

      const way = normalize(sub(struck.pos, debris));

      this.#horde.hit(struck, SETTINGS.carry.damage, way, SETTINGS.carry.knockback);
      debris.vx *= -0.2;
      debris.vy *= -0.2;
    }

    if (debris.resting) {
      if (isDefined(item.barrel)) {
        this.#blast(item);

        return;
      }

      // Where it stops, or the nearest clear spot around; with none, back where it last stood.
      const near = { x: debris.x, y: debris.y };
      const spot = [near, ...setDownSpots(near, { x: 1, y: 0 }, SETTINGS.carry.setDown)].find(at => this.#clear(item, at, null, others)) ?? boxMiddle(item.base);

      this.#flying = null;
      this.#settle(item, spot);
    }
  }

  /**
   * Puts every thing back where the map stood it, for a fresh run.
   */
  reset(): void {
    this.#held = null;
    this.#flying = null;

    for (const item of this.#items) {
      item.body.graphics.opacity = 1;
      item.base = item.home.base;
      item.top = item.home.top;
      show(item, boxMiddle(item.base), 0);

      if (item.shadow) {
        item.shadow.graphics.isVisible = true;
      }
    }
  }

  /**
   * Sends the carried thing flying from over the player's head.
   *
   * @param feet Where the player stands
   * @param angle The way it flies
   * @param speed How fast it flies along the ground
   * @param lift How fast it rises
   */
  #launch(feet: TVec, angle: number, speed: number, lift: number): void {
    const item = this.#held;

    if (!item) {
      return;
    }

    this.#held = null;
    item.body.graphics.opacity = 1;
    this.#flying = { item, debris: launch(feet.x, feet.y, angle, speed, lift, 0, this.#lift), hit: new Set() };
  }

  /**
   * Blows a thrown explosive barrel up where it is, and puts it back where it last stood, hidden
   * until barrels stand again.
   *
   * @param item The barrel
   */
  #blast(item: TCarryable): void {
    const at = this.#flying?.debris ?? boxMiddle(item.base);

    this.#flying = null;

    if (isDefined(item.barrel)) {
      this.#level.dropBarrel(item.barrel);
    }

    show(item, boxMiddle(item.base), 0);

    if (item.shadow) {
      item.shadow.graphics.isVisible = true;
    }

    this.#on.blast({ x: at.x, y: at.y });
  }

  /**
   * Lays a thing on the ground with its base's middle at a spot, where it blocks again.
   *
   * @param item The thing
   * @param middle Where its base's middle goes
   */
  #settle(item: TCarryable, middle: TVec): void {
    const by = sub(middle, boxMiddle(item.base));

    item.base = moveBox(item.base, by);
    item.top = moveBox(item.top, by);
    show(item, middle, 0);

    if (item.shadow) {
      item.shadow.graphics.isVisible = true;
    }

    if (item.prop) {
      this.#level.setProp({ ...item.prop, box: item.base, body: item.top });
    }
    else if (isDefined(item.barrel)) {
      this.#level.setBarrel(item.barrel, { box: item.base, body: item.top });
    }

    this.#on.land(middle);
  }

  /**
   * Checks whether a point is inside a wall, a window, a closed door, a bigger prop's base or
   * other ground, which stop a thrown thing: it never leaves the ground the player can reach.
   *
   * @param point The point
   * @param others Other ground that stops it
   * @returns Whether it is
   */
  #walled(point: TVec, others: readonly TBox[]): boolean {
    const grid = this.#level.grid("player");

    return isSolid(grid, Math.floor(point.x / grid.tileSize), Math.floor(point.y / grid.tileSize)) || [...this.#level.data.bases, ...others].some(box => inBox(point, box));
  }

  /**
   * Checks whether a thing fits with its base's middle at a spot: no wall, window, prop or other
   * ground under it, for the player or for zombies, and clear of the player.
   *
   * @param item The thing
   * @param middle Where its base's middle would go
   * @param feet Where the player stands, or `null` to leave them out
   * @param others Other ground it mustn't land on
   * @returns Whether it fits
   */
  #clear(item: TCarryable, middle: TVec, feet: TNullable<TVec>, others: readonly TBox[]): boolean {
    const box = moveBox(item.base, sub(middle, boxMiddle(item.base)));
    const grids = [this.#level.grid("player"), this.#level.grid("zombie")];
    const { tileSize } = this.#level.data.grid;

    for (let y = Math.floor(box.top / tileSize); y <= Math.floor(box.bottom / tileSize); y++) {
      for (let x = Math.floor(box.left / tileSize); x <= Math.floor(box.right / tileSize); x++) {
        if (grids.some(grid => isSolid(grid, x, y))) {
          return false;
        }
      }
    }

    return ![...this.#level.blockers, ...others].some(other => boxesOverlap(box, other))
      && !(feet && circleTouchesBox(feet, SETTINGS.player.radius, box));
  }
}

/**
 * Builds a carryable thing, remembering where its actor and shadow sit from its base.
 *
 * @param name What the prompt calls it
 * @param body Its actor
 * @param shadow Its shadow, if it casts one
 * @param prop The prop it is, for a small prop
 * @param barrel Its index, for an explosive barrel
 * @param base Its base, in world units
 * @param top Its body as drawn, in world units
 * @returns The thing
 */
function carryable(name: string, body: Actor, shadow: TNullable<Actor>, prop: TNullable<TBlocker>, barrel: TNullable<number>, base: TBox, top: TBox): TCarryable {
  const middle = boxMiddle(base);

  return {
    name,
    body,
    shadow,
    prop,
    barrel,
    base,
    top,
    home: { base, top },
    bodyOffset: sub(body.pos, middle),
    shadowOffset: shadow ? sub(shadow.pos, middle) : null,
  };
}

/**
 * Draws a thing with its base's middle at a spot, raised off the ground by a height.
 *
 * @param item The thing
 * @param middle Where its base's middle is
 * @param height How high above the ground it is
 */
function show(item: TCarryable, middle: TVec, height: number): void {
  item.body.pos = vec(middle.x + item.bodyOffset.x, middle.y + item.bodyOffset.y) as Vector;
  // The offset is drawn at the actor's scale times the sprite's own.
  item.body.graphics.offset = vec(0, -height / (item.body.scale.y * (item.body.graphics.current?.scale.y ?? 1)));
  item.body.z = depthAt(middle.y + (item.base.bottom - item.base.top) / 2);

  if (item.shadow && item.shadowOffset) {
    item.shadow.pos = vec(middle.x + item.shadowOffset.x, middle.y + item.shadowOffset.y);
  }
}

/**
 * Builds an offer for carrying, which costs nothing.
 *
 * @param action What it does
 * @param label What the prompt says
 * @returns The offer
 */
function offer(action: "pickUp" | "setDown", label: string): TOffer {
  return { action, label, price: 0, scoreGate: 0, blocked: null };
}
