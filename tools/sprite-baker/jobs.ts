import type { TDefenseLook } from "../../src/art/defenses";
import type { TAnimationSpec } from "../../src/art/sheet";
import type { TGunId, TMeleeId } from "../../src/content/weapons";
import type { THeldArt } from "./kit";
import type { TOutfit } from "./outfits";
import type { TRgba } from "./outline";

import { GUNS } from "../../src/content/weapons";
import { LOOKS } from "./gun-looks";
import { CHARACTERS, GUN_PACK, HELD, MADE, ULTIMATE_GUNS } from "./kit";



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
  /** A weapon from outside the kit, put in the character's hand before baking */
  readonly holds?: THeldArt;
  /** How the kit's character is dressed up as someone else */
  readonly outfit?: TOutfit;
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
  /** Whether it's seen from its other side, for the kit's guns, which would point left of the rest */
  readonly turned: boolean;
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
 * What a survivor's back is: the skin a pack or a pair of tanks is fitted round.
 */
const BACK = ["Torso", "Abdomen", "Shoulder.L", "Shoulder.R"] as const;

/**
 * The other survivors, picked before a run: their models and body meshes. They share Sam's rig and
 * clips, so the weapon layers baked on Sam sit in their hands too. The kit has the first three;
 * the rest are the kit's bodies in other clothes.
 */
const OTHER_SURVIVORS: readonly { readonly id: string; readonly model: string; readonly meshes: readonly string[]; readonly outfit?: TOutfit }[] = [
  { id: "lis", model: `${CHARACTERS}/Characters_Lis.gltf`, meshes: ["Lis", "Shoulder"] },
  { id: "matt", model: `${CHARACTERS}/Characters_Matt.gltf`, meshes: ["Matt"] },
  { id: "shaun", model: `${CHARACTERS}/Characters_Shaun.gltf`, meshes: ["Shaun"] },
  // A medic: Lis' body in white and teal, with a red cross on the cap and the bag.
  {
    id: "nia",
    model: `${CHARACTERS}/Characters_Lis.gltf`,
    meshes: ["Lis", "Shoulder"],
    outfit: {
      // The tall knot of hair, which the cap wouldn't go over.
      hides: ["#225385"],
      paint: { "#c09264": "#8a5a3a", "#225385": "#2a1d18", "#bd8e30": "#e9ece8", "#466469": "#2f8b8a", "#b5b999": "#256e6d", "#4c3a21": "#dfe6e4", "#632125": "#e9ece8", "#7a7a7a": "#c8262b" },
      wears: [{ piece: "medicCap", on: "Head" }, { piece: "medicBag", on: "Torso", around: BACK }],
    },
  },
  // A firefighter: Matt's body in turnout gear, with a red helmet and air tanks.
  {
    id: "boone",
    model: `${CHARACTERS}/Characters_Matt.gltf`,
    meshes: ["Matt"],
    outfit: {
      paint: { "#af6c1c": "#cf9a26", "#4e694b": "#3b3a35", "#466469": "#e3d34a", "#2a2927": "#24231f", "#af8d68": "#3b3a35", "#312515": "#7a3a18", "#7c4e26": "#d0a27c" },
      wears: [{ piece: "fireHelmet", on: "Head" }, { piece: "airTanks", on: "Torso", around: BACK }],
    },
  },
  // A soldier: Sam's body in olive, with a helmet and a pack.
  {
    id: "rook",
    model: SURVIVOR_MODEL,
    meshes: [SURVIVOR_BODY],
    outfit: {
      paint: { "#504c43": "#5d6844", "#923c12": "#4a5437", "#af6c1c": "#6d6a4a", "#2a2927": "#56603f", "#333333": "#2c2b26", "#7c4e26": "#a9744c", "#4c3a21": "#33271a", "#ac741d": "#4a5437" },
      wears: [{ piece: "helmet", on: "Head" }, { piece: "backpack", on: "Torso", around: BACK }],
    },
  },
  // A punk: Shaun's body in black leather, with a pink mohawk and spiked shoulders.
  {
    id: "vex",
    model: `${CHARACTERS}/Characters_Shaun.gltf`,
    meshes: ["Shaun"],
    outfit: {
      paint: { "#5f4009": "#232127", "#a58a3b": "#34303b", "#9e731d": "#5b2a6e", "#4e694b": "#5b2a6e", "#466469": "#2f2c36", "#923c12": "#e2357c", "#946529": "#232127", "#af8d68": "#8d8a94", "#c09264": "#d8b08c", "#b5b999": "#d8b08c" },
      wears: [{ piece: "mohawk", on: "Head" }, { piece: "spikes", on: "Torso", around: BACK }],
    },
  },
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
  burstRifle: { model: `${ULTIMATE_GUNS}/AssaultRifle2_3.glb`, like: "Rifle", length: 1.3 },
  sweeper: { model: `${MADE}/sweeper.glb`, like: "Rifle", length: 1.4 },
  sniper: { model: `${ULTIMATE_GUNS}/SniperRifle_1.glb`, like: "Rifle", length: 1.8 },
  ripper: { model: `${MADE}/ripper.glb`, like: "Rifle", length: 1.45 },
  cryoGun: { model: `${MADE}/cryoGun.glb`, like: "Rifle", length: 1.35 },
  arcCaster: { model: `${MADE}/arcCaster.glb`, like: "Rifle", length: 1.4 },
  vortex: { model: `${MADE}/vortex.glb`, like: "Rifle", length: 1.5 },
  rocketLauncher: { model: `${MADE}/rocketLauncher.glb`, like: "Rifle", length: 1.7 },
  minigun: { model: `${MADE}/minigun.glb`, like: "Rifle", length: 1.5 },
  machete: { model: `${MADE}/machete.glb`, like: "Axe", length: 1.15, grip: "blade" },
  sledge: { model: `${MADE}/sledge.glb`, like: "Axe", length: 1.5, grip: "blade" },
  katana: { model: `${MADE}/katana.glb`, like: "Axe", length: 1.6, grip: "blade" },
  baton: { model: `${MADE}/baton.glb`, like: "Axe", length: 1.05, grip: "blade" },
  chainsaw: { model: `${MADE}/chainsaw.glb`, like: "Shotgun", length: 1.55 },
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
 * The spear's thrust and the longest blades reach farther than the rest, so their layers are wider
 * still.
 */
const LONG_VIEW_SIZE = 5.8;

/**
 * A frame for what guns turn into, whose silencers and bayonets reach past any gun's own barrel.
 */
const LOOK_VIEW_SIZE = 6.6;

/**
 * How many times brighter they're baked than the gun pack has them, so a tier's tint shows on them as
 * it does on the kit's own guns.
 */
const LOOK_BRIGHTNESS = 2.4;

/**
 * How many times brighter their icons are, which have no tint, to stand out on the HUD's dark steel.
 */
const ICON_BRIGHTNESS = 1.9;

/**
 * Bakes a weapon as a layer over the survivor's body, with the body hiding whatever it covers.
 *
 * @param weapon The weapon
 * @param animations The poses it is drawn in
 * @param viewSize How much of the world its frame shows
 * @returns The job
 */
function weaponLayer(weapon: TGunId | TMeleeId, animations: readonly TClipSpec[], viewSize = WEAPON_VIEW_SIZE): TBakeJob {
  return heldLayer(`weapon-${weapon}`, WEAPON_ART[weapon], animations, viewSize);
}

/**
 * Bakes something held as a layer over the survivor's body, with the body hiding whatever it covers.
 *
 * @param name The file name
 * @param art What's held: a kit weapon's mesh, or a model from outside the kit
 * @param animations The poses it is drawn in
 * @param viewSize How much of the world its frame shows
 * @returns The job
 */
function heldLayer(name: string, art: string | THeldArt, animations: readonly TClipSpec[], viewSize: number): TBakeJob {
  return {
    name,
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
 * Zombies the kit doesn't have, each one of its bodies dressed up as something else.
 */
const DRESSED_ZOMBIES: readonly TBakeJob[] = [
  // Gaunt and gray in a dark hood, with claws as long as its fingers; it leaps.
  {
    name: "zombie-leaper",
    model: `${CHARACTERS}/Zombie_Basic.gltf`,
    height: 1.7,
    viewSize: 5.8,
    animations: [...ZOMBIE, { name: "leap", clip: /^Jump_Idle$/, frames: 4, fps: 12, loop: true }],
    directions: CREATURE_DIRECTIONS,
    outfit: {
      paint: { "#769751": "#8f8794", "#979770": "#a59ca8", "#63723f": "#6a6270", "#664531": "#2a2530", "#3f5363": "#2f2836", "#632125": "#2f2836", "#813939": "#7a2f4e", "#974870": "#c23a5a" },
      wears: [{ piece: "hood", on: "Head" }, { piece: "claws", on: "LowerArm.L", around: ["Middle1.L", "Middle2.L", "Index1.L", "Pinky1.L"] }, { piece: "claws", on: "LowerArm.R", around: ["Middle1.R", "Middle2.R", "Index1.R", "Pinky1.R"] }],
    },
  },
  // What's left of a riot squad: a helmet, a visor and a shield nothing gets through from the front.
  {
    name: "zombie-riot",
    model: `${CHARACTERS}/Zombie_Basic.gltf`,
    height: 1.95,
    viewSize: 6.2,
    animations: ZOMBIE,
    directions: CREATURE_DIRECTIONS,
    outfit: {
      paint: { "#3f5363": "#1d2738", "#664531": "#11161f", "#632125": "#15181d", "#b2b2b2": "#2b3038", "#769751": "#7f9a6a" },
      wears: [{ piece: "riotHelmet", on: "Head" }, { piece: "vest", on: "Torso", around: BACK }, { piece: "shield", on: "Torso", around: BACK }],
    },
  },
  // Burned through and still burning: charred skin with embers showing.
  {
    name: "zombie-ember",
    model: `${CHARACTERS}/Zombie_Basic.gltf`,
    height: 1.8,
    viewSize: 5.8,
    animations: ZOMBIE,
    directions: CREATURE_DIRECTIONS,
    outfit: {
      paint: { "#769751": "#2b2422", "#979770": "#ff7a1c", "#63723f": "#ffb03a", "#974870": "#ffb03a", "#813939": "#ff5a14", "#664531": "#ff6a1a", "#3f5363": "#3a2a22", "#632125": "#1d1816", "#b2b2b2": "#4a3a32", "#241f22": "#ff8a2a" },
      glow: ["#ff7a1c", "#ffb03a", "#ff5a14", "#ff6a1a", "#ff8a2a"],
      wears: [{ piece: "embers", on: "Torso", around: BACK }],
    },
  },
  // Tall and robed, with a lit staff: it raises what has fallen.
  {
    name: "zombie-gravecaller",
    model: `${CHARACTERS}/Zombie_Basic.gltf`,
    height: 2.15,
    viewSize: 7.6,
    animations: ZOMBIE,
    directions: CREATURE_DIRECTIONS,
    holds: { model: `${MADE}/staff.glb`, like: "Spear", length: 1.35, grip: "blade" },
    outfit: {
      paint: { "#769751": "#b9c9a4", "#979770": "#9fd68c", "#664531": "#35294a", "#3f5363": "#2b2338", "#632125": "#2b2338", "#b2b2b2": "#4c4160", "#241f22": "#5dff6a" },
      glow: ["#5dff6a"],
      wears: [{ piece: "hood", on: "Head" }, { piece: "robe", on: "Hips" }],
    },
  },
  // The Sawyer: a butcher the size of a door, behind a welder's mask, with a chainsaw.
  {
    name: "zombie-sawyer",
    model: `${CHARACTERS}/Zombie_Chubby.gltf`,
    height: 2.6,
    viewSize: 9.2,
    animations: ZOMBIE,
    directions: CREATURE_DIRECTIONS,
    holds: { model: `${MADE}/chainsaw.glb`, like: "Shotgun", length: 1.25 },
    outfit: {
      paint: { "#5f6397": "#a7836a", "#979770": "#8f2a22", "#63503f": "#2f3b4a", "#977b28": "#7c1d18" },
      wears: [{ piece: "weldingMask", on: "Head" }, { piece: "apron", on: "Abdomen", around: ["Torso", "Abdomen", "Hips"] }],
    },
  },
];

/**
 * Everything the baker bakes: the survivor's body and weapon layers, and the zombie roster.
 */
export const BAKE_JOBS: readonly TBakeJob[] = [
  { name: "survivor-body", model: SURVIVOR_MODEL, height: 1.8, viewSize: 5, animations: SURVIVOR_BODY_ANIMATIONS, measure: SURVIVOR_BODY, meshes: [SURVIVOR_BODY], directions: SURVIVOR_DIRECTIONS },
  ...OTHER_SURVIVORS.map(({ id, model, meshes, outfit }) => ({ name: `survivor-body-${id}`, model, height: 1.8, viewSize: 5, animations: SURVIVOR_BODY_ANIMATIONS, measure: meshes[0], meshes, directions: SURVIVOR_DIRECTIONS, ...(outfit && { outfit }) })),
  weaponLayer("pistol", GUN_POSES),
  weaponLayer("smg", GUN_POSES),
  weaponLayer("shotgun", GUN_POSES),
  weaponLayer("rifle", GUN_POSES),
  ...(["revolver", "sawedOff", "nailGun", "crossbow", "machineGun", "launcher", "flamethrower", "railGun", "sweeper", "ripper", "cryoGun", "arcCaster", "vortex"] as const).map(gun => weaponLayer(gun, GUN_POSES)),
  weaponLayer("burstRifle", GUN_POSES, LONG_VIEW_SIZE),
  weaponLayer("sniper", GUN_POSES, LONG_VIEW_SIZE),
  weaponLayer("rocketLauncher", GUN_POSES, LONG_VIEW_SIZE),
  weaponLayer("minigun", GUN_POSES, LONG_VIEW_SIZE),
  weaponLayer("knife", [SWINGS.stab]),
  weaponLayer("bat", [SWINGS.slash]),
  weaponLayer("spear", [SWINGS.stab], LONG_VIEW_SIZE),
  weaponLayer("axe", [SWINGS.slash]),
  weaponLayer("guitar", [SWINGS.slash]),
  weaponLayer("sawBat", [SWINGS.slash]),
  ...(["machete", "sledge", "katana", "baton"] as const).map(blade => weaponLayer(blade, [SWINGS.slash], LONG_VIEW_SIZE)),
  // The chainsaw is held out like a gun for as long as it runs.
  weaponLayer("chainsaw", GUN_POSES),
  // What guns turn into as they climb the tiers, each drawn in its tier's color.
  ...LOOKS.map(({ name, art }) => heldLayer(`look-${name}`, { ...art, bright: LOOK_BRIGHTNESS }, GUN_POSES, LOOK_VIEW_SIZE)),
  { name: "zombie-basic", model: `${CHARACTERS}/Zombie_Basic.gltf`, height: 1.8, viewSize: 5.8, animations: ZOMBIE, directions: CREATURE_DIRECTIONS },
  { name: "zombie-chubby", model: `${CHARACTERS}/Zombie_Chubby.gltf`, height: 2, viewSize: 5.6, animations: ZOMBIE, directions: CREATURE_DIRECTIONS },
  { name: "zombie-ribcage", model: `${CHARACTERS}/Zombie_Ribcage.gltf`, height: 1.7, viewSize: 5, animations: RIBCAGE, directions: CREATURE_DIRECTIONS },
  { name: "zombie-brute", model: `${CHARACTERS}/Zombie_Arm.gltf`, height: 2.8, viewSize: 8, animations: ZOMBIE, directions: CREATURE_DIRECTIONS },
  { name: "dog-pug", model: `${CHARACTERS}/Characters_Pug.gltf`, height: 0.72, viewSize: 3, animations: DOG, directions: CREATURE_DIRECTIONS },
  { name: "dog-shepherd", model: `${CHARACTERS}/Characters_GermanShepherd.gltf`, height: 1, viewSize: 3.6, animations: DOG, directions: CREATURE_DIRECTIONS },
  ...DRESSED_ZOMBIES,
];

/**
 * One look a defense has, baked from a model the model maker made (`tools/model-maker`).
 */
export interface TDefenseJob {
  readonly look: TDefenseLook;
  /** The model's name */
  readonly model: string;
  /** Which ways it's drawn turned, in degrees clockwise from its own, as they look on the screen */
  readonly turns: readonly number[];
  /** How high it's mounted, in world units, for a part that turns on top of another: it casts no shadow */
  readonly mount?: number;
  /** The point shots leave from, in the model's own space, for a gun: across, up and toward the front */
  readonly tip?: readonly [number, number, number];
}

/**
 * Lists turns evenly through part of a circle.
 *
 * @param count How many
 * @param through How far round they go, in degrees
 * @returns The turns, from 0
 */
function turnsThrough(count: number, through = 360): number[] {
  return Array.from({ length: count }, (_, step) => (step / count) * through);
}

/**
 * Every look the defenses have. Guns are drawn turned every way they can aim, and blades through a
 * quarter turn, which looks the same as where it began.
 */
export const DEFENSE_JOBS: readonly TDefenseJob[] = [
  { look: "turretBase", model: "turretBase", turns: [0] },
  { look: "turretGun", model: "turretGun", turns: turnsThrough(32), mount: 0.56, tip: [0.95, 0.24, 0] },
  { look: "spikes", model: "spikes", turns: [0] },
  { look: "spikesTurned", model: "spikes", turns: [90] },
  { look: "vent", model: "vent", turns: [0] },
  { look: "ventTurned", model: "vent", turns: [90] },
  { look: "ventLit", model: "ventLit", turns: [0] },
  { look: "ventLitTurned", model: "ventLit", turns: [90] },
  { look: "bladeBase", model: "bladeBase", turns: [0] },
  { look: "blades", model: "blades", turns: turnsThrough(8, 90), mount: 0.42 },
  { look: "tesla", model: "tesla", turns: [0] },
  { look: "teslaLit", model: "teslaLit", turns: [0] },
  { look: "boombox", model: "boombox", turns: [0] },
  { look: "boomboxBeat", model: "boomboxBeat", turns: [0] },
  { look: "mortarBase", model: "mortarBase", turns: [0] },
  { look: "mortarTube", model: "mortarTube", turns: turnsThrough(16), mount: 0, tip: [0.54, 0.86, 0] },
];

/**
 * Icons for every weapon, for the HUD and the wall stations.
 */
export const ICON_JOBS: readonly TIconJob[] = [...Object.entries(WEAPON_ART).map(([name, art]) => ({ name, art })), ...LOOKS.map(({ name, art }) => ({ name, art: { ...art, bright: ICON_BRIGHTNESS } }))]
  .map(({ name, art }) => ({ name: `icon-${name}`, art, size: 96, turned: name in GUNS && typeof art === "string" }));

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
  /** How the kit's character is dressed up as someone else */
  readonly outfit?: TOutfit;
}

/**
 * A survivor's close-up for the HUD and the setup screen.
 *
 * @param name The file name
 * @param model The kit model
 * @param meshes The meshes to show
 * @param outfit How they're dressed, for one the kit doesn't have
 * @returns The job
 */
function survivorPortrait(name: string, model: string, meshes: readonly string[], outfit?: TOutfit): TPortraitJob {
  return {
    name,
    model,
    height: 1.8,
    meshes,
    viewSize: 0.85,
    focusHeight: 1.42,
    focusSide: -0.15,
    elevation: 14,
    size: 128,
    clip: /^Idle$/,
    progress: 0.35,
    angle: Math.PI * 0.4,
    outline: { thickness: 3, color: { r: 26, g: 20, b: 16, a: 255 } },
    ...(outfit && { outfit }),
  };
}

/**
 * The close-ups: the basic zombie for the app icon (`icon-portrait.png`, the source the icon files
 * are made from), and every survivor for the HUD.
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
  survivorPortrait("portrait-survivor", SURVIVOR_MODEL, [SURVIVOR_BODY]),
  ...OTHER_SURVIVORS.map(({ id, model, meshes, outfit }) => survivorPortrait(`portrait-${id}`, model, meshes, outfit)),
  // The pug that tags along, for the armory: all of it, turned to show its pack.
  {
    name: "portrait-pug",
    model: `${CHARACTERS}/Characters_Pug.gltf`,
    height: 1,
    viewSize: 1.45,
    focusHeight: 0.5,
    elevation: 14,
    size: 192,
    clip: /^Idle$/,
    progress: 0.2,
    angle: Math.PI * 0.3,
    outline: { thickness: 3, color: OUTLINE.color },
  },
];
