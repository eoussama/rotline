import type { TAbilityEffect } from "../content/abilities";
import type { TCallId } from "../content/calls";
import type { TSurvivorId } from "../content/survivors";
import type { TBlast } from "../content/weapons";
import type { Bullets } from "./bullets";
import type { TCue, TCueStage, TFlight } from "./cues";
import type { TWayOut } from "./driving";
import type { Explosives, TExplosivesListeners } from "./explosives";
import type { Horde, THit } from "./horde";
import type { Pickups } from "./pickups";
import type { Seat } from "./seat";

import { isDefined } from "@eoussama/core";

import { Zombie } from "../actors/characters/zombie";
import { startSpecial } from "../core/special";
import { startCall } from "../core/team-call";
import { SETTINGS } from "../settings";
import { isCue, playCue } from "./cues";



/**
 * What a thing thrown on another device bursts with here: nothing, as its harm is done there.
 */
const HARMLESS: TBlast = { radius: 0, damage: 0, playerDamage: 0 };

/**
 * What a device that's told of things happening shows them with.
 */
export interface TToldStage {
  readonly cues: TCueStage;
  readonly seats: readonly Seat[];
  readonly horde: Horde;
  readonly bullets: Bullets;
  readonly explosives: Explosives;
  readonly pickups: Pickups;
  /** Has whoever's turn it is off the car they rode */
  readonly alight: (way: TWayOut) => void;
  /** Shows on the player's own screen how what they used took to it */
  readonly react: (reaction: "success" | "fail") => void;
  /** Marks a kill where the player aims */
  readonly mark: (critical: boolean) => void;
}

/**
 * What a cue of a player's shows on them, or on what they hit, besides what's seen and heard of it.
 *
 * @param stage What it's shown with
 * @param cue The cue
 */
function reflect(stage: TToldStage, cue: TCue): void {
  const { cues: { turn }, seats, horde, pickups, mark } = stage;
  const { id, seat: of, about } = cue;
  const { [of]: seat } = seats;
  const mine = of === turn.here;
  const [first, second, third] = about;

  switch (id) {
    case "hit":
      if (first instanceof Zombie) {
        horde.dent(first, second as THit);
      }
      break;

    case "kill":
      if (mine) {
        seat?.perks.killed();
      }
      break;

    case "confirm":
      if (mine && first === true) {
        mark(third === true);
      }
      break;

    case "hurt":
      seat?.player.wince();
      break;

    case "swing":
      if (!mine) {
        seat?.player.swing(first as Parameters<typeof seat.player.swing>[0]);
      }
      break;

    case "shot":
      if (!mine) {
        const gun = first as keyof typeof SETTINGS.feel.guns;

        seat?.player.recoil(about[2] as number, SETTINGS.feel.guns[gun].back, 0);
      }
      break;

    case "roundCleared":
      pickups.gather();
      break;

    case "called":
      if (seat) {
        seat.calling = startCall(first as TCallId);
      }
      break;

    case "ability":
      if (seat && !mine) {
        seat.special = startSpecial(first as TSurvivorId, second as TAbilityEffect, isDefined(seat.ability.rivals));
      }
      break;

    default:
      break;
  }
}

/**
 * Shows something that happened in a run another device decides, as it tells it.
 *
 * @param stage What it's shown with
 * @param told What happened
 */
export function playTold(stage: TToldStage, told: TCue | TFlight): void {
  const { cues, horde, bullets, explosives, alight, react } = stage;
  const { turn } = cues;
  const { id, seat, about } = told;

  switch (id) {
    case "alighted":
      turn.as(seat, () => alight(...about as Parameters<TToldStage["alight"]>));

      return;

    case "fired":
      turn.as(seat, () => bullets.fire(...about as Parameters<Bullets["fire"]>));

      return;

    case "lobbed": {
      const [kind, from, to, seconds, peak, feet, ridden] = about as Parameters<TExplosivesListeners["lobbed"]>;

      turn.as(seat, () => explosives.lob(kind, from, to, seconds, peak, HARMLESS, feet, ridden));

      return;
    }

    case "reacted":
      if (seat === turn.here) {
        react(about[0] === "success" ? "success" : "fail");
      }

      return;

    default:
      break;
  }

  if (!isCue(id)) {
    return;
  }

  const cue = { ...told, id };

  reflect(stage, cue);
  playCue(cues, cue);

  if (id === "kill" && about[0] instanceof Zombie) {
    horde.bury(about[0]);
  }
}
