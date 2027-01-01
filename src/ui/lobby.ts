import type { TNullable } from "@eoussama/core";

import type { TGathering, TMember } from "../net/session";
import type { TApart, Together } from "../systems/together";

import { isDefined } from "@eoussama/core";

import { ARENAS } from "../content/arenas";
import { FEATURES } from "../content/features";
import { isVersus, MODES } from "../content/modes";
import { seatColor } from "../content/seats";
import { SURVIVORS } from "../content/survivors";
import { VEHICLES } from "../content/vehicles";
import { inPlay } from "../core/features";
import { clock } from "../core/format";
import { lacksRivals, sidesIn } from "../core/room";
import { inOrder, t } from "../core/words";
import { ROOM_SEATS } from "../net/rooms-protocol";
import { PortraitUrls } from "../resources";
import { chip, element, icon } from "./dom";

import "./lobby.css";



/**
 * What the menu shows of the room the player is in.
 */
export type TRoomView = Pick<Together, "here" | "gathering" | "waits" | "why" | "quick" | "meeting">;

/**
 * What a player is told who's out of a room without having left it.
 */
export const APART: Readonly<Record<TApart, string>> = {
  unknown: t("There's no room by that code."),
  full: t("That room is full."),
  version: t("That room runs another version of the game. Refresh the page on both sides, and try again."),
  shut: t("That room takes no more players."),
  apart: t("There's no way to connect players right now. Try again later."),
  busy: t("Too many tries. Wait a minute, and try again."),
  unreachable: t("The rooms can't be reached. Check your connection, and try again."),
  blocked: t("No way through to the other player. Another network may let you."),
  closed: t("The room closed while you were away."),
  over: t("Everyone else left."),
  lost: t("The connection to the others was lost."),
  art: t("Couldn't load: try again"),
  ended: t("The run ended while you were away."),
  idle: t("You were away for too long."),
};

/**
 * Builds one player's place in the room: who they are in their seat's color, or that it's still open.
 *
 * @param seat The seat
 * @param member Who sits there, if anyone
 * @param room The room, by the seats of the player looking and of whoever hosts
 * @param tone Whose color they go by, which is their side's in a match between two
 * @returns The place
 */
function placeOf(seat: number, member: TMember | undefined, room: Pick<TGathering, "here" | "host">, tone: number): HTMLElement {
  const { here, host } = room;
  const place = element("li", `lobby__seat${member ? "" : " lobby__seat--open"}`);
  const picture = icon("lobby__portrait");

  place.style.setProperty("--seat", seatColor(tone));

  if (!member) {
    place.append(element("span", "lobby__portrait"), chip("lobby__name stencil", t("Open")));

    return place;
  }

  const tags = [...(seat === here ? [t("You")] : []), ...(seat === host ? [t("Host")] : []), ...(seat !== here && seat !== host ? [t("Rank {rank}", { rank: member.rank })] : [])];

  picture.src = PortraitUrls[member.survivor];
  place.append(picture, chip("lobby__name stencil", SURVIVORS[member.survivor].name), chip("lobby__tag", tags.join(" · ")));

  return place;
}

/**
 * Tells what goes for a room's next run besides its mode: how even a match is and where it's played, how hard a run is, and the
 * car a race is run in.
 *
 * @param setup What was picked for it
 * @returns Each, in words
 */
function termsOf(setup: TGathering["setup"]): readonly string[] {
  const { mode, threat, car, match: { even, place } } = setup;

  if (isVersus(mode)) {
    return [even ? t("Equal footing") : t("Own progress"), ...(place ? [ARENAS[place].name] : [])];
  }

  return [...(mode === "race" ? [VEHICLES[car].name] : []), ...(threat > 0 ? [t("Threat {tier}", { tier: threat })] : [])];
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

  const { hosting, strangers, startsIn, members, setup } = gathering;
  const { mode, match, off } = setup;
  const sides = mode === "teams" ? sidesIn(members, match.pairing) : null;
  const room = element("section", "menu__board-part lobby");
  const seats = element("ul", "lobby__seats");
  const door = element("div", "lobby__door");

  door.append(chip("menu__heading stencil", !strangers ? t("Room code") : startsIn === null ? t("Players") : t("Starts in")), chip("lobby__code stencil", lobbySign(gathering)));
  // On two sides, everyone goes by the color of theirs, as they will in the match.
  seats.append(...Array.from({ length: ROOM_SEATS }, (_, seat) => placeOf(seat, members.find(member => member.seat === seat), gathering, sides?.get(seat) ?? seat)));
  room.append(door, seats);

  // Whoever hosts friends sees what's next in what they pick. Among strangers nobody picks it.
  if (!hosting || strangers) {
    const next = element("div", "lobby__next");
    const without = inPlay(off, mode).map(id => FEATURES[id].name);

    next.append(
      chip("menu__heading stencil", t("Up next")),
      chip("lobby__mode stencil", [MODES[mode].name, ...termsOf(setup)].join(" · ")),
      chip("lobby__about", MODES[mode].description),
      ...(without.length > 0 ? [chip("lobby__about lobby__without", t("Off: {names}", { names: without.join(", ") }))] : []),
    );
    room.append(next);
  }

  return [room];
}

/**
 * What the room's sign says in big letters: the code friends come in with, or among strangers, how long until it
 * starts, or how many are there while more are needed.
 *
 * @param gathering The room
 * @returns It, in letters
 */
export function lobbySign(gathering: TGathering): string {
  const { code, strangers, startsIn, members } = gathering;

  return !strangers ? code ?? "-----" : startsIn === null ? inOrder(`${members.length}/${ROOM_SEATS}`) : clock(startsIn);
}

/**
 * What the room is waiting for.
 *
 * @param room The room
 * @param loading How far a run about to start has loaded, in words, if one is
 * @returns It, in words
 */
export function lobbyLine(room: TRoomView, loading: TNullable<string>): string {
  const { gathering } = room;

  if (isDefined(loading)) {
    return loading;
  }

  if (!gathering) {
    return room.waits ? t("The host's away right now. Waiting for them…") : room.meeting ? t("Looking for players…") : t("Finding the room…");
  }

  if (gathering.seeking) {
    return t("Connection lost. Finding a way back in…");
  }

  if (gathering.strangers) {
    return gathering.playing
      ? t("They're playing. You'll join them in a moment.")
      : gathering.startsIn === null ? t("Waiting for someone to play with…") : t("Starting soon. More can still join.");
  }

  if (gathering.playing) {
    return isVersus(gathering.playing) ? t("They're in a match. Join them, or wait for the next one.") : t("They're out on a run. Join them, or wait for the next one.");
  }

  if (gathering.hosting && lacksRivals(gathering)) {
    return t("A match takes two or more. Send your friends the code.");
  }

  return gathering.hosting ? t("Send your friends the code, and start when everyone's in.") : t("The host starts when everyone's in.");
}
