import type { TNullable } from "@eoussama/core";
import type { Loadable } from "excalibur";
import type { TPartSheet } from "./art/boat-parts";
import type { TWallSheet } from "./art/building";
import type { TCarLook } from "./art/car-sheets";
import type { TDefenseSheet } from "./art/defenses";
import type { TGoreSheet } from "./art/gore";
import type { TLookSheet } from "./art/look-sheet";
import type { TSheetData } from "./art/sheet";

import type { TCompanionId } from "./content/companions";
import type { TLookName } from "./content/gun-looks";
import type { TSurvivorId } from "./content/survivors";
import type { TGunId, TMeleeId } from "./content/weapons";
import type { LoadingScreen } from "./ui/loading";
import { invariant, tryCatch } from "@eoussama/core";

import { ImageSource } from "excalibur";

import buildingSheet from "../assets/baked/building.json";
import buildingUrl from "../assets/baked/building.webp";
import defenseSheet from "../assets/baked/defenses.json";
import defensesUrl from "../assets/baked/defenses.webp";
import goreSheet from "../assets/baked/gore.json";
import goreUrl from "../assets/baked/gore.png";
import partsSheet from "../assets/baked/parts.json";
import partsUrl from "../assets/baked/parts.webp";
import survivorBodySheet from "../assets/baked/survivor-body.json";
import survivorBodyUrl from "../assets/baked/survivor-body.webp";
import { Atlas } from "./art/atlas";
import { loadDisplayFont } from "./art/display-font";
import { gunLook } from "./content/gun-looks";
import { SURVIVORS } from "./content/survivors";
import { GUNS, MELEE } from "./content/weapons";
import { recordOf } from "./core/record";
import { shelf } from "./fx/shelf";
import { ScreenLoader } from "./ui/loading";



/**
 * Every weapon, gun or melee.
 */
export type TWeaponId = TGunId | TMeleeId;

/**
 * Every weapon, in a fixed order.
 */
export const WEAPON_IDS = [...Object.keys(GUNS), ...Object.keys(MELEE)] as readonly TWeaponId[];

/**
 * The baked weapon files, found by name: `weapon-<id>` layers with their layouts, and
 * `icon-<id>` icons.
 */
const layerImages = import.meta.glob<string>("../assets/baked/weapon-*.webp", { eager: true, query: "?url", import: "default" });
const layerSheets = import.meta.glob<TSheetData>("../assets/baked/weapon-*.json", { eager: true, import: "default" });
/**
 * What guns turn into as they climb the tiers, `look-<gun>-<look>`. Each loads only once a gun is
 * about to turn into it, its layout too, so the game starts no heavier for them.
 */
const lookImages = import.meta.glob<string>("../assets/baked/look-*.webp", { eager: true, query: "?url", import: "default" });
const lookSheets = import.meta.glob<TSheetData>("../assets/baked/look-*.json", { import: "default" });
/**
 * Every make of car pointing every way it can be driven, `car-<make>`. Each loads only once someone is about to drive
 * it, its layout too, so the game starts no heavier for them.
 */
const carImages = import.meta.glob<string>("../assets/baked/car-*.webp", { eager: true, query: "?url", import: "default" });
const carLayouts = import.meta.glob<TLookSheet<TCarLook>>("../assets/baked/car-*.json", { import: "default" });
const creatureImages = import.meta.glob<string>(["../assets/baked/zombie-*.webp", "../assets/baked/dog-*.webp"], { eager: true, query: "?url", import: "default" });
const creatureSheets = import.meta.glob<TSheetData>(["../assets/baked/zombie-*.json", "../assets/baked/dog-*.json"], { eager: true, import: "default" });
const survivorImages = import.meta.glob<string>("../assets/baked/survivor-body-*.webp", { eager: true, query: "?url", import: "default" });
const survivorSheets = import.meta.glob<TSheetData>("../assets/baked/survivor-body-*.json", { eager: true, import: "default" });
const portraitImages = import.meta.glob<string>("../assets/baked/portrait-*.png", { eager: true, query: "?url", import: "default" });
const iconImages = import.meta.glob<string>(["../assets/baked/icon-*.png", "!../assets/baked/icon-portrait.png"], { eager: true, query: "?url", import: "default" });
const fxFiles = import.meta.glob<string>("../assets/fx/*.png", { eager: true, query: "?url", import: "default" });

/**
 * Gets an effect image from Kenney's particle pack, scaled and colored for the game.
 *
 * @param name The file name, without its extension
 * @returns The image
 */
function fxImage(name: string): ImageSource {
  const url = fxFiles[`../assets/fx/${name}.png`];

  invariant(url !== undefined, `The effect image ${name} is missing from assets/fx`);

  return new ImageSource(url);
}

/**
 * Loads a numbered set of effect images, such as `scorch-1` to `scorch-3`.
 *
 * @param name The name before the number
 * @param count How many there are
 * @returns The images
 */
function fxSet(name: string, count: number): readonly ImageSource[] {
  return Array.from({ length: count }, (_, index) => fxImage(`${name}-${index + 1}`));
}

/**
 * Gets a baked file for a weapon.
 *
 * @param files The files found
 * @param name The file name, such as `weapon-smg.webp`
 * @returns The file's value
 */
function baked<T>(files: Readonly<Record<string, T>>, name: string): T {
  const file = files[`../assets/baked/${name}`];

  invariant(file !== undefined, `The baked file ${name} is missing; rebake with the sprite baker`);

  return file;
}

/**
 * Builds a record with one entry per weapon.
 *
 * @param build Builds a weapon's entry
 * @returns The record
 */
export function perWeapon<T>(build: (id: TWeaponId) => T): Readonly<Record<TWeaponId, T>> {
  return recordOf(WEAPON_IDS, build);
}

/**
 * The baked creature sheets, zombies of every kind and the hound, in the order runs need them.
 */
const CREATURE_SHEETS = ["zombie-basic", "zombie-ribcage", "zombie-chubby", "zombie-leaper", "dog-shepherd", "zombie-riot", "zombie-ember", "zombie-brute", "zombie-gravecaller", "zombie-sawyer"] as const;

/**
 * A baked creature sheet.
 */
export type TCreatureSheet = (typeof CREATURE_SHEETS)[number];

/**
 * What loads before the title shows: the zombies of the first rounds, and what Sam carries. Every
 * other creature and weapon loads behind the title, so it doesn't hold it up.
 */
const EARLY_CREATURES: ReadonlySet<TCreatureSheet> = new Set(["zombie-basic", "zombie-ribcage"]);
const EARLY_WEAPONS: ReadonlySet<TWeaponId> = new Set(["pistol", "knife"]);

/**
 * Builds a record with one entry per creature sheet.
 *
 * @param build Builds a sheet's entry
 * @returns The record
 */
function perCreature<T>(build: (name: TCreatureSheet) => T): Readonly<Record<TCreatureSheet, T>> {
  return recordOf(CREATURE_SHEETS, build);
}

/**
 * The weapon icons' addresses, for the HUD.
 */
export const IconUrls = perWeapon(id => baked(iconImages, `icon-${id}.png`));

/**
 * The address of the boat's icon, for where the way out of town is marked.
 */
export { default as BoatIconUrl } from "../assets/ui/icon-boat.svg";

/**
 * The mark for where a race goes next: a checkered flag.
 */
export { default as RaceIconUrl } from "../assets/ui/icon-race.svg";

/**
 * Gets the address of a gun's icon as it looks at a level.
 *
 * @param id The gun
 * @param level Its level
 * @param evolved Whether it has evolved
 * @returns The icon's address
 */
export function gunIconUrl(id: TGunId, level: number, evolved: boolean): string {
  const look = gunLook(id, level, evolved);

  return look ? baked(iconImages, `icon-${id}-${look.name}.png`) : IconUrls[id];
}

/**
 * Every image the game loads before it starts.
 */
export const Resources = {
  survivorBody: new ImageSource(survivorBodyUrl),
  creatures: perCreature(name => new ImageSource(baked(creatureImages, `${name}.webp`))),
  weaponLayers: perWeapon(id => new ImageSource(baked(layerImages, `weapon-${id}.webp`))),
  icons: perWeapon(id => new ImageSource(IconUrls[id])),
  /** Heads, limbs, flesh and bone torn off zombies, cut from their models and baked */
  gore: new ImageSource(goreUrl),
  /** Every defense, from every side its moving parts turn */
  defenses: new ImageSource(defensesUrl),
  /** The walls and gates the player builds, joined up every way */
  building: new ImageSource(buildingUrl),
  /** The parts the boat out of town needs */
  parts: new ImageSource(partsUrl),
  /** Pools of blood, baked with the map's props, for the ground under fallen zombies */
  blood: [1, 2].map(index => new ImageSource(`${import.meta.env.BASE_URL}maps/art/props/blood-${index}.png`)),
  /** Effects: melee swipes, smoke, blast marks and glints */
  fx: {
    slash: fxImage("slash"),
    thrust: fxImage("thrust"),
    flare: fxImage("flare"),
    smoke: fxImage("smoke"),
    cloud: fxImage("cloud"),
    scorches: fxSet("scorch", 3),
  },
} as const;

/**
 * Every survivor, in the order they're shown.
 */
const SURVIVOR_IDS = Object.keys(SURVIVORS) as readonly TSurvivorId[];

/**
 * Each survivor's body sheet. Sam's loads with everything else; the others only once picked, so
 * the game starts no heavier for them.
 */
export const SurvivorBodies: Readonly<Record<TSurvivorId, ImageSource>> = recordOf(SURVIVOR_IDS, id => (id === "sam" ? Resources.survivorBody : new ImageSource(baked(survivorImages, `survivor-body-${id}.webp`))));

/**
 * The layouts of each survivor's body sheet.
 */
export const SurvivorSheets: Readonly<Record<TSurvivorId, TSheetData>> = recordOf(SURVIVOR_IDS, id => (id === "sam" ? survivorBodySheet as TSheetData : baked(survivorSheets, `survivor-body-${id}.json`)));

/**
 * The companions' sheets and layouts. Each loads only for a run it comes along on.
 */
export const CompanionArt: Readonly<Record<TCompanionId, TLoadedSheet>> = {
  pug: { image: new ImageSource(baked(creatureImages, "dog-pug.webp")), sheet: baked(creatureSheets, "dog-pug.json") },
};

/**
 * Each companion's close-up, for the armory.
 */
export const CompanionPortraits: Readonly<Record<TCompanionId, string>> = { pug: baked(portraitImages, "portrait-pug.png") };

/**
 * Each survivor's close-up, for the HUD and the screen they're picked on.
 */
export const PortraitUrls: Readonly<Record<TSurvivorId, string>> = recordOf(SURVIVOR_IDS, id => baked(portraitImages, id === "sam" ? "portrait-survivor.png" : `portrait-${id}.png`));

/**
 * The art that comes late, in the order runs need it.
 */
const LATE_IMAGES: readonly ImageSource[] = [
  ...CREATURE_SHEETS.map(name => Resources.creatures[name]),
  ...WEAPON_IDS.flatMap(id => [Resources.weaponLayers[id], Resources.icons[id]]),
];

/**
 * The art any run shows sooner or later, whoever plays it.
 */
const COMMON_IMAGES: readonly ImageSource[] = [
  ...CREATURE_SHEETS.map(name => Resources.creatures[name]),
  Resources.defenses,
  Resources.building,
  Resources.parts,
  ...Resources.blood,
];

/**
 * How many late files load at once, how many times one is tried before it's given up on, and how
 * long to wait between tries, in milliseconds, longer each time.
 */
const LATE_AT_ONCE = 4;
const TRIES = 3;
const TRY_AGAIN_AFTER = 700;

/**
 * The images on their way, so asking for one again waits on the same load.
 */
const loading = new Map<ImageSource, Promise<unknown>>();

/**
 * Loads an image, if it isn't already.
 *
 * @param image The image
 * @returns When it's ready
 */
async function ensure(image: ImageSource): Promise<void> {
  if (image.isLoaded) {
    return;
  }

  const load = loading.get(image) ?? image.load().finally(() => loading.delete(image));

  loading.set(image, load);
  await load;
}

/**
 * Loads an image, trying again a few times if it won't.
 *
 * @param image The image
 * @returns Once it's ready, or given up on
 */
async function insist(image: ImageSource): Promise<void> {
  for (let tries = 1; tries <= TRIES; tries++) {
    const [error] = await tryCatch(ensure(image));

    if (!error) {
      return;
    }

    if (tries === TRIES) {
      console.warn(`The image ${image.path} could not be loaded.`, error);
    }
    else {
      await new Promise(resolve => setTimeout(resolve, TRY_AGAIN_AFTER * tries));
    }
  }
}

/**
 * Someone in a run, by what has to be loaded for them.
 */
export interface TRunner {
  readonly survivor: TSurvivorId;
  /** The companion they bring along, if any */
  readonly companion: TNullable<TCompanionId>;
}

/**
 * What of a run's art has loaded.
 */
export interface TRunArt {
  /** Whether each survivor's body has, in the order they were asked for */
  readonly survivors: readonly boolean[];
  /** Whether every zombie has: without one, the player would fight what they can't see */
  readonly horde: boolean;
}

/**
 * Loads what a run needs past what the title does: every survivor's body, the companions coming along,
 * and the art that comes late. A companion that won't load stays home. What the run is sure to show
 * then goes on the graphics card, so nothing freezes the first time it turns up, and what only the last
 * run showed makes room for it.
 *
 * @param runners Everyone in the run
 * @param progress Told how much of it is ready, from 0 to 1, at first and as each file is
 * @param canceled Tells when the player backs out, after which nothing more goes on the graphics card or
 * off it for this run: another may be playing
 * @returns What of it loaded, once all of it has or was given up on
 */
export async function loadRun(runners: readonly TRunner[], progress: (share: number) => void, canceled: AbortSignal): Promise<TRunArt> {
  const own = [...new Set(runners.flatMap(artOf))];
  const weapons = runners.flatMap(({ survivor }) => {
    const { gun = "pistol", melee = "knife" } = SURVIVORS[survivor].start;

    return ["pistol", "knife", gun, melee] as const;
  });
  const files = [...own, ...LATE_IMAGES];
  const shown = [...new Set([...own, ...weapons.map(weapon => Resources.weaponLayers[weapon]), ...COMMON_IMAGES])];
  const tell = (): void => {
    if (!canceled.aborted) {
      progress((files.filter(image => image.isLoaded).length + shown.filter(image => shelf.has(image)).length) / (files.length + shown.length));
    }
  };

  tell();
  await Promise.all([...own.map(image => insist(image).then(tell)), loadLate(tell)]);

  for (const image of shown) {
    if (canceled.aborted) {
      break;
    }

    await shelf.put(image);
    tell();
  }

  if (!canceled.aborted) {
    shelf.keepOnly(shown);
  }

  return { survivors: runners.map(({ survivor }) => SurvivorBodies[survivor].isLoaded), horde: CREATURE_SHEETS.every(name => Resources.creatures[name].isLoaded) };
}

/**
 * Lists what only someone in a run needs: their body, and their companion's.
 *
 * @param runner Who
 * @returns Their art
 */
function artOf(runner: TRunner): readonly ImageSource[] {
  const { survivor, companion } = runner;

  return [SurvivorBodies[survivor], ...(companion ? [CompanionArt[companion].image] : [])];
}

/**
 * Downloads what someone looks like who may be in the next run. It goes on the graphics card only once they are:
 * a body takes up a lot of room there, and players look through several before they pick one.
 *
 * @param runner Who
 * @returns When it's here, or won't load
 */
export async function fetchRunner(runner: TRunner): Promise<void> {
  await Promise.all(artOf(runner).map(insist));
}

/**
 * Loads what someone looks like who comes into a run, behind whatever goes on meanwhile. Without it they look like
 * Sam, and a companion that won't load stays home.
 *
 * @param runner Who
 * @returns When they can be shown
 */
export async function loadRunner(runner: TRunner): Promise<void> {
  await Promise.all(artOf(runner).map(async (image) => {
    await insist(image);
    await shelf.put(image);
  }));
}

/**
 * Loads the art the title does without, a few files at a time so nothing else waits on it, and gets what
 * any run shows onto the graphics card behind the title. One that won't load is left out, and tried
 * again for the next run.
 *
 * @param arrived Called as each file is done
 * @returns When all of it that loads is ready
 */
export async function loadLate(arrived?: () => void): Promise<void> {
  // What came with the title is there to be sent already.
  for (const image of COMMON_IMAGES) {
    void shelf.put(image);
  }

  const waiting = LATE_IMAGES.filter(image => !image.isLoaded);
  const next = async (): Promise<void> => {
    for (let image = waiting.shift(); image; image = waiting.shift()) {
      await insist(image);
      arrived?.();

      if (COMMON_IMAGES.includes(image)) {
        void shelf.put(image);
      }
    }
  };

  await Promise.all(Array.from({ length: LATE_AT_ONCE }, next));
}

/**
 * A sheet that has loaded: its image and its layout.
 */
export interface TLoadedSheet {
  readonly image: ImageSource;
  readonly sheet: TSheetData;
}

/**
 * Loads what a gun turns into at some tier, held in the survivor's hands.
 *
 * @param id The gun
 * @param look The look's name
 * @returns Its sheet, or `null` if it won't load
 */
export async function loadLook(id: TGunId, look: TLookName): Promise<TNullable<TLoadedSheet>> {
  const image = new ImageSource(baked(lookImages, `look-${id}-${look}.webp`));
  const [[error, sheet]] = await Promise.all([tryCatch(baked(lookSheets, `look-${id}-${look}.json`)()), insist(image)]);

  return error || !image.isLoaded ? null : { image, sheet };
}

/**
 * Loads a make of car, as it's drawn pointing every way it can be driven.
 *
 * @param model The model's name, such as `car-pickup`
 * @returns Its image and its layout, or `null` if they won't load
 */
export async function loadCar(model: string): Promise<TNullable<{ readonly image: ImageSource; readonly layout: TLookSheet<TCarLook> }>> {
  const image = new ImageSource(baked(carImages, `${model}.webp`));
  const [[error, layout]] = await Promise.all([tryCatch(baked(carLayouts, `${model}.json`)()), insist(image)]);

  return error || !image.isLoaded ? null : { image, layout };
}

/**
 * The layouts of the baked sprite sheets, saved by the sprite baker next to their images.
 */
export const Sheets = {
  survivorBody: survivorBodySheet as TSheetData,
  gore: goreSheet as TGoreSheet,
  defenses: defenseSheet as TDefenseSheet,
  building: buildingSheet as TWallSheet,
  parts: partsSheet as TPartSheet,
  creatures: perCreature(name => baked(creatureSheets, `${name}.json`)),
  weaponLayers: perWeapon(id => baked(layerSheets, `weapon-${id}.json`)),
} as const;

/**
 * The map art: the props and street pieces the town is built from, baked by the sprite baker and
 * served from `public/maps/`.
 */
export const Art = new Atlas(`${import.meta.env.BASE_URL}maps/`);

/**
 * Waits for the display font the stylesheet declares, so signs painted once on canvases never
 * keep a fallback face.
 */
class FontReady implements Loadable<boolean> {
  data = false;

  get isLoaded(): boolean {
    return this.data;
  }

  async load(): Promise<boolean> {
    await loadDisplayFont();
    this.data = true;

    return true;
  }
}

/**
 * Creates the loader for every image, the map art and the display font, shown on the loading
 * screen. It goes straight to the title screen when done.
 *
 * @param screen The loading screen
 * @returns The loader
 */
export function createLoader(screen: LoadingScreen): ScreenLoader {
  return new ScreenLoader([
    Resources.survivorBody,
    ...CREATURE_SHEETS.filter(name => EARLY_CREATURES.has(name)).map(name => Resources.creatures[name]),
    ...WEAPON_IDS.filter(id => EARLY_WEAPONS.has(id)).flatMap(id => [Resources.weaponLayers[id], Resources.icons[id]]),
    ...Resources.blood,
    Resources.gore,
    Resources.defenses,
    Resources.building,
    Resources.parts,
    Resources.fx.slash,
    Resources.fx.thrust,
    Resources.fx.flare,
    Resources.fx.smoke,
    Resources.fx.cloud,
    ...Resources.fx.scorches,
    Art,
    new FontReady(),
  ], Art, screen);
}
