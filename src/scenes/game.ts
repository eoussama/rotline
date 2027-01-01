import type { TNullable } from "@eoussama/core";
import type { Color, Engine } from "excalibur";
import type { TShot } from "../actors/bullet";
import type { Follower } from "../actors/characters/follower";
import type { TArmoryItem } from "../content/armory";
import type { TBarrelId } from "../content/barrels";
import type { TWallTier } from "../content/building";
import type { TDefenseId } from "../content/defenses";
import type { TVersusId } from "../content/modes";
import type { TModifierId, TModifierSpec } from "../content/modifiers";
import type { TPowerUpId } from "../content/power-ups";
import type { TSurvivorId, TWho } from "../content/survivors";
import type { TDeed, TNearby } from "../content/tips";
import type { TVehicleId } from "../content/vehicles";
import type { TBlast, TCrit, TGunId, TMeleeId, TUpgradeId } from "../content/weapons";
import type { TWeatherSpec } from "../content/weather";
import type { TZombieKind } from "../content/zombies";
import type { TStock } from "../core/armory";
import type { TBulletIn } from "../core/car-marks";
import type { TCarSupply } from "../core/car-parts";
import type { TDropKind } from "../core/drops";
import type { TGarageCar, TGaragePick } from "../core/garage";
import type { TTile } from "../core/grid";
import type { TWindow } from "../core/level";
import type { TBenchPick, TOwnedGun } from "../core/loadout";
import type { TOutcome } from "../core/modes";
import type { TPreferences } from "../core/preferences";
import type { TEarnings, TProgress, TTally } from "../core/progress";
import type { TRandom } from "../core/random";
import type { TRansom } from "../core/revive";
import type { TCast } from "../core/roster";
import type { TRoundPlan } from "../core/rounds";
import type { TRunEvent } from "../core/run-stats";
import type { TSeed } from "../core/seed";
import type { TOffer, TPlacedStation } from "../core/stations";
import type { TBox, TVec } from "../core/vec";
import type { TMatchEvent } from "../core/versus";
import type { TCrewTag } from "../fx/crew-tags";
import type { TExplosion } from "../fx/fx";
import type { TSpecialMark } from "../fx/special-rings";
import type { TAction, TFrameInput } from "../input/player-input";
import type { TSetup } from "../net/session";
import type { TRunner } from "../resources";
import type { TBuildDone } from "../systems/building";
import type { TCompany, TGuestParty, THostParty, TMuster, TStage } from "../systems/company";
import type { TCue, TCues, TCueStage, TFlight } from "../systems/cues";
import type { DevMode } from "../systems/dev-mode";
import type { TInTheWay, TRide, TRideInReach, TRunDown, TWayOut } from "../systems/driving";
import type { TChargeKind } from "../systems/explosives";
import type { TGetawayInReach } from "../systems/getaway";
import type { TBreakables } from "../systems/horde";
import type { TPetLook, TPlayerLook } from "../systems/looks";
import type { TPerkInReach } from "../systems/perk-machines";
import type { TRun } from "../systems/run";
import type { TCardMove, TCardPlay, TInReach, TOrder, TProfile, TStint } from "../systems/seat";
import type { TApart } from "../systems/together";
import type { TToldStage } from "../systems/told";
import type { TFall } from "../systems/versus";
import type { TCarView } from "../ui/car-plate";
import type { TMateView } from "../ui/crew-panel";
import type { DevPanel } from "../ui/dev-panel";
import type { TBanner, TBossBar, TEarlyStart, TFallen, TPicker, TPickerCard, TTwist } from "../ui/hud";

import type { TRoomActions, TRunChoice } from "../ui/menu";
import type { TPlayerView, TScoreboard } from "../ui/scoreboard";
import type { TSpecialView } from "../ui/special-card";
import type { TWaymark } from "../ui/waymarks";
import { invariant, isDefined } from "@eoussama/core";

import { BoundingBox, LimitCameraBoundsStrategy, Scene, vec } from "excalibur";
import { Player } from "../actors/characters/player";
import { Zombie } from "../actors/characters/zombie";
import { partPicture } from "../art/boat-parts";
import { paintWalls } from "../art/building";
import { paintDefenses } from "../art/defenses";
import { companionSkin, createSurvivorSkin, survivorBody } from "../art/wardrobe";
import { ABILITIES } from "../content/abilities";
import { BARRELS } from "../content/barrels";
import { WALL_TIERS } from "../content/building";
import { TEAM_CALLS } from "../content/calls";
import { BOUNTY_REWARD, ELITES } from "../content/elites";
import { EVOLUTIONS } from "../content/evolutions";
import { EXPLOSIVE_KINDS, EXPLOSIVES, GRENADE_THROW } from "../content/explosives";
import { GETAWAY, PART_IDS, PARTS } from "../content/getaway";
import { BOON_EFFECTS, MILESTONES, unlockName } from "../content/milestones";
import { isVersus, MODE_RULES, MODES } from "../content/modes";
import { MODIFIERS } from "../content/modifiers";
import { MODS } from "../content/mods";
import { PACK_PERK, perkEffect, PERKS, REVIVE } from "../content/perks";
import { POWER_UPS } from "../content/power-ups";
import { RACE, RACE_POINTS } from "../content/race";
import { seatColor } from "../content/seats";
import { survivorName, SURVIVORS } from "../content/survivors";
import { TASK_PAY } from "../content/tasks";
import { lookOf, tierAt, tierColor } from "../content/tiers";
import { TIPS } from "../content/tips";
import { SERVICES, TUNE_RANKS, TUNES } from "../content/tunes";
import { USUAL_CAR, vehicleOf } from "../content/vehicles";
import { HEARD, MATCH, MATCH_CHARGE, MATCH_POINTS, MATCH_REGEN, RIVAL_HARM, USUAL_MATCH, VERSUS_RULES } from "../content/versus";
import { MELEE, UPGRADES } from "../content/weapons";
import { WEATHERS } from "../content/weather";
import { isBoss, PROJECTILES, ZOMBIES } from "../content/zombies";
import { isLow } from "../core/ammo";
import { buyItem, companionOf, covers, FULL_STOCK, inStock, leftToBuy, stockOf, withAll } from "../core/armory";
import { takePrize } from "../core/box";
import { carTrouble } from "../core/cars";
import { rollSupplies } from "../core/chest";
import { slideCircle } from "../core/collision";
import { bossGrit, crewPlan } from "../core/crew";
import { addCrit } from "../core/crit";
import { dailySeed, dayOf } from "../core/daily";
import { countDeeds, deedShare } from "../core/deeds";
import { downShares, UP } from "../core/downs";
import { rollDrops } from "../core/drops";
import { isEased, staysAway } from "../core/features";
import { smoothDamp, zoomBy } from "../core/feel";
import { clock, points } from "../core/format";
import { createLevel } from "../core/fragment";
import { garageChange, garagePicks, garagePrice, isGaragePick, rankIn } from "../core/garage";
import { getawayGoal } from "../core/getaway";
import { isSolid, nearestTiles, tileAt, tileCenter } from "../core/grid";
import { blastDamage } from "../core/hazards";
import { sameValue } from "../core/ledger";
import { inWindow } from "../core/level";
import { canBlowUp, canEvolve, canReroll, gunName, levelBrings, levelOf, otherGun, partsBoost, previewUpgrade, ranksOf, refillAll, spendExplosive, stockExplosive, takeGun } from "../core/loadout";
import { lookWithin } from "../core/looking";
import { masteryOf } from "../core/mastery";
import { inSwing } from "../core/melee";
import { musicMood } from "../core/mix";
import { isWon, modeOutcome, timeLeft } from "../core/modes";
import { availableModifiers, fairModifiers, modifiedPlan, rollModifier } from "../core/modifiers";
import { perkName } from "../core/perks";
import { rollPowerUp } from "../core/power-ups";
import { addRecord, bankRun, isShared, newMilestones, owed, reach, recordsFor, unlockedBoons, unlockedModifiers } from "../core/progress";
import { raceOutcome } from "../core/race";
import { pickOne, seededRandom } from "../core/random";
import { ransom, revivePrice } from "../core/revive";
import { lacksRivals } from "../core/room";
import { bossBetween, bossFor, castRun, kindHealth, kindsFor, newcomer, pickKind, putOff, rollElite, specialRound } from "../core/roster";
import { createRounds, roundPlan, startEarly, stepRounds } from "../core/rounds";
import { countEvent, statRows } from "../core/run-stats";
import { earlyBonus, multiplier, refund, scoreEarly, scoreKill, scorePickup, scoreRound, spend, tickScore } from "../core/scoring";
import { mixSeed, randomSeed, seedOf } from "../core/seed";
import { shellFlight } from "../core/shot";
import { fromGround, toGround } from "../core/slant";
import { fadeSpecial, SPECIAL_LEAVES, SPECIAL_TIMED, SPECIAL_TITLE, startSpecial } from "../core/special";
import { rerollPrice, useStation } from "../core/stations";
import { callFor, canCall, fadeCall, GRATEFUL, startCall } from "../core/team-call";
import { threatenedPlan } from "../core/threat";
import { countRun, playDay } from "../core/today";
import { MOST_SEATS, Turn } from "../core/turn";
import { add, circleTouchesBox, closestInBox, distance, length, normalize, offset, scale, sub, wayOf, ZERO } from "../core/vec";
import { blastHarm, createMatch, temper, waveHarm } from "../core/versus";
import { longSide, shortSide, viewAround, viewScale } from "../core/view";
import { weatherOf } from "../core/weather";
import { t } from "../core/words";
import { DEV } from "../dev";
import { CameraRig } from "../fx/camera-rig";
import { ChromaSplit } from "../fx/chroma-split";
import { CrewTags } from "../fx/crew-tags";
import { Highlight } from "../fx/highlight";
import { warmShaders } from "../fx/materials";
import { SpecialRings } from "../fx/special-rings";
import { readLayout, useBindings } from "../input/controls";
import { PlayerInput } from "../input/player-input";
import { touchScreen } from "../input/touch-screen";
import { TouchSticks } from "../input/touch-sticks";
import { Art, BoatIconUrl, CompanionArt, fetchRunner, gunIconUrl, loadLate, loadRun, loadRunner, PortraitUrls, RaceIconUrl } from "../resources";
import { SETTINGS } from "../settings";
import { Ability } from "../systems/ability";
import { Arsenal } from "../systems/arsenal";
import { Backstage } from "../systems/backstage";
import { Building } from "../systems/building";
import { Bullets } from "../systems/bullets";
import { relayCues } from "../systems/cues";
import { Defenses, PLAIN_TUNING } from "../systems/defenses";
import { Downs, rise } from "../systems/downs";
import { Effects } from "../systems/effects";
import { Explosives } from "../systems/explosives";
import { Feedback } from "../systems/feedback";
import { Getaway } from "../systems/getaway";
import { Goals } from "../systems/goals";
import { Guide } from "../systems/guide";
import { Horde } from "../systems/horde";
import { Level } from "../systems/level";
import { Pack } from "../systems/pack";
import { PerkKit } from "../systems/perk-kit";
import { Pickups } from "../systems/pickups";
import { PowerUps } from "../systems/power-ups";
import { sentProfile } from "../systems/profiles";
import { Race } from "../systems/race";
import { asSeen, Rivals } from "../systems/rivals";
import { createRun } from "../systems/run";
import { runLedger } from "../systems/run-ledger";
import { loadPreferences, savePreferences } from "../systems/saved-preferences";
import { loadProgress, onSavedElsewhere, saveProgress } from "../systems/saved-progress";
import { createStint, Seat, STILL } from "../systems/seat";
import { IDLE, Together } from "../systems/together";
import { playTold } from "../systems/told";
import { Versus } from "../systems/versus";
import { Vortexes } from "../systems/vortexes";
import { World } from "../systems/world";
import { applyComfort } from "../ui/comfort";
import { Crosshair } from "../ui/crosshair";
import { Hud } from "../ui/hud";
import { LookAround } from "../ui/look-around";
import { inPlace, matchBanner, matchEnd, matchHud, matchTable } from "../ui/match-view";
import { Menu } from "../ui/menu";
import { raceBanner, raceEnd, raceHud, raceTable } from "../ui/race-view";
import { markRoom, readLink, readRoom } from "../ui/share";



/**
 * Whether the game is on its title screen, running, waiting for an upgrade pick at the bench,
 * paused or over.
 */
type TPhase = "title" | "playing" | "picking" | "paused" | "fallen" | "over";

/**
 * Matches a phone, held either way: a touch screen too short one way or the other to be a tablet's.
 */
const PHONE_SCREEN = "(pointer: coarse) and (max-height: 500px), (pointer: coarse) and (max-width: 500px)";

/**
 * The longest frame simulated at once, so a stall (such as a background tab) cannot teleport anything.
 */
const MAX_FRAME_SECONDS = 0.05;

/**
 * How long the host can go unheard before the player is told the connection is in trouble, in milliseconds.
 */
const TROUBLE_MS = 1200;

/**
 * Seconds a player whose connection is in trouble is kept from harm at a time, for as long as nothing's heard
 * of them.
 */
const TROUBLE_GUARD = 0.5;

/**
 * Seconds the title of a round starting or cleared stays up, before what else there is to say takes its
 * turn.
 */
const TITLE_SECONDS = 2.2;

/**
 * How long a run is held up before its players are told why, in seconds.
 */
const HELD_SECONDS = 0.8;

/**
 * The color the boat out of town is marked in, as CSS.
 */
const BOAT_COLOR = "#7cc6d6";

/**
 * The color of the mark for where a race goes next.
 */
const RACE_COLOR = "#f2c230";

/**
 * How far from a boss the zombies it calls appear.
 */
const SUMMON_REACH = 40;

/**
 * The most zombies up at once that a boss calling more still adds to.
 */
const SUMMON_MOST = 90;

/**
 * How much of a full blast's shove a small burst gives, such as an explosive tip's.
 */
const POP_PUSH = 0.35;

/**
 * How hard a hammer's blow on the ground shoves those around it, against a blast.
 */
const QUAKE_PUSH = 0.7;

/**
 * What a zombie called up from the ground is worth, against one that walked in, so a gravecaller
 * left alone is no way to earn.
 */
const RAISED_WORTH = 0.2;

/**
 * How a shell called down by a survivor's ability flies, from the edge of the screen.
 */
const CALLED_SHELL = { seconds: 0.75, peak: 190, from: 120 } as const;

/**
 * How much farther a shot's flash lets the player see in the dark.
 */
const GLARE_SIGHT = 0.55;

/**
 * A cluster shell's bomblets: the share of its burst each has, how far they're scattered, how long
 * they fly and how high they arc.
 */
const BOMBLET = { share: 0.55, reach: 35, seconds: 0.45, peak: 18 } as const;

/**
 * Seconds the controls hint shows at the start of a run, long enough to read it through.
 */
const HINT_SECONDS = 12;

/**
 * How much longer the wait before a first run's first round is, in seconds, to learn to move and shoot in.
 */
const LEARNING_SECONDS = 14;

/**
 * With zombies without end, each spawn tick adds one, plus one for every this many missing.
 */
const ENDLESS_BATCH_DIVISOR = 20;

/**
 * The round whose mix of zombies comes when there's no end to them: every regular kind.
 */
const ENDLESS_ROUND = 9;

/**
 * Tells the run's dice apart from the town's, which grow from the same seed.
 */
const DICE_SALT = 7;

/**
 * Tells the dice of a player's orders apart from both.
 */
const ORDER_SALT = 11;

/**
 * Tells the dice of where everyone starts a match apart from all of those.
 */
const START_SALT = 13;

/**
 * The last seconds that are counted out loud before a match is on and before it's over, and how much of it is
 * left when it's called out, in seconds.
 */
const COUNTED = { ready: 3, over: 5 } as const;
const LAST_MINUTE = 60;

/**
 * How far around the player blockers are looked for each frame: farther than a dash carries them
 * in one frame.
 */
const PLAYER_REACH = 64;

/**
 * How far past the screen's edge what happens is still felt as if on it, with others in the run.
 */
const NEARBY = 80;

/**
 * How far from a blast's very middle a player stands, in world units, for it to throw them away from there: any
 * closer, there's no way to, so it throws them back the way they came.
 */
const RIGHT_ON = 1;

/**
 * How much past a swing's reach a barrel's middle can be and still be caught: about
 * half a barrel, since the swing only needs to touch it.
 */
const BARREL_REACH = 10;

/**
 * How many of the zombies a car's shock hull reaches it's seen to arc to.
 */
const SHOCKED = 6;

/**
 * How far from a teammate whoever comes back, or comes in late, turns up, in world units.
 */
const BESIDE = 30;

/**
 * How close a hydrant or a car is for the guide to tell about it, in world units.
 */
const HYDRANT_NEAR = 110;
const CAR_NEAR = 90;

/**
 * Works out what has to be loaded for someone in a run.
 *
 * @param profile What they bring
 * @returns It: their survivor's looks, and their companion's
 */
function runnerOf(profile: TProfile): TRunner {
  return { survivor: profile.survivor, companion: companionOf(profile.stock) };
}

/**
 * Names a round for the countdown before it.
 *
 * @param round The round number
 * @param cast The run's cast
 * @returns Its name, such as "Round 4" or "Hound round"
 */
function roundName(round: number, cast: TCast): string {
  const names = { hounds: t("Hound round"), boss: t("Boss round"), butcher: t("Butcher round") } as const;
  const special = specialRound(round, cast);

  return isDefined(special) ? names[special] : t("Round {round}", { round });
}

/**
 * The playable scene: the town map, the player, rounds of zombies, pickups, wall stations, doors
 * and windows, and the HUD.
 */
export class GameScene extends Scene {
  /** The run's seed, which its town grows from and its dice roll from */
  #seed: TSeed = randomSeed();
  /** The page address's seed, such as a friend's shared run's, for the first run that asks for no other */
  #linked: TSeed | null = seedOf(readLink(window.location.search) ?? "");
  /** The seed the player chose: the day's for a daily run, else the one they loaded, or the page address's; every run replays it until they play a random town again */
  #loaded: TSeed | null = this.#linked;
  /** Who the run is played as, and how, as picked before it */
  #choice: TRunChoice = { survivor: "sam", mode: "survival", threat: 0, match: USUAL_MATCH, car: USUAL_CAR, off: [] };
  /** Who the player is in the room they're in, for the run that's next in it, which may change while one is on */
  #guise: TSurvivorId = this.#choice.survivor;
  /** How many there were as the match started, which its arena is as big as */
  #players = 1;
  /** The run about to start, while its art loads, or `null` with none */
  #starting: TNullable<AbortController> = null;
  /** The day whose daily run is being played, or `null` for any other */
  #daily: TNullable<string> = null;
  /** What this town and its runs can bring, and its name, so unlocking something builds a new one */
  #stock: TStock = FULL_STOCK;
  #stocked = "";
  /** This run's dice, rolled afresh from each run's seed */
  #dice: TRandom = seededRandom(this.#seed.value);
  /** The weather over the town, which its seed sets */
  #weather: TWeatherSpec = WEATHERS.clear;
  /**
   * The run's dice, for everything kept from run to run: it always rolls the current run's.
   *
   * @returns A roll from 0 to 1
   */
  readonly #random: TRandom = () => this.#dice();
  #level!: Level;
  /** This run's town and everything in it */
  #world!: World;
  /** Whose doing whatever happens now is */
  readonly #turn = new Turn();
  /** Everyone who has a seat in the run, there or not, by seat */
  readonly #seats: Seat[] = [];
  /** The seats of those who came into the run while it was on, until they're there for the first time */
  readonly #newcomers = new Set<number>();

  /** Whether the player is still on their way into a run that was on already, where all that's told of them was counted before they left it */
  #outside = false;
  /** Whose looks are loading for them to come into a run another device decides, by seat */
  readonly #enrolling = new Map<number, { readonly survivor: TSurvivorId; ready: boolean }>();
  #horde!: Horde;
  #bullets!: Bullets;
  #explosives!: Explosives;
  #defenses!: Defenses;
  /** The walls and gates the player builds */
  #building!: Building;
  /** The boat out of town, in the mode that has one */
  #getaway: TNullable<Getaway> = null;
  #pickups!: Pickups;
  #powerUps!: PowerUps;
  readonly #vortexes = new Vortexes(this.#turn, {
    swirl: (at, radius, share) => this.#cues.swirl(at, radius, share),
    close: (at, blast) => this.#explode(at, blast),
  });

  /** Keeps track of who's down, and who's out */
  readonly #downs = new Downs(this.#turn, {
    down: () => this.#cues.downed(this.#who),
    up: () => this.#cues.gotUp(this.#player.pos, this.#who),
    out: () => this.#cues.bledOut(this.#who),
    helped: () => this.#count({ kind: "help" }),
    beside: mate => this.#standBy(mate),
  }, seat => survivorName(...this.#whoIs(seat)));

  /** Who else is in the run, if anyone, as the next one starts and while it goes on */
  #company: TNullable<TCompany> = null;
  /** The room the player is in with others, if any */
  readonly #together = new Together({
    profile: () => this.#profileFor(this.#guise, stockOf(this.#progress)),
    changed: () => this.#gather(),
    start: muster => void this.muster(this.engine, muster),
    carryOn: party => this.#carryOn(party),
    ended: () => this.#missed(),
    parted: why => this.#cutOff(why),
  });

  /** Keeps a run others play in going while this page is hidden */
  #backstage!: Backstage;
  /** How long the player has done nothing, and how long the run has been held up, in seconds */
  #idle = 0;
  #held = 0;

  /** The players that whoever's turn it is can hurt, in a match against each other */
  #rivals: TNullable<Rivals> = null;
  /** The match being played, or `null` in a run, and the whole second its clock was last at */
  #versus: TNullable<Versus> = null;
  #second: TNullable<number> = null;
  /** The race being run, or `null` in any other mode */
  #race: TNullable<Race> = null;
  /** Why the run ended before its time, when the room it was played in is gone */
  #cut: TNullable<TApart> = null;
  /** The seat of the teammate shown to someone who's out of the run until the next round */
  #watching = 0;
  readonly #guide = new Guide(learned => this.#keep({ ...this.#progress, learned }));

  #effects!: Effects;
  #feedback!: Feedback;
  /** What's told of all that happens as it does: the feedback itself, or with others along, what passes it on to them too */
  #cues!: TCues;
  #highlight!: Highlight;
  /** The dash's look on the survivor */
  #chroma!: ChromaSplit;
  /** What tells players apart in the town */
  #crewTags!: CrewTags;
  #specialRings!: SpecialRings;
  #crosshair!: Crosshair;
  readonly #rig = new CameraRig();
  /** Keeps the camera within the town, which moves its edges as it grows */
  readonly #bounds = new LimitCameraBoundsStrategy(new BoundingBox());
  /** The player's own zoom, from Ctrl and the wheel: where it's heading, where it is, how fast it moves, and the farthest out that still fits the map */
  readonly #zoom = { target: 1, current: 1, velocity: 0, least: 1 };
  /** How far a car's speed has the camera stand back, as a share of its zoom */
  readonly #stretch = { share: 1, velocity: 0 };
  #input!: PlayerInput;
  #hud!: Hud;
  #menu!: Menu;
  /** The town to look around once a run is over, and how near it was seen from before the player did, or `null` if they haven't */
  #look!: LookAround;
  #lookedFrom: TNullable<number> = null;
  #phase: TPhase = "title";
  /** When the last frame ran, in real milliseconds, for what runs while the world is slowed or stopped */
  #lastFrame = performance.now();
  #run: TRun = createRun();
  #fps = 60;
  /** What the player keeps from run to run: the milestones reached and their best runs */
  #progress: TProgress = loadProgress();
  /** Whether the frame rate shows, as the settings ask */
  #showFps = false;
  /** Presses from the HUD's buttons, collected until the next frame */
  readonly #hudPressed = new Set<TAction>();
  /** An upgrade clicked or tapped in the picker, until the next frame */
  #hudPick: TNullable<number> = null;
  /** The upgrade the mouse last moved onto in the picker, until the next frame */
  #hudPoint: TNullable<number> = null;
  #interrupted = false;
  /** What the player does about the cards they had, to go with their orders until the device that runs the game answers */
  #card: TNullable<TCardPlay & Pick<TStint, "choices">> = null;
  /** How fast the world goes on the device that runs the game, as told */
  #told = 1;
  /** Dev mode, once it has loaded, and whether closing its panel goes on with the run; `null` when playing for real */
  #dev: TNullable<{ readonly mode: DevMode; readonly panel: DevPanel; resumes: boolean }> = null;

  /**
   * Whoever's turn it is.
   *
   * @returns Their seat
   */
  get #seat(): Seat {
    const { [this.#turn.seat]: seat } = this.#seats;

    invariant(seat, "Nobody sits in the seat whose turn it is");

    return seat;
  }

  /**
   * What the run comes to for whoever's turn it is.
   *
   * @returns Their stint
   */
  get #stint(): TStint {
    return this.#seat.stint;
  }

  /**
   * The character of whoever's turn it is.
   *
   * @returns The player
   */
  get #player(): Player {
    return this.#seat.player;
  }

  /**
   * The weapons of whoever's turn it is.
   *
   * @returns The arsenal
   */
  get #arsenal(): Arsenal {
    return this.#seat.arsenal;
  }

  /**
   * The ability of whoever's turn it is.
   *
   * @returns The ability
   */
  get #ability(): Ability {
    return this.#seat.ability;
  }

  /**
   * The perks of whoever's turn it is, at work.
   *
   * @returns The perks
   */
  get #perks(): PerkKit {
    return this.#seat.perks;
  }

  /**
   * Everyone who's in the run right now, whoever plays on this device among them.
   *
   * @returns Their seats, by seat
   */
  get #crew(): readonly Seat[] {
    return this.#seats.some(({ away }) => away) ? this.#seats.filter(({ away }) => !away) : this.#seats;
  }

  /**
   * Everyone else in the run, besides whoever's turn it is.
   *
   * @returns Their seats
   */
  get #others(): readonly Seat[] {
    return this.#crew.filter(({ id }) => id !== this.#turn.seat);
  }

  /**
   * The seat of whoever plays on this device, whose screen it is.
   *
   * @returns Their seat
   */
  get #own(): Seat {
    const { [this.#turn.here]: seat } = this.#seats;

    invariant(seat, "Nobody sits in the seat played here");

    return seat;
  }

  /**
   * Pays the player points that no kill did.
   *
   * @param points How many
   */
  #gain(points: number): void {
    this.#stint.score = scorePickup(this.#stint.score, points);
  }

  /**
   * Does something for each player in turn, as their own doing.
   *
   * @param act What's done, for each seat
   */
  #each(act: (seat: Seat) => void): void {
    for (const seat of this.#crew) {
      this.#turn.as(seat.id, () => act(seat));
    }
  }

  /**
   * How fast the world goes by the players' clocks: slower than usual while anyone has bullet time, and through
   * big moments when others play on devices of their own.
   *
   * @returns The speed, 1 when nothing slows it
   */
  get #worldSpeed(): number {
    return this.#turn.follows ? this.#told : Math.min(...this.#crew.map(({ ability }) => ability.worldSpeed)) * (this.#live ? this.#drama : 1);
  }

  /**
   * Everyone still standing, whom the horde comes for, or everyone once no one is.
   *
   * @returns Their seats
   */
  get #standing(): readonly Seat[] {
    const alive = this.#alive;

    return alive.length > 0 ? alive : this.#crew;
  }

  /**
   * Everyone who isn't down, out or dead.
   *
   * @returns Their seats, none once everyone fell
   */
  get #alive(): readonly Seat[] {
    return this.#crew.filter(({ player }) => !player.dead);
  }

  /**
   * Everyone who does something about the town just by being where they are: those who are up, and someone playing
   * alone as they fall, too.
   *
   * @returns Their seats
   */
  get #present(): readonly Seat[] {
    return this.#crowded ? this.#alive : this.#crew;
  }

  /**
   * Everyone the horde comes for: whoever still stands ashore, and those on the boat only once no one does.
   *
   * @returns Their seats
   */
  get #hunted(): readonly Seat[] {
    const ashore = this.#ashore.filter(({ player }) => !player.dead);

    return ashore.length > 0 ? ashore : this.#standing;
  }

  /**
   * The animals that came along with anyone and are up and about.
   *
   * @returns Them
   */
  get #pets(): readonly Follower[] {
    return this.#crew.flatMap(({ pack }) => pack.afoot);
  }

  /**
   * Everyone who isn't on the boat out of town.
   *
   * @returns Their seats
   */
  get #ashore(): readonly Seat[] {
    return this.#crew.filter(({ id }) => this.#getaway?.carries(id) !== true);
  }

  /**
   * Whether the boat out of town is off.
   *
   * @returns Whether it is
   */
  get #sailing(): boolean {
    return this.#getaway?.sailing === true;
  }

  /**
   * Whether anyone else is in the run.
   *
   * @returns Whether anyone is
   */
  get #crowded(): boolean {
    return this.#seats.length > 1 || this.#live;
  }

  /**
   * What every player's screen shows, in world units.
   *
   * @returns The views
   */
  get #views(): readonly TBox[] {
    return this.#crew.map(({ view }) => view);
  }

  /**
   * Whose side of the run this screen shows: its own player's, or, once they've bled out, that of a teammate
   * who's still standing.
   *
   * @returns Their seat
   */
  get #watched(): Seat {
    const own = this.#own;

    // Back in a moment, they stay where they fell.
    if (own.standing.state !== "out" || this.#versus?.returns) {
      return own;
    }

    const alive = this.#alive;

    return alive.find(({ id }) => id === this.#watching) ?? alive[0] ?? own;
  }

  /**
   * Turns to the next teammate still standing, for someone who's out.
   */
  #watchNext(): void {
    const alive = this.#alive;

    this.#watching = alive[(alive.indexOf(this.#watched) + 1) % Math.max(1, alive.length)]?.id ?? this.#watching;
    this.#rig.snap();
  }

  /**
   * How much health a zombie comes with. A boss holds out longer against more players.
   *
   * @param kind Its kind
   * @param plan The round's plan
   * @returns Its health, in pistol hits
   */
  #healthOf(kind: TZombieKind, plan: TRoundPlan): number {
    return kindHealth(kind, plan.zombieHealth) * (isBoss(kind) ? bossGrit(this.#crew.length) : 1);
  }

  /**
   * Whether zombies come without end instead of in rounds, as dev mode can have it.
   *
   * @returns Whether they do
   */
  get #endless(): boolean {
    return DEV.options.endless;
  }

  /**
   * The current round's number; during the break before the run's first round, that one's.
   *
   * @returns The round number
   */
  get #roundNumber(): number {
    return Math.max(this.#run.rounds.round, this.#run.first);
  }

  /**
   * What the run is remembered by: the round it got to, or in a race the leg the player did, one past the last once
   * they're home; and how long it took them.
   *
   * @returns Both
   */
  get #reach(): { readonly round: number; readonly seconds: number } {
    return { round: this.#race ? this.#race.racer(this.#turn.here).passed + 1 : this.#roundNumber, seconds: this.#race?.racer(this.#turn.here).homeAt ?? this.#run.seconds };
  }

  /**
   * Builds the map, the player, the systems, input and HUD. Runs after the loader, so the map is loaded.
   *
   * @param engine The engine object
   */
  override onInitialize(engine: Engine): void {
    const container = document.getElementById("ui");

    invariant(container, "The page has no #ui element for the HUD");

    // Empty until the first run's town is built.
    this.#level = new Level(createLevel(0, 0, SETTINGS.tileSize).level);

    // Small touch screens start closer in, so the survivor reads at a glance.
    if (touchScreen()) {
      const { phone, tablet } = SETTINGS.camera.touchZoom;

      this.#zoom.target = window.matchMedia(PHONE_SCREEN).matches ? phone : tablet;
      this.#zoom.current = this.#zoom.target;
    }
    const preferences = loadPreferences();

    this.#showFps = preferences.showFps;

    // Feedback rolls its own dice, so sounds and blood don't shift the run's rolls.
    this.#feedback = new Feedback(engine, this, Math.random, preferences, {
      tracers: () => this.#bullets.flying,
      blocked: point => this.#level.solidAt(point),
      shade: point => this.#level.shadeAt(point),
      baseAt: point => this.#level.baseAt(point),
      bodies: () => this.#horde.zombies,
    });
    this.#cues = this.#feedback;
    // Added before anything else, so what comes after is drawn over them.
    const player = this.#embody(0);

    this.#horde = new Horde(this, this.#level, this.#turn, {
      hit: (zombie, hit) => this.#cues.hit(zombie, hit),
      kill: zombie => this.#onKill(zombie),
      slam: position => this.#onSlam(position),
      tear: (window, zombie) => this.#cues.tearBoard(this.#middle(window.tiles), Math.atan2(zombie.facingTo.y, zombie.facingTo.x)),
      step: zombie => this.#feedback.zombieStep(zombie),
      heaved: (zombie, heave) => this.#feedback.zombieHeave(zombie, heave),
      broke: (zombie, into) => this.#cues.burst(zombie, into === "crawler"),
      // A charge hits harder than even a hydrant takes.
      rammed: barrel => this.#detonate(barrel),
      burning: zombie => this.#cues.burning(zombie),
      struck: zombie => this.#cues.bite(zombie),
      hurl: (zombie, targets) => this.#hurl(zombie, targets),
      scream: zombie => this.#cues.scream(zombie.bodyCenter),
      charged: zombie => this.#cues.charged(zombie),
      crashed: zombie => this.#cues.crashed(zombie),
      leapt: zombie => this.#cues.leapt(zombie),
      // A boss comes down like a slam; anything smaller just lands.
      landed: zombie => (isBoss(zombie.kind) ? this.#onSlam(zombie.pos) : this.#cues.landed(zombie)),
      summon: (zombie, count) => this.#summon(zombie, count),
      erupt: (at, blast) => {
        this.#explode(at, blast, "barrel", this.#crew);
        this.#batter(at, blast.radius, blast.playerDamage);
      },
    });
    this.#effects = new Effects(this, this.#turn);
    this.#bullets = new Bullets(this, this.#level, this.#turn, {
      fired: (...about) => this.#pass("fired", about),
      wall: (position, direction) => this.#onBulletWall(position, direction),
      stopped: (...about) => this.#onStopped(...about),
      // Only the player's own shots mark the crosshair and tick; a turret's hits are its own.
      struck: (killed, shot, critical, zombie) => {
        if (shot.sentry) {
          return;
        }

        if (this.#turn.mine) {
          this.#crosshair.hit(killed, critical);
        }

        this.#count({ kind: "hit" });
        this.#cues.confirm(killed, shot, critical);

        if (critical) {
          this.#count({ kind: "critical", count: 1 });
        }

        // Some rounds turn what they kill to gold.
        if (killed && zombie && isDefined(shot.midas)) {
          this.#gain(Math.round(zombie.paid * shot.midas));
        }
      },
      shattered: (at, { radius, share }, damage) => {
        this.#cues.shattered(at, radius);
        this.#shockwave(at, radius, damage * share, 0);
      },
      ended: (path, end) => this.#cues.trail(path, end),
      burst: (at, blast, kind) => (kind === "rocket" ? this.#landed(at, blast, "shell") : this.#explode(at, blast, "pop")),
      rocket: (at, angle) => this.#cues.rocket(at, angle),
      arc: (from, to) => this.#cues.arc(from, to),
      chilled: at => this.#cues.chilled(at),
      refund: gun => this.#arsenal.refund(gun),
    }, () => this.#world.carrying);
    this.#explosives = new Explosives(this, this.#level, this.#turn, {
      flying: (acid, at, seconds) => this.#feedback.flying(acid, at, seconds),
      lobbed: (...about) => this.#pass("lobbed", about),
      burst: (at, blast, kind) => this.#landed(at, blast, kind),
      landed: at => this.#cues.clink(at),
      armed: at => this.#cues.armed(at),
    });
    this.#defenses = new Defenses(this, this.#level, this.#turn, {
      fire: (from, direction, shot, feet) => {
        this.#bullets.fire(from, direction, shot, feet);
        this.#cues.sentry(from, Math.atan2(direction.y, direction.x));
      },
      zap: (from, to) => this.#cues.arc(from, to),
      thump: at => this.#cues.thump(at),
      lob: (from, to, seconds, peak, blast) => this.#explosives.lob("shell", from, to, seconds, peak, blast),
      burst: (at, blast) => this.#explode(at, blast),
      vent: (at, radius) => this.#cues.vent(at, radius),
      bite: at => this.#cues.shred(at),
      dented: at => this.#cues.dent(at),
      worn: at => this.#cues.worn(at),
    });
    this.#building = new Building(this, this.#level, this.#turn, {
      struck: at => this.#cues.knock(at),
      broke: (at, chips) => this.#cues.shatter(at, chips),
      swung: at => this.#cues.swung(at),
    });
    this.#world = this.#buildWorld();
    player.reset(this.#level.data.grid, this.#level.data.playerSpawn);
    this.#powerUps = new PowerUps(this, this.#turn, id => this.#onPowerUp(id));
    this.#pickups = new Pickups(this, this.#turn, (kind, amount, at, tint) => this.#onCollect(kind, amount, at, tint));
    this.#seats.push(this.#sit(0, player));
    this.#own.profile = this.#brought;
    this.#arm();
    this.#highlight = new Highlight(this);
    this.#chroma = new ChromaSplit(this);
    this.#specialRings = new SpecialRings(this);
    this.#crewTags = new CrewTags(this);
    this.#crosshair = new Crosshair(container);
    this.#hud = new Hud(
      container,
      action => this.#hudPressed.add(action),
      {
        take: (index) => {
          this.#hudPick = index;
        },
        point: (index) => {
          this.#hudPoint = index;
        },
      },
    );
    this.#input = new PlayerInput(engine, new TouchSticks(engine.canvas, this.#hud.sticks));
    this.#input.assist = preferences.aimAssist;
    this.#menu = new Menu(container, preferences, {
      play: choice => this.#choose(engine, choice, this.#linked),
      playSeed: (text, choice) => this.#choose(engine, choice, seedOf(text)),
      playDaily: (choice) => {
        const day = dayOf(Date.now());

        this.#choose(engine, choice, seedOf(dailySeed(day)), day);
      },
      cancelPlay: () => this.#stopStarting(),
      buy: item => this.#unlock(item),
      // Cards dealt in the meantime wait behind the menu.
      resume: () => this.#setPhase(engine, this.#live && this.#stint.choices.length > 0 ? "picking" : "playing"),
      revive: () => this.#revive(engine),
      giveUp: () => this.#setPhase(engine, "over"),
      retry: (choice) => {
        // A tier of threat bought since the last run is on for this one.
        this.#ready(choice, (able) => {
          this.#choice = able;
          this.#restart(engine);
        });
      },
      look: () => this.#lookAround(),
      quit: () => {
        this.#leave();
        this.#together.leave();
        markRoom(null);
        this.#restart(engine, "title");
      },
      room: this.#together.able ? this.#roomActions(engine) : undefined,
      standings: () => this.#standings(),
      change: preferences => this.#applyPreferences(preferences),
      moved: () => this.#feedback.sound("menuMove"),
      used: () => this.#feedback.sound("menuConfirm"),
      dev: DEV.on ? () => this.#toggleDev(engine) : undefined,
    }, this.#together);
    this.#look = new LookAround(container);
    this.#menu.seed = this.#seed.text;
    this.#menu.progress = this.#progress;
    this.#guide.on = preferences.tips;
    this.#recall();
    useBindings(preferences.bindings);
    applyComfort(preferences);
    void readLayout();

    // Follow the player, shake, then keep the camera on the map.
    this.#rig.track(this.#player.pos, ZERO);
    this.camera.addStrategy(this.#rig.follow);
    this.camera.addStrategy(this.#feedback.shake);
    // Last, so nothing moves the camera past the town's edge after it.
    this.camera.addStrategy(this.#bounds);
    this.#fitCamera();

    this.#backstage = new Backstage(engine, () => document.hidden && this.#accompanied && this.#running && !this.#turn.follows);

    // Pause whenever the game can't be seen or played: another tab or window.
    const interrupt = (): void => {
      this.#interrupted = true;
    };

    window.addEventListener("blur", interrupt);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        interrupt();
        // The page may be closed without another word.
        this.#leave();
      }

      this.#together.hide(document.hidden);
      this.#backstage.check();
    });
    // Older iPhones only tell of a page being closed this way.
    window.addEventListener("pagehide", () => {
      this.#leave();
      this.#together.slip();
    });
    // Back on a page that was only put away, the others went on without it. Their room may still be there to go
    // back into.
    window.addEventListener("pageshow", ({ persisted }) => {
      if (persisted && this.#live) {
        this.#cutOff("lost");
      }
      else if (persisted && this.#phase === "title") {
        this.#followLink();
        this.#gather();
      }
    });
    // Nothing bought or earned in another tab is lost to what this one saves next.
    onSavedElsewhere((progress) => {
      this.#progress = progress;
      this.#menu.progress = progress;
      this.#recall();
    });

    this.#setPhase(engine, "title");
    this.#followLink();
    // What only turns up later is loaded and painted while the title shows, so the first run doesn't wait for it.
    void loadLate();
    void warmShaders(this);
    void paintDefenses().then(paintWalls);

    if (DEV.on) {
      void this.#startDev(engine, container);
    }
  }

  /**
   * Creates the character of a seat's player.
   *
   * @param id The seat
   * @returns The character, in the scene
   */
  #embody(id: number): Player {
    // What hurts them can be anyone's doing, but it's theirs to feel.
    const player = new Player(createSurvivorSkin(), {
      hurt: (amount, lost) => this.#turn.as(id, () => {
        this.#cues.hurt(amount, SURVIVORS[this.#seat.profile.survivor].voice);
        this.#count({ kind: "hurt", amount: lost });
      }),
      spared: () => this.#turn.as(id, () => this.#onSpared()),
      told: () => this.#turn.follows,
    });

    player.seat = id;
    this.add(player);

    return player;
  }

  /**
   * Seats a player: with their weapons, their ability, their perks, their goals and their dog.
   *
   * @param id The seat
   * @param player Their character
   * @returns The seat
   */
  #sit(id: number, player: Player): Seat {
    const arsenal = new Arsenal(this.#bullets, this.#horde, this.#random, {
      shot: (gun, muzzle, angle, damage, pellets) => {
        const { back, shove } = SETTINGS.feel.guns[gun];

        this.#cues.shot(gun, muzzle, angle, damage, pellets);

        if (this.#versus && !this.#turn.follows) {
          this.#seat.loud = HEARD;
        }

        this.#player.recoil(angle, back, shove);

        if (this.#turn.mine) {
          this.#crosshair.shot();
        }

        this.#count({ kind: "shot", gun, pellets });
      },
      dry: () => this.#cues.sound("dryFire"),
      reload: gun => this.#onReload(gun),
      reloadEnd: () => this.#cues.reloadEnd(),
      swing: (melee, origin, angle, caught) => {
        this.#cues.swing(melee, origin, angle);
        this.#swingAtThings(melee, origin, angle, caught);
      },
      criticals: count => this.#count({ kind: "critical", count }),
      strike: critical => this.#cues.strike(critical),
      felled: kills => this.#felled(kills),
      quake: (at, radius, damage) => {
        this.#cues.quake(at, radius);

        const kills = this.#shockwave(at, radius, damage, SETTINGS.knockback.blast * QUAKE_PUSH);

        if (kills > 0) {
          this.#felled(kills);
        }
      },
      arc: (from, to) => this.#cues.arc(from, to),
      sawed: (tip, angle, bit) => this.#onSawed(tip, angle, bit),
      lob: (from, to, flight, peak, blast) => this.#explosives.lob("shell", from, to, flight, peak, blast, this.#player.pos, this.#player.rides),
      beam: (from, to, color) => this.#cues.beam(from, to, color),
      charging: (muzzle, share) => this.#cues.charging(muzzle, share),
    });
    const perks = new PerkKit({
      player,
      arsenal,
      defenses: this.#defenses,
      pickups: this.#pickups,
      world: () => this.#world,
      temper: factor => this.#temper(factor),
      base: () => this.#base,
    });
    const pack = new Pack(this, {
      level: this.#level,
      horde: this.#horde,
      pickups: this.#pickups,
      grip: at => this.#effects.grip(at),
      perilous: at => this.#effects.hurts(at) || this.#world.traps.hurts(at),
      fixtures: () => this.#world.fixtures,
      skin: companionSkin,
      makeup: () => perks.pack,
      told: () => this.#turn.follows,
    }, {
      fetched: at => this.#cues.companion("fetched", at),
      bit: zombie => this.#cues.companion("bit", zombie.pos),
      came: at => this.#cues.companion("came", at),
      winced: pet => this.#feedback.petHurt(pet),
      fell: at => this.#cues.companion("fell", at),
      // Whatever hurt it was nobody's doing, and whoever it's with is the one to know.
      down: (companion, count) => this.#turn.as(id, () => this.#cues.packDown(companion, count)),
    });
    const ability = new Ability({ player, arsenal, bullets: this.#bullets, horde: this.#horde, random: this.#random }, {
      ready: () => this.#cues.abilityReady(),
      used: (effect, at) => {
        const { profile: { survivor } } = this.#seat;

        this.#seat.special = startSpecial(effect, isDefined(this.#rivals));
        this.#cues.ability(survivor, effect, at);
      },
      over: () => this.#cues.abilityOver(),
      wave: (at, radius, damage, push) => this.#shockwave(at, radius, damage, push, waveHarm(damage / this.#walkerHealth)),
      healed: share => this.#heal(this.#player.health.max * share),
      volley: at => this.#cues.volley(at),
      // Where it comes down is up to who's there by then.
      shell: (to, blast) => this.#turn.decide(() => this.#explosives.lob("shell", { x: to.x - CALLED_SHELL.from, y: to.y - CALLED_SHELL.from / 2 }, to, CALLED_SHELL.seconds, CALLED_SHELL.peak, blast)),
    });
    // The first player's goals roll the run's dice; everyone else's their own, so they don't shift its rolls.
    const goals = new Goals(id === 0 ? this.#random : Math.random, {
      met: ({ id: goal, target }, points, inRow) => {
        this.#gain(points);
        this.#count({ kind: "goal" });
        this.#cues.goalMet(goal, target, points, inRow);
      },
      missed: () => this.#cues.goalMissed(),
    });

    return new Seat({ id, player, arsenal, ability, perks, pack, goals, hammer: this.#building.gripOf(id) });
  }

  /**
   * Loads dev mode and puts up the button that opens its panel.
   *
   * @param engine The engine object
   * @param container The element the panel covers
   * @returns When it's ready
   */
  async #startDev(engine: Engine, container: HTMLElement): Promise<void> {
    const [{ DevMode }, { DevPanel }] = await Promise.all([import("../systems/dev-mode"), import("../ui/dev-panel")]);
    // Its panel only ever opens over a run that's stopped.
    const live = (): boolean => this.#phase === "paused" && !this.#player.dead;
    const mode = new DevMode({
      player: this.#player,
      arsenal: this.#arsenal,
      ability: this.#ability,
      defenses: this.#defenses,
      perks: this.#perks,
      world: () => this.#world,
      live,
      run: () => this.#stint,
      round: () => this.#roundNumber,
      progress: () => this.#progress,
      keep: progress => this.#keep(progress),
      jump: round => this.#jump(round),
      recast: () => {
        const { phase, round } = this.#run.rounds;

        this.#castRound(phase === "break" ? round + 1 : round);
        this.#run.bounty = phase === "fighting" && this.#modifier?.bounty === true;
      },
      clear: (over) => {
        this.#horde.reset();
        this.#run.rounds = over ? { ...this.#run.rounds, toSpawn: 0 } : this.#run.rounds;
      },
      send: (kind, elite) => {
        const plan = this.#plan(this.#roundNumber);

        this.#horde.spawn(kind, this.#healthOf(kind, plan), plan.speedFactor, elite);
      },
      powerUp: id => this.#onPowerUp(id),
      deploy: (id, turn) => {
        this.#stint.aim = { x: Math.cos((turn * Math.PI) / 2), y: Math.sin((turn * Math.PI) / 2) };
        this.#deploy(id);
      },
      weather: () => {
        this.#turnSky();
        this.#world.fires.wet = this.#effects.wet;
      },
      walls: () => (this.#building.open = this.#makes),
      tips: () => this.#recall(),
      unstick: () => this.#unstick(),
      openDoors: () => {
        const { data, state } = this.#level;

        for (const door of data.doors.filter(({ id }) => !state.open.has(id))) {
          this.#level.open(door);
          this.#world.reach(door);
        }
      },
      fell: () => {
        const mate = this.#others.find(({ player }) => !player.dead);

        if (mate) {
          mate.player.health = { ...mate.player.health, current: 0 };
        }
      },
      standIns: { turn: this.#turn, level: this.#level, horde: this.#horde, seats: () => this.#seats },
      fitBoat: () => {
        const getaway = this.#getaway;

        for (const part of getaway ? PART_IDS : []) {
          getaway?.pickUp(part);
          getaway?.put(getaway.at);
        }
      },
      restart: (seed) => {
        const phase = live() ? "playing" : "title";

        if (isDefined(seed)) {
          this.#loaded = seedOf(seed);
          this.#linked = phase === "title" ? this.#loaded : null;
          this.#daily = null;
        }

        if (this.#dev) {
          this.#dev.panel.open = false;
          this.#dev.resumes = false;
        }

        // With none asked for it's the same town again, this once, even one that came at random.
        this.#restart(engine, phase, isDefined(seed) ? this.#loaded : this.#seed);
      },
    });
    const panel = new DevPanel(container, {
      tabs: mode.tabs,
      live,
      toggle: () => this.#toggleDev(engine),
      moved: () => this.#feedback.sound("menuMove"),
      used: () => this.#feedback.sound("menuConfirm"),
    });

    this.#dev = { mode, panel, resumes: false };
  }

  /**
   * Opens dev mode's panel, stopping the run under way, or closes it, going on with that run.
   *
   * @param engine The engine object
   */
  #toggleDev(engine: Engine): void {
    const dev = this.#dev;

    if (!dev) {
      return;
    }

    if (dev.panel.open) {
      dev.panel.open = false;

      if (dev.resumes) {
        dev.resumes = false;
        this.#setPhase(engine, "playing");
      }

      return;
    }

    if (this.#phase === "playing") {
      dev.resumes = true;
      this.#setPhase(engine, "paused");
      // Only the panel is up, not the pause screen under it.
      this.#menu.show(null);
    }

    dev.panel.open = true;
  }

  /**
   * Goes to the break before a round, with nothing left of the one being fought, as dev mode can.
   *
   * @param round The round
   */
  #jump(round: number): void {
    this.#horde.reset();
    this.#each(({ goals }) => goals.reset());
    this.#run.first = round;
    this.#run.rounds = createRounds(SETTINGS.rounds.firstBreak, round - 1);
    this.#run.titledAt = this.#run.seconds;
    this.#castRound(round);
  }

  /**
   * Puts the player on the nearest ground they can stand on, now that walls stop them again.
   */
  #unstick(): void {
    const grid = this.#level.grid("player");
    const at = tileAt(grid, this.#player.pos);

    if (!DEV.options.noclip && isSolid(grid, at.x, at.y)) {
      const open = grid.solid.flatMap((solid, index) => (solid ? [] : [{ x: index % grid.width, y: Math.floor(index / grid.width) }]));
      const { x, y } = tileCenter(grid, nearestTiles(open, at, 1)[0] ?? at);

      this.#player.pos.setTo(x, y);
    }
  }

  /**
   * Applies and saves changed preferences.
   *
   * @param preferences The preferences
   */
  #applyPreferences(preferences: TPreferences): void {
    this.#feedback.usePreferences(preferences);
    this.#showFps = preferences.showFps;
    this.#input.assist = preferences.aimAssist;
    useBindings(preferences.bindings);
    applyComfort(preferences);

    // Turned back on, tips start over: it's how to see them again.
    if (preferences.tips && !this.#guide.on) {
      this.#keep({ ...this.#progress, learned: [] });
    }

    this.#guide.on = preferences.tips;
    this.#recall();
    savePreferences(preferences);
  }

  /**
   * Tells the guide what the player has learned: everything, in dev mode, or nothing when it asks for every
   * tip.
   */
  #recall(): void {
    this.#guide.recall(!DEV.on ? this.#progress.learned : DEV.options.tips ? [] : TIPS.map(tip => tip.id));
  }

  /**
   * Reads input and runs one frame of the game.
   *
   * @param engine The engine object
   * @param elapsed The frame time in milliseconds
   */
  override onPreUpdate(engine: Engine, elapsed: number): void {
    if (elapsed > 0) {
      this.#fps = this.#fps * 0.9 + (1000 / elapsed) * 0.1;
    }

    // Show at least the logical resolution's worth of world on any screen size. Measured from the
    // screen resolution: the engine's draw size already divides by the zoom, so using it would make
    // the zoom flip between two values on alternate frames.
    const screen = engine.screen.resolution;
    const base = viewScale(screen, SETTINGS.resolution);
    const { target: town } = this.#bounds;

    // Zoomed out no farther than the town fills the screen, so its edge never shows.
    this.#zoom.least = Math.max(SETTINGS.camera[isDefined(this.#lookedFrom) ? "look" : "zoom"].least, screen.width / (base * town.width), screen.height / (base * town.height));
    this.camera.zoom = base * Math.max(this.#zoom.least, this.#zoom.current * this.#stretch.share) * this.#feedback.zoom;

    const now = performance.now();
    const real = Math.min((now - this.#lastFrame) / 1000, MAX_FRAME_SECONDS);
    // The engine's timescale already slows this for a hit-stop, or stops it in menus.
    const seconds = Math.min(elapsed / 1000, MAX_FRAME_SECONDS);

    this.#lastFrame = now;
    // Aim is measured from the body, and aim assist pulls toward bodies, not feet.
    const input = this.#input.read(this.#player.bodyCenter, [...this.#horde.zombies.map(zombie => zombie.bodyCenter), ...this.#rivals?.inSight(this.#player) ?? []]);
    const pressed = new Set([...input.pressed, ...this.#hudPressed]);

    this.#zoomBy(input.zoom, real);
    this.#standBack(real);
    const pick = this.#hudPick ?? input.pick;
    const pointed = this.#hudPoint;

    this.#hudPressed.clear();
    this.#hudPick = null;
    this.#hudPoint = null;

    if (this.#interrupted && this.#phase === "playing" && !this.#accompanied) {
      this.#setPhase(engine, "paused");
    }

    this.#interrupted = false;

    // Dev mode's panel, open over any of the phases, takes the presses from them.
    const over = this.#dev?.panel.open ? "dev" : this.#phase;

    // One phase handles this frame's presses, so a press that changes phase can't act twice.
    switch (over) {
      case "playing":
        if (pressed.has("pause")) {
          this.#setPhase(engine, "paused");
        }
        else {
          this.#simulate(engine, { ...input, using: input.using || this.#hud.promptHeld, meleeHeld: input.meleeHeld || this.#hud.meleeHeld, dashHeld: input.dashHeld || this.#hud.dashHeld }, pressed, seconds);
        }
        break;

      case "picking": {
        this.#pointAt(pointed);

        // With others on their way from the device that runs the game, the ones still shown aren't there to take.
        const seen = !isDefined(this.#card);
        const picked = !seen ? null : pressed.has("confirm") ? this.#stint.highlighted : pick;
        const navigate = input.navigate + input.adjust;
        const cancel = seen && (pressed.has("pause") || pressed.has("back"));

        if (pressed.has("reroll") && seen && !isDefined(picked) && navigate === 0 && !cancel) {
          this.#turn.foretell(() => this.#reroll());
        }
        else {
          this.#pickUpgrade(engine, picked, navigate, cancel);
        }
        break;
      }

      case "title":

      case "paused":

      case "fallen":

      case "over":

      case "dev": {
        const controls = {
          navigate: input.navigate,
          adjust: input.adjust,
          button: input.button,
          confirm: pressed.has("confirm"),
          back: pressed.has("pause") || pressed.has("back"),
        };

        if (over === "dev") {
          this.#dev?.panel.control(controls);
        }
        else if (this.#look.open) {
          this.#gaze(input, controls.back, real);
        }
        else {
          this.#menu.control(controls);
        }
        break;
      }
    }

    // The run goes on behind the menu and the cards when others play on, with this player standing still.
    if (this.#live && this.#running && over !== "playing") {
      this.#simulate(engine, { ...STILL.input, device: input.device }, STILL.pressed, seconds);
    }

    this.#held = this.#running && this.#company?.held ? this.#held + real : 0;
    this.#stirred(pressed.size > 0 || input.fire || length(input.move) > 0 || input.using, real);

    const { zombies } = this.#horde;
    const { maxMultiplier } = SETTINGS.scoring;

    const getaway = this.#getaway;
    const { player: seen } = this.#watched;
    const riding = this.#world.driving.riding(this.#watched.id);
    const playing = this.#phase === "playing" && this.#going;

    this.#feedback.update(real, seconds, {
      paused: this.#phase === "paused" && !this.#running,
      still: !this.#going && this.#phase !== "title",
      cleared: this.#look.open,
      device: input.device,
      muzzle: playing && !this.#player.dead && !this.#player.swinging && !this.#player.inside && !this.#handsFull && !this.#arsenal.sawing ? this.#player.muzzle(this.#arsenal.gun.id) : null,
      sawing: playing && !this.#player.dead && !this.#player.inside && this.#arsenal.sawing,
      spin: playing && !this.#player.dead ? this.#arsenal.spin : 0,
      mood: musicMood(this.#fighting),
      weather: this.#weather,
      alive: { zombies: zombies.length, hounds: zombies.filter(zombie => zombie.kind === "hound").length },
      listener: seen.pos,
      health: seen.healthShare,
      fighting: this.#fighting && this.#phase === "playing",
      near: seen.dead ? 0 : this.#horde.bodiesWithin(seen.bodyCenter, SETTINGS.feel.heat.nearRadius).length,
      boss: zombies.some(zombie => isBoss(zombie.kind)),
      combo: (multiplier(this.#stint.score, SETTINGS.scoring) - 1) / (maxMultiplier - 1),
      calling: this.#phase === "playing",
      titled: isDefined(this.#banner()) || this.#special?.titled === true,
      view: this.camera.viewport,
      // The town takes on a modifier's look only while its round is fought.
      modifier: this.#fighting && !this.#endless ? this.#modifier : null,
      light: seen.bodyCenter,
      sight: partsBoost(this.#arsenal.gun, "sight"),
      choking: this.#player.dead ? 0 : this.#effects.choking,
      fire: this.#world.fires.closest(seen.pos),
      engine: getaway && playing ? { power: getaway.power, at: getaway.at } : null,
      traffic: { cars: playing ? this.#world.driving.going : [], own: riding?.ride.id ?? null, wet: this.#effects.wet },
      gushing: playing ? this.#effects.gushing : [],
    });
    this.#world.seeThrough.update(seen, real, this.#world.cars.roaming, isDefined(riding));

    // The town grows a piece a frame past the screen's edges and after a door opens, and the
    // camera's reach with it.
    this.#own.view = this.camera.viewport;

    // Nor does it wait on that when it has a whole run's growth to catch up with.
    if (this.#world.update(this.camera.viewport, this.#views, this.#look.open ? "brisk" : this.#company?.follows === true && !this.#company.ready ? "rushed" : "steady", real)) {
      this.#fitCamera();
    }

    this.#chroma.show(this.#player, this.#player.dashing.left, this.#player.dashing.direction);
    this.#updateTimescale(engine);
    this.#specialRings.marks = this.#phase === "title" ? [] : this.#crew.flatMap(seat => this.#ringOf(seat));
    this.#crewTags.tags = this.#crowded && this.#phase !== "title" ? this.#crew.map(seat => this.#tagOf(seat)) : [];
    this.#updateHud(input.device);
    this.#updateCrosshair(input, real);

    for (const label of this.#world.labels) {
      label.reveal(seen.pos);
    }
  }

  /**
   * Sets how fast the world runs: stopped unless playing, slowed while the player dies, nearly
   * still during a hit-stop, and slowed for big moments.
   * The only place the timescale is set.
   *
   * @param engine The engine object
   */
  #updateTimescale(engine: Engine): void {
    // With others on devices of their own, what slows time slows the world and not the players, so it's in its speed.
    engine.timescale = (this.#going ? 1 : 0) * (this.#live ? 1 : this.#drama) * this.#worldSpeed * DEV.options.time;
  }

  /**
   * Whether others play on devices of their own, so the run goes on whatever this one's player is at.
   *
   * @returns Whether they do
   */
  get #live(): boolean {
    return this.#company?.live === true;
  }

  /**
   * Whether anyone on a device of their own is in the run with the player, or on their way. On their own in it for
   * now, it waits for them as any run does.
   *
   * @returns Whether anyone is
   */
  get #accompanied(): boolean {
    return this.#company?.live === true && (this.#company.follows || !this.#company.alone);
  }

  /**
   * Whether the run goes on: while the player plays it, and behind the menu and the bench's cards when others
   * play on.
   *
   * @returns Whether it does
   */
  get #running(): boolean {
    return this.#phase === "playing" || (this.#accompanied && (this.#phase === "picking" || this.#phase === "paused"));
  }

  /**
   * Whether the world moves: as the run goes on, but for when it waits for a way back to whoever decides it.
   *
   * @returns Whether it does
   */
  get #going(): boolean {
    return this.#running && !this.#company?.held;
  }

  /**
   * Keeps count of how long the player has done nothing at all in a run with strangers, who'd be better off with
   * someone else. The count stands still while they can't do anything, as zombies soon have down whoever just stands there.
   *
   * @param stirred Whether they did anything this frame
   * @param seconds How long it took
   */
  #stirred(stirred: boolean, seconds: number): void {
    if (stirred || !this.#live || !isDefined(this.#together.meeting)) {
      this.#idle = 0;
    }
    else if (this.#going && this.#own.standing.state === "up") {
      this.#idle += seconds;
    }

    if (this.#idle > IDLE.out) {
      this.#idle = 0;
      this.#together.part("idle");
    }
  }

  /**
   * How far big moments, hits that land and the last one's fall slow time down.
   *
   * @returns The speed, from 0 for stopped to 1 for full speed
   */
  get #drama(): number {
    return this.#feedback.timeScale * (this.#run.lost ? SETTINGS.player.deathSlow : 1);
  }

  /**
   * Whether a fight is on, for the music: a round being fought, or zombies without end.
   *
   * @returns Whether fighting
   */
  get #fighting(): boolean {
    return this.#phase !== "title" && this.#phase !== "fallen" && this.#phase !== "over" && (this.#endless || this.#run.rounds.phase === "fighting");
  }

  /**
   * Moves, fights, spawns, collects and resolves one frame of play.
   *
   * @param engine The engine object
   * @param input This frame's input
   * @param pressed The buttons pressed this frame, on any device or the HUD
   * @param seconds The frame time
   */
  #simulate(engine: Engine, input: TFrameInput, pressed: ReadonlySet<TAction>, seconds: number): void {
    // In bullet time the world crawls while the players, their guns and their shots don't.
    const own = seconds / this.#worldSpeed;
    const company = this.#company;

    if (company?.follows) {
      this.#follow(engine, company, { input, pressed, own, seconds });

      return;
    }

    // The run starts for everyone at once.
    if (company?.ready === false) {
      return;
    }

    // Nor does it go on before those who are on their way back to it are there. They may be by the time a frame
    // begins that took none of its time yet.
    if (company && (company.held || seconds === 0)) {
      company.report();

      return;
    }

    const ticked = this.#passTime(own);

    this.#checkMilestones();
    this.#checkTasks();

    // It takes more than a moment to get there.
    if (ticked) {
      this.#checkReach();
    }

    this.#own.orders = [{ input, pressed, own, seconds }];
    this.#own.view = this.camera.viewport;

    if (company) {
      this.#callRoll(company);
      this.#others.forEach(seat => Object.assign(seat, company.ask(seat, own, seconds)));
    }

    this.#each((seat) => {
      seat.hear();
      seat.orders.forEach(order => this.#obey(order));
    });
    this.#go(seconds, own);
    this.#each(({ asked }) => this.#handle(engine, asked, seconds));
    this.#world.barricades.update();

    if (this.#versus) {
      this.#referee(engine, this.#versus, own);
    }
    else {
      if (this.#race) {
        this.#race.update(own);
        this.#countOut(this.#race);
      }

      if (!this.#fall(engine, own)) {
        this.#finish(engine);
      }
    }

    this.#dev?.mode.update();
    company?.report();
  }

  /**
   * Shows a frame of a run another device decides, and has this one's player do what they ask for at once.
   *
   * @param engine The engine object
   * @param host The device that decides
   * @param asked What the player asks for
   */
  #follow(engine: Engine, host: TGuestParty, asked: TOrder): void {
    const { input, pressed } = asked;
    const own = Math.min(asked.own, MAX_FRAME_SECONDS);
    const speed = host.heed(own);

    // There's nothing to play before the host has let them in, or while there's no way through to one.
    if (!isDefined(speed) || !host.ready || host.held || own === 0) {
      this.#seatRiders(own);

      return;
    }

    // Whoever decided the run as they came in is gone, and they're in by the word of whoever does now.
    if (this.#outside) {
      this.#enter();
    }

    const seat = this.#own;
    const { rounds } = this.#run;
    const card = this.#card;

    this.#told = speed;
    this.#run.rounds = { ...rounds, timer: Math.max(0, rounds.timer - own * speed) };

    const ticked = this.#passTime(own);

    if (this.#versus) {
      this.#versus.follow(own);
      this.#callClock(this.#versus);
    }

    if (this.#race) {
      this.#race.follow(own);
      this.#countOut(this.#race);
    }

    this.#checkMilestones();
    this.#checkTasks();

    if (ticked) {
      this.#checkReach();
    }

    seat.orders = [host.order({ input, pressed, own, seconds: own * speed, ...(card && { card: { hand: card.hand, move: card.move } }) })];
    seat.view = this.camera.viewport;
    seat.hear();
    seat.orders.forEach(order => this.#obey(order));
    host.sent();
    this.#go(own * speed, own);
    this.#handle(engine, seat.asked, own * speed);
    this.#world.barricades.update();

    if (this.#run.over) {
      this.#setPhase(engine, "over");
    }
  }

  /**
   * Has the player do what they ask for. An order that's carried out on two devices rolls the same on both, and
   * one from afar is judged by what they saw as they gave it.
   *
   * @param order What they ask for, and for how long
   */
  #obey(order: TOrder): void {
    const { seq } = order;
    const dice = this.#dice;
    const act = (): void => this.#turn.foretell(() => this.#control(order));

    if (isDefined(seq)) {
      this.#dice = seededRandom(mixSeed(this.#seed.value, ORDER_SALT, this.#turn.seat, seq));
    }

    if (this.#turn.mine) {
      act();
    }
    else {
      const { player: { pos, rides }, id } = this.#seat;
      const { x, y } = pos;
      const then = rides === null ? null : this.#world.driving.aboard(id, this.#turn.lag);

      // Whoever rides along saw the car they're on where it was then too, and shoots from there.
      if (then) {
        pos.setTo(then.at.x, then.at.y);
      }

      asSeen(this.#horde, this.#rivals, act);

      if (then) {
        pos.setTo(x, y);
      }
    }

    this.#dice = dice;
  }

  /**
   * Has the player do what they ask for: move, dash, aim, shoot, swing and throw.
   *
   * @param order What they ask for, and for how long
   */
  #control(order: TOrder): void {
    const { input, pressed, own, seconds, card } = order;
    const before = { x: this.#player.pos.x, y: this.#player.pos.y };

    if (isDefined(card)) {
      this.#turn.decide(() => this.#play(card));
    }

    // Once the boat's off, all there is to do is shoot back at the pier.
    const aboard = this.#aboard;
    const { driving } = this.#world;
    const drives = driving.riding()?.drives;
    const free = this.#free;
    // Whoever rides on a car has their hands free for all they'd throw on foot.
    const throws = free || (drives === false && !this.#player.dead && !this.#handsFull);
    const building = this.#hammer(pressed);

    if (pressed.has("swap") && this.#turn.mine && this.#seat.standing.state === "out" && !this.#versus?.returns) {
      this.#watchNext();
    }

    // A dash goes the way the player moves, or, standing still, the way they aim.
    if (pressed.has("dash") && free) {
      const way = length(input.move) > 0 ? input.move : this.#stint.aim;

      if (this.#player.dash(way)) {
        this.#cues.dash(this.#player.pos, Math.atan2(way.y, way.x));
      }
    }

    if (throws && !building) {
      if (pressed.has("grenade")) {
        this.#throwGrenade(input);
      }

      if (pressed.has("plant")) {
        this.#turn.decide(() => this.#plantMine());
      }
    }

    if (pressed.has("nextRound")) {
      this.#turn.decide(() => this.#hurry());
    }

    if (pressed.has("call") && this.#crowded) {
      this.#call();
    }

    if (pressed.has("ability") && !this.#player.dead && !this.#carried) {
      this.#useAbility();
    }

    // With full hands, reloading turns what the player holds instead.
    if (pressed.has("reload") && !this.#player.dead && this.#handsFull) {
      this.#turn.decide(() => {
        if (this.#world.carrying.turn() || this.#defenses.turn()) {
          this.#cues.turn();
        }
      });
    }

    // At the wheel, it's how a repair station is asked for what it can do.
    if (pressed.has("reload") && drives && this.#stint.choices.length === 0) {
      this.#turn.decide(() => this.#openGarage());
    }

    this.#player.carry(this.#handsFull);
    this.#player.burden = this.#arsenal.burden * this.#world.carrying.burden;
    this.#player.haste = this.#ability.haste;

    if (!this.#player.dead) {
      const { left, direction } = this.#player.dashing;

      // A dash opens a gate as walking does, whatever the stick says by then.
      this.#building.swing(this.#player.pos, left > 0 ? direction : input.move, this.#others.map(({ player }) => player.pos), box => this.#horde.treads(box));
    }

    if (drives) {
      const held = this.#race?.holds === true;

      driving.drive({ move: held ? ZERO : input.move, keys: input.device === "keyboard", handbrake: held || input.dashHeld }, own);
    }

    if (aboard) {
      this.#player.ride(aboard.deck(), { inside: false, prop: null, ground: null, depth: null, takes: null, edge: null });
      this.#player.sit(input.aim, own);
    }
    else if (isDefined(drives)) {
      // A trigger already held as they got in doesn't fire from it, on a device that's only told they did either.
      this.#seat.triggerSpent ||= this.#player.rides === null;
      this.#player.sit(input.aim, own);
    }
    else {
      this.#player.step(this.#level.grid("player"), input.move, input.aim, own, this.#blocksNear(this.#player.pos));

      if (DEV.options.noclip) {
        const { x, y } = closestInBox(this.#player.pos, this.#bounds.target);

        this.#player.pos.setTo(x, y);
      }
    }

    if (this.#perks.owns("afterburner") && this.#player.dashing.left > 0) {
      this.#scorch();
    }

    if (!this.#player.dead && !aboard && !isDefined(drives)) {
      this.#walked(before);
    }

    if (length(input.aim) > 0) {
      this.#stint.aim = input.aim;
    }
    else if (length(input.move) > 0) {
      this.#stint.aim = input.move;
    }

    if (this.#turn.mine) {
      this.#lookAfter(this.#watched);
      this.#feedback.hover(isDefined(input.target) ? this.#horde.bodyAt(input.target) : null);
    }

    const alive = !this.#player.dead;

    // A fresh pull of the trigger throws what the player carries, or lets go of a part of the boat's, and
    // the gun then waits for its release; the dead let it fall.
    if (!alive) {
      this.#turn.decide(() => this.#dropAll());
    }
    else if (this.#getaway?.held && input.fire && !this.#seat.triggerSpent) {
      this.#turn.decide(() => this.#getaway?.drop(this.#player.pos));
      this.#cues.clink(this.#player.pos);
      this.#seat.triggerSpent = true;
    }
    else if (this.#world.carrying.carrying && input.fire && !this.#seat.triggerSpent) {
      this.#turn.decide(() => this.#world.carrying.throw(this.#player.pos, this.#stint.aim));
      this.#cues.sound("swing");
      this.#seat.triggerSpent = true;
    }

    this.#seat.triggerSpent &&= input.fire;

    // The dead don't fight, and full hands can't, nor hands busy building or at a wheel.
    const armed = alive && !this.#handsFull && !building && !drives;

    this.#perks.update(own);
    this.#arsenal.fireRate = this.#perks.fireRate * this.#ability.fireRate;
    this.#arsenal.update(this.#player, this.#stint.aim, {
      trigger: input.fire && armed && !this.#seat.triggerSpent,
      target: input.target,
      reload: pressed.has("reload") && armed,
      // The cards someone is dealt are for the gun in their hands.
      swap: pressed.has("swap") && alive && !building && !drives && this.#stint.choices.length === 0,
      melee: (pressed.has("melee") || input.meleeHeld) && armed,
    }, own);
    this.#ability.update(own, this.#walkerHealth);
    this.#hold(seconds);
  }

  /**
   * Has the camera follow a player: a little ahead of them the way they aim, or of the car they're in, the way it
   * goes, farther the faster it does.
   *
   * @param seat Their seat
   */
  #lookAfter(seat: Seat): void {
    const { id, player, stint } = seat;
    const ride = this.#world.driving.riding(id)?.ride;

    if (ride) {
      this.#rig.lead(ride.motion.at, scale(fromGround(ride.motion.velocity), SETTINGS.camera.drive.ahead));
    }
    else {
      this.#rig.track(player.pos, stint.aim);
    }
  }

  /**
   * Keeps what the player carries in their hands, whatever it is.
   *
   * @param seconds The frame time
   */
  #hold(seconds: number): void {
    const { pos, hands, z } = this.#player;
    const { aim } = this.#stint;

    this.#world.carrying.hold(pos, hands, z, aim, seconds, this.#world.fixtures);
    this.#defenses.carry(pos, hands, z, aim, this.#world.fixtures);
    this.#getaway?.carry(hands, z);
  }

  /**
   * Lists what a player bumps into around a point besides the walls.
   *
   * @param at The point
   * @returns The ground each thing takes up
   */
  #blocksNear(at: TVec): readonly TBox[] {
    return [...this.#level.playerBlockersNear(at, PLAYER_REACH), ...this.#world.fixtures];
  }

  /**
   * Lets the steps of whoever's turn it is be heard and seen: someone else's from where they are.
   *
   * @param before Where they stood
   */
  #walked(before: TVec): void {
    const { pos } = this.#player;
    const step = (): void => this.#feedback.walk(before, pos, this.#turn.seat);

    if (this.#turn.mine) {
      step();
    }
    else {
      this.#feedback.across(pos, step);
    }
  }

  /**
   * A walker's health this round. What hurts zombies by their own toughness goes by the round's alone: threat
   * toughens them against it too.
   *
   * @returns The health, in pistol hits
   */
  get #walkerHealth(): number {
    return kindHealth("walker", roundPlan(this.#roundNumber).zombieHealth);
  }

  /**
   * Lets the town and all that's in it go on for a frame, once the players have had their say: the horde, what
   * flies, burns and bursts, and what lies about.
   *
   * @param seconds The frame time
   * @param own The frame time by the players' own clocks
   */
  #go(seconds: number, own: number): void {
    const walkerHealth = this.#walkerHealth;

    for (const seat of this.#crew) {
      seat.calling = fadeCall(seat.calling, own);
      seat.special = fadeSpecial(seat.special, own, seconds);
      seat.grateful = Math.max(0, seat.grateful - own);
    }

    // Where the cars are by now, everyone in them is too, for all that's after them.
    this.#world.driving.update(seconds, own);
    this.#seatRiders(seconds);
    this.#world.carrying.update(seconds, this.#world.fixtures);
    this.#run.crew = Math.max(this.#run.crew, this.#crew.length);
    // Only the device that runs the game knows for sure who can't make it to the boat anymore.
    this.#getaway?.update(this.#present.map(({ player }) => player.pos), this.#turn.follows ? 1 : this.#ashore.filter(({ standing }) => standing.state !== "out").length, seconds);

    // Another device's horde is only shown here.
    if (!this.#turn.follows) {
      this.#sendMore(seconds);
    }

    const pets = this.#pets;

    this.#horde.sight = this.#sight;

    if (!this.#turn.follows) {
      this.#horde.update(this.#hunted, seconds, this.#views, this.#breakables, this.#defenses, pets);
    }

    this.#world.fires.update(this.camera.viewport, seconds, this.#views);
    this.#world.cars.update(this.camera.viewport, seconds);
    this.#effects.update({ horde: this.#horde, seats: this.#crew, pets, walkerHealth, burning: this.#world.fires.pools, smoke: this.#world.fires.smoke }, seconds);
    this.#feedback.menace(this.#horde.zombies, seconds);
    this.#world.traps.update(this.#horde, this.#crew.map(({ player }) => player), pets, seconds, walkerHealth);
    this.#world.box.round = this.#roundNumber;
    this.#world.box.update(seconds);
    this.#powerUps.update(this.#present.map(({ id, player }) => ({ seat: id, at: player.pos, reach: this.#turn.as(id, () => this.#pickups.reach) })), seconds);
    this.#horde.instakill = this.#powerUps.buffs.instakill > 0;
    this.#horde.round = this.#roundNumber;
    const { blowFactor } = this.#threatened(this.#roundNumber);

    this.#horde.might = blowFactor;
    this.#building.might = blowFactor;
    this.#world.barrels.update();
    this.#bullets.update(this.#horde, own);
    this.#explosives.update(this.#horde, seconds);
    this.#vortexes.update(this.#horde, seconds);
    this.#defenses.update(this.#horde, seconds);
    this.#building.update(seconds);
    this.#rivals?.update(seconds);

    if (!this.#turn.follows) {
      this.#each(({ pack, player }) => {
        if (this.#aboard) {
          pack.ride(this.#aboard.beside(), null, seconds);
        }
        else if (!isDefined(this.#world.driving.riding())) {
          pack.update({ pos: player.pos, hurt: player.hurting, dead: player.dead }, walkerHealth, seconds);
        }
      });
    }

    // What someone drops as they fall in a match isn't theirs to take, and on a run nothing heals whoever is down.
    const takers = this.#crew.filter(({ player, standing }) => standing.state !== "out" && !(this.#versus && player.dead));

    this.#pickups.update(takers.map(({ id, player, stint }) => ({ seat: id, at: player.pos, hurt: player.hurting && !(this.#crowded && player.dead), busy: stint.choices.length > 0 })), seconds);
  }

  /**
   * Something beat on a car, which sets off its shock hull if it has one and there are zombies about it, as whoever's
   * at the wheel would have it.
   *
   * @param car The car's map object
   */
  #shock(car: number): void {
    const { cars, driving } = this.#world;
    const [seat] = driving.riders(car);
    const at = cars.find(car)?.pose.at;

    if (!isDefined(seat) || !at) {
      return;
    }

    const shock = driving.discharge(car, radius => this.#horde.bodiesWithin(at, radius).length > 0);

    if (!shock) {
      return;
    }

    const { radius, damage, push } = shock;

    this.#turn.as(seat, () => {
      this.#horde.bodiesWithin(at, radius).slice(0, SHOCKED).forEach(zombie => this.#cues.arc(at, zombie.bodyCenter));
      this.#shockwave(at, radius, damage, push);
    });
  }

  /**
   * Has everyone in a car be where that has them, with whoever came along with them, on every device alike.
   *
   * @param seconds The frame time
   */
  #seatRiders(seconds: number): void {
    const { driving, cars } = this.#world;

    this.#each(({ id, player, pack }) => {
      const aboard = driving.aboard(id);

      if (aboard) {
        const { at, depth, drives, edge, pet, ride: { id: car, motion } } = aboard;

        player.ride(at, {
          inside: drives,
          prop: car,
          ground: motion.at,
          depth,
          // What reaches several of them wears it once.
          takes: driving.riders(car)[0] === id ? harm => cars.shield(car, harm / SETTINGS.zombie.damage) : null,
          edge,
        });
        pack.ride(pet.at, pet.depth, seconds);
      }
      else if (player.rides !== null) {
        player.dismount();
      }
    });
  }

  /**
   * Has the player use what's by them, or build, now that the frame has had its effect on them.
   *
   * @param engine The engine object
   * @param asked All they asked for this frame
   * @param seconds The frame time
   */
  #handle(engine: Engine, asked: TOrder, seconds: number): void {
    const { input, pressed, own } = asked;

    this.#stint.score = tickScore(this.#stint.score, seconds);

    // What this frame brought may have killed them since, and the dead use nothing. Nor does anyone with cards to
    // pick from, whose own device may not know of them yet.
    const able = !this.#player.dead && this.#stint.choices.length === 0;

    if (this.#turn.mine) {
      this.#teach(input, pressed, own);
    }

    // With others in the run, the car may blow up while its driver looks at what can be done for it.
    if (!this.#turn.follows && this.#services.length > 0 && !this.#bayed) {
      this.#fold(engine, null);
    }

    if (this.#crowded && this.#seat.standing.state !== "up") {
      this.#point(null, true, seconds);

      // Nor is there anything to pay for in a race, which has them back at the last checkpoint in a moment.
      if (this.#versus || this.#race) {
        this.#seat.inReach = null;
      }
      else {
        this.#payBack(input.using, own);
      }

      return;
    }

    this.#build(input, pressed.has("interact"), seconds);
    this.#interact(engine, pressed.has("interact") && able, input.using && able, seconds);
  }

  /**
   * Whether someone who's down can still pay their own way back up. That goes on when no teammate is left
   * standing, so the run isn't lost before they've had the chance.
   *
   * @returns Whether anyone can
   */
  get #hopeful(): boolean {
    if (this.#race) {
      return this.#crowded;
    }

    return this.#crowded && !this.#versus && this.#crew.some(({ id }) => this.#turn.as(id, () => this.#redeemable && this.#stint.score.score >= this.#revivePrice));
  }

  /**
   * Has those who fall go down while a teammate still stands, or can get themselves back up, and plays out the
   * last one's death, in slow motion, before the run ends.
   *
   * @param engine The engine object
   * @param own The frame time by the players' own clocks
   * @returns Whether no one's left standing
   */
  #fall(engine: Engine, own: number): boolean {
    const standing = this.#crew.some(({ player }) => !player.dead);

    if (standing || this.#hopeful) {
      if (this.#crowded) {
        this.#downs.update(this.#crew, standing ? own : own * SETTINGS.crew.fading);
      }

      return false;
    }

    if (!this.#run.lost) {
      this.#run.lost = true;
      this.#each(() => this.#cues.fall());
    }

    // Slowed or not, it takes as long.
    this.#stint.dying -= this.#live ? own : own / SETTINGS.player.deathSlow;

    if (this.#stint.dying <= 0) {
      // What the run earned so far is there to pay with.
      this.#bank();

      if (this.#ransom && !this.#crowded) {
        this.#setPhase(engine, "fallen");
      }
      else {
        this.#end(engine);
      }
    }

    return true;
  }

  /**
   * Ends the run once its mode says so: the clock ran out, the round to reach was cleared, or they got away.
   *
   * @param engine The engine object
   */
  #finish(engine: Engine): void {
    // Against the clock or to a target round, the mode itself can end the run.
    const outcome = this.#race ? this.#race.outcome : this.#endless ? null : modeOutcome(this.#choice.mode, this.#run.seconds, this.#run.cleared, this.#getaway?.state.phase === "gone");

    if (isDefined(outcome)) {
      this.#run.outcome = outcome;

      if (outcome === "escaped") {
        this.#each(() => {
          // Whoever the boat left without got nowhere.
          if (this.#aboard) {
            this.#gain(GETAWAY.bonus);
            this.#count({ kind: "escape" });
          }
        });
        this.#checkMilestones();
      }

      this.#each(() => this.#cues.ended(isWon(this.#outcomeFor(outcome))));
      this.#end(engine);
    }
  }

  /**
   * Tells how the run came out for whoever's turn it is, which may not be as it did for everyone.
   *
   * @param outcome How it ended
   * @returns How it did for them
   */
  #outcomeFor(outcome: TOutcome): TOutcome {
    if (outcome === "escaped") {
      return this.#aboard ? "escaped" : "left";
    }

    return outcome === "finished" && this.#race ? raceOutcome(this.#race.state, this.#turn.seat) : outcome;
  }

  /**
   * Ends the run for everyone in it.
   *
   * @param engine The engine object
   */
  #end(engine: Engine): void {
    this.#run.over = true;
    this.#setPhase(engine, "over");
  }

  /**
   * How many more times this run the player can pay to get back up: none once the clock has run out, as
   * there'd be nothing to get up for.
   *
   * @returns How many
   */
  get #revivals(): number {
    return this.#perks.owns("bloodMoney") && timeLeft(this.#choice.mode, this.#run.seconds) !== 0 ? Math.max(0, perkEffect("revives", this.#perks.rank("bloodMoney")) - this.#stint.stats.revives) : 0;
  }

  /**
   * What it would cost the player to get back up now, and where that comes from.
   *
   * @returns It, or `null` when they can't, or can't cover it
   */
  get #ransom(): TNullable<TRansom> {
    return this.#revivals === 0 ? null : ransom(this.#revivePrice, this.#stint.score.score, this.#savings);
  }

  /**
   * What the bank has for the run to draw on.
   *
   * @returns The points
   */
  get #savings(): number {
    return this.#progress.bank;
  }

  /**
   * What it would cost the player to get back up now.
   *
   * @returns The price
   */
  get #revivePrice(): number {
    return revivePrice(this.#roundNumber, this.#stint.stats.revives);
  }

  /**
   * Pays to get the player back up where they fell, throwing back whatever stands over them.
   *
   * @param engine The engine object
   */
  #revive(engine: Engine): void {
    const paid = this.#ransom;

    // Another tab may have spent what the bank had.
    if (this.#phase !== "fallen" || !paid) {
      this.#feedback.sound("denied");

      return;
    }

    const { keep, guard } = REVIVE;

    this.#spend(paid.hand);

    if (paid.bank > 0) {
      this.#keep({ ...this.#progress, bank: this.#progress.bank - paid.bank });
    }

    this.#count({ kind: "revive" });
    this.#stint.dying = SETTINGS.player.deathSeconds;
    this.#run.lost = false;
    rise(this.#seat, keep, guard);
    this.#setPhase(engine, "playing");
    this.#risen();
  }

  /**
   * Whether the player, down with others in the run, can still get themselves back up, once they have the points.
   *
   * @returns Whether they can
   */
  get #redeemable(): boolean {
    return this.#seat.standing.state !== "out" && this.#revivals > 0 && !this.#run.lost;
  }

  /**
   * Lets someone who's down with Blood Money buy their own way back up, with the points in their hand, by
   * holding use: teammates may be too far off, or busy.
   *
   * @param held Whether they hold it
   * @param seconds The time passed
   */
  #payBack(held: boolean, seconds: number): void {
    const price = this.#revivePrice;

    if (!this.#redeemable) {
      this.#seat.inReach = null;

      return;
    }

    const short = this.#stint.score.score < price;

    this.#seat.inReach = {
      kind: "ransom",
      offer: { action: "helpUp", label: t("Get back up"), price, scoreGate: 0, blocked: short ? "points" : null, hold: true, color: PERKS.bloodMoney.color },
      distance: 0,
      view: this.#player,
    };
    this.#stint.rebuilding = held && !short ? this.#stint.rebuilding + seconds : 0;

    if (this.#stint.rebuilding >= SETTINGS.crew.pay && !this.#turn.follows) {
      const { keep, guard } = REVIVE;

      this.#stint.rebuilding = 0;
      this.#spend(price);
      this.#count({ kind: "revive" });
      rise(this.#seat, keep, guard);
      this.#risen();
    }
  }

  /**
   * Throws the zombies back around someone who paid to get up.
   */
  #risen(): void {
    const { radius, damage, push } = REVIVE;

    this.#shockwave(this.#player.pos, radius, damage, push);
    this.#cues.revived(this.#player.pos, radius, this.#revivals);
  }

  /**
   * Has the guide show the player around: what's going on, and what they do about it.
   *
   * @param input The frame's input
   * @param pressed The buttons pressed this frame
   * @param seconds The frame time
   */
  #teach(input: TFrameInput, pressed: ReadonlySet<TAction>, seconds: number): void {
    if (!this.#guide.busy || this.#player.dead || this.#versus || this.#race) {
      return;
    }

    const { loadout, gun: { ammo } } = this.#arsenal;
    const refused = isDefined(this.#seat.inReach?.offer.blocked) && !this.#handsFull;
    const did = new Set<TDeed>(pressed);

    if (refused) {
      did.delete("interact");
    }

    if (length(input.move) > 0) {
      did.add("move");
    }

    if (input.fire) {
      did.add("shoot");
    }

    this.#guide.update({
      seconds: this.#run.seconds,
      round: this.#run.rounds.round,
      onBreak: this.#run.rounds.phase === "break",
      nearby: this.#nearby,
      holding: this.#defenses.heldOffer ? "defense" : this.#world.carrying.carrying ? "prop" : null,
      magazine: ammo.reloading > 0 ? 1 : ammo.magazine / Math.max(1, ammo.magazineSize),
      spare: ammo.reserve > 0,
      health: this.#player.healthShare,
      close: this.#horde.bodiesWithin(this.#player.bodyCenter, SETTINGS.feel.heat.nearRadius).length,
      kills: this.#stint.score.kills,
      grenades: loadout.explosives.grenade,
      mines: loadout.explosives.mine,
      spareGun: isDefined(otherGun(loadout)),
      charged: this.#ability.view.charge >= 1,
      builds: this.#building.unlocked,
      goal: this.#seat.goals.view?.state === "open",
      drives: this.#world.driving.riding()?.drives === true,
    }, did, seconds, { taken: isDefined(this.#banner()) || isDefined(this.#feedback.call), hot: this.#feedback.heat >= SETTINGS.calls.hot });
  }

  /**
   * What's in the player's reach, for the guide to tell about.
   *
   * @returns It, or `null` with nothing
   */
  get #nearby(): TNullable<TNearby> {
    const inReach = this.#seat.inReach;

    if (!inReach && this.#getaway?.wants(this.#player.pos)) {
      return "getaway";
    }

    if (!inReach) {
      if (this.#guide.teaches("hydrant") && this.#level.barrelsWithin(this.#player.pos, HYDRANT_NEAR).some(barrel => this.#level.barrelKind(barrel) === "hydrant")) {
        return "hydrant";
      }

      return this.#guide.teaches("car") && this.#world.cars.stands(this.#player.pos, CAR_NEAR) ? "car" : null;
    }

    switch (inReach.kind) {
      // What it's for is said right there, and how to use it once they've pulled up.
      case "station":
        return inReach.placed.station.kind === "garage" ? null : inReach.placed.station.kind;

      case "carry":
        return isDefined(inReach.item.barrel) ? "barrel" : null;

      case "ride":
        return inReach.bayed ? "garage" : inReach.offer.blocked === "parts" ? "parts" : "car";

      // Only a window short of a board is worth stopping at.
      case "window":
        return isDefined(inReach.offer.blocked) ? null : "window";

      case "defense":

      case "getaway":

      case "mend":

      case "mate":

      case "fit":

      case "back":

      case "ransom":
        return null;

      default:
        return inReach.kind;
    }
  }

  /**
   * Has the player call to their team: for help, to say thanks, or for them to come over, as it stands.
   */
  #call(): void {
    const seat = this.#seat;
    const call = callFor(seat.standing, seat.grateful);

    if (call && canCall(seat.calling)) {
      seat.calling = startCall(call);
      seat.grateful = 0;
      this.#cues.called(call);
    }
  }

  /**
   * Takes up the hammer or puts it away, and while it's out, turns between walls and gates and takes down
   * what the player points at. Swapping guns puts it away too, as do full hands and dying.
   *
   * @param pressed The buttons pressed this frame
   * @returns Whether the player is building
   */
  #hammer(pressed: ReadonlySet<TAction>): boolean {
    const building = this.#building;
    const free = this.#free;

    if (building.active && (!free || pressed.has("swap"))) {
      building.leave();
      this.#seat.triggerSpent = true;
      this.#cues.turn();
    }
    else if (pressed.has("build") && !this.#player.dead) {
      if (free && building.toggle()) {
        // A trigger already held as the hammer goes away doesn't fire.
        this.#seat.triggerSpent = true;
        this.#cues.turn();
      }
      else {
        this.#refuse();
      }
    }

    if (!building.active) {
      return false;
    }

    if (pressed.has("reload")) {
      building.switch();
      this.#cues.turn();
    }

    if (pressed.has("melee")) {
      this.#turn.decide(() => this.#takeDown());
    }

    return true;
  }

  /**
   * Takes down the piece the player's hammer is on, for what it's still worth.
   */
  #takeDown(): void {
    const taken = this.#building.takeDown();

    if (!taken) {
      this.#refuse();

      return;
    }

    // What it's still worth goes to whoever paid for it.
    this.#turn.as(taken.owner, () => {
      this.#stint.score = refund(this.#stint.score, taken.points);
      this.#count({ kind: "refund", points: taken.points });
    });
    this.#cues.shatter(taken.at, taken.chips);
  }

  /**
   * Builds where the player points, with use, or the trigger of a mouse or gamepad. By touch the stick
   * only aims.
   *
   * @param input The frame's input
   * @param used Whether use was pressed this frame
   * @param seconds The frame time
   */
  #build(input: TFrameInput, used: boolean, seconds: number): void {
    const trigger = input.fire && input.device !== "touch" && !this.#player.dead;
    const pulled = trigger && !this.#seat.triggerDown;

    this.#seat.triggerDown = trigger;
    this.#building.aim({
      feet: this.#player.pos,
      facing: this.#stint.aim,
      pointer: input.target,
      points: this.#stint.score.score,
      discount: this.#arsenal.loadout.defenseDiscount,
      others: this.#world.fixtures,
      taken: box => this.#horde.treads(box) || this.#defenses.covers(box) || this.#others.some(({ player }) => circleTouchesBox(player.pos, SETTINGS.player.radius, box)),
    });

    if (!this.#building.active || this.#player.dead || this.#turn.follows) {
      return;
    }

    const done = this.#building.work(used || pulled, input.using || trigger, seconds);

    if (done === "refused") {
      this.#refuse();
    }
    else {
      this.#built(done);
    }
  }

  /**
   * Pays for what was built, made over or mended, if anything was, and shows it.
   *
   * @param done What was done, or `null`
   */
  #built(done: TNullable<TBuildDone>): void {
    if (!done) {
      return;
    }

    this.#spend(done.price);
    this.#react("success");

    if (done.did === "upgraded") {
      this.#cues.reinforced(done.at);
    }
    else {
      this.#cues.nailBoard(done.at);
    }
  }

  /**
   * Finds what a player can use with nothing in reach that comes before it.
   *
   * @param feet Where they stand
   * @param car The car in reach that won't go, if any
   * @returns It, or `null` with nothing at all
   */
  #leftToUse(feet: TVec, car: TNullable<TRideInReach>): TNullable<TInReach> {
    const { score } = this.#stint;
    const { loadout } = this.#arsenal;
    // A defense set down is only picked up again here, so one laid by a window never takes its boards' place.
    const defense = this.#defenses.nearest(feet, SETTINGS.stations.range);

    if (defense) {
      return { kind: "defense", ...defense };
    }

    const mend = this.#building.nearest(feet, score.score, loadout.defenseDiscount);

    if (mend) {
      return { kind: "mend", ...mend };
    }

    // What keeps them from driving a car is only said once they stop by it.
    if (!this.#player.idles) {
      return null;
    }

    if (car) {
      return { kind: "ride", ...car };
    }

    // Nor what a repair station is for, which is nothing to anyone on foot.
    const garage = this.#world.stations.nearest(loadout, score, feet, this.#seat.profile.stock, true);

    return garage && { kind: "station", ...garage };
  }

  /**
   * The way back to a race's last checkpoint. It's worth saying to whoever's out of their car, or whose car is stuck or
   * about to blow up.
   *
   * @returns It, or `null` outside a race
   */
  get #wayBack(): TNullable<TInReach> {
    const offer = this.#race?.offer;

    return offer ? { kind: "back", offer, distance: Infinity, view: null, said: this.#carView?.failing !== false || this.#seat.stalled >= RACE.back.stalled || this.#stint.rebuilding > 0 } : null;
  }

  /**
   * Counts how long a racer holds use to go back to the last checkpoint, and has them there once that's long enough.
   *
   * @param held Whether they do
   * @param seconds The frame time
   */
  #goBack(held: boolean, seconds: number): void {
    const { rebuilding } = this.#stint;

    // The prompt is gone for as long as they're safe there, and wouldn't tell if they let go of it.
    if (!this.#seat.inReach && this.#turn.mine) {
      this.#hud.dropPrompt();
    }

    // Once it has taken them there, it takes letting go of use for it to do so again.
    this.#stint.rebuilding = held && (this.#seat.inReach || rebuilding < 0) ? rebuilding + seconds : 0;

    if (this.#stint.rebuilding >= RACE.back.hold) {
      this.#stint.rebuilding = -Infinity;
      this.#seat.stalled = 0;

      // When they're there is for the device that runs the game to say.
      if (!this.#turn.follows) {
        this.#race?.bring();
      }
    }
  }

  /**
   * What zombies break through when it's in their way: what the player built, cars they left there, and props they
   * set down. What lies about the town is left be, since zombies find their way around it.
   *
   * @returns It
   */
  get #breakables(): TBreakables {
    const { cars, carrying } = this.#world;

    return {
      near: (point, reach) => [...this.#building.near(point, reach), ...cars.near(point, reach), ...carrying.near(point, reach).filter(({ placed }) => placed)],
    };
  }

  /**
   * Finds what the player can use where they stand, and uses it: stations and doors with a press,
   * windows by holding, a board at a time.
   *
   * @param engine The engine object
   * @param pressed Whether use was pressed this frame
   * @param held Whether use is held
   * @param seconds The frame time
   */
  #interact(engine: Engine, pressed: boolean, held: boolean, seconds: number): void {
    const { score } = this.#stint;
    const feet = this.#player.pos;
    const range = SETTINGS.stations.range;
    const { stock } = this.#seat.profile;
    const station = this.#world.stations.nearest(this.#arsenal.loadout, score, feet, stock);

    if (this.#turn.mine) {
      this.#world.stations.show(this.#arsenal.loadout, score, stock);
    }

    this.#seat.helping = null;

    // Full hands can only set down what they carry, or put it into a car that's missing it.
    if (this.#handsFull) {
      const { carrying: { supply }, driving } = this.#world;
      const short = supply && driving.taking(feet, supply);

      this.#seat.inReach = short && { kind: "fit", ...short };
      this.#stint.rebuilding = 0;
      this.#point(short?.view ?? null, true, seconds);

      if (pressed && !this.#turn.follows && !(short && supply ? this.#fit(short.car, supply) : this.#setDown(feet))) {
        this.#refuse();
      }

      return;
    }

    // Building takes both hands, and points at what it's about itself.
    if (this.#building.active) {
      this.#seat.inReach = null;
      this.#stint.rebuilding = 0;
      this.#point(this.#building.view, true, seconds);

      return;
    }

    const getaway = this.#getaway?.nearest(feet);

    // Nor is there anything to reach from the boat, but the pier again while it waits.
    if (this.#aboard) {
      this.#seat.inReach = getaway ? { kind: "getaway", ...getaway } : null;
      this.#point(null, true, seconds);

      if (getaway && pressed && !this.#turn.follows) {
        this.#getAway(getaway.target, feet);
      }

      return;
    }

    // Nor from a car, but the street.
    const { driving } = this.#world;

    const riding = driving.riding();

    // No one leaves their car in a race: there's the last checkpoint to go back to, whatever they got it into.
    if (riding && this.#race) {
      this.#seat.stalled = this.#race?.holds === false && length(toGround(riding.ride.motion.velocity)) < RACE.back.slow ? this.#seat.stalled + seconds : 0;
      this.#seat.inReach = this.#wayBack;
      this.#point(null, true, seconds);
      this.#goBack(held, seconds);

      return;
    }

    if (riding) {
      const out = driving.nearest(feet);

      this.#seat.inReach = out && { kind: "ride", ...out, ...(this.#bayed && { bayed: true, offer: { ...out.offer, switches: t("Repair station") } }) };
      this.#point(null, true, seconds);

      if (pressed && !this.#turn.follows) {
        this.#getOut();
      }

      return;
    }

    // Nothing comes before a teammate who's down.
    const mate = this.#crowded && !this.#player.dead ? this.#downs.nearest(this.#crew, feet) : null;

    if (mate) {
      this.#seat.inReach = { kind: "mate", ...mate };
      this.#seat.helping = held ? mate.seat : null;
      this.#stint.rebuilding = 0;
      this.#point(mate.view, true, seconds);

      return;
    }

    const perk = this.#world.perks.nearest(feet, score, range);
    const box = this.#world.box.nearest(feet, score, range, this.#arsenal.loadout);
    const trap = this.#world.traps.nearest(feet, score, range);
    const carry = this.#world.carrying.nearest(feet, range);
    const things: TInReach[] = [
      ...(getaway ? [{ kind: "getaway" as const, ...getaway }] : []),
      ...(station ? [{ kind: "station" as const, ...station }] : []),
      ...(perk ? [{ kind: "perk" as const, ...perk, offer: this.#worthwhile(perk) }] : []),
      ...(box ? [{ kind: "box" as const, ...box }] : []),
      ...(trap ? [{ kind: "trap" as const, ...trap }] : []),
      ...(carry ? [{ kind: "carry" as const, ...carry }] : []),
      // The way out of an arena is no way at all.
      ...[this.#versus ? null : this.#world.barricades.nearest(feet, score, range, window => this.#occupied(window))].filter(isDefined),
    ];
    // No one drives in a match, nor gets into a car with something else to use right there, such as a window to board up.
    const car = this.#versus || things.some(({ kind, offer }) => kind !== "carry" && !isDefined(offer.blocked)) ? null : driving.nearest(feet);
    const useful: TInReach[] = car && !isDefined(car.offer.blocked) ? [...things, { kind: "ride", ...car }] : things;
    // The closest thing in reach is the one the prompt offers.
    const inReach = useful.reduce<TNullable<TInReach>>((best, thing) => (!best || thing.distance < best.distance ? thing : best), null) ?? this.#leftToUse(feet, car) ?? this.#wayBack;

    this.#seat.inReach = inReach;
    this.#point(inReach?.view ?? null, !isDefined(inReach?.offer.blocked), seconds);

    // What comes of using it is for the device that runs the game to say.
    if (this.#turn.follows) {
      return;
    }

    if (inReach?.kind === "window" && held && !isDefined(inReach.offer.blocked)) {
      this.#stint.rebuilding += seconds;

      if (this.#stint.rebuilding >= SETTINGS.windows.rebuildSeconds) {
        this.#stint.rebuilding = 0;
        this.#level.changeBoards(inReach.window, 1);
        this.#spend(inReach.offer.price);
        this.#cues.nailBoard(this.#middle(inReach.window.tiles));
      }

      return;
    }

    if (inReach?.kind === "back") {
      this.#goBack(held, seconds);

      return;
    }

    this.#stint.rebuilding = 0;

    if (inReach?.kind === "mend" && held && !isDefined(inReach.offer.blocked)) {
      this.#built(this.#building.mend(inReach.piece, seconds));

      return;
    }

    this.#building.rest();

    if (!pressed || !isDefined(inReach)) {
      return;
    }

    if (inReach.kind === "station") {
      this.#use(engine, inReach.placed);

      return;
    }

    if (inReach.kind === "getaway") {
      this.#getAway(inReach.target, feet);

      return;
    }

    if (inReach.kind === "ride") {
      this.#getIn(inReach.car);

      return;
    }

    if (inReach.kind === "carry") {
      this.#world.carrying.pickUp(inReach.item);
      this.#cues.sound("board");
      // A trigger already held when it's lifted doesn't throw it.
      this.#seat.triggerSpent = true;

      return;
    }

    if (inReach.kind === "defense") {
      this.#cues.clink(inReach.device.at);
      this.#defenses.pickUp(inReach.device);

      return;
    }

    if (isDefined(inReach.offer.blocked)) {
      this.#refuse();

      return;
    }

    // Boards and walls are mended by holding, so a press too short to count costs nothing.
    if (inReach.offer.hold) {
      return;
    }

    this.#spend(inReach.offer.price);
    this.#paid();

    switch (inReach.kind) {
      case "door":
        this.#count({ kind: "door" });
        this.#level.open(inReach.door);
        this.#world.reach(inReach.door);
        this.#cues.openDoor(inReach.door.tiles.map(tile => tileCenter(this.#level.data.grid, tile)));
        break;

      case "perk": {
        this.#world.perks.buy(inReach.perk);
        this.#perks.apply(inReach.perk);
        this.#count({ kind: "perk" });

        this.#cues.perked(this.#player.bodyCenter, inReach.perk, this.#world.perks.rank(inReach.perk));
        break;
      }

      case "box": {
        const prize = inReach.offer.action === "takePrize" ? this.#world.box.take() : null;

        if (isDefined(prize)) {
          this.#arsenal.loadout = takePrize(this.#arsenal.loadout, prize);
        }
        else {
          this.#world.box.roll(this.#arsenal.loadout);
          this.#count({ kind: "spin" });
        }
        break;
      }

      case "trap":
        this.#world.traps.switchOn(inReach.trap);
        break;

      default:
        break;
    }
  }

  /**
   * Puts what the player carries into a car that's missing it.
   *
   * @param car The car's map object
   * @param supply What they carry
   * @returns Whether it went in
   */
  #fit(car: number, supply: TCarSupply): boolean {
    const { cars, driving, carrying } = this.#world;
    const at = cars.find(car)?.pose.at;

    if (!at || !driving.fit(car, supply)) {
      return false;
    }

    carrying.useUp();
    this.#cues.serviced(at, supply.part);
    // A trigger already held as it went in doesn't fire.
    this.#seat.triggerSpent = true;

    return true;
  }

  /**
   * Has the player get into a car.
   *
   * @param car The car's map object
   */
  #getIn(car: number): void {
    if (this.#world.driving.board(car)) {
      // They're seated before their next order comes from afar, which then no longer sees them get in.
      this.#seat.triggerSpent = true;
      this.#cues.sound("doorOpen");
    }
    else {
      this.#refuse();
    }
  }

  /**
   * Has the player get out of the car they're in, or jump off it as it goes, which throws them on the way it went,
   * and hurts the faster that was.
   */
  #getOut(): void {
    const { jump } = SETTINGS.cars;
    const way = this.#world.driving.leave();

    if (!way) {
      this.#refuse();

      return;
    }

    const speed = length(toGround(way.going));

    this.#alight({ ...way, going: scale(way.going, jump.keeps) });
    this.#cues.sound("doorOpen");

    if (speed > jump.safe) {
      this.#cues.dash(way.at, Math.atan2(way.going.y, way.going.x));
      this.#player.hurt((speed - jump.safe) * jump.harm);
    }
  }

  /**
   * Has the player off the car they rode, on the device that says so and then on their own, which had it a little
   * farther on, unless they're in one again there by the time word of it comes.
   *
   * @param way How they got out of it
   */
  #alight(way: TWayOut): void {
    const { at, going, left } = way;

    if (this.#world.driving.letOut(this.#turn.seat, left)) {
      this.#player.alight(at, going);
      this.#seat.triggerSpent = true;
      this.#pass("alighted", [{ at, going, left }]);
    }
  }

  /**
   * Outlines what the player can use where they stand, for them alone.
   *
   * @param view What, or `null` for nothing
   * @param open Whether they can use it now
   * @param seconds The frame time
   */
  #point(view: Parameters<Highlight["show"]>[0], open: boolean, seconds: number): void {
    if (this.#turn.mine) {
      this.#highlight.show(view, open, seconds);
    }
  }

  /**
   * Takes up a part of the boat's, starts its engine, or casts off with the player on it.
   *
   * @param target Which
   * @param feet Where the player stands
   */
  #getAway(target: TGetawayInReach["target"], feet: TVec): void {
    const getaway = this.#getaway;

    if (!getaway) {
      return;
    }

    // A trigger already held as it's done doesn't drop the part, or fire.
    this.#seat.triggerSpent = true;

    switch (target.kind) {
      case "part":
        getaway.pickUp(target.part);
        this.#cues.sound("board");
        break;

      case "engine":
        getaway.start();
        this.#cues.engineStarted(getaway.funnel);
        break;

      case "board":
        getaway.board(feet, this.#ashore.filter(({ id, standing }) => id !== this.#turn.seat && standing.state !== "out").length);

        if (getaway.sailing) {
          this.#castOff();
        }
        else {
          this.#cues.boarded(feet, this.#who);
        }
        break;

      case "ashore":
        if (this.#stepOff()) {
          this.#cues.sound("board");
        }
        break;
    }
  }

  /**
   * Has the player get off the boat again, while it waits.
   *
   * @returns Whether they were on it
   */
  #stepOff(): boolean {
    const from = this.#getaway?.stepOff();

    if (from) {
      this.#player.pos.setTo(from.x, from.y);
      this.#seat.pack.settle(from);
    }

    return isDefined(from);
  }

  /**
   * The boat's off: whoever's on it got away, and whoever isn't is left behind.
   */
  #castOff(): void {
    const { funnel } = this.#getaway ?? {};

    if (funnel) {
      this.#each(() => this.#cues.castOff(funnel, isDefined(this.#aboard)));
    }
  }

  /**
   * Sends something big at the player as the boat's engine warms up: a boss, and not the one just fought
   * or the one coming next.
   */
  #sendBoss(): void {
    if (this.#run.cast.off.includes("bosses")) {
      return;
    }

    const plan = this.#plan(Math.max(this.#roundNumber, 1));
    const boss = bossBetween(this.#roundNumber, this.#run.cast);

    this.#horde.spawn(boss, this.#healthOf(boss, plan), plan.speedFactor);
    this.#cues.arrival();
  }

  /**
   * A reload began: its sound, and with Kickback, a blast that throws the zombies around back.
   *
   * @param gun The gun reloading
   */
  #onReload(gun: TGunId): void {
    this.#cues.reload(gun);

    if (this.#perks.owns("kickback")) {
      const { radius, damage, push } = perkEffect("kickback", this.#perks.rank("kickback"));

      this.#shockwave(this.#player.pos, radius, damage, push);
      this.#cues.kickback(this.#player.pos, radius);
    }
  }

  /**
   * A second wind spared a killing blow: it throws the zombies around back, to give room to run.
   */
  #onSpared(): void {
    const { radius, damage, push } = perkEffect("secondWind", this.#perks.rank("secondWind"));

    this.#shockwave(this.#player.pos, radius, damage, push);
    this.#cues.spared(this.#player.pos, radius);
  }

  /**
   * With Afterburner, a dash sets alight every zombie it passes, and leaves fire behind.
   */
  #scorch(): void {
    const { radius, burn } = perkEffect("afterburner", this.#perks.rank("afterburner"));

    this.#horde.igniteAround(this.#player.bodyCenter, radius, burn);
    this.#cues.scorch(this.#player.pos);
  }

  /**
   * Applies a power-up the player picked up.
   *
   * @param id The power-up
   */
  #onPowerUp(id: TPowerUpId): void {
    this.#cues.sound("powerUp");

    switch (id) {
      case "maxAmmo":
        this.#each(({ arsenal }) => arsenal.loadout = refillAll(arsenal.loadout));
        break;

      case "nuke":
        // Every zombie but a boss falls at once, scored but without bursting or dropping anything.
        for (const zombie of this.#horde.cull(found => !isBoss(found.kind))) {
          this.#scoreKill(zombie);
        }

        this.#each(() => this.#gain(SETTINGS.powerUps.nukePoints * this.#deadWorth));
        this.#cues.explode("nuke", this.#player.pos, SETTINGS.resolution.width / 2);
        break;

      default:
        this.#powerUps.grant(id);
    }
  }

  /**
   * Handles a bullet striking something solid that doesn't wear down. A barrel there bursts; anything
   * else throws sparks.
   *
   * @param position Where the bullet struck
   * @param direction The way it flew
   */
  #onBulletWall(position: TVec, direction: TVec): void {
    const barrel = this.#level.barrelAt(position);

    if (!isDefined(barrel)) {
      this.#cues.ricochet(position, direction);

      return;
    }

    this.#detonate(barrel);
  }

  /**
   * Lands a shot on the car that stopped it, if one did. A turret's strays do cars no harm, or it would blow up
   * those it stands by, and cold does them none either. Only bullets leave holes.
   *
   * @param prop What stopped it, by its map object
   * @param shot What it carried
   * @param damage How hard it hit
   * @param into Where it was stopped, on the ground, and the way it flew
   */
  #onStopped(prop: number, shot: TShot, damage: number, into: TBulletIn): void {
    if (!shot.sentry && shot.kind !== "frost") {
      this.#world.cars.strike(prop, damage, shot.kind === "bullet" ? into : null);
    }
  }

  /**
   * A car blew up: a blast bigger than a barrel's, and fire on the ground around the wreck, or only steam in the rain.
   *
   * @param car The car's map object
   * @param center The car's middle
   * @param blast Its blast
   */
  #onCarBlown(car: number, center: TVec, blast: TBlast): void {
    this.#explode(center, blast, "car");

    // No one who's still in it lives through it, but by what spares them any killing blow.
    for (const { seat, ...way } of this.#world.driving.wreck(car)) {
      this.#turn.as(seat, () => {
        this.#alight(way);
        this.#player.hurt(this.#player.health.max * 2);
        this.#seat.pack.perish(this.#player.pos);
      });
    }

    if (!this.#effects.pour(center, { kind: "fire", ...SETTINGS.cars.fire })) {
      this.#cues.doused(center);
    }
  }

  /**
   * Lists whoever's on foot around a point, for a car to run into: zombies, and teammates, whom it only throws aside.
   *
   * @param at The point
   * @param reach How far around it to look
   * @returns Them, some a little farther
   */
  #inTheWay(at: TVec, reach: number): TInTheWay[] {
    const { radius } = SETTINGS.player;
    const zombies = this.#horde.walkers(at, reach);

    if (!this.#crowded) {
      return zombies;
    }

    const mates = this.#crew.filter(({ player }) => !player.dead && !player.riding && distance(player.pos, at) <= reach + radius);

    return [...zombies, ...mates.map(({ player }) => ({ who: player, at: player.pos, radius, mass: 0 }))];
  }

  /**
   * Has whoever a car ran into take it: a zombie is hurt and thrown, a teammate only thrown aside.
   *
   * @param who Whoever it is
   * @param blow How it ran into them
   */
  #onRunOver(who: object, blow: TRunDown): void {
    const { harm, way, speed } = blow;
    const { runOver: { shove, aside }, crash: { worst } } = SETTINGS.cars;

    if (who instanceof Zombie) {
      this.#cues.ranOver(who.bodyCenter, Math.min(1, speed / worst));

      if (this.#horde.hit(who, harm * this.#walkerHealth, way, speed * shove)) {
        this.#count({ kind: "ranOver" });
      }
    }
    else if (who instanceof Player) {
      who.shove(way, speed * aside);
    }
  }

  /**
   * Bursts a barrel where it stands. That's for the device that runs the game to say, whoever hit it.
   *
   * @param barrel The barrel's index
   */
  #detonate(barrel: number): void {
    this.#turn.decide(() => {
      const center = this.#world.barrels.center(barrel);

      this.#world.barrels.burst(barrel);
      this.#burst(center, this.#level.barrelKind(barrel));
    });
  }

  /**
   * Bursts the barrels a melee swing catches in its reach and arc.
   *
   * @param melee The weapon
   * @param origin Where the swing starts
   * @param angle The way it swings, in radians
   */
  #swingAtBarrels(melee: TMeleeId, origin: TVec, angle: number): void {
    const { reach, arc } = MELEE[melee];
    const aim = wayOf(angle);

    for (const barrel of this.#level.barrelsWithin(origin, reach + BARREL_REACH)) {
      if (this.#touchy(barrel) && inSwing(origin, aim, this.#world.barrels.center(barrel), reach + BARREL_REACH, arc)) {
        this.#detonate(barrel);
      }
    }
  }

  /**
   * Whether a barrel still stands and bursts at a touch, as all do but hydrants, which wear down first.
   *
   * @param barrel The barrel's index
   * @returns Whether it does
   */
  #touchy(barrel: number): boolean {
    return this.#level.state.barrels.has(barrel) && BARRELS[this.#level.barrelKind(barrel)].fixed !== true;
  }

  /**
   * Bursts every standing barrel a blast reaches.
   *
   * @param center Where the blast is
   * @param radius How far it reaches
   */
  #setOffBarrels(center: TVec, radius: number): void {
    for (const barrel of this.#level.barrelsWithin(center, radius)) {
      // A barrel an earlier one in the chain already set off is gone by now.
      if (this.#touchy(barrel)) {
        this.#detonate(barrel);
      }
    }
  }

  /**
   * Lets out what's in a barrel: an explosive one and one of fuel blow up, and all but the explosive one
   * spill over the ground, where fuel burns, or only steams in the rain. A hydrant's burst hurts zombies
   * and throws them back too, but not the player.
   *
   * @param center Where it bursts
   * @param kind What's in it
   */
  #burst(center: TVec, kind: TBarrelId): void {
    const { blast, spill } = BARRELS[kind];

    if (blast) {
      this.#explode(center, blast);
    }

    if (!spill) {
      return;
    }

    if (kind === "hydrant") {
      const { radius, zombieDamage } = SETTINGS.hydrants;

      this.#blowBack(center, radius, zombieDamage, SETTINGS.knockback.blast);
    }

    if (this.#effects.pour(center, spill)) {
      this.#cues.spilled(kind, center, spill.radius);
    }
    else {
      this.#cues.doused(center);
    }
  }

  /**
   * Sets off a blast: it hurts whoever set it off, throws back and hurts every zombie in reach, less the
   * farther they stand, sets them burning or scatters bomblets if it does, and sets off the
   * barrels, grenades and sensor bombs it reaches.
   *
   * @param center Where it blows up
   * @param blast How far it reaches and how hard it hits
   * @param look How it looks: a barrel's fireball, a car's bigger one, or a small pop, such as an explosive tip's
   * @param hurts Whom it can hurt, if it's the dead's doing, or `null` for whoever set it off and their rivals
   */
  #explode(center: TVec, blast: TBlast, look: TExplosion = "barrel", hurts: TNullable<readonly Seat[]> = null): void {
    const { radius, damage, playerDamage, burn, sparesCars } = blast;

    this.#cues.explode(look, center, radius);
    this.#blastAround(center, radius, playerDamage, sparesCars ? 0 : damage * SETTINGS.cars.blastWear, hurts ?? [this.#seat]);
    // A small burst shoves less, so a fast gun's bursts don't fling the crowd about.
    this.#blowBack(center, radius, damage, SETTINGS.knockback.blast * (look === "pop" ? POP_PUSH : 1), hurts ? 0 : blastHarm(blast));

    if (burn) {
      this.#horde.igniteAround(center, radius, burn);

      if (!hurts) {
        this.#rivals?.igniteAround(center, radius);
      }
    }

    // What it sets off is no order of theirs anymore: bomblets, and explosives in reach, which go up with it.
    this.#turn.decide(() => {
      this.#cluster(center, blast);
      this.#setOffBarrels(center, radius);
      this.#explosives.setOff(center, radius);
    });
  }

  /**
   * Hits every zombie in reach of a blast, and counts those it killed.
   *
   * @param center Where it went off
   * @param radius How far it reaches
   * @param damage Its damage at its middle, in pistol hits
   * @param push How hard it shoves at its middle
   * @param harm What it does to a rival at its middle, in a match
   */
  #blowBack(center: TVec, radius: number, damage: number, push: number, harm?: number): void {
    const blown = this.#shockwave(center, radius, damage, push, harm);

    if (blown > 0) {
      this.#count({ kind: "blown", count: blown });
    }
  }

  /**
   * Something lobbed came down: an explosive blows up, a glob of acid splashes into a pool, and a
   * chunk of rubble crashes down.
   *
   * @param at Where
   * @param blast Its burst
   * @param kind What it was
   */
  #landed(at: TVec, blast: TBlast, kind: TChargeKind): void {
    if (kind !== "acid" && kind !== "rock") {
      // Some shells drag the crowd in first, and burst once it's gathered.
      if (blast.pull) {
        this.#vortexes.open(at, blast, blast.pull);
      }
      else {
        this.#explode(at, blast);
      }

      return;
    }

    this.#hurtAround(at, blast.radius, blast.playerDamage, this.#crew, kind === "rock");
    this.#batter(at, blast.radius, blast.playerDamage);

    if (kind === "acid") {
      this.#effects.spill(at);
    }

    this.#cues.splash(kind, at, blast.radius);
  }

  /**
   * A zombie spat or threw at the player: what it throws flies in an arc to each spot.
   *
   * @param zombie The zombie
   * @param targets Where each lands
   */
  #hurl(zombie: Zombie, targets: readonly TVec[]): void {
    const projectile = ZOMBIES[zombie.kind].projectile ?? "acid";
    const { blast, speed, peak } = PROJECTILES[projectile];
    const from = { x: zombie.pos.x, y: zombie.pos.y };

    for (const to of targets) {
      this.#explosives.lob(projectile, from, to, Math.max(0.25, distance(from, to) / speed), peak, blast);
    }

    this.#cues.hurl(zombie.kind, from, targets[Math.floor(targets.length / 2)] ?? from);
  }

  /**
   * A boss called zombies to it, or a gravecaller dug some up: they step out around it.
   *
   * @param zombie Who called
   * @param count How many
   */
  #summon(zombie: Zombie, count: number): void {
    const plan = this.#threatened(this.#roundNumber);
    const own = ZOMBIES[zombie.kind].calls ?? "walker";
    const called = staysAway(this.#choice.off, own) ? "walker" : own;
    // What a boss calls is a fight of its own; what a gravecaller digs up is worth next to nothing.
    const raised = !isBoss(zombie.kind);
    // The graves stay shut while the street already holds as many as the round allows; a boss calls past that, but not forever.
    const come = Math.min(count, Math.max(0, (raised ? plan.maxAlive : SUMMON_MOST) - this.#horde.count));

    for (let index = 0; index < come; index++) {
      const angle = (index / count) * Math.PI * 2 + this.#random();
      const at = this.#horde.beside(zombie, offset(zombie.pos, angle, SUMMON_REACH), called);

      this.#horde.spawnAt(called, this.#healthOf(called, plan), plan.speedFactor, at, raised);
      this.#cues.raised(at, called);
    }

    if (!raised && come > 0) {
      this.#cues.bellow(zombie);
    }
  }

  /**
   * Scatters a cluster shell's bomblets around its burst, each lobbed a short way to go off as a
   * smaller burst of its own.
   *
   * @param center Where the shell burst
   * @param blast Its burst
   */
  #cluster(center: TVec, blast: TBlast): void {
    const { cluster = 0, radius, damage, playerDamage, burn } = blast;
    const bomblet: TBlast = { radius: radius * BOMBLET.share, damage: damage * BOMBLET.share, playerDamage: playerDamage * BOMBLET.share, ...(burn && { burn }) };

    for (let index = 0; index < cluster; index++) {
      const angle = (index / cluster) * Math.PI * 2 + this.#random() * 0.6;
      const reach = BOMBLET.reach * (1 + this.#random());
      const to = offset(center, angle, reach);

      this.#explosives.lob("shell", center, to, BOMBLET.seconds * (1 + this.#random() * 0.4), BOMBLET.peak, bomblet);
    }
  }

  /**
   * Hits every zombie in reach of a blast, harder and farther back the nearer it stands.
   *
   * @param center Where it went off
   * @param radius How far it reaches
   * @param damage Its damage at its middle, in pistol hits
   * @param push How hard it shoves at its middle
   * @param harm What it does to a rival at its middle, in a match
   * @returns How many it killed
   */
  #shockwave(center: TVec, radius: number, damage: number, push: number, harm = waveHarm(damage)): number {
    let kills = 0;

    for (const zombie of this.#horde.bodiesWithin(center, radius)) {
      const away = sub(zombie.pos, center);
      const reach = distance(zombie.pos, center);

      kills += this.#horde.hit(zombie, blastDamage(reach, radius, damage), length(away) > 0 ? normalize(away) : null, blastDamage(reach, radius, push)) ? 1 : 0;
    }

    for (const rival of this.#rivals?.bodiesWithin(center, radius) ?? []) {
      const away = sub(rival.pos, center);
      const reach = length(away);
      const shove = blastDamage(reach, radius, push) * RIVAL_HARM.shove.wave;

      kills += this.#rivals?.hit(rival, blastDamage(reach, radius, harm), { means: "blast", travel: reach > 0 ? normalize(away) : null, shove }) === true ? 1 : 0;
    }

    return kills;
  }

  /**
   * Zombies fell to a melee weapon: it heals with the perk or the ability for it, and counts toward
   * the round's goal.
   *
   * @param kills How many at once
   */
  #felled(kills: number): void {
    const heal = (this.#perks.meleeHeal + this.#ability.meleeHeal) * kills;

    this.#count({ kind: "felled", count: kills });

    if (heal > 0) {
      this.#heal(heal);
    }
  }

  /**
   * A chainsaw's teeth cut in front of the player: into barrels, and, biting no zombie, into the
   * props in the way.
   *
   * @param tip Where its teeth are
   * @param angle The way it points, in radians
   * @param bit Whether they bit a zombie
   */
  #onSawed(tip: TVec, angle: number, bit: boolean): void {
    this.#cues.sawed(tip, angle, bit);
    this.#swingAtThings(this.#arsenal.loadout.melee, this.#player.bodyCenter, angle, bit);
  }

  /**
   * Swings a melee weapon at what stands around: barrels, hydrants and props.
   *
   * @param melee The weapon
   * @param origin Where it swings from
   * @param angle The way it swings, in radians
   * @param caught Whether it caught a zombie
   */
  #swingAtThings(melee: TMeleeId, origin: TVec, angle: number, caught: boolean): void {
    const { reach, arc, damage } = MELEE[melee];

    this.#swingAtBarrels(melee, origin, angle);
    this.#world.carrying.swingAt(origin, wayOf(angle), reach, arc, damage, caught);

    if (!caught) {
      this.#world.cars.swingAt(this.#player.pos, wayOf(angle), reach, arc, damage);
    }
  }

  /**
   * Lets the survivor's ability go, if it's charged.
   */
  #useAbility(): void {
    if (this.#ability.use()) {
      this.#count({ kind: "ability" });
    }
    else {
      this.#cues.sound("denied");
    }
  }

  /**
   * Arms every player for a fresh run: as the survivor they picked, with their benefits and what they
   * start with, and in dev mode whatever it adds. The dice start over too, so a seed's rounds go the same
   * way however the run was started.
   */
  #arm(): void {
    this.#dice = seededRandom(mixSeed(this.#seed.value, DICE_SALT));
    this.#building.reset();
    this.#guide.reset();
    this.#vortexes.reset();
    this.#run.cast = castRun(this.#random, this.#choice.off);
    this.#horde.off = this.#choice.off;
    this.#each(() => this.#outfit());

    // A match has no rounds of zombies to learn on, nor ones that differ, nor anything to call out but itself.
    if (!this.#versus) {
      this.#stint.wanted = leftToBuy(this.#progress).filter(item => !covers(this.#progress, item));
      this.#stint.asked = this.#stint.wanted.filter(({ deed }) => deedShare(this.#progress.done, deed) < 1);
      this.#stint.learning = this.#guide.basics;

      // Nor is a race run in rounds.
      if (!this.#race) {
        if (this.#guide.teaches("move")) {
          this.#run.rounds = { ...this.#run.rounds, timer: this.#run.rounds.timer + LEARNING_SECONDS };
        }

        this.#castRound(this.#run.rounds.round + 1);
      }
    }

    this.#each(({ profile }) => {
      const defense = this.#broughtAlong(profile);

      this.#joined();

      // What they brought along stands a step away as the run starts, for them to move.
      if (defense && !this.#turn.follows) {
        this.#deploy(defense);
      }
    });

    this.#dev?.mode.begin();
  }

  /**
   * The defense a player's survivor brings along, which no match has, nor a run without any.
   *
   * @param profile What the player brings
   * @returns The defense, or `null` with none
   */
  #broughtAlong(profile: TProfile): TNullable<TDefenseId> {
    return this.#versus || this.#choice.off.includes("defenses") ? null : SURVIVORS[profile.survivor].start.defense ?? null;
  }

  /**
   * Gives the player what they start a run with: their survivor's own, and what the boons they unlocked add.
   */
  #outfit(): void {
    const { profile: { survivor: id, boons, rank }, goals } = this.#seat;
    const survivor = SURVIVORS[id];
    const { gun, melee, grenades, points }: typeof survivor.start = this.#even ? {} : survivor.start;
    let loadout = this.#arsenal.loadout;

    // The boons milestones unlocked: a little more health and speed, quicker reloads, and more to start with.
    const health = this.#temper(survivor.health * (boons.has("hardened") ? BOON_EFFECTS.health : 1));
    const speed = survivor.speed * (boons.has("seaLegs") ? BOON_EFFECTS.speed : 1);

    this.#player.become(this.#even ? { health: 1, speed: 1 } : { ...survivor, health, speed }, survivorBody(survivor.id));
    const base = this.#base;

    this.#arsenal.reloadSpeed = base.reload;
    this.#arsenal.meleeBoost = base.melee;
    this.#arsenal.crit = base.crit;
    // Whoever had their seat before may have had perks for theirs.
    this.#defenses.tune({ ...PLAIN_TUNING, lasting: survivor.building ?? 1 });
    this.#building.equip(this.#makes, survivor.building ?? 1);
    this.#perks.reset();
    goals.reset();
    this.#ability.arm(survivor.id, rank, boons.has("chargedUp") ? BOON_EFFECTS.charge : 0);
    loadout = isDefined(gun) ? takeGun(loadout, gun) : loadout;
    loadout = isDefined(melee) ? { ...loadout, melee } : loadout;
    loadout = isDefined(grenades) ? stockExplosive(loadout, "grenade", grenades) : loadout;

    if (boons.has("fieldKit")) {
      loadout = stockExplosive(stockExplosive(loadout, "grenade", BOON_EFFECTS.explosives.grenade), "mine", BOON_EFFECTS.explosives.mine);
    }

    this.#arsenal.loadout = loadout;

    const start = (this.#versus ? MATCH_POINTS.start : 0) + (points ?? 0) + (boons.has("deepPockets") ? BOON_EFFECTS.points : 0) + (boons.has("wellSupplied") ? BOON_EFFECTS.supplies : 0);

    if (start > 0) {
      this.#gain(start);
    }

    this.#stint.given = this.#stint.score.earned;

    if (this.#versus) {
      this.#player.regenerate(MATCH_REGEN);
    }
  }

  /**
   * Whether everyone's the same but for their ability, as in a match on equal footing.
   *
   * @returns Whether they are
   */
  get #even(): boolean {
    return this.#versus !== null && this.#choice.match.even;
  }

  /**
   * Whether the run counts for more than the points it earns: toward records, milestones, the day's tasks and what the
   * armory asks for. A match doesn't, nor does a run that's easier for what was left out of it.
   *
   * @returns Whether it does
   */
  get #counts(): boolean {
    return !this.#versus && !isEased(this.#choice.off);
  }

  /**
   * Holds back how much stronger something makes a player in a match, against others who may not have it.
   *
   * @param factor What it multiplies
   * @returns What it multiplies there, or, in a run, the same
   */
  #temper(factor: number): number {
    return this.#versus ? temper(factor) : factor;
  }

  /**
   * What the player can build walls of: what they unlocked, or in dev mode everything if it asks.
   *
   * @returns The makes
   */
  get #makes(): ReadonlySet<TWallTier> {
    return new Set(WALL_TIERS.filter(tier => DEV.options.build || inStock(this.#seat.profile.stock, "wall", tier)));
  }

  /**
   * Throws a grenade toward the point aimed at, if one's left: it arcs there, lands and goes off
   * a moment later.
   *
   * @param input The frame's input, for the point aimed at
   */
  #throwGrenade(input: TFrameInput): void {
    const spent = spendExplosive(this.#arsenal.loadout, "grenade");

    if (!spent) {
      this.#refuse();

      return;
    }

    const from = this.#player.bodyCenter;
    const { range, speed, peak } = GRENADE_THROW;
    const flight = shellFlight(from, this.#stint.aim, input.target, range, speed);

    this.#arsenal.loadout = spent;
    this.#explosives.lob("grenade", from, flight.to, flight.seconds, peak, EXPLOSIVES.grenade.blast, this.#player.pos, this.#player.rides);
    this.#cues.toss(from);
    this.#count({ kind: "explosive", explosive: "grenade" });
  }

  /**
   * Plants a sensor bomb at the player's feet, or on the street under the car they ride on, if one's left.
   */
  #plantMine(): void {
    const spent = spendExplosive(this.#arsenal.loadout, "mine");

    if (!spent) {
      this.#refuse();

      return;
    }

    const { x, y } = this.#player.footing ?? this.#player.pos;

    this.#arsenal.loadout = spent;
    this.#explosives.plant({ x, y }, EXPLOSIVES.mine.blast);
    this.#count({ kind: "explosive", explosive: "mine" });
  }

  /**
   * How much of the usual the dead pay, as they come by the dozen in a race.
   *
   * @returns The share of it
   */
  get #deadWorth(): number {
    return this.#race ? RACE_POINTS.dead : 1;
  }

  /**
   * How many times their points the dead pay, twice while double points runs.
   *
   * @returns How many times
   */
  get #pointsFactor(): number {
    return (this.#powerUps.buffs.doublePoints > 0 ? 2 : 1) * this.#deadWorth;
  }

  /**
   * What the survivor reloads, swings and lands critical hits at before perks: their own, and the
   * boons unlocked.
   *
   * @returns Each, as what the arsenal takes
   */
  get #base(): { readonly reload: number; readonly melee: number; readonly crit: TCrit } {
    const { boons, survivor } = this.#seat.profile;
    const { reload, melee, crit = 0 } = this.#even ? { reload: 1, melee: 1 } : SURVIVORS[survivor];

    return {
      reload: reload * (boons.has("steadyHands") ? BOON_EFFECTS.reload : 1),
      melee: melee * (boons.has("sharpEdge") ? BOON_EFFECTS.melee : 1),
      crit: addCrit(SETTINGS.crit, { chance: crit + (boons.has("keenEye") ? BOON_EFFECTS.crit : 0), times: 0 }),
    };
  }

  /**
   * The modifier the round being fought comes with, or during a break the next round's.
   *
   * @returns The modifier, or `null`
   */
  get #modifier(): TNullable<TModifierSpec> {
    return isDefined(this.#run.modifier) ? MODIFIERS[this.#run.modifier] : null;
  }

  /**
   * In a dark round, whose light zombies are seen by on this screen, and how far from it they start fading
   * from sight and are gone by, in world units: the screen's darkness, measured from the player.
   *
   * @returns Where from and the distances, or `null` when the town is lit
   */
  get #sight(): Horde["sight"] {
    const dark = this.#fighting && !this.#endless && (this.#modifier?.dark ?? 0) > 0;
    const { player, arsenal } = this.#own;
    const reach = shortSide(this.camera.viewport) * partsBoost(arsenal.gun, "sight");
    const { sight, dark: deepest } = SETTINGS.post.light;

    // A shot's flash shows for a moment what the dark hides.
    const flash = 1 + GLARE_SIGHT * this.#feedback.glare;

    return dark ? { eyes: player.bodyCenter, from: sight * reach * flash, to: deepest * reach * flash } : null;
  }

  /**
   * Gets a round's plan, as hard as the run's threat makes it.
   *
   * @param round The round
   * @returns The plan
   */
  #threatened(round: number): TRoundPlan {
    return crewPlan(threatenedPlan(roundPlan(round, this.#run.cast), this.#threat), this.#crew.length);
  }

  /**
   * The tier of threat the run is played at. A daily run is the same for everyone, so it has none.
   *
   * @returns The tier, 0 for none
   */
  get #threat(): number {
    return this.#daily || this.#versus ? 0 : this.#choice.threat;
  }

  /**
   * Gets a round's plan, changed by the run's threat and the round's modifier.
   *
   * @param round The round
   * @returns The plan
   */
  #plan(round: number): TRoundPlan {
    return modifiedPlan(this.#threatened(round), this.#modifier);
  }

  /**
   * Rolls the modifier the next round comes with. One that sends only kinds of its own puts off
   * whichever new kind would have come.
   *
   * @param round The round
   */
  #castRound(round: number): void {
    this.#run.modifier = this.#rollModifier(round);

    const fresh = newcomer(round, this.#run.cast);

    if (fresh && this.#modifier?.kinds?.includes(fresh.kind) === false) {
      this.#run.cast = putOff(round, this.#run.cast);
    }
  }

  /**
   * Rolls the modifier a round comes with, from those the player has unlocked; in dev mode, every regular
   * round can come with the one asked for.
   *
   * @param round The round, after the one the run's modifier is for
   * @returns The modifier, or `null`
   */
  #rollModifier(round: number): TNullable<TModifierId> {
    if (isDefined(DEV.options.modifier)) {
      return specialRound(round, this.#run.cast) === null ? DEV.options.modifier : null;
    }

    const open = availableModifiers(unlockedModifiers(this.#progress));

    return rollModifier(round, fairModifiers(open, round, this.#run.cast), this.#run.modifier, this.#random, this.#run.cast);
  }

  /**
   * Counts something that happened into the run's stats, and toward the round's goal.
   *
   * @param event What happened
   */
  #count(event: TRunEvent): void {
    // Another device counts it all, and tells.
    if (this.#turn.follows) {
      return;
    }

    this.#stint.stats = countEvent(this.#stint.stats, event);
    this.#seat.goals.count(event);
  }

  /**
   * Lets time go by in the run, and counts every second of it for those on their feet.
   *
   * @param own The seconds that went by for the players
   * @returns Whether another second of the run began
   */
  #passTime(own: number): boolean {
    const before = Math.floor(this.#run.seconds);

    // A race is timed from when they're off.
    this.#run.seconds += this.#race?.state.phase === "ready" ? 0 : own;

    const seconds = Math.floor(this.#run.seconds) - before;

    if (seconds > 0) {
      this.#each(({ player }) => {
        if (!player.dead) {
          this.#count({ kind: "time", seconds });
        }
      });
    }

    return seconds > 0;
  }

  /**
   * Spends points, counting them into the run's stats.
   *
   * @param points The points
   */
  #spend(points: number): void {
    this.#stint.score = spend(this.#stint.score, points);
    this.#count({ kind: "spend", points });
  }

  /**
   * Checks whether the run has reached milestones the player hadn't before: each is kept at once,
   * so it's never lost, and called out with what it unlocks.
   */
  #checkMilestones(): void {
    const reached = this.#counts ? newMilestones(this.#progress, this.#stint.stats) : [];

    if (reached.length === 0) {
      return;
    }

    this.#keep(reach(this.#progress, reached));
    this.#stint.reached.push(...reached);

    for (const id of reached) {
      const milestone = MILESTONES.find(found => found.id === id);

      if (milestone) {
        this.#feedback.unlocked(unlockName(milestone.unlock), milestone.goal);
      }
    }
  }

  /**
   * Checks whether the run has done one of the day's tasks: it's paid at once, and called out.
   */
  #checkTasks(): void {
    const { stats } = this.#stint;

    if (stats === this.#stint.checked || !this.#counts) {
      return;
    }

    this.#stint.checked = stats;

    if (dayOf(Date.now()) !== this.#stint.day) {
      this.#bank();
    }

    const { progress, finished } = countRun(this.#progress, this.#stint.day, this.#stint.counted, stats);

    // Short of finishing one, it's all counted as the run is banked.
    if (finished.length > 0) {
      this.#keep(progress);
      this.#stint.counted = stats;
      this.#stint.tasks.push(...finished);

      for (const { goal, target } of finished) {
        this.#feedback.taskDone(goal(target), TASK_PAY.each);
      }
    }
  }

  /**
   * Calls out, once a run, the first thing in the armory the run brings in reach: by what it earned, or by what
   * it got done.
   */
  #checkReach(): void {
    const { wanted, banked, counted, stats } = this.#stint;

    if (wanted.length === 0) {
      return;
    }

    const { worth, rate } = owed(this.#progress, this.#earnings, banked);
    const progress = { ...this.#progress, bank: this.#progress.bank + worth * rate, done: this.#counts ? countDeeds(this.#progress.done, counted, stats) : this.#progress.done };
    const near = wanted.find(item => covers(progress, item));

    if (near) {
      this.#stint.wanted = [];
      this.#feedback.inReach(near.name);
    }
  }

  /**
   * Keeps the player's progress, on this device and on the menu.
   *
   * @param progress The progress
   */
  #keep(progress: TProgress): void {
    this.#progress = progress;
    this.#menu.progress = progress;
    saveProgress(progress);
  }

  /**
   * The run as it stands, to bank.
   *
   * @returns It
   */
  get #earnings(): TEarnings {
    const { score, given } = this.#stint;

    return { earned: this.#versus?.pay(score.kills) ?? score.earned - given, survivor: this.#choice.survivor, day: this.#daily, threat: this.#threat, brought: this.#own.profile.stock.fresh };
  }

  /**
   * Keeps what the run came to so far, as the player may be leaving in the middle of it: what it earned, and
   * how far it got since, if they fell and it was put on the leaderboard then.
   */
  #leave(): void {
    this.#bank();

    if (isDefined(this.#stint.recordedAt)) {
      this.#record();
    }
  }

  /**
   * Banks what the run earned and hasn't banked yet, and counts what it did. What it earned and did before
   * midnight goes to the day before.
   *
   * @returns All it banked, or `null` with nothing
   */
  #bank(): TNullable<TTally> {
    if (this.#outside) {
      return null;
    }

    const day = dayOf(Date.now());

    this.#settle(this.#stint.day);

    if (day !== this.#stint.day) {
      this.#stint.day = day;
      this.#settle(day);
    }

    return this.#stint.banked;
  }

  /**
   * Banks what the run earned and hasn't banked yet, which makes a day one played, and counts what it did
   * toward that day's tasks.
   *
   * @param day The day
   */
  #settle(day: string): void {
    const { stats } = this.#stint;
    let kept = this.#progress;

    if (owed(kept, this.#earnings, this.#stint.banked).worth > 0) {
      const { progress, ...tally } = bankRun(kept, this.#earnings, this.#stint.banked);
      const played = playDay(progress, day);

      this.#stint.banked = tally;
      this.#stint.streak = played.streak ?? this.#stint.streak;
      kept = played.progress;
    }

    if (stats !== this.#stint.counted && this.#counts) {
      const { progress, finished } = countRun(kept, day, this.#stint.counted, stats);

      kept = progress;
      this.#stint.counted = stats;
      this.#stint.tasks.push(...finished);
    }

    if (kept !== this.#progress) {
      this.#keep(kept);
    }
  }

  /**
   * Unlocks something from the armory with banked points.
   *
   * @param item What to unlock
   */
  #unlock(item: TArmoryItem): void {
    const bought = buyItem(this.#progress, item);

    if (!bought) {
      this.#feedback.sound("denied");

      return;
    }

    this.#keep(bought);
    this.#menu.unlocked(item);
    // Those in the room with them hear of it, as their town then holds it.
    this.#together.play();
    this.#feedback.sound("upgrade");
  }

  /**
   * Names what a town is stocked with, to tell whether it still matches what the player unlocked.
   *
   * @returns The name
   */
  get #stockKey(): string {
    const stock = `${this.#progress.bought.length}|${this.#progress.fresh.join()}`;

    // Only a run out by boat needs the harbor, and only a race the cars lined up for it.
    return this.#choice.mode === "escape" ? `${stock}|harbor` : this.#racer ? `${stock}|race|${this.#racer}` : stock;
  }

  /**
   * Opens the bench's picker for the gun in hand, leaving out mods still locked, with the cards it
   * dealt before if they were turned down.
   *
   * @param engine The engine object
   * @param price What it cost, which canceling gives back, or `null` for a gift
   */
  #openPicker(engine: Engine, price: TNullable<number>): void {
    const seen = this.#stint.dealt.get(this.#handKey);
    const { choices, rerolls } = seen ?? { choices: this.#arsenal.rollBench(this.#world.perks.owned, this.#seat.profile.stock), rerolls: 0 };

    // Only a fresh hand is looked at in safety, so putting one back and taking it up again never keeps anyone safe.
    if (this.#live && !seen) {
      this.#player.shield(SETTINGS.crew.cards.looking);
    }

    this.#lay(engine, { choices, rerolls, pickPrice: price });
  }

  /**
   * Lays a new hand of cards before the player.
   *
   * @param engine The engine object
   * @param hand The cards, how many times they were rolled again, and what turning them down gives back, if it can be done
   */
  #lay(engine: Engine, hand: Pick<TStint, "choices" | "pickPrice" | "rerolls">): void {
    Object.assign(this.#stint, hand, { hand: this.#stint.hand + 1, highlighted: 0 });
    this.#show(engine, "picking");
  }

  /**
   * A car as a repair station sees it.
   *
   * @param ride The car
   * @returns It, or `null` when it's gone
   */
  #garageCar(ride: TRide): TNullable<TGarageCar> {
    const { id, kit, motion: { fuel } } = ride;
    const car = this.#world.cars.find(id);

    return car && { id, health: car.health, most: car.most, fuel, kit };
  }

  /**
   * The car the player is at the wheel of, as a repair station sees it, once they've pulled up in the bay of one.
   *
   * @returns It, or `null` anywhere else, or when they've yet to unlock repair stations
   */
  get #bayed(): TNullable<TGarageCar> {
    const { driving, stations } = this.#world;
    const riding = driving.riding();

    if (!riding?.drives || !inStock(this.#seat.profile.stock, "station", "garage")) {
      return null;
    }

    const { ride, ride: { motion } } = riding;

    return length(motion.velocity) <= SETTINGS.stations.bay.speed && stations.inBay(motion, vehicleOf(ride).build.size) ? this.#garageCar(ride) : null;
  }

  /**
   * What the repair station can do for the car the player is in, of the cards they were dealt.
   *
   * @returns The cards, none while they pick something else, or nothing
   */
  get #services(): readonly TGaragePick[] {
    return this.#stint.choices.filter(isGaragePick);
  }

  /**
   * Deals what a repair station can do for the car the player has pulled up in the bay of one.
   */
  #openGarage(): void {
    const car = this.#bayed;

    if (!car) {
      return;
    }

    const choices = garagePicks(car);

    if (choices.length === 0) {
      this.#refuse();

      return;
    }

    this.#cues.sound("menuConfirm");
    this.#lay(this.engine, { choices, rerolls: 0, pickPrice: 0 });
  }

  /**
   * Puts away the player's cards.
   *
   * @param engine The engine object
   * @param taken The card taken, or `null` for none
   */
  #fold(engine: Engine, taken: TNullable<number>): void {
    this.#stint.choices = [];

    if (this.#turn.mine) {
      this.#hud.closePicker(taken);
    }

    this.#show(engine, "playing");
  }

  /**
   * Has the repair station do what the player picked for their car, and takes its price.
   *
   * @param engine The engine object
   * @param pick What they picked, or `null` to leave it
   * @param picked Its place among the cards
   */
  #serve(engine: Engine, pick: TNullable<TGaragePick>, picked: TNullable<number>): void {
    const { cars, driving } = this.#world;
    const car = this.#bayed;
    const at = car && cars.find(car.id)?.pose.at;
    // What's done to the car makes the next time dearer, not this one.
    const price = pick && car ? garagePrice(pick.kind, car) : 0;

    if (!pick || !car || !at || !driving.service(car.id, pick)) {
      this.#fold(engine, null);
      this.#cues.sound("menuConfirm");

      return;
    }

    this.#fold(engine, picked);
    this.#spend(price);
    this.#paid();
    this.#cues.worked(at, pick.kind);
  }

  /**
   * Turns the player's own screen to something else, unless they're in the menu, which it waits behind.
   * Whoever else's turn it is has a screen of their own.
   *
   * @param engine The engine object
   * @param phase What to
   */
  #show(engine: Engine, phase: TPhase): void {
    if (this.#turn.mine && this.#phase !== "paused") {
      this.#setPhase(engine, phase);
    }
  }

  /**
   * Turns to the player's cards as they're dealt on the device that runs the game, and back once they're gone. Either
   * way it has answered what the player did about the ones before.
   */
  #deal(): void {
    const dealt = this.#stint.choices.length > 0;

    this.#card = null;

    if (this.#turn.mine && this.#phase === (dealt ? "playing" : "picking")) {
      this.#setPhase(this.engine, dealt ? "picking" : "playing");
    }
  }

  /**
   * Does what someone on another device decided about the cards they were dealt, which it says until it's answered.
   *
   * @param card What they decided, about which hand
   * @param card.hand The hand
   * @param card.move What they decided
   */
  #play({ hand, move }: TCardPlay): void {
    if (this.#stint.choices.length === 0 || hand !== this.#stint.hand) {
      return;
    }

    if (move === "again") {
      this.#reroll();
    }
    else {
      this.#pickUpgrade(this.engine, move === "back" ? null : move, 0, move === "back");
    }

    // Whatever came of it is the answer, even when it's more than they have by now.
    this.#stint.hand += 1;
  }

  /**
   * Has the device that runs the game hear what the player decides about the cards they have.
   *
   * @param move What they decided
   */
  #decide(move: TCardMove): void {
    const { hand, choices } = this.#stint;

    this.#card = { hand, move, choices };
  }

  /**
   * Names the hand of cards the bench deals the gun in hand: one for all it has taken so far, and
   * another once it can evolve.
   *
   * @returns The name
   */
  get #handKey(): string {
    const { gun } = this.#arsenal;

    return [gun.id, ...gun.upgrades, ...gun.mods, canEvolve(gun, this.#world.perks.owned)].join("|");
  }

  /**
   * What rolling the bench's cards again costs now.
   *
   * @returns The points
   */
  get #rerollPrice(): number {
    return rerollPrice(levelOf(this.#arsenal.gun), this.#stint.rerolls);
  }

  /**
   * What the bench can do for the gun in hand, of the cards the player was dealt.
   *
   * @returns The cards, none while they pick something else, or nothing
   */
  get #benched(): readonly TBenchPick[] {
    return this.#stint.choices.filter(card => !isGaragePick(card));
  }

  /**
   * Whether rolling the bench's cards again could bring anything else.
   *
   * @returns Whether it could
   */
  get #canReroll(): boolean {
    return this.#services.length === 0 && canReroll(this.#arsenal.gun, this.#benched, this.#seat.profile.stock);
  }

  /**
   * Rolls the bench's cards again, for a price, so at least one of them changes.
   */
  #reroll(): void {
    const price = this.#rerollPrice;

    if (!this.#canReroll) {
      return;
    }

    if (this.#stint.score.score < price) {
      this.#refuse();

      return;
    }

    if (this.#turn.follows) {
      this.#decide("again");

      return;
    }

    this.#spend(price);
    this.#stint.rerolls += 1;
    this.#stint.choices = this.#arsenal.rollBench(this.#world.perks.owned, this.#seat.profile.stock, this.#benched);
    this.#stint.highlighted = 0;
    this.#cues.sound("buy");
  }

  /**
   * Keeps the run among the mode's best, if it makes the board. It's ranked by everything earned, not what
   * was left unspent.
   *
   * @returns Where it placed, from 1, or `null` if it didn't, or doesn't count
   */
  #record(): TNullable<number> {
    if (this.#outside || !this.#counts) {
      return null;
    }

    const { survivor, mode } = this.#choice;
    const { score: { earned, kills }, lent } = this.#stint;
    const { crew } = this.#run;
    const at = this.#stint.recordedAt ?? Date.now();

    this.#stint.recordedAt = at;

    const added = addRecord(this.#progress, { ...this.#reach, score: earned - lent, kills, survivor, mode, seed: this.#seed.text, threat: this.#threat, crew, at });

    this.#keep(added.progress);

    return added.place;
  }

  /**
   * Heals the player, counting what it gave back into the run's stats.
   *
   * @param amount How much
   */
  #heal(amount: number): void {
    this.#count({ kind: "heal", amount: this.#player.heal(amount) });
  }

  /**
   * Finds the middle of some tiles, such as a window's or a door's.
   *
   * @param tiles The tiles
   * @returns Their middle, in the world
   */
  #middle(tiles: readonly TTile[]): TVec {
    const centers = tiles.map(tile => tileCenter(this.#level.data.grid, tile));

    return {
      x: centers.reduce((sum, center) => sum + center.x, 0) / Math.max(1, centers.length),
      y: centers.reduce((sum, center) => sum + center.y, 0) / Math.max(1, centers.length),
    };
  }

  /**
   * Offers a perk only where it does something: a rank of Pack Leader that brings no one new does nothing for those that fell.
   *
   * @param machine The perk machine in reach
   * @returns What it offers
   */
  #worthwhile(machine: TPerkInReach): TOffer {
    const { perk, offer } = machine;
    const { pack } = this.#seat;
    const wasted = perk === PACK_PERK && !isDefined(offer.blocked) && pack.wiped && perkEffect(PACK_PERK, this.#perks.rank(perk) + 1).pugs <= this.#perks.pack.pugs;

    return wasted ? { ...offer, blocked: "fallen" } : offer;
  }

  /**
   * Checks whether a zombie is climbing through a window's gap.
   *
   * @param window The window
   * @returns Whether one is in it
   */
  #occupied(window: TWindow): boolean {
    return this.#horde.zombies.some(zombie => inWindow(this.#level.data.grid, window, zombie.pos, SETTINGS.zombie.radius));
  }

  /**
   * Something was bought: the till rings and the prompt pops gold.
   */
  #paid(): void {
    this.#cues.sound("buy");
    this.#react("success");
  }

  /**
   * Something couldn't be used: a buzz, and the prompt shakes red.
   */
  #refuse(): void {
    this.#cues.sound("denied");
    this.#react("fail");
  }

  /**
   * Shows on the player's own screen that what they used worked, or didn't.
   *
   * @param reaction Which
   */
  #react(reaction: "success" | "fail"): void {
    if (this.#turn.mine) {
      this.#hud.react(reaction);
    }
    else {
      this.#pass("reacted", [reaction]);
    }
  }

  /**
   * Uses a station: buys or refills a weapon, pays the bench and opens the upgrade picker, or opens a
   * supply chest.
   *
   * @param engine The engine object
   * @param placed The station
   */
  #use(engine: Engine, placed: TPlacedStation): void {
    const had = this.#arsenal.loadout.explosives;
    const used = useStation(placed.station, this.#arsenal.loadout, this.#stint.score, this.#seat.profile.stock);

    if (!isDefined(used)) {
      this.#refuse();

      return;
    }

    this.#arsenal.loadout = used.loadout;

    // A chest costs nothing, so no till rings: it throws out what it holds, before it.
    if (placed.station.kind === "chest") {
      const gained = EXPLOSIVE_KINDS.filter(kind => used.loadout.explosives[kind] > had[kind]);
      const before = { x: placed.stand.x, y: placed.stand.y + SETTINGS.tileSize * 0.8 };

      this.#world.stations.empty(placed);
      this.#pickups.drop(rollSupplies(this.#roundNumber, this.#random), before);
      this.#cues.supplies(before, gained);

      return;
    }

    this.#paid();

    if (used.pick) {
      // It isn't counted as spent before a card is picked, as it can still be given back.
      this.#stint.score = spend(this.#stint.score, used.price);
      this.#openPicker(engine, used.price);
    }
    else {
      this.#spend(used.price);
    }

    // A defense bought comes into the player's hands, to set down where they like.
    if (isDefined(used.deploy)) {
      this.#defenses.hold(used.deploy);
    }
  }

  /**
   * Whether the player's hands are full: a prop lifted, a defense to set down, or a part of the boat's.
   *
   * @returns Whether they are
   */
  get #handsFull(): boolean {
    return this.#world.carrying.carrying || isDefined(this.#defenses.held) || isDefined(this.#getaway?.held);
  }

  /**
   * The boat out of town, with the player on it.
   *
   * @returns The boat, or `null` while they're ashore
   */
  get #aboard(): TNullable<Getaway> {
    return this.#getaway?.carries() ? this.#getaway : null;
  }

  /**
   * Whether the player can do whatever takes both hands and their feet on the ground: they're alive,
   * hold nothing up, and nothing carries them.
   *
   * @returns Whether they can
   */
  get #free(): boolean {
    return !this.#player.dead && !this.#handsFull && !this.#carried;
  }

  /**
   * Whether something carries the player along: the boat, or a car.
   *
   * @returns Whether it does
   */
  get #carried(): boolean {
    return isDefined(this.#aboard) || isDefined(this.#world.driving.riding());
  }

  /**
   * What starting the next round now would do: only during a break, and never at a last stand or once
   * away on the boat.
   *
   * @returns The rounds after it and the seconds skipped, or `null` when it can't be
   */
  get #skippable(): ReturnType<typeof startEarly> {
    return this.#versus || this.#race || this.#endless || this.#sailing || this.#getaway?.lastStand ? null : startEarly(this.#run.rounds);
  }

  /**
   * How hard a defense set down now hits: as much harder as the round's zombies are tougher.
   *
   * @returns What its damage is multiplied by
   */
  get #defenseStrength(): number {
    return roundPlan(this.#roundNumber).zombieHealth / roundPlan(1).zombieHealth;
  }

  /**
   * Sets down what the player holds, in the nearest clear spot ahead of them; a part of the boat's goes
   * onto it when they're by it.
   *
   * @param feet Where the player stands
   * @returns Whether there was room
   */
  #setDown(feet: TVec): boolean {
    const put = this.#getaway?.put(feet);

    if (put?.did === "down") {
      this.#cues.clink(put.at);
    }
    else if (put && this.#getaway) {
      this.#cues.fitted(put.at, put.part, PART_IDS.length - this.#getaway.state.fitted.length);
    }

    if (put) {
      return true;
    }

    if (!isDefined(this.#defenses.held)) {
      return this.#world.carrying.setDown(feet, this.#stint.aim, this.#world.fixtures);
    }

    const at = this.#defenses.place(this.#defenseStrength);

    if (isDefined(at)) {
      this.#cues.clink(at);
    }

    return isDefined(at);
  }

  /**
   * Sets a defense down in the nearest clear spot in front of the player at once.
   *
   * @param id The defense
   */
  #deploy(id: TDefenseId): void {
    const feet = { x: this.#player.pos.x, y: this.#player.pos.y };

    this.#defenses.deploy(id, this.#defenses.spotFor(id, feet, this.#stint.aim) ?? feet, this.#defenseStrength);
  }

  /**
   * Moves the picker's highlight onto the card the mouse moved onto, if it isn't there already.
   *
   * @param index The card, or `null` if the mouse didn't move onto one
   */
  #pointAt(index: TNullable<number>): void {
    if (isDefined(index) && index !== this.#stint.highlighted && index < this.#stint.choices.length) {
      this.#stint.highlighted = index;
      this.#feedback.sound("menuMove");
    }
  }

  /**
   * Moves the picker's highlight, and applies an upgrade once one is picked. A pick paid for at
   * the bench can be canceled, giving back what it took; a cache's free pick can't. A repair station
   * is paid once something is picked.
   *
   * @param engine The engine object
   * @param picked The index picked this frame, or `null`
   * @param navigate How far to move the highlight
   * @param cancel Whether canceling was asked for this frame
   */
  #pickUpgrade(engine: Engine, picked: TNullable<number>, navigate: number, cancel: boolean): void {
    const { choices, pickPrice } = this.#stint;
    const pick = isDefined(picked) ? choices[picked] : undefined;

    if (navigate !== 0) {
      this.#stint.highlighted = (this.#stint.highlighted + navigate + choices.length) % choices.length;
      this.#feedback.sound("menuMove");
    }

    const service = pick && isGaragePick(pick) ? pick : null;

    const car = service && this.#bayed;

    if (service && car && this.#stint.score.score < garagePrice(service.kind, car)) {
      // Too dear for them, it stays there to pick once they have the points.
      if (this.#turn.mine) {
        this.#feedback.sound("denied");
      }

      return;
    }

    const done = isDefined(pick) || (cancel && isDefined(pickPrice));

    // The cards are dealt on another device, which hears of it with the player's orders.
    if (this.#turn.follows && done) {
      this.#decide(isDefined(pick) && isDefined(picked) ? picked : "back");
      this.#fold(engine, isDefined(pick) ? picked : null);

      return;
    }

    if (done && this.#services.length > 0) {
      this.#serve(engine, service, picked);

      return;
    }

    if (this.#live && done) {
      this.#player.unshield(SETTINGS.crew.cards.after);
    }

    if (isDefined(pick) && !isGaragePick(pick)) {
      const was = this.#arsenal.gun;

      this.#count({ kind: "spend", points: pickPrice ?? 0 });
      this.#stint.dealt.delete(this.#handKey);
      this.#arsenal.improve(pick);
      this.#fold(engine, picked);
      this.#celebrate(was, pick);

      return;
    }

    if (cancel && isDefined(pickPrice)) {
      this.#stint.score = refund(this.#stint.score, pickPrice);
      this.#stint.dealt.set(this.#handKey, { choices, rerolls: this.#stint.rerolls });
      this.#cues.sound("menuConfirm");
      this.#fold(engine, null);
    }
  }

  /**
   * Celebrates the gun in hand leveling up: a chime and a ring of its tier's color, with the new
   * level called out, the new tier when it reaches one, or the mod it took.
   *
   * @param was The gun before
   * @param pick What was picked
   */
  #celebrate(was: TOwnedGun, pick: TBenchPick): void {
    const gun = this.#arsenal.gun;

    this.#count({ kind: pick.kind === "evolution" ? "evolve" : pick.kind, level: levelOf(gun) });
    this.#cues.leveled(this.#player.bodyCenter, was, gun, pick);

    // An evolution is the biggest moment a gun has: it lands like a boss kill.
    if (pick.kind === "evolution") {
      this.#cues.impact("bossKill");
    }
  }

  /**
   * Spawns zombies: by the round plan, or without end, to keep as many up as dev mode asks.
   *
   * @param seconds The frame time
   */
  #spawn(seconds: number): void {
    const alive = this.#horde.count;

    const { zombies: wanted, kinds: only } = DEV.options;

    if (this.#endless) {
      this.#run.endlessTimer -= seconds;

      if (this.#run.endlessTimer <= 0 && alive < wanted) {
        const missing = wanted - alive;

        this.#run.endlessTimer = SETTINGS.endless.spawnInterval;

        for (let count = 0; count < Math.min(missing, 1 + Math.floor(missing / ENDLESS_BATCH_DIVISOR)); count++) {
          const kind = pickOne(only, this.#random) ?? pickKind(ENDLESS_ROUND, this.#random);

          this.#horde.spawn(kind, kindHealth(kind, SETTINGS.endless.zombieHealth), 1);
        }
      }

      return;
    }

    const lastStand = this.#getaway?.lastStand === true;
    const { rounds } = this.#run;

    // With the boat's engine running, the dead barely let up, even in a break already begun.
    const step = stepRounds(lastStand && rounds.phase === "break" ? { ...rounds, timer: Math.min(rounds.timer, GETAWAY.breakSeconds) } : rounds, seconds, alive, lastStand ? GETAWAY.breakSeconds : SETTINGS.rounds.breakSeconds, round => this.#plan(round));
    const plan = this.#plan(Math.max(step.state.round, 1));
    const modifier = this.#modifier;
    const sent = only.length > 0 ? only : modifier?.kinds;

    this.#run.rounds = step.state;

    if (isDefined(step.started)) {
      // A bounty round puts its bounty on its first zombie.
      this.#run.bounty = modifier?.bounty === true;
    }

    for (let count = 0; count < step.spawn; count++) {
      const kind = sent ? pickOne(sent, this.#random) ?? "walker" : pickKind(step.state.round, this.#random, this.#run.cast);
      // Hounds run as a pack of equals; anything else can come as an elite, the bounty first of all.
      const elite = plan.special === "hounds" ? null : this.#run.bounty ? "bounty" : rollElite(step.state.round, this.#random, modifier?.elites, this.#run.cast);

      this.#run.bounty = false;
      this.#horde.spawn(kind, this.#healthOf(kind, plan), plan.speedFactor, elite);
    }

    if (isDefined(step.started)) {
      this.#run.roundStartedAt = this.#run.seconds;
      this.#run.titledAt = this.#run.seconds;
      this.#cues.roundStarted(step.started === this.#run.first, modifier?.id);

      const { started } = step;
      // With some of the dead left out, there may be none of those a goal asks for.
      const sent = modifier?.kinds ?? (isEased(this.#choice.off) ? kindsFor(started, this.#run.cast).map(({ kind }) => kind) : null);

      // Every round opens a fresh allowance of power-ups, and a fresh second wind, and brings back who's out.
      this.#powerUps.newRound();
      this.#downs.bringBack(this.#crew);
      this.#each(({ player, perks, goals, arsenal, stint }) => {
        this.#count({ kind: "round", round: started - stint.skipped });
        player.secondWind ||= perks.owns("secondWind");
        goals.start(started, plan.special === "hounds" ? ["hound"] : sent, canBlowUp(arsenal.loadout));
      });

      // A kind of zombie turning up for the first time is called out, with how to deal with it.
      const fresh = plan.special === null ? newcomer(step.started, this.#run.cast) : null;

      if (fresh) {
        this.#cues.newcomer(fresh.kind);
      }

      // A boss round opens with the boss of its turn, and the Butcher's round with the
      // Butcher, each ahead of a smaller wave.
      const leader = plan.special === "boss" ? bossFor(step.started, this.#run.cast) : plan.special === "butcher" ? "butcher" : null;

      if (isDefined(leader)) {
        this.#horde.spawn(leader, this.#healthOf(leader, plan), plan.speedFactor);
        this.#cues.arrival();
      }
    }

    if (this.#run.rounds.phase === "fighting") {
      this.#each(({ goals }) => goals.update(this.#run.seconds - this.#run.roundStartedAt));
    }

    if (isDefined(step.cleared)) {
      const { cleared } = step;
      const special = specialRound(cleared, this.#run.cast);
      const times = (isDefined(special) ? SETTINGS.scoring.specialBonus[special] : 1) * (modifier?.bonus ?? 1);

      this.#each(({ goals }) => goals.end());
      this.#run.cleared = cleared;
      this.#run.titledAt = this.#run.seconds;
      this.#each(({ stint }) => stint.score = scoreRound(stint.score, cleared, SETTINGS.scoring, times));
      this.#cues.roundCleared();
      this.#pickups.gather();
      // The next round's modifier is rolled now, so the break can tell what's coming.
      this.#castRound(step.cleared + 1);
      this.#cues.roundAhead(this.#run.modifier);

      // Surviving the hounds refills every gun.
      if (special === "hounds") {
        this.#each(({ arsenal }) => arsenal.loadout = refillAll(arsenal.loadout));
      }
    }
  }

  /**
   * Has more zombies come, round by round, or as a match or a race has them, till there's no one left to come for.
   *
   * @param seconds The world's seconds that passed
   */
  #sendMore(seconds: number): void {
    if (this.#versus) {
      const { intruders, state: { phase } } = this.#versus;

      this.#trickle(this.#versus, intruders?.round ?? 1, phase !== "ready", seconds);
    }
    else if (this.#race) {
      const { leg, state: { phase } } = this.#race;

      this.#trickle(this.#race, leg, phase === "on", seconds);
    }
    else if (!this.#sailing) {
      this.#poll();
      this.#spawn(seconds);
    }
  }

  /**
   * Has zombies come one by one, as tough as in a round of a run, for what has no rounds of its own.
   *
   * @param from What says when one comes: a match, or a race, where some are elites
   * @param round The round
   * @param fighting Whether they come yet
   * @param seconds The world's seconds that passed
   */
  #trickle(from: Race | Versus, round: number, fighting: boolean, seconds: number): void {
    this.#run.rounds = { round, phase: fighting ? "fighting" : "break", timer: 0, toSpawn: 0 };

    if (from.summons(this.#horde.count, seconds)) {
      const plan = this.#plan(round);
      const kind = pickOne(DEV.options.kinds, this.#random) ?? pickKind(round, this.#random, this.#run.cast);

      this.#horde.spawn(kind, this.#healthOf(kind, plan), plan.speedFactor, from === this.#race ? rollElite(round, this.#random, undefined, this.#run.cast) : null);
    }
  }

  /**
   * The player would have the next round start now, or, asked again, not yet. Alone, it does; with others,
   * once everyone standing would.
   */
  #hurry(): void {
    if (!this.#live) {
      this.#rush();
    }
    else if (isDefined(this.#skippable) && this.#seat.standing.state === "up") {
      this.#seat.eager = !this.#seat.eager;
      this.#cues.sound(this.#seat.eager ? "menuConfirm" : "menuMove");
    }
  }

  /**
   * How many of those standing would have the next round start now, playing with others.
   *
   * @returns The count, or `null` alone
   */
  get #votes(): TNullable<{ readonly ready: number; readonly of: number }> {
    const voters = this.#live ? this.#crew.filter(({ standing }) => standing.state === "up") : [];

    return voters.length > 0 ? { ready: voters.filter(({ eager }) => eager).length, of: voters.length } : null;
  }

  /**
   * Starts the next round once everyone standing would have it, and forgets who would once it's on.
   */
  #poll(): void {
    const votes = this.#votes;

    if (votes && votes.ready === votes.of) {
      this.#rush();
    }

    if (!isDefined(this.#skippable)) {
      this.#each(seat => seat.eager = false);
    }
  }

  /**
   * Starts the next round now, during a break, for a bonus that grows with the time skipped.
   */
  #rush(): void {
    const early = this.#skippable;

    if (!isDefined(early)) {
      return;
    }

    this.#run.rounds = early.state;
    this.#each(({ stint }) => stint.score = scoreEarly(stint.score, early.state.round + 1, early.skipped, SETTINGS.scoring));
    this.#cues.rushed();
  }

  /**
   * Scores a kill by the zombie's kind and drops its pickups. A bloater bursts, hurting the player
   * nearby, and leaves a pool of acid.
   *
   * @param zombie The zombie that died
   */
  #onKill(zombie: Zombie): void {
    const position = zombie.pos.clone();
    const modifier = this.#modifier;

    this.#scoreKill(zombie);
    this.#cues.kill(zombie);
    this.#count({ kind: "kill", zombie: zombie.kind, elite: isDefined(zombie.elite) });
    this.#perks.killed();
    this.#ability.killed(this.#roundNumber, ZOMBIES[zombie.kind].points * (zombie.raised ? RAISED_WORTH : 1));

    // What was called up from the ground carries nothing.
    if (zombie.raised) {
      return;
    }

    const { luck } = this.#perks;
    // Whatever falls to everyone has no place between players up against each other.
    const power = this.#versus ? null : rollPowerUp(this.#random, this.#powerUps.dropped, { ...SETTINGS.powerUps, chance: SETTINGS.powerUps.chance * luck.powerUps });

    if (isDefined(power)) {
      this.#powerUps.drop(power, { x: position.x + 8, y: position.y });
    }

    const { current, max } = this.#player.health;
    const drops = rollDrops(this.#roundNumber, ZOMBIES[zombie.kind].points, SETTINGS.drops, { lowOnAmmo: isLow(this.#arsenal.gun.ammo), wounded: current / max < SETTINGS.drops.healing.wounded }, this.#random);
    // A round that pays more in coins makes every coin worth more.
    const coins = (modifier?.coins ?? 1) * luck.coins;

    this.#pickups.drop(drops.map(drop => (drop.kind === "coin" ? { ...drop, amount: drop.amount * coins } : drop)), position);

    // A bounty pays a fortune and a medkit, and says so.
    if (zombie.elite === "bounty") {
      this.#pickups.drop([{ kind: "coin", amount: BOUNTY_REWARD.coins }, { kind: "medkit", amount: 1 }], position);
      this.#cues.bounty(zombie.bodyCenter);
    }

    // In a volatile round every zombie bursts as it dies, setting off those around it, but never
    // hurting the player.
    if (modifier?.volatile === true && !isBoss(zombie.kind)) {
      this.#explode(position, SETTINGS.volatile, "pop");
    }

    // The Butcher leaves a cache behind: a free pick at the bench, wherever the player is.
    if (zombie.kind === "butcher") {
      this.#pickups.drop([{ kind: "cache", amount: 1 }], position);
    }

    // An ember leaves the ground burning where it falls.
    if (ZOMBIES[zombie.kind].fiery) {
      if (!this.#effects.spill(position, "fire")) {
        this.#cues.doused(position);
      }
    }

    if (zombie.kind === "bloater") {
      const { blastRadius, blastDamage: damage } = SETTINGS.bloater;

      this.#cues.explode("bloater", position, blastRadius);
      this.#effects.spill(position);
      this.#blastAround(position, blastRadius, damage, SETTINGS.cars.bloaterWear, this.#crew);
      this.#batter(position, blastRadius, damage);
      this.#setOffBarrels(position, blastRadius);
    }
  }

  /**
   * Scores a kill by the zombie's kind, calling out the combo when it reaches a call.
   *
   * @param zombie The zombie that died
   */
  #scoreKill(zombie: Zombie): void {
    const combo = this.#stint.score.combo;

    const elite = isDefined(zombie.elite) ? ELITES[zombie.elite].points : 1;
    const before = this.#stint.score.earned;

    this.#stint.score = scoreKill(this.#stint.score, SETTINGS.scoring, ZOMBIES[zombie.kind].points * elite * (zombie.raised ? RAISED_WORTH : 1) * this.#pointsFactor * (this.#modifier?.points ?? 1));
    zombie.paid = this.#stint.score.earned - before;
    this.#cues.combo(combo, this.#stint.score.combo);
    this.#count({ kind: "combo", combo: this.#stint.score.combo });

    if (this.#perks.killHeal > 0) {
      this.#heal(this.#perks.killHeal);
    }
  }

  /**
   * Lands a zombie's blast on what the player set down and built around it.
   *
   * @param at Where
   * @param radius How far it reaches
   * @param damage What it does to the player at its middle
   */
  #batter(at: TVec, radius: number, damage: number): void {
    this.#defenses.blast(at, radius, damage);
    this.#building.blast(at, radius, damage);
  }

  /**
   * Lands a boss's slam: a shockwave that hurts the player and wears the defenses nearby.
   *
   * @param position Where the boss slammed
   */
  #onSlam(position: TVec): void {
    const { slamRadius, slamDamage } = SETTINGS.powers;

    this.#cues.explode("slam", position, slamRadius);
    this.#blastAround(position, slamRadius, slamDamage, SETTINGS.cars.slamWear, this.#crew);
    this.#batter(position, slamRadius, slamDamage);
  }

  /**
   * Lands a blast on players, and the props and cars around: all take more the closer they stand. Whoever is in a car
   * is spared it, since the car takes it for them, unless it spares cars.
   *
   * @param position The blast's center
   * @param radius How far it reaches
   * @param damage Its damage to a player at the center
   * @param wear Its damage to a car at the center, in pistol hits, or none
   * @param hurts Whom it can hurt
   */
  #blastAround(position: TVec, radius: number, damage: number, wear: number, hurts: readonly Seat[]): void {
    this.#hurtAround(position, radius, damage, hurts.filter(({ player }) => !player.riding), true);
    this.#world.carrying.blast(position, radius);

    if (wear > 0) {
      this.#world.cars.blast(position, radius, wear);
    }
  }

  /**
   * Hurts the players in reach of something, and those who came along with them, and may throw them back, more the
   * closer they stand.
   *
   * @param position Its middle
   * @param radius How far it reaches
   * @param damage Its damage at its middle
   * @param hurts Whom it can hurt
   * @param throws Whether it throws them back too
   */
  #hurtAround(position: TVec, radius: number, damage: number, hurts: readonly Seat[], throws: boolean): void {
    const land = (at: TVec, body: Pick<Follower | Player, "facingTo" | "hurt" | "shove">): void => {
      const away = sub(at, position);
      const gap = length(away);
      const hurt = blastDamage(gap, radius, damage);

      if (hurt > 0) {
        body.hurt(hurt);

        if (throws) {
          body.shove(gap > RIGHT_ON ? normalize(away) : scale(body.facingTo, -1), (radius - gap) * SETTINGS.knockback.player);
        }
      }
    };

    // Whoever left by the time it went off isn't there for it to hurt.
    for (const { player, pack } of hurts.filter(seat => !seat.away)) {
      land(player.nearest(position), player);
      pack.afoot.forEach(pet => land(pet.pos, pet));
    }
  }

  /**
   * Applies a collected pickup.
   *
   * @param kind What it was
   * @param amount Coins, or magazines for the gun in hand
   * @param at Where it was collected
   * @param tint Its tint, such as a coin's tier, or `null` for its own
   */
  #onCollect(kind: TDropKind, amount: number, at: TVec, tint: TNullable<Color>): void {
    this.#cues.collect(kind, at, tint);

    switch (kind) {
      case "coin":
        // Coins pay everyone, whoever picks them up, but for players up against each other.
        (this.#versus ? [this.#seat] : this.#crew).forEach(({ id }) => this.#turn.as(id, () => {
          this.#gain(amount * this.#pointsFactor);
          this.#count({ kind: "coin" });
        }));
        break;

      case "ammo":
        this.#arsenal.collectAmmo(amount * this.#perks.ammo);
        break;

      // A syringe heals a little, a medkit a lot: shares of the most health.
      case "syringe":

      case "medkit":
        this.#heal(this.#player.health.max * SETTINGS.drops.healing[kind] * (SURVIVORS[this.#seat.profile.survivor].healing ?? 1));
        break;

      // A cache opens the bench's picker where the player stands, already paid for.
      case "cache":
        this.#openPicker(this.engine, null);
        break;
    }
  }

  /**
   * Gets what the run's mode asks, beside the round: the time left against the clock, the round to
   * reach, or what's next to get away.
   *
   * @returns The text, or `null` in survival
   */
  #goal(): TNullable<string> {
    const left = timeLeft(this.#choice.mode, this.#run.seconds);

    if (isDefined(left)) {
      return t("{time} left", { time: clock(left) });
    }

    if (this.#getaway) {
      return getawayGoal(this.#getaway.state, this.#turn.seat);
    }

    return this.#choice.mode === "target" ? t("of {round}", { round: MODE_RULES.targetRound }) : null;
  }

  /**
   * Gets the marks for where to go next to get away.
   *
   * @returns The marks, none in any other mode
   */
  #boatMarks(): TWaymark[] {
    const getaway = this.#getaway;

    if (!getaway || this.#player.dead) {
      return [];
    }

    const { phase, warmth, minded } = getaway.state;

    return getaway.waypoints(this.#player.pos).map(({ id, at }) => {
      const { x, y } = this.engine.screen.worldToPageCoordinates(vec(at.x, at.y));

      return id === "boat"
        ? { id, picture: BoatIconUrl, color: BOAT_COLOR, at: { x, y }, share: phase === "warming" ? warmth : null, urgent: phase === "boarding" || (phase === "warming" && !minded) }
        : { id, picture: partPicture(id), color: PARTS[id].color, at: { x, y }, share: null, urgent: false };
    });
  }

  /**
   * Gets the mark for where a race goes next.
   *
   * @returns It, none in any other mode
   */
  #raceMarks(): TWaymark[] {
    const next = this.#player.dead ? null : this.#race?.next(this.#turn.seat);

    if (!next) {
      return [];
    }

    const { x, y } = this.engine.screen.worldToPageCoordinates(vec(next.at.x, next.at.y));

    return [{ id: "race", picture: RaceIconUrl, color: RACE_COLOR, at: { x, y }, share: null, urgent: false }];
  }

  /**
   * How everyone in the run is told of on the screen.
   *
   * @returns Them, by seat
   */
  get #lineup(): readonly TPlayerView[] {
    return this.#crew.map(seat => this.#viewOf(seat));
  }

  /**
   * How everyone in the run, or who was, is told of on the screen.
   *
   * @returns Them, by seat
   */
  get #everyone(): readonly TPlayerView[] {
    return this.#seats.map(seat => this.#viewOf(seat));
  }

  /**
   * Tells who a player is, the same wherever they're shown. In a match of two sides they go by their side's
   * color.
   *
   * @param seat Their seat
   * @returns Their name, face and color
   */
  #viewOf(seat: Seat): TPlayerView {
    const { id, profile: { survivor } } = seat;
    const versus = this.#versus;

    return { seat: id, name: survivorName(...this.#whoIs(seat)), picture: PortraitUrls[survivor], color: seatColor(versus?.rules.paired ? versus.tally(id).side : id), own: id === this.#turn.here };
  }

  /**
   * Whether a player is out to get whoever plays here.
   *
   * @param seat The player's seat
   * @returns Whether they are
   */
  #isRival(seat: Seat): boolean {
    return this.#versus?.mates(this.#turn.here, seat.id) === false;
  }

  /**
   * Gets the marks toward teammates out of sight, those who are down or call beating. A rival's place is only
   * given away for a moment after they fire, or once they're the last there is to find.
   *
   * @returns The marks, none for a player who's out, who sees with a teammate's eyes
   */
  #mateMarks(): TWaymark[] {
    if (this.#own.standing.state === "out") {
      return [];
    }

    const versus = this.#versus;
    const rivals = this.#others.filter(seat => this.#isRival(seat) && (versus?.returns || seat.standing.state !== "out")).length;

    return this.#others.filter(seat => seat.standing.state !== "out" && (!this.#isRival(seat) || (versus?.on === true && (seat.loud > 0 || rivals === 1)))).map((seat) => {
      const { id, player, calling, standing } = seat;
      const { picture, color } = this.#viewOf(seat);
      const { x, y } = this.engine.screen.worldToPageCoordinates(vec(player.pos.x, player.pos.y));
      const down = downShares(standing, SETTINGS.crew.downs);

      return { id: `seat${id}`, picture, color, at: { x, y }, share: down ? down.left : null, urgent: isDefined(down) || (isDefined(calling) && !this.#isRival(seat)), quiet: true };
    });
  }

  /**
   * Gets the player's teammates as the HUD lists them, or in a match everyone in it, whoever leads it first.
   *
   * @returns They
   */
  #mates(): TMateView[] {
    const versus = this.#versus;
    const listed = versus ? inPlace(versus, this.#lineup) : this.#others.map(seat => this.#viewOf(seat));

    return listed.flatMap((view) => {
      const { [view.seat]: seat } = this.#seats;

      if (!seat) {
        return [];
      }

      const { id, player, standing } = seat;
      const down = downShares(standing, SETTINGS.crew.downs);

      return [{
        ...view,
        state: standing.state,
        share: down ? down.left : view.own || this.#isRival(seat) ? null : player.healthShare,
        tally: versus && (versus.rules.wins === null ? versus.tally(id).kills : versus.tally(id).wins),
        silent: !view.own && !this.#turn.follows && this.#unheard(id),
      }];
    });
  }

  /**
   * Sets how everyone in the run is doing side by side, whoever made the most points first, or whoever leads
   * the match.
   *
   * @returns It, or `null` for a run played alone
   */
  #standings(): TNullable<TScoreboard> {
    if (this.#versus) {
      return matchTable(this.#versus, this.#lineup);
    }

    if (!this.#crowded) {
      return null;
    }

    return this.#race
      ? raceTable(this.#race, this.#crew.map(seat => ({ ...this.#viewOf(seat), score: seat.stint.score.earned })))
      : {
          heads: [t("Score"), t("Kills"), t("Helped up")],
          lines: this.#crew.toSorted((one, other) => other.stint.score.earned - one.stint.score.earned).map((seat) => {
            const { stint: { score, stats } } = seat;

            return { ...this.#viewOf(seat), figures: [points(score.earned), points(score.kills), points(stats.helps)] };
          }),
        };
  }

  /**
   * Tells how the player fares while they're down or out and others play on.
   *
   * @returns It, or `null` while they're up, or once there's no one left to come
   */
  #fallen(): TNullable<TFallen> {
    const { standing } = this.#own;
    const others = this.#others.filter(({ player }) => !player.dead);

    if (!this.#crowded || standing.state === "up" || (this.#versus ? others.length === 0 && !this.#versus.returns : this.#run.lost)) {
      return null;
    }

    // With the match won, there's no coming back to wait for.
    if (this.#versus?.state.final) {
      return null;
    }

    const back = this.#race ? this.#race.backIn(this.#turn.here) : this.#versus?.returns ? this.#versus.backIn(this.#turn.here) ?? 0 : null;

    if (back !== null) {
      return { state: "back", left: 1 - back / (this.#race ? RACE.back.down : MATCH.back), seconds: Math.max(1, Math.ceil(back)), watches: false };
    }

    const { left, helped } = downShares(standing, SETTINGS.crew.downs) ?? { left: 0, helped: 0 };

    return { state: standing.state === "out" ? "out" : helped > 0 ? "helped" : "down", left: helped > 0 ? helped : left, watches: others.length > 1 };
  }

  /**
   * Tells who a player is, how they are and what they call, for what's drawn around them.
   *
   * @param seat The player's seat
   * @returns Their tag
   */
  #tagOf(seat: Seat): TCrewTag {
    const { player, profile, calling, standing, special } = seat;
    const { own, name, color } = this.#viewOf(seat);

    return {
      own,
      at: player.pos,
      head: player.graphics.bounds.top,
      name,
      color,
      health: this.#isRival(seat) ? null : player.healthShare,
      down: downShares(standing, SETTINGS.crew.downs),
      call: calling && standing.state !== "out" ? { text: TEAM_CALLS[calling.id].text, age: TEAM_CALLS[calling.id].seconds - calling.left } : null,
      special: special && !player.dead ? { name: ABILITIES[profile.survivor].name, color: ABILITIES[profile.survivor].color, age: special.age } : null,
    };
  }

  /**
   * Marks a player whose ability goes on, on foot, where it shows.
   *
   * @param seat The player's seat
   * @returns Its mark, if there's any to show
   */
  #ringOf(seat: Seat): readonly TSpecialMark[] {
    const { id, player, profile, special } = seat;
    // Another device tells who's on the boat, and not that they ride it.
    const riding = player.riding || this.#getaway?.carries(id) === true;

    return special && special.left > 0 && !player.dead && !riding ? [{ at: player.pos, color: ABILITIES[profile.survivor].color, share: special.left / special.lasts, age: special.age }] : [];
  }

  /**
   * The player's own ability since they let it go, for the HUD.
   *
   * @returns It, or `null` with none going on
   */
  get #special(): TNullable<TSpecialView> {
    const { player, profile: { survivor }, special } = this.#own;

    if (!special || player.dead || this.#phase === "over") {
      return null;
    }

    const { age, left, lasts } = special;
    const { name, description, color } = ABILITIES[survivor];

    return {
      name,
      description,
      color,
      portrait: PortraitUrls[survivor],
      titled: age < SPECIAL_TITLE,
      leaving: age > SPECIAL_TITLE - SPECIAL_LEAVES,
      left: left > 0 && lasts >= SPECIAL_TIMED ? { seconds: left, share: left / lasts } : null,
    };
  }

  /**
   * Gets the boss's health bar, while a boss is alive.
   *
   * @returns Its name and health from 0 to 1, or `null`
   */
  #bossBar(): TNullable<TBossBar> {
    const boss = this.#horde.zombies.find(zombie => ZOMBIES[zombie.kind].boss === true);

    return boss ? { name: ZOMBIES[boss.kind].name, health: boss.health / boss.maxHealth } : null;
  }

  /**
   * Gets the title to show mid-screen, for a moment as a round starts or is cleared. It says little,
   * as calls take their turns after it with the rest.
   *
   * @returns The banner, or `null`
   */
  #banner(): TNullable<TBanner> {
    const { live = false, ready = true, held = null } = this.#company ?? {};

    // Most often it's over before there'd be time to read of it.
    if (this.#held > HELD_SECONDS) {
      return held === "apart" ? { title: t("Connection lost"), subtitle: t("Finding a way back in") } : { title: t("Hold on"), subtitle: t("Waiting for the others") };
    }

    if (live && !ready) {
      return { title: t("Get ready"), subtitle: t("Waiting for the others") };
    }

    if (this.#idle > IDLE.told && this.#own.standing.state === "up") {
      return { title: t("Still there?"), subtitle: t("Move, or the others go on without you") };
    }

    if (this.#versus) {
      return matchBanner(this.#versus, this.#everyone, this.#run.seconds - this.#run.titledAt);
    }

    if (this.#race) {
      return raceBanner(this.#race, this.#turn.here, this.#run.seconds - this.#run.titledAt);
    }

    if (this.#endless || this.#run.seconds - this.#run.titledAt >= TITLE_SECONDS) {
      return null;
    }

    const { round, phase } = this.#run.rounds;

    if (phase === "break") {
      // Clearing a hound round refilled every gun.
      return round < this.#run.first ? { title: t("Get ready"), subtitle: this.#getaway ? t("Find the boat's three parts") : undefined } : { title: t("Round {round} cleared", { round }), subtitle: specialRound(round, this.#run.cast) === "hounds" ? t("Ammo refilled") : undefined };
    }

    const special = specialRound(round, this.#run.cast);
    const subtitles = { hounds: t("The hounds are loose"), boss: t("The {boss} is coming", { boss: ZOMBIES[bossFor(round, this.#run.cast)].name }), butcher: t("The Butcher is here") } as const;

    const twist = this.#twist ?? undefined;

    return isDefined(special) ? { title: t("Round {round}", { round }), subtitle: subtitles[special] } : { title: t("Round {round}", { round }), twist };
  }

  /**
   * Gets what the button that starts the next round now says, during a break.
   *
   * @returns The next round, the seconds until it starts by itself, the points for starting it now and who
   *   would, or `null` outside a break, or for who isn't standing
   */
  #early(): TNullable<TEarlyStart> {
    const early = this.#skippable;

    if (!isDefined(early) || this.#seat.standing.state !== "up") {
      return null;
    }

    const next = early.state.round + 1;
    const votes = this.#votes;

    return { round: roundName(next, this.#run.cast), seconds: Math.ceil(early.skipped), votes: votes && votes.of > 1 ? { ...votes, mine: this.#seat.eager } : null, bonus: earlyBonus(next, early.skipped, SETTINGS.scoring) };
  }

  /**
   * Gets the modifier of the round being fought, or during a break the next round's, as the HUD
   * names it.
   *
   * @returns The modifier, or `null`
   */
  get #twist(): TNullable<TTwist> {
    const modifier = this.#endless ? null : this.#modifier;

    return modifier ? { name: modifier.name, color: modifier.color } : null;
  }

  /**
   * Gets what the upgrade picker shows, while picking.
   *
   * @returns The picker, or `null`
   */
  #picker(): TNullable<TPicker> {
    if (this.#phase !== "picking") {
      return null;
    }

    const services = this.#services;

    if (services.length > 0) {
      return this.#carPicker(services);
    }

    const gun = this.#arsenal.gun;
    const level = levelOf(gun) + 1;
    const tier = lookOf(level, gun.evolved);
    const ranks = ranksOf(gun.upgrades);
    const evolution = EVOLUTIONS[gun.id];
    const owned = this.#world.perks.owned;
    const again = this.#canReroll ? this.#rerollPrice : null;
    const tierUp = !gun.evolved && tierAt(level) > tierAt(level - 1);

    return {
      kind: "gun",
      gun: gunName(gun),
      // As it looks once upgraded, so a new tier shows what it turns into.
      picture: gunIconUrl(gun.id, level, gun.evolved),
      free: !isDefined(this.#stint.pickPrice),
      safe: this.#live ? { seconds: Math.ceil(this.#player.shielded), share: Math.min(1, this.#player.shielded / SETTINGS.crew.cards.looking) } : null,
      reroll: isDefined(again) ? { price: again, short: this.#stint.score.score < again } : null,
      level,
      tier: { name: tier.name, color: tierColor(tier), up: tierUp, brings: tierUp ? levelBrings(gun, level, gun.evolved) : null },
      choices: this.#benched.map(choice => this.#offered(choice, gun, ranks)),
      mods: gun.mods.map(mod => MODS[mod].name),
      // What the gun can become, and what it still needs, until it has.
      evolution: gun.evolved
        ? null
        : { name: evolution.name, needs: [{ name: MODS[evolution.mod].name, owned: gun.mods.includes(evolution.mod) }, { name: PERKS[evolution.perk].name, owned: owned.has(evolution.perk) }] },
      highlighted: this.#stint.highlighted,
    };
  }

  /**
   * Gets what the picker shows at a repair station.
   *
   * @param services What it can do for the car the player is in
   * @returns The picker, or `null` once they're in none
   */
  #carPicker(services: readonly TGaragePick[]): TNullable<TPicker> {
    const ride = this.#world.driving.riding()?.ride;
    const car = ride && this.#garageCar(ride);
    const model = car && this.#world.cars.find(car.id)?.car.model;

    if (!ride || !car || !model) {
      return null;
    }

    const { score } = this.#stint.score;

    return {
      kind: "car",
      car: vehicleOf(ride).name,
      picture: Art.url(`${model}-1`),
      free: false,
      safe: null,
      reroll: null,
      points: score,
      choices: services.map((pick): TPickerCard => {
        const price = garagePrice(pick.kind, car);
        const { name, description } = pick.kind === "tune" ? TUNES[pick.id] : SERVICES[pick.kind];

        return {
          name,
          description,
          ...(pick.kind === "tune" && { rank: { at: rankIn(car.kit, pick.id) + 1, most: TUNE_RANKS } }),
          stat: garageChange(pick, car),
          cost: { price, short: score < price },
        };
      }),
      highlighted: this.#stint.highlighted,
    };
  }

  /**
   * Gets what a card in the picker shows for a pick: a mod's or evolution's name and what it does,
   * or an upgrade's rank and the stat it changes.
   *
   * @param pick The pick
   * @param gun The gun in hand
   * @param ranks The ranks it has taken of each upgrade
   * @returns The card's contents
   */
  #offered(pick: TBenchPick, gun: TOwnedGun, ranks: Readonly<Record<TUpgradeId, number>>): TPickerCard {
    if (pick.kind === "upgrade") {
      const { name, description, cap } = UPGRADES[pick.id];

      return { name, description, rank: { at: ranks[pick.id] + 1, most: cap }, stat: previewUpgrade(gun, pick.id) };
    }

    const { name, description } = pick.kind === "mod" ? MODS[pick.id] : EVOLUTIONS[gun.id];

    return { name, description, badge: pick.kind };
  }

  /**
   * Zooms the camera by Ctrl and wheel scrolling, easing there.
   *
   * @param scrolled How far was scrolled toward zooming in, in pixels
   * @param real The real time passed
   */
  #zoomBy(scrolled: number, real: number): void {
    const { perPixel, most, smoothTime } = SETTINGS.camera.zoom;
    const zoom = this.#zoom;

    zoom.target = zoomBy(zoom.target, scrolled, perPixel, zoom.least, most);

    const eased = smoothDamp(zoom.current, zoom.target, zoom.velocity, smoothTime, real);

    zoom.current = eased.value;
    zoom.velocity = eased.velocity;
  }

  /**
   * Has everything stand aside for the player to look around the town, now the run is over.
   */
  #lookAround(): void {
    this.#menu.show(null);
    this.#hud.show(false);
    this.#look.open = true;
    this.#rig.roam(this.camera.pos);

    if (!isDefined(this.#lookedFrom)) {
      this.#lookedFrom = this.#zoom.target;
      // Whoever ran the game may have no more to tell of what's past the town they played in.
      this.#world.follow(null);
    }
  }

  /**
   * Takes the camera about the town as the player asks, till they've seen enough. It stays where they left it.
   *
   * @param input What they ask for
   * @param back Whether they want back
   * @param real The real time passed
   */
  #gaze(input: TFrameInput, back: boolean, real: number): void {
    const { look: { speed, closer }, zoom: { most, perPixel } } = SETTINGS.camera;
    const { viewport } = this.camera;
    const looked = this.#look.take(input.device);

    if (back || looked.done) {
      this.#feedback.sound("menuConfirm");
      this.#look.open = false;
      this.#hud.show(true);
      this.#menu.comeBack();

      return;
    }

    const stick = input.device === "gamepad" ? closer ** (-input.aim.y * real) : 1;

    this.#zoom.target = zoomBy(this.#zoom.target * looked.closer * stick, looked.scrolled, perPixel, this.#zoom.least, most);
    this.#rig.pan(
      add(scale(input.move, speed * longSide(viewport) * real), scale(looked.by, viewport.width / this.engine.screen.viewport.width)),
      at => lookWithin(at, viewport, this.#bounds.target),
      real,
    );
  }

  /**
   * Has the camera stand back as the car the player is in, or whoever they watch, picks up speed.
   *
   * @param real The real time passed
   */
  #standBack(real: number): void {
    const { out, smoothTime } = SETTINGS.camera.drive;
    const ride = this.#phase === "title" ? null : this.#world.driving.riding(this.#watched.id)?.ride;
    const fast = ride ? Math.min(1, length(ride.motion.velocity) / vehicleOf(ride).build.top) : 0;
    const eased = smoothDamp(this.#stretch.share, 1 - (1 - out) * fast, this.#stretch.velocity, smoothTime, real);

    this.#stretch.share = eased.value;
    this.#stretch.velocity = eased.velocity;
  }

  /**
   * Shows the crosshair at the mouse while playing with one, its gap as wide as shots can stray
   * at the mouse's distance from the player.
   *
   * @param input The frame's input
   * @param real The real time passed
   */
  #updateCrosshair(input: TFrameInput, real: number): void {
    const visible = this.#phase === "playing" && input.device === "keyboard" && !this.#player.dead && !this.#player.inside && isDefined(input.target);
    const spread = visible && isDefined(input.target) ? this.#pageDistance(this.#player.bodyCenter, input.target) * Math.tan(this.#arsenal.spread) : 0;

    this.#crosshair.update(real, visible, spread);
  }

  /**
   * Measures how far apart two points in the world are on the page, in pixels: without asking the page
   * where the canvas is, which makes it lay itself out again every frame.
   *
   * @param from One point
   * @param to The other
   * @returns The distance
   */
  #pageDistance(from: TVec, to: TVec): number {
    const { viewport, resolution } = this.engine.screen;

    return distance(from, to) * this.camera.zoom * viewport.width / resolution.width;
  }

  /**
   * Shows this frame's numbers on the HUD.
   *
   * @param device The device used last
   */
  #updateHud(device: TFrameInput["device"]): void {
    const { loadout, gun } = this.#arsenal;
    const { ammo } = gun;
    const level = levelOf(gun);
    const tier = lookOf(level, gun.evolved);
    const other = otherGun(loadout);
    const playing = this.#phase === "playing";

    this.#hud.update({
      health: this.#player.health,
      score: this.#stint.score.score,
      earned: this.#stint.score.earned,
      multiplier: multiplier(this.#stint.score, SETTINGS.scoring),
      comboLeft: Math.max(0, this.#stint.score.comboTimer / SETTINGS.scoring.comboWindow),
      heat: this.#feedback.heat,
      round: this.#endless ? null : this.#roundNumber,
      goal: this.#endless ? null : this.#goal(),
      twist: this.#run.rounds.phase === "fighting" ? this.#twist : null,
      portrait: PortraitUrls[this.#choice.survivor],
      ammo: {
        magazine: ammo.magazine,
        capacity: ammo.magazineSize,
        reserve: ammo.reserve,
        reload: ammo.reloading > 0 ? 1 - ammo.reloading / ammo.reloadTime : null,
      },
      weapons: {
        gun: gun.id,
        picture: gunIconUrl(gun.id, level, gun.evolved),
        gunName: gunName(gun),
        level,
        tierColor: tierColor(tier),
        other: other ? gunIconUrl(other.id, levelOf(other), other.evolved) : null,
        melee: loadout.melee,
        explosives: loadout.explosives,
        pouch: loadout.pouch,
        fuel: this.#arsenal.fuel,
      },
      ability: this.#ability.view,
      special: this.#special,
      contract: this.#race || this.#endless || this.#sailing || this.#run.rounds.phase !== "fighting" ? null : this.#seat.goals.view,
      building: this.#building.unlocked ? { active: this.#building.active, gate: this.#building.gate, removable: this.#building.removable } : null,
      waymarks: this.#phase === "playing" ? [...this.#raceMarks(), ...this.#boatMarks(), ...this.#mateMarks()] : [],
      mates: this.#mates(),
      fallen: playing ? this.#fallen() : null,
      prompt: playing ? (this.#fitting ?? this.#world.carrying.heldOffer ?? this.#defenses.heldOffer ?? this.#getaway?.heldOffer(this.#player.pos) ?? this.#building.offer ?? (this.#seat.inReach?.kind === "back" && !this.#seat.inReach.said ? null : this.#seat.inReach?.offer) ?? null) : null,
      banner: playing ? this.#banner() : null,
      early: playing ? this.#early() : null,
      call: playing ? this.#feedback.call : null,
      boss: this.#sailing ? null : this.#bossBar(),
      perks: [...this.#world.perks.owned].map(perk => ({ ...PERKS[perk], name: perk === "bloodMoney" ? t("{perk} · {left} left", { perk: PERKS[perk].name, left: this.#revivals }) : perkName(perk, this.#world.perks.rank(perk)) })),
      trouble: this.#running && this.#unheard(this.#turn.here),
      buffs: (["doublePoints", "instakill"] as const)
        .filter(id => this.#powerUps.buffs[id] > 0)
        .map(id => ({ ...POWER_UPS[id], seconds: this.#powerUps.buffs[id] })),
      alive: this.#horde.count,
      kills: this.#stint.score.kills,
      match: this.#versus && matchHud(this.#versus, this.#everyone, this.#feedback.feed),
      race: this.#race && raceHud(this.#race, this.#lineup),
      cooldowns: this.#player.dashReadiness,
      fps: this.#showFps ? this.#fps : null,
      device,
      car: this.#carView,
      // The guide shows someone new around, a thing at a time.
      hint: this.#run.seconds < HINT_SECONDS && !this.#stint.learning,
      tip: playing ? this.#guide.up : null,
    });
    this.#hud.showPicker(this.#picker());
  }

  /**
   * What the player carries can do for the car they stand by, for the prompt.
   *
   * @returns It, or `null` with nothing
   */
  get #fitting(): TNullable<TOffer> {
    const { inReach } = this.#seat;

    return inReach?.kind === "fit" ? inReach.offer : null;
  }

  /**
   * The car the player is in, for the HUD.
   *
   * @returns It, or `null` on foot
   */
  get #carView(): TNullable<TCarView> {
    const riding = this.#world.driving.riding();
    const car = riding && this.#world.cars.find(riding.ride.id);

    if (!car) {
      return null;
    }

    const { health, most } = car;
    const { drives, ride, ride: { motion: { fuel } } } = riding;

    return {
      name: vehicleOf(ride).name,
      share: health / most,
      // In the rain nothing burns, but it's no less close to its end.
      failing: carTrouble(health, most, false, SETTINGS.cars) === "fire",
      fuel,
      low: fuel < SETTINGS.cars.low,
      drives,
      bayed: this.#seat.inReach?.kind === "ride" && this.#seat.inReach.bayed === true,
    };
  }

  /**
   * How far short the player fell of what getting back up costs, with times left to.
   *
   * @returns The points, or `null` when that isn't why the run ended
   */
  get #lacked(): TNullable<number> {
    return this.#player.dead && this.#revivals > 0 && !this.#ransom ? this.#revivePrice - Math.floor(this.#stint.score.score) - this.#savings : null;
  }

  /**
   * Switches phase, freezing the world unless playing.
   *
   * @param engine The engine object
   * @param phase The new phase
   */
  #setPhase(engine: Engine, phase: TPhase): void {
    this.#phase = phase;
    this.#look.open = false;

    // The next run is seen from as near as the last one was, before its player looked around.
    if (phase !== "over" && isDefined(this.#lookedFrom)) {
      Object.assign(this.#zoom, { current: this.#lookedFrom, target: this.#lookedFrom, velocity: 0 });
      this.#lookedFrom = null;
    }

    this.#updateTimescale(engine);

    if (!this.#running) {
      this.#feedback.settle();
    }

    this.#hud.show(phase !== "title");
    this.#hud.hold(phase === "paused" && !this.#running);

    const paid = phase === "fallen" ? this.#ransom : null;

    if (paid) {
      // It's on the leaderboard should the page be closed now.
      this.#record();
      this.#menu.offerRevival({ ...paid, left: this.#revivals });
    }
    else if (phase === "over") {
      // Those in the room are about to pick what's next.
      this.#together.rest();
      const { earned, kills, bestCombo } = this.#stint.score;
      const recorded = !DEV.on;
      const { round, seconds } = this.#reach;
      const banked = this.#bank();
      const place = this.#record();
      const shared = this.#run.crew > 1;

      // It may have brought them a rank higher.
      this.#together.play();
      this.#menu.showSummary({
        round: this.#endless ? null : round,
        raced: this.#race !== null,
        score: earned,
        kills,
        bestCombo,
        seconds,
        outcome: this.#outcomeFor(this.#run.outcome),
        mode: shared ? t("{mode} · Co-op", { mode: MODES[this.#choice.mode].name }) : MODES[this.#choice.mode].name,
        details: statRows(this.#stint.stats),
        place,
        short: place === null ? 0 : (recordsFor(this.#progress, this.#choice.mode, shared)[0]?.score ?? 0) - (earned - this.#stint.lent),
        unlocked: this.#stint.reached.flatMap(id => MILESTONES.filter(milestone => milestone.id === id).map(milestone => unlockName(milestone.unlock))),
        earned: this.#stint.asked.filter(({ deed }) => deedShare(this.#progress.done, deed) === 1).map(({ name }) => name),
        recorded,
        eased: !this.#versus && isEased(this.#choice.off),
        banked: banked && { points: banked.points, doubled: this.#daily !== null && banked.rate > 1, rank: banked.rank, survivor: SURVIVORS[this.#choice.survivor].name },
        lacked: this.#lacked,
        cut: this.#cut,
        crew: this.#standings(),
        match: this.#versus && matchEnd(this.#versus, this.#everyone),
        placed: this.#race && raceEnd(this.#race, this.#turn.here),
        day: this.#daily,
        threat: this.#threat,
        streak: this.#stint.streak,
        tasks: this.#stint.tasks,
      });
    }
    else {
      this.#menu.show(phase === "title" || phase === "paused" ? phase : null);
    }
  }

  /**
   * Builds a run's town from a fresh seed: the one in the page address, or the one the player
   * loaded, or a random one. The run's dice roll from it too, so a seed replays the same town and
   * the same rolls.
   *
   * @param seed The seed, or `null` for a random one
   * @returns The town
   */
  #buildWorld(seed = this.#loaded): World {
    this.#seed = seed ?? randomSeed();
    this.#dice = seededRandom(mixSeed(this.#seed.value, DICE_SALT));
    this.#turnSky();

    // The menu doesn't exist yet for the very first town.
    if (isDefined(this.#menu)) {
      this.#menu.seed = this.#seed.text;
    }

    // A town played in with others holds whatever any of them has unlocked, and isn't one for a run alone.
    this.#stock = stockOf(this.#progress);
    this.#stocked = this.#live ? "" : this.#stockKey;

    const pool = this.#company?.live ? this.#company.pool : this.#stock;
    // In dev mode any car may be driven at any time, so the town has what each of them takes.
    const stock = DEV.on ? withAll(pool, "vehicle") : pool;
    const world = new World({
      scene: this,
      seed: this.#seed.value,
      level: this.#level,
      horde: this.#horde,
      turn: this.#turn,
      random: this.#random,
      carry: {
        blast: (center, kind) => this.#burst(center, kind),
        detonate: barrel => this.#detonate(barrel),
        land: () => this.#cues.sound("board"),
        struck: (at, iron) => this.#cues.knock(at, iron),
        broke: (at, chips) => this.#cues.shatter(at, chips),
      },
      box: {
        tick: (at, step) => this.#cues.reelTick(at, step),
        reveal: (at, color) => this.#cues.reveal(at, color),
      },
      traps: { jet: (kind, at) => this.#cues.jet(kind, at) },
      fires: {
        flicker: (at, ground) => this.#feedback.flicker(at, ground),
        steam: at => this.#feedback.steamed(at),
      },
      wet: this.#effects.wet,
      cars: {
        struck: at => this.#feedback.clanked(at),
        clawed: at => this.#cues.clanked(at),
        beaten: car => this.#shock(car),
        caught: (at, ground) => this.#feedback.caughtFire(at, ground),
        smoke: (at, thick) => this.#feedback.smoked(at, thick),
        blew: (car, center, blast) => this.#onCarBlown(car, center, blast),
        fell: at => this.#cues.worn(at),
        spared: car => this.#race !== null && this.#world.driving.riders(car).some(seat => this.#race?.isSafe(seat)),
      },
      stock,
      driving: {
        // In a race everyone drives the one it's run in, whoever has it.
        may: make => DEV.options.drive || make === this.#racer || inStock(this.#seat.profile.stock, "vehicle", make),
        crashed: (_, { at, speed }) => this.#cues.crunched(at, Math.min(1, speed / SETTINGS.cars.crash.worst)),
        walkers: (at, reach) => this.#inTheWay(at, reach),
        ranInto: (who, blow) => this.#onRunOver(who, blow),
      },
      stocks: seat => this.#stockFor(seat),
      harbor: this.#choice.mode === "escape",
      arena: this.#versusMode ? { players: this.#players, place: this.#choice.match.place } : null,
      racer: this.#racer,
    });

    // Told how the town grows, it only grows as it's told.
    world.follow(this.#turn.follows ? [] : null);
    this.#getaway?.dispose();
    this.#getaway = world.harbor && new Getaway(this, world.harbor, this.#turn, {
      puff: at => this.#feedback.chugged(at),
      wash: at => this.#feedback.washed(at),
      boss: () => this.#sendBoss(),
      warm: () => this.#cues.engineWarm(),
      off: () => this.#castOff(),
    });

    return world;
  }

  /**
   * Gives the town its seed's weather, or the one dev mode asks for.
   */
  #turnSky(): void {
    this.#weather = WEATHERS[DEV.options.weather ?? weatherOf(this.#seed.value)];
    this.#effects.wet = this.#weather.rain > 0;
  }

  /**
   * Starts a run as the player picked, once its art is in: on the town behind the menu, refitted for
   * that survivor, unless it isn't the town wanted, which is built first.
   *
   * @param engine The engine object
   * @param choice Who to play as, and how
   * @param loaded The seed loaded, or `null` for a random town
   * @param daily The day whose daily run it is, or `null` for any other
   */
  #choose(engine: Engine, choice: TRunChoice, loaded: TSeed | null, daily: TNullable<string> = null): void {
    this.#ready(choice, (able) => {
      const moved = loaded?.value !== this.#loaded?.value;

      this.#loaded = loaded;
      this.#linked = loaded === this.#linked ? null : this.#linked;
      this.#daily = daily;
      this.#choice = able;

      // Another seed, or something unlocked since this town was built, builds another.
      if (moved || this.#stocked !== this.#stockKey) {
        this.#restart(engine);
      }
      else {
        this.#refit(engine);
      }
    });
  }

  /**
   * Loads all the art a run needs, which the menu shows, then starts it. Without the zombies' art there's
   * no run, and the menu says to try again.
   *
   * @param choice Who to play as, and how
   * @param start Starts the run, as whoever's art loaded
   */
  #ready(choice: TRunChoice, start: (able: TRunChoice) => void): void {
    // Pressed again while it loads, the first press goes on.
    if (this.#starting) {
      return;
    }

    const own = this.#profileFor(choice.survivor, stockOf(this.#progress));
    const company = this.#dev?.mode.company(own) ?? null;

    void this.#fetch([own, ...company?.profiles.filter(isDefined) ?? []]).then((loaded) => {
      if (loaded) {
        // A body that won't load leaves the run to Sam, who loads with the game.
        this.#company = company;
        // Nothing's left out of a run played alone, whatever the last room left out.
        start({ ...choice, survivor: loaded[0] === true ? choice.survivor : "sam", off: [] });
      }
    });
  }

  /**
   * Loads all the art a run needs, which the menu shows.
   *
   * @param profiles What everyone in it brings
   * @returns Whether each one's body loaded, or `null` when there's no run: it was called off, or the
   * zombies' art wouldn't load
   */
  async #fetch(profiles: readonly TProfile[]): Promise<TNullable<readonly boolean[]>> {
    const starting = new AbortController();
    const { signal } = starting;
    const runners = profiles.map(runnerOf);
    const showProgress = (share: number): void => {
      this.#menu.loading = share;
    };

    this.#starting = starting;

    const { survivors, horde } = await loadRun(runners, showProgress, signal);

    // The player went back, or picked someone else, while it loaded.
    if (signal.aborted) {
      return null;
    }

    this.#stopStarting();

    if (!horde) {
      this.#menu.loading = "failed";

      return null;
    }

    return survivors;
  }

  /**
   * Builds what the menu asks of the rooms players gather in.
   *
   * @param engine The engine object
   * @returns It
   */
  #roomActions(engine: Engine): TRoomActions {
    // Who they play as is no business of the room's.
    const setupOf = ({ mode, threat, match, car, off }: TRunChoice, seed: string): TSetup => ({ mode, threat, seed, match, car, off });

    return {
      open: (choice, seed) => {
        this.#guise = choice.survivor;
        this.#together.open(setupOf(choice, seed));
      },
      join: (code, choice) => {
        this.#guise = choice.survivor;
        this.#together.join(code);
      },
      change: (choice, seed) => {
        this.#guise = choice.survivor;
        this.#together.play();
        this.#together.plan(setupOf(choice, seed));
      },
      start: () => {
        if (lacksRivals(this.#together.gathering)) {
          this.#feedback.sound("denied");
        }
        // Pressed again while it loads, the first press goes on.
        else if (!this.#starting) {
          this.#together.start();
        }
      },
      jumpIn: () => {
        if (!this.#starting) {
          this.#together.jumpIn();
        }
      },
      gather: () => {
        this.#leave();
        this.#restart(engine, "title");
        this.#menu.show("lobby");
      },
      look: () => this.#together.look(),
      meet: (kind, choice) => {
        this.#guise = choice.survivor;
        this.#together.meet(kind);
      },
      leave: () => {
        this.#stopStarting();
        this.#together.leave();
        markRoom(null);
        this.#menu.show("title");
      },
    };
  }

  /**
   * Goes into the room the page's link leads to, if it leads to one, or back to the strangers the player was with as
   * the page was loaded again.
   */
  #followLink(): void {
    const code = readRoom(window.location.search);

    if (this.#together.able && isDefined(code)) {
      this.#menu.enter(code);
    }
    else if (this.#together.resume()) {
      this.#menu.show("lobby");
    }
  }

  /**
   * Shows what changed about the room the player is in. The page keeps the way back in, should it be refreshed.
   */
  #gather(): void {
    const { here, gathering } = this.#together;

    // Whoever is in the room is about to be in a run, so what they look like downloads behind the menu, or the run.
    for (const { survivor } of gathering?.members ?? []) {
      void fetchRunner({ survivor, companion: null });
    }

    if (!here || gathering) {
      markRoom(gathering?.code ?? null);
    }

    this.#menu.gather();
  }

  /**
   * Goes on with the run in place as another device decides it from now on, or this one does. Whoever decided it so
   * far is gone, or the way there was lost for a while.
   *
   * @param party Those who play it, by what's known of them here
   */
  #carryOn(party: TCompany): void {
    this.#company = party;
    this.#turn.follows = party.follows;
    this.#turn.lags.length = 0;
    this.#tellAll();

    if (!party.follows) {
      this.#lead();
      // Someone may have dropped out before this player came along, who was never shown here.
      party.profiles.forEach((profile, id) => profile && !this.#seatsAs(id, profile) && this.#cast(id, profile));
    }

    this.#card = null;
    party.begin(this.#stage);
    this.#backstage.check();
  }

  /**
   * Has what was only shown here as another device decided it live here from now on.
   */
  #lead(): void {
    const { round } = this.#run.rounds;
    const { choices } = this.#card ?? this.#stint;
    const plan = this.#plan(Math.max(this.#roundNumber, 1));
    const { speedFactor } = plan;

    if (this.#outside) {
      this.#enter();
    }

    this.#told = 1;
    this.#world.follow(null);
    this.#seats.forEach(({ goals }) => goals.lead(round));
    // Someone who went just before that may still be told to be in a car.
    this.#seats.filter(({ away }) => away).forEach(({ id }) => this.#world.driving.vacate(id));
    // Whoever ran the game so far never answered what the player last did about their cards, so those are theirs again.
    this.#stint.choices = choices;
    this.#deal();

    // Those too far off to have been shown come at them anew.
    for (let left = this.#horde.lead(speedFactor); left > 0; left--) {
      const kind = pickKind(Math.max(round, 1), this.#random, this.#run.cast);

      this.#horde.spawn(kind, this.#healthOf(kind, plan), speedFactor);
    }
  }

  /**
   * The run ended while the player was away from it: there's nothing to go back to.
   */
  #missed(): void {
    this.#stopStarting();
    this.#cutShort("ended");
  }

  /**
   * The room is gone from around the player: a run going on ends there, with all they earned in it.
   *
   * @param why Why
   */
  #cutOff(why: TApart): void {
    this.#stopStarting();
    markRoom(null);

    this.#cutShort(why);
    this.#menu.gather();
  }

  /**
   * Ends a run with others that's going on, as it can't go on for this player.
   *
   * @param why Why not
   */
  #cutShort(why: TApart | "ended"): void {
    if (this.#live && this.#running) {
      this.#cut = why;
      this.#end(this.engine);
    }
  }

  /**
   * Starts a run with others, once all the art it needs is there.
   *
   * @param engine The engine object
   * @param muster The run
   * @returns Whether it started, rather than was called off or couldn't be shown
   */
  async muster(engine: Engine, muster: TMuster): Promise<boolean> {
    const { party, seed, mode, threat, match, car, off } = muster;
    const { profiles, here } = party;

    this.#stopStarting();

    const loaded = await this.#fetch(profiles.filter(isDefined));

    if (!loaded) {
      // Without what it needs, there's no being in a run the others start.
      if (this.#menu.loading === "failed") {
        this.#together.part("art");
      }

      return false;
    }

    // Whatever they earned in a run this one takes the place of is theirs.
    this.#leave();
    this.#company = party;
    this.#loaded = seed;
    this.#daily = null;
    this.#choice = { survivor: profiles[here]?.survivor ?? this.#choice.survivor, mode, threat, match, car, off };
    this.#players = match.players;
    this.#restart(engine);
    this.#backstage.check();

    return true;
  }

  /**
   * Forgets the run being started, whose art may still be loading.
   */
  #stopStarting(): void {
    this.#starting?.abort();
    this.#starting = null;
    this.#menu.loading = null;
  }

  /**
   * Readies a fresh run on the town as it stands, for the survivor picked: the player, their
   * weapons and the run's score start over, and the survivor's benefits apply once.
   *
   * @param engine The engine object
   */
  #refit(engine: Engine): void {
    this.#defenses.reset();
    this.#begin();
    this.#setPhase(engine, "playing");
    this.#cues.deployed(this.#run.modifier);
  }

  /**
   * Starts everyone over, where the town starts: what they carry, how they are and what the run comes to for
   * them.
   */
  #begin(): void {
    const company = this.#company;

    this.#takePart();
    this.#faceOff();
    this.#seatAll(company?.live ? company.profiles : [this.#brought, ...company?.profiles.slice(1) ?? []]);
    this.#outside = company?.live === true && company.follows && company.late;
    this.#newcomers.clear();
    this.#enrolling.clear();
    this.#tellAll();
    this.#run = createRun();
    this.#cut = null;
    this.#card = null;
    this.#told = 1;

    // In a match they start far apart, and the same everywhere, before anyone's told a thing.
    const places = this.#versus?.starts(seededRandom(mixSeed(this.#seed.value, START_SALT)));
    const starts = this.#level.startsFor(this.#seats.length);

    this.#each(seat => this.#startOver(seat, places?.get(seat.id) ?? starts[seat.id]));
    this.#race = this.#setUpRace();
    this.#horde.road = this.#race;
    this.#race?.line();
    this.#seatRiders(0);
    this.#rig.track(this.#player.pos, ZERO);
    this.#arm();
    company?.begin(this.#stage);
  }

  /**
   * Sets the players against each other in a match, and in a run has nothing of theirs do any of them harm.
   */
  #faceOff(): void {
    const { traps, carrying } = this.#world;
    const versus = this.#setUpMatch();

    this.#versus = versus;
    this.#rivals = versus
      ? new Rivals({
          turn: this.#turn,
          level: this.#level,
          seats: () => this.#crew,
          foes: (one, other) => versus.foes(one, other),
        }, {
          wounded: (player, wound) => {
            const { travel } = wound;

            this.#cues.wound(player, wound);

            if (travel) {
              this.#turn.as(player.seat, () => this.#cues.struck(travel));
            }
          },
          blamed: (player, amount, means) => {
            this.#ability.feed(amount / MATCH_CHARGE.dealt);
            versus.blame(player.seat, amount, means);
          },
          burning: player => this.#cues.burning(player),
        })
      : null;

    for (const works of [this.#bullets, this.#explosives, traps, carrying]) {
      works.rivals = this.#rivals;
    }
  }

  /**
   * The mode of the match being played, as there's none to play alone.
   *
   * @returns The mode, or `null` in a run, and over the title
   */
  get #versusMode(): TNullable<TVersusId> {
    const { mode } = this.#choice;

    return this.#live && isVersus(mode) ? mode : null;
  }

  /**
   * Sets up the match that's about to be played, if it's one.
   *
   * @returns It, or `null` for a run
   */
  #setUpMatch(): TNullable<Versus> {
    const { match: { pairing } } = this.#choice;
    const mode = this.#versusMode;

    if (!mode) {
      return null;
    }

    return new Versus({
      turn: this.#turn,
      rules: VERSUS_RULES[mode],
      pairing,
      from: (this.#company?.profiles ?? [this.#brought]).flatMap((profile, seat) => (profile ? [seat] : [])),
      seats: () => this.#crew,
      zombies: () => this.#horde.zombies.map(({ pos }) => pos),
      spots: () => this.#world.spots,
      grid: () => this.#level.data.grid,
      random: this.#random,
    }, {
      fell: fall => this.#takenOut(fall),
      back: () => this.#backIn(),
      wage: wage => this.#each(() => this.#gain(wage)),
      turned: event => this.#turned(event),
    });
  }

  /**
   * The make of car a race is run in.
   *
   * @returns It, or `null` in any other mode
   */
  get #racer(): TNullable<TVehicleId> {
    const { mode, car } = this.#choice;

    return mode === "race" ? car : null;
  }

  /**
   * Sets up the race that's about to be run, if it's one, through the town built for it.
   *
   * @returns It, or `null` for any other mode
   */
  #setUpRace(): TNullable<Race> {
    const { course, cars, driving } = this.#world;
    const make = this.#racer;

    return course && make
      ? new Race({
          turn: this.#turn,
          course,
          make,
          tier: this.#threat,
          cars,
          driving,
          seats: () => this.#crew,
          returns: () => this.#crowded,
          clear: ground => this.#level.groundClear(ground, this.#world.fixtures),
          now: () => this.#run.seconds,
        }, {
          off: () => {
            this.#run.titledAt = this.#run.seconds;
            this.#cues.roundStarted(true);
          },
          passed: (passed, gained, pay) => this.#onGate(passed, gained, pay),
          back: guard => this.#onBack(guard),
        })
      : null;
  }

  /**
   * Has a racer have what getting through a checkpoint brings them: its points, a car as good as new with its tank full, and some of
   * their health.
   *
   * @param passed How many that makes
   * @param gained The seconds it put on the clock
   * @param pay The points it pays
   */
  #onGate(passed: number, gained: number, pay: number): void {
    const { driving } = this.#world;
    const riding = driving.riding();

    this.#gain(pay);
    this.#heal(this.#player.health.max * RACE.heal);

    if (riding) {
      driving.overhaul(riding.ride.id);
    }

    // Every leg opens a fresh allowance of power-ups, as a round does.
    if (gained > 0) {
      this.#powerUps.newRound();
    }

    this.#cues.gate(this.#player.pos, passed, gained);
  }

  /**
   * Has a racer who's back at a checkpoint on their feet again, if they were down, with whatever's about
   * thrown back.
   *
   * @param guard How long nothing harms them, in seconds
   */
  #onBack(guard: number): void {
    const { player } = this.#seat;
    const at = this.#world.driving.aboard()?.at ?? player.pos;
    const { radius, damage, push } = REVIVE;

    this.#dropAll();

    if (player.dead) {
      rise(this.#seat, 1, guard);
    }
    else {
      player.shield(guard);
    }

    this.#shockwave({ x: at.x, y: at.y }, radius, damage, push);
    this.#cues.returned({ x: at.x, y: at.y });
  }

  /**
   * Counts out the last seconds before a race is on, and before its time is up. Every device does for itself, by what it
   * was told.
   *
   * @param race The race
   */
  #countOut(race: Race): void {
    const { state: { phase, timer } } = race;

    this.#tick(phase === "over" ? null : timer, phase === "on");
  }

  /**
   * Counts a clock down a second at a time, out loud for its last few.
   *
   * @param left The seconds left on it, or `null` while there's nothing to count
   * @param on Whether it's how long something goes on for, rather than how long until it's on
   */
  #tick(left: TNullable<number>, on: boolean): void {
    const was = this.#second;
    const second = left === null ? null : Math.ceil(left);

    this.#second = second;

    if (second !== null && was !== null && second < was && second > 0 && second <= (on ? COUNTED.over : COUNTED.ready)) {
      this.#feedback.countdown();
    }
  }

  /**
   * Moves the match along, and ends it once it's over.
   *
   * @param engine The engine
   * @param versus The match
   * @param own The seconds that passed
   */
  #referee(engine: Engine, versus: Versus, own: number): void {
    versus.update(own);
    this.#callClock(versus);
    this.#crew.forEach(seat => (seat.loud = Math.max(0, seat.loud - own)));

    if (versus.on) {
      this.#each(({ ability, player }) => ability.feed(player.dead ? 0 : MATCH_CHARGE.trickle * own));
    }

    if (versus.state.phase === "over") {
      this.#end(engine);
    }
  }

  /**
   * Calls out what a match's clock comes to: the last seconds before it's on, its last minute, and its last
   * seconds. Every device does for itself, by the clock it was told.
   *
   * @param versus The match
   */
  #callClock(versus: Versus): void {
    const { on, left, state: { phase, timer } } = versus;
    const was = this.#second ?? 0;

    this.#tick(phase === "ready" ? timer : on ? left : null, on);

    if (on && was > LAST_MINUTE && (this.#second ?? Infinity) <= LAST_MINUTE) {
      const { ahead, rules: { paired } } = versus;
      const leader = this.#crew.find(({ id }) => versus.tally(id).side === ahead);

      // The score of two sides is up all along.
      this.#feedback.lastMinute(paired ? null : !leader ? t("Nobody's in the lead") : leader.id === this.#turn.here ? t("You're in the lead") : t("{name} is in the lead", { name: survivorName(...this.#whoIs(leader)) }));
    }
  }

  /**
   * Has everyone know who fell and to whom, in the turn of whoever did, and pays those who had a hand in it.
   *
   * @param fall How they fell
   */
  #takenOut(fall: TFall): void {
    const { seat, by, means, helped, leader } = fall;
    const { x, y } = this.#player.pos;
    const { kill, assist, leader: bounty } = MATCH_POINTS;
    const who = this.#who;

    // They leave something for whoever's there, and it's not always whoever did it.
    this.#pickups.drop([{ kind: "ammo", amount: 1 }, { kind: "syringe", amount: 1 }], { x, y });
    this.#rivals?.douse(seat);
    this.#cues.slain(by, seat, means);
    this.#cues.takenOut();

    if (by !== null) {
      this.#turn.as(by, () => {
        this.#gain(kill + (leader ? bounty : 0));
        this.#perks.killed();
        this.#cues.tookOut(who, leader);

        if (this.#perks.killHeal > 0) {
          this.#heal(this.#perks.killHeal * MATCH.feast);
        }
      });
    }

    for (const helper of helped) {
      this.#turn.as(helper, () => this.#gain(assist));
    }
  }

  /**
   * Has a player back in a match, as they were but whole.
   */
  #backIn(): void {
    this.#player.secondWind ||= this.#perks.owns("secondWind");
    this.#cues.returned(this.#player.pos);
  }

  /**
   * Has everyone know how the match goes on, and clears the field for its next round.
   *
   * @param event What's next
   */
  #turned(event: TMatchEvent): void {
    const { round, winner, final } = this.#versus?.state ?? createMatch();

    this.#run.titledAt = this.#run.seconds;

    switch (event) {
      case "begun":
        this.#cues.roundStarted(round === 1);
        break;

      case "won":
        this.#rivals?.douse();
        this.#each(({ id }) => {
          const won = this.#versus?.tally(id).side === winner;

          if (final) {
            this.#cues.ended(won);
          }
          else {
            this.#cues.roundSettled(won);
          }
        });
        break;

      case "again":
        this.#horde.reset();
        this.#bullets.reset();
        this.#explosives.reset();
        break;

      case "over":
        break;
    }
  }

  /**
   * Starts one player over: what they carry, how they are and what the run comes to for them.
   *
   * @param seat Their seat
   * @param tile Where they stand, or nothing for where the town starts
   */
  #startOver(seat: Seat, tile: TTile = this.#level.data.playerSpawn): void {
    seat.arsenal.reset(seat.profile.stock);
    seat.player.reset(this.#level.data.grid, tile);
    // The town grows from there, till they tell what they see of it.
    seat.view = viewAround(seat.player.pos, this.camera.viewport);
    seat.stint = createStint();
    seat.pack.forget();
    seat.inReach = null;
    seat.standing = UP;
    seat.helping = null;
    seat.eager = false;
    seat.calling = null;
    seat.special = null;
    seat.grateful = 0;
    seat.loud = 0;
  }

  /**
   * Takes this device's part in the run: whose player is played here, and whether it says how the run goes or
   * is told.
   */
  #takePart(): void {
    const company = this.#company;

    this.#turn.here = company?.here ?? 0;
    this.#turn.seat = this.#turn.here;
    this.#turn.follows = company?.follows === true;
    this.#turn.lags.length = 0;
  }

  /**
   * What whoever else is in the run plays in: all this device tells of the game, or shows as it's told.
   *
   * @returns It
   */
  get #stage(): TStage {
    const { shared, own } = runLedger({
      turn: this.#turn,
      run: () => this.#run,
      seats: this.#seats,
      perks: () => this.#world.perks,
      dealt: () => this.#deal(),
      enroll: (seat, profile) => this.#enroll(seat, profile),
      dismiss: seat => this.#dismiss(seat),
    });
    const told: TToldStage = {
      cues: this.#cueStage,
      seats: this.#seats,
      horde: this.#horde,
      bullets: this.#bullets,
      explosives: this.#explosives,
      pickups: this.#pickups,
      alight: way => this.#alight(way),
      react: reaction => this.#hud.react(reaction),
      mark: critical => this.#crosshair.hit(true, critical),
    };

    return {
      turn: this.#turn,
      seats: this.#seats,
      horde: this.#horde,
      driving: this.#world.driving,
      ledger: {
        // The town comes first, as the rest stands in it.
        shared: new Map([
          ...this.#world.ledger,
          ["pieces", this.#building.ledger],
          ["hammers", this.#building.hammers],
          ["defenses", this.#defenses.ledger],
          ["hands", this.#defenses.inHands],
          ["pools", this.#effects.ledger],
          ["mines", this.#explosives.ledger],
          ["pickups", this.#pickups.ledger],
          ["powers", this.#powerUps.ledger],
          ...(this.#getaway ? [["boat", this.#getaway.ledger] as const] : []),
          ...(this.#versus?.ledger ?? []),
          ...(this.#race?.ledger ?? []),
          ...shared,
        ]),
        own,
      },
      speed: () => this.#worldSpeed,
      over: () => this.#run.over,
      healthOf: kind => this.#healthOf(kind, this.#plan(Math.max(this.#roundNumber, 1))),
      play: cue => playTold(told, cue),
      show: (look, seconds) => this.#showSeat(look, seconds),
      heel: (looks, seconds) => this.#showPets(this.#own, looks, seconds),
      nudge: to => this.#nudge(to),
      leapt: () => this.#findOwn(),
      entered: () => this.#enter(),
      settled: () => !this.#world.growing,
      admit: async (seat, profile, anew, still) => this.#admit(seat, profile, anew, still),
    };
  }

  /**
   * What cues are played with when there are others in the run.
   *
   * @returns It
   */
  get #cueStage(): TCueStage {
    return {
      feedback: this.#feedback,
      turn: this.#turn,
      at: seat => this.#seats[seat]?.player.pos ?? ZERO,
      sees: at => circleTouchesBox(at, NEARBY, this.camera.viewport),
    };
  }

  /**
   * Shows a player as the device that runs the game tells of them. Of this device's own, only whether they're
   * up, down or out is told this way.
   *
   * @param look What they look like
   * @param seconds The frame time
   */
  #showSeat(look: TPlayerLook, seconds: number): void {
    const { [look.seat]: seat } = this.#seats;

    // What they looked like a moment ago still comes in after word that they left.
    if (!seat || seat.away) {
      return;
    }

    // Only a teammate's help takes someone from down to up with some of it done.
    if (look.standing === "up" && seat.standing.state === "down" && seat.standing.helped > 0) {
      seat.grateful = GRATEFUL;
    }

    // A trigger held through getting back up doesn't fire, here as on the device that runs the game.
    seat.triggerSpent ||= seat.standing.state !== "up" && look.standing === "up";
    seat.player.burning = look.burning;
    seat.loud = look.loud ? 1 : 0;
    seat.standing = look.standing === "down" ? { state: "down", bleed: look.bleed, helped: look.helped } : { state: look.standing, due: look.due };

    if (seat.id === this.#turn.here) {
      return;
    }

    this.#turn.as(seat.id, () => {
      const { player, stint } = seat;
      const before = { x: player.pos.x, y: player.pos.y };

      player.mimic(look, seconds);
      stint.aim = wayOf(look.facing);

      this.#showPets(seat, look.pets, seconds);

      if (!player.dead && !this.#carried) {
        this.#walked(before);
      }

      this.#hold(seconds);
    });
  }

  /**
   * Shows those who came along with a player as the device that runs the game tells of them, but on a car, which has
   * them wherever it's shown.
   *
   * @param seat The player's seat
   * @param looks What they look like
   * @param seconds The frame time
   */
  #showPets(seat: Seat, looks: readonly TPetLook[], seconds: number): void {
    seat.pack.mimic(looks, isDefined(this.#world.driving.riding(seat.id)), seconds);
  }

  /**
   * Moves the player toward where they should be, around whatever is in the way.
   *
   * @param to Where they should be
   * @returns Where they came to stand
   */
  #nudge(to: TVec): TVec {
    const { pos } = this.#player;
    const { x, y } = slideCircle(this.#level.grid("player"), pos, to, SETTINGS.player.radius, this.#blocksNear(pos));

    pos.setTo(x, y);

    return { x, y };
  }

  /**
   * Tells whoever else is in the run of something they'd not see or feel otherwise.
   *
   * @param id What
   * @param about What about it
   */
  #pass(id: TFlight["id"], about: readonly unknown[]): void {
    this.#tell({ id, seat: this.#turn.seat, about, foretold: this.#turn.foretold });
  }

  /**
   * Tells whoever else is in the run of something, on the device that runs the game.
   *
   * @param told What
   */
  #tell(told: TCue | TFlight): void {
    if (this.#company && !this.#company.follows) {
      this.#company.tell(told);
    }
  }

  /**
   * Has everything that happens told to whoever else is in the run, and only the player's own doings felt.
   * Alone, it all goes straight to the screen and the speakers.
   */
  #tellAll(): void {
    this.#feedback.together = this.#crowded;
    this.#cues = this.#crowded ? relayCues(this.#cueStage, cue => this.#tell(cue)) : this.#feedback;
  }

  /**
   * Seats everyone who plays, with what each brings, and has those no longer there leave.
   *
   * @param profiles What each brings, by seat, with nothing where no one sits
   */
  #seatAll(profiles: readonly TNullable<TProfile>[]): void {
    for (const { player, pack } of this.#seats.splice(profiles.length)) {
      pack.leave();
      this.remove(player);
    }

    for (const [id, profile] of profiles.entries()) {
      const seat = this.#seatAt(id);

      if (profile) {
        seat.profile = profile;
        this.#appear(seat);
      }
      else {
        this.#vanish(seat);
      }
    }
  }

  /**
   * Finds a seat, and sets up those up to it that aren't there yet, with no one in them.
   *
   * @param id Which
   * @returns The seat
   */
  #seatAt(id: number): Seat {
    while (this.#seats.length <= id) {
      const next = this.#seats.length;
      const added = this.#sit(next, this.#embody(next));

      this.#seats.push(added);
      this.#vanish(added);
    }

    const { [id]: seat } = this.#seats;

    invariant(seat, `There's no seat ${id}`);

    return seat;
  }

  /**
   * Has someone be there: everyone sees them, and the run counts on them.
   *
   * @param seat Their seat
   */
  #appear(seat: Seat): void {
    seat.away = false;
    seat.player.graphics.isVisible = true;
    // Their body may only have loaded since they got the seat.
    seat.player.wear(survivorBody(seat.profile.survivor));
    seat.arsenal.rivals = this.#rivals;
    seat.ability.rivals = this.#rivals;
  }

  /**
   * Has someone be gone, as if they never were, but for their seat, which stays as it is for them to come back to.
   *
   * @param seat Their seat
   */
  #vanish(seat: Seat): void {
    const { player, pack } = seat;

    seat.away = true;
    seat.helping = null;
    seat.eager = false;
    seat.calling = null;
    seat.special = null;
    seat.orders = [];
    seat.asked = STILL;
    player.graphics.isVisible = false;
    player.dismount();
    pack.rest();
  }

  /**
   * Has whoever a player brought along by their side.
   */
  #joined(): void {
    const { profile, pack, player } = this.#seat;
    const along = companionOf(profile.stock);

    // One whose art didn't load stays home.
    pack.join(along && CompanionArt[along].image.isLoaded ? along : null, player.pos);
  }

  /**
   * Checks who's still there of those who play on devices of their own: whoever is gone vanishes from the run,
   * and whoever turns up comes into it. One whose connection only stalls can't look out for themselves, so
   * nothing harms them until it's back or they're taken for gone.
   *
   * @param company Who tells
   */
  #callRoll(company: THostParty): void {
    for (const seat of this.#seats) {
      const there = company.there(seat.id);

      if (there && seat.away && !this.#closing) {
        this.#comeIn(seat);
      }
      else if (!there && !seat.away) {
        this.#goOut(seat);
      }
      // In a match that would make going quiet a way not to be hurt.
      else if (this.#unheard(seat.id) && !this.#versus) {
        seat.player.shield(TROUBLE_GUARD);
      }
    }
  }

  /**
   * Whether there has been no word from a player on a device of their own for longer than any connection should
   * take, or for a guest, from the host.
   *
   * @param seat Their seat
   * @returns Whether there hasn't
   */
  #unheard(seat: number): boolean {
    return this.#live && (this.#company?.silence(seat) ?? 0) > TROUBLE_MS;
  }

  /**
   * Whether the run is as good as over, with no more sense in coming into it.
   *
   * @returns Whether it is
   */
  get #closing(): boolean {
    return this.#run.over || this.#run.lost || this.#sailing || this.#versus?.state.final === true;
  }

  /**
   * Has someone come into the run while it's on, beside a teammate, one who's up if anyone is. Someone who was
   * down when they went is where they fell.
   *
   * @param seat Their seat
   */
  #comeIn(seat: Seat): void {
    const { id, player, profile } = seat;
    const [mate] = this.#standing;
    const defense = this.#broughtAlong(profile);
    const anew = this.#newcomers.delete(id);

    this.#appear(seat);
    this.#turn.as(id, () => {
      if (this.#versus) {
        this.#versus.admit(seat, anew);
      }
      else if (this.#race) {
        this.#race.admit(anew);
      }
      else if (mate && !player.dead) {
        this.#standBy(mate);
        player.shield(SETTINGS.crew.downs.guard);
      }

      // Whoever goes on as they were has those with them as they left them.
      if (anew || !seat.pack.resume(player.pos)) {
        this.#joined();
      }

      this.#cues.came(player.pos, this.#who);

      if (anew && defense) {
        this.#deploy(defense);
      }
    });
  }

  /**
   * Has the player turn up beside a teammate, each on a side of their own so no one stands in anyone else.
   *
   * @param mate The teammate, on the boat or in a car perhaps, which no one turns up on
   */
  #standBy(mate: Seat): void {
    const side = (this.#turn.seat / MOST_SEATS) * Math.PI * 2;
    const { x, y } = this.#getaway?.pierOf(mate.id) ?? this.#world.driving.beside(mate.id) ?? mate.player.pos;

    this.#player.pos.setTo(x, y);
    this.#nudge({ x: x + Math.cos(side) * BESIDE, y: y + Math.sin(side) * BESIDE });
  }

  /**
   * Lets fall whatever the player has in their hands.
   */
  #dropAll(): void {
    const { pos } = this.#player;

    this.#world.carrying.drop(pos);
    this.#defenses.drop(pos, this.#defenseStrength);
    this.#getaway?.drop(pos);
  }

  /**
   * Has someone go from the run while it's on, leaving behind what was in their hands, and their place on the boat or
   * in a car.
   *
   * @param seat Their seat
   */
  #goOut(seat: Seat): void {
    this.#turn.as(seat.id, () => {
      this.#dropAll();
      this.#stepOff();
      this.#world.driving.vacate(seat.id);

      if (this.#building.active) {
        this.#building.leave();
      }

      this.#cues.went(this.#who);
    });
    // Whoever takes their seat next isn't the one who's on fire.
    this.#rivals?.douse(seat.id);
    this.#vanish(seat);
  }

  /**
   * Readies a seat for someone who comes into the run while it's on. They aren't there until their own device has
   * caught up with it.
   *
   * @param id Which seat
   * @param profile What they bring
   * @param anew Whether they start out in the run, and don't go on as they were
   * @param still Whether they're still coming
   * @returns Whether they can come in: not into a run that's as good as over
   */
  async #admit(id: number, profile: TProfile, anew: boolean, still: () => boolean): Promise<boolean> {
    const run = this.#run;

    await loadRunner(runnerOf(profile));

    if (!still() || this.#run !== run || this.#closing) {
      return false;
    }

    const seat = this.#seatAt(id);

    if (!seat.away) {
      this.#goOut(seat);
    }

    if (anew) {
      const { share, most } = SETTINGS.crew.late;
      const { rounds: { phase, round } } = this.#run;
      const crew = this.#crew;
      const earned = crew.reduce((all, { stint: { score, given } }) => all + score.earned - given, 0);

      this.#cast(id, profile);
      this.#newcomers.add(id);
      this.#turn.as(id, () => {
        if (this.#versus) {
          return;
        }

        // Everyone else had the rounds so far to get what the ones ahead take.
        this.#stint.lent = Math.min(most, Math.floor((share * earned) / Math.max(1, crew.length) / 10) * 10);
        this.#gain(this.#stint.lent);
        this.#stint.given = this.#stint.score.earned;
        this.#stint.skipped = phase === "break" ? round : Math.max(0, round - 1);
      });
    }

    return true;
  }

  /**
   * Takes in someone the host tells is in the run, once what they look like has loaded.
   *
   * @param id Their seat
   * @param profile What they bring
   * @returns Whether they're in it here too
   */
  #enroll(id: number, profile: TProfile): boolean {
    if (id === this.#turn.here) {
      return true;
    }

    const seat = this.#seatAt(id);

    // Whoever had the seat went, and this one came, between two tellings.
    if (!seat.away && !this.#seatsAs(id, profile)) {
      this.#vanish(seat);
    }

    if (seat.away) {
      const coming = this.#enrolling.get(id);

      if (coming?.survivor !== profile.survivor) {
        const next = { survivor: profile.survivor, ready: false };

        this.#enrolling.set(id, next);
        void loadRunner(runnerOf(profile)).then(() => {
          next.ready = true;
        });
      }

      if (!coming?.ready) {
        return false;
      }

      this.#enrolling.delete(id);
      this.#cast(id, profile);
      this.#appear(seat);
      this.#turn.as(id, () => this.#joined());
    }

    return true;
  }

  /**
   * Checks who has a seat, or had it last.
   *
   * @param id The seat
   * @param profile What they'd have brought
   * @returns Whether it's them
   */
  #seatsAs(id: number, profile: TProfile): boolean {
    return sameValue(sentProfile(this.#seatAt(id).profile), sentProfile(profile));
  }

  /**
   * Has someone else have a seat, with nothing but what they bring.
   *
   * @param id The seat
   * @param profile What they bring
   */
  #cast(id: number, profile: TProfile): void {
    const seat = this.#seatAt(id);

    seat.profile = profile;
    this.#turn.as(id, () => {
      this.#world.box.restock(profile.stock);
      this.#startOver(seat);
      this.#outfit();
    });
  }

  /**
   * Has someone the host tells is gone from the run be gone here too.
   *
   * @param id Their seat
   */
  #dismiss(id: number): void {
    const { [id]: seat } = this.#seats;

    if (seat && id !== this.#turn.here) {
      this.#vanish(seat);
    }
  }

  /**
   * Has the screen be where this device's player is at once, rather than travel there.
   */
  #findOwn(): void {
    const { pos } = this.#own.player;

    this.#rig.track(pos, ZERO);
    this.#rig.snap();
    // The town grows by what's in view before the camera gets to follow, and not where it was left.
    this.camera.pos = pos.clone();
    this.camera.updateViewport();
  }

  /**
   * Starts this device's player off in a run that was on already: only what they make of it from here on counts
   * for them, as whatever they had made before was counted then.
   */
  #enter(): void {
    const { stint } = this.#own;
    const startedAt = Date.now() - this.#run.seconds * 1000;

    this.#outside = false;
    stint.given = stint.score.earned;
    stint.counted = stint.stats;
    stint.checked = stint.stats;
    // Back in a run they were cut off from, it stays the one run on the leaderboard.
    stint.recordedAt = this.#progress.records.find(record => isShared(record) && record.seed === this.#seed.text && record.at >= startedAt)?.at ?? null;
    this.#findOwn();
  }

  /**
   * Who the player is to the others.
   *
   * @returns It
   */
  get #who(): TWho {
    return this.#whoIs(this.#seat);
  }

  /**
   * Who anyone is to the others: who they play as, numbered where several play as the same one.
   *
   * @param seat Them
   * @returns It
   */
  #whoIs(seat: Seat): TWho {
    const { survivor } = seat.profile;
    const same = this.#crew.filter(({ profile }) => profile.survivor === survivor);

    return [survivor, same.length > 1 && same.includes(seat) ? same.indexOf(seat) + 1 : null];
  }

  /**
   * What the player on this device brings to a run from their own progress.
   *
   * @returns It
   */
  get #brought(): TProfile {
    return this.#profileFor(this.#choice.survivor, this.#stock);
  }

  /**
   * What the player on this device brings to a run they pick from their own progress.
   *
   * @param survivor Who they play as
   * @param stock What they've unlocked
   * @returns It
   */
  #profileFor(survivor: TSurvivorId, stock: TStock): TProfile {
    return { survivor, rank: masteryOf(this.#progress.mastery[survivor] ?? 0).rank, boons: unlockedBoons(this.#progress), stock };
  }

  /**
   * Keeps the camera within the town as it stands.
   */
  #fitCamera(): void {
    const { left, top, right, bottom } = this.#world.extent;

    this.#bounds.target = new BoundingBox(left, top, right, bottom);
  }

  /**
   * Gets what a seat's player can buy in town. It's asked for as the town is built, before anyone takes
   * their seat in it.
   *
   * @param seat The seat
   * @returns The stock
   */
  #stockFor(seat: number): TStock {
    const company = this.#company;
    const brought = seat !== this.#turn.here || company?.live ? company?.profiles[seat] : null;

    return brought?.stock ?? this.#stock;
  }

  /**
   * Starts a fresh run.
   *
   * @param engine The engine object
   * @param phase Where the fresh run starts: playing, or on the title screen
   * @param seed The seed its town grows from, or `null` for a random one
   */
  #restart(engine: Engine, phase: TPhase = "playing", seed = this.#loaded): void {
    this.#company = phase === "title" ? null : this.#company;
    this.#takePart();
    // Every run builds its town afresh.
    this.#world.dispose();
    this.#world = this.#buildWorld(seed);
    this.#fitCamera();
    this.#horde.reset();
    this.#bullets.reset();
    this.#explosives.reset();
    this.#defenses.reset();
    this.#pickups.reset();
    this.#effects.reset();
    this.#feedback.reset();
    this.#powerUps.reset();
    this.#begin();
    this.#findOwn();
    this.#setPhase(engine, phase);

    if (phase === "playing") {
      this.#cues.deployed(this.#run.modifier);
    }
  }
}
