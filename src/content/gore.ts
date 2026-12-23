import type { TZombieKind } from "./zombies";



/**
 * The pieces the gore cutter cuts from a zombie model: its head, forearms and lower legs.
 */
export type TGorePart = "head" | "arm-left" | "arm-right" | "leg-left" | "leg-right";

/**
 * The zombie models gore is cut from, by the look they give.
 */
export type TGoreLook = "walker" | "bloater" | "brute" | "runner";

/**
 * Loose gore that fits any zombie: torn flesh and broken bones.
 */
export const LOOSE_GORE = ["chunk-1", "chunk-2", "chunk-3", "bone-1", "bone-2"] as const;

/**
 * The pieces each model has. The skeletal runner has no head or arms of its own to lose.
 */
export const GORE_PARTS: Readonly<Record<TGoreLook, readonly TGorePart[]>> = {
  walker: ["head", "arm-left", "arm-right", "leg-left", "leg-right"],
  bloater: ["head", "arm-left", "arm-right", "leg-left", "leg-right"],
  brute: ["head", "arm-left", "arm-right", "leg-left", "leg-right"],
  runner: ["leg-left", "leg-right"],
};

/**
 * Which model's pieces each zombie kind sheds, or `null` for those that only shed loose gore. The
 * boss is a bigger brute; crawlers are runners.
 */
export const GORE_LOOK: Readonly<Record<TZombieKind, TGoreLook | null>> = {
  walker: "walker",
  runner: "runner",
  crawler: "runner",
  bloater: "bloater",
  brute: "brute",
  spitter: "bloater",
  screamer: "walker",
  leaper: "walker",
  riot: "walker",
  ember: "walker",
  gravecaller: "walker",
  hound: null,
  butcher: "bloater",
  boss: "brute",
  matriarch: "bloater",
  sawyer: "bloater",
};

/**
 * How many tumbled poses each piece is baked in, for variety where it lands.
 */
export const GORE_POSES = 3;

/**
 * A piece's name in the gore sheet.
 *
 * @param look The model it's cut from
 * @param part The piece
 * @returns The name, such as `walker-head`
 */
export function gorePiece(look: TGoreLook, part: TGorePart): string {
  return `${look}-${part}`;
}

/**
 * Every piece in the gore sheet, by name.
 *
 * @returns The names
 */
export function goreNames(): string[] {
  return [
    ...Object.entries(GORE_PARTS).flatMap(([look, parts]) => parts.map(part => gorePiece(look as TGoreLook, part))),
    ...LOOSE_GORE,
  ];
}
