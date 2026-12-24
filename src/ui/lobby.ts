import type { TNullable } from "@eoussama/core";

import type { TGathering, TMember } from "../net/session";
import type { TApart, Together } from "../systems/together";

import { isDefined } from "@eoussama/core";

import { MODES } from "../content/modes";
import { seatColor } from "../content/seats";
import { SURVIVORS } from "../content/survivors";
import { t } from "../core/words";
import { ROOM_SEATS } from "../net/rooms-protocol";
import { PortraitUrls } from "../resources";
import { chip, element, icon } from "./dom";

import "./lobby.css";



/**
 * What the menu shows of the room the player is in.
 */
export type TRoomView = Pick<Together, "here" | "gathering" | "why">;

/**
 * What a player is told who's out of a room without having left it.
 */
export const APART: Readonly<Record<TApart, string>> = {
  unknown: t("There's no room by that code."),
  full: t("That room is full."),
  version: t("That room runs another version of the game. Refresh the page on both sides, and try again."),
  shut: t("That room takes no more players."),
  busy: t("Too many tries. Wait a minute, and try again."),
  unreachable: t("The rooms can't be reached. Check your connection, and try again."),
  blocked: t("No way through to the other player. Another network may let you."),
  over: t("The host closed the room."),
  lost: t("The connection to the host was lost."),
  art: t("Couldn't load: try again"),
};

/**
 * Builds one player's place in the room: who they are in their seat's color, or that it's still open.
 *
 * @param seat The seat
 * @param member Who sits there, if anyone
 * @param here The seat of the player looking
 * @returns The place
 */
function placeOf(seat: number, member: TMember | undefined, here: number): HTMLElement {
  const place = element("li", `lobby__seat${member ? "" : " lobby__seat--open"}`);
  const picture = icon("lobby__portrait");

  place.style.setProperty("--seat", seatColor(seat));

  if (!member) {
    place.append(element("span", "lobby__portrait"), chip("lobby__name stencil", t("Open")));

    return place;
  }

  const tags = [...(seat === here ? [t("You")] : []), ...(seat === 0 ? [t("Host")] : []), ...(seat !== here && seat !== 0 ? [t("Rank {rank}", { rank: member.rank })] : [])];

  picture.src = PortraitUrls[member.survivor];
  place.append(picture, chip("lobby__name stencil", SURVIVORS[member.survivor].name), chip("lobby__tag", tags.join(" · ")));

  return place;
}

/**
 * Builds what a room shows: the code that lets others in, who's there, and for those who didn't open it, what's up
 * next.
 *
 * @param gathering The room, or `null` while the player is still on their way in
 * @returns The room's parts
 */
export function lobbyBoard(gathering: TNullable<TGathering>): readonly HTMLElement[] {
  if (!gathering) {
    return [];
  }

  const { code, hosting, here, members, setup: { mode, threat } } = gathering;
  const room = element("section", "menu__board-part lobby");
  const seats = element("ul", "lobby__seats");
  const door = element("div", "lobby__door");

  door.append(chip("menu__heading stencil", t("Room code")), chip("lobby__code stencil", code ?? "-----"));
  seats.append(...Array.from({ length: ROOM_SEATS }, (_, seat) => placeOf(seat, members.find(member => member.seat === seat), here)));
  room.append(door, seats);

  if (!hosting) {
    const next = element("div", "lobby__next");

    next.append(
      chip("menu__heading stencil", t("Up next")),
      chip("lobby__mode stencil", [MODES[mode].name, ...(threat > 0 ? [t("Threat {tier}", { tier: threat })] : [])].join(" · ")),
      chip("lobby__about", MODES[mode].description),
    );
    room.append(next);
  }

  return [room];
}

/**
 * What the room is waiting for.
 *
 * @param room The room
 * @param room.gathering
 * @param loading How far a run about to start has loaded, in words, if one is
 * @returns It, in words
 */
export function lobbyLine(room: TRoomView, loading: TNullable<string>): string {
  const { gathering } = room;

  if (isDefined(loading)) {
    return loading;
  }

  if (!gathering) {
    return t("Finding the room…");
  }

  if (gathering.playing) {
    return t("They're out on a run. You join the next one.");
  }

  return gathering.hosting ? t("Send your friends the code, and start when everyone's in.") : t("The host starts when everyone's in.");
}
