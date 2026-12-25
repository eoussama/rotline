import type { TArmoryItem, TArmoryKey } from "../content/armory";
import type { TWallTier } from "../content/building";
import type { TCompanionId } from "../content/companions";
import type { TDefenseId } from "../content/defenses";
import type { TExplosive } from "../content/explosives";
import type { TSurvivorId } from "../content/survivors";
import type { TWeaponId } from "../resources";

import { invariant } from "@eoussama/core";
import threatEmblem from "../../assets/ui/threat.svg?url";
import { wallPicture } from "../art/building";
import { defensePicture } from "../art/defenses";
import { explosiveIcon } from "../art/explosives";
import { Art, CompanionPortraits, IconUrls, PortraitUrls } from "../resources";



/**
 * The emblems of the mods and street traps in the armory, by file name.
 */
const emblems = import.meta.glob<string>(["../../assets/ui/mod-*.svg", "../../assets/ui/trap-*.svg"], { eager: true, query: "?url", import: "default" });

/**
 * The pictures painted so far, by what they show, as painting one takes a moment.
 */
const painted = new Map<TArmoryKey, string>();

/**
 * Finds the picture of something in the armory: a survivor's or companion's portrait, a weapon's icon,
 * a perk's machine, the bench, an explosive, a car, a defense or a wall as it stands, or a mod's or street
 * trap's or threat's emblem.
 *
 * @param item What to picture
 * @param item.key Its key
 * @param item.kind Its kind
 * @param item.id Which of its kind
 * @returns The picture, as an image address
 */
export function armoryPicture({ key, kind, id }: TArmoryItem): string {
  switch (kind) {
    case "survivor":
      return PortraitUrls[id as TSurvivorId];

    case "companion":
      return CompanionPortraits[id as TCompanionId];

    case "gun":

    case "melee":
      return IconUrls[id as TWeaponId];

    case "perk":
      return Art.url(`perk-${id}`);

    case "station":
      return Art.url(id);

    case "vehicle":
      return Art.url(`car-${id}-1`);

    case "threat":
      return threatEmblem;

    case "explosive":
      return explosiveIcon(id as TExplosive);

    case "defense":

    case "wall": {
      const picture = painted.get(key) ?? (kind === "wall" ? wallPicture(id as TWallTier) : defensePicture(id as TDefenseId));

      painted.set(key, picture);

      return picture;
    }

    case "mod":

    case "trap": {
      const picture = emblems[`../../assets/ui/${kind}-${id}.svg`];

      invariant(picture !== undefined, `The ${kind} ${id} has no picture in assets/ui`);

      return picture;
    }
  }
}
