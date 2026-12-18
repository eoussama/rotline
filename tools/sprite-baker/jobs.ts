import type { TAnimationSpec } from "../../src/art/sheet";



/**
 * An animation to bake from a model's clip.
 */
export interface TClipSpec extends TAnimationSpec {
  /** Matches the model's animation clip name */
  readonly clip: RegExp;
}

/**
 * A character model to bake into an 8-direction animated sprite sheet.
 */
export interface TBakeJob {
  /** The output name: `assets/baked/<name>.webp` and `.json` */
  readonly name: string;
  /** The model's URL on the development server, such as `/art-sources/...gltf` */
  readonly model: string;
  /** How tall the character stands, in world units (a survivor is 1.8) */
  readonly height: number;
  /** How much of the world a frame shows, top to bottom; sets the frame size */
  readonly viewSize: number;
  readonly animations: readonly TClipSpec[];
  /** Extra turn, in radians, for models that don't face +Z */
  readonly yawOffset?: number;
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
 * Where the Quaternius kit's characters are served from in development.
 */
const KIT = "/art-sources/quaternius-zombie-kit/Characters/glTF";

/**
 * Survivors hold their gun in every animation used here.
 */
const SURVIVOR: readonly TClipSpec[] = [
  { name: "idle", clip: /^Idle_Gun$/, frames: 6, fps: 8, loop: true },
  { name: "walk", clip: /^Walk_Gun$/, frames: 8, fps: 12, loop: true },
  { name: "run", clip: /^Run_Gun$/, frames: 8, fps: 14, loop: true },
  { name: "hit", clip: /^HitReact$/, frames: 4, fps: 12, loop: false },
  { name: "death", clip: /^Death$/, frames: 8, fps: 12, loop: false },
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
const RIBCAGE: readonly TClipSpec[] = ZOMBIE
  .filter(spec => spec.name !== "attack")
  .map(spec => (spec.name === "run" ? { ...spec, clip: /^Run$/ } : spec));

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
 * Everything the baker bakes: the survivor, and the zombie roster for this and later phases.
 */
export const BAKE_JOBS: readonly TBakeJob[] = [
  { name: "survivor-sam", model: `${KIT}/Characters_Sam_SingleWeapon.gltf`, height: 1.8, viewSize: 2.6, animations: SURVIVOR },
  { name: "zombie-basic", model: `${KIT}/Zombie_Basic.gltf`, height: 1.8, viewSize: 2.6, animations: ZOMBIE },
  { name: "zombie-chubby", model: `${KIT}/Zombie_Chubby.gltf`, height: 2, viewSize: 2.8, animations: ZOMBIE },
  { name: "zombie-ribcage", model: `${KIT}/Zombie_Ribcage.gltf`, height: 1.7, viewSize: 2.6, animations: RIBCAGE },
  { name: "zombie-brute", model: `${KIT}/Zombie_Arm.gltf`, height: 2.8, viewSize: 4, animations: ZOMBIE },
  { name: "dog-shepherd", model: `${KIT}/Characters_GermanShepherd.gltf`, height: 1, viewSize: 2.6, animations: DOG },
];

/**
 * A close-up still for the app icon: the basic zombie, head and shoulders, turned slightly toward
 * the viewer. Saved as `assets/baked/icon-portrait.png`, the source the icon files are made from.
 */
export const PORTRAIT = {
  name: "icon-portrait",
  model: `${KIT}/Zombie_Basic.gltf`,
  height: 1.8,
  /** How much of the world the image shows, top to bottom */
  viewSize: 1.25,
  /** The height the camera centers on: the head */
  focusHeight: 1.38,
  /** A lower angle than the game camera, to see the face */
  elevation: 18,
  size: 512,
  clip: /^Idle$/,
  /** The point in the clip to freeze, from 0 to 1 */
  progress: 0.35,
  /** Screen-space facing, in radians: slightly to the right of facing the viewer */
  angle: Math.PI * 0.38,
  outline: { thickness: 7, color: { r: 26, g: 20, b: 16, a: 255 } },
} as const;
