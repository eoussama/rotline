import type { TNullable } from "@eoussama/core";
import type { TMeans, TVersusRules } from "../content/versus";
import type { TGrid, TTile } from "../core/grid";
import type { TLedgerSection } from "../core/ledger";
import type { TRandom } from "../core/random";
import type { Turn } from "../core/turn";
import type { TVec } from "../core/vec";
import type { TBlame, TContender, TDuelist, TMatch, TMatchEvent } from "../core/versus";
import type { Seat } from "./seat";
import { isDefined } from "@eoussama/core";
import { MATCH, MATCH_POINTS } from "../content/versus";
import { tileCenter } from "../core/grid";
import { ledgerSection } from "../core/ledger";
import { rearm } from "../core/loadout";
import { MOST_SEATS } from "../core/turn";
import { createDuelist, createMatch, creditOf, intrusion, leaderOf, matchPay, placings, safestSpot, sideForLate, sideScore, sidesOf, spreadSpots, stepMatch, winnerOf } from "../core/versus";
import { rise } from "./downs";



/**
 * How long everyone stays out of harm's way past a frame in which nobody may be hurt, in seconds. It outlasts
 * a frame, however long, and not by much.
 */
const PEACE = 0.15;

/**
 * How often the clock is told again to devices that follow the match, in seconds of it, as theirs drift.
 */
const BEAT = 4;

/**
 * How many players the pace zombies come at is set for. With more, they come that much more often.
 */
const PACED_FOR = 2;

/**
 * A player as a match has to do with them.
 */
export type TDuelSeat = Pick<Seat, "id" | "player" | "arsenal" | "standing" | "triggerSpent">;

/**
 * How someone fell: whose doing it was, or `null` for nobody's but the zombies' or their own, with what, who
 * else had a hand in it, and whether whoever fell was ahead of everyone.
 */
export interface TFall {
  readonly seat: number;
  readonly by: TNullable<number>;
  readonly means: TNullable<TMeans>;
  readonly helped: readonly number[];
  readonly leader: boolean;
}

/**
 * What a match works with.
 */
export interface TVersusNeeds {
  readonly turn: Turn;
  readonly rules: TVersusRules;

  /** Which of the others the first player is with, where they play in twos */
  readonly pairing: number;

  /** Everyone's seat as it starts, in order */
  readonly from: readonly number[];

  /** Everyone who's here */
  readonly seats: () => readonly TDuelSeat[];

  /** Where the zombies are */
  readonly zombies: () => readonly TVec[];

  /** The tiles players can come in at */
  readonly spots: () => readonly TTile[];
  readonly grid: () => TGrid;

  /** The dice of whatever only the device that runs the match decides */
  readonly random: TRandom;
}

/**
 * Told how the match goes, on the device that runs it.
 */
export interface TVersusListeners {
  /** Someone fell, in their turn */
  readonly fell: (fall: TFall) => void;

  /** Someone's back, in their turn */
  readonly back: () => void;

  /** Everyone's owed another wage */
  readonly wage: (points: number) => void;
  readonly turned: (event: TMatchEvent) => void;
}

/**
 * Runs a match: who's on whose side, who felled whom, who's back when, who's ahead, and when it's won. The
 * device that runs the game decides it all; the others are told, and only count the clock down in between.
 */
export class Versus {
  readonly #needs: TVersusNeeds;
  readonly #on: TVersusListeners;
  #match: TMatch = createMatch();

  /**
   * How everyone does, by seat, whoever left included, as they may be back.
   */
  readonly #duelists: Map<number, TDuelist>;

  /**
   * Who hurt whoever sits in each seat, and with what, since they last came in.
   */
  readonly #blames = new Map<number, (TBlame & { readonly means: TMeans })[]>();

  /**
   * Seconds until each of the fallen is back.
   */
  readonly #out = new Map<number, number>();

  /**
   * Seconds since the match was set up, which blames are told apart by.
   */
  #clock = 0;

  /**
   * Seconds until the next wage, and until the next zombie.
   */
  #wage: number = MATCH_POINTS.every;
  #summon = 0;

  /**
   * Seconds this device's player has been in it, while it was on.
   */
  #played = 0;

  /**
   * Sets up a match.
   *
   * @param needs What it works with
   * @param on Told how it goes
   */
  constructor(needs: TVersusNeeds, on: TVersusListeners) {
    const { from, rules, pairing } = needs;

    this.#needs = needs;
    this.#on = on;
    this.#duelists = new Map([...sidesOf(from, rules.paired, pairing)].map(([seat, side]) => [seat, createDuelist(side)]));
  }

  /**
   * How the match stands.
   *
   * @returns The match
   */
  get state(): TMatch {
    return this.#match;
  }

  /**
   * The rules it's played by.
   *
   * @returns The rules
   */
  get rules(): TVersusRules {
    return this.#needs.rules;
  }

  /**
   * Whether anyone may hurt anyone by now.
   *
   * @returns Whether it's on
   */
  get on(): boolean {
    return this.#match.phase === "on";
  }

  /**
   * Whether whoever falls is back before the round is out.
   *
   * @returns Whether they are
   */
  get returns(): boolean {
    return this.rules.seconds !== null;
  }

  /**
   * Seconds left on the clock, or `null` in a match without one.
   *
   * @returns The seconds
   */
  get left(): TNullable<number> {
    const { phase, timer } = this.#match;
    const { seconds } = this.rules;

    return seconds === null ? null : phase === "on" ? timer : phase === "ready" ? seconds : 0;
  }

  /**
   * Seconds the round has been fought.
   *
   * @returns The seconds
   */
  get #fought(): number {
    const { timer } = this.#match;

    return !this.on ? 0 : this.rules.seconds === null ? timer : this.rules.seconds - timer;
  }

  /**
   * How many zombies may be about, and the round they're as tough as, or `null` in a match without any.
   *
   * @returns The zombies
   */
  get intruders(): ReturnType<typeof intrusion> | null {
    const { zombies } = this.rules;

    return zombies && intrusion(zombies, this.#needs.seats().length, this.#fought);
  }

  /**
   * How a player does.
   *
   * @param seat Their seat
   * @returns Their tally, all zeros for someone it doesn't know
   */
  tally(seat: number): TDuelist {
    return this.#duelists.get(seat) ?? createDuelist(seat);
  }

  /**
   * How a side stands: the kills of everyone on it, or the rounds it won.
   *
   * @param side The side
   * @returns Its score
   */
  score(side: number): number {
    return sideScore([...this.#duelists.values()], side, this.rules);
  }

  /**
   * The place a player is in, by how their side does among those still here.
   *
   * @param seat Their seat
   * @returns The place, from 1, or `null` for someone not here
   */
  place(seat: number): TNullable<number> {
    const { side } = this.tally(seat);

    return placings(this.#present, this.rules).find(found => found.side === side)?.place ?? null;
  }

  /**
   * The sides with anyone left on them.
   *
   * @returns Them
   */
  get sides(): ReadonlySet<number> {
    return new Set(this.#needs.seats().map(({ id }) => this.tally(id).side));
  }

  /**
   * The side that would win were it over now.
   *
   * @returns The side, or `null` with nobody ahead
   */
  get ahead(): TNullable<number> {
    const side = winnerOf(this.#present, this.rules);

    return side !== null && this.score(side) > 0 ? side : null;
  }

  /**
   * Everyone who counts: those on a side with anyone left on it.
   *
   * @returns Their tallies
   */
  get #present(): TDuelist[] {
    const { sides } = this;

    return [...this.#duelists.values()].filter(({ side }) => sides.has(side));
  }

  /**
   * Whether two players are up against each other, and the match on.
   *
   * @param one One's seat
   * @param other The other's
   * @returns Whether they are
   */
  foes(one: number, other: number): boolean {
    return this.on && !this.mates(one, other);
  }

  /**
   * Whether two players are on the same side.
   *
   * @param one One's seat
   * @param other The other's
   * @returns Whether they are
   */
  mates(one: number, other: number): boolean {
    return this.tally(one).side === this.tally(other).side;
  }

  /**
   * Seconds until a fallen player is back.
   *
   * @param seat Their seat
   * @returns The seconds, or `null` for someone standing, or out for the round
   */
  backIn(seat: number): TNullable<number> {
    return this.returns ? this.#out.get(seat) ?? null : null;
  }

  /**
   * What a player's part in it pays into their bank so far, and, once it's over, for the place they came in.
   *
   * @param zombies How many zombies they've killed
   * @returns The points for this device's player
   */
  pay(zombies: number): number {
    const { turn } = this.#needs;
    const { phase, final } = this.#match;
    const done = phase === "over" || (phase === "settled" && final);

    return matchPay({ seconds: this.#played, dealt: this.tally(turn.here).dealt, zombies, place: done ? this.place(turn.here) : null });
  }

  /**
   * Where everyone starts: spread out over the arena, partners together. It's the same on every device.
   *
   * @param random The dice, which roll the same on all of them
   * @returns The tile of each seat
   */
  starts(random: TRandom): ReadonlyMap<number, TTile> {
    const seats = [...this.#duelists];
    const tiles = spreadSpots(this.#needs.spots(), seats.map(([, { side }]) => side), random);

    return new Map(seats.flatMap(([seat], index) => (tiles[index] ? [[seat, tiles[index]]] : [])));
  }

  /**
   * Takes note of a player having hurt another.
   *
   * @param seat Whoever was hurt
   * @param amount By how much
   * @param means With what
   */
  blame(seat: number, amount: number, means: TMeans): void {
    const { seat: by } = this.#needs.turn;
    const doing = this.#duelists.get(by);

    this.#blames.set(seat, [...(this.#blames.get(seat) ?? []).filter(({ at }) => this.#clock - at <= MATCH.blame), { by, at: this.#clock, amount, means }]);

    if (doing) {
      this.#duelists.set(by, { ...doing, dealt: doing.dealt + amount });
    }
  }

  /**
   * Has someone join a match under way, or come back to it: on the side short of players, and, where nobody comes
   * back before the round is out, only for the next.
   *
   * @param seat Them
   * @param anew Whether they weren't in it before
   */
  admit(seat: TDuelSeat, anew: boolean): void {
    const { id } = seat;

    if (anew || !this.#duelists.has(id)) {
      this.#enlist(id);
    }

    if (this.returns || !this.on) {
      this.#bring(seat, this.#safest(id));
    }
    else {
      seat.player.health = { ...seat.player.health, current: 0 };
      seat.standing = { state: "out" };
    }
  }

  /**
   * Counts a newcomer in with nothing to their name yet, whoever had their seat before. What that one did for a
   * side of several stays with the side.
   *
   * @param id The newcomer's seat
   */
  #enlist(id: number): void {
    const { paired } = this.rules;
    const before = this.#duelists.get(id);
    const taken = this.#needs.seats().filter(other => other.id !== id).map(other => this.tally(other.id).side);

    if (before && paired) {
      this.#duelists.set(MOST_SEATS + this.#duelists.size, before);
    }

    this.#duelists.set(id, createDuelist(sideForLate(taken, paired, id)));
    this.#blames.forEach((blames, hurt) => this.#blames.set(hurt, blames.filter(({ by }) => by !== id)));
  }

  /**
   * Moves the match along, on the device that runs it.
   *
   * @param seconds The seconds that passed
   */
  update(seconds: number): void {
    this.#clock += seconds;
    this.#played += this.on ? seconds : 0;

    for (const seat of this.#needs.seats()) {
      if (seat.player.dead && seat.standing.state === "up") {
        this.#fell(seat);
      }
    }

    this.#wait(seconds);
    this.#pay(seconds);

    const { match, event } = stepMatch(this.#match, this.rules, this.#contenders, seconds);

    this.#match = match;

    if (event) {
      this.#turn(event);
    }

    if (!this.on) {
      this.#needs.seats().forEach(({ player }) => player.shield(PEACE));
    }
  }

  /**
   * Keeps the clocks running on a device that's told the rest.
   *
   * @param seconds The seconds that passed
   */
  follow(seconds: number): void {
    const { phase, timer } = this.#match;
    const up = this.on && this.rules.seconds === null;

    this.#played += this.on ? seconds : 0;
    this.#match = phase === "over" ? this.#match : { ...this.#match, timer: up ? timer + seconds : Math.max(0, timer - seconds) };
    this.#out.forEach((left, seat) => this.#out.set(seat, Math.max(0, left - seconds)));
  }

  /**
   * Whether it's time for another zombie to come in.
   *
   * @param alive How many are about
   * @param seconds The seconds that passed
   * @returns Whether one comes
   */
  summons(alive: number, seconds: number): boolean {
    const { zombies } = this.rules;
    const { intruders } = this;

    if (!zombies || !intruders || !this.on) {
      return false;
    }

    this.#summon = Math.max(0, this.#summon - seconds);

    if (this.#summon > 0 || alive >= intruders.most) {
      return false;
    }

    this.#summon = zombies.every * PACED_FOR / Math.max(PACED_FOR, this.#needs.seats().length);

    return true;
  }

  /**
   * What other devices are told of the match: how it stands, and how everyone does.
   *
   * @returns The sections of the ledger, by name
   */
  get ledger(): readonly (readonly [string, TLedgerSection])[] {
    return [
      ["match", ledgerSection<Omit<TMatch, "timer" | "alone"> & { readonly beat: number }, Pick<TMatch, "timer" | "alone">>({
        list: () => {
          const { timer, alone, ...match } = this.#match;

          return [[0, { ...match, beat: Math.floor(timer / BEAT) }, { timer, alone }]];
        },
        put: (_, { phase, round, winner, final }, clock) => {
          this.#match = { phase, round, winner, final, ...clock };

          return true;
        },
      })],
      ["duelists", ledgerSection<TDuelist, number>({
        list: () => [...this.#duelists].map(([seat, tally]) => [seat, { ...tally, dealt: Math.round(tally.dealt) }, this.#out.get(seat) ?? 0]),
        put: (key, tally, out) => {
          const seat = Number(key);

          this.#duelists.set(seat, tally);

          if (out > 0) {
            this.#out.set(seat, out);
          }
          else {
            this.#out.delete(seat);
          }

          return true;
        },
        drop: key => this.#duelists.delete(Number(key)),
      })],
    ];
  }

  /**
   * Everyone as the match's course depends on them.
   *
   * @returns Them
   */
  get #contenders(): readonly TContender[] {
    const seats = this.#needs.seats();

    return [...this.#duelists].map(([id, tally]) => {
      const seat = seats.find(found => found.id === id);

      return { ...tally, here: isDefined(seat), standing: seat?.player.dead === false };
    });
  }

  /**
   * Has someone fall, and gives whoever it's down to the credit.
   *
   * @param seat Them
   */
  #fell(seat: TDuelSeat): void {
    const { turn } = this.#needs;
    const { id } = seat;
    const blames = this.#blames.get(id) ?? [];
    const { by, helped } = creditOf(blames, this.#clock);
    const present = this.#needs.seats().map(other => ({ id: other.id, kills: this.tally(other.id).kills }));
    const ahead = leaderOf(present);

    seat.standing = { state: "out" };
    this.#blames.delete(id);
    this.#out.set(id, MATCH.back);
    this.#count(id, "deaths");

    if (by !== null) {
      this.#count(by, "kills");
    }

    helped.forEach(helper => this.#count(helper, "assists"));
    turn.as(id, () => this.#on.fell({ seat: id, by, means: blames.findLast(blame => blame.by === by)?.means ?? null, helped, leader: ahead !== null && present[ahead]?.id === id }));
  }

  /**
   * Adds one to a player's tally.
   *
   * @param seat Their seat
   * @param what What of
   */
  #count(seat: number, what: "kills" | "deaths" | "assists" | "wins"): void {
    const tally = this.tally(seat);

    this.#duelists.set(seat, { ...tally, [what]: tally[what] + 1 });
  }

  /**
   * Counts down until those who fell are back, and brings them.
   *
   * @param seconds The seconds that passed
   */
  #wait(seconds: number): void {
    if (!this.returns || this.#match.phase === "over") {
      return;
    }

    for (const seat of this.#needs.seats()) {
      const left = (this.#out.get(seat.id) ?? 0) - seconds;

      if (seat.standing.state !== "out") {
        continue;
      }

      this.#out.set(seat.id, Math.max(0, left));

      if (left <= 0) {
        this.#bring(seat, this.#safest(seat.id));
      }
    }
  }

  /**
   * Pays everyone's wage each time it's due.
   *
   * @param seconds The seconds that passed
   */
  #pay(seconds: number): void {
    if (!this.on) {
      return;
    }

    this.#wage -= seconds;

    if (this.#wage <= 0) {
      this.#wage += MATCH_POINTS.every;
      this.#on.wage(MATCH_POINTS.wage);
    }
  }

  /**
   * Has the match go on to what's next: a round won, or another about to be fought, with everyone back for it.
   *
   * @param event What's next
   */
  #turn(event: TMatchEvent): void {
    const { grid, random, seats, spots } = this.#needs;
    const { winner } = this.#match;

    if (event === "won" && winner !== null && this.rules.wins !== null) {
      seats().filter(({ id }) => this.tally(id).side === winner).forEach(({ id }) => this.#count(id, "wins"));
    }

    // Told before anyone's back, so the last round's zombies are gone by then.
    this.#on.turned(event);

    if (event === "again") {
      const all = seats();
      const places = spreadSpots(spots(), all.map(({ id }) => this.tally(id).side), random);

      all.forEach((seat, index) => this.#bring(seat, places[index] ? tileCenter(grid(), places[index]) : null));
    }
  }

  /**
   * Finds where a player can come back to, away from whoever would hurt them.
   *
   * @param seat Their seat
   * @returns The spot, or `null` when there's none
   */
  #safest(seat: number): TNullable<TVec> {
    const { grid, random, seats, spots, zombies } = this.#needs;
    const foes = seats().filter(({ id, player }) => !this.mates(seat, id) && !player.dead).map(({ player }) => ({ x: player.pos.x, y: player.pos.y }));

    return safestSpot(spots().map(tile => tileCenter(grid(), tile)), [...foes, ...zombies()], random);
  }

  /**
   * Brings a player back, whole and with full magazines, and out of harm's way for a moment.
   *
   * @param seat Them
   * @param at Where, or `null` for where they are
   */
  #bring(seat: TDuelSeat, at: TNullable<TVec>): void {
    const { id, player, arsenal } = seat;

    this.#out.delete(id);
    this.#blames.delete(id);

    if (at) {
      player.pos.setTo(at.x, at.y);
    }

    rise(seat, 1, MATCH.guard);
    arsenal.loadout = rearm(arsenal.loadout);
    this.#needs.turn.as(id, this.#on.back);
  }
}
