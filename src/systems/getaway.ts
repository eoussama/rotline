import type { TNullable } from "@eoussama/core";
import type { Scene } from "excalibur";
import type { TPartId } from "../content/getaway";
import type { TGetawayState, TRider } from "../core/getaway";
import type { TLedgerSection } from "../core/ledger";
import type { TOffer } from "../core/stations";
import type { Turn } from "../core/turn";
import type { TVec } from "../core/vec";
import type { THarbor } from "../world/harbor";

import { invariant, isDefined } from "@eoussama/core";
import { Actor, vec } from "excalibur";

import { drawPart, partFoot } from "../art/boat-parts";
import { depthAt } from "../art/depth";
import { artScale, propLook } from "../art/map-art";
import { Afloat } from "../art/water";
import { GETAWAY, PARTS } from "../content/getaway";
import { fitPart, getOff, getOn, lastStand, MOORED, riderOf, sailedBy, startEngine, stepGetaway } from "../core/getaway";
import { ledgerSection } from "../core/ledger";
import { propFrame } from "../core/props";
import { add, closestInBox, distance, nearestTo, scale } from "../core/vec";
import { t } from "../core/words";
import { SETTINGS } from "../settings";
import { hullOf } from "../world/harbor";
import { WAYS } from "../world/lattice";



/**
 * The boat, as baked, pointing right.
 */
const BOAT = "trawler";

/**
 * Places on the boat from the middle of its hull on the water, in tiles, as it points right: where its engine
 * smokes from and churns up the water.
 */
const ABOARD = { funnel: { x: 0.9, y: -1.85 }, stern: { x: -2.6, y: 0.35 } } as const;

/**
 * Where on the boat each player stands, and who came with them, beside them: the first on the bow, then
 * across the deck behind the cabin.
 */
const DECK = [
  { stand: { x: 1.7, y: -0.42 }, beside: { x: 2.2, y: -0.34 } },
  { stand: { x: -0.75, y: -0.42 }, beside: { x: -0.3, y: -0.34 } },
  { stand: { x: -1.6, y: -0.42 }, beside: { x: -1.2, y: -0.34 } },
  { stand: { x: -2.4, y: -0.42 }, beside: { x: -2, y: -0.34 } },
] as const;

/**
 * How the player gets on board: seconds the hop takes, and how high it goes, in world units.
 */
const HOP = { seconds: 0.45, peak: 16 } as const;

/**
 * How much farther back than the player the boat is drawn with them on it.
 */
const UNDERFOOT = 0.0005;

/**
 * Seconds between puffs from its engine, and between the wash it leaves behind.
 */
const PUFFS = { warming: 0.55, warm: 0.3, wash: 0.12 } as const;

/**
 * How deep the boat's shadow on the water is drawn: behind everything that stands.
 */
const SHADOW_DEPTH = -0.75;

/**
 * A part of the boat's: where it lies, and whether it's lying there, in someone's hands or fitted.
 */
interface TPart {
  readonly part: TPartId;
  at: TVec;
  where: "lying" | "held" | "fitted";
  /** The seat of whoever holds it, or held it last */
  holder: number;
  readonly view: Actor;
}

/**
 * What's true of a part and of the boat, which everyone who plays along must agree on.
 */
type TPartState = Pick<TPart, "where" | "holder" | "at">;
type TBoatState = Pick<TGetawayState, "phase" | "fitted" | "minded"> & { readonly riders: readonly Omit<TRider, "on">[] };
type TBoatWhen = Pick<TGetawayState, "warmth" | "sailed" | "waited"> & { readonly on: readonly number[] };

/**
 * What the player can do about getting away where they stand.
 */
export interface TGetawayInReach {
  readonly offer: TOffer;
  readonly distance: number;
  readonly view: TNullable<Actor>;
  readonly target: { readonly kind: "part"; readonly part: TPartId } | { readonly kind: "engine" } | { readonly kind: "board" } | { readonly kind: "ashore" };
}

/**
 * Somewhere to go next, for the HUD to point at: a part still out there, or the boat.
 */
export interface TWaypoint {
  readonly id: TPartId | "boat";
  readonly at: TVec;
}

/**
 * What getting away tells the scene, for sound and effects.
 */
export interface TGetawayListeners {
  /** The engine smokes */
  readonly puff: (at: TVec) => void;
  /** The boat leaves a wash behind */
  readonly wash: (at: TVec) => void;
  /** Something big is on its way */
  readonly boss: () => void;
  /** The engine is warm */
  readonly warm: () => void;
  /** The boat waited long enough, and cast off */
  readonly off: () => void;
}

/**
 * Finds someone's place on the boat.
 *
 * @param rider Who, or `null` for the first
 * @returns Where they stand, and who came with them beside them
 */
function placeOf(rider: TNullable<TRider>): (typeof DECK)[number] {
  return DECK[rider?.place ?? 0] ?? DECK[0];
}

/**
 * The way out of town by boat: the boat at its pier, the parts it needs, which the player finds and
 * carries there one at a time, its engine, and the boat leaving with them on it.
 */
export class Getaway {
  readonly #scene: Scene;
  readonly #harbor: THarbor;
  readonly #turn: Turn;
  readonly #on: TGetawayListeners;
  readonly #boat = new Actor({ anchor: vec(0, 1) });
  readonly #shadow = new Actor({ anchor: vec(0, 0), z: SHADOW_DEPTH });
  /** Where the boat's picture and its shadow go at its berth */
  readonly #berth: { readonly image: TVec; readonly shadow: TNullable<TVec>; readonly foot: number };
  readonly #parts: readonly TPart[];
  #state: TGetawayState = MOORED;
  #puff = 0;
  #wash = 0;

  /**
   * Moors the boat, and leaves its parts around town.
   *
   * @param scene The scene they're drawn in
   * @param harbor Where they go
   * @param turn Whose turn it is
   * @param on What to call as the boat gets going
   */
  constructor(scene: Scene, harbor: THarbor, turn: Turn, on: TGetawayListeners) {
    const { spec, sprite, shadow } = propLook(BOAT);
    const middle = this.#world(harbor.boat);
    const frame = propFrame(spec, middle, SETTINGS.tileSize);
    const scale = artScale(SETTINGS.tileSize);

    invariant(frame, "The boat has no hull to float on");
    this.#scene = scene;
    this.#harbor = harbor;
    this.#turn = turn;
    this.#on = on;
    this.#berth = { image: frame.image, shadow: frame.shadow, foot: frame.base.bottom };
    this.#boat.scale = vec(scale, scale);
    this.#boat.graphics.use(new Afloat(sprite, 0));
    this.#boat.graphics.flipHorizontal = harbor.heading < 0;
    this.#shadow.scale = vec(scale, scale);

    if (shadow && frame.shadow) {
      this.#shadow.graphics.use(shadow);
    }

    scene.add(this.#boat);
    scene.add(this.#shadow);

    this.#parts = harbor.parts.map(({ part, tile }) => {
      const view = new Actor();

      scene.add(view);

      return { part, at: this.#world({ x: tile.x + 0.5, y: tile.y + 0.5 }), where: "lying", holder: 0, view };
    });
    this.#parts.forEach(part => this.#lay(part));
    this.#float(0);
  }

  /**
   * The boat's state, and where each of its parts is and who has it.
   */
  readonly ledger: TLedgerSection = ledgerSection<TPartState | TBoatState, TNullable<TBoatWhen>>({
    list: () => {
      const { phase, fitted, minded, riders, warmth, sailed, waited } = this.#state;

      return [
        [BOAT, { phase, fitted, minded, riders: riders.map(({ seat, from, place }) => ({ seat, from, place })) }, { warmth, sailed, waited, on: riders.map(({ on }) => on) }],
        ...this.#parts.map(({ part, where, holder, at }) => [part, { where, holder, at }] as const),
      ];
    },
    put: (key, state, when) => {
      const part = this.#parts.find(other => other.part === key);

      if ("phase" in state) {
        const { riders, ...rest } = state;
        const { on = [], ...times } = when ?? {};

        this.#state = { ...this.#state, ...rest, ...times, riders: riders.map((rider, index) => ({ ...rider, on: on[index] ?? 0 })) };
      }
      else if (part) {
        Object.assign(part, state);
        part.view.graphics.isVisible = part.where !== "fitted";

        if (part.where === "held") {
          drawPart(part.view, part.part, true);
        }
        else {
          this.#lay(part);
        }
      }

      return true;
    },
  });

  /**
   * How getting away stands.
   *
   * @returns How
   */
  get state(): TGetawayState {
    return this.#state;
  }

  /**
   * Whether the boat is off, with whoever got on it.
   *
   * @returns Whether it is
   */
  get sailing(): boolean {
    return this.#state.phase === "sailing" || this.#state.phase === "gone";
  }

  /**
   * Whether the dead come on without a break, as the engine warms up.
   *
   * @returns Whether they do
   */
  get lastStand(): boolean {
    return lastStand(this.#state);
  }

  /**
   * The part in the player's hands.
   *
   * @returns The part, or `null`
   */
  get held(): TNullable<TPartId> {
    return this.#held?.part ?? null;
  }

  /**
   * Checks whether someone is on board.
   *
   * @param seat Their seat, the player's by default
   * @returns Whether they are
   */
  carries(seat = this.#turn.seat): boolean {
    return isDefined(riderOf(this.#state, seat));
  }

  /**
   * Where someone on board got on from.
   *
   * @param seat Their seat
   * @returns The spot on the pier, or `null` if they aren't on board
   */
  pierOf(seat: number): TNullable<TVec> {
    return riderOf(this.#state, seat)?.from ?? null;
  }

  /**
   * Where someone on board is: hopping over from the pier, then in their place on deck.
   *
   * @param rider Who, the player by default
   * @returns The spot
   */
  deck(rider: TNullable<TRider> = riderOf(this.#state, this.#turn.seat)): TVec {
    const deck = this.#onBoat(placeOf(rider).stand);
    const { from, on } = rider ?? { from: deck, on: HOP.seconds };
    const share = Math.min(1, on / HOP.seconds);

    return {
      x: from.x + (deck.x - from.x) * share,
      y: from.y + (deck.y - from.y) * share - Math.sin(share * Math.PI) * HOP.peak,
    };
  }

  /**
   * Where the companion of someone on board sits.
   *
   * @param rider Who, the player by default
   * @returns The spot, by theirs
   */
  beside(rider: TNullable<TRider> = riderOf(this.#state, this.#turn.seat)): TVec {
    return this.#onBoat(placeOf(rider).beside);
  }

  /**
   * Where the boat is, for how loud its engine sounds.
   *
   * @returns The middle of its hull
   */
  get at(): TVec {
    return this.#onBoat({ x: 0, y: 0 });
  }

  /**
   * Where its engine's smoke comes out.
   *
   * @returns The top of its funnel
   */
  get funnel(): TVec {
    return this.#onBoat(ABOARD.funnel);
  }

  /**
   * Where to go next: with a part in hand, or none left to find, the boat; otherwise the parts still out
   * there. A boat being boarded or fitted out from right beside it needs no pointing at.
   *
   * @param feet Where the player stands
   * @returns The places, none once the player is on their way
   */
  waypoints(feet: TVec): readonly TWaypoint[] {
    if (this.sailing) {
      return [];
    }

    const lying = this.#parts.filter(part => part.where === "lying");

    if (!this.#held && lying.length > 0) {
      return lying.map(({ part, at }) => ({ id: part, at }));
    }

    return this.#atBoat(feet) && this.#state.phase !== "warming" ? [] : [{ id: "boat", at: this.funnel }];
  }

  /**
   * What the prompt offers with a part in the player's hands: fitting it by the boat, or else setting it
   * down.
   *
   * @param feet Where the player stands
   * @returns The offer, or `null` with nothing held
   */
  heldOffer(feet: TVec): TNullable<TOffer> {
    const { held } = this;

    return held ? offerOf(this.#atBoat(feet) ? t("Fit the {part}", { part: PARTS[held].name }) : t("Set down the {part}", { part: PARTS[held].name })) : null;
  }

  /**
   * Checks whether the player is right by the boat while it still misses parts.
   *
   * @param feet Where the player stands
   * @returns Whether they are
   */
  wants(feet: TVec): boolean {
    return this.#state.phase === "parts" && this.#atBoat(feet);
  }

  /**
   * Finds what the player can do where they stand with their hands free: pick a part up, start the
   * engine, or get on board.
   *
   * @param feet Where the player stands
   * @returns It, or `null`
   */
  nearest(feet: TVec): TNullable<TGetawayInReach> {
    const { phase } = this.#state;

    if (this.carries()) {
      return this.sailing ? null : { offer: offerOf(t("Step off the boat")), distance: 0, view: null, target: { kind: "ashore" } };
    }

    if ((phase === "ready" || phase === "boarding") && this.#atBoat(feet)) {
      const target = { kind: phase === "ready" ? "engine" : "board" } as const;

      return { offer: offerOf(phase === "ready" ? t("Start the engine") : t("Get on board")), distance: 0, view: this.#boat, target };
    }

    const found = nearestTo(this.#parts.filter(({ where }) => where === "lying"), ({ at }) => at, feet, GETAWAY.reach);

    if (!found) {
      return null;
    }

    const { part, view } = found.item;

    return { offer: offerOf(t("Pick up the {part}", { part: PARTS[part].name })), distance: found.distance, view, target: { kind: "part", part } };
  }

  /**
   * Takes a part up over the player's head.
   *
   * @param part The part
   */
  pickUp(part: TPartId): void {
    const found = this.#parts.find(other => other.part === part && other.where === "lying");

    if (found && !this.#held) {
      found.where = "held";
      found.holder = this.#turn.seat;
      drawPart(found.view, part, true);
    }
  }

  /**
   * Fits the part held by the boat, or sets it down at the player's feet anywhere else.
   *
   * @param feet Where the player stands
   * @returns What came of it, and where, or `null` with nothing held
   */
  put(feet: TVec): TNullable<{ readonly did: "fitted" | "down"; readonly at: TVec; readonly part: TPartId }> {
    const held = this.#held;

    if (!held) {
      return null;
    }

    if (this.#atBoat(feet)) {
      held.where = "fitted";
      held.view.graphics.isVisible = false;
      this.#state = fitPart(this.#state, held.part);

      return { did: "fitted", at: this.at, part: held.part };
    }

    this.drop(feet);

    return { did: "down", at: held.at, part: held.part };
  }

  /**
   * Lets go of the part held, at the player's feet, such as to shoot or when they die. It's always
   * somewhere they could stand, so it never gets lost.
   *
   * @param feet Where the player stands
   */
  drop(feet: TVec): void {
    const held = this.#held;

    if (held) {
      held.at = { x: feet.x, y: feet.y };
      held.where = "lying";
      this.#lay(held);
    }
  }

  /**
   * Starts the engine, once every part is fitted.
   */
  start(): void {
    this.#state = startEngine(this.#state);
  }

  /**
   * Gets the player on board, once the engine is warm. The boat casts off with the last who can still make it.
   *
   * @param feet Where the player stands, by the boat
   * @param ashore How many others could still get on
   */
  board(feet: TVec, ashore: number): void {
    this.#state = getOn(this.#state, this.#turn.seat, { x: feet.x, y: feet.y }, ashore);
  }

  /**
   * Gets the player off again, while the boat waits.
   *
   * @returns Where they step off to, or `null` if they aren't on it, or it's off
   */
  stepOff(): TNullable<TVec> {
    const rider = riderOf(this.#state, this.#turn.seat);
    const was = this.#state;

    this.#state = getOff(was, this.#turn.seat);

    return rider && this.#state !== was ? rider.from : null;
  }

  /**
   * Holds the part up over the player's head.
   *
   * @param hands The top of the player's raised hands
   * @param depth How far forward the player is drawn
   */
  carry(hands: TVec, depth: number): void {
    const held = this.#held;

    if (held) {
      held.view.pos = vec(hands.x, hands.y + SETTINGS.carry.held.sink - partFoot(held.part));
      held.view.z = depth + 0.001;
    }
  }

  /**
   * Moves getting away on a frame: the engine warms while anyone is near, puffing, and the boat waits for
   * who's still ashore, and sails off.
   *
   * @param feet Where each player stands
   * @param ashore How many could still get on
   * @param seconds The frame time
   */
  update(feet: readonly TVec[], ashore: number, seconds: number): void {
    const boat = this.#world(this.#harbor.boat);
    const near = feet.some(at => distance(at, boat) <= GETAWAY.hold * SETTINGS.tileSize);
    const { state, events } = stepGetaway(this.#state, seconds, near, ashore);

    this.#state = state;

    // What comes of it is for whoever runs the game to say.
    this.#turn.decide(() => {
      if (events.includes("boss")) {
        this.#on.boss();
      }

      if (events.includes("warm")) {
        this.#on.warm();
      }

      if (events.includes("off")) {
        this.#on.off();
      }
    });

    if (this.#state.phase === "boarding") {
      this.#float(0);
    }

    if (this.#state.phase === "sailing") {
      this.#float(sailedBy(this.#state.sailed));
      this.#wash -= seconds;

      if (this.#wash <= 0) {
        this.#wash = PUFFS.wash;
        this.#on.wash(this.#onBoat(ABOARD.stern));
      }
    }

    if (this.lastStand || this.sailing) {
      this.#puff -= seconds;

      if (this.#puff <= 0) {
        this.#puff = this.#state.phase === "warming" ? PUFFS.warming : PUFFS.warm;
        this.#on.puff(this.funnel);
      }
    }
  }

  /**
   * How hard the engine runs, for its sound: not at all, or from its first turns to full ahead.
   *
   * @returns From 0 to 1
   */
  get power(): number {
    const { phase, warmth } = this.#state;

    return phase === "warming" ? 0.25 + 0.4 * warmth : phase === "boarding" ? 0.7 : this.sailing ? 1 : 0;
  }

  /**
   * Takes the boat and its parts out of the scene.
   */
  dispose(): void {
    for (const actor of [this.#boat, this.#shadow, ...this.#parts.map(part => part.view)]) {
      this.#scene.remove(actor);
    }
  }

  /**
   * The part in the player's hands.
   *
   * @returns It, or `undefined`
   */
  get #held(): TPart | undefined {
    return this.#parts.find(part => part.where === "held" && part.holder === this.#turn.seat);
  }

  /**
   * Checks whether the player is right by the boat.
   *
   * @param feet Where the player stands
   * @returns Whether they are
   */
  #atBoat(feet: TVec): boolean {
    const at = scale(feet, 1 / SETTINGS.tileSize);

    return distance(at, closestInBox(at, hullOf(this.#harbor))) * SETTINGS.tileSize <= GETAWAY.boatReach;
  }

  /**
   * Lays a part on the ground where it is.
   *
   * @param part The part
   * @param part.part Which it is
   * @param part.at Where it is
   * @param part.view What shows it
   */
  #lay({ part, at, view }: TPart): void {
    drawPart(view, part, false);
    view.pos = vec(at.x, at.y);
    view.z = depthAt(at.y);
  }

  /**
   * Puts the boat as far out as it has sailed.
   *
   * @param sailed How far, in world units
   */
  #float(sailed: number): void {
    const { image, shadow, foot } = this.#berth;
    const { x, y } = this.#course(sailed);

    this.#boat.pos = vec(image.x + x, image.y + y);
    const { riders } = this.#state;

    // Everyone on it is drawn over it.
    this.#boat.z = riders.length > 0 ? depthAt(Math.min(...riders.flatMap(rider => [this.deck(rider).y, this.beside(rider).y]))) - UNDERFOOT : depthAt(foot);

    if (shadow) {
      this.#shadow.pos = vec(shadow.x + x, shadow.y + y);
    }
  }

  /**
   * Finds how far from its berth the boat is: ahead, and bearing off a shore that runs along its way.
   *
   * @param sailed How far it has sailed, in world units
   * @returns How far, each way
   */
  #course(sailed: number): TVec {
    return { x: sailed * this.#harbor.heading, y: sailed * GETAWAY.sail.bear * WAYS[this.#harbor.way].y };
  }

  /**
   * Finds a place on the boat, wherever it is now.
   *
   * @param place The place, in tiles from the middle of its hull as it points right
   * @returns The place in the world
   */
  #onBoat(place: TVec): TVec {
    const { boat, heading } = this.#harbor;

    return add(this.#world({ x: boat.x + place.x * heading, y: boat.y + place.y }), this.#course(sailedBy(this.#state.sailed)));
  }

  /**
   * Finds where a place in the town is, in the world.
   *
   * @param place The place, in tiles
   * @returns The place, in world units
   */
  #world(place: TVec): TVec {
    return { x: place.x * SETTINGS.tileSize, y: place.y * SETTINGS.tileSize };
  }
}

/**
 * Builds an offer that costs nothing.
 *
 * @param label What it says
 * @returns The offer
 */
function offerOf(label: string): TOffer {
  return { action: "getaway", label, price: 0, scoreGate: 0, blocked: null };
}
