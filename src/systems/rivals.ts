import type { TNullable } from "@eoussama/core";
import type { Player } from "../actors/characters/player";
import type { TMeans } from "../content/versus";
import type { TMoving } from "../core/past";
import type { Turn } from "../core/turn";
import type { TVec } from "../core/vec";
import type { Horde } from "./horde";
import type { Level } from "./level";
import type { Seat } from "./seat";
import { RIVAL_HARM } from "../content/versus";
import { inSwing } from "../core/melee";
import { Past } from "../core/past";
import { distance } from "../core/vec";



/**
 * How near a player's middle a shot has to pass to hit them, as a zombie of their size.
 */
const BODY_RADIUS = 12;

/**
 * Seconds between the flares of the flames on a burning player.
 */
const FLARE_GAP = 0.25;

/**
 * How a hit on a rival landed, for blood and numbers.
 */
export interface TWound {
  /** The health it took */
  readonly dealt: number;
  /** Whether it felled them */
  readonly killed: boolean;
  /** The way it went, or `null` with nothing to spray blood along, as for flames */
  readonly travel: TNullable<TVec>;
  readonly critical: boolean;
}

/**
 * How a rival is hit, besides how hard.
 */
export interface TRivalHit {
  readonly means: TMeans;
  /** The way it goes, or `null` for one that comes from nowhere */
  readonly travel?: TNullable<TVec>;
  /** How hard it throws them about */
  readonly shove?: number;
  readonly critical?: boolean;
}

/**
 * What the game hears of players hurting each other.
 */
export interface TRivalListeners {
  /** A hit landed on someone, to show. The turn is whoever's it is */
  readonly wounded: (player: Player, wound: TWound) => void;
  /** Someone lost health to whoever's turn it is, which is told only where the game is run */
  readonly blamed: (player: Player, amount: number, means: TMeans) => void;
  /** Someone's flames flared up */
  readonly burning: (player: Player) => void;
}

/**
 * What there is to know of a player to tell whether they can be hit.
 */
export type TRival = Pick<Seat, "id" | "player" | "standing">;

/**
 * What the rivals need of the game.
 */
export interface TRivalNeeds {
  readonly turn: Turn;
  readonly level: Pick<Level, "clearShot">;
  /** Everyone in the match */
  readonly seats: () => readonly TRival[];
  /** Whether one player may hurt another right now */
  readonly foes: (one: number, other: number) => boolean;
}

/**
 * A fire someone set on a rival.
 */
interface TFire {
  readonly by: number;
  left: number;
  beat: number;
}

/**
 * The players someone whose turn it is may hurt, in a match against each other: what of theirs a shot or a
 * blow finds, and what it does to them. Nobody has one in a run, where players never hurt each other.
 */
export class Rivals {
  readonly #turn: Turn;
  readonly #needs: TRivalNeeds;
  readonly #on: TRivalListeners;
  /** Who burns, by seat */
  readonly #fires = new Map<number, TFire>();
  /** Seconds since each one's flames flared, by seat */
  readonly #flares = new Map<number, number>();
  /** Where everyone stood a moment ago, for the shots of those who see them later */
  readonly #past = new Past();

  /**
   * Sets players against each other.
   *
   * @param needs What it needs of the game
   * @param on What the game hears of it
   */
  constructor(needs: TRivalNeeds, on: TRivalListeners) {
    this.#turn = needs.turn;
    this.#needs = needs;
    this.#on = on;
  }

  /**
   * Lists the rivals of whoever's turn it is that can be hit.
   *
   * @returns Them
   */
  get #open(): Player[] {
    const { seat: own } = this.#turn;
    const open: Player[] = [];

    // Asked for with every step of every bullet.
    for (const { id, player, standing } of this.#needs.seats()) {
      if (standing.state === "up" && !player.dead && !player.untouchable && this.#needs.foes(own, id)) {
        open.push(player);
      }
    }

    return open;
  }

  /**
   * Lists everyone by what puts them back where they were seen.
   *
   * @returns Where they stand, by seat
   */
  get #moving(): TMoving[] {
    return this.#needs.seats().map(({ id, player }) => ({ tag: id, pos: player.pos }));
  }

  /**
   * Finds a rival whose drawn body covers a point.
   *
   * @param position The point
   * @param skip Those to pass over, such as whom a piercing bullet already hit
   * @returns The rival, or `null`
   */
  bodyAt(position: TVec, skip: (player: Player) => boolean = () => false): TNullable<Player> {
    return this.#open.find(player => !skip(player) && distance(player.bodyCenter, position) <= BODY_RADIUS) ?? null;
  }

  /**
   * Finds every rival whose drawn body covers a point, as for a beam.
   *
   * @param position The point
   * @returns Them
   */
  bodiesAt(position: TVec): Player[] {
    return this.bodiesWithin(position, BODY_RADIUS);
  }

  /**
   * Lists the rivals whose drawn bodies are within reach of a point, as for a blast.
   *
   * @param position The point
   * @param reach How far from a body's middle still counts
   * @returns Them
   */
  bodiesWithin(position: TVec, reach: number): Player[] {
    return this.#open.filter(player => distance(player.bodyCenter, position) <= reach);
  }

  /**
   * Finds a rival standing in the way of something that flies along the ground, such as a thrown crate.
   *
   * @param position Where it is
   * @param reach How far around it still counts
   * @param skip Those to pass over, whom it already struck
   * @returns The rival, or `null`
   */
  standingAt(position: TVec, reach: number, skip: (player: Player) => boolean): TNullable<Player> {
    return this.#open.find(player => !skip(player) && distance(player.pos, position) <= BODY_RADIUS + reach) ?? null;
  }

  /**
   * Lists the rivals a swing catches: those within its reach and its arc, with no wall in between.
   *
   * @param by Who swings
   * @param aim The way they swing
   * @param reach How far it reaches
   * @param arc How wide it goes, in radians
   * @returns Them
   */
  caught(by: Player, aim: TVec, reach: number, arc: number): Player[] {
    const from = by.bodyCenter;

    return this.bodiesWithin(from, reach).filter(({ bodyCenter }) => inSwing(from, aim, bodyCenter, reach, arc) && this.#needs.level.clearShot(from, by.pos, bodyCenter));
  }

  /**
   * Lists where the rivals someone could shoot at right now are, for aim that leans toward them.
   *
   * @param by Who aims
   * @returns The middles of their bodies
   */
  inSight(by: Player): TVec[] {
    const from = by.bodyCenter;

    return this.#open.map(({ bodyCenter }) => bodyCenter).filter(body => this.#needs.level.clearShot(from, by.pos, body));
  }

  /**
   * Hits a rival. Where another device runs the game this only shows what the hit looks like, as
   * that device says what came of it.
   *
   * @param player The rival
   * @param harm The health it takes
   * @param hit What hits them, and how
   * @returns Whether it felled them
   */
  hit(player: Player, harm: number, hit: TRivalHit): boolean {
    const { means, travel = null, shove = 0, critical = false } = hit;
    const { current: before } = player.health;

    if (this.#turn.follows) {
      if (harm > 0) {
        this.#on.wounded(player, { dealt: Math.min(harm, before), killed: false, travel, critical });
      }

      return false;
    }

    if (travel && shove > 0) {
      player.shove(travel, shove);
    }

    if (harm > 0) {
      player.hurt(harm, means === "fire");
    }

    const dealt = before - player.health.current;
    const killed = player.dead;

    if (dealt <= 0) {
      return false;
    }

    this.#on.blamed(player, dealt, means);
    this.#on.wounded(player, { dealt, killed, travel, critical });

    return killed;
  }

  /**
   * Notes that whoever's turn it is had a hand in what something else did to a rival, such as a trap they
   * switched on.
   *
   * @param player The rival
   * @param amount The health it took
   * @param means What did it
   */
  blame(player: Player, amount: number, means: TMeans): void {
    if (amount > 0 && !this.#turn.follows && this.#needs.foes(this.#turn.seat, player.seat)) {
      this.#on.blamed(player, amount, means);
    }
  }

  /**
   * Sets a rival burning, or keeps the fire they're in going.
   *
   * @param player The rival
   */
  ignite(player: Player): void {
    if (this.#turn.follows || player.dead || player.untouchable) {
      return;
    }

    const { seconds, beat } = RIVAL_HARM.burn;

    this.#fires.set(player.seat, { by: this.#turn.seat, left: seconds, beat: this.#fires.get(player.seat)?.beat ?? beat });
    player.burning = true;
  }

  /**
   * Sets fire to every rival with their middle within reach of a point.
   *
   * @param center The point
   * @param radius How far around it
   */
  igniteAround(center: TVec, radius: number): void {
    for (const player of this.bodiesWithin(center, radius)) {
      this.ignite(player);
    }
  }

  /**
   * Slows a rival with cold for a while.
   *
   * @param player The rival
   */
  chill(player: Player): void {
    player.chill(RIVAL_HARM.chill.seconds);
  }

  /**
   * Leaves a rival reeling.
   *
   * @param player The rival
   * @param seconds How long it would hold a zombie, which it does a player for less
   */
  stun(player: Player, seconds: number): void {
    const { share, most } = RIVAL_HARM.stun;

    player.stun(Math.min(most, seconds * share));
  }

  /**
   * Puts out whoever burns.
   *
   * @param seat Whose fire to put out, or everyone's
   */
  douse(seat?: number): void {
    for (const { id, player } of this.#needs.seats()) {
      if (seat === undefined || id === seat) {
        this.#fires.delete(id);
        player.burning = false;
      }
    }
  }

  /**
   * Has those on fire burn, and remembers where everyone stands.
   *
   * @param seconds The frame time
   */
  update(seconds: number): void {
    for (const { id, player } of this.#needs.seats()) {
      this.#flare(player, seconds);
      this.#burn(id, player, seconds);
    }

    if (this.#turn.lags.length > 0) {
      this.#past.remember(this.#moving);
    }
  }

  /**
   * Does something with every other player back where whoever's turn it is saw them: over a network they see
   * them a moment late, and what they hit on their screen has to count.
   *
   * @param act What's done
   */
  rewound(act: () => void): void {
    const { lag, seat: own } = this.#turn;
    const undo = this.#past.goBack(lag, this.#moving.filter(({ tag }) => tag !== own));

    try {
      act();
    }
    finally {
      undo?.();
    }
  }

  /**
   * Has the flames on a burning player flare up now and then.
   *
   * @param player The player
   * @param seconds The frame time
   */
  #flare(player: Player, seconds: number): void {
    const since = (this.#flares.get(player.seat) ?? FLARE_GAP) + seconds;
    const due = player.burning && !player.dead && since >= FLARE_GAP;

    this.#flares.set(player.seat, due ? 0 : since);

    if (due) {
      this.#on.burning(player);
    }
  }

  /**
   * Hurts a burning player a beat at a time, on whoever set them alight.
   *
   * @param seat Their seat
   * @param player The player
   * @param seconds The frame time
   */
  #burn(seat: number, player: Player, seconds: number): void {
    const fire = this.#fires.get(seat);

    if (!fire) {
      return;
    }

    const { perSecond, beat } = RIVAL_HARM.burn;

    fire.left -= seconds;
    fire.beat -= seconds;

    if (fire.beat <= 0 && !player.dead) {
      fire.beat += beat;
      this.#turn.as(fire.by, () => this.hit(player, perSecond * beat, { means: "fire" }));
    }

    if (fire.left <= 0 || player.dead) {
      this.douse(seat);
    }
  }
}

/**
 * Does something with everything that can be hit back where whoever's turn it is saw it.
 *
 * @param horde The zombies
 * @param rivals The other players, where players fight each other
 * @param act What's done
 */
export function asSeen(horde: Horde, rivals: TNullable<Rivals>, act: () => void): void {
  horde.rewound(() => (rivals ? rivals.rewound(act) : act()));
}
