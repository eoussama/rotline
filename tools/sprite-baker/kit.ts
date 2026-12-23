/**
 * Where the art the baker reads is served from in development.
 */

/**
 * The Quaternius zombie kit's characters, the survivor and the zombies.
 */
export const CHARACTERS = "/art-sources/quaternius-zombie-kit/Characters/glTF";

/**
 * The kit's weapons, each as its own model.
 */
export const WEAPONS = "/art-sources/quaternius-zombie-kit/Weapons/glTF";

/**
 * Quaternius' Ultimate Gun Pack: more guns in the kit's style, as OBJ models with their materials.
 */
export const GUN_PACK = "/art-sources/Ultimate Gun Pack by Quaternius/OBJ";

/**
 * More of Quaternius' guns, the same pack as GLB models.
 */
export const ULTIMATE_GUNS = "/art-sources/quaternius-ultimate-guns/Guns";

/**
 * Where the model maker (`tools/model-maker`, run with Blender) saves what no pack has: weapons,
 * what dressed-up characters wear, and defenses.
 */
export const MADE = "/art-sources/made";

/**
 * The name the baker gives a weapon it puts in the survivor's hand, so it can be shown alone.
 */
export const HELD = "Held";

/**
 * A weapon from outside the kit, held as the kit's survivor holds a kit weapon: in the same hand,
 * at the same grip. Its barrel runs along X and its top along Y, its grip at its origin, as the
 * gun pack's models are.
 */
export interface THeldArt {
  /** The model: a gun pack OBJ, or the name of one built in the kit's style */
  readonly model: string;
  /** The kit weapon it's held like */
  readonly like: string;
  /** How long it's held, in the kit's units: the kit's pistol is 0.87 long and its rifle 1.47 */
  readonly length: number;
  /** How it's gripped: a gun, by default, or a blade, swung with its edge ahead */
  readonly grip?: "gun" | "blade";
  /** Materials repainted, by name, such as a tool's body in yellow */
  readonly paint?: Readonly<Record<string, string>>;
}
