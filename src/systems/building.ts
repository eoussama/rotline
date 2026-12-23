import type { TNullable } from "@eoussama/core";
import type { Scene } from "excalibur";
import type { TPieceLook } from "../art/building";
import type { TWallTier } from "../content/building";
import type { TTile } from "../core/grid";
import type { TOffer } from "../core/stations";
import type { TBox, TVec } from "../core/vec";
import type { TBreakable } from "./horde";
import type { Level } from "./level";

import { isDefined } from "@eoussama/core";
import { Actor, Color, vec } from "excalibur";

import { drawPiece } from "../art/building";
import { depthAt } from "../art/depth";
import { markerSprite, paintMarkers } from "../art/markers";
import { WEAR_STAGES } from "../art/wear";
import { BUILD_RULES, WALLS } from "../content/building";
import { armsOf, EDGES, edgesOf, lineTo, mendStep, nextTier, pieceGrounds, pieceHealth, piecePrice, runsAlong, salvageOf, tollOf, upgradePrice } from "../core/building";
import { blockingAhead, setDownSpots, SHAKE, shakeSway, snapTile, wearOf, wearStage } from "../core/carry";
import { tileAt, tileCenter, tilesBox } from "../core/grid";
import { blastDamage } from "../core/hazards";
import { boxesOverlap, boxMiddle, circleTouchesBox, closestInBox, distance, dot, sub } from "../core/vec";
import { SETTINGS } from "../settings";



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
 * Something the player can do about their base where they are or point.
 */
type TJob
  = | { readonly kind: "build"; readonly tile: TTile; readonly turned: boolean }
    | { readonly kind: "upgrade"; readonly piece: TPiece; readonly tier: TWallTier }
    | { readonly kind: "mend"; readonly piece: TPiece }
    | { readonly kind: "none"; readonly piece: TNullable<TPiece> };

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
  readonly #on: TBuildListeners;
  readonly #pieces = new Map<string, TPiece>();
  readonly #ghost = new Actor();
  readonly #mark = new Actor({ z: MARKS.depth });
  /** What walls can be made of, and how much longer they last */
  #open: ReadonlySet<TWallTier> = new Set();
  #lasting = 1;
  #active = false;
  /** Whether a gate is up next, rather than a wall */
  #gate = false;
  #job: TJob = { kind: "none", piece: null };
  #site: TNullable<TBuildSite> = null;
  /** While use is held, what it goes on doing from piece to piece, the tile it began on, and the last it was done on */
  #sweep: TNullable<{ readonly kind: TJob["kind"]; readonly from: TNullable<TTile>; last: string }> = null;
  /** Seconds spent on the next step of mending */
  #mending = 0;
  /** The tile built on last, and for how many seconds more a press there does nothing: a double tap never makes a new wall over */
  readonly #fresh = { key: "", left: 0 };

  /**
   * Readies the builder.
   *
   * @param scene The scene pieces are drawn in
   * @param level The level they stand in
   * @param on What to call as pieces are struck and broken
   */
  constructor(scene: Scene, level: Level, on: TBuildListeners) {
    this.#scene = scene;
    this.#level = level;
    this.#on = on;
    paintMarkers();
    this.#mark.graphics.use(markerSprite("tile").clone());
    this.#ghost.graphics.opacity = MARKS.ghost;

    for (const actor of [this.#ghost, this.#mark]) {
      actor.graphics.isVisible = false;
      scene.add(actor);
    }
  }

  /**
   * Whether the player has anything to build with.
   *
   * @returns Whether they do
   */
  get unlocked(): boolean {
    return this.#open.size > 0;
  }

  /**
   * Whether the player is building.
   *
   * @returns Whether they are
   */
  get active(): boolean {
    return this.#active;
  }

  /**
   * Whether a gate goes up next, rather than a wall.
   *
   * @returns Whether it does
   */
  get gate(): boolean {
    return this.#gate;
  }

  /**
   * Whether the player points at a piece of theirs, which can be taken down.
   *
   * @returns Whether they do
   */
  get removable(): boolean {
    return this.#active && isDefined(this.#pointed);
  }

  /**
   * The piece the player points at.
   *
   * @returns It, or `null`
   */
  get #pointed(): TNullable<TPiece> {
    return this.#job.kind === "build" ? null : this.#job.piece;
  }

  /**
   * What to light up while building: the piece pointed at.
   *
   * @returns Its actor, or `null`
   */
  get view(): TNullable<Actor> {
    return this.#active ? this.#pointed?.view ?? null : null;
  }

  /**
   * Starts a run with nothing built.
   *
   * @param open What walls can be made of
   * @param lasting How much longer they last, such as for a survivor good at building
   */
  reset(open: ReadonlySet<TWallTier>, lasting: number): void {
    for (const piece of this.#pieces.values()) {
      this.#scene.remove(piece.view);
      this.#level.unbuild(piece.tile);
    }

    this.#pieces.clear();
    this.#open = open;
    this.#lasting = lasting;
    this.#gate = false;
    this.leave();
  }

  /**
   * Takes up the hammer, or puts it away.
   *
   * @returns Whether that could be done
   */
  toggle(): boolean {
    if (this.#active) {
      this.leave();

      return true;
    }

    this.#active = this.unlocked;

    return this.#active;
  }

  /**
   * Puts the hammer away.
   */
  leave(): void {
    this.#active = false;
    this.#sweep = null;
    this.#mending = 0;
    this.#job = { kind: "none", piece: null };
    this.#ghost.graphics.isVisible = false;
    this.#mark.graphics.isVisible = false;
  }

  /**
   * Turns from building walls to gates, or back.
   */
  switch(): void {
    this.#gate = !this.#gate;
    this.#sweep = null;
  }

  /**
   * Finds what the player would do where they point, and shows it: a faint piece where one would go, or
   * a mark under the piece of theirs they point at.
   *
   * @param site What they stand, face and point at, and have to spend
   */
  aim(site: TBuildSite): void {
    this.#site = site;

    if (!this.#active) {
      return;
    }

    this.#job = this.#jobAt(site);

    const { grid } = this.#level.data;
    const job = this.#job;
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
      const look = this.#lookOf(job.tile, "wood", this.#gate, job.turned);

      drawPiece(this.#ghost, look);
      this.#ghost.pos = vec(middle.x, middle.y);
      this.#ghost.z = depthAt(frontOf(pieceGrounds(tilesBox(grid, [tile]), armsFor(look))));
    }
  }

  /**
   * What the prompt offers while building.
   *
   * @returns The offer, or `null` when not building
   */
  get offer(): TNullable<TOffer> {
    const site = this.#site;

    if (!this.#active || !site) {
      return null;
    }

    const job = this.#job;
    const piece = this.#pointed;
    const shared = { action: "build", scoreGate: 0, switches: this.#gate ? "Wall" : "Gate", ...(piece && { salvage: salvageOf(piece.paid, piece.health / this.#most(piece)) }) } as const;
    const priced = (label: string, price: number, more: Partial<TOffer> = {}): TOffer => ({ ...shared, label, price, blocked: site.points < price ? "points" : null, ...more });

    switch (job.kind) {
      case "build":
        return priced(WALLS.wood[this.#gate ? "gate" : "wall"], this.#priceOf(site), this.#occupied(job, site) ? { blocked: "occupied" } : {});

      case "upgrade":
        return priced(`Make it ${job.tier}`, upgradePrice(job.piece, job.tier, this.#pieces.size - 1, site.discount));

      case "mend":
        return priced(`Repair ${WALLS[job.piece.tier][job.piece.gate ? "gate" : "wall"].toLowerCase()}`, this.#mendPrice(job.piece, site), { hold: true });

      case "none":
        return piece
          ? { ...shared, label: WALLS[piece.tier][piece.gate ? "gate" : "wall"], price: 0, blocked: "whole" }
          : { ...shared, label: WALLS.wood[this.#gate ? "gate" : "wall"], price: this.#priceOf(site), blocked: "noRoom" };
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
    const job = this.#job;
    const { offer } = this;
    const tile = job.kind === "build" ? job.tile : job.piece?.tile ?? null;
    const key = tile ? keyOf(tile) : "";

    this.#fresh.left -= seconds;

    if (pressed && this.#fresh.left > 0 && this.#fresh.key === key) {
      return null;
    }

    if (pressed) {
      this.#sweep = { kind: job.kind, from: tile, last: "" };
      this.#mending = 0;
    }
    else if (!held) {
      this.#sweep = null;
    }

    const sweep = this.#sweep;

    if (!sweep || !offer || job.kind !== sweep.kind) {
      return null;
    }

    if (isDefined(offer.blocked)) {
      return pressed ? "refused" : null;
    }

    if (job.kind === "mend") {
      return this.mend(job.piece, seconds);
    }

    if (sweep.last === key) {
      return null;
    }

    sweep.last = key;

    switch (job.kind) {
      case "build":
        this.#raise(job.tile, job.turned, offer.price);
        Object.assign(this.#fresh, { key, left: BUILD_RULES.fresh });

        return { did: "built", price: offer.price, at: this.#middle(job.tile) };

      case "upgrade":
        this.#makeOver(job.piece, job.tier, offer.price);

        return { did: "upgraded", price: offer.price, at: this.#middle(job.piece.tile) };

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

    this.#mending += seconds;

    if (this.#mending < BUILD_RULES.mend.seconds || piece.health >= most) {
      return null;
    }

    const step = mendStep(piece, piece.health, most, this.#site?.discount ?? 1);

    this.#mending = 0;
    piece.health = step.health;
    this.#age(piece);

    return { did: "mended", price: step.price, at: this.#middle(piece.tile) };
  }

  /**
   * Stops mending, so the next step starts from nothing.
   */
  rest(): void {
    this.#mending = 0;
  }

  /**
   * Takes down the piece the player points at.
   *
   * @returns The points it gives back and where it stood, or `null` when they point at none
   */
  takeDown(): TNullable<{ readonly points: number; readonly at: TVec; readonly chips: string }> {
    const piece = this.removable ? this.#pointed : null;

    if (!piece) {
      return null;
    }

    const points = salvageOf(piece.paid, piece.health / this.#most(piece));

    this.#clear(piece);
    this.#job = { kind: "none", piece: null };

    return { points, at: this.#middle(piece.tile), chips: WALLS[piece.tier].chips };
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
    let best: TNullable<TMendInReach> = null;

    for (const piece of this.#around(feet, BUILD_RULES.mendReach)) {
      const gap = Math.min(...piece.parts.map(part => distance(feet, closestInBox(feet, part.base))));

      if (gap <= BUILD_RULES.mendReach && piece.health < this.#most(piece) && (!best || gap < best.distance)) {
        const { price } = mendStep(piece, piece.health, this.#most(piece), discount);

        best = {
          offer: { action: "mend", label: `Repair ${WALLS[piece.tier][piece.gate ? "gate" : "wall"].toLowerCase()}`, price, scoreGate: 0, blocked: points < price ? "points" : null, hold: true },
          distance: gap,
          view: piece.view,
          piece,
        };
      }
    }

    return best;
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
      const wear = blastDamage(distance(this.#middle(piece.tile), center), radius, damage) / SETTINGS.zombie.damage;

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
   * @param occupied Whether a zombie stands on some ground
   */
  swing(feet: TVec, move: TVec, occupied: (box: TBox) => boolean): void {
    const { opens, shuts } = BUILD_RULES.gateReach;

    for (const piece of this.#pieces.values()) {
      const [leaf] = piece.parts;

      if (!piece.gate || !leaf) {
        continue;
      }

      const way = sub(closestInBox(feet, leaf.base), feet);
      const pushed = circleTouchesBox(feet, SETTINGS.player.radius + opens, leaf.base) && dot(way, move) >= PUSH * Math.hypot(way.x, way.y) * Math.hypot(move.x, move.y) && (move.x !== 0 || move.y !== 0);
      const clear = !circleTouchesBox(feet, SETTINGS.player.radius + shuts, leaf.base) && !occupied(leaf.base);

      if (piece.open ? clear : pushed) {
        piece.open = !piece.open;
        this.#show(piece);
        this.#on.swung(this.#middle(piece.tile));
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
        piece.view.pos.x = this.#middle(piece.tile).x + shakeSway(piece.shaking);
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
    const { feet, facing, pointer } = site;
    const from = this.#sweep?.from;
    const under = pointer && distance(pointer, feet) <= BUILD_RULES.reach ? tileAt(grid, pointer) : null;
    // The view slides as the player aims, so a row swept with the mouse holds its line by itself.
    const pointed = under && from ? lineTo(from, under) : under;
    const spots = setDownSpots(feet, facing, SETTINGS.carry.setDown).map(at => tileAt(grid, at));
    const meant = pointed ?? spots[0];
    const piece = meant ? this.#at(meant) : null;

    if (piece) {
      const tier = nextTier(piece.tier, this.#open);

      return piece.health < this.#most(piece) ? { kind: "mend", piece } : tier ? { kind: "upgrade", piece, tier } : { kind: "none", piece };
    }

    const clear = (tile: TTile): boolean => this.#fits(tile, site);

    // The mouse says exactly where; otherwise it's the tile ahead, drawn into line with what stands there.
    if (pointed) {
      return clear(pointed) ? this.#buildAt(pointed, facing) : { kind: "none", piece: null };
    }

    const ahead = spots.find(clear);

    if (!ahead) {
      return { kind: "none", piece: null };
    }

    const { tile } = snapTile(ahead, { clear, placed: at => isDefined(this.#at(at)), wall: at => this.#level.solidAt(tileCenter(grid, at)) }, SETTINGS.carry.magnet);

    return this.#buildAt(tile, facing);
  }

  /**
   * Readies building on a tile, lined up with what's around it.
   *
   * @param tile The tile
   * @param facing The way the player faces
   * @returns The job
   */
  #buildAt(tile: TTile, facing: TVec): TJob {
    return { kind: "build", tile, turned: runsAlong(edgesOf(tile, beside => isDefined(this.#at(beside))), facing) };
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

    const turned = runsAlong(edgesOf(tile, beside => isDefined(this.#at(beside))), site.facing);
    const look = this.#lookOf(tile, "wood", this.#gate, turned);

    return pieceGrounds(tilesBox(grid, [tile]), armsFor(look)).every(ground => this.#level.groundClear(ground, site.others))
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
    return this.#groundsWith(tile, this.#lookOf(tile, "wood", this.#gate, turned)).some(ground => site.taken(ground));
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
    const { grid } = this.#level.data;
    const beside = [EDGES.up, EDGES.right, EDGES.down, EDGES.left].flatMap((edge) => {
      const piece = (look.edges & edge) !== 0 ? this.#at(stepTo(tile, edge)) : null;

      return piece && !piece.gate ? pieceGrounds(tilesBox(grid, [piece.tile]), armsOf(piece.edges | opposite(edge), piece.turned)) : [];
    });

    return [...pieceGrounds(tilesBox(grid, [tile]), armsFor(look)), ...beside];
  }

  /**
   * Finds how a piece on a tile would stand: joined to the pieces around it that carry on its way.
   *
   * @param tile The tile
   * @param tier What it's made of
   * @param gate Whether it's a gate
   * @param turned Whether it runs up and down the screen with nothing to join
   * @returns How it stands
   */
  #lookOf(tile: TTile, tier: TWallTier, gate: boolean, turned: boolean): TPieceLook {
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
    const kind = { gate: this.#gate, tier: "wood" } as const;
    const piece: TPiece = { tile, ...kind, turned, edges: 0, open: false, health: pieceHealth(kind, this.#lasting), paid, view, stage: 0, shaking: 0, parts: [] };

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
    this.#show(piece);
  }

  /**
   * Takes a piece away, and has those that joined it stand on their own again.
   *
   * @param piece The piece
   */
  #clear(piece: TPiece): void {
    this.#pieces.delete(keyOf(piece.tile));
    this.#scene.remove(piece.view);
    this.#level.unbuild(piece.tile);
    this.#refresh(piece.tile);
  }

  /**
   * Works out how the piece on a tile and those beside it join up again.
   *
   * @param tile The tile
   */
  #refresh(tile: TTile): void {
    for (const at of [tile, ...[EDGES.up, EDGES.right, EDGES.down, EDGES.left].map(edge => stepTo(tile, edge))]) {
      const piece = this.#at(at);

      if (piece) {
        const { edges } = this.#lookOf(piece.tile, piece.tier, piece.gate, piece.turned);
        const box = tilesBox(this.#level.data.grid, [piece.tile]);

        piece.edges = edges;
        piece.parts = pieceGrounds(box, armsFor(piece)).map(ground => ({ base: ground, blocks: ground, placed: true, struck: (amount: number) => this.#strike(piece, amount * this.might) }));
        this.#show(piece);
      }
    }
  }

  /**
   * Draws a piece as it stands now, and tells the level what it blocks.
   *
   * @param piece The piece
   */
  #show(piece: TPiece): void {
    const middle = this.#middle(piece.tile);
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
      this.#show(piece);
    }
  }

  /**
   * Lands a blow on a piece: it shakes, and once it has nothing left it breaks.
   *
   * @param piece The piece
   * @param amount How much the blow takes
   */
  #strike(piece: TPiece, amount: number): void {
    if (piece.health <= 0) {
      return;
    }

    const worn = wearOf(piece.health, amount);
    const at = this.#middle(piece.tile);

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
    return pieceHealth(piece, this.#lasting);
  }

  /**
   * Gets what the next wall or gate costs.
   *
   * @param site What makes it cheaper
   * @returns The price
   */
  #priceOf(site: TBuildSite): number {
    return piecePrice({ gate: this.#gate, tier: "wood" }, this.#pieces.size, site.discount);
  }

  /**
   * Gets what the next step of mending a piece costs.
   *
   * @param piece The piece
   * @param site What makes it cheaper
   * @returns The price
   */
  #mendPrice(piece: TPiece, site: TBuildSite): number {
    return mendStep(piece, piece.health, this.#most(piece), site.discount).price;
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
    const area = { left: point.x - reach, top: point.y - reach, right: point.x + reach, bottom: point.y + reach };

    return [...this.#pieces.values()].filter(piece => boxesOverlap(area, tilesBox(grid, [piece.tile])));
  }

  /**
   * Finds the middle of a tile.
   *
   * @param tile The tile
   * @returns Its middle
   */
  #middle(tile: TTile): TVec {
    return boxMiddle(tilesBox(this.#level.data.grid, [tile]));
  }
}

/**
 * Names a tile.
 *
 * @param tile The tile
 * @returns Its name
 */
function keyOf(tile: TTile): string {
  return `${tile.x},${tile.y}`;
}

/**
 * Finds the tile on one side of another.
 *
 * @param tile The tile
 * @param edge The side, as an edge bit
 * @returns The tile there
 */
function stepTo(tile: TTile, edge: number): TTile {
  return { x: tile.x + (edge === EDGES.right ? 1 : 0) - (edge === EDGES.left ? 1 : 0), y: tile.y + (edge === EDGES.down ? 1 : 0) - (edge === EDGES.up ? 1 : 0) };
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
