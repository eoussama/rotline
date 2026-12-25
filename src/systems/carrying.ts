import type { TNullable } from "@eoussama/core";
import type { Vector } from "excalibur";
import type { TPlacedPiece, TShownProp } from "../art/map-art";
import type { Stage } from "../art/stage";
import type { TBarrelId } from "../content/barrels";
import type { TCarSupply } from "../core/car-parts";
import type { TDebris } from "../core/debris";
import type { TGiving } from "../core/driving";
import type { TTile } from "../core/grid";
import type { TLedgerEntry, TLedgerSection } from "../core/ledger";
import type { TBlocker } from "../core/level";
import type { TOffer } from "../core/stations";
import type { Turn } from "../core/turn";
import type { TBox, TVec } from "../core/vec";
import type { Horde, TBreakable } from "./horde";
import type { Level } from "./level";
import type { Rivals } from "./rivals";

import { isDefined } from "@eoussama/core";
import { Actor, Color, Sprite, vec } from "excalibur";

import { Player } from "../actors/characters/player";
import { depthAt, depthOn, stand } from "../art/depth";
import { propLook } from "../art/map-art";
import { markerSprite, paintMarkers } from "../art/markers";
import { readyWorn, WEAR_STAGES, wornSprite } from "../art/wear";
import { BARRELS } from "../content/barrels";
import { RIVAL_HARM } from "../content/versus";
import { BoxIndex } from "../core/box-index";
import { setDownSpots, SHAKE, shakeSway, snapTile, wearOf, wearStage } from "../core/carry";
import { flyStep, launch, restingPoint } from "../core/debris";
import { tileAt, tileCenter, tilesBox } from "../core/grid";
import { blastDamage } from "../core/hazards";
import { ledgerSection } from "../core/ledger";
import { inSwing } from "../core/melee";
import { propFrame, turnedProp } from "../core/props";
import { freeOffer } from "../core/stations";
import { MOST_SEATS, PerSeat, UNHEARD } from "../core/turn";
import { boxAround, boxMiddle, circleTouchesBox, closestInBox, distance, inBox, length, moveBox, normalize, rotate, sub } from "../core/vec";
import { waveHarm } from "../core/versus";
import { t } from "../core/words";
import { SETTINGS } from "../settings";
import { keyOf } from "../world/lattice";



/**
 * How much of its speed a thrown thing keeps, turned back, when it strikes a wall.
 */
const WALL_BOUNCE = 0.25;

/**
 * How wide the buckets carryable things are filed in are, in world units: a few tiles.
 */
const REACH_BUCKET = 128;

/**
 * How far around a point to look for things a shot could strike there: their drawn bodies stand
 * up to a barrel's height above their base.
 */
const SHOT_REACH = 40;

/**
 * The marks shown while carrying: how opaque the faint copy where it would go is, how the tile
 * under it pulses, and their colors: the tile on open ground, lined up by the magnet, and where a
 * throw lands, a barrel's in warning red.
 */
const MARKS = {
  ghost: 0.4,
  pulse: { least: 0.55, most: 0.85, rate: 5 },
  depth: -0.44,
  open: Color.fromHex("#f3efe2"),
  lined: Color.fromHex("#e8b923"),
  landing: Color.fromHex("#f3efe2"),
  blast: Color.fromHex("#ff6a3a"),
  /** How much the tile mark swells as it moves to a new tile, settling back */
  pop: 0.3,
} as const;

/**
 * A kind of thing that can be carried: what the prompt calls it, how hard it hits when thrown,
 * how much it takes to break, and the color of its broken bits.
 */
interface TCarriedThing {
  readonly name: string;
  readonly damage: number;
  readonly knockback: number;
  readonly health: number;
  readonly chips: string;
  /** How much a blast wears off it at its middle, where that isn't what it wears off the rest */
  readonly blastWear?: number;
  /** Whether it's bolted to the ground, so no one picks it up */
  readonly fixed?: boolean;
  /** How it takes a car running into it: how fast one must go for it to give, what that costs the car, and whether it breaks there and then rather than flying off */
  readonly rammed: Pick<TGiving, "costs" | "holds"> & { readonly crumbles?: boolean };
  /** What a car that's missing it can do with it */
  readonly supplies?: TCarSupply;
  /** How much slower than anything else whoever carries it goes, as a share */
  readonly burden?: number;
}

/**
 * Something the player can pick up: a small map prop, or a barrel that bursts. A hydrant is among them
 * too, bolted down: it wears down and shakes as they do, but no one picks it up.
 */
interface TCarryable extends TBreakable {
  /** What tells it from the rest, the same on every device that plays along: things come with the town, in order */
  readonly id: number;
  readonly thing: TCarriedThing;
  readonly body: Actor;
  readonly shadow: TNullable<Actor>;
  /** For a small prop, the prop as the map stands it, turned as the player turned it; `null` for a barrel that bursts */
  prop: TNullable<TBlocker>;
  /** For a barrel that bursts, its index in the level's list */
  readonly barrel: TNullable<number>;
  /** Where its base lies now, and its body as drawn, in world units */
  base: TBox;
  top: TBox;
  /** The ground it blocks: its base, or once the player sets it down, the whole tile under it */
  blocks: TBox;
  /** Whether the player set it down, as part of a wall zombies have to break through */
  placed: boolean;
  /** Lands a blow on it: how much it takes */
  readonly struck: (amount: number) => void;
  /** How much it has left before it breaks */
  health: number;
  /** Its sprite whole, which its battered looks are painted from, if it's drawn with one */
  look: TNullable<Sprite>;
  /** How battered it looks now, 0 for whole */
  stage: number;
  /** How far its actor and its shadow sit from the middle of its base */
  bodyOffset: TVec;
  shadowOffset: TNullable<TVec>;
}

/**
 * What a player has over their head.
 */
interface TLifted {
  readonly item: TCarryable;
  /** How high it's held, from the last frame, for where a throw starts */
  lift: number;
}

/**
 * Something thrown, or let fall, on its way down.
 */
interface TFlying {
  readonly item: TCarryable;
  /** The seat of whoever threw it, whose hit it is */
  readonly owner: number;
  readonly debris: TDebris;
  readonly hit: Set<unknown>;
  readonly wear: number;
  /** The car that sent it off, by its map object, which may well catch up with it, or `null` when someone threw it */
  readonly car: TNullable<number>;
  /**
   * On the device of whoever drove into it, which has it fly ahead of the word that it does, how many seconds are left
   * for that to come, and whether a player had a hand in it before. It's `null` once it came
   */
  unheard: TNullable<{ left: number; readonly known: boolean }>;
}

/**
 * How something players had a hand in is now: down on the ground, over someone's head, flying, or broken for good.
 */
interface TCarryState {
  readonly as: "down" | "held" | "air" | "gone";
  /** Where its base's middle is, if it's down */
  readonly at?: TVec;
  /** Whether it was set down as part of a wall */
  readonly placed?: boolean;
  /** The seat of whoever holds it or threw it, and the car that sent it off, if one did */
  readonly by?: number;
  readonly car?: number;
  /** For a small prop, which way it's turned */
  readonly prop?: string;
  readonly health?: number;
}

/**
 * What carrying tells the scene, for blasts and sound.
 */
export interface TCarryListeners {
  /** A thrown barrel burst */
  readonly blast: (center: TVec, kind: TBarrelId) => void;
  /** A standing barrel was broken, and bursts where it stands */
  readonly detonate: (barrel: number) => void;
  /** A thrown or set-down thing came to rest on the ground */
  readonly land: (at: TVec) => void;
  /** A thing was struck, and held; one bolted to the ground is iron, with water in it */
  readonly struck: (at: TVec, iron: boolean) => void;
  /** A thing broke apart, its bits that color */
  readonly broke: (at: TVec, chips: string) => void;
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
 * Picking up small props and barrels, carrying them over the head, setting them down
 * in the nearest clear spot, and throwing them: a thrown prop knocks down the first zombie it hits,
 * and a barrel with something in it bursts where it hits or lands. Each wears down with every throw, blast
 * and zombie's blow, and breaks for good once it has nothing left.
 */
export class Carrying {
  /** The players a thrown thing strikes besides the horde, in a match against each other */
  rivals: TNullable<Rivals> = null;
  readonly #stage: Stage;
  readonly #level: Level;
  readonly #horde: Horde;
  readonly #turn: Turn;
  readonly #items: TCarryable[] = [];
  /** The things, filed by where they stand, so finding one in reach looks only nearby */
  readonly #standing = new BoxIndex<TCarryable>(REACH_BUCKET);
  /** Whether a thing was put somewhere new since they were filed */
  #moved = false;
  readonly #on: TCarryListeners;
  /** What each player carries */
  readonly #hands: PerSeat<TNullable<TLifted>>;
  /** What's in the air */
  #flying: readonly TFlying[] = [];

  /**
   * What players had a hand in, which no longer is as the town came with it, and which of those are gone for good.
   */
  readonly #touched = new Set<TCarryable>();
  readonly #gone = new Set<number>();

  /**
   * How many things the town came with so far.
   */
  #count = 0;
  /** The things shaking from a blow, and the seconds each has left */
  readonly #shaking = new Map<TCarryable, number>();
  /** A faint copy of the carried thing where it would be set down, the tile it takes, and where a throw would land */
  readonly #ghost = new Actor();
  readonly #tileMark = new Actor({ z: MARKS.depth });
  readonly #landingMark = new Actor({ z: MARKS.depth });
  /** The tile the carried thing would be set down on, and whether the magnet lines it up */
  #target: TNullable<{ readonly tile: TTile; readonly snapped: boolean }> = null;
  /** How far the tile mark is swollen, settling back, and a clock its pulse follows */
  #pop = 0;
  #clock = 0;

  /**
   * Starts with nothing to carry; the town adds what can be as it's built.
   *
   * @param stage The town's stage, which files things again where they're put down
   * @param level The level, which tracks where props and barrels stand
   * @param horde The horde thrown props hit
   * @param turn Whose turn it is
   * @param on Called when a thrown barrel bursts and when a thing lands
   */
  constructor(stage: Stage, level: Level, horde: Horde, turn: Turn, on: TCarryListeners) {
    this.#stage = stage;
    this.#level = level;
    this.#horde = horde;
    this.#turn = turn;
    this.#on = on;
    this.#hands = new PerSeat(turn, () => null);
    paintMarkers();
    // Each mark has its own copy of its sprite, so each takes its own tint.
    this.#tileMark.graphics.use(markerSprite("tile").clone());
    this.#landingMark.graphics.use(markerSprite("landing").clone());
    this.#ghost.graphics.opacity = MARKS.ghost;

    for (const mark of [this.#ghost, this.#tileMark, this.#landingMark]) {
      mark.graphics.isVisible = false;
      stage.add(mark, true);
    }
  }

  /**
   * Adds what the town grew by that can be carried: its small carryable props, and its
   * barrels.
   *
   * @param props The new props as drawn, by their id in the level
   * @param barrels The new barrels as drawn, by their index in the level's list
   * @returns The new things' actors, which move or shake, so they can't be measured once like the
   * map's other props
   */
  add(props: ReadonlyMap<number, TShownProp>, barrels: ReadonlyMap<number, TPlacedPiece>): readonly Actor[] {
    const { carry } = SETTINGS;
    const added: TCarryable[] = [];

    for (const prop of this.#level.data.blockers) {
      const shown = props.get(prop.id);
      const thing = (carry.things as Readonly<Record<string, TCarriedThing>>)[prop.prop];

      if (shown && isDefined(thing)) {
        const item: TCarryable = carryable(this.#count++, thing, shown.body, shown.shadow, prop, null, prop.box, prop.body, amount => this.hit(item, amount));

        added.push(item);
      }
    }

    for (const [index, piece] of barrels) {
      const base = this.#level.barrelBase(index);

      if (base) {
        const { name, chips, fixed, supplies } = BARRELS[this.#level.barrelKind(index)];
        const item: TCarryable = carryable(this.#count++, { ...(fixed ? SETTINGS.hydrants.wear : carry.barrel), name, chips, fixed, supplies }, piece.body, piece.shadow, null, index, base, { ...base, top: piece.top }, amount => this.hit(item, amount));

        added.push(item);
      }
    }

    this.#items.push(...added);

    for (const item of added) {
      this.#standing.add(item.blocks, item);

      if (item.look) {
        readyWorn(item.look);
      }
    }

    return added.map(item => item.body);
  }

  /**
   * What the player carries.
   *
   * @returns It, or `null` with nothing carried
   */
  get #held(): TNullable<TCarryable> {
    return this.#hands.now?.item ?? null;
  }

  /**
   * Everything players had a hand in: where it is, who has it, and how worn it is.
   */
  readonly ledger: TLedgerSection = ledgerSection<TCarryState, TNullable<TDebris>>({
    list: () => this.#states(),
    put: (key, state, debris) => {
      const item = this.#items.find(({ id }) => id === key);

      if (item) {
        this.#make(item, state, debris);
      }

      return isDefined(item) || this.#gone.has(Number(key));
    },
    // One that burst since is told of among the barrels.
    undoes: key => isDefined(this.#items.find(({ id }) => id === key)?.barrel),
  });

  /**
   * Lists everything players had a hand in.
   *
   * @yields Each thing, how it is, and for one in the air how it flies
   */
  * #states(): Generator<TLedgerEntry<TCarryState, TNullable<TDebris>>> {
    for (const id of this.#gone) {
      yield [id, { as: "gone" }];
    }

    for (const { item, owner, debris, car, unheard } of this.#flying) {
      // Only so here, so far.
      if (this.#turn.follows && unheard) {
        continue;
      }

      yield [item.id, { as: "air", by: owner, ...(isDefined(car) && { car }), prop: item.prop?.prop, health: item.health }, { ...debris }];
    }

    for (let seat = 0; seat < MOST_SEATS; seat++) {
      const item = this.#hands.of(seat)?.item;

      if (item) {
        yield [item.id, { as: "held", by: seat, prop: item.prop?.prop, health: item.health }];
      }
    }

    for (const item of this.#touched) {
      // A barrel that burst where it stood is the barrels' own business.
      if (!this.#aloft(item) && (!isDefined(item.barrel) || this.#level.state.barrels.has(item.barrel))) {
        yield [item.id, { as: "down", at: boxMiddle(item.blocks), placed: item.placed, prop: item.prop?.prop, health: item.health }];
      }
    }
  }

  /**
   * Makes a thing as it is on another device.
   *
   * @param item The thing
   * @param state How it is there
   * @param debris How it flies, if it's in the air
   */
  #make(item: TCarryable, state: TCarryState, debris: TNullable<TDebris>): void {
    const { as, at, by = 0, car = null, prop, health = item.health } = state;
    const inHands = this.#hands.of(by)?.item === item;
    // Sent off by a car that's driven on this device, it flies here already as word comes that it does.
    const foreseen = as === "air" ? this.#flying.find(flying => flying.item === item && flying.unheard && flying.car === car) : null;

    if (as === "gone") {
      this.#letGo(item);
      this.#leave(item);

      return;
    }

    if (isDefined(prop) && prop !== item.prop?.prop) {
      this.#face(item, prop);
    }

    if (health !== item.health) {
      if (health < item.health && !this.#shaking.has(item)) {
        this.#shaking.set(item, SHAKE.seconds);
      }

      item.health = health;
      this.#batter(item);
    }

    if (as === "held" && !inHands) {
      this.#letGo(item);
      this.#turn.as(by, () => this.pickUp(item));
    }
    else if (foreseen) {
      foreseen.unheard = null;
    }
    else if (as === "air" && debris) {
      const lift = inHands ? this.#hands.of(by)?.lift ?? 0 : 0;

      // Not seen in anyone's hands, it still has to leave the ground.
      if (!this.#aloft(item)) {
        this.#turn.as(by, () => this.pickUp(item));
      }

      this.#letGo(item);
      this.#flying = [...this.#flying, { item, owner: by, debris: { ...debris, height: debris.height || lift }, hit: new Set(), wear: 0, car, unheard: null }];
    }
    else if (as === "down" && at) {
      const { grid } = this.#level.data;
      const aloft = this.#aloft(item);

      this.#letGo(item);
      this.#touched.add(item);

      if (aloft || state.placed !== item.placed || distance(at, boxMiddle(item.blocks)) > 1) {
        this.#settle(item, at, state.placed ? tilesBox(grid, [tileAt(grid, at)]) : undefined);
      }
    }
  }

  /**
   * Takes a thing out of whoever's hands it's in, or out of the air.
   *
   * @param item The thing
   */
  #letGo(item: TCarryable): void {
    for (let seat = 0; seat < MOST_SEATS; seat++) {
      if (this.#hands.of(seat)?.item === item) {
        this.#turn.as(seat, () => {
          this.#hands.now = null;
        });
      }
    }

    this.#flying = this.#flying.filter(flying => flying.item !== item);
    item.body.graphics.opacity = 1;
  }

  /**
   * Whether something is off the ground: in anyone's hands, or in the air.
   *
   * @param item The thing
   * @returns Whether it is
   */
  #aloft(item: TCarryable): boolean {
    return this.#lifted.includes(item);
  }

  /**
   * Everything off the ground: in anyone's hands, or in the air.
   *
   * @returns The things
   */
  get #lifted(): readonly TCarryable[] {
    return [...this.#flying, ...this.#hands.all.filter(isDefined)].map(({ item }) => item);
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
   * What the player carries for a car that's missing it.
   *
   * @returns It, or `null` with nothing a car could do with
   */
  get supply(): TNullable<TCarSupply> {
    return this.#held?.thing.supplies ?? null;
  }

  /**
   * How much slower the player goes for the weight of what they carry, besides having their hands full.
   *
   * @returns What their pace is multiplied by
   */
  get burden(): number {
    return this.#held?.thing.burden ?? 1;
  }

  /**
   * Takes what the player carries out of their hands and out of the town: it went into something.
   */
  useUp(): void {
    const item = this.#held;

    if (!item) {
      return;
    }

    this.#letGo(item);
    this.#leave(item);

    if (this.#turn.mine) {
      this.#hideMarks();
    }
  }

  /**
   * What the prompt offers while carrying: setting it down.
   *
   * @returns The offer, or `null` with nothing carried
   */
  get heldOffer(): TNullable<TOffer> {
    return this.#held ? { ...freeOffer("setDown", t("Set down {name}", { name: this.#held.thing.name })), throws: true, turns: this.#turnable } : null;
  }

  /**
   * Finds the nearest thing the player can pick up, while their hands are free and nothing they threw is
   * still in the air. What a car they drove sent off is no matter: it may lie under it for good.
   *
   * @param feet Where the player stands
   * @param range How far they reach
   * @returns It, or `null`
   */
  nearest(feet: TVec, range: number): TNullable<TCarryInReach> {
    if (this.#held || this.#flying.some(({ owner, car }) => owner === this.#turn.seat && !isDefined(car))) {
      return null;
    }

    let best: TNullable<TCarryInReach> = null;

    for (const item of this.near(feet, range)) {
      const gap = distance(feet, boxMiddle(item.base));

      if (!item.thing.fixed && gap <= range && (!best || gap < best.distance)) {
        best = { offer: freeOffer("pickUp", t("Pick up {name}", { name: item.thing.name })), distance: gap, view: item.body, item };
      }
    }

    return best;
  }

  /**
   * Finds the things standing on the ground around a point: not carried, not flying, and for an
   * barrel, not burst.
   *
   * @param point The point
   * @param reach How far around it to look
   * @returns The things, which may lie a little farther
   */
  near(point: TVec, reach: number): TCarryable[] {
    return this.#within(boxAround(point, reach));
  }

  /**
   * Lists what a car sends flying or breaks in some ground, should it run into it: whatever lies about, and any barrel
   * with something in it, but nothing the player set down to block a way.
   *
   * @param area The ground
   * @returns The things
   */
  giving(area: TBox): TGiving[] {
    return this.#within(area)
      .filter(item => !item.placed || isDefined(item.barrel))
      .map(item => ({ what: item, box: item.blocks, holds: item.thing.rammed.holds, costs: item.thing.rammed.costs, give: (sent, car) => this.#rammed(item, sent, car) }));
  }

  /**
   * Finds the things standing on some ground.
   *
   * @param area The ground
   * @returns The things
   */
  #within(area: TBox): TCarryable[] {
    if (this.#moved) {
      this.#moved = false;
      this.#standing.clear();

      for (const item of this.#items) {
        this.#standing.add(item.blocks, item);
      }
    }

    const near = this.#standing.itemsNear(area);

    // Asked for with every step of every bullet, and mostly there's nothing there.
    if (near.length === 0) {
      return near;
    }

    const aloft = this.#lifted;

    return near.filter(item => !aloft.includes(item) && (!isDefined(item.barrel) || this.#level.state.barrels.has(item.barrel)));
  }

  /**
   * Wears a standing thing down by a blow: it shakes, and once it has nothing left it breaks.
   *
   * @param item The thing
   * @param amount How much the blow takes
   */
  hit(item: TCarryable, amount: number): void {
    // Already broken, such as by another blow the same moment.
    if (item.health <= 0) {
      return;
    }

    // How much it takes is for whoever runs the game to say; whoever struck it sees it shake at once.
    if (this.#turn.follows) {
      this.#rattle(item);

      return;
    }

    this.#touched.add(item);

    const worn = wearOf(item.health, amount);

    item.health = worn.health;

    if (worn.broken) {
      this.#break(item);

      return;
    }

    this.#batter(item);
    this.#rattle(item);
  }

  /**
   * Shakes a thing that was struck.
   *
   * @param item The thing
   */
  #rattle(item: TCarryable): void {
    this.#shaking.set(item, SHAKE.seconds);
    this.#on.struck(boxMiddle(item.base), item.thing.fixed === true);
  }

  /**
   * Finds the standing thing a shot strikes at a point, over its drawn body, leaving barrels to burst
   * the way they do. No one shoots over a hydrant, however close they stand: it's there to be shot.
   *
   * @param point The point
   * @param over Things the shot flies over, fired from right beside them
   * @returns The thing, or `null`
   */
  bodyAt(point: TVec, over: ReadonlySet<unknown>): TNullable<TCarryable> {
    return this.near(point, SHOT_REACH).find(item => wearsDown(item) && (item.thing.fixed || !over.has(item)) && inBox(point, item.top)) ?? null;
  }

  /**
   * Swings at the things in a melee weapon's reach and arc, barrels aside: each takes the weapon's
   * damage where the swing touches it, a hydrant anywhere it's drawn. A swing that caught a zombie only
   * gets hydrants, so fighting over a wall of things doesn't knock it down.
   *
   * @param origin Where the swing comes from
   * @param aim The way it swings, a unit vector
   * @param reach How far it reaches
   * @param arc How wide it sweeps, in radians
   * @param damage How much each blow takes
   * @param caught Whether it caught a zombie
   */
  swingAt(origin: TVec, aim: TVec, reach: number, arc: number, damage: number, caught: boolean): void {
    for (const item of this.near(origin, reach)) {
      if (wearsDown(item) && (item.thing.fixed || !caught) && inSwing(origin, aim, closestInBox(origin, item.thing.fixed ? item.top : item.base), reach, arc)) {
        this.hit(item, damage);
      }
    }
  }

  /**
   * Shows a thing as battered as the health it has left.
   *
   * @param item The thing
   */
  #batter(item: TCarryable): void {
    const stage = wearStage(item.health, item.thing.health, WEAR_STAGES);

    if (stage !== item.stage) {
      item.stage = stage;
      this.#dress(item);
    }
  }

  /**
   * Draws a thing as battered as it is, once that look is painted, which takes a moment the first time:
   * until then it's drawn as it was.
   *
   * @param item The thing
   */
  #dress(item: TCarryable): void {
    const { look, stage } = item;

    if (!look) {
      return;
    }

    const sprite = wornSprite(look, stage);

    void sprite.image.ready.then(() => {
      // Struck again or turned meanwhile, it has another look coming.
      if (item.look === look && item.stage === stage) {
        item.body.graphics.use(sprite);
      }
    });
  }

  /**
   * Wears down every thing a blast reaches, more the nearer it stands. Barrels are left to the blast's
   * own chain.
   *
   * @param center Where the blast is
   * @param radius How far it reaches
   */
  blast(center: TVec, radius: number): void {
    for (const item of this.near(center, radius)) {
      const wear = blastDamage(distance(center, boxMiddle(item.base)), radius, item.thing.blastWear ?? SETTINGS.carry.blastWear);

      if (wearsDown(item) && wear > 0) {
        this.hit(item, wear);
      }
    }
  }

  /**
   * Picks a thing up: it leaves the ground and rides over the player's head.
   *
   * @param item The thing
   */
  pickUp(item: TCarryable): void {
    this.#lift(item);
    item.body.graphics.opacity = SETTINGS.carry.held.opacity;
    this.#hands.now = { item, lift: 0 };
  }

  /**
   * Takes a thing off the ground, where it blocks no one anymore.
   *
   * @param item The thing
   */
  #lift(item: TCarryable): void {
    this.#shaking.delete(item);
    this.#touched.add(item);
    stand(item.body, null);

    if (item.prop) {
      this.#level.liftProp(item.prop.id);
    }
    else if (isDefined(item.barrel)) {
      this.#level.liftBarrel(item.barrel);
    }

    if (item.shadow) {
      item.shadow.graphics.isVisible = false;
    }
  }

  /**
   * Has a thing give to the car that ran into it: it flies off ahead of it, or breaks where it stood.
   *
   * @param item The thing
   * @param sent How it's sent off, in the world
   * @param car The car's map object
   */
  #rammed(item: TCarryable, sent: TVec, car: number): void {
    const { rammedLift: { least, perSpeed, most }, rammedSpin, wear } = SETTINGS.carry;

    if (item.thing.rammed.crumbles) {
      this.hit(item, item.health);

      return;
    }

    const speed = length(sent);
    const { x, y } = boxMiddle(item.base);
    const unheard = this.#turn.follows ? { left: UNHEARD, known: this.#touched.has(item) } : null;

    this.#on.struck({ x, y }, false);
    this.#lift(item);
    this.#send(item, launch(x, y, Math.atan2(sent.y, sent.x), speed, Math.min(most, least + speed * perSpeed), Math.sign(sent.x || 1) * speed * rammedSpin), wear, car, unheard);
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

    // It goes in the middle of a tile and blocks all of it, so things set down in a row close it
    // off, with no gap between them for a zombie to slip through: the tile its marks show.
    const { grid } = this.#level.data;
    const target = this.#aim(item, feet, facing, others);

    if (!target) {
      return false;
    }

    this.#hands.now = null;
    item.body.graphics.opacity = 1;
    this.#settle(item, tileCenter(grid, target.tile), tilesBox(grid, [target.tile]));

    if (this.#turn.mine) {
      this.#hideMarks();
    }

    return true;
  }

  /**
   * Finds the tile the carried thing would be set down on: the nearest clear tile ahead, drawn by
   * the magnet into line with what the player set down before.
   *
   * @param item The carried thing
   * @param feet Where the player stands
   * @param facing The way they face
   * @param others Other ground it mustn't land on
   * @returns The tile and whether the magnet lines it up, or `null` with no room
   */
  #aim(item: TCarryable, feet: TVec, facing: TVec, others: readonly TBox[]): TNullable<{ readonly tile: TTile; readonly snapped: boolean }> {
    const { grid } = this.#level.data;
    const clear = (tile: TTile): boolean => this.#clear(tilesBox(grid, [tile]), feet, others);
    const ahead = setDownSpots(feet, facing, SETTINGS.carry.setDown).map(at => tileAt(grid, at)).find(clear);

    if (!ahead) {
      return null;
    }

    const placed = new Set(this.#items.filter(other => other.placed && other !== item && !this.#aloft(other)).map(other => keyOf(tileAt(grid, boxMiddle(other.blocks)))));

    return snapTile(ahead, {
      clear,
      placed: tile => placed.has(keyOf(tile)),
      wall: tile => this.#level.solidAt(tileCenter(grid, tile)),
    }, SETTINGS.carry.magnet);
  }

  /**
   * Shows where the carried thing would go: a faint copy of it on the tile it would be set down on,
   * that tile marked on the ground, pulsing, in the magnet's color when it lines up, and a sight
   * where a throw would land.
   *
   * @param item The carried thing
   * @param feet Where the player stands
   * @param facing The way they face
   * @param seconds The frame time
   * @param others Other ground it mustn't land on
   * @param lift How high it's held
   */
  #mark(item: TCarryable, feet: TVec, facing: TVec, seconds: number, others: readonly TBox[], lift: number): void {
    const { grid } = this.#level.data;
    const target = this.#aim(item, feet, facing, others);
    const moved = target?.tile.x !== this.#target?.tile.x || target?.tile.y !== this.#target?.tile.y;

    this.#target = target;
    this.#clock += seconds;
    this.#pop = moved ? MARKS.pop : Math.max(0, this.#pop - seconds * 2);
    this.#ghost.graphics.isVisible = isDefined(target);
    this.#tileMark.graphics.isVisible = isDefined(target);

    if (target) {
      const middle = tileCenter(grid, target.tile);
      const shown = item.body.graphics.current;
      const pulse = MARKS.pulse.least + (MARKS.pulse.most - MARKS.pulse.least) * (0.5 + 0.5 * Math.sin(this.#clock * MARKS.pulse.rate));
      const tile = this.#tileMark.graphics.current;

      // Drawn as the thing is, turned and battered as it is.
      if (shown && this.#ghost.graphics.current !== shown) {
        this.#ghost.graphics.use(shown);
        this.#ghost.anchor = item.body.anchor.clone();
        this.#ghost.scale = item.body.scale.clone();
      }

      this.#ghost.pos = vec(middle.x + item.bodyOffset.x, middle.y + item.bodyOffset.y);
      this.#ghost.z = depthAt(middle.y + (item.base.bottom - item.base.top) / 2);
      this.#tileMark.pos = vec(middle.x, middle.y);
      this.#tileMark.scale = vec(1 + this.#pop, 1 + this.#pop);
      this.#tileMark.graphics.opacity = pulse;

      if (tile) {
        tile.tint = target.snapped ? MARKS.lined : MARKS.open;
      }
    }

    // A throw flies the way the player faces from over their head, as one would.
    const throwing = launch(feet.x, feet.y, Math.atan2(facing.y, facing.x), SETTINGS.carry.throwSpeed, SETTINGS.carry.throwLift, 0, lift);
    const landing = restingPoint(throwing, SETTINGS.fx.debris, point => this.#walled(point, others), WALL_BOUNCE);
    const ring = this.#landingMark.graphics.current;

    this.#landingMark.graphics.isVisible = true;
    this.#landingMark.pos = vec(landing.x, landing.y);
    this.#landingMark.rotation = this.#clock * 0.8;
    this.#landingMark.graphics.opacity = 0.6;

    if (ring) {
      ring.tint = isDefined(item.barrel) ? MARKS.blast : MARKS.landing;
    }
  }

  /**
   * Hides every mark, once nothing is carried.
   */
  #hideMarks(): void {
    this.#target = null;

    for (const mark of [this.#ghost, this.#tileMark, this.#landingMark]) {
      mark.graphics.isVisible = false;
    }
  }

  /**
   * Turns the carried thing a quarter turn, for things baked lying more than one way, such as a
   * plastic barrier: it's drawn and set down lying the other way.
   *
   * @returns Whether it turned
   */
  turn(): boolean {
    const item = this.#held;
    const name = item?.prop ? turnedProp(item.prop.prop, other => other in SETTINGS.carry.things) : null;

    return isDefined(item) && isDefined(name) && this.#face(item, name);
  }

  /**
   * Turns a small prop to lie as another one does.
   *
   * @param item The prop
   * @param name The one that lies the way it should
   * @returns Whether it could be
   */
  #face(item: TCarryable, name: string): boolean {
    if (!item.prop) {
      return false;
    }

    const look = propLook(name);
    const middle = boxMiddle(item.base);
    const frame = propFrame(look.spec, middle, this.#level.data.grid.tileSize);

    // Its shadow turns with it, so a turn must keep it casting one, or not.
    if (!frame || isDefined(frame.shadow) !== isDefined(item.shadow) || isDefined(look.shadow) !== isDefined(item.shadow)) {
      return false;
    }

    item.prop = { ...item.prop, prop: name };
    item.base = frame.base;
    item.top = frame.body;
    item.blocks = frame.base;
    item.bodyOffset = sub(frame.image, middle);
    item.shadowOffset = frame.shadow ? sub(frame.shadow, middle) : null;
    item.look = look.sprite;
    item.body.graphics.use(look.sprite);
    this.#dress(item);

    if (item.shadow && look.shadow) {
      item.shadow.graphics.use(look.shadow);
    }

    return true;
  }

  /**
   * Whether the carried thing can be turned.
   *
   * @returns Whether it can
   */
  get #turnable(): boolean {
    const prop = this.#held?.prop;

    return isDefined(prop) && isDefined(turnedProp(prop.prop, other => other in SETTINGS.carry.things));
  }

  /**
   * Throws the carried thing the way the player aims.
   *
   * @param feet Where the player stands
   * @param aim The way they aim, a unit vector
   */
  throw(feet: TVec, aim: TVec): void {
    const { throwSpeed, throwLift, wear } = SETTINGS.carry;

    this.#launch(feet, Math.atan2(aim.y, aim.x), throwSpeed, throwLift, wear);
  }

  /**
   * Lets the carried thing fall where the player stands, such as when they die.
   *
   * @param feet Where the player stands
   */
  drop(feet: TVec): void {
    this.#launch(feet, 0, 0, 0, 0);
  }

  /**
   * Holds the carried thing over the player.
   *
   * @param feet Where the player stands
   * @param hands The top of the player's raised hands, which the thing rests on
   * @param depth How far forward the player is drawn
   * @param facing The way the player faces, which a carried thing is set down and thrown
   * @param seconds The frame time
   * @param others Other ground it mustn't be set down on
   */
  hold(feet: TVec, hands: TVec, depth: number, facing: TVec, seconds: number, others: readonly TBox[]): void {
    const held = this.#hands.now;

    if (held) {
      const { item } = held;

      // Centered over the hands, its drawn bottom (its base's front edge) settled into them.
      held.lift = feet.y + item.bodyOffset.y - hands.y - SETTINGS.carry.held.sink;
      show(item, { x: hands.x, y: feet.y }, held.lift);
      item.body.z = depth + 0.001;
    }

    // Only whoever carries it is shown where it would go.
    if (!this.#turn.mine) {
      return;
    }

    if (held) {
      this.#mark(held.item, feet, facing, seconds, others, held.lift);
    }
    else if (isDefined(this.#target) || this.#landingMark.graphics.isVisible) {
      this.#hideMarks();
    }
  }

  /**
   * Settles what was struck lately, and flies what was thrown, each in the turn of whoever threw it: it
   * knocks down the first zombie it hits, then lands.
   *
   * @param seconds The frame time
   * @param others Other ground a landing thing mustn't settle on
   */
  update(seconds: number, others: readonly TBox[]): void {
    this.#shake(seconds);

    for (const flying of this.#flying) {
      this.#turn.as(flying.owner, () => this.#fly(flying, seconds, others));
    }
  }

  /**
   * Flies a thrown thing for a frame.
   *
   * @param flying It
   * @param seconds The frame time
   * @param others Other ground it mustn't settle on
   */
  #fly(flying: TFlying, seconds: number, others: readonly TBox[]): void {
    const { item, debris, unheard } = flying;

    if (this.#turn.follows && unheard) {
      unheard.left -= seconds;

      // It never did but here, so it's still where it stood.
      if (unheard.left <= 0) {
        this.#ground(flying);
        this.#settle(item, boxMiddle(item.base));

        if (!unheard.known) {
          this.#touched.delete(item);
        }

        return;
      }
    }

    // Walls and bigger props stop it, and it drops back off them.
    flyStep(debris, seconds, SETTINGS.fx.debris, point => this.#walled(point, others, flying.car), WALL_BOUNCE);
    item.body.rotation = debris.rotation;
    show(item, debris, debris.height);

    // It lies under the car that caught up with it, doing nothing more, till that has gone on.
    if (debris.resting && isDefined(flying.car) && this.#level.standsOn(flying.car, baseAt(item, debris))) {
      return;
    }

    // It strikes the first zombie standing in its path along the ground: seen from above, its
    // arc passes through whatever it crosses.
    const reach = (item.base.right - item.base.left) / 2;
    const struck = this.#horde.standingAt(debris, reach, zombie => flying.hit.has(zombie)) ?? this.rivals?.standingAt(debris, reach, player => flying.hit.has(player));

    if (struck) {
      flying.hit.add(struck);

      if (isDefined(item.barrel)) {
        if (this.#turn.follows) {
          Object.assign(debris, { vx: 0, vy: 0, vz: 0, resting: true });
        }
        else {
          this.#blast(flying);
        }

        return;
      }

      const way = normalize(sub(struck.pos, debris));

      if (struck instanceof Player) {
        this.rivals?.hit(struck, waveHarm(item.thing.damage), { means: "thrown", travel: way, shove: item.thing.knockback * RIVAL_HARM.shove.blow });
      }
      else {
        this.#horde.hit(struck, item.thing.damage, way, item.thing.knockback);
      }

      debris.vx *= -0.2;
      debris.vy *= -0.2;
    }

    // Where it comes down, and what that does, is for whoever runs the game to say.
    if (debris.resting && !this.#turn.follows) {
      if (isDefined(item.barrel)) {
        this.#blast(flying);

        return;
      }

      // Where it stops, or the nearest clear spot around; with none, back where it last stood.
      const near = { x: debris.x, y: debris.y };
      const spot = [near, ...setDownSpots(near, { x: 1, y: 0 }, SETTINGS.carry.setDown)].find(at => this.#clear(baseAt(item, at), null, others)) ?? boxMiddle(item.base);

      this.#ground(flying);
      this.#settle(item, spot);

      // Every throw takes its toll once it lands.
      if (flying.wear > 0) {
        this.hit(item, flying.wear);
      }
    }
  }

  /**
   * Shakes the things struck lately, less as it fades, and settles them back once it's done.
   *
   * @param seconds The frame time
   */
  #shake(seconds: number): void {
    for (const [item, left] of this.#shaking) {
      const remaining = Math.max(0, left - seconds);
      const middle = boxMiddle(item.base);

      show(item, { x: middle.x + shakeSway(remaining), y: middle.y }, 0);

      if (remaining > 0) {
        this.#shaking.set(item, remaining);
      }
      else {
        this.#shaking.delete(item);
      }
    }
  }

  /**
   * Breaks a thing for good: it bursts into bits and leaves the ground it blocked. A barrel with
   * something in it bursts where it stands instead.
   *
   * @param item The thing
   */
  #break(item: TCarryable): void {
    this.#shaking.delete(item);

    if (isDefined(item.barrel)) {
      this.#on.detonate(item.barrel);

      return;
    }

    if (item.prop) {
      this.#level.liftProp(item.prop.id);
    }

    this.#discard(item);
    this.#on.broke(boxMiddle(item.base), item.thing.chips);
  }

  /**
   * Takes a thing out of the town for the rest of the run, wherever it stands.
   *
   * @param item The thing
   */
  #leave(item: TCarryable): void {
    if (item.prop) {
      this.#level.liftProp(item.prop.id);
    }
    else if (isDefined(item.barrel)) {
      this.#level.dropBarrel(item.barrel);
    }

    this.#discard(item);
  }

  /**
   * Forgets a thing for the rest of the run.
   *
   * @param item The thing
   */
  #discard(item: TCarryable): void {
    this.#touched.delete(item);
    this.#gone.add(item.id);
    this.#items.splice(this.#items.indexOf(item), 1);
    this.#moved = true;
    stand(item.body, null);
    this.#stage.remove(item.body);

    if (item.shadow) {
      this.#stage.remove(item.shadow);
    }
  }

  /**
   * Sends the carried thing flying from over the player's head.
   *
   * @param feet Where the player stands
   * @param angle The way it flies
   * @param speed How fast it flies along the ground
   * @param lift How fast it rises
   * @param wear How much it wears down once it lands
   */
  #launch(feet: TVec, angle: number, speed: number, lift: number, wear: number): void {
    const held = this.#hands.now;

    if (!held) {
      return;
    }

    const { item } = held;

    this.#hands.now = null;
    item.body.graphics.opacity = 1;
    this.#send(item, launch(feet.x, feet.y, angle, speed, lift, 0, held.lift), wear);
  }

  /**
   * Has a thing off the ground fly, as the doing of whoever's turn it is.
   *
   * @param item The thing
   * @param debris How it flies
   * @param wear How much it wears down once it lands
   * @param car The car that sends it off, or `null` for whoever throws it
   * @param unheard How it does so ahead of the word that it does, or `null` if it's so everywhere
   */
  #send(item: TCarryable, debris: TDebris, wear: number, car: TNullable<number> = null, unheard: TFlying["unheard"] = null): void {
    this.#flying = [...this.#flying, { item, owner: this.#turn.seat, debris, hit: new Set(), wear, car, unheard }];
  }

  /**
   * Takes a thrown thing out of the air.
   *
   * @param flying It
   */
  #ground(flying: TFlying): void {
    this.#flying = this.#flying.filter(other => other !== flying);
  }

  /**
   * Bursts a thrown barrel where it is, gone for the rest of the run.
   *
   * @param flying The barrel
   */
  #blast(flying: TFlying): void {
    const { item, debris } = flying;

    this.#ground(flying);
    this.#discard(item);

    if (isDefined(item.barrel)) {
      this.#level.dropBarrel(item.barrel);
      this.#on.blast({ x: debris.x, y: debris.y }, this.#level.barrelKind(item.barrel));
    }
  }

  /**
   * Draws a thing on the ground with its base's middle at a spot, with its shadow, filed on the
   * stage where it now is.
   *
   * @param item The thing
   * @param middle Where its base's middle goes
   */
  #put(item: TCarryable, middle: TVec): void {
    item.body.rotation = 0;
    show(item, middle, 0);
    stand(item.body, baseAt(item, middle));
    this.#moved = true;
    this.#stage.moved(item.body);

    if (item.shadow) {
      item.shadow.graphics.isVisible = true;
      this.#stage.moved(item.shadow);
    }
  }

  /**
   * Lays a thing on the ground with its base's middle at a spot, where it blocks again.
   *
   * @param item The thing
   * @param middle Where its base's middle goes
   * @param blocks The ground it blocks there, if more than its base
   */
  #settle(item: TCarryable, middle: TVec, blocks?: TBox): void {
    this.#touched.add(item);

    const by = sub(middle, boxMiddle(item.base));

    item.base = moveBox(item.base, by);
    item.top = moveBox(item.top, by);
    item.blocks = blocks ?? item.base;
    item.placed = isDefined(blocks);
    this.#put(item, middle);

    if (item.prop) {
      this.#level.setProp({ ...item.prop, box: item.blocks, body: item.top });
    }
    else if (isDefined(item.barrel)) {
      this.#level.setBarrel(item.barrel, { box: item.blocks, body: item.top });
    }

    this.#on.land(middle);
  }

  /**
   * Checks whether a point is inside a wall, a window, a closed door, a bigger prop's base or
   * other ground, which stop a thrown thing: it never leaves the ground the player can reach.
   *
   * @param point The point
   * @param others Other ground that stops it
   * @param car The car that sent it off, which doesn't, or `null`
   * @returns Whether it is
   */
  #walled(point: TVec, others: readonly TBox[], car: TNullable<number> = null): boolean {
    return this.#level.solidAt(point, car) || others.some(box => inBox(point, box));
  }

  /**
   * Checks whether a thing fits on some ground: no wall, window, prop or other ground under it,
   * for the player or for zombies, and clear of the player.
   *
   * @param box The ground it would take
   * @param feet Where the player stands, or `null` to leave them out
   * @param others Other ground it mustn't land on
   * @returns Whether it fits
   */
  #clear(box: TBox, feet: TNullable<TVec>, others: readonly TBox[]): boolean {
    return this.#level.groundClear(box, others) && !(feet && circleTouchesBox(feet, SETTINGS.player.radius, box));
  }
}

/**
 * Builds a carryable thing, remembering where its actor and shadow sit from its base.
 *
 * @param id What tells it from the rest
 * @param thing What kind of thing it is: what the prompt calls it, and how hard it hits
 * @param body Its actor
 * @param shadow Its shadow, if it casts one
 * @param prop The prop it is, for a small prop
 * @param barrel Its index, for a barrel that bursts
 * @param base Its base, in world units
 * @param top Its body as drawn, in world units
 * @param struck Lands a blow on it
 * @returns The thing
 */
function carryable(id: number, thing: TCarriedThing, body: Actor, shadow: TNullable<Actor>, prop: TNullable<TBlocker>, barrel: TNullable<number>, base: TBox, top: TBox, struck: (amount: number) => void): TCarryable {
  const middle = boxMiddle(base);

  return {
    id,
    thing,
    body,
    shadow,
    prop,
    barrel,
    base,
    top,
    blocks: base,
    placed: false,
    struck,
    health: thing.health,
    look: body.graphics.current instanceof Sprite ? body.graphics.current : null,
    stage: 0,
    bodyOffset: sub(body.pos, middle),
    shadowOffset: shadow ? sub(shadow.pos, middle) : null,
  };
}

/**
 * Tells whether a shot, a swing or a blast wears a thing down, rather than bursting it there and then
 * as it does a barrel, which the scene sees to.
 *
 * @param item The thing
 * @returns Whether it does
 */
function wearsDown(item: TCarryable): boolean {
  return !isDefined(item.barrel) || item.thing.fixed === true;
}

/**
 * Finds where a thing's base would lie with its middle at a spot.
 *
 * @param item The thing
 * @param middle Where its base's middle would go
 * @returns The base there
 */
function baseAt(item: TCarryable, middle: TVec): TBox {
  return moveBox(item.base, sub(middle, boxMiddle(item.base)));
}

/**
 * Draws a thing with its base's middle at a spot, raised off the ground by a height.
 *
 * @param item The thing
 * @param middle Where its base's middle is
 * @param height How high above the ground it is
 */
function show(item: TCarryable, middle: TVec, height: number): void {
  const { body } = item;
  const { rotation, scale: { x: size }, graphics: { anchor, current } } = body;
  const [wide, high, own] = [current?.width ?? 0, current?.height ?? 0, current?.scale.x ?? 1];

  // It tumbles about its sprite's middle, while its actor turns about its anchor, in a corner perhaps.
  const arm = { x: (0.5 - anchor.x) * wide * size, y: (0.5 - anchor.y) * high * size };
  const { x, y } = sub(rotate({ x: arm.x, y: arm.y - height }, -rotation), arm);
  // The engine scales an offset by the actor twice over, and by the sprite.
  const per = size * size * own;

  body.pos = vec(middle.x + item.bodyOffset.x, middle.y + item.bodyOffset.y) as Vector;
  body.graphics.offset = vec(x / per, y / per);
  body.z = depthOn(baseAt(item, middle));

  if (item.shadow && item.shadowOffset) {
    item.shadow.pos = vec(middle.x + item.shadowOffset.x, middle.y + item.shadowOffset.y);
  }
}
