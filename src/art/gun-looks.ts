import type { TNullable } from "@eoussama/core";
import type { TGunLook } from "../content/gun-looks";
import type { TGunId } from "../content/weapons";

import { isDefined } from "@eoussama/core";

import { GUN_LOOKS, gunLook } from "../content/gun-looks";
import { loadLook } from "../resources";
import { SheetFrames } from "./sheet-frames";



/**
 * The frames of each look asked for so far, `null` while they're on their way or if they won't load.
 */
const frames = new Map<TGunLook, TNullable<SheetFrames>>();

/**
 * Gets a look's frames, sending for them the first time they're asked for.
 *
 * @param id The gun
 * @param look The look
 * @returns The frames, or `null` until they've loaded
 */
function framesOf(id: TGunId, look: TGunLook): TNullable<SheetFrames> {
  const found = frames.get(look);

  if (found === undefined) {
    frames.set(look, null);
    void loadLook(id, look.name).then((loaded) => {
      if (loaded) {
        const sheet = new SheetFrames(loaded.image, loaded.sheet);

        sheet.prepare();
        frames.set(look, sheet);
      }
    });
  }

  return found ?? null;
}

/**
 * Gets the frames a gun is drawn with at a level. The look after it is sent for too, so it's there by
 * the time the gun turns into it; one that isn't yet leaves the gun as it looked before.
 *
 * @param id The gun
 * @param level Its level
 * @param evolved Whether it has evolved
 * @returns The frames, or `null` for the gun as it's bought
 */
export function gunFrames(id: TGunId, level: number, evolved: boolean): TNullable<SheetFrames> {
  const looks = GUN_LOOKS[id] ?? [];
  const look = gunLook(id, level, evolved);
  const now = look ? looks.indexOf(look) : -1;
  const next = looks[now + 1];
  const drawn = look && framesOf(id, look);

  if (next) {
    framesOf(id, next);
  }

  return drawn ?? looks.slice(0, Math.max(0, now)).map(before => frames.get(before)).findLast(isDefined) ?? null;
}
