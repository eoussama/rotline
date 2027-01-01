import { t } from "../core/words";
import { chip, element, icon } from "./dom";
import "./scoreboard.css";



/**
 * Who a player is to everyone they play with.
 */
export interface TPlayerView {
  readonly seat: number;
  readonly name: string;
  readonly picture: string;
  /** The color they go by, as CSS */
  readonly color: string;
  /** Whether they're who plays here */
  readonly own: boolean;
}

/**
 * How one of the players did.
 */
export interface TScoreLine extends TPlayerView {
  /** What they did, one figure under each of the headings */
  readonly figures: readonly string[];
}

/**
 * How everyone in a run did, the best first.
 */
export interface TScoreboard {
  /** What each figure is */
  readonly heads: readonly string[];
  readonly lines: readonly TScoreLine[];
}

/**
 * Finds the seat of who plays here.
 *
 * @param players Everyone who plays
 * @returns Their seat
 */
export function ownSeat(players: readonly TPlayerView[]): number {
  return players.find(({ own }) => own)?.seat ?? 0;
}

/**
 * Builds the table that sets the players side by side.
 *
 * @param board How they did
 * @returns The table
 */
export function scoreTable(board: TScoreboard): HTMLElement {
  const table = element("table", "scoreboard");
  const top = element("tr", "scoreboard__heads");
  const head = element("thead", "");
  const body = element("tbody", "");

  top.append(...[t("Player"), ...board.heads].map((name) => {
    const cell = element("th", "scoreboard__head");

    cell.scope = "col";
    cell.textContent = name;

    return cell;
  }));
  head.append(top);
  body.append(...board.lines.map(({ name, picture, color, own, figures }) => {
    const row = element("tr", own ? "scoreboard__line scoreboard__line--own" : "scoreboard__line");
    const who = element("th", "scoreboard__who");

    who.scope = "row";
    row.style.setProperty("--seat", color);
    who.append(icon("scoreboard__picture", picture), chip("scoreboard__name", name), ...(own ? [chip("scoreboard__you", t("You"))] : []));
    row.append(who, ...figures.map((figure) => {
      const cell = element("td", "scoreboard__figure");

      cell.textContent = figure;

      return cell;
    }));

    return row;
  }));
  table.append(head, body);

  return table;
}
