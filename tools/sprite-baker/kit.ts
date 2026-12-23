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
 * What that pack fits to its guns: scopes, silencers and the like, to the guns' own scale.
 */
export const GUN_PARTS_FOLDER = "/art-sources/quaternius-ultimate-guns/Accessories";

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
 * A part fitted to a gun, such as a scope. Parts and guns share a scale, and a part's origin is
 * where it's fixed on, so only its spot along the gun has to be told; how high the gun's surface is
 * there is found from the gun itself.
 */
export interface TFittedPart {
  /** The part's file name, without its extension */
  readonly part: string;
  /** The side of the gun it's fixed to: `muzzle` and `rear` are the two ends of its barrel */
  readonly side: "top" | "bottom" | "muzzle" | "rear";
  /** How far along the gun it's fixed, from the grip toward the muzzle, for its top and bottom */
  readonly at?: number;
  /** How high up the gun it's fixed, from the grip, for its rear */
  readonly up?: number;
  /** How far off the surface it stands, negative to sink in */
  readonly off?: number;
  /** How far it's turned about the gun's sides, in degrees, such as a bipod folded forward */
  readonly turn?: number;
  /** Whether it hangs upside down, such as a flashlight under a barrel */
  readonly flip?: boolean;
  /** How large it's drawn, against its own size */
  readonly size?: number;
}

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
  /** How many times brighter than its own its colors are, for a dark gun whose tier's tint would be lost on it */
  readonly bright?: number;
  /** What's fitted to it; `length` is the gun's own, without them */
  readonly parts?: readonly TFittedPart[];
}
