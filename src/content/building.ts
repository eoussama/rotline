import { t } from "../core/words";



/**
 * What a wall is made of, each tougher than the last.
 */
export type TWallTier = "wood" | "steel" | "concrete";

/**
 * A wall of one make: what it's called, what it costs, how much it takes to break, and the color of its
 * broken bits.
 */
export interface TWallSpec {
  /** What the armory calls it */
  readonly name: string;
  readonly description: string;
  /** What the prompt calls a wall and a gate of it */
  readonly wall: string;
  readonly gate: string;
  readonly makeOver: string;
  /** What a wall of it costs built from nothing: making a lesser one over costs the difference */
  readonly price: number;
  /** How many of a walker's blows break it */
  readonly health: number;
  /** How long a way round zombies would rather walk than break through it new, in tiles */
  readonly toll: number;
  /** The color of its broken bits, as CSS */
  readonly chips: string;
  /** Its color in the armory, as CSS */
  readonly color: string;
}

/**
 * Every make of wall, from the weakest up: a wall starts as the first, and is made over into the next.
 */
export const WALL_TIERS = ["wood", "steel", "concrete"] as const satisfies readonly TWallTier[];

/**
 * What each make is like.
 */
export const WALLS: Readonly<Record<TWallTier, TWallSpec>> = {
  wood: { name: t("Wooden walls"), description: t("Build walls and gates that hold a crowd off for a while"), wall: t("Wooden wall"), gate: t("Wooden gate"), makeOver: t("Make it wood"), price: 100, health: 22, toll: 7, chips: "#9a6b41", color: "#c98d55" },
  steel: { name: t("Steel walls"), description: t("Clad your walls and gates in steel"), wall: t("Steel wall"), gate: t("Steel gate"), makeOver: t("Make it steel"), price: 300, health: 60, toll: 13, chips: "#7f8b93", color: "#9fb4c2" },
  concrete: { name: t("Concrete walls"), description: t("Cast your walls and gates in concrete"), wall: t("Concrete wall"), gate: t("Concrete gate"), makeOver: t("Make it concrete"), price: 700, health: 140, toll: 20, chips: "#a59f94", color: "#cfc8bb" },
};

/**
 * How building goes.
 */
export const BUILD_RULES = {
  /** How much dearer each piece standing makes the next, and what prices round to */
  growth: 1.03,
  priceStep: 5,
  /** What a gate costs and takes, against a wall of the same make */
  gate: { price: 2.5, health: 0.8 },
  /** Mending a piece: in how many steps from broken to whole, the share of its worth mending all of it costs, and the seconds a step takes */
  mend: { steps: 4, share: 0.5, seconds: 0.35 },
  /** The share of what was paid that taking a whole piece down gives back */
  salvage: 0.5,
  /** How far from the player's feet the mouse can build, in world units */
  reach: 104,
  /** How near a piece's edge the player's feet must be to mend it outside build mode, in world units */
  mendReach: 20,
  /** How much closer than touching a gate the player's feet come before it opens for them, and how clear of it they must be for it to shut, in world units */
  gateReach: { opens: 3, shuts: 3 },
  /** How long a piece just built can't be made over, in seconds, so a double tap doesn't */
  fresh: 0.35,
  /** How thick walls and gates stand, on the ground, in world units */
  thickness: 10,
} as const;
