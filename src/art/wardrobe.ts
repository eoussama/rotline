import type { TCompanionId } from "../content/companions";
import type { TSurvivorId } from "../content/survivors";
import type { TZombieKind } from "../content/zombies";
import type { TCreatureSheet } from "../resources";
import type { TPoseAnimations } from "./baked-skin";
import type { TCharacterSkin } from "./skin";

import { Color } from "excalibur";

import { CompanionArt, perWeapon, Resources, Sheets, SurvivorBodies, SurvivorSheets } from "../resources";
import { BakedSkin, WALKING } from "./baked-skin";
import { SheetFrames } from "./sheet-frames";
import { SurvivorSkin } from "./survivor-skin";



/**
 * How large baked frames are drawn. Every sheet is baked at the same pixels per world unit, so
 * one scale fits all characters.
 */
export const CHARACTER_SCALE = 0.45;

/**
 * How each kind of zombie looks: its sheet, how much bigger than life it's drawn, and the
 * animation for each pose.
 */
const LOOKS: Readonly<Record<TZombieKind, { sheet: TCreatureSheet; size: number; poses: TPoseAnimations; tint?: string }>> = {
  walker: { sheet: "zombie-basic", size: 1, poses: WALKING },
  // The skeleton has no attack of its own: it lunges at full run, or claws along the ground.
  runner: { sheet: "zombie-ribcage", size: 1, poses: { ...WALKING, move: "run", attack: "run" } },
  crawler: { sheet: "zombie-ribcage", size: 1, poses: { ...WALKING, move: "crawl", rush: "crawl", attack: "crawl" } },
  bloater: { sheet: "zombie-chubby", size: 1.1, poses: WALKING },
  brute: { sheet: "zombie-brute", size: 1, poses: WALKING },
  leaper: { sheet: "zombie-leaper", size: 1, poses: { ...WALKING, rush: "leap" } },
  riot: { sheet: "zombie-riot", size: 1.05, poses: WALKING },
  ember: { sheet: "zombie-ember", size: 1, poses: WALKING },
  gravecaller: { sheet: "zombie-gravecaller", size: 1, poses: { ...WALKING, idle: "attack" } },
  hound: { sheet: "dog-shepherd", size: 1, poses: { ...WALKING, move: "run" } },
  // A bloater gone sick and green, swollen with acid.
  spitter: { sheet: "zombie-chubby", size: 0.9, poses: WALKING, tint: "#a9cf72" },
  // A walker drained of color, so it stands out in a crowd.
  screamer: { sheet: "zombie-basic", size: 0.95, poses: { ...WALKING, move: "run" }, tint: "#c3cfdc" },
  butcher: { sheet: "zombie-chubby", size: 1.5, poses: WALKING, tint: "#a88b6e" },
  // The brute's sheet, bigger and steeped in blood, so the boss never reads as a brute.
  boss: { sheet: "zombie-brute", size: 1.6, poses: WALKING, tint: "#c26b6b" },
  // The spitters' vast mother, in their toxic green.
  matriarch: { sheet: "zombie-chubby", size: 1.9, poses: WALKING, tint: "#8fd16a" },
  // Built big already, he runs rather than walks.
  sawyer: { sheet: "zombie-sawyer", size: 1.45, poses: { ...WALKING, move: "run" } },
};

/**
 * How large a kind of zombie's baked frames are drawn, for things baked at the same detail, such
 * as its gore.
 *
 * @param kind The kind
 * @returns The scale
 */
export function zombieScale(kind: TZombieKind): number {
  return CHARACTER_SCALE * LOOKS[kind].size;
}

/**
 * The zombie skins made so far, shared by every zombie of a kind.
 */
const zombies = new Map<TZombieKind, TCharacterSkin>();

/**
 * The weapons as they're bought, shared by every survivor.
 */
const weapons = perWeapon(id => new SheetFrames(Resources.weaponLayers[id], Sheets.weaponLayers[id]));

/**
 * Creates a survivor's skin. Each survivor needs its own, since the skin keeps their gear.
 *
 * @returns The skin
 */
export function createSurvivorSkin(): SurvivorSkin {
  return new SurvivorSkin(survivorBody("sam"), weapons, CHARACTER_SCALE);
}

/**
 * The survivors' bodies made so far.
 */
const bodies = new Map<TSurvivorId, SheetFrames>();

/**
 * Gets a survivor's body.
 *
 * @param survivor The survivor
 * @returns Their body's frames, or Sam's, who came with the game, as long as theirs hasn't loaded
 */
export function survivorBody(survivor: TSurvivorId): SheetFrames {
  const id = SurvivorBodies[survivor].isLoaded ? survivor : "sam";
  let body = bodies.get(id);

  if (!body) {
    body = new SheetFrames(SurvivorBodies[id], SurvivorSheets[id]);
    bodies.set(id, body);
  }

  return body;
}

/**
 * The companions' skins made so far, shared by every one of a kind.
 */
const companions = new Map<TCompanionId, TCharacterSkin>();

/**
 * Gets the skin a companion wears, once their sheet has loaded.
 *
 * @param id The companion
 * @returns The skin
 */
export function companionSkin(id: TCompanionId): TCharacterSkin {
  let skin = companions.get(id);

  if (!skin) {
    const { image, sheet } = CompanionArt[id];

    skin = new BakedSkin(image, sheet, CHARACTER_SCALE);
    companions.set(id, skin);
  }

  return skin;
}

/**
 * Gets the skin a kind of zombie wears.
 *
 * @param kind The kind
 * @returns The skin
 */
export function zombieSkin(kind: TZombieKind): TCharacterSkin {
  let skin = zombies.get(kind);

  if (!skin) {
    const { sheet, poses, tint } = LOOKS[kind];

    skin = new BakedSkin(Resources.creatures[sheet], Sheets.creatures[sheet], zombieScale(kind), poses, tint ? Color.fromHex(tint) : null);
    zombies.set(kind, skin);
  }

  return skin;
}
