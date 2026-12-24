import type { TNullable } from "@eoussama/core";
import type { Scene } from "excalibur";
import type { TPieceLook } from "../art/building";
import type { TWallTier } from "../content/building";
import type { TPieceKind } from "../core/building";
import type { TTile } from "../core/grid";
import type { TLedgerSection } from "../core/ledger";
import type { TOffer } from "../core/stations";
import type { Turn } from "../core/turn";
import type { TBox, TVec } from "../core/vec";
import type { TBreakable } from "./horde";
import type { Level } from "./level";

import { isDefined } from "@eoussama/core";
import { Actor, Color, vec } from "excalibur";

import { drawPiece } from "../art/building";
import { depthAt } from "../art/depth";
import { markerSprite, paintMarkers } from "../art/markers";
import { WEAR_STAGES } from "../art/wear";
import { BUILD_RULES, WALL_TIERS, WALLS } from "../content/building";
import { armsOf, BESIDE, EDGES, edgesOf, mendStep, nextTier, pieceGrounds, pieceHealth, pieceName, piecePrice, rejoined, rowTo, runsAlong, salvageOf, tollOf, upgradePrice } from "../core/building";
import { blockingAhead, setDownSpots, SHAKE, shakeSway, snapTile, wearOf, wearStage } from "../core/carry";
import { tileAt, tileCenter, tilesBox } from "../core/grid";
import { blastDamage } from "../core/hazards";
import { ledgerSection } from "../core/ledger";
import { MOST_SEATS, PerSeat } from "../core/turn";
import { circleTouchesBox, closest, closestInBox, distance, dot, sub } from "../core/vec";
import { inSentence, t } from "../core/words";
import { SETTINGS } from "../settings";
import { keyOf } from "../world/lattice";



/**
 * How opaque the piece shown where it would go is, and the colors of the mark under it: where it can go,
 * where the player is short of points or room, and on a piece to take in hand.
 */
const MARKS = {
  ghost: 0.55,
  depth: -0.44,
  clear: Color.fromHex("#8fe06a"),
  blocked: Color.fromHex("#ff6a4a"),
  piece: Color.fromHex("#e8b923"),
} as const;

/**
 * How squarely the player must walk at a gate to push it open: the cosine of the widest angle off it.
 */
const PUSH = 0.35;

/**
 * A gate or wall the player built.
 */
export interface TPiece {
  readonly tile: TTile;
  readonly gate: boolean;
  /** The seat of whoever built it, and how much longer than most what they build lasts */
  readonly owner: number;
  readonly lasting: number;
  tier: TWallTier;
  /** Whether it runs up and down the screen: a gate always as built, a wall while it joins nothing */
  readonly turned: boolean;
  /** The sides it carries on from, as edge bits */
  edges: number;
  /** Whether it's a gate standing open */
  open: boolean;
  health: number;
  /** Everything paid for it */
  paid: number;
  readonly view: Actor;
  /** How worn it looks */
  stage: number;
  /** Seconds it still shakes from a blow */
  shaking: number;
  /** The strips of ground it stands on, each for zombies to break it at */
  parts: readonly TBreakable[];
}

/**
 * What's true of a piece, which everyone who plays along must agree on. How worn it is comes in steps, so not
 * every blow is news.
 */
type TPieceState = Pick<TPiece, "tile" | "gate" | "owner" | "lasting" | "tier" | "turned" | "edges" | "open" | "paid"> & { readonly worn: number };

/**
 * How many steps a piece wears down in, as told to others.
 */
const WORN_STEPS = 16;

/**
 * Something the player can do about their base where they are or point.
 */
type TJob
  = | { readonly kind: "build"; readonly tile: TTile; readonly turned: boolean; readonly meant: TTile }
    | { readonly kind: "upgrade"; readonly piece: TPiece; readonly tier: TWallTier }
    | { readonly kind: "mend"; readonly piece: TPiece }
    | { readonly kind: "none"; readonly piece: TNullable<TPiece> };

/**
 * Nothing to do.
 */
const IDLE: TJob = { kind: "none", piece: null };

/**
 * A player's hold on their hammer, as one number: 0 with it put away, 1 with a wall up next, and 2 with a gate.
 */
export interface TGrip {
  grip: number;
}

/**
 * What one player is at with their hammer.
 */
interface THammer {
  /** What their walls can be made of, and how much longer they last */
  open: ReadonlySet<TWallTier>;
  lasting: number;
  /** Whether it's out */
  active: boolean;
  /** Whether a gate is up next, rather than a wall */
  gate: boolean;
  job: TJob;
  site: TNullable<TBuildSite>;
  /**
   * While use is held, what it goes on doing from piece to piece, the tile it began on, whether the mouse
   * points the way, and the tiles meant so far, each good for one piece a hold
   */
  sweep: TNullable<{ readonly kind: TJob["kind"]; readonly from: TNullable<TTile>; readonly pointed: boolean; readonly done: Set<string> }>;
  /** Seconds spent on the next step of mending */
  mending: number;
  /** The tile built on last and the one meant, and for how many seconds more a press there does nothing: a double tap never makes a new wall over, or builds two */
  readonly fresh: { keys: readonly string[]; left: number };
}

/**
 * Creates a hammer put away, with nothing to build with yet.
 *
 * @returns The hammer
 */
function createHammer(): THammer {
  return { open: new Set(), lasting: 1, active: false, gate: false, job: IDLE, site: null, sweep: null, mending: 0, fresh: { keys: [], left: 0 } };
}

/**
 * What came of a press or a hold: a piece built, made over, mended a step or taken down, what it cost,
 * and where.
 */
export interface TBuildDone {
  readonly did: "built" | "upgraded" | "mended";
  readonly price: number;
  readonly at: TVec;
}

/**
 * A battered piece near enough to mend.
 */
export interface TMendInReach {
  readonly offer: TOffer;
  readonly distance: number;
  readonly view: Actor;
  readonly piece: TPiece;
}

/**
 * What the builder works from each frame.
 */
export interface TBuildSite {
  /** Where the player stands and the way they face */
  readonly feet: TVec;
  readonly facing: TVec;
  /** Where the mouse points, or `null` without one: then it's the tile ahead */
  readonly pointer: TNullable<TVec>;
  /** The points there are to spend */
  readonly points: number;
  /** Multiplies every price, such as with a perk */
  readonly discount: number;
  /** Other ground nothing goes on, such as stands */
  readonly others: readonly TBox[];
  /** Whether something that moves, such as a zombie, or a defense set down, is on some ground */
  readonly taken: (box: TBox) => boolean;
}

/**
 * What building tells the scene, for sound and effects.
 */
export interface TBuildListeners {
  /** A piece was struck, and held */
  readonly struck: (at: TVec) => void;
  /** A piece broke apart, its bits that color */
  readonly broke: (at: TVec, chips: string) => void;
  /** A gate opened or shut */
  readonly swung: (at: TVec) => void;
}

/**
 * The walls and gates the player builds, a tile at a time, for points. In build mode it shows what goes
 * where they point, builds it, makes a piece over into something tougher, mends it or takes it down.
 * Walls join up on their own. A gate opens as the player walks at it and shuts behind them. Zombies
 * go round if it isn't far, and otherwise break through, the weakest first.
 */
export class Building {
  /** How much harder zombies' blows land on it, by the round */
  might = 1;
  readonly #scene: Scene;
  readonly #level: Level;
  readonly #turn: Turn;
  readonly #on: TBuildListeners;
  readonly #pieces = new Map<string, TPiece>();
  readonly #ghost = new Actor();
  readonly #mark = new Actor({ z: MARKS.depth });
  /** What each player is at with their hammer */
  readonly #hammers: PerSeat<THammer>;

  /**
   * Readies the builder.
   *
   * @param scene The scene pieces are drawn in
   * @param level The level they stand in
   * @param turn Whose turn it is
   * @param on What to call as pieces are struck and broken
   */
  constructor(scene: Scene, level: Level, turn: Turn, on: TBuildListeners) {
    this.#scene = scene;
    this.#level = level;
    this.#turn = turn;
    this.#on = on;
    this.#hammers = new PerSeat(turn, createHammer);
    paintMarkers();
    this.#mark.graphics.use(markerSprite("tile").clone());
    this.#ghost.graphics.opacity = MARKS.ghost;

    for (const actor of [this.#ghost, this.#mark]) {
      actor.graphics.isVisible = false;
      scene.add(actor);
    }
  }

  /**
   * What the player is at with their hammer.
   *
   * @returns It
   */
  get #hammer(): THammer {
    return this.#hammers.now;
  }

  /**
   * Whether the player has anything to build with.
   *
   * @returns Whether they do
   */
  get unlocked(): boolean {
    return this.#hammer.open.size > 0;
  }

  /**
   * What walls can be made of.
   *
   * @returns The makes
   */
  get open(): ReadonlySet<TWallTier> {
    return this.#hammer.open;
  }

  /**
   * Changes what walls can be made of from now on, as dev mode does.
   *
   * @param open The makes
   */
  set open(open: ReadonlySet<TWallTier>) {
    this.#hammer.open = open;
  }

  /**
   * Whether the player is building.
   *
   * @returns Whether they are
   */
  get active(): boolean {
    return this.#hammer.active;
  }

  /**
   * Whether a gate goes up next, rather than a wall.
   *
   * @returns Whether it does
   */
  get gate(): boolean {
    return this.#hammer.gate;
  }

  /**
   * What goes up next: a wall or a gate of the first make.
   *
   * @returns The piece
   */
  get #next(): TPieceKind {
    return { gate: this.#hammer.gate, tier: WALL_TIERS[0] };
  }

  /**
   * Whether the player points at a piece of theirs, which can be taken down.
   *
   * @returns Whether they do
   */
  get removable(): boolean {
    return isDefined(this.#pointed);
  }

  /**
   * The piece the player points at.
   *
   * @returns It, or `null`
   */
  get #pointed(): TNullable<TPiece> {
    return this.#hammer.job.kind === "build" ? null : this.#hammer.job.piece;
  }

  /**
   * What to light up while building: the piece pointed at.
   *
   * @returns Its actor, or `null`
   */
  get view(): TNullable<Actor> {
    return this.#pointed?.view ?? null;
  }

  /**
   * Starts a run with nothing built.
   */
  reset(): void {
    for (const piece of this.#pieces.values()) {
      this.#scene.remove(piece.view);
      this.#level.unbuild(piece.tile);
    }

    this.#pieces.clear();
    this.#hammers.reset();
    this.#hide();
  }

  /**
   * Readies the player's hammer for a run.
   *
   * @param open What their walls can be made of
   * @param lasting How much longer they last, such as for a survivor good at building
   */
  equip(open: ReadonlySet<TWallTier>, lasting: number): void {
    Object.assign(this.#hammer, { open, lasting });
  }

  /**
   * Every piece that stands.
   */
  readonly ledger: TLedgerSection = ledgerSection<TPieceState, number>({
    list: () => [...this.#pieces].map(([key, piece]) => {
      const { tile, gate, owner, lasting, tier, turned, edges, open, paid, health } = piece;

      return [key, { tile, gate, owner, lasting, tier, turned, edges, open, paid, worn: Math.ceil(WORN_STEPS * health / this.#most(piece)) }, health];
    }),
    put: (key, { worn: _, ...state }, health) => {
      this.#make(String(key), state, health);

      return true;
    },
    drop: (key) => {
      const piece = this.#pieces.get(String(key));

      if (piece) {
        this.#forget(piece);
      }
    },
  });

  /**
   * What each player holds of a hammer: whether it's out, and what it builds.
   */
  readonly hammers: TLedgerSection = ledgerSection<Pick<THammer, "active" | "gate">>({
    list: () => Array.from({ length: MOST_SEATS }, (_, seat) => [seat, { active: this.#hammers.of(seat).active, gate: this.#hammers.of(seat).gate }]),
    put: (seat, { active, gate }) => {
      // Whoever plays here takes up and puts away their own, and is put right on that with all they use up.
      if (seat === this.#turn.here) {
        return true;
      }

      this.#turn.as(Number(seat), () => {
        if (this.#hammer.active && !active) {
          this.leave();
        }

        Object.assign(this.#hammer, { active, gate });
      });

      return true;
    },
  });

  /**
   * Has a piece stand as it does on another device.
   *
   * @param key Its tile's key
   * @param state What's true of it there
   * @param health The health it has left
   */
  #make(key: string, state: Omit<TPieceState, "worn">, health: number): void {
    const was = this.#pieces.get(key);
    const same = was?.gate === state.gate && was.turned === state.turned && was.owner === state.owner;

    if (was && !same) {
      this.#forget(was);
    }

    const piece = was && same ? was : { ...state, health, view: new Actor(), stage: 0, shaking: 0, parts: [] };

    if (piece !== was) {
      this.#pieces.set(key, piece);
      this.#scene.add(piece.view);
    }
    else if (health < piece.health) {
      piece.shaking = SHAKE.seconds;
    }

    Object.assign(piece, state, { health, stage: wearStage(health, this.#most(piece), WEAR_STAGES) });
    this.#stand(piece);
  }

  /**
   * Gives a player's hold on their hammer, to tell and to change.
   *
   * @param seat Their seat
   * @returns Their hold
   */
  gripOf(seat: number): TGrip {
    const hammers = this.#hammers;
    const leave = (): void => this.#turn.as(seat, () => this.leave());

    return {
      get grip() {
        const { active, gate } = hammers.of(seat);

        return active ? 1 + Number(gate) : 0;
      },
      set grip(grip) {
        const hammer = hammers.of(seat);

        if (grip === 0) {
          if (hammer.active) {
            leave();
          }
        }
        else {
          Object.assign(hammer, { active: true, gate: grip === 2 });
        }
      },
    };
  }

  /**
   * Takes up the hammer, or puts it away.
   *
   * @returns Whether that could be done
   */
  toggle(): boolean {
    if (this.#hammer.active) {
      this.leave();

      return true;
    }

    this.#hammer.active = this.unlocked;

    return this.#hammer.active;
  }

  /**
   * Puts the hammer away.
   */
  leave(): void {
    Object.assign(this.#hammer, { active: false, sweep: null, mending: 0, job: IDLE });

    if (this.#turn.mine) {
      this.#hide();
    }
  }

  /**
   * Hides what shows where a piece would go.
   */
  #hide(): void {
    this.#ghost.graphics.isVisible = false;
    this.#mark.graphics.isVisible = false;
  }

  /**
   * Turns from building walls to gates, or back.
   */
  switch(): void {
    this.#hammer.gate = !this.#hammer.gate;
    this.#hammer.sweep = null;
  }

  /**
   * Finds what the player would do where they point, and shows it: a faint piece where one would go, or
   * a mark under the piece of theirs they point at.
   *
   * @param site What they stand, face and point at, and have to spend
   */
  aim(site: TBuildSite): void {
    this.#hammer.site = site;

    if (!this.#hammer.active) {
      return;
    }

    this.#hammer.job = this.#jobAt(site);

    // Only whoever builds is shown where it would go.
    if (this.#turn.mine) {
      this.#show(this.#hammer.job);
    }
  }

  /**
   * Shows what the player would do where they point.
   *
   * @param job What
   */
  #show(job: TJob): void {
    const { grid } = this.#level.data;
    const tile = job.kind === "build" ? job.tile : job.piece?.tile;
    const tint = this.#mark.graphics.current;

    this.#ghost.graphics.isVisible = job.kind === "build";
    this.#mark.graphics.isVisible = isDefined(tile);

    if (!isDefined(tile)) {
      return;
    }

    const middle = tileCenter(grid, tile);

    this.#mark.pos = vec(middle.x, middle.y);

    if (tint) {
      tint.tint = job.kind !== "build" ? MARKS.piece : isDefined(this.offer?.blocked) ? MARKS.blocked : MARKS.clear;
    }

    if (job.kind === "build") {
      const look = this.#lookOf(job.tile, this.#next, job.turned);

      drawPiece(this.#ghost, look);
      this.#ghost.pos = vec(middle.x, middle.y);
      this.#ghost.z = depthAt(frontOf(this.#groundsOf(tile, look)));
    }
  }

  /**
   * What the prompt offers while building.
   *
   * @returns The offer, or `null` when not building
   */
  get offer(): TNullable<TOffer> {
    const site = this.#hammer.site;

    if (!this.#hammer.active || !site) {
      return null;
    }

    const job = this.#hammer.job;
    const piece = this.#pointed;
    const shared = { action: "build", scoreGate: 0, switches: this.#hammer.gate ? t("Wall") : t("Gate"), ...(piece && { salvage: salvageOf(piece.paid, piece.health / this.#most(piece)) }) } as const;
    const priced = (label: string, price: number, more: Partial<TOffer> = {}): TOffer => ({ ...shared, label, price, blocked: site.points < price ? "points" : null, ...more });

    switch (job.kind) {
      case "build":
        return priced(pieceName(this.#next), this.#costOf(job, site), this.#occupied(job, site) ? { blocked: "occupied" } : {});

      case "upgrade":
        return priced(WALLS[job.tier].makeOver, this.#costOf(job, site));

      case "mend":
        return priced(repairLabel(job.piece), this.#costOf(job, site), { hold: true });

      case "none":
        return piece
          ? { ...shared, label: pieceName(piece), price: 0, blocked: "whole" }
          : { ...shared, label: pieceName(this.#next), price: this.#priceOf(site), blocked: "noRoom" };
    }
  }

  /**
   * Works where the player points: a press builds, makes a piece over or starts mending it, and holding
   * on goes on with the same from tile to tile, so a whole row goes up in one sweep.
   *
   * @param pressed Whether use was pressed this frame
   * @param held Whether it's held
   * @param seconds The frame time
   * @returns What was done, `"refused"` for a press that couldn't be, or `null` for nothing
   */
  work(pressed: boolean, held: boolean, seconds: number): TNullable<TBuildDone | "refused"> {
    const job = this.#hammer.job;
    const { offer } = this;
    const tile = job.kind === "build" ? job.tile : job.piece?.tile ?? null;
    const key = tile ? keyOf(tile) : "";
    // The magnet can put a piece beside the tile meant, which stays open, so it's the one meant that's done.
    const meant = job.kind === "build" ? keyOf(job.meant) : key;

    this.#hammer.fresh.left -= seconds;

    if (pressed && this.#hammer.fresh.left > 0 && this.#hammer.fresh.keys.includes(meant)) {
      return null;
    }

    if (pressed) {
      this.#hammer.sweep = { kind: job.kind, from: tile, pointed: isDefined(this.#hammer.site && this.#under(this.#hammer.site)), done: new Set() };
      this.#hammer.mending = 0;
    }
    else if (!held) {
      this.#hammer.sweep = null;
    }

    const sweep = this.#hammer.sweep;

    if (!sweep || !offer || job.kind !== sweep.kind) {
      return null;
    }

    if (isDefined(offer.blocked)) {
      return pressed ? "refused" : null;
    }

    if (job.kind === "mend") {
      return this.mend(job.piece, seconds);
    }

    if (sweep.done.has(meant)) {
      return null;
    }

    sweep.done.add(meant);

    switch (job.kind) {
      case "build":
        this.#raise(job.tile, job.turned, offer.price);
        Object.assign(this.#hammer.fresh, { keys: [key, meant], left: BUILD_RULES.fresh });

        return { did: "built", price: offer.price, at: this.#middleOf(job) };

      case "upgrade":
        this.#makeOver(job.piece, job.tier, offer.price);

        return { did: "upgraded", price: offer.price, at: this.#middleOf(job.piece) };

      case "none":
        return null;
    }
  }

  /**
   * Mends a piece, a step at a time, for as long as it's kept at.
   *
   * @param piece The piece
   * @param seconds The frame time
   * @returns The step done, or `null` until one is
   */
  mend(piece: TPiece, seconds: number): TNullable<TBuildDone> {
    const most = this.#most(piece);

    this.#hammer.mending += seconds;

    if (this.#hammer.mending < BUILD_RULES.mend.seconds || piece.health >= most) {
      return null;
    }

    const step = mendStep(piece, piece.health, most, this.#hammer.site?.discount ?? 1);

    this.#hammer.mending = 0;
    piece.health = step.health;
    this.#age(piece);

    return { did: "mended", price: step.price, at: this.#middleOf(piece) };
  }

  /**
   * Stops mending, so the next step starts from nothing.
   */
  rest(): void {
    this.#hammer.mending = 0;
  }

  /**
   * Takes down the piece the player points at.
   *
   * @returns The points it gives back and to whom, whoever built it, and where it stood, or `null` when they
   * point at none
   */
  takeDown(): TNullable<{ readonly points: number; readonly owner: number; readonly at: TVec; readonly chips: string }> {
    const piece = this.removable ? this.#pointed : null;

    if (!piece) {
      return null;
    }

    const points = salvageOf(piece.paid, piece.health / this.#most(piece));

    this.#clear(piece);
    this.#hammer.job = IDLE;

    return { points, owner: piece.owner, at: this.#middleOf(piece), chips: WALLS[piece.tier].chips };
  }

  /**
   * Finds the nearest battered piece by the player to mend, without taking up the hammer.
   *
   * @param feet Where the player stands
   * @param points The points there are to spend
   * @param discount Multiplies the price
   * @returns It, or `null`
   */
  nearest(feet: TVec, points: number, discount: number): TNullable<TMendInReach> {
    const battered = this.#around(feet, BUILD_RULES.mendReach).filter(piece => piece.health < this.#most(piece));
    const found = closest(battered, piece => Math.min(...piece.parts.map(part => distance(feet, closestInBox(feet, part.base)))), BUILD_RULES.mendReach);

    if (!found) {
      return null;
    }

    const { item: piece } = found;
    const price = this.#mendPrice(piece, discount);

    return {
      offer: { action: "mend", label: repairLabel(piece), price, scoreGate: 0, blocked: points < price ? "points" : null, hold: true },
      distance: found.distance,
      view: piece.view,
      piece,
    };
  }

  /**
   * Finds the piece standing in a walker's way, to break through.
   *
   * @param position The walker's middle
   * @param heading The way it heads, a unit vector
   * @param reach How far from its middle a piece can be, to its nearest edge
   * @returns The strip of it in the way, or `null`
   */
  blocking(position: TVec, heading: TVec, reach: number): TNullable<TBreakable> {
    return this.#pieces.size === 0 ? null : blockingAhead(position, heading, reach, this.near(position, reach), part => part.blocks);
  }

  /**
   * Lists the pieces around a point, by the strips of ground they block.
   *
   * @param point The point
   * @param reach How far around it to look
   * @returns The strips, which may lie a little farther
   */
  near(point: TVec, reach: number): TBreakable[] {
    return this.#pieces.size === 0 ? [] : this.#around(point, reach).filter(piece => !piece.open).flatMap(piece => piece.parts);
  }

  /**
   * Lands a zombie's blast on every piece it reaches, harder the nearer it stands.
   *
   * @param center Where the blast is
   * @param radius How far it reaches
   * @param damage What it does to the player at its middle, in health
   */
  blast(center: TVec, radius: number, damage: number): void {
    for (const piece of this.#around(center, radius)) {
      const wear = blastDamage(distance(this.#middleOf(piece), center), radius, damage) / SETTINGS.zombie.damage;

      if (wear > 0) {
        this.#strike(piece, wear);
      }
    }
  }

  /**
   * Opens the gate the player walks at, before they take the step, and shuts those nobody stands in.
   *
   * @param feet Where the player stands
   * @param move The way they walk
   * @param others Where any other players stand
   * @param occupied Whether a zombie stands on some ground
   */
  swing(feet: TVec, move: TVec, others: readonly TVec[], occupied: (box: TBox) => boolean): void {
    const { opens, shuts } = BUILD_RULES.gateReach;

    for (const piece of this.#pieces.values()) {
      const [leaf] = piece.parts;

      if (!piece.gate || !leaf) {
        continue;
      }

      const way = sub(closestInBox(feet, leaf.base), feet);
      const pushed = (): boolean => circleTouchesBox(feet, SETTINGS.player.radius + opens, leaf.base) && dot(way, move) >= PUSH * Math.hypot(way.x, way.y) * Math.hypot(move.x, move.y) && (move.x !== 0 || move.y !== 0);
      const clear = (): boolean => ![feet, ...others].some(at => circleTouchesBox(at, SETTINGS.player.radius + shuts, leaf.base)) && !occupied(leaf.base);

      if (piece.open ? clear() : pushed()) {
        piece.open = !piece.open;
        this.#draw(piece);
        this.#on.swung(this.#middleOf(piece));
      }
    }
  }

  /**
   * Settles the pieces struck lately back where they stand.
   *
   * @param seconds The frame time
   */
  update(seconds: number): void {
    for (const piece of this.#pieces.values()) {
      if (piece.shaking > 0) {
        piece.shaking = Math.max(0, piece.shaking - seconds);
        piece.view.pos.x = this.#middleOf(piece).x + shakeSway(piece.shaking);
      }
    }
  }

  /**
   * Finds what the player would do where they point: about a piece of theirs there, make it over while
   * it's whole or mend it first, or on open ground, build.
   *
   * @param site What they stand, face and point at
   * @returns What
   */
  #jobAt(site: TBuildSite): TJob {
    const { grid } = this.#level.data;
    const { feet, facing } = site;
    const sweep = this.#hammer.sweep;
    const under = this.#under(site);

    // The mouse says exactly where, and a row swept with it holds its line by itself, as the view slides
    // while the player aims.
    if (under) {
      return sweep?.from ? this.#jobInRow(rowTo(sweep.from, under), site) : this.#jobOn(under, site);
    }

    // Drawn out past their reach, it waits for the mouse to come back.
    if (sweep?.pointed) {
      return IDLE;
    }

    // Otherwise it's the tile ahead, drawn into line with what stands there.
    const spots = setDownSpots(feet, facing, SETTINGS.carry.setDown).map(at => tileAt(grid, at));
    const [meant] = spots;
    const piece = meant ? this.#at(meant) : null;

    if (piece) {
      return this.#jobFor(piece);
    }

    const clear = (tile: TTile): boolean => this.#fits(tile, site);
    const ahead = spots.find(clear);

    if (!ahead) {
      return IDLE;
    }

    const { tile } = snapTile(ahead, { clear, placed: at => isDefined(this.#at(at)), wall: at => this.#level.solidAt(tileCenter(grid, at)) }, SETTINGS.carry.magnet);

    return this.#buildAt(tile, facing, meant ?? tile);
  }

  /**
   * Finds the job on a tile pointed at: about the piece there, or to build one.
   *
   * @param tile The tile
   * @param site Where the player is, and what's around
   * @returns The job, idle where there's nothing to do or it's past their reach
   */
  #jobOn(tile: TTile, site: TBuildSite): TJob {
    const { feet, facing } = site;
    const piece = this.#at(tile);

    if (distance(feet, closestInBox(feet, tilesBox(this.#level.data.grid, [tile]))) > BUILD_RULES.reach) {
      return IDLE;
    }

    return piece ? this.#jobFor(piece) : this.#fits(tile, site) ? this.#buildAt(tile, facing, tile) : IDLE;
  }

  /**
   * Finds the next job in a row being swept: the first tile of it still to do that can be, and paid for, so
   * none is passed over, however fast it's drawn out, and one a zombie stood on is seen to once it's off it.
   * Mending takes a while, so that stays on what they point at.
   *
   * @param row The row, from where it began to where it's pointed
   * @param site Where the player is, what's around, and the points to spend
   * @returns The job, or, with nothing in the row they can do, what's where they point
   */
  #jobInRow(row: readonly TTile[], site: TBuildSite): TJob {
    for (const tile of row.filter(each => !this.#hammer.sweep?.done.has(keyOf(each)))) {
      const job = this.#jobOn(tile, site);

      if (job.kind !== this.#hammer.sweep?.kind || this.#costOf(job, site) > site.points) {
        continue;
      }

      if (job.kind === "upgrade" || (job.kind === "build" && !this.#occupied(job, site))) {
        return job;
      }
    }

    const end = row.at(-1);

    return end ? this.#jobOn(end, site) : IDLE;
  }

  /**
   * Finds what there is to do about a piece: mend it, or, whole, make it over into the next make.
   *
   * @param piece The piece
   * @returns The job
   */
  #jobFor(piece: TPiece): TJob {
    const tier = nextTier(piece.tier, this.#hammer.open);

    return piece.health < this.#most(piece) ? { kind: "mend", piece } : tier ? { kind: "upgrade", piece, tier } : { kind: "none", piece };
  }

  /**
   * Finds the tile the mouse points at, close enough to build on.
   *
   * @param site Where the player stands and what they point at
   * @param site.feet Where they stand
   * @param site.pointer Where the mouse points
   * @returns The tile, or `null` without one in reach
   */
  #under({ feet, pointer }: TBuildSite): TNullable<TTile> {
    return pointer && distance(pointer, feet) <= BUILD_RULES.reach ? tileAt(this.#level.data.grid, pointer) : null;
  }

  /**
   * Readies building on a tile, lined up with what's around it.
   *
   * @param tile The tile
   * @param facing The way the player faces
   * @param meant The tile they face or point at, which the magnet may have drawn it from
   * @returns The job
   */
  #buildAt(tile: TTile, facing: TVec, meant: TTile): TJob {
    return { kind: "build", tile, turned: this.#turnedAt(tile, facing), meant };
  }

  /**
   * Finds which way a new piece on a tile would run: in line with what's around it.
   *
   * @param tile The tile
   * @param facing The way the player faces
   * @returns Whether it would run up and down the screen
   */
  #turnedAt(tile: TTile, facing: TVec): boolean {
    return runsAlong(edgesOf(tile, beside => isDefined(this.#at(beside))), facing);
  }

  /**
   * Checks whether a piece could go on a tile: its ground clear, nothing between it and the player, such
   * as a wall or a barricade not paid for yet, and nobody walled in by it or by what joins it.
   *
   * @param tile The tile
   * @param site Where the player is, and the other ground nothing goes on
   * @returns Whether it could
   */
  #fits(tile: TTile, site: TBuildSite): boolean {
    const { grid } = this.#level.data;

    if (!this.#level.clearBetween(site.feet, tileCenter(grid, tile))) {
      return false;
    }

    const look = this.#lookOf(tile, this.#next, this.#turnedAt(tile, site.facing));

    return this.#groundsOf(tile, look).every(ground => this.#level.groundClear(ground, site.others))
      && !this.#groundsWith(tile, look).some(ground => circleTouchesBox(site.feet, SETTINGS.player.radius, ground));
  }

  /**
   * Checks whether a zombie or a defense stands where a piece would go.
   *
   * @param job Where it would go
   * @param job.tile The tile
   * @param job.turned Whether it would run up and down the screen
   * @param site What's around
   * @returns Whether one does
   */
  #occupied({ tile, turned }: { readonly tile: TTile; readonly turned: boolean }, site: TBuildSite): boolean {
    return this.#groundsWith(tile, this.#lookOf(tile, this.#next, turned)).some(ground => site.taken(ground));
  }

  /**
   * Lists the ground a new piece would block, and that of the pieces beside it, which reach out to join
   * it.
   *
   * @param tile The new piece's tile
   * @param look How it would stand
   * @returns The strips of ground
   */
  #groundsWith(tile: TTile, look: TPieceLook): TBox[] {
    const beside = BESIDE.flatMap(({ edge, dx, dy }) => {
      const piece = (look.edges & edge) !== 0 ? this.#at({ x: tile.x + dx, y: tile.y + dy }) : null;

      return piece && !piece.gate ? this.#groundsOf(piece.tile, { ...piece, edges: this.#sidesOf(piece, opposite(edge)) }) : [];
    });

    return [...this.#groundsOf(tile, look), ...beside];
  }

  /**
   * Finds the ground a piece on a tile blocks.
   *
   * @param tile The tile
   * @param look How it stands
   * @returns The strips of ground
   */
  #groundsOf(tile: TTile, look: Pick<TPieceLook, "gate" | "edges" | "turned">): TBox[] {
    return pieceGrounds(tilesBox(this.#level.data.grid, [tile]), armsFor(look));
  }

  /**
   * Finds how a piece on a tile would stand: joined to the pieces around it that carry on its way.
   *
   * @param tile The tile
   * @param kind The piece
   * @param kind.gate Whether it's a gate
   * @param kind.tier What it's made of
   * @param turned Whether it runs up and down the screen with nothing to join
   * @returns How it stands
   */
  #lookOf(tile: TTile, { gate, tier }: TPieceKind, turned: boolean): TPieceLook {
    const edges = edgesOf(tile, (beside) => {
      const other = this.#at(beside);

      // A gate only joins what stands at its ends.
      return isDefined(other) && (!other.gate || (beside.x === tile.x) === other.turned) && (!gate || (beside.x === tile.x) === turned);
    });

    return { tier, gate, edges, turned, open: false };
  }

  /**
   * Builds a piece.
   *
   * @param tile Where
   * @param turned Whether it runs up and down the screen with nothing to join
   * @param paid What it cost
   */
  #raise(tile: TTile, turned: boolean, paid: number): void {
    const view = new Actor();
    const look = this.#lookOf(tile, this.#next, turned);
    const { lasting } = this.#hammer;
    const piece: TPiece = { tile, owner: this.#turn.seat, lasting, ...look, health: pieceHealth(look, lasting), paid, view, stage: 0, shaking: 0, parts: [] };

    this.#pieces.set(keyOf(tile), piece);
    this.#scene.add(view);
    this.#refresh(tile);
  }

  /**
   * Makes a piece over into something tougher, whole again.
   *
   * @param piece The piece
   * @param tier What it's made over into
   * @param paid What it cost
   */
  #makeOver(piece: TPiece, tier: TWallTier, paid: number): void {
    piece.tier = tier;
    piece.paid += paid;
    piece.health = this.#most(piece);
    piece.stage = 0;
    this.#draw(piece);
  }

  /**
   * Takes a piece away, and has those that joined it let go of it.
   *
   * @param piece The piece
   */
  #clear(piece: TPiece): void {
    this.#forget(piece);
    this.#refresh(piece.tile);
  }

  /**
   * Takes a piece away.
   *
   * @param piece The piece
   */
  #forget(piece: TPiece): void {
    this.#pieces.delete(keyOf(piece.tile));
    this.#scene.remove(piece.view);
    this.#level.unbuild(piece.tile);
  }

  /**
   * Finds the sides a piece carries on from with what stands beside it now. One that would turn over
   * something else on its tile, such as a barrel or a stand, stays as it is.
   *
   * @param piece The piece
   * @param coming The side something new joins it on, or none
   * @returns The sides
   */
  #sidesOf(piece: TPiece, coming: number): number {
    const edges = rejoined(piece.edges, this.#lookOf(piece.tile, piece, piece.turned).edges, coming, piece.turned);
    const clear = this.#groundsOf(piece.tile, { ...piece, edges }).every(ground => this.#level.groundClear(ground, this.#hammer.site?.others ?? [], piece.tile));

    return clear ? edges : piece.edges;
  }

  /**
   * Works out how the piece just built on a tile, if it wasn't one just gone, and those beside it join up
   * again.
   *
   * @param tile The tile
   */
  #refresh(tile: TTile): void {
    const built = this.#at(tile);

    for (const { edge, dx, dy } of [{ edge: 0, dx: 0, dy: 0 }, ...BESIDE]) {
      const piece = this.#at({ x: tile.x + dx, y: tile.y + dy });

      if (piece) {
        piece.edges = this.#sidesOf(piece, built && (built.edges & edge) !== 0 ? opposite(edge) : 0);
        this.#stand(piece);
      }
    }
  }

  /**
   * Has a piece stand on the ground its sides take up.
   *
   * @param piece The piece
   */
  #stand(piece: TPiece): void {
    piece.parts = this.#groundsOf(piece.tile, piece).map(ground => ({ base: ground, blocks: ground, placed: true, struck: (amount: number) => this.#strike(piece, amount * this.might) }));
    this.#draw(piece);
  }

  /**
   * Draws a piece as it stands now, and tells the level what it blocks.
   *
   * @param piece The piece
   */
  #draw(piece: TPiece): void {
    const middle = this.#middleOf(piece);
    const boxes = piece.parts.map(part => part.blocks);

    drawPiece(piece.view, piece, piece.stage);
    piece.view.pos = vec(middle.x, middle.y);
    piece.view.z = depthAt(frontOf(boxes));
    this.#level.build({ tile: piece.tile, boxes, solid: !piece.open, toll: tollOf(piece, piece.health / this.#most(piece)) });
  }

  /**
   * Shows a piece as worn as the health it has left. Zombies weigh their way afresh as it turns for the
   * worse, not at every blow.
   *
   * @param piece The piece
   */
  #age(piece: TPiece): void {
    const stage = wearStage(piece.health, this.#most(piece), WEAR_STAGES);

    if (stage !== piece.stage) {
      piece.stage = stage;
      this.#draw(piece);
    }
  }

  /**
   * Lands a blow on a piece: it shakes, and once it has nothing left it breaks.
   *
   * @param piece The piece
   * @param amount How much the blow takes
   */
  #strike(piece: TPiece, amount: number): void {
    // How much it takes is for whoever runs the game to say.
    if (piece.health <= 0 || this.#turn.follows) {
      return;
    }

    const worn = wearOf(piece.health, amount);
    const at = this.#middleOf(piece);

    piece.health = worn.health;

    if (worn.broken) {
      this.#clear(piece);
      this.#on.broke(at, WALLS[piece.tier].chips);

      return;
    }

    piece.shaking = SHAKE.seconds;
    this.#age(piece);
    this.#on.struck(at);
  }

  /**
   * Gets a piece's health when whole.
   *
   * @param piece The piece
   * @returns The health
   */
  #most(piece: TPiece): number {
    return pieceHealth(piece, piece.lasting);
  }

  /**
   * Gets what a job costs: all of it, or the next step of mending.
   *
   * @param job The job
   * @param site What makes it cheaper
   * @returns The price
   */
  #costOf(job: TJob, site: TBuildSite): number {
    switch (job.kind) {
      case "build":
        return this.#priceOf(site);

      case "upgrade":
        return upgradePrice(job.piece, job.tier, this.#pieces.size - 1, site.discount);

      case "mend":
        return this.#mendPrice(job.piece, site.discount);

      case "none":
        return 0;
    }
  }

  /**
   * Gets what the next wall or gate costs.
   *
   * @param site What makes it cheaper
   * @returns The price
   */
  #priceOf(site: TBuildSite): number {
    return piecePrice(this.#next, this.#pieces.size, site.discount);
  }

  /**
   * Gets what the next step of mending a piece costs.
   *
   * @param piece The piece
   * @param discount Multiplies it
   * @returns The price
   */
  #mendPrice(piece: TPiece, discount: number): number {
    return mendStep(piece, piece.health, this.#most(piece), discount).price;
  }

  /**
   * Finds the piece on a tile.
   *
   * @param tile The tile
   * @returns The piece, or `null`
   */
  #at(tile: TTile): TNullable<TPiece> {
    return this.#pieces.get(keyOf(tile)) ?? null;
  }

  /**
   * Lists the pieces on the tiles around a point.
   *
   * @param point The point
   * @param reach How far around it to look
   * @returns The pieces
   */
  #around(point: TVec, reach: number): TPiece[] {
    const { grid } = this.#level.data;
    const first = tileAt(grid, { x: point.x - reach, y: point.y - reach });
    const last = tileAt(grid, { x: point.x + reach, y: point.y + reach });
    const found: TPiece[] = [];

    // Every zombie a wall holds up asks this each frame, so it looks at the tiles in reach, not at every piece.
    for (let y = first.y; y <= last.y; y++) {
      for (let x = first.x; x <= last.x; x++) {
        const piece = this.#at({ x, y });

        if (piece) {
          found.push(piece);
        }
      }
    }

    return found;
  }

  /**
   * Finds the middle of a piece's tile.
   *
   * @param piece The piece
   * @param piece.tile Its tile
   * @returns The middle
   */
  #middleOf({ tile }: Pick<TPiece, "tile">): TVec {
    return tileCenter(this.#level.data.grid, tile);
  }
}

/**
 * Gets what the prompts call mending a piece.
 *
 * @param piece The piece
 * @returns The label
 */
function repairLabel(piece: TPieceKind): string {
  return t("Repair {name}", { name: inSentence(pieceName(piece)) });
}

/**
 * Finds the side facing back from the next tile over.
 *
 * @param edge A side, as an edge bit
 * @returns The side across from it
 */
function opposite(edge: number): number {
  return edge === EDGES.up || edge === EDGES.right ? edge << 2 : edge >> 2;
}

/**
 * Finds the ways a piece reaches: a gate always straight across its tile.
 *
 * @param look How it stands
 * @param look.gate Whether it's a gate
 * @param look.edges The sides it carries on from
 * @param look.turned Whether it runs up and down the screen
 * @returns The ways, as edge bits
 */
function armsFor({ gate, edges, turned }: Pick<TPieceLook, "gate" | "edges" | "turned">): number {
  return armsOf(gate ? 0 : edges, turned);
}

/**
 * Finds the front edge of the ground a piece stands on, which it's drawn at the depth of.
 *
 * @param grounds The strips it stands on
 * @returns The lowest on the screen, in world units
 */
function frontOf(grounds: readonly TBox[]): number {
  return Math.max(...grounds.map(ground => ground.bottom));
}
