import type { TNullable } from "@eoussama/core";
import type { Scene } from "excalibur";
import type { TLabel } from "../actors/sign";
import type { TVehicleId } from "../content/vehicles";
import type { TStock } from "../core/armory";
import type { TFragment, TGrowingLevel } from "../core/fragment";
import type { TTile } from "../core/grid";
import type { TLedgerSection } from "../core/ledger";
import type { TDoor } from "../core/level";
import type { TRandom } from "../core/random";
import type { Turn } from "../core/turn";
import type { TBox } from "../core/vec";
import type { TCourse } from "../world/course";
import type { TDistrict } from "../world/districts";
import type { THarbor } from "../world/harbor";
import type { TNode } from "../world/lattice";
import type { TCarryListeners } from "./carrying";
import type { TCarListeners } from "./cars";
import type { TDrivingNeeds } from "./driving";
import type { TFireListeners } from "./fires";
import type { Horde } from "./horde";
import type { Level } from "./level";
import type { TBoxListeners } from "./mystery-box";
import type { TTrapListeners } from "./traps";

import { leaveUnpainted, paintNextGround } from "../art/ground-picture";
import { showFragment } from "../art/map-art";
import { showPaint } from "../art/road-paint";
import { Stage } from "../art/stage";
import { inStock } from "../core/armory";
import { addFragment, createLevel } from "../core/fragment";
import { CELL_TILES } from "../core/grid";
import { ledgerSection, sameValue } from "../core/ledger";
import { inWorld } from "../core/props";
import { SeeThrough } from "../fx/see-through";
import { Art } from "../resources";
import { SETTINGS } from "../settings";
import { arenaGround } from "../world/arena";
import { nodesNear, WORLD_CELLS } from "../world/lattice";
import { matchPlan, TownPlan } from "../world/plan";
import { Barrels } from "./barrels";
import { Barricades } from "./barricades";
import { Carrying } from "./carrying";
import { Cars } from "./cars";
import { Driving } from "./driving";
import { Fires } from "./fires";
import { MysteryBox } from "./mystery-box";
import { PerkMachines } from "./perk-machines";
import { streetOf } from "./road";
import { Stations } from "./stations";
import { Traps } from "./traps";



/**
 * The arena a match asks for: how many play in it, and in what kind of place, or `null` for anywhere.
 */
export interface TArenaWish {
  readonly players: number;
  readonly place: TNullable<TDistrict>;
}

/**
 * What a run's town needs from the rest of the game.
 */
export interface TWorldNeeds {
  readonly scene: Scene;
  /** The run's seed, which the town grows from */
  readonly seed: number;
  /** The level, which starts over on this town */
  readonly level: Level;
  /** The horde thrown props hit */
  readonly horde: Horde;
  /** Whose turn it is */
  readonly turn: Turn;
  /** The run's dice, for the box */
  readonly random: TRandom;
  /** Called when a thrown barrel bursts and when a carried thing lands */
  readonly carry: TCarryListeners;
  /** Called as the mystery box's reel ticks and lands */
  readonly box: TBoxListeners;
  /** What to call as the streets' traps run */
  readonly traps: TTrapListeners;
  /** What to call as what's on fire around town burns, and whether it's raining, which puts it out */
  readonly fires: TFireListeners;
  readonly wet: boolean;
  /** What to call as the cars about town are hit, burn and blow up */
  readonly cars: TCarListeners;
  /** Whether a player may drive a make, who's in a car's way, and what to call as one runs into something */
  readonly driving: Pick<TDrivingNeeds, "may" | "walkers" | "ranInto" | "crashed">;
  /** What the run can bring, and what each seat's player can have of it */
  readonly stock: TStock;
  readonly stocks: (seat: number) => TStock;
  /** Whether there's a boat to get away on */
  readonly harbor: boolean;
  /** The arena a match is played in, or `null` for a run through the town */
  readonly arena: TNullable<TArenaWish>;
  /** The make of car a race is run in through it, or `null` for no race */
  readonly racer: TNullable<TVehicleId>;
}

/**
 * How long a piece of the town takes to fade in once it's built, in seconds.
 */
const FADE_IN = 0.6;

/**
 * How many crossings past what the camera shows the town is built, so its edge is never seen.
 */
const BUILD_MARGIN = 1;

/**
 * How much of a hurry the town grows in: as it's played in, as it's only looked around with nothing else going on, or
 * as it catches up with a run that's on, before the player is in it.
 */
export type TGrowthPace = "steady" | "brisk" | "rushed";

/**
 * How long the town may spend growing in a frame, in milliseconds: at least one piece, or the ground of
 * one cell where nothing paints that away from the page, then more while there's time.
 */
const GROW_BUDGET_MS: Readonly<Record<TGrowthPace, number>> = { steady: 4, brisk: 9, rushed: 40 };

/**
 * A crossing built: with every one around it, as a door opened onto it, or just by itself, as someone
 * came near.
 */
export interface TGrowth {
  readonly node: TNode;
  readonly reached: boolean;
}

/**
 * Deals lists out into one, a thing from each at a time.
 *
 * @param lists The lists
 * @returns What they hold, in turns
 */
function inTurns<T>(lists: readonly (readonly T[])[]): T[] {
  const longest = Math.max(0, ...lists.map(list => list.length));

  return Array.from({ length: longest }, (_, at) => lists.flatMap(list => list.slice(at, at + 1))).flat();
}

/**
 * One run's town: the level it grows, and everything placed in it, drawn on a stage of its own.
 * It grows from its seed as the player opens doors, a fragment at a time, and a new run tears it
 * down and builds the next.
 */
export class World {
  readonly stations: Stations;
  readonly perks: PerkMachines;
  readonly box: MysteryBox;
  readonly traps: Traps;
  readonly barricades: Barricades;
  readonly barrels: Barrels;
  readonly fires: Fires;
  readonly cars: Cars;
  readonly driving: Driving;
  readonly carrying: Carrying;
  readonly seeThrough: SeeThrough;
  readonly #stage: Stage;
  readonly #level: Level;
  readonly #growing: TGrowingLevel;
  readonly #plan: TownPlan;
  /** Pieces of the town worked out but not built yet */
  readonly #queue: TFragment[] = [];
  /** Crossings to work out next, nearest those who look at them first: those a door opened come before them */
  #nodes: TNode[] = [];
  /** Crossings a door opened onto, worked out before any the camera shows */
  readonly #reached: TNode[] = [];
  /** The cells everyone last saw, so the town is only looked over again when they change */
  #shown = "";
  /** Every crossing built so far, in order */
  readonly #grown: TGrowth[] = [];
  /** The crossings another device built, which this town follows, or `null` for one that grows by itself */
  #led: TNullable<TGrowth[]> = null;
  /** The crossings another device had built as this town went back to growing by itself, still to be built here */
  #due: TGrowth[] = [];

  /**
   * Starts an empty town, on which the level starts over.
   *
   * @param needs What the town needs from the rest of the game
   */
  constructor(needs: TWorldNeeds) {
    const { scene, seed, level, horde, turn, random, carry } = needs;
    const size = WORLD_CELLS * CELL_TILES;

    this.#growing = createLevel(size, size, SETTINGS.tileSize);
    this.#level = level;
    level.start(this.#growing.level);
    this.#stage = new Stage(scene, CELL_TILES * SETTINGS.tileSize);
    this.stations = new Stations(this.#stage, SETTINGS.tileSize);
    this.perks = new PerkMachines(this.#stage, level.data, turn, needs.stocks);
    this.box = new MysteryBox(this.#stage, level.data, random, turn, needs.box, needs.stocks);
    this.traps = new Traps(this.#stage, level.data, turn, needs.traps, needs.stocks);
    this.barricades = new Barricades(this.#stage, level);
    this.barrels = new Barrels(this.#stage, level);
    this.fires = new Fires(this.#stage, needs.wet, needs.fires);
    this.cars = new Cars(this.#stage, level, turn, this.fires, needs.cars);
    this.driving = new Driving({
      cars: this.cars,
      turn,
      street: () => streetOf(level, this.fixtures, this.fires.wet, area => this.carrying.giving(area)),
      fits: ground => level.groundClear(ground, this.fixtures),
      open: (from, to) => level.openBetween(from, to),
      driven: make => inStock(needs.stock, "vehicle", make),
      ...needs.driving,
    });
    this.carrying = new Carrying(this.#stage, level, horde, turn, carry);
    this.seeThrough = new SeeThrough();
    this.#plan = needs.arena
      ? matchPlan(seed, Art.catalog, needs.stock, needs.arena.players, needs.arena.place)
      : new TownPlan(seed, Art.catalog, needs.stock, needs.harbor, null, needs.racer);

    for (const fragment of this.#plan.start()) {
      this.#add(fragment);
    }

    while (paintNextGround(true)) {
      // All of it now, before the run starts.
    }
  }

  /**
   * The seed the town grows from.
   *
   * @returns The seed
   */
  get seed(): number {
    return this.#plan.seed;
  }

  /**
   * How far the town goes as it stands, in world units. Around a match's arena that's only as far as it's built all the
   * way round: past that it's ragged, and never grows.
   *
   * @returns The box it fills
   */
  get extent(): TBox {
    const { bounds, grid: { tileSize } } = this.#level.data;
    const { arena } = this.#plan;
    const { left, top, right, bottom } = arena ? arenaGround(arena) : bounds;

    return inWorld({ left: Math.max(left, bounds.left), top: Math.max(top, bounds.top), right: Math.min(right, bounds.right), bottom: Math.min(bottom, bounds.bottom) }, tileSize);
  }

  /**
   * Where the boat out of town lies.
   *
   * @returns The harbor, or `null` in a town without one
   */
  get harbor(): TNullable<THarbor> {
    return this.#plan.harbor;
  }

  /**
   * The way a race is run through the town.
   *
   * @returns It, or `null` in a town that isn't raced through
   */
  get course(): TNullable<TCourse> {
    return this.#plan.course;
  }

  /**
   * Where players come into a match.
   *
   * @returns The tiles, with nothing in the way on any
   */
  get spots(): TTile[] {
    return this.#level.clearOf(this.#plan.spots);
  }

  /**
   * Grows the town around the crossings a door joins, now that it's open: what lies past every
   * barricade around them is built over the next frames.
   *
   * @param door The door
   */
  reach(door: TDoor): void {
    for (const node of door.opens ?? []) {
      this.#reached.push(node);
    }
  }

  /**
   * Has the town grow as another device's does from now on, instead of by what's seen and opened here, or by
   * itself again.
   *
   * @param grown What the other device built so far, added to as it builds more, or `null` for by itself
   */
  follow(grown: TNullable<TGrowth[]>): void {
    // What it was told of comes first still, as others may have built it already.
    this.#due = grown ? [] : this.#led?.slice(this.#grown.length) ?? [];
    this.#led = grown;

    if (!grown) {
      const { data: { doors }, state: { open } } = this.#level;

      // So is whatever lies past a door that was opened by then. What's built already isn't built again.
      doors.filter(({ id }) => open.has(id)).forEach(door => this.reach(door));
    }
  }

  /**
   * What everyone who plays along must agree on about the town.
   *
   * @returns Its sections, by name, each only leaning on those before it
   */
  get ledger(): readonly (readonly [string, TLedgerSection])[] {
    return [
      ["growth", this.#growth],
      ["doors", this.#level.doors],
      ["boards", this.#level.boards],
      ["props", this.carrying.ledger],
      ["barrels", this.barrels.ledger],
      ["rides", this.driving.ledger],
      ["cars", this.cars.ledger],
      ["chests", this.stations.ledger],
      ["box", this.box.ledger],
      ["traps", this.traps.ledger],
    ];
  }

  /**
   * The crossings built, in order.
   */
  readonly #growth = ledgerSection<TGrowth>({
    list: () => this.#grown.map((growth, index) => [index, growth]),
    put: (index, growth) => {
      const led = this.#led ?? [];
      const had = led[Number(index)];

      // The town only comes out the same built in the same order.
      if (index === led.length) {
        led.push(growth);
      }
      else if (had && !sameValue(had, growth)) {
        throw new RangeError("The town grew another way");
      }

      return Number(index) < led.length;
    },
  });

  /**
   * Whether there's more of the town to come, of what it was told to grow.
   *
   * @returns Whether there is
   */
  get growing(): boolean {
    return this.#queue.length > 0 || this.#grown.length < (this.#led?.length ?? 0);
  }

  /**
   * Grows the town out past what the players see, a few pieces a frame, fading each in: the
   * crossings a door opened onto first, then those nearest them. Its ground is painted
   * away from the page meanwhile, or else cell by cell before the next piece, since painting it all at
   * once would take a few frames' time. Only the stretch of town near the camera is kept in the scene.
   *
   * @param view What the camera shows, in world units
   * @param views What every player sees
   * @param pace How much of a hurry it's in
   * @param seconds The real time passed
   * @returns Whether the town grew this frame
   */
  update(view: TBox, views: readonly TBox[], pace: TGrowthPace, seconds: number): boolean {
    this.#stage.update(view, seconds);
    this.#extend(views);

    const deadline = performance.now() + GROW_BUDGET_MS[pace];
    let grew = false;

    this.#stage.fadeIn = FADE_IN;

    do {
      if (paintNextGround()) {
        continue;
      }

      const fragment = this.#queue.shift() ?? this.#next();

      if (!fragment) {
        break;
      }

      this.#add(fragment);
      grew = true;
    } while (performance.now() < deadline);

    this.#stage.fadeIn = 0;

    return grew;
  }

  /**
   * Works out the pieces of the next crossing waiting, and hands back the first.
   *
   * @returns The first piece, or `null` once every crossing waiting is built
   */
  #next(): TFragment | null {
    while (this.#queue.length === 0) {
      const growth = this.#led ? this.#led[this.#grown.length] : this.#nextGrowth();

      if (!growth) {
        return null;
      }

      const pieces = growth.reached ? this.#plan.reach(growth.node) : this.#plan.build(growth.node);

      // One that's built already is passed over, unless it's followed, to stay in step.
      if (pieces.length > 0 || this.#led) {
        this.#grown.push(growth);
      }

      this.#queue.push(...pieces);
    }

    return this.#queue.shift() ?? null;
  }

  /**
   * Takes the next crossing waiting: one a door opened onto, or else one that's seen.
   *
   * @returns The crossing, or `null` with none waiting
   */
  #nextGrowth(): TNullable<TGrowth> {
    const due = this.#due.shift();

    if (due) {
      return due;
    }

    const reached = this.#reached.shift();
    const node = reached ?? this.#nodes.shift();

    return node ? { node, reached: reached !== undefined } : null;
  }

  /**
   * Queues every crossing in or near what a player sees not built yet, nearest first and a player at a
   * time, so the town is always there past the screen's edges, however far they walk or zoom out.
   *
   * @param views What every player sees, in world units
   */
  #extend(views: readonly TBox[]): void {
    const size = CELL_TILES * SETTINGS.tileSize;
    const seen = views.map(view => ({ left: Math.floor(view.left / size), top: Math.floor(view.top / size), right: Math.floor(view.right / size), bottom: Math.floor(view.bottom / size) }));
    const shown = seen.map(cells => `${cells.left},${cells.top},${cells.right},${cells.bottom}`).join("|");

    if (shown === this.#shown) {
      return;
    }

    this.#shown = shown;

    this.#nodes = inTurns(seen.map(cells => nodesNear(cells, BUILD_MARGIN)));
  }

  /**
   * Grows the town by a fragment: into the level, then drawn, with its stands, machines, box
   * spots, traps, doors, windows, barrels and props each handed to what shows them.
   *
   * @param fragment The fragment
   */
  #add(fragment: TFragment): void {
    const added = addFragment(this.#growing, fragment, Art.catalog);

    this.#level.grow(added);

    const shown = showFragment(this.#stage, added, SETTINGS.tileSize);
    const barrels = this.barrels.add(added.barrels);

    fragment.paint?.forEach(paint => this.#stage.add(showPaint(paint, SETTINGS.tileSize)));

    this.stations.add(added.stations);
    this.perks.add(added.perks);
    this.box.add(added.boxes);
    this.traps.add(added.traps);
    this.barricades.add(added.doors, added.windows);
    this.fires.add(added.fires);
    this.cars.add(added.props, shown.props);

    // Props that can be carried move, so they're left out of fading: small enough to hide no one.
    const carried = new Set(this.carrying.add(shown.props, new Map(added.barrels.flatMap((index, at) => {
      const piece = barrels[at];

      return piece ? [[index, piece] as const] : [];
    }))));

    this.seeThrough.add(shown.standing.filter(prop => !carried.has(prop)));
  }

  /**
   * Every sign and plaque in the town, shown only near the player.
   *
   * @returns The labels
   */
  get labels(): readonly TLabel[] {
    return [...this.stations.labels, ...this.perks.labels, ...this.box.labels, ...this.traps.labels];
  }

  /**
   * The ground the stands, machines, the box and terminals take up, which blocks the player and
   * where nothing can be set down.
   *
   * @returns Their bases
   */
  get fixtures(): TBox[] {
    return [...this.stations.blockers, ...this.perks.blockers, ...this.box.blockers, ...this.traps.blockers];
  }

  /**
   * Takes the whole town out of the scene.
   */
  dispose(): void {
    this.#stage.clear();
    leaveUnpainted();
  }
}
