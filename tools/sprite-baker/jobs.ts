import type { TAnimationSpec } from "../../src/art/sheet";
import type { TGunId, TMeleeId } from "../../src/content/weapons";
import type { THeldArt } from "./kit";
import type { TRgba } from "./outline";

import { CHARACTERS, GUN_PACK, HELD } from "./kit";



/**
 * An animation to bake from a model's clip.
 */
export interface TClipSpec extends TAnimationSpec {
  /** Matches the model's animation clip name */
  readonly clip: RegExp;
  /**
   * Bones turned to point a set way once the clip has posed the rest, for poses the model has no
   * clip for: each bone's name and the way it points, in the model's own space (x to its left, y
   * up, z ahead). Listed parents first, since turning a parent moves its children.
   */
  readonly reach?: Readonly<Record<string, readonly [number, number, number]>>;
}

/**
 * A model to bake into an 8-direction animated sprite sheet: a whole character, a character's
 * body alone, or one weapon layer that sits over that body.
 */
export interface TBakeJob {
  /** The output name: `assets/baked/<name>.webp` and `.json` */
  readonly name: string;
  /** The model's URL on the development server, such as `/art-sources/...gltf` */
  readonly model: string;
  /** How tall the character stands, in world units (a survivor is 1.8) */
  readonly height: number;
  /** How much of the world the bake renders, top to bottom; frames are trimmed afterward */
  readonly viewSize: number;
  readonly animations: readonly TClipSpec[];
  /** The mesh that sets the scale and placement; defaults to the whole model */
  readonly measure?: string;
  /** The meshes to draw; defaults to all of them */
  readonly meshes?: readonly string[];
  /** Meshes that hide what's behind them without being drawn, for layers that sit over a body */
  readonly occluders?: readonly string[];
  /** Whether to bake the ground shadow; layers over a body leave it to the body */
  readonly shadow?: boolean;
  /** Extra turn, in radians, for models that don't face +Z */
  readonly yawOffset?: number;
  /** How many directions it faces: more for the survivor and weapons, so the gun follows the aim closely */
  readonly directions: number;
  /** A weapon from outside the kit, put in the survivor's hand before baking */
  readonly holds?: THeldArt;
}

/**
 * A weapon model rendered once, from its side, into a small icon.
 */
export interface TIconJob {
  /** The output name: `assets/baked/<name>.png` */
  readonly name: string;
  /** The weapon's art: a kit weapon's mesh name, or a model from outside the kit */
  readonly art: string | THeldArt;
  /** The icon's width and height, in pixels */
  readonly size: number;
}

/**
 * Frame pixels per world unit. The same for every job, so every character is drawn at one scale.
 */
export const PIXELS_PER_UNIT = 128 / 2.6;

/**
 * The camera's angle above the ground, in degrees: the three-quarter view.
 */
export const CAMERA_ELEVATION = 38;

/**
 * The outline drawn around each character, in frame pixels.
 */
export const OUTLINE = { thickness: 1.6, color: { r: 26, g: 20, b: 16, a: 235 } } as const;

/**
 * Where the gore cutter (`tools/gore-cutter`, run with Blender) saves the pieces it cuts.
 */
export const GORE_MODELS = "/art-sources/gore";

/**
 * Gore is baked at twice the characters' detail, since its pieces are small, and drawn at half.
 */
export const GORE_PIXELS_PER_UNIT = PIXELS_PER_UNIT * 2;

/**
 * How each of a gore piece's poses is turned, in radians about x, y and z: tumbled every which
 * way, as it might land.
 */
export const GORE_TURNS: readonly (readonly [number, number, number])[] = [
  [0.4, 0.3, 1.2],
  [1.3, 2.1, 0.2],
  [-0.6, 4, -1],
];


/**
 * The survivor model that carries every kit weapon on its hand; the baker shows one at a time.
 */
const SURVIVOR_MODEL = `${CHARACTERS}/Characters_Sam.gltf`;

/**
 * The survivor's body mesh in that model.
 */
const SURVIVOR_BODY = "Sam";

/**
 * The kit's other survivors, picked before a run: their models and body meshes. They share Sam's
 * rig and clips, so the weapon layers baked on Sam sit in their hands too.
 */
const OTHER_SURVIVORS: readonly { readonly id: string; readonly model: string; readonly meshes: readonly string[] }[] = [
  { id: "lis", model: `${CHARACTERS}/Characters_Lis.gltf`, meshes: ["Lis", "Shoulder"] },
  { id: "matt", model: `${CHARACTERS}/Characters_Matt.gltf`, meshes: ["Matt"] },
  { id: "shaun", model: `${CHARACTERS}/Characters_Shaun.gltf`, meshes: ["Shaun"] },
];

/**
 * Each weapon's art: the kit's mesh name for a weapon the kit's survivor holds, on the hand and
 * as its own model; or a model from outside the kit, held like one of them. Guns the gun pack
 * lacks are built in the kit's style (see `heldModel` in `set-pieces.ts`).
 */
export const WEAPON_ART: Readonly<Record<TGunId | TMeleeId, string | THeldArt>> = {
  pistol: "Pistol",
  smg: "SMG",
  shotgun: "Shotgun",
  rifle: "Rifle",
  revolver: { model: `${GUN_PACK}/Revolver_2.obj`, like: "Pistol", length: 0.95 },
  sawedOff: { model: `${GUN_PACK}/Shotgun_SawedOff.obj`, like: "Shotgun", length: 1.05 },
  nailGun: { model: `${GUN_PACK}/SubmachineGun_1.obj`, like: "SMG", length: 0.92, paint: { Grey: "#d9a420" } },
  crossbow: { model: "crossbow", like: "Rifle", length: 1.3 },
  machineGun: { model: `${GUN_PACK}/Bullpup_3.obj`, like: "Rifle", length: 1.55 },
  launcher: { model: "launcher", like: "Rifle", length: 1.25 },
  flamethrower: { model: "flamethrower", like: "Rifle", length: 1.35 },
  railGun: { model: `${GUN_PACK}/SniperRifle_2.obj`, like: "Rifle", length: 1.75, paint: { Glass: "#6fe8ff" } },
  knife: "Knife",
  bat: "WoodenBat_Barbed",
  spear: "Spear",
  axe: "Axe",
  guitar: "Guitar",
  sawBat: "WoodenBat_Saw",
};

/**
 * The survivor holds a gun while idle, walking and running.
 */
const GUN_POSES: readonly TClipSpec[] = [
  { name: "idle", clip: /^Idle_Gun$/, frames: 6, fps: 8, loop: true },
  { name: "walk", clip: /^Walk_Gun$/, frames: 8, fps: 12, loop: true },
  { name: "run", clip: /^Run_Gun$/, frames: 8, fps: 14, loop: true },
];

/**
 * Melee swings: a wide slash or a straight stab.
 */
const SWINGS: Readonly<Record<"slash" | "stab", TClipSpec>> = {
  slash: { name: "slash", clip: /^Slash$/, frames: 6, fps: 18, loop: false },
  stab: { name: "stab", clip: /^Stab$/, frames: 6, fps: 18, loop: false },
};

/**
 * Both arms raised straight over the head, hands close together, to carry something up there:
 * upper arms up and a little out, forearms a little in. The model has no such clip.
 */
const ARMS_UP: NonNullable<TClipSpec["reach"]> = {
  "UpperArm.L": [0.22, 1, 0.12],
  "LowerArm.L": [-0.12, 1, 0.05],
  "UpperArm.R": [-0.22, 1, 0.12],
  "LowerArm.R": [0.12, 1, 0.05],
};

/**
 * The survivor's body: every pose a weapon layer sits over, hits and death, and carrying
 * something overhead, standing and walking.
 */
const SURVIVOR_BODY_ANIMATIONS: readonly TClipSpec[] = [
  ...GUN_POSES,
  SWINGS.slash,
  SWINGS.stab,
  { name: "hit", clip: /^HitReact$/, frames: 4, fps: 12, loop: false },
  { name: "death", clip: /^Death$/, frames: 8, fps: 12, loop: false },
  { name: "carryIdle", clip: /^Idle$/, frames: 6, fps: 8, loop: true, reach: ARMS_UP },
  { name: "carryWalk", clip: /^Walk$/, frames: 8, fps: 10, loop: true, reach: ARMS_UP },
];

/**
 * Zombies shamble with their arms out, and run with them raised.
 */
const ZOMBIE: readonly TClipSpec[] = [
  { name: "idle", clip: /^Idle$/, frames: 6, fps: 8, loop: true },
  { name: "walk", clip: /^Walk$/, frames: 8, fps: 10, loop: true },
  { name: "run", clip: /^Run_Arms$/, frames: 8, fps: 12, loop: true },
  { name: "attack", clip: /^Punch$/, frames: 6, fps: 12, loop: true },
  { name: "hit", clip: /^HitReact$/, frames: 4, fps: 12, loop: false },
  { name: "death", clip: /^Death$/, frames: 8, fps: 12, loop: false },
];

/**
 * The skeletal zombie has no attack or arms-up run clip of its own.
 */
const RIBCAGE: readonly TClipSpec[] = [
  ...ZOMBIE
    .filter(spec => spec.name !== "attack")
    .map(spec => (spec.name === "run" ? { ...spec, clip: /^Run$/ } : spec)),
  // The skeleton also plays the crawler, dragging itself along the ground.
  { name: "crawl", clip: /^Crawl$/, frames: 8, fps: 10, loop: true },
];

/**
 * Dogs walk, run and bite on all fours.
 */
const DOG: readonly TClipSpec[] = [
  { name: "idle", clip: /^Idle$/, frames: 6, fps: 8, loop: true },
  { name: "walk", clip: /^Walk$/, frames: 8, fps: 10, loop: true },
  { name: "run", clip: /^Run$/, frames: 8, fps: 14, loop: true },
  { name: "attack", clip: /^Attack$/, frames: 6, fps: 12, loop: true },
  { name: "hit", clip: /^HitReact_Left$/, frames: 4, fps: 12, loop: false },
  { name: "death", clip: /^Death$/, frames: 8, fps: 12, loop: false },
];

/**
 * The survivor and every weapon face 16 ways, so the gun in hand points close to the aim. The
 * zombies keep 8: they only ever walk at the player, and twice the frames wouldn't fit the
 * brute's sheet.
 */
const SURVIVOR_DIRECTIONS = 16;
const CREATURE_DIRECTIONS = 8;

/**
 * How much of the world a weapon layer's frame shows while baking, wide enough for long guns and
 * wide swings. Frames are trimmed afterward, so a generous size costs nothing in the game.
 */
const WEAPON_VIEW_SIZE = 4.6;

/**
 * The spear's thrust reaches farther than any other weapon, so its layer is wider still.
 */
const SPEAR_VIEW_SIZE = 5.8;

/**
 * Bakes a weapon as a layer over the survivor's body, with the body hiding whatever it covers.
 *
 * @param weapon The weapon
 * @param animations The poses it is drawn in
 * @param viewSize How much of the world its frame shows
 * @returns The job
 */
function weaponLayer(weapon: TGunId | TMeleeId, animations: readonly TClipSpec[], viewSize = WEAPON_VIEW_SIZE): TBakeJob {
  const art = WEAPON_ART[weapon];

  return {
    name: `weapon-${weapon}`,
    model: SURVIVOR_MODEL,
    height: 1.8,
    viewSize,
    animations,
    measure: SURVIVOR_BODY,
    meshes: [typeof art === "string" ? art : HELD],
    occluders: [SURVIVOR_BODY],
    shadow: false,
    directions: SURVIVOR_DIRECTIONS,
    ...(typeof art !== "string" && { holds: art }),
  };
}

/**
 * Everything the baker bakes: the survivor's body and weapon layers, and the zombie roster.
 */
export const BAKE_JOBS: readonly TBakeJob[] = [
  { name: "survivor-body", model: SURVIVOR_MODEL, height: 1.8, viewSize: 5, animations: SURVIVOR_BODY_ANIMATIONS, measure: SURVIVOR_BODY, meshes: [SURVIVOR_BODY], directions: SURVIVOR_DIRECTIONS },
  ...OTHER_SURVIVORS.map(({ id, model, meshes }) => ({ name: `survivor-body-${id}`, model, height: 1.8, viewSize: 5, animations: SURVIVOR_BODY_ANIMATIONS, measure: meshes[0], meshes, directions: SURVIVOR_DIRECTIONS })),
  weaponLayer("pistol", GUN_POSES),
  weaponLayer("smg", GUN_POSES),
  weaponLayer("shotgun", GUN_POSES),
  weaponLayer("rifle", GUN_POSES),
  ...(["revolver", "sawedOff", "nailGun", "crossbow", "machineGun", "launcher", "flamethrower", "railGun"] as const).map(gun => weaponLayer(gun, GUN_POSES)),
  weaponLayer("knife", [SWINGS.stab]),
  weaponLayer("bat", [SWINGS.slash]),
  weaponLayer("spear", [SWINGS.stab], SPEAR_VIEW_SIZE),
  weaponLayer("axe", [SWINGS.slash]),
  weaponLayer("guitar", [SWINGS.slash]),
  weaponLayer("sawBat", [SWINGS.slash]),
  { name: "zombie-basic", model: `${CHARACTERS}/Zombie_Basic.gltf`, height: 1.8, viewSize: 5.8, animations: ZOMBIE, directions: CREATURE_DIRECTIONS },
  { name: "zombie-chubby", model: `${CHARACTERS}/Zombie_Chubby.gltf`, height: 2, viewSize: 5.6, animations: ZOMBIE, directions: CREATURE_DIRECTIONS },
  { name: "zombie-ribcage", model: `${CHARACTERS}/Zombie_Ribcage.gltf`, height: 1.7, viewSize: 5, animations: RIBCAGE, directions: CREATURE_DIRECTIONS },
  { name: "zombie-brute", model: `${CHARACTERS}/Zombie_Arm.gltf`, height: 2.8, viewSize: 8, animations: ZOMBIE, directions: CREATURE_DIRECTIONS },
  { name: "dog-shepherd", model: `${CHARACTERS}/Characters_GermanShepherd.gltf`, height: 1, viewSize: 3.6, animations: DOG, directions: CREATURE_DIRECTIONS },
];

/**
 * Icons for every weapon, for the HUD and the wall stations.
 */
export const ICON_JOBS: readonly TIconJob[] = (Object.entries(WEAPON_ART) as [TGunId | TMeleeId, string | THeldArt][])
  .map(([weapon, art]) => ({ name: `icon-${weapon}`, art, size: 96 }));

/**
 * A close-up still of a character's head and shoulders, turned slightly toward the viewer.
 */
export interface TPortraitJob {
  /** The file name, saved in `assets/baked` */
  readonly name: string;
  readonly model: string;
  /** How tall the character stands, in world units */
  readonly height: number;
  /** The meshes to show, when the model carries more than the character */
  readonly meshes?: readonly string[];
  /** How much of the world the image shows, top to bottom */
  readonly viewSize: number;
  /** The height the camera centers on: the head */
  readonly focusHeight: number;
  /** How far right of the model's middle the camera centers, so a turned head sits in the middle */
  readonly focusSide?: number;
  /** A lower angle than the game camera, to see the face, in degrees */
  readonly elevation: number;
  readonly size: number;
  readonly clip: RegExp;
  /** The point in the clip to freeze, from 0 to 1 */
  readonly progress: number;
  /** Screen-space facing, in radians */
  readonly angle: number;
  readonly outline: { readonly thickness: number; readonly color: TRgba };
}

/**
 * The close-ups: the basic zombie for the app icon (`icon-portrait.png`, the source the icon files
 * are made from), and the survivor for the HUD.
 */
export const PORTRAITS: readonly TPortraitJob[] = [
  {
    name: "icon-portrait",
    model: `${CHARACTERS}/Zombie_Basic.gltf`,
    height: 1.8,
    viewSize: 1.25,
    focusHeight: 1.38,
    elevation: 18,
    size: 512,
    clip: /^Idle$/,
    progress: 0.35,
    angle: Math.PI * 0.38,
    outline: { thickness: 7, color: { r: 26, g: 20, b: 16, a: 255 } },
  },
  {
    name: "portrait-survivor",
    model: SURVIVOR_MODEL,
    height: 1.8,
    meshes: [SURVIVOR_BODY],
    viewSize: 0.85,
    focusHeight: 1.42,
    focusSide: -0.15,
    elevation: 14,
    size: 128,
    clip: /^Idle$/,
    progress: 0.35,
    angle: Math.PI * 0.4,
    outline: { thickness: 3, color: { r: 26, g: 20, b: 16, a: 255 } },
  },
  {
    name: "portrait-lis",
    model: `${CHARACTERS}/Characters_Lis.gltf`,
    height: 1.8,
    meshes: ["Lis", "Shoulder"],
    viewSize: 0.85,
    focusHeight: 1.42,
    focusSide: -0.15,
    elevation: 14,
    size: 128,
    clip: /^Idle$/,
    progress: 0.35,
    angle: Math.PI * 0.4,
    outline: { thickness: 3, color: { r: 26, g: 20, b: 16, a: 255 } },
  },
  {
    name: "portrait-matt",
    model: `${CHARACTERS}/Characters_Matt.gltf`,
    height: 1.8,
    meshes: ["Matt"],
    viewSize: 0.85,
    focusHeight: 1.42,
    focusSide: -0.15,
    elevation: 14,
    size: 128,
    clip: /^Idle$/,
    progress: 0.35,
    angle: Math.PI * 0.4,
    outline: { thickness: 3, color: { r: 26, g: 20, b: 16, a: 255 } },
  },
  {
    name: "portrait-shaun",
    model: `${CHARACTERS}/Characters_Shaun.gltf`,
    height: 1.8,
    meshes: ["Shaun"],
    viewSize: 0.85,
    focusHeight: 1.42,
    focusSide: -0.15,
    elevation: 14,
    size: 128,
    clip: /^Idle$/,
    progress: 0.35,
    angle: Math.PI * 0.4,
    outline: { thickness: 3, color: { r: 26, g: 20, b: 16, a: 255 } },
  },
];
