import type { TNullable } from "@eoussama/core";
import type { Material, Scene, Vector } from "excalibur";
import type { Player } from "../actors/characters/player";
import type { TLabel } from "../actors/sign";
import type { Stage } from "../art/stage";
import type { TGrid } from "../core/grid";
import type { TLevel } from "../core/level";
import type { TScore } from "../core/scoring";
import type { TOffer } from "../core/stations";
import type { TTrap, TTrapState } from "../core/traps";
import type { TBox, TVec } from "../core/vec";
import type { Horde } from "./horde";

import { isDefined } from "@eoussama/core";
import { Actor, Canvas, Circle, Color, vec } from "excalibur";

import { Sign } from "../actors/sign";
import { againstWall, artScale, pieceTop, placePiece, propPiece } from "../art/map-art";
import { points } from "../core/format";
import { reachPoint, tileAt, tilesBox } from "../core/grid";
import { createTrap, stepTrap, switchOn, trapOffer } from "../core/traps";
import { nearestTo } from "../core/vec";
import { shaderMaterial, useShader } from "../fx/materials";
import { SETTINGS } from "../settings";



/**
 * Trap floors lie on the ground, under everyone.
 */
const FLOOR_DEPTH = -0.5;

/**
 * The traps' color.
 */
const TRAP_COLOR = "#4fb3ff";

/**
 * How many cables lie across a trap.
 */
const CABLES = 3;

/**
 * Where a cable runs across its strip, from 0 to 1 along it, as an offset from its line.
 *
 * @param along How far along, in pixels
 * @param span How wide the strip is, in pixels
 * @param phase The cable's own phase, so no two lie alike
 * @returns The offset across, in pixels
 */
function sag(along: number, span: number, phase: number): number {
  return Math.sin(along / 11 + phase) * span * 0.12 + Math.sin(along / 4.3 + phase * 3) * 1.2;
}

/**
 * Where a trap's terminal feeds its cables: how far along the strip, and from which long side.
 */
interface TFeed {
  /** How far along the strip, in pixels */
  readonly along: number;
  /** The side across the strip it comes from: before the first cable, or after the last */
  readonly side: -1 | 1;
}

/**
 * Strokes one cable along a path: its shadow, or its glow while live; the cable; a highlight
 * along its top.
 *
 * @param context The canvas context
 * @param path The points it runs through
 * @param across Which way is across the strip, as a unit step, so its shadow falls to one side
 * @param on Whether the trap is running
 */
function strokeCable(context: CanvasRenderingContext2D, path: readonly (readonly [number, number])[], across: readonly [number, number], on: boolean): void {
  const trace = (shift: number): void => {
    context.beginPath();
    path.forEach(([x, y], index) => {
      if (index === 0) {
        context.moveTo(x + across[0] * shift, y + across[1] * shift);
      }
      else {
        context.lineTo(x + across[0] * shift, y + across[1] * shift);
      }
    });
    context.stroke();
  };

  context.strokeStyle = on ? "rgb(79 179 255 / 45%)" : "rgb(0 0 0 / 35%)";
  context.lineWidth = on ? 8 : 5;
  trace(1.5);
  context.strokeStyle = "#141414";
  context.lineWidth = 3.4;
  trace(0);
  context.strokeStyle = "#454545";
  context.lineWidth = 1;
  trace(-0.9);
}

/**
 * Paints a trap: downed power cables lying across the road, cut at both ends with the copper
 * showing, glowing blue while live, and a lead running in from the side its terminal stands on.
 *
 * @param context The canvas context
 * @param width The strip's width
 * @param height The strip's height
 * @param feed Where its terminal feeds it, or `null` for a terminal past either end
 * @param on Whether the trap is running
 */
function paintCables(context: CanvasRenderingContext2D, width: number, height: number, feed: TNullable<TFeed>, on: boolean): void {
  // Cables run the long way, across the road the strip spans.
  const down = height >= width;
  const length = down ? height : width;
  const span = down ? width : height;
  const at = (along: number, across: number): [number, number] => (down ? [across, along] : [along, across]);
  const across: [number, number] = down ? [1, 0] : [0, 1];
  const lineOf = (cable: number): number => (span * (cable + 1)) / (CABLES + 1);

  context.clearRect(0, 0, width, height);
  context.lineCap = "round";
  context.lineJoin = "round";

  // The lead from the terminal's side to the nearest cable, drooping a little on the way.
  if (isDefined(feed)) {
    const cable = feed.side < 0 ? 0 : CABLES - 1;
    const along = Math.min(Math.max(feed.along, 3), length - 3);
    const edge = feed.side < 0 ? 0 : span;
    const reach = lineOf(cable) + sag(along, span, cable * 2.1);

    strokeCable(context, [at(along, edge), at(along + 4, (edge + reach) / 2), at(along, reach)], across, on);
  }

  for (let cable = 0; cable < CABLES; cable++) {
    const line = lineOf(cable);
    const phase = cable * 2.1;
    const path: [number, number][] = [];

    for (let along = 3; along <= length - 3; along += 2) {
      path.push(at(along, line + sag(along, span, phase)));
    }

    strokeCable(context, path, across, on);

    // Frayed copper at both cut ends.
    context.strokeStyle = on ? "#bfe6ff" : "#c77b3c";
    context.lineWidth = 0.9;

    for (const [end, out] of [[3, -1], [length - 3, 1]] as const) {
      const middle = line + sag(end, span, phase);

      for (let strand = -1; strand <= 1; strand++) {
        const [x0, y0] = at(end, middle);
        const [x1, y1] = at(end + out * 3.5, middle + strand * 1.6);

        context.beginPath();
        context.moveTo(x0, y0);
        context.lineTo(x1, y1);
        context.stroke();
      }
    }
  }
}

/**
 * Finds where a trap's terminal feeds its strip: along the strip where the terminal's base stands,
 * from the long side it stands on.
 *
 * @param trap The trap
 * @param tileSize A tile's size
 * @param base Where the terminal's base stands
 * @returns The feed, or `null` for a terminal past either end of the strip
 */
function feedOf(trap: TTrap, tileSize: number, base: TVec): TNullable<TFeed> {
  const xs = trap.tiles.map(tile => tile.x);
  const ys = trap.tiles.map(tile => tile.y);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const down = maxY - minY >= maxX - minX;
  const { x, y } = trap.terminal;
  const [low, high, along, start, end] = down ? [minX, maxX, y, minY, maxY] : [minY, maxY, x, minX, maxX];
  const across = down ? x : y;

  if (along < start || along > end || (across >= low && across <= high)) {
    return null;
  }

  return { along: (down ? base.y : base.x) - start * tileSize, side: across < low ? -1 : 1 };
}

/**
 * The arcs' material, made once and shared by every trap in every town: making one compiles its
 * shader. `null` until the first trap, or without WebGL.
 */
let arcs: TNullable<Material> = null;

/**
 * One trap's cables, lying over its tiles.
 */
class TrapFloor extends Actor {
  readonly #canvas: Canvas;
  /** Arcs of electricity crawling over the floor while it runs, or `null` without WebGL */
  readonly #arcs: TNullable<Actor>;
  #on = false;

  /**
   * Builds the floor.
   *
   * @param scene The scene, whose engine draws its arcs
   * @param grid The map grid
   * @param trap The trap
   * @param terminal Where its terminal's base stands, which a lead runs in from
   */
  constructor(scene: Scene, grid: TGrid, trap: TTrap, terminal: TVec) {
    const { left, top, right, bottom } = tilesBox(grid, trap.tiles);
    const width = right - left;
    const height = bottom - top;

    super({ pos: vec(left, top), anchor: vec(0, 0), z: FLOOR_DEPTH });

    const feed = feedOf(trap, grid.tileSize, terminal);

    this.#canvas = new Canvas({ width, height, quality: 2, cache: true, draw: context => paintCables(context, width, height, feed, this.#on) });
    this.graphics.use(this.#canvas);

    arcs ??= shaderMaterial(scene, "electric");

    const material = arcs;

    // A child's depth adds to its parent's, so this lies just over the floor.
    this.#arcs = material ? new Actor({ anchor: vec(0, 0), z: 0.01 }) : null;

    if (this.#arcs && material) {
      useShader(this.#arcs, material, width, height);
      this.#arcs.graphics.isVisible = false;
      this.addChild(this.#arcs);
    }
  }

  /**
   * Shows whether the trap runs, crackling while it does.
   *
   * @param on Whether it runs
   */
  show(on: boolean): void {
    if (on !== this.#on) {
      this.#on = on;
      this.#canvas.flagDirty();
    }

    if (this.#arcs) {
      this.#arcs.graphics.isVisible = on;

      return;
    }

    // Without shaders, the glowing cables flicker instead.
    this.graphics.opacity = on ? 0.75 + Math.random() * 0.25 : 1;
  }
}

/**
 * The lamp on a terminal: green when it can be switched on, blue while running, red while resting.
 */
const LAMP: Readonly<Record<TTrapState["phase"], Color>> = {
  off: Color.fromHex("#6ee04a"),
  on: Color.fromHex(TRAP_COLOR),
  cooling: Color.fromHex("#e0443a"),
};

/**
 * A trap's terminal: the box its cables run from, switched on there, with a lamp showing its state.
 */
class Terminal extends Actor {
  readonly #light = new Circle({ radius: 1.6, color: LAMP.off });

  /**
   * Builds the terminal with its lamp on top; it's stood as a placed piece.
   *
   * @param front Where the middle of its base's front edge stands
   * @param top How far down the screen its top is
   */
  constructor(front: Vector, top: number) {
    super({ pos: front });

    const lamp = new Actor({ pos: vec(0, top - front.y + 2), z: 0.01 });

    lamp.graphics.use(this.#light);
    this.addChild(lamp);
  }

  /**
   * Shows the trap's state on the lamp.
   *
   * @param phase Where the trap is in its cycle
   */
  show(phase: TTrapState["phase"]): void {
    this.#light.color = LAMP[phase];
  }
}

/**
 * The trap the player stands at, and what it offers.
 */
export interface TTrapInReach {
  readonly trap: TTrap;
  readonly offer: TOffer;
  readonly distance: number;
  /** Its terminal, to highlight */
  readonly view: Actor;
}

/**
 * A trap as laid out: its place in the level's list, its floor, terminal and sign, and where it's
 * switched on from.
 */
interface TLaidTrap {
  readonly index: number;
  readonly trap: TTrap;
  readonly floor: TrapFloor;
  readonly terminal: Terminal;
  readonly base: TBox;
  readonly sign: Sign;
  readonly reach: TVec;
}

/**
 * The level's live wires: each switched on at its terminal for a price, shocking zombies that
 * cross it, who keep coming as it burns them, and hurting the player who does, then resting before
 * it can run again.
 */
export class Traps {
  readonly #stage: Stage;
  readonly #level: TLevel;
  readonly #traps: TLaidTrap[] = [];
  /** Seconds since each running trap last shocked the zombies on it */
  #sinceShock: number[] = [];

  /**
   * The traps' signs, shown only near the player.
   *
   * @returns The signs
   */
  get labels(): readonly TLabel[] {
    return this.#traps.map(laid => laid.sign);
  }

  #states: TTrapState[] = [];

  /**
   * Starts with no traps; the town adds them as it's built.
   *
   * @param stage The town's stage
   * @param level The level, whose walls the terminals stand against
   */
  constructor(stage: Stage, level: TLevel) {
    this.#stage = stage;
    this.#level = level;
  }

  /**
   * Lays out new traps, each with its terminal.
   *
   * @param traps The traps
   */
  add(traps: readonly TTrap[]): void {
    const level = this.#level;
    const scale = artScale(level.grid.tileSize);
    const piece = propPiece("terminal");

    for (const trap of traps) {
      const index = this.#traps.length;
      // Its own tile, right beside the wires, rather than centered on what's behind it.
      const front = againstWall(level, trap.terminal, piece, scale, false);
      const placed = placePiece(this.#stage, new Terminal(front, pieceTop(piece, front, scale)), piece, scale);
      // The lead leaves from just behind the base's front edge.
      const floor = this.#stage.add(new TrapFloor(this.#stage.scene, level.grid, trap, { x: front.x, y: front.y - (piece.depth * scale) / 2 }));
      const sign = this.#stage.add(new Sign().over(placed));

      // A trap is switched on at its terminal.
      this.#traps.push({ index, trap, floor, terminal: placed.body, base: placed.base, sign, reach: reachPoint(level.grid, trap.terminal, front.x) });
      this.#states.push(createTrap());
    }
  }

  /**
   * The ground the terminals' bases cover, which the player can't walk through.
   *
   * @returns The bases
   */
  get blockers(): readonly TBox[] {
    return this.#traps.map(laid => laid.base);
  }

  /**
   * Finds the trap closest to the player, within reach.
   *
   * @param feet Where the player stands
   * @param score The run's score
   * @param range How far the player can reach
   * @returns The trap and its offer, or `null`
   */
  nearest(feet: TVec, score: TScore, range: number): TNullable<TTrapInReach> {
    const found = nearestTo(this.#traps, laid => laid.reach, feet, range);

    if (!isDefined(found)) {
      return null;
    }

    const { index, trap, terminal } = found.item;

    return { trap, offer: trapOffer(trap, this.#states[index] ?? createTrap(), score), distance: found.distance, view: terminal };
  }

  /**
   * Switches a trap on; it's already paid for.
   *
   * @param trap The trap
   */
  switchOn(trap: TTrap): void {
    const index = this.#traps.findIndex(laid => laid.trap === trap);

    if (index !== -1) {
      this.#states[index] = switchOn(SETTINGS.traps);
    }
  }

  /**
   * Runs the traps for one frame: shocks zombies on running ones every so often, and burns a
   * player on them.
   *
   * @param horde The horde
   * @param players The players
   * @param seconds The frame time
   * @param walkerHealth A walker's health this round, which the shocks are measured against
   */
  update(horde: Horde, players: readonly Player[], seconds: number, walkerHealth: number): void {
    const { shock, zombieDamage } = SETTINGS.traps;

    const { grid } = this.#level;

    this.#states = this.#states.map(state => stepTrap(state, SETTINGS.traps, seconds));
    for (const { index, trap, floor, terminal, sign } of this.#traps) {
      const state = this.#states[index] ?? createTrap();
      const on = state.phase === "on";
      const covers = (position: TVec): boolean => {
        const tile = tileAt(grid, position);

        return trap.tiles.some(covered => covered.x === tile.x && covered.y === tile.y);
      };

      floor.show(on);
      terminal.show(state.phase);
      sign.show({
        title: "Live wires",
        detail: on ? "Running" : state.phase === "cooling" ? "Cooling down" : `${points(trap.cost)} points`,
        color: "#4fb3ff",
        dim: !on && state.phase === "cooling",
      });

      if (!on) {
        this.#sinceShock[index] = 0;
        continue;
      }

      this.#sinceShock[index] = (this.#sinceShock[index] ?? 0) + seconds;

      if ((this.#sinceShock[index] ?? 0) >= shock) {
        this.#sinceShock[index] = (this.#sinceShock[index] ?? 0) - shock;

        for (const zombie of horde.zombies.filter(found => covers(found.pos))) {
          horde.hit(zombie, zombieDamage * walkerHealth * shock, null, 0, true);
        }
      }

      for (const player of players.filter(found => covers(found.pos))) {
        player.hurt(SETTINGS.traps.playerDamage * seconds);
      }
    }
  }
}
