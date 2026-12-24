import type { TNullable } from "@eoussama/core";
import type { Zombie } from "../actors/characters/zombie";
import type { TSurvivorId } from "../content/survivors";
import type { TStock } from "../core/armory";
import type { Turn } from "../core/turn";
import type { TBox, TVec } from "../core/vec";
import type { TAction, TFrameInput } from "../input/player-input";
import type { TAsk, THostParty } from "./company";
import type { Horde } from "./horde";
import type { Level } from "./level";
import type { Seat, TProfile } from "./seat";

import { SURVIVORS } from "../content/survivors";
import { add, closest, distance, normalize, scale, sub, ZERO } from "../core/vec";



/**
 * How a stand-in plays: how close they keep to the player, and how close they come to someone they help up;
 * how far off they shoot at zombies, how near one comes before they swing at it, and how near before they
 * back away; and how long they go one way round before they turn about.
 */
const PLAY = { follow: 110, help: 24, shoot: 330, swing: 38, wary: 70, circle: 2.5 } as const;

/**
 * What the stand-ins need from the rest of the game.
 */
export interface TStandInNeeds {
  readonly turn: Turn;
  readonly level: Level;
  readonly horde: Horde;
  readonly seats: () => readonly Seat[];
}

/**
 * Others who play along by themselves, for trying a run with more than one player out on one machine. They
 * follow the player, shoot what comes near, and help up whoever's down.
 */
export class StandIns implements THostParty {
  readonly here = 0;
  readonly follows = false;
  readonly live = false;
  readonly ready = true;
  readonly held = null;
  readonly alone = false;
  readonly silence = (): number => 0;
  readonly there = (): boolean => true;
  readonly profiles: readonly TProfile[];
  readonly pool: TStock;
  readonly #needs: TStandInNeeds;
  #seconds = 0;

  /**
   * Has some of them play along.
   *
   * @param needs What they need from the rest of the game
   * @param count How many
   * @param like What the player brings, which each brings too, but as someone else
   */
  constructor(needs: TStandInNeeds, count: number, like: TProfile) {
    const others = (Object.keys(SURVIVORS) as TSurvivorId[]).filter(id => id !== like.survivor);

    this.#needs = needs;
    this.pool = like.stock;
    this.profiles = [like, ...others.slice(0, count).map(survivor => ({ ...like, survivor }))];
  }

  /**
   * Has one of them play for a frame.
   *
   * @param seat Their seat
   * @param own The frame time by the players' own clocks
   * @param seconds The frame time by the world's
   * @returns What they do
   */
  ask(seat: Seat, own: number, seconds: number): TAsk {
    const [leader] = this.#needs.seats();
    const { player } = seat;

    this.#seconds += own / Math.max(1, this.profiles.length - 1);

    if (!leader) {
      return { orders: [], view: seat.view };
    }

    const fallen = this.#needs.seats().find(({ id, standing }) => id !== seat.id && standing.state === "down") ?? null;
    const near = this.#nearest(seat);
    const target = near && { x: near.bodyCenter.x, y: near.bodyCenter.y };
    const pressed = new Set<TAction>(seat.ability.view.charge >= 1 && near ? ["ability"] : []);
    const input: TFrameInput = {
      move: this.#wayFor(seat, fallen ?? leader, near, fallen !== null),
      aim: target ? normalize(sub(target, player.bodyCenter)) : ZERO,
      target,
      fire: target !== null && !fallen,
      meleeHeld: near !== null && distance(near.pos, player.pos) < PLAY.swing,
      using: fallen !== null,
      pressed,
      pick: null,
      navigate: 0,
      adjust: 0,
      zoom: 0,
      button: null,
      device: "keyboard",
    };

    // Dealt cards, they take the first.
    return { orders: [{ input, pressed, own, seconds, ...(seat.stint.choices.length > 0 && { card: 0 }) }], view: this.#viewFrom(player.pos, leader.view) };
  }

  /**
   * They need no telling as the run begins.
   */
  begin(): void {}

  /**
   * They go by what they see for themselves.
   */
  tell(): void {}

  /**
   * They see it all as it happens.
   */
  report(): void {}

  /**
   * Finds the nearest zombie one of them can shoot at.
   *
   * @param seat Their seat
   * @returns The zombie, or `null` with none in reach and in the open
   */
  #nearest(seat: Seat): TNullable<Zombie> {
    const { player } = seat;
    const { horde, level } = this.#needs;
    const seen = horde.bodiesWithin(player.bodyCenter, PLAY.shoot).filter(zombie => level.clearShot(player.bodyCenter, player.pos, zombie.bodyCenter));

    return closest(seen, zombie => distance(zombie.pos, player.pos), PLAY.shoot)?.item ?? null;
  }

  /**
   * Picks the way one of them walks: after whom they follow, by the way there is, away from what comes too
   * near, and otherwise round about.
   *
   * @param seat Their seat
   * @param after Whom they follow
   * @param near The zombie nearest them, if any
   * @param helping Whether they're on their way to help
   * @returns The way, at most 1 long
   */
  #wayFor(seat: Seat, after: Seat, near: TNullable<Zombie>, helping: boolean): TVec {
    const { turn, horde } = this.#needs;
    const { pos } = seat.player;
    const gap = distance(pos, after.player.pos);
    const straight = normalize(sub(after.player.pos, pos));

    if (gap > (helping ? PLAY.help : PLAY.follow)) {
      const way = turn.as(after.id, () => horde.wayToPlayer(pos));

      return way.x === 0 && way.y === 0 ? straight : way;
    }

    if (helping) {
      return ZERO;
    }

    const round = Math.sin((this.#seconds / PLAY.circle + seat.id) * Math.PI) > 0 ? 1 : -1;
    const about = scale({ x: -straight.y, y: straight.x }, round * 0.6);

    return near && distance(near.pos, pos) < PLAY.wary ? normalize(add(sub(pos, near.pos), scale(about, PLAY.wary))) : about;
  }

  /**
   * What the screen of one of them would show, as large as the player's.
   *
   * @param at Where they stand
   * @param like What the player's shows
   * @returns The view
   */
  #viewFrom(at: TVec, like: TBox): TBox {
    const across = (like.right - like.left) / 2;
    const down = (like.bottom - like.top) / 2;

    return { left: at.x - across, top: at.y - down, right: at.x + across, bottom: at.y + down };
  }
}
