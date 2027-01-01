import type { TNullable } from "@eoussama/core";
import type { Material, Scene, Vector } from "excalibur";
import type { Player } from "../actors/characters/player";
import type { TLabel } from "../actors/sign";
import type { Stage } from "../art/stage";
import type { TTrapKind } from "../content/traps";
import type { TStock } from "../core/armory";
import type { TGrid } from "../core/grid";
import type { TLedgerSection } from "../core/ledger";
import type { TLevel } from "../core/level";
import type { TScore } from "../core/scoring";
import type { TOffer } from "../core/stations";
import type { TTrap, TTrapState } from "../core/traps";
import type { Turn } from "../core/turn";
import type { TBox, TVec } from "../core/vec";
import type { Horde, TPet } from "./horde";
import type { Rivals } from "./rivals";

import { isDefined } from "@eoussama/core";
import { Actor, Canvas, Circle, Color, vec } from "excalibur";

import { Sign } from "../actors/sign";
import { againstWall, artScale, pieceTop, placePiece, propPiece } from "../art/map-art";
import { TRAPS } from "../content/traps";
import { inStock } from "../core/armory";
import { points } from "../core/format";
import { reachPoint, tileAt, tilesBox } from "../core/grid";
import { ledgerSection } from "../core/ledger";
import { pickOne } from "../core/random";
import { createTrap, stepTrap, switchOn, trapOffer } from "../core/traps";
import { PerSeat } from "../core/turn";
import { nearestTo } from "../core/vec";
import { t } from "../core/words";
import { shaderMaterial, useShader } from "../fx/materials";
import { SETTINGS } from "../settings";



/**
 * Trap floors lie on the ground, under everyone.
 */
const FLOOR_DEPTH = -0.5;

/**
 * What the traps tell the scene, for effects.
 */
export interface TTrapListeners {
  /** A nozzle of a running trap blew: which kind it is, and where */
  readonly jet: (kind: TTrapKind, at: TVec) => void;
}

/**
 * How often one of a running trap's nozzles blows, in seconds.
 */
const JET_EVERY = 0.07;

/**
 * How far apart a pipe's nozzles are, in pixels.
 */
const NOZZLE_GAP = 26;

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
 * Paints a trap fed by pipes: two of them sunk across the road in a trench, with a nozzle every so
 * often, each glowing in the trap's color while it runs.
 *
 * @param context The canvas context
 * @param width The strip's width
 * @param height The strip's height
 * @param color The trap's color
 * @param on Whether the trap is running
 */
function paintPipes(context: CanvasRenderingContext2D, width: number, height: number, color: string, on: boolean): void {
  const down = height >= width;
  const length = down ? height : width;
  const span = down ? width : height;
  const box = (along: number, across: number, long: number, deep: number): void => {
    context.fillRect(...(down ? [across, along, deep, long] : [along, across, long, deep]) as [number, number, number, number]);
  };

  context.clearRect(0, 0, width, height);

  for (const line of [span * 0.32, span * 0.68]) {
    // The trench, its lit lip, then the pipe in it with a highlight along its top.
    context.fillStyle = "rgb(0 0 0 / 50%)";
    box(1, line - 5, length - 2, 10);
    context.fillStyle = "rgb(160 150 135 / 30%)";
    box(1, line + 5, length - 2, 1);
    context.fillStyle = "#4b4f52";
    box(1, line - 2.6, length - 2, 5.2);
    context.fillStyle = "#8b9196";
    box(1, line - 1.8, length - 2, 1.1);

    for (const along of nozzlesOf(length)) {
      const [x, y] = down ? [line, along] : [along, line];

      context.fillStyle = "#24282b";
      context.beginPath();
      context.arc(x, y, 4.2, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = on ? color : "#6b7075";
      context.beginPath();
      context.arc(x, y, on ? 2.6 : 1.9, 0, Math.PI * 2);
      context.fill();
    }
  }
}

/**
 * Lists how far along a pipe its nozzles are.
 *
 * @param length The pipe's length, in pixels
 * @returns The distances
 */
function nozzlesOf(length: number): number[] {
  const count = Math.max(1, Math.round(length / NOZZLE_GAP) - 1);

  return Array.from({ length: count }, (_, index) => (length * (index + 1)) / (count + 1));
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
 * One trap's cables or pipes, lying over its tiles.
 */
class TrapFloor extends Actor {
  readonly #canvas: Canvas;
  /** Arcs of electricity crawling over the floor while it runs, or `null` without WebGL */
  readonly #arcs: TNullable<Actor>;
  /** Where its pipes' nozzles are, for one fed by pipes */
  readonly nozzles: readonly TVec[];
  readonly #flickers: boolean;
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

    const { kind } = trap;
    const wires = kind === "wires";

    this.#canvas = new Canvas({
      width,
      height,
      quality: 2,
      cache: true,
      draw: context => (wires ? paintCables(context, width, height, feed, this.#on) : paintPipes(context, width, height, TRAPS[kind].color, this.#on)),
    });
    this.graphics.use(this.#canvas);

    // Only wires crackle; what comes out of pipes is drawn as it blows.
    arcs ??= wires ? shaderMaterial(scene, "electric") : null;

    const material = wires ? arcs : null;
    const box = { left, top, width, height };

    this.nozzles = wires
      ? []
      : nozzlesOf(Math.max(width, height)).flatMap(along => [0.32, 0.68].map(share => (box.height >= box.width
          ? { x: box.left + box.width * share, y: box.top + along }
          : { x: box.left + along, y: box.top + box.height * share })));
    this.#flickers = wires;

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
    this.graphics.opacity = on && this.#flickers ? 0.75 + Math.random() * 0.25 : 1;
  }
}

/**
 * The lamp on a terminal: green when it can be switched on, blue while running, red while resting.
 */
const LAMP: Readonly<Record<TTrapState["phase"], Color>> = {
  off: Color.fromHex("#6ee04a"),
  on: Color.fromHex(TRAPS.wires.color),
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
 * The traps built into the streets: live wires, fire jets and coolant leaks, each switched on at its
 * terminal for a price, working on every zombie that crosses it, who keeps coming regardless, and
 * hurting any player who does, then resting before it can run again.
 */
export class Traps {
  /** The players that whoever switches a trap on does harm to, in a match against each other */
  rivals: TNullable<Rivals> = null;
  readonly #stage: Stage;
  readonly #level: TLevel;
  readonly #traps: TLaidTrap[] = [];
  readonly #on: TTrapListeners;
  readonly #turn: Turn;
  readonly #stocks: (seat: number) => TStock;
  /** Multiplies how long live wires run for each player who switches them on, such as with a perk */
  readonly #longer: PerSeat<number>;
  /** The seat of whoever switched each trap on last, whose kills are its kills */
  readonly #owners: number[] = [];
  /** Seconds since each running trap last shocked the zombies on it, and since a nozzle blew */
  #sinceShock: number[] = [];
  #sinceJet = 0;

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
   * @param turn Whose turn it is
   * @param on What to call as they run
   * @param stocks What a seat's player can buy
   */
  constructor(stage: Stage, level: TLevel, turn: Turn, on: TTrapListeners, stocks: (seat: number) => TStock) {
    this.#stage = stage;
    this.#level = level;
    this.#turn = turn;
    this.#on = on;
    this.#stocks = stocks;
    this.#longer = new PerSeat(turn, () => 1);
  }

  /**
   * How much longer than usual live wires run when the player switches them on, such as with a perk.
   *
   * @returns What multiplies it
   */
  get longer(): number {
    return this.#longer.now;
  }

  /**
   * Changes how long live wires run when the player switches them on, such as with a perk.
   *
   * @param longer Multiplies it
   */
  set longer(longer: number) {
    this.#longer.now = longer;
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

    return { trap, offer: trapOffer(trap, this.#states[index] ?? createTrap(), score, this.#stocks(this.#turn.seat)), distance: found.distance, view: terminal };
  }

  /**
   * The traps running or cooling down, and whose they are.
   */
  readonly ledger: TLedgerSection = ledgerSection<Pick<TTrapState, "phase"> & { readonly owner: number }, number>({
    list: () => this.#states.flatMap(({ phase, timer }, index) => (phase === "off" ? [] : [[index, { phase, owner: this.#owners[index] ?? 0 }, timer] as const])),
    put: (key, { phase, owner }, timer) => {
      const index = Number(key);
      const there = index < this.#traps.length;

      if (there) {
        this.#states[index] = { phase, timer };
        this.#owners[index] = owner;
      }

      return there;
    },
    drop: (key) => {
      this.#states[Number(key)] = createTrap();
    },
  });

  /**
   * Switches a trap on; it's already paid for.
   *
   * @param trap The trap
   */
  switchOn(trap: TTrap): void {
    const index = this.#traps.findIndex(laid => laid.trap === trap);

    if (index !== -1) {
      this.#owners[index] = this.#turn.seat;
      this.#states[index] = switchOn(SETTINGS.traps, trap.kind === "wires" ? this.longer : 1);
    }
  }

  /**
   * Checks whether a trap lies under a position.
   *
   * @param trap The trap
   * @param at Where
   * @returns Whether it does
   */
  #covers(trap: TTrap, at: TVec): boolean {
    const { x, y } = tileAt(this.#level.grid, at);

    return trap.tiles.some(tile => tile.x === x && tile.y === y);
  }

  /**
   * Checks whether a running trap would hurt whoever steps somewhere.
   *
   * @param at Where
   * @returns Whether one would
   */
  hurts(at: TVec): boolean {
    return this.#traps.some(({ index, trap }) => this.#states[index]?.phase === "on" && TRAPS[trap.kind].playerDamage > 0 && this.#covers(trap, at));
  }

  /**
   * Runs the traps for one frame: shocks zombies on running ones every so often, and burns any
   * player on them, and any animal.
   *
   * @param horde The horde
   * @param players The players
   * @param pets The animals about, where the game is run
   * @param seconds The frame time
   * @param walkerHealth A walker's health this round, which the shocks are measured against
   */
  update(horde: Horde, players: readonly Player[], pets: readonly TPet[], seconds: number, walkerHealth: number): void {
    const { shock } = SETTINGS.traps;
    const stock = this.#stocks(this.#turn.here);

    this.#states = this.#states.map(state => stepTrap(state, SETTINGS.traps, seconds));
    this.#sinceJet += seconds;

    const blows = this.#sinceJet >= JET_EVERY;

    if (blows) {
      this.#sinceJet = 0;
    }

    for (const { index, trap, floor, terminal, sign } of this.#traps) {
      const state = this.#states[index] ?? createTrap();
      const on = state.phase === "on";
      const { kind } = trap;
      const { name, color, damage, playerDamage, burn, chill } = TRAPS[kind];
      const open = inStock(stock, "trap", kind);

      floor.show(on);
      terminal.show(state.phase);
      sign.show({
        title: name,
        detail: on ? t("Running") : !open ? t("Locked") : state.phase === "cooling" ? t("Cooling down") : t("{points} points", { points: points(trap.cost) }),
        color,
        dim: !on && (!open || state.phase === "cooling"),
      });

      if (!on) {
        this.#sinceShock[index] = 0;
        continue;
      }

      const nozzle = blows ? pickOne(floor.nozzles, Math.random) : undefined;

      if (nozzle) {
        this.#on.jet(kind, nozzle);
      }

      const owner = this.#owners[index] ?? this.#turn.seat;

      this.#sinceShock[index] = (this.#sinceShock[index] ?? 0) + seconds;

      if ((this.#sinceShock[index] ?? 0) >= shock) {
        this.#sinceShock[index] = (this.#sinceShock[index] ?? 0) - shock;

        this.#turn.as(owner, () => {
          for (const zombie of horde.zombies.filter(found => this.#covers(trap, found.pos))) {
            if (burn) {
              horde.ignite(zombie, { seconds: burn.seconds, perSecond: burn.perSecond * walkerHealth });
            }

            if (chill) {
              horde.chill(zombie, chill);
            }

            horde.hit(zombie, damage * walkerHealth * shock, null, 0, { steady: true });
          }
        });
      }

      for (const player of players.filter(({ footing }) => footing && this.#covers(trap, footing))) {
        if (playerDamage > 0) {
          const { current: before } = player.health;

          player.hurt(playerDamage * seconds, kind === "fire");
          this.#turn.as(owner, () => this.rivals?.blame(player, before - player.health.current, "trap"));
        }

        if (chill) {
          this.rivals?.chill(player);
        }
      }

      for (const pet of playerDamage > 0 ? pets : []) {
        if (this.#covers(trap, pet.pos)) {
          pet.hurt(playerDamage * seconds);
        }
      }
    }
  }
}
