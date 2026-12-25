import type { TNullable } from "@eoussama/core";
import type { Scene } from "excalibur";
import type { TBlast } from "../content/weapons";
import type { TLedgerKey, TLedgerSection } from "../core/ledger";
import type { Turn } from "../core/turn";
import type { TVec } from "../core/vec";
import type { Horde } from "./horde";
import type { Level } from "./level";
import type { Rivals } from "./rivals";

import { Actor, vec } from "excalibur";

import { depthAt } from "../art/depth";
import { explosiveShadow, explosiveSprite, paintExplosives } from "../art/explosives";
import { GRENADE_THROW, MINE_SENSOR } from "../content/explosives";
import { ledgerSection } from "../core/ledger";
import { shellHeight, traceShot } from "../core/shot";
import { between, distance } from "../core/vec";



/**
 * What's waiting to go off: a launcher's shell bursting where it lands, a grenade lying on its
 * fuse, or a sensor bomb waiting for a zombie to step near; or what a zombie throws, a glob of
 * acid or a chunk of rubble, bursting where it lands too.
 */
export type TChargeKind = "shell" | "grenade" | "mine" | "acid" | "rock";

/**
 * What can be lobbed: everything but a sensor bomb, which is planted.
 */
export type TLobbed = Exclude<TChargeKind, "mine">;

/**
 * An explosive in the town, in the air or on the ground.
 */
interface TCharge {
  readonly kind: TChargeKind;
  /** The seat of whoever threw, fired or planted it, whose blast it is */
  readonly owner: number;
  /** What tells a sensor bomb from the others planted this run */
  readonly key: number;
  /** Whether whoever threw it sees it on their own device without being told */
  readonly foretold: boolean;
  readonly body: Actor;
  readonly shadow: Actor;
  readonly blast: TBlast;
  /** The big prop whoever threw it rides, such as a car, which doesn't stop it, or `null` */
  readonly ridden: TNullable<number>;
  /** Where it flies from and lands, how many seconds that takes, and how high it arcs */
  readonly from: TVec;
  to: TVec;
  /** How far over the ground it starts, such as in a raised hand, coming down as it flies */
  readonly raised: number;
  readonly flight: number;
  readonly peak: number;
  elapsed: number;
  /** Seconds left: a grenade's fuse once it lands, or until a sensor bomb arms */
  fuse: number;
  /** Whether a sensor bomb is armed */
  armed: boolean;
  /** Whether another blast set it off, so it goes when its fuse runs out, whatever it is */
  chained: boolean;
}

/**
 * What's true of a sensor bomb, which everyone who plays along must agree on.
 */
type TMineState = Pick<TCharge, "armed" | "chained" | "owner" | "blast"> & { readonly at: TVec };

/**
 * What explosives tell the scene, for blasts and sound.
 */
export interface TExplosivesListeners {
  /** What a zombie threw is in the air: whether it's acid, where it is, and the frame time */
  readonly flying: (acid: boolean, at: TVec, seconds: number) => void;
  /** Something was lobbed: what, from where, to where, how many seconds it flies, how high, and where whoever threw it stands */
  readonly lobbed: (kind: TLobbed, from: TVec, to: TVec, seconds: number, peak: number, feet: TVec) => void;
  /** Something blew up or splashed down: where, its burst, and what it was */
  readonly burst: (at: TVec, blast: TBlast, kind: TChargeKind) => void;
  /** A grenade or sensor bomb came to rest on the ground */
  readonly landed: (at: TVec) => void;
  /** A sensor bomb armed */
  readonly armed: (at: TVec) => void;
}

/**
 * How far apart shots are checked against walls in flight, in world units.
 */
const MAX_STEP = 6;

/**
 * How high an arc must go to clear every wall and car on its way: a mortar's shell does, and one
 * called down from the sky, while nothing thrown or fired from the hip comes near it.
 */
const CLEARS_WALLS = 100;

/**
 * Seconds a charge waits when another blast sets it off, so a chain ripples rather than all at once.
 */
const CHAIN_DELAY = 0.12;

/**
 * How fast a sensor bomb's light blinks, armed, in blinks a second.
 */
const BLINK_RATE = 2.5;

/**
 * Launcher shells, grenades and sensor bombs: lobbed in an arc to where they're aimed and stopped
 * by walls on the way unless they fly high over them, then bursting at once, after their fuse, or when a zombie steps near.
 */
export class Explosives {
  /** The players whose steps set off a sensor bomb besides the horde's, in a match against each other */
  rivals: TNullable<Rivals> = null;
  readonly #scene: Scene;
  readonly #level: Level;
  readonly #turn: Turn;
  readonly #rides: () => TNullable<number>;
  readonly #on: TExplosivesListeners;
  #charges: TCharge[] = [];

  /**
   * How many sensor bombs were planted so far.
   */
  #count = 0;
  #clock = 0;

  /**
   * Starts with nothing waiting to go off.
   *
   * @param scene The scene explosives are drawn in
   * @param level The level, whose walls stop them in flight
   * @param turn Whose turn it is
   * @param rides Gets the big prop whoever's turn it is rides, such as a car, which what they throw flies past
   * @param on What to call as they land, arm and blow up, in the turn of whoever they're from
   */
  constructor(scene: Scene, level: Level, turn: Turn, rides: () => TNullable<number>, on: TExplosivesListeners) {
    this.#scene = scene;
    this.#level = level;
    this.#turn = turn;
    this.#rides = rides;
    this.#on = on;
    paintExplosives();
  }

  /**
   * Lobs a shell or a grenade toward a point.
   *
   * @param kind A grenade, which lies on its fuse first, or what bursts where it lands: a shell, a
   * glob of acid or a chunk of rubble
   * @param from Where it's thrown from, as drawn
   * @param to Where it lands, if nothing stops it
   * @param seconds How long it flies
   * @param peak How high it arcs
   * @param blast Its burst
   * @param feet Where whoever throws it stands: right up against a car or a wall, their hands are
   * drawn over it, so it flies from the ground under them instead of from inside it
   */
  lob(kind: TLobbed, from: TVec, to: TVec, seconds: number, peak: number, blast: TBlast, feet: TVec = from): void {
    const raised = this.#level.solidToShots(from, this.#rides()) ? Math.max(0, feet.y - from.y) : 0;

    this.#add({ kind, blast, from: { x: from.x, y: from.y + raised }, to, raised, flight: seconds, peak, elapsed: 0, fuse: kind === "grenade" ? GRENADE_THROW.fuse : 0, armed: false, chained: false });
    this.#on.lobbed(kind, from, to, seconds, peak, feet);
  }

  /**
   * Every sensor bomb planted.
   */
  readonly ledger: TLedgerSection = ledgerSection<TMineState, number>({
    list: () => this.#charges.filter(({ kind }) => kind === "mine").map(({ key, armed, chained, owner, blast, to, fuse }) => [key, { armed, chained, owner, blast, at: { x: to.x, y: to.y } }, fuse]),
    put: (key, { at, blast, owner, armed, chained }, fuse) => {
      const mine = this.#mine(key) ?? this.#turn.as(owner, () => this.#lay(Number(key), at, blast));

      Object.assign(mine, { armed, chained, fuse });

      return true;
    },
    drop: (key) => {
      const mine = this.#mine(key);

      this.#charges = this.#charges.filter(charge => charge !== mine);
      mine?.body.kill();
      mine?.shadow.kill();
    },
  });

  /**
   * Finds a sensor bomb.
   *
   * @param key What tells it from the others
   * @returns The bomb, if it's still there
   */
  #mine(key: TLedgerKey): TCharge | undefined {
    return this.#charges.find(charge => charge.kind === "mine" && charge.key === key);
  }

  /**
   * Plants a sensor bomb, which arms after a moment.
   *
   * @param at Where it lies
   * @param blast Its burst
   */
  plant(at: TVec, blast: TBlast): void {
    this.#lay(this.#count, at, blast);
  }

  /**
   * Plants a sensor bomb under what tells it from the others.
   *
   * @param key What does
   * @param at Where it lies
   * @param blast Its burst
   * @returns The bomb
   */
  #lay(key: number, at: TVec, blast: TBlast): TCharge {
    const mine = this.#add({ kind: "mine", blast, from: at, to: at, raised: 0, flight: 0, peak: 0, elapsed: 0, fuse: MINE_SENSOR.arm, armed: false, chained: false }, key);

    this.#count = Math.max(this.#count, key + 1);
    this.#on.landed(at);

    return mine;
  }

  /**
   * Sets off everything on the ground a blast reaches, a beat after it, so chains ripple out.
   *
   * @param center Where the blast is
   * @param radius How far it reaches
   */
  setOff(center: TVec, radius: number): void {
    for (const charge of this.#charges) {
      const landed = charge.elapsed >= charge.flight;

      if (landed && !charge.chained && distance(charge.to, center) <= radius) {
        charge.chained = true;
        charge.fuse = CHAIN_DELAY;
      }
    }
  }

  /**
   * Flies, counts down and senses for a frame.
   *
   * @param horde The horde sensor bombs feel for
   * @param seconds The frame time
   */
  update(horde: Horde, seconds: number): void {
    this.#clock += seconds;
    this.#charges = this.#charges.filter(charge => this.#turn.as(charge.owner, () => this.#turn.foretell(() => this.#step(charge, horde, seconds), charge.foretold)));
  }

  /**
   * Clears every explosive, for a fresh run.
   */
  reset(): void {
    for (const charge of this.#charges) {
      charge.body.kill();
      charge.shadow.kill();
    }

    this.#charges = [];
  }

  /**
   * Starts a charge, drawn where it begins.
   *
   * @param charge The charge
   * @param key What tells it from the others, for a sensor bomb
   * @returns The charge
   */
  #add(charge: Omit<TCharge, "owner" | "key" | "foretold" | "ridden" | "body" | "shadow">, key = 0): TCharge {
    const body = new Actor({ pos: vec(charge.from.x, charge.from.y) });
    const shadow = new Actor({ pos: vec(charge.from.x, charge.from.y), z: -0.4 });

    body.graphics.use(explosiveSprite(charge.kind));
    shadow.graphics.use(explosiveShadow());
    this.#scene.add(shadow);
    this.#scene.add(body);

    const added = { ...charge, owner: this.#turn.seat, key, foretold: this.#turn.foretold, ridden: this.#rides(), body, shadow };

    this.#charges.push(added);
    this.#show(added);

    return added;
  }

  /**
   * Moves a charge on for a frame.
   *
   * @param charge The charge
   * @param horde The horde a sensor bomb feels for
   * @param seconds The frame time
   * @returns Whether it's still there
   */
  #step(charge: TCharge, horde: Horde, seconds: number): boolean {
    if (charge.elapsed < charge.flight) {
      this.#fly(charge, seconds);

      return true;
    }

    charge.fuse -= seconds;

    // When a sensor bomb goes off is for whoever runs the game to say.
    const senses = charge.kind !== "mine" || !this.#turn.follows;

    if (charge.chained && senses) {
      return charge.fuse > 0 || this.#burst(charge);
    }

    if (charge.kind === "mine") {
      if (!charge.armed && charge.fuse <= 0) {
        charge.armed = true;
        this.#on.armed(charge.to);
      }

      const lit = charge.armed && Math.floor(this.#clock * BLINK_RATE * 2) % 2 === 0;

      charge.body.graphics.use(explosiveSprite(lit ? "mineLit" : "mine"));

      if (senses && charge.armed && (horde.bodiesWithin(charge.to, MINE_SENSOR.trigger).length > 0 || this.rivals?.bodiesWithin(charge.to, MINE_SENSOR.trigger).length)) {
        return this.#burst(charge);
      }

      return true;
    }

    return charge.fuse > 0 || this.#burst(charge);
  }

  /**
   * Flies a lobbed charge on along its arc, stopped where a wall is in the way of one that flies low.
   *
   * @param charge The charge
   * @param seconds The frame time
   */
  #fly(charge: TCharge, seconds: number): void {
    const before = this.#ground(charge);

    charge.elapsed = Math.min(charge.flight, charge.elapsed + seconds);

    const after = this.#ground(charge);
    const span = distance(before, after);

    if (span > 0 && charge.peak < CLEARS_WALLS) {
      const way = { x: (after.x - before.x) / span, y: (after.y - before.y) / span };
      const path = traceShot(null, before, way, span, MAX_STEP, () => null, position => this.#level.solidToShots(position, charge.ridden));

      // It strikes the wall and drops just short of it.
      if (path.blocked) {
        charge.to = { x: path.position.x - way.x * MAX_STEP, y: path.position.y - way.y * MAX_STEP };
        charge.elapsed = charge.flight;
      }
    }

    this.#show(charge);

    if (charge.kind === "acid" || charge.kind === "rock") {
      this.#on.flying(charge.kind === "acid", { x: charge.body.pos.x, y: charge.body.pos.y }, seconds);
    }

    if (charge.elapsed >= charge.flight && charge.kind === "grenade") {
      this.#on.landed(charge.to);
    }
  }

  /**
   * Where a charge is over the ground along its flight.
   *
   * @param charge The charge
   * @returns The point on the ground under it
   */
  #ground(charge: TCharge): TVec {
    const progress = charge.flight > 0 ? charge.elapsed / charge.flight : 1;

    return between(charge.from, charge.to, progress);
  }

  /**
   * Draws a charge over the ground at its height, with its shadow under it.
   *
   * @param charge The charge
   */
  #show(charge: TCharge): void {
    const ground = this.#ground(charge);
    const progress = charge.flight > 0 ? charge.elapsed / charge.flight : 1;
    const height = shellHeight(progress, charge.peak) + charge.raised * (1 - progress);

    charge.body.pos = vec(ground.x, ground.y - height);
    charge.body.z = depthAt(ground.y) + 0.002;
    charge.shadow.pos = vec(ground.x, ground.y + 2);
    charge.shadow.graphics.opacity = Math.max(0.3, 1 - height / 60);
  }

  /**
   * Blows a charge up where it lies, and takes it away.
   *
   * @param charge The charge
   * @returns `false`, as it's gone
   */
  #burst(charge: TCharge): false {
    charge.body.kill();
    charge.shadow.kill();

    // What someone else threw does its harm on the device that runs the game, which tells everyone.
    if (!this.#turn.follows || charge.foretold) {
      this.#on.burst(this.#ground(charge), charge.blast, charge.kind);
    }

    return false;
  }
}
