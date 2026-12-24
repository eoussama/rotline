import { ROOMS_URL } from "../systems/rooms-url";



/**
 * The title screen's buttons, the first as wide as the screen's column and the rest in pairs, with the last as wide as the first when it has none to
 * pair with. The loading screen keeps a row for each, so its logo stands exactly where the title's will. A build that can't bring players together
 * doesn't offer to.
 */
export const TITLE_BUTTONS = ["play", ...(ROOMS_URL === null ? [] : ["together" as const]), "daily", "armory", "seed", "records", "settings"] as const;
