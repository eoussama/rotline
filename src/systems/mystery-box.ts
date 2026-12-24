import type { TNullable } from "@eoussama/core";
import type { Sprite } from "excalibur";
import type { TLabel } from "../actors/sign";
import type { TLitPiece } from "../art/lit-piece";
import type { Stage } from "../art/stage";
import type { TExplosive } from "../content/explosives";
import type { TStock } from "../core/armory";
import type { TBoxPrize } from "../core/box";
import type { TTile } from "../core/grid";
import type { TLedgerSection } from "../core/ledger";
import type { TLevel } from "../core/level";
import type { TLoadout } from "../core/loadout";
import type { TRandom } from "../core/random";
import type { TScore } from "../core/scoring";
import type { TOffer } from "../core/stations";
import type { Turn } from "../core/turn";
import type { TBox, TVec } from "../core/vec";

import type { TWeaponId } from "../resources";
import { isDefined } from "@eoussama/core";

import { Actor, vec } from "excalibur";
import { Sign } from "../actors/sign";
import { explosivePrize } from "../art/explosives";
import { placeLit } from "../art/lit-piece";
import { propPiece, showPiece } from "../art/map-art";
import { EXPLOSIVE_KINDS } from "../content/explosives";
import { inStock } from "../core/armory";
import { boxOffer, boxPrice, boxWeapons, nextSpot, prizeName, reelStep, rollPrize, usesBeforeMoving } from "../core/box";
import { points } from "../core/format";
import { reachPoint } from "../core/grid";
import { ledgerSection } from "../core/ledger";
import { PerSeat } from "../core/turn";
import { distance } from "../core/vec";
import { t } from "../core/words";
import { Resources } from "../resources";
import { SETTINGS } from "../settings";



/**
 * The box's glow and sign color.
 */
const BOX_COLOR = "#b48cff";


/**
 * What the reel shows: a weapon's icon, or grenades' or sensor bombs'.
 */
type TPrizeLook = TWeaponId | TExplosive;

/**
 * How wide the weapons' icons are, in their own pixels, which the explosives' match.
 */
const ICON_PIXELS = 96;

/**
 * How many weapons the reel passes before it lands on the prize: it starts fast and slows, so the
 * last few each hang a beat.
 */
const REEL_STEPS = 26;

/**
 * How much bigger an icon pops as it lands on the reel, easing back, and how fast.
 */
const POP = { scale: 0.14, seconds: 0.12 } as const;

/**
 * How far the box trembles either way while it spins, in world units.
 */
const SHAKE = 1.2;

/**
 * What the box tells the scene, for sound and light.
 */
export interface TBoxListeners {
  /** The reel moved on to another weapon */
  readonly tick: (at: TVec, step: number) => void;
  /** The reel landed on the prize */
  readonly reveal: (at: TVec, color: string) => void;
}

/**
 * How large weapon icons are drawn over the box.
 */
const ICON_SCALE = 0.4;

/**
 * Icons float above everything.
 */
const ICON_DEPTH = 8.5;

/**
 * How far over the sign's top the prize icon's middle floats.
 */
const ICON_GAP = 8;

/**
 * Where the box is in a roll: waiting, spinning, offering its prize, or gone while it moves.
 */
type TBoxPhase = "idle" | "spinning" | "offering" | "away";

/**
 * All there is to know about the box, which everyone who plays along must agree on.
 */
interface TBoxState {
  readonly spot: number;
  readonly phase: TBoxPhase;
  readonly payer: number;
  readonly prize: TNullable<TBoxPrize>;
  readonly usesLeft: number;
}

/**
 * The box offer the player stands at.
 */
export interface TBoxInReach {
  readonly offer: TOffer;
  readonly distance: number;
  /** The box, to highlight */
  readonly view: Actor;
}

/**
 * The mystery box: it stands on one of the level's box spots, spins for a random prize when paid,
 * offers it for a while to whoever paid, and after a few uses moves to another spot. Empty spots show
 * nothing.
 */
export class MysteryBox {
  /** The round being played, which sets the box's price and how upgraded its guns come */
  round = 1;
  /** How many upgrades more its guns come with for each player, such as from a perk */
  readonly #lucks: PerSeat<number>;
  /** What each player's runs can bring, and what they unlocked since the last, which it rolls first */
  readonly #stocks: PerSeat<TStock>;
  readonly #turn: Turn;
  /** The seat of whoever paid for the roll under way, whose prize it is */
  #payer = 0;
  readonly #stage: Stage;
  readonly #level: TLevel;
  readonly #random: TRandom;
  /** Each spot's chest and glow, shown while the box stands there */
  readonly #spots: (TLitPiece & { readonly reach: TVec })[] = [];
  readonly #sign: Sign;

  /**
   * The box's sign, shown only near the player.
   *
   * @returns The sign
   */
  get labels(): readonly TLabel[] {
    return [this.#sign];
  }

  readonly #icon: Actor;
  readonly #icons = new Map<TPrizeLook, Sprite>();
  /** Everything the reel runs through as it spins: every weapon the box has, then the explosives */
  readonly #reel: readonly TPrizeLook[];
  readonly #on: TBoxListeners;
  /** The reel's step shown last, to tick as it moves on */
  #shownStep = -1;
  /** Seconds left of the icon's pop */
  #pop = 0;
  #spot = 0;
  #phase: TBoxPhase = "idle";
  #timer = 0;
  #usesLeft = 0;
  #prize: TNullable<TBoxPrize> = null;

  /**
   * Sets up the box with no spots yet; it stands on the first one the town adds.
   *
   * @param stage The town's stage
   * @param level The level, whose walls the box stands against
   * @param random The random generator
   * @param turn Whose turn it is
   * @param on What to call as the reel ticks and lands
   * @param stocks What a seat's player's runs can bring
   */
  constructor(stage: Stage, level: TLevel, random: TRandom, turn: Turn, on: TBoxListeners, stocks: (seat: number) => TStock) {
    const stock = stocks(turn.here);

    this.#stage = stage;
    this.#level = level;
    this.#random = random;
    this.#turn = turn;
    this.#on = on;
    this.#lucks = new PerSeat(turn, () => 0);
    this.#stocks = new PerSeat(turn, stocks);
    this.#reel = [...boxWeapons(stock).guns, ...boxWeapons(stock).melee, ...EXPLOSIVE_KINDS.filter(kind => inStock(stock, "explosive", kind))];
    // The sign and the weapon over it move with the box, so they stay in the scene wherever it is.
    this.#sign = stage.add(new Sign(), true);
    this.#icon = stage.add(new Actor({ z: ICON_DEPTH, scale: vec(ICON_SCALE, ICON_SCALE) }), true);
    // Painted now: a painted sprite takes a moment to load, and the reel shows them at once.
    this.#iconFor("grenade");
    this.#iconFor("mine");
    this.#reset();
  }

  /**
   * How many upgrades more the player's guns from it come with, such as from a perk.
   *
   * @returns How many
   */
  get luck(): number {
    return this.#lucks.now;
  }

  /**
   * Changes how many upgrades more the player's guns from it come with.
   *
   * @param luck How many
   */
  set luck(luck: number) {
    this.#lucks.now = luck;
  }

  /**
   * Adds spots the box can stand on.
   *
   * @param tiles The spots' tiles
   */
  add(tiles: readonly TTile[]): void {
    for (const tile of tiles) {
      // As large as its tile allows.
      const placed = placeLit(this.#stage, this.#level, tile, propPiece("chest-special"), BOX_COLOR);

      this.#spots.push({ ...placed, reach: reachPoint(this.#level.grid, tile, placed.body.pos.x) });
    }

    this.#show();
  }

  /**
   * The ground the box's base covers where it stands, which the player can't walk through. The
   * pallet left on an empty spot doesn't block.
   *
   * @returns The base, if the box is anywhere
   */
  get blockers(): readonly TBox[] {
    const spot = this.#phase === "away" ? undefined : this.#spots[this.#spot];

    return spot ? [spot.base] : [];
  }

  /**
   * Puts the box on its first spot, idle.
   */
  #reset(): void {
    this.#spot = 0;
    this.#phase = "idle";
    this.#prize = null;
    this.#usesLeft = usesBeforeMoving(this.#random);
    this.#show();
  }

  /**
   * Finds the box if the player stands at it, with what it offers now.
   *
   * @param feet Where the player stands
   * @param score The run's score
   * @param range How far the player can reach
   * @param loadout What the player carries
   * @returns The offer, or `null`
   */
  nearest(feet: TVec, score: TScore, range: number, loadout: TLoadout): TNullable<TBoxInReach> {
    const spot = this.#spots[this.#spot];

    if (!isDefined(spot) || this.#phase === "away") {
      return null;
    }

    const gap = distance(spot.reach, feet);

    if (gap > range) {
      return null;
    }

    const offer = boxOffer(score, loadout, { round: this.round, stock: this.#stocks.now });

    // What's in it is for whoever paid.
    switch (this.#phase === "offering" && this.#payer !== this.#turn.seat ? "spinning" : this.#phase) {
      case "spinning":
        return { offer: { ...offer, blocked: "busy" }, distance: gap, view: spot.body };

      case "offering":
        return { offer: { action: "takePrize", label: this.#prize ? t("Take the {name}", { name: prizeName(this.#prize) }) : t("Take the prize"), price: 0, scoreGate: 0, blocked: null }, distance: gap, view: spot.body };

      default:
        return { offer, distance: gap, view: spot.body };
    }
  }

  /**
   * Changes what the player can win, for someone new in their seat, who has unlocked other things.
   *
   * @param stock What their runs can bring
   */
  restock(stock: TStock): void {
    this.#stocks.now = stock;
  }

  /**
   * Spins the box for a prize; the roll is already paid for.
   *
   * @param loadout What the player carries, which the prize never repeats
   */
  roll(loadout: TLoadout): void {
    const stock = this.#stocks.now;
    const prize = rollPrize(loadout, this.#random, { round: this.round, luck: this.luck, stock });

    if (!prize) {
      return;
    }

    const won = prize.kind === "gun" ? `gun:${prize.gun}` : prize.kind === "melee" ? `melee:${prize.melee}` : null;

    this.#prize = prize;
    this.#payer = this.#turn.seat;
    // Each thing newly unlocked comes up first just once.
    this.#stocks.now = { ...stock, fresh: stock.fresh.filter(key => key !== won) };
    this.#phase = "spinning";
    this.#timer = SETTINGS.box.spinSeconds;
    this.#usesLeft--;
  }

  /**
   * Where the box is, what it's doing, for whom, and what comes out of it.
   */
  readonly ledger: TLedgerSection = ledgerSection<TBoxState, number>({
    list: () => [[0, { spot: this.#spot, phase: this.#phase, payer: this.#payer, prize: this.#prize, usesLeft: this.#usesLeft }, this.#timer]],
    put: (_, { spot, phase, payer, prize, usesLeft }, timer) => {
      if (phase === "offering" && this.#phase !== "offering") {
        this.#pop = POP.seconds * 2;
      }

      this.#spot = spot;
      this.#phase = phase;
      this.#payer = payer;
      this.#prize = prize;
      this.#usesLeft = usesLeft;
      this.#timer = timer;

      return true;
    },
  });

  /**
   * Takes the prize on offer.
   *
   * @returns The prize, or `null` when none is on offer
   */
  take(): TNullable<TBoxPrize> {
    const prize = this.#phase === "offering" && this.#payer === this.#turn.seat ? this.#prize : null;

    if (isDefined(prize)) {
      this.#settle();
    }

    return prize;
  }

  /**
   * Runs the box's spin, offer and move for one frame.
   *
   * @param seconds The frame time
   */
  update(seconds: number): void {
    this.#timer -= seconds;

    this.#pop = Math.max(0, this.#pop - seconds);

    // What comes next is for whoever runs the game to say.
    if (this.#turn.follows) {
      this.#timer = Math.max(0, this.#timer);
      this.#show();

      return;
    }

    if (this.#phase === "spinning" && this.#timer <= 0) {
      this.#phase = "offering";
      this.#timer = SETTINGS.box.offerSeconds;
      this.#pop = POP.seconds * 2;

      const spot = this.#spots[this.#spot];

      if (spot) {
        this.#on.reveal({ x: spot.body.pos.x, y: this.#sign.top - ICON_GAP }, BOX_COLOR);
      }
    }
    else if (this.#phase === "offering" && this.#timer <= 0) {
      // An unclaimed prize is lost.
      this.#settle();
    }
    else if (this.#phase === "away" && this.#timer <= 0) {
      this.#spot = nextSpot(this.#level.boxes.length, this.#spot, this.#random);
      this.#usesLeft = usesBeforeMoving(this.#random);
      this.#phase = "idle";
    }

    this.#show();
  }

  /**
   * Ends a roll: the box waits again, or leaves to move once its uses run out.
   */
  #settle(): void {
    this.#prize = null;

    if (this.#usesLeft <= 0 && this.#level.boxes.length > 1) {
      this.#phase = "away";
      this.#timer = SETTINGS.box.awaySeconds;
    }
    else {
      this.#phase = "idle";
    }
  }

  /**
   * Gets the icon the reel shows for a weapon or explosives, made once.
   *
   * @param look What it shows
   * @returns The sprite
   */
  #iconFor(look: TPrizeLook): Sprite {
    let icon = this.#icons.get(look);

    if (!icon) {
      icon = look === "grenade" || look === "mine" ? explosivePrize(look, ICON_PIXELS) : Resources.icons[look].toSprite();
      this.#icons.set(look, icon);
    }

    return icon;
  }

  /**
   * Shows the box on its spot (or nowhere while away), its sign, and the icon over it while
   * spinning or offering.
   */
  #show(): void {
    const here = this.#phase === "away" ? -1 : this.#spot;

    this.#spots.forEach((spot, index) => {
      showPiece(spot, index === here);
      spot.glow.graphics.isVisible = index === here;
    });

    const spot = this.#spots[here];

    this.#sign.graphics.isVisible = isDefined(spot);
    this.#icon.graphics.isVisible = isDefined(spot) && (this.#phase === "spinning" || this.#phase === "offering");

    if (!isDefined(spot)) {
      return;
    }

    this.#sign.over(spot);

    const at = { x: spot.body.pos.x, y: this.#sign.top - ICON_GAP };
    const offering = this.#phase === "offering";

    this.#icon.pos.setTo(at.x, at.y);
    this.#sign.show({ title: t("Mystery box"), detail: offering ? t("Take it! {seconds}", { seconds: Math.ceil(this.#timer) }) : t("{points} points", { points: points(boxPrice(this.round)) }), color: BOX_COLOR, dim: false });

    // The chest trembles while it spins: a look only, so it never draws on the run's dice.
    spot.body.graphics.offset = vec(this.#phase === "spinning" ? (Math.random() * 2 - 1) * SHAKE : 0, 0);

    if (this.#phase === "spinning") {
      // The reel starts fast and slows into the prize, a weapon each step.
      const step = reelStep(1 - this.#timer / SETTINGS.box.spinSeconds, REEL_STEPS);

      if (step !== this.#shownStep) {
        this.#shownStep = step;
        this.#pop = POP.seconds;
        this.#on.tick(at, step);
      }

      this.#icon.graphics.use(this.#iconFor(step >= REEL_STEPS - 1 && this.#prize ? prizeLook(this.#prize) : this.#reel[step % this.#reel.length] ?? "pistol"));
    }
    else if (offering && this.#prize) {
      this.#shownStep = -1;
      this.#icon.graphics.use(this.#iconFor(prizeLook(this.#prize)));
    }

    // Each step pops the icon a little bigger; the prize, on offer, breathes.
    const pop = 1 + (POP.scale * this.#pop) / POP.seconds;
    const breathe = offering ? 1 + Math.sin(this.#timer * 6) * 0.05 : 1;

    this.#icon.scale = vec(ICON_SCALE * pop * breathe, ICON_SCALE * pop * breathe);
  }
}

/**
 * Gets what the reel shows for a prize.
 *
 * @param prize The prize
 * @returns The weapon, or the explosives
 */
function prizeLook(prize: TBoxPrize): TPrizeLook {
  switch (prize.kind) {
    case "gun":
      return prize.gun;

    case "melee":
      return prize.melee;

    case "explosive":
      return prize.explosive;
  }
}
