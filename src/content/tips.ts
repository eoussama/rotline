import type { TBindable } from "../core/bindings";
import type { TStation } from "../core/stations";
import type { TAction, TDevice } from "../input/player-input";

import { t } from "../core/words";



/**
 * Something the player does that a tip waits for.
 */
export type TDeed = TAction | "move" | "shoot";

/**
 * Something within the player's reach that a tip can be about.
 */
export type TNearby = TStation["kind"] | "perk" | "box" | "trap" | "door" | "window" | "barrel" | "hydrant" | "car" | "parts" | "getaway";

/**
 * What goes on around the player, as far as tips care.
 */
export interface TTipScene {
  /** Seconds since the run started */
  readonly seconds: number;
  readonly round: number;
  readonly onBreak: boolean;
  /** What's in reach, or `null` */
  readonly nearby: TNearby | null;
  /** What the player holds overhead, or `null` */
  readonly holding: "defense" | "prop" | null;
  /** How full the magazine is, from 0 to 1, and whether there are rounds to refill it with */
  readonly magazine: number;
  readonly spare: boolean;
  /** The player's health, from 0 to 1 */
  readonly health: number;
  /** How many zombies are close */
  readonly close: number;
  readonly kills: number;
  /** How many of each are carried */
  readonly grenades: number;
  readonly mines: number;
  /** Whether a second gun is carried, the ability is charged, there's anything to build with, and the round asks for something */
  readonly spareGun: boolean;
  readonly charged: boolean;
  readonly builds: boolean;
  readonly goal: boolean;
  /** Whether they're at the wheel of a car */
  readonly drives: boolean;
}

/**
 * Every tip.
 */
export type TTipId = "move" | "shoot" | "reload" | "melee" | "dash" | "points" | "wounded" | "window" | "door" | "bench" | "stand" | "explosives" | "perk" | "box" | "trap" | "chest" | "crate" | "placing" | "barrel" | "hydrant" | "car" | "parts" | "drive" | "garage" | "throwing" | "ability" | "grenade" | "mine" | "swap" | "goal" | "early" | "build" | "getaway";

/**
 * A tip: when it matters, and what it says.
 */
export interface TTipSpec {
  readonly id: TTipId;
  /** Whether it matters now */
  readonly when: (scene: TTipScene) => boolean;
  /** What the player does once they've got it, which ticks it off, if anything */
  readonly until?: TDeed;
  /** Whether nothing else makes sense before it, so it comes first */
  readonly basic?: boolean;
  /** Whether it's worth saying in the thick of a fight, when it helps most */
  readonly urgent?: boolean;
  /** Whether it's about something in reach or in hand, so it comes up soon after the one before */
  readonly nearby?: boolean;
  /** What it says, with a gap for each key or button, such as `{reload}`; by touch where that's worded otherwise */
  readonly text: string;
  readonly touch?: string;
  /** On a gamepad, where that's worded otherwise */
  readonly pad?: string;
}

/**
 * The gaps in tips that name a key or a button, and what each stands for. `{move}` and `{fire}` are the
 * mouse's and the sticks' too, so they're named on their own.
 */
export const TIP_KEYS: Readonly<Record<string, TBindable>> = { reload: "reload", melee: "melee", dash: "dash", use: "interact", ability: "ability", grenade: "grenade", mine: "plant", swap: "swap", next: "nextRound", build: "build", up: "up", down: "down", left: "left", right: "right" };

/**
 * Checks for something in reach.
 *
 * @param kinds What to look for
 * @returns Tells whether any of it is
 */
function at(...kinds: readonly TNearby[]): (scene: TTipScene) => boolean {
  return ({ nearby }) => nearby !== null && kinds.includes(nearby);
}

/**
 * Every tip, from what matters most: the first that matters now and hasn't been learned is the one shown.
 */
export const TIPS: readonly TTipSpec[] = [
  { id: "move", basic: true, when: ({ seconds }) => seconds > 0.6, until: "move", text: t("Move with {move}"), pad: t("Move with the left stick"), touch: t("Drag on the left side to move") },
  { id: "shoot", basic: true, when: ({ seconds }) => seconds > 1.5, until: "shoot", text: t("Aim with the mouse, and {fire} to shoot"), pad: t("Aim with the right stick, and shoot with {fire}"), touch: t("Drag on the right side to aim, and farther out to shoot") },
  { id: "drive", nearby: true, urgent: true, when: ({ drives }) => drives, text: t("{up} is the gas, {down} brakes and backs up, {left} and {right} steer. {dash} is the handbrake, to slide round corners"), pad: t("Point the left stick where to drive. {dash} is the handbrake, to slide round corners"), touch: t("Drag on the left side to where you want to drive. The handbrake button slides you round corners") },
  { id: "garage", nearby: true, urgent: true, when: at("garage"), until: "reload", text: t("You're in a repair station's bay: {reload} shows what it can do for your car, and what that costs"), touch: t("You're in a repair station's bay: the wrench button shows what it can do for your car, and what that costs") },
  { id: "wounded", when: ({ health }) => health < 0.4, urgent: true, text: t("Badly hurt? Keep moving: zombies drop healing more often now") },
  { id: "dash", when: ({ close, health }) => close >= 3 || health < 0.7, until: "dash", urgent: true, text: t("{dash} dashes you out of trouble, and nothing hurts you as it starts"), touch: t("The arrow button dashes you out of trouble, and nothing hurts you as it starts") },
  { id: "reload", when: ({ magazine, spare }) => magazine <= 0.35 && spare, until: "reload", urgent: true, text: t("{reload} reloads. Do it before you run dry"), touch: t("The round arrow button reloads. Do it before you run dry") },
  { id: "melee", when: ({ close, kills }) => close >= 1 && kills >= 3, until: "melee", urgent: true, text: t("Right click or {melee} swings your blade, which takes no ammo"), pad: t("{melee} swings your blade, which takes no ammo"), touch: t("The blade button swings, which takes no ammo") },
  { id: "placing", nearby: true, when: ({ holding }) => holding === "defense", until: "interact", text: t("Carry it where they'll pass. {reload} turns it, {use} sets it down"), touch: t("Carry it where they'll pass, then tap the prompt to set it down") },
  { id: "throwing", nearby: true, when: ({ holding }) => holding === "prop", text: t("{fire} throws it at them, {use} sets it down to block a way"), touch: t("Push the right side to throw it at them, or tap the prompt to set it down") },
  { id: "window", nearby: true, when: at("window"), until: "interact", text: t("They climb in through windows. Hold {use} to nail boards back on"), touch: t("They climb in through windows. Hold the prompt to nail boards back on") },
  { id: "bench", nearby: true, when: at("bench"), until: "interact", text: t("The bench improves the gun in your hand: pay, then pick a card") },
  { id: "stand", nearby: true, when: at("gun", "melee"), until: "interact", text: t("Buy what's on the stand. Guns can be refilled here too") },
  { id: "explosives", nearby: true, when: at("explosive"), until: "interact", text: t("This stand fills you up on explosives") },
  { id: "perk", nearby: true, when: at("perk"), until: "interact", text: t("A perk lasts all run. Buy it again to make it stronger") },
  { id: "box", nearby: true, when: at("box"), until: "interact", text: t("The box rolls a random weapon. Take it before the lid closes") },
  { id: "trap", nearby: true, when: at("trap"), until: "interact", text: t("Switch it on and lead them through the street. Stay off it yourself") },
  { id: "chest", nearby: true, when: at("chest"), until: "interact", text: t("Supply chests cost nothing. Each opens once a run") },
  { id: "crate", nearby: true, when: at("defense"), until: "interact", text: t("Buy a defense here, then carry it where you need it") },
  { id: "getaway", nearby: true, when: at("getaway"), text: t("Bring what the boat is missing here, one part at a time") },
  { id: "door", nearby: true, when: at("door"), until: "interact", text: t("Pay to clear the way: there's more to buy behind it") },
  { id: "barrel", nearby: true, when: at("barrel"), text: t("Shoot a barrel to set it off: red and orange ones blow up, others spill. {use} picks it up"), touch: t("Shoot a barrel to set it off: red and orange ones blow up, others spill. Tap to pick it up") },
  { id: "hydrant", nearby: true, when: at("hydrant"), text: t("Shoot or hit a hydrant until it bursts: its water holds them back until it runs dry") },
  { id: "parts", nearby: true, when: at("parts"), text: t("This one won't go as it is. Gas cans, tires and engines lie about town: carry one here and {use} puts it in"), touch: t("This one won't go as it is. Gas cans, tires and engines lie about town: carry one here and tap the prompt") },
  { id: "car", nearby: true, when: at("car"), text: t("Shoot a car and it smokes, then burns, then blows up. Get clear before it does") },
  { id: "ability", when: ({ charged, close }) => charged && close >= 1, until: "ability", text: t("Your ability is ready: {ability} uses it, and kills charge it again"), touch: t("Your ability is ready: tap the glowing button. Kills charge it again") },
  { id: "grenade", when: ({ grenades, close }) => grenades > 0 && close >= 4, until: "grenade", text: t("{grenade} throws a grenade where you aim"), touch: t("The grenade button throws one where you aim") },
  { id: "mine", when: ({ mines, onBreak, round }) => mines > 0 && onBreak && round >= 1, until: "plant", text: t("{mine} plants a bomb at your feet, which goes off as they come near"), touch: t("The bomb button plants one at your feet, which goes off as they come near") },
  { id: "swap", when: ({ spareGun }) => spareGun, until: "swap", text: t("{swap} or the wheel swaps guns"), pad: t("{swap} swaps guns"), touch: t("Tap your other gun to swap to it") },
  { id: "points", when: ({ kills }) => kills >= 4, text: t("Kills and coins earn points, which pay for everything in town") },
  { id: "goal", when: ({ goal, round }) => goal && round >= 2, text: t("Every round sets a goal, by the round's number. Meeting it pays") },
  { id: "early", when: ({ onBreak, round }) => onBreak && round >= 2, until: "nextRound", text: t("{next} starts the next round now, for more points"), touch: t("Tap Start now to skip the wait, for more points") },
  { id: "build", when: ({ builds, onBreak, round }) => builds && onBreak && round >= 1, until: "build", text: t("{build} takes out the hammer, to build walls and gates. Again puts it away"), touch: t("The hammer button builds walls and gates. Again puts it away") },
];

/**
 * Finds what a tip says on a device.
 *
 * @param tip The tip
 * @param device The device
 * @returns The text, with its gaps
 */
export function tipText(tip: TTipSpec, device: TDevice): string {
  return (device === "touch" ? tip.touch : device === "gamepad" ? tip.pad : null) ?? tip.text;
}
