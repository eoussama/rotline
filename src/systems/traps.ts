import type { TNullable } from "@eoussama/core";
import type { Scene } from "excalibur";
import type { Player } from "../actors/characters/player";
import type { TGrid } from "../core/grid";
import type { TLevel } from "../core/level";
import type { TScore } from "../core/scoring";
import type { TOffer } from "../core/stations";
import type { TTrap, TTrapState } from "../core/traps";
import type { TVec } from "../core/vec";
import type { Horde } from "./horde";

import { isDefined } from "@eoussama/core";
import { Actor, Canvas, vec } from "excalibur";

import { Sign } from "../actors/sign";
import { tileAt, tileCenter } from "../core/grid";
import { nearestCovering } from "../core/level";
import { createTrap, stepTrap, switchOn, trapOffer } from "../core/traps";
import { distance } from "../core/vec";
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
 * Paints a trap's floor: dark metal plates, and blue arcs across them when switched on.
 *
 * @param context The canvas context
 * @param width The floor's width
 * @param height The floor's height
 * @param on Whether the trap is running
 */
function paintFloor(context: CanvasRenderingContext2D, width: number, height: number, on: boolean): void {
  context.clearRect(0, 0, width, height);
  context.fillStyle = "#3a3d42";
  context.fillRect(0, 0, width, height);
  context.strokeStyle = "#23252a";
  context.lineWidth = 1;

  for (let x = 0; x <= width; x += 8) {
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, height);
    context.stroke();
  }

  if (!on) {
    return;
  }

  context.strokeStyle = TRAP_COLOR;
  context.lineWidth = 1.5;

  for (let arc = 0; arc < (width * height) / 200; arc++) {
    // A fixed zigzag pattern; the floor flickers by changing opacity, not by redrawing.
    const seed = Math.sin(arc * 91.7) * 1000;
    const x = (seed - Math.floor(seed)) * width;
    const y = ((seed * 7) - Math.floor(seed * 7)) * height;

    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + 4, y + 3);
    context.lineTo(x + 1, y + 6);
    context.lineTo(x + 6, y + 9);
    context.stroke();
  }
}

/**
 * One trap's floor, drawn over its tiles.
 */
class TrapFloor extends Actor {
  readonly #canvas: Canvas;
  #on = false;

  /**
   * Builds the floor.
   *
   * @param grid The map grid
   * @param trap The trap
   */
  constructor(grid: TGrid, trap: TTrap) {
    const xs = trap.tiles.map(tile => tile.x);
    const ys = trap.tiles.map(tile => tile.y);
    const left = Math.min(...xs) * grid.tileSize;
    const top = Math.min(...ys) * grid.tileSize;
    const width = (Math.max(...xs) + 1) * grid.tileSize - left;
    const height = (Math.max(...ys) + 1) * grid.tileSize - top;

    super({ pos: vec(left, top), anchor: vec(0, 0), z: FLOOR_DEPTH });
    this.#canvas = new Canvas({ width, height, quality: 2, cache: true, draw: context => paintFloor(context, width, height, this.#on) });
    this.graphics.use(this.#canvas);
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

    this.graphics.opacity = on ? 0.75 + Math.random() * 0.25 : 1;
  }
}

/**
 * The trap the player stands at, and what it offers.
 */
export interface TTrapInReach {
  readonly trap: TTrap;
  readonly offer: TOffer;
  readonly distance: number;
}

/**
 * The level's electric floors: each switched on for a price, killing zombies that cross it and
 * hurting the player who does, then resting before it can run again.
 */
export class Traps {
  readonly #level: TLevel;
  readonly #floors: TrapFloor[];
  readonly #signs: Sign[];
  #states: TTrapState[];

  /**
   * Lays out every trap.
   *
   * @param scene The scene
   * @param level The level
   */
  constructor(scene: Scene, level: TLevel) {
    this.#level = level;
    this.#states = level.traps.map(createTrap);
    this.#floors = level.traps.map(trap => new TrapFloor(level.grid, trap));
    this.#signs = level.traps.map((trap) => {
      const first = trap.tiles[0] ?? { x: 0, y: 0 };

      return new Sign(vec(tileCenter(level.grid, first).x, first.y * level.grid.tileSize));
    });

    for (const actor of [...this.#floors, ...this.#signs]) {
      scene.add(actor);
    }
  }

  /**
   * Switches every trap off, for a new run.
   */
  reset(): void {
    this.#states = this.#level.traps.map(createTrap);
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
    const found = nearestCovering(this.#level.traps, tile => distance(tileCenter(this.#level.grid, tile), feet), range);

    if (!isDefined(found)) {
      return null;
    }

    const state = this.#states[this.#level.traps.indexOf(found.item)] ?? createTrap();

    return { trap: found.item, offer: trapOffer(found.item, state, score), distance: found.distance };
  }

  /**
   * Switches a trap on; it's already paid for.
   *
   * @param trap The trap
   */
  switchOn(trap: TTrap): void {
    const index = this.#level.traps.indexOf(trap);

    if (index !== -1) {
      this.#states[index] = switchOn(SETTINGS.traps);
    }
  }

  /**
   * Runs the traps for one frame: kills zombies on running ones and burns a player on them.
   *
   * @param horde The horde
   * @param player The player
   * @param seconds The frame time
   */
  update(horde: Horde, player: Player, seconds: number): void {
    const { grid } = this.#level;

    this.#states = this.#states.map(state => stepTrap(state, SETTINGS.traps, seconds));
    this.#level.traps.forEach((trap, index) => {
      const state = this.#states[index] ?? createTrap();
      const on = state.phase === "on";
      const covers = (position: TVec): boolean => {
        const tile = tileAt(grid, position);

        return trap.tiles.some(covered => covered.x === tile.x && covered.y === tile.y);
      };

      this.#floors[index]?.show(on);
      this.#signs[index]?.show({
        title: "Electric floor",
        detail: on ? "Running" : state.phase === "cooling" ? "Cooling down" : `${trap.cost} points`,
        color: "#4fb3ff",
        dim: !on && state.phase === "cooling",
      });

      if (!on) {
        return;
      }

      for (const zombie of horde.zombies) {
        if (covers(zombie.pos)) {
          horde.hit(zombie, zombie.health);
        }
      }

      if (covers(player.pos)) {
        player.hurt(SETTINGS.traps.playerDamage * seconds);
      }
    });
  }
}
