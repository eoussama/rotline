import type { TNullable } from "@eoussama/core";
import type { Actor, Engine, Vector } from "excalibur";
import type { Zombie } from "../actors/characters/zombie";
import type { TDefenseId } from "../content/defenses";
import type { TPerkId } from "../content/perks";
import type { TPowerUpId } from "../content/power-ups";
import type { TSurvivorId } from "../content/survivors";
import type { TBlast, TGunId, TMeleeId, TUpgradeId } from "../content/weapons";
import type { TStanding } from "../core/downs";
import type { TDropKind } from "../core/drops";
import type { TGrid, TTile } from "../core/grid";
import type { TWindow } from "../core/level";
import type { TBenchPick, TOwnedGun } from "../core/loadout";
import type { TOutcome } from "../core/modes";
import type { TPreferences } from "../core/preferences";
import type { TRandom } from "../core/random";
import type { TRoundState } from "../core/rounds";
import type { TScore } from "../core/scoring";
import type { TSeed } from "../core/seed";
import type { TOffer, TStation } from "../core/stations";
import type { TVec } from "../core/vec";
import type { TExplosion } from "../fx/fx";
import type { TAction, TFrameInput } from "../input/player-input";
import type { TInputSource } from "../input/sources";
import type { TBarricadeInReach } from "../systems/barricades";
import type { TCarryInReach } from "../systems/carrying";
import type { TChargeKind } from "../systems/explosives";
import type { TBoxInReach } from "../systems/mystery-box";
import type { TPerkInReach } from "../systems/perk-machines";
import type { TStationInReach } from "../systems/stations";
import type { TTrapInReach } from "../systems/traps";

import type { TBanner, TBossBar, THudPartner, TPicker, TPickerChoice } from "../ui/hud";
import type { TRunChoice } from "../ui/menu";
import { invariant, isDefined, tryCatch } from "@eoussama/core";

import { BoundingBox, LimitCameraBoundsStrategy, Scene, vec } from "excalibur";
import { Player } from "../actors/characters/player";
import { tierGlow } from "../art/tiers";
import { createSurvivorSkin, survivorBody } from "../art/wardrobe";
import { ELITES } from "../content/elites";
import { EVOLUTIONS } from "../content/evolutions";
import { EXPLOSIVES, GRENADE_THROW } from "../content/explosives";
import { MODE_RULES } from "../content/modes";
import { MODS } from "../content/mods";
import { PERK_EFFECTS, PERKS } from "../content/perks";
import { POWER_UPS } from "../content/power-ups";
import { SURVIVORS } from "../content/survivors";
import { lookOf, tierAt, tierColor, tierFor } from "../content/tiers";
import { MELEE, UPGRADES } from "../content/weapons";
import { isBoss, PROJECTILES, ZOMBIES } from "../content/zombies";
import { isLow } from "../core/ammo";
import { takePrize } from "../core/box";
import { setDownSpots } from "../core/carry";
import { middleOf, spreadZoom, strayed } from "../core/coop";
import { goDown, noneStanding, stepDown, UP } from "../core/downs";
import { rollDrops } from "../core/drops";
import { smoothDamp, zoomBy } from "../core/feel";
import { clock } from "../core/format";
import { createLevel } from "../core/fragment";
import { tileCenter } from "../core/grid";
import { blastDamage } from "../core/hazards";
import { inWindow } from "../core/level";
import { gunName, levelOf, modActiveGun, previewUpgrade, ranksOf, refillAll, spendExplosive, stockExplosive, takeGun } from "../core/loadout";
import { inSwing } from "../core/melee";
import { musicMood } from "../core/mix";
import { modeOutcome, timeLeft } from "../core/modes";
import { perkLoadout } from "../core/perks";
import { rollPowerUp } from "../core/power-ups";
import { seededRandom } from "../core/random";
import { bossFor, kindHealth, pickKind, rollElite, specialRound } from "../core/roster";
import { createRounds, roundPlan, startEarly, stepRounds } from "../core/rounds";
import { createScore, earlyBonus, multiplier, scoreEarly, scoreKill, scorePickup, scoreRound, spend, tickScore } from "../core/scoring";
import { mixSeed, randomSeed, seedOf } from "../core/seed";
import { shellFlight } from "../core/shot";
import { useStation } from "../core/stations";
import { distance, length, normalize, sub, ZERO } from "../core/vec";
import { DEBUG } from "../debug";
import { CameraRig } from "../fx/camera-rig";
import { ChromaSplit } from "../fx/chroma-split";
import { Highlight } from "../fx/highlight";
import { PlayerInput } from "../input/player-input";
import { IDLE, leadPad, PadInput, ScriptedInput } from "../input/sources";
import { TouchSticks } from "../input/touch-sticks";
import { loadSurvivor, PortraitUrls } from "../resources";
import { SETTINGS } from "../settings";
import { Arsenal } from "../systems/arsenal";
import { Bullets } from "../systems/bullets";
import { Defenses } from "../systems/defenses";
import { Effects } from "../systems/effects";
import { Explosives } from "../systems/explosives";
import { Feedback } from "../systems/feedback";
import { Horde } from "../systems/horde";
import { Level } from "../systems/level";
import { Pickups } from "../systems/pickups";
import { PowerUps } from "../systems/power-ups";
import { loadPreferences, savePreferences } from "../systems/saved-preferences";
import { World } from "../systems/world";
import { Crosshair } from "../ui/crosshair";
import { Hud } from "../ui/hud";
import { Menu } from "../ui/menu";



/**
 * Whether the game is on its title screen, running, waiting for an upgrade pick at the bench,
 * paused or over.
 */
type TPhase = "title" | "playing" | "picking" | "paused" | "over";

/**
 * A screen driven by touch, such as a phone or tablet.
 */
const TOUCH_SCREEN = "(pointer: coarse)";

/**
 * The longest frame simulated at once, so a stall (such as a background tab) cannot teleport anything.
 */
const MAX_FRAME_SECONDS = 0.05;

/**
 * Matches a phone or tablet held upright, when the rotate notice covers the game.
 */
const PORTRAIT_TOUCH = "(orientation: portrait) and (pointer: coarse)";

/**
 * Seconds a new round's banner stays up.
 */
const ROUND_BANNER_SECONDS = 2.5;

/**
 * How far beside the first player the second starts.
 */
const PARTNER_GAP = 24;

/**
 * How far in front of the player a defense is set down.
 */
const DEPLOY_REACH = 30;

/**
 * How far from a boss the zombies it calls appear.
 */
const SUMMON_REACH = 40;

/**
 * How much of a full blast's shove a small burst gives, such as an explosive tip's.
 */
const POP_PUSH = 0.35;

/**
 * A cluster shell's bomblets: the share of its burst each has, how far they're scattered, how long
 * they fly and how high they arc.
 */
const BOMBLET = { share: 0.55, reach: 35, seconds: 0.45, peak: 18 } as const;

/**
 * Seconds the controls hint shows at the start of a run.
 */
const HINT_SECONDS = 5;

/**
 * How much the + and - testing keys change the endless zombie count.
 */
const ENDLESS_STEP = 25;

/**
 * In endless mode, each spawn tick adds one zombie, plus one for every this many missing.
 */
const ENDLESS_BATCH_DIVISOR = 20;

/**
 * The round whose mix of zombies the endless testing mode sends: every regular kind.
 */
const ENDLESS_ROUND = 9;

/**
 * Tells the run's dice apart from the town's, which grow from the same seed.
 */
const DICE_SALT = 7;

/**
 * How far around the player blockers are looked for each frame: farther than a dash carries them
 * in one frame.
 */
const PLAYER_REACH = 64;

/**
 * How much past a swing's reach an explosive barrel's middle can be and still be caught: about
 * half a barrel, since the swing only needs to touch it.
 */
const BARREL_REACH = 10;

/**
 * Names a round for the countdown before it.
 *
 * @param round The round number
 * @returns Its name, such as "Round 4" or "Hound round"
 */
function roundName(round: number): string {
  const names = { hounds: "Hound round", boss: "Boss round", butcher: "Butcher round" } as const;
  const special = specialRound(round);

  return isDefined(special) ? names[special] : `Round ${round}`;
}

/**
 * Something the player can use where they stand: a station, a door or a window.
 */
type TInReach
  = | ({ readonly kind: "station" } & TStationInReach)
    | TBarricadeInReach
    | ({ readonly kind: "perk" } & TPerkInReach)
    | ({ readonly kind: "box" } & TBoxInReach)
    | ({ readonly kind: "trap" } & TTrapInReach)
    | ({ readonly kind: "carry" } & TCarryInReach)
    | { readonly kind: "revive"; readonly seat: TSeat; readonly offer: TOffer; readonly distance: number; readonly view: Actor };

/**
 * Everything one run tracks, from the first round to death. Restarting replaces it whole.
 */
interface TRun {
  seconds: number;
  rounds: TRoundState;
  roundStartedAt: number;
  /** The score, which is also what everything is bought with */
  score: TScore;
  /** What the bench rolled, while picking one */
  choices: TBenchPick[];
  /** The choice a gamepad or the arrow keys would pick */
  highlighted: number;
  /** The endless testing mode's zombie count, or `null` to play rounds */
  endlessTarget: TNullable<number>;
  endlessTimer: number;
  /** The last round cleared, for a target run */
  cleared: number;
  /** Seconds the run's loss has left to play, once no one stands, before it ends */
  dying: number;
  /** Whether the loss has been marked, so it sounds once */
  fallen: boolean;
  /** The seat of the player the upgrade picker is open for */
  picker: number;
  /** How the run ended, once it has */
  outcome: TOutcome;
}

/**
 * A player at the table: their character and weapons, and what's theirs alone in the run.
 */
interface TSeat {
  readonly player: Player;
  readonly arsenal: Arsenal;
  /** Where their controls come from */
  readonly input: TInputSource;
  /** Which way they aim, or last moved */
  aim: TVec;
  /** Whether the trigger went to throwing what they carried, until it's let go */
  triggerSpent: boolean;
  /** Seconds spent nailing the next board onto a window */
  rebuilding: number;
  /** What they can use where they stand */
  inReach: TNullable<TInReach>;
  /** Up, down and waiting for a partner, or out */
  standing: TStanding;
  /** Whether they hold use this frame, such as to pick up a downed partner */
  using: boolean;
}

/**
 * Readies a seat for a fresh run: aiming down, nothing in reach, alive.
 *
 * @param seat The seat
 */
function freshen(seat: TSeat): void {
  seat.aim = { x: 0, y: 1 };
  seat.triggerSpent = false;
  seat.rebuilding = 0;
  seat.inReach = null;
  seat.standing = UP;
  seat.using = false;
}

/**
 * Creates a fresh run: no score (unless testing `?rich`), and the break before round 1.
 * The loadout lives in the arsenal, which resets alongside.
 *
 * @returns The run
 */
function createRun(): TRun {
  return {
    seconds: 0,
    rounds: createRounds(SETTINGS.rounds.firstBreak, DEBUG.round - 1),
    roundStartedAt: -Infinity,
    score: DEBUG.rich ? scorePickup(createScore(), SETTINGS.rich.score) : createScore(),
    choices: [],
    highlighted: 0,
    endlessTarget: DEBUG.zombies,
    endlessTimer: 0,
    cleared: 0,
    dying: SETTINGS.player.deathSeconds,
    fallen: false,
    picker: 0,
    outcome: "fell",
  };
}

/**
 * The playable scene: the town map, the player, rounds of zombies, pickups, wall stations, doors
 * and windows, and the HUD.
 */
export class GameScene extends Scene {
  /** The run's seed, which its town grows from and its dice roll from */
  #seed: TSeed = randomSeed();
  /** The seed the player loaded, which every run replays until they play a random town again */
  #loaded: TSeed | null = null;
  /** Who the run is played as, and how, as picked before it */
  #choice: TRunChoice = { survivor: "sam", mode: "survival", players: 1, partner: "lis" };
  /** Whether a survivor's body is loading for a run about to start */
  #choosing = false;
  /** The controls a test drives a second player with, under the testing switch */
  readonly #scripted = new ScriptedInput();
  /** The seed the player chose for the town standing, or `null` for a random one */
  #chosen: TSeed | null = null;
  /** This run's dice, rolled afresh from each run's seed */
  #dice: TRandom = seededRandom(this.#seed.value);
  /**
   * The run's dice, for everything kept from run to run: it always rolls the current run's.
   *
   * @returns A roll from 0 to 1
   */
  readonly #random: TRandom = () => this.#dice();
  #level!: Level;
  /** This run's town and everything in it */
  #world!: World;
  #horde!: Horde;
  #bullets!: Bullets;
  #explosives!: Explosives;
  #defenses!: Defenses;
  #pickups!: Pickups;
  #powerUps!: PowerUps;
  #effects!: Effects;
  #feedback!: Feedback;
  #highlight!: Highlight;
  /** The dash's look on the survivor */
  #chroma!: ChromaSplit;
  #crosshair!: Crosshair;
  readonly #rig = new CameraRig();
  /** Keeps the camera within the town, which moves its edges as it grows */
  readonly #bounds = new LimitCameraBoundsStrategy(new BoundingBox());
  /** The player's own zoom, from Ctrl and the wheel: where it's heading, where it is, how fast it moves, and the farthest out that still fits the map */
  readonly #zoom = { target: 1, current: 1, velocity: 0, least: 1 };
  #input!: PlayerInput;
  #hud!: Hud;
  #menu!: Menu;
  #phase: TPhase = "title";
  /** When the last frame ran, in real milliseconds, for what runs while the world is slowed or stopped */
  #lastFrame = performance.now();
  #run: TRun = createRun();
  #fps = 60;
  /** Whether the frame rate shows, as the settings ask */
  #showFps = false;
  /** Presses from the HUD's buttons, collected until the next frame */
  readonly #hudPressed = new Set<TAction>();
  /** An upgrade clicked or tapped in the picker, until the next frame */
  #hudPick: TNullable<number> = null;
  #interrupted = false;
  /** The players at the table, the first leading: the camera, the HUD and the crosshair follow them */
  #seats: TSeat[] = [];

  /**
   * Every player's character.
   *
   * @returns The characters, the lead's first
   */
  get #players(): readonly Player[] {
    return this.#seats.map(seat => seat.player);
  }

  /**
   * The first player, whom the camera, the HUD and the crosshair follow.
   *
   * @returns Their seat
   */
  get #lead(): TSeat {
    const [lead] = this.#seats;

    invariant(lead, "A run needs a player");

    return lead;
  }

  /**
   * Seats a player: their character in the town at the start, and their weapons, whose sounds and
   * blasts are theirs.
   *
   * @param input Where their controls come from
   * @returns The seat
   */
  #seat(input: TInputSource): TSeat {
    const seat = { input } as TSeat & { player: Player; arsenal: Arsenal };
    const player = new Player(createSurvivorSkin(), { hurt: amount => this.#feedback.hurt(amount), spared: () => this.#onSpared(seat) });

    this.add(player);
    player.reset(this.#level.data.grid, this.#level.data.playerSpawn);
    const arsenal = new Arsenal(this.#bullets, this.#horde, this.#random, {
      shot: (gun, muzzle, angle, damage, pellets) => {
        this.#feedback.shot(gun, muzzle, angle, damage, pellets);

        if (seat === this.#lead) {
          this.#crosshair.shot();
        }
      },
      dry: () => this.#feedback.sound("dryFire"),
      reload: gun => this.#onReload(seat, gun),
      reloadEnd: () => this.#feedback.reloadEnd(),
      swing: (melee, origin, angle, caught) => {
        this.#feedback.swing(melee, origin, angle);
        this.#swingAtBarrels(melee, origin, angle);

        // A swing that catches a zombie spares the things around it, so fighting over a wall of
        // them doesn't knock it down.
        if (!caught) {
          const { reach, arc, damage } = MELEE[melee];

          this.#world.carrying.swingAt(origin, { x: Math.cos(angle), y: Math.sin(angle) }, reach, arc, damage);
        }
      },
      strike: () => this.#feedback.strike(),
      lob: (from, to, flight, peak, blast) => this.#explosives.lob("shell", from, to, flight, peak, blast),
      beam: (from, to, color) => this.#feedback.beam(from, to, color),
      charging: (muzzle, share) => this.#feedback.charging(muzzle, share),
    }, this.#seats.length);

    Object.assign(seat, { player, arsenal });
    freshen(seat);

    return seat;
  }

  /**
   * Whether this run is the endless testing mode instead of rounds.
   *
   * @returns Whether it is endless
   */
  get #endless(): boolean {
    return isDefined(this.#run.endlessTarget);
  }

  /**
   * The current round's number; during the break before round 1, that's 1.
   *
   * @returns The round number
   */
  get #roundNumber(): number {
    return Math.max(this.#run.rounds.round, 1);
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
    if (window.matchMedia(TOUCH_SCREEN).matches) {
      this.#zoom.target = SETTINGS.camera.touchZoom;
      this.#zoom.current = SETTINGS.camera.touchZoom;
    }
    const preferences = loadPreferences();

    this.#showFps = preferences.showFps;

    // Feedback rolls its own dice, so sounds and blood don't shift the run's rolls.
    this.#feedback = new Feedback(engine, this, Math.random, preferences, () => this.#bullets.flying);

    this.#horde = new Horde(this, this.#level, {
      hit: (zombie, dealt, killed, travel, force) => this.#feedback.hit(zombie, dealt, killed, travel, force),
      kill: zombie => this.#onKill(zombie),
      slam: position => this.#onSlam(position),
      tear: (window, zombie) => this.#feedback.tearBoard(this.#middle(window.tiles), Math.atan2(zombie.facingTo.y, zombie.facingTo.x)),
      step: zombie => this.#feedback.zombieStep(zombie),
      broke: (zombie, into) => this.#feedback.burst(zombie, into === "crawler"),
      rammed: barrel => this.#detonate(barrel),
      burning: zombie => this.#feedback.burning(zombie),
      struck: zombie => this.#feedback.bite(zombie),
      hurl: (zombie, targets) => this.#hurl(zombie, targets),
      scream: zombie => this.#feedback.scream(zombie.bodyCenter),
      summon: (zombie, count) => this.#summon(zombie, count),
      erupt: (at, blast) => this.#explode(at, blast),
    });
    this.#effects = new Effects(this);
    this.#bullets = new Bullets(this, this.#level, {
      wall: (position, direction) => this.#onBulletWall(position, direction),
      struck: killed => this.#crosshair.hit(killed),
      ended: (origin, end) => this.#feedback.trail(origin, end),
      burst: (at, blast) => this.#explode(at, blast, "pop"),
      arc: (from, to) => this.#feedback.arc(from, to),
      chilled: at => this.#feedback.chilled(at),
      refund: (gun, owner) => this.#seats[owner]?.arsenal.refund(gun),
    }, () => this.#world.carrying);
    this.#explosives = new Explosives(this, this.#level, {
      burst: (at, blast, kind) => this.#landed(at, blast, kind),
      landed: at => this.#feedback.clink(at),
      armed: at => this.#feedback.armed(at),
    });
    this.#defenses = new Defenses(this, this.#level, {
      fire: (from, direction, shot) => this.#bullets.fire(from, direction, shot),
      vent: (at, radius) => this.#feedback.vent(at, radius),
      bite: at => this.#feedback.shred(at),
      worn: at => this.#feedback.worn(at),
    });
    this.#world = this.#buildWorld();
    this.#powerUps = new PowerUps(this, id => this.#onPowerUp(id));
    this.#pickups = new Pickups(this, (kind, amount, collector) => this.#onCollect(kind, amount, collector));
    this.#highlight = new Highlight(this);
    this.#chroma = new ChromaSplit(this);
    this.#crosshair = new Crosshair(container);
    this.#hud = new Hud(
      container,
      action => this.#hudPressed.add(action),
      (index) => {
        this.#hudPick = index;
      },
    );
    this.#input = new PlayerInput(engine, new TouchSticks(engine.canvas, this.#hud.sticks));
    this.#input.assist = preferences.aimAssist;
    this.#seats = [this.#seat(this.#input)];
    this.#arm();

    // Under the testing switch, a test drives the second player through the page.
    if (DEBUG.scripted) {
      Object.assign(window, { rotline: { partner: this.#scripted } });
    }
    this.#menu = new Menu(container, preferences, {
      play: choice => this.#choose(engine, choice, null),
      playSeed: (text, choice) => this.#choose(engine, choice, seedOf(text)),
      resume: () => this.#setPhase(engine, "playing"),
      retry: () => this.#restart(engine),
      quit: () => this.#restart(engine, "title"),
      change: preferences => this.#applyPreferences(preferences),
      moved: () => this.#feedback.sound("menuMove"),
      used: () => this.#feedback.sound("menuConfirm"),
    });
    this.#menu.seed = this.#seed.text;

    // Follow the player, shake, then keep the camera on the map.
    this.#rig.track(this.#lead.player.pos, ZERO);
    this.camera.addStrategy(this.#rig.follow);
    this.camera.addStrategy(this.#feedback.shake);
    // Last, so nothing moves the camera past the town's edge after it.
    this.camera.addStrategy(this.#bounds);
    this.#fitCamera();

    // Pause whenever the game can't be seen or played: another tab or window, or a phone turned upright.
    const interrupt = (): void => {
      this.#interrupted = true;
    };
    const portrait = window.matchMedia(PORTRAIT_TOUCH);

    window.addEventListener("blur", interrupt);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        interrupt();
      }
    });
    portrait.addEventListener("change", () => {
      if (portrait.matches) {
        interrupt();
      }
    });

    if (portrait.matches) {
      interrupt();
    }

    this.#setPhase(engine, "title");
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
    savePreferences(preferences);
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
    const base = Math.min(screen.width / SETTINGS.resolution.width, screen.height / SETTINGS.resolution.height);
    const { grid, bounds } = this.#level.data;

    // Zoomed out no farther than the town fills the screen, so its edge never shows.
    this.#zoom.least = Math.max(SETTINGS.camera.zoom.least, screen.width / (base * (bounds.right - bounds.left) * grid.tileSize), screen.height / (base * (bounds.bottom - bounds.top) * grid.tileSize));
    this.camera.zoom = base * this.#zoom.current * this.#feedback.zoom * this.#spread();

    const now = performance.now();
    const real = Math.min((now - this.#lastFrame) / 1000, MAX_FRAME_SECONDS);
    // The engine's timescale already slows this for a hit-stop, or stops it in menus.
    const seconds = Math.min(elapsed / 1000, MAX_FRAME_SECONDS);

    this.#lastFrame = now;
    // Aim is measured from the body, and aim assist pulls toward bodies, not feet.
    const bodies = this.#horde.zombies.map(zombie => zombie.bodyCenter);
    // The lead's controls also take the HUD's buttons, and hold use while its prompt is held.
    const frames = this.#seats.map((seat, index) => {
      const frame = seat.input.read(seat.player.bodyCenter, bodies);

      return index === 0 ? { ...frame, pressed: new Set([...frame.pressed, ...this.#hudPressed]), using: frame.using || this.#hud.promptHeld } : frame;
    });
    const input = frames[0] ?? IDLE;

    this.#zoomBy(input.zoom, real);
    const pick = this.#hudPick ?? input.pick;

    this.#hudPressed.clear();
    this.#hudPick = null;

    if (this.#interrupted && this.#phase === "playing") {
      this.#setPhase(engine, "paused");
    }

    this.#interrupted = false;

    if (isDefined(this.#run.endlessTarget)) {
      this.#run.endlessTarget = Math.min(Math.max(this.#run.endlessTarget + Math.sign(input.zombieStep) * ENDLESS_STEP, 0), SETTINGS.endless.max);
    }

    // One phase handles this frame's presses, so a press that changes phase can't act twice.
    switch (this.#phase) {
      // Any player can pause.
      case "playing":
        if (frames.some(frame => frame.pressed.has("pause"))) {
          this.#setPhase(engine, "paused");
        }
        else {
          this.#simulate(engine, frames, seconds);
        }
        break;

      // The picker answers to whoever opened it; the lead's number keys and taps pick too.
      case "picking": {
        const picker = frames[this.#run.picker] ?? input;
        const picked = picker.pressed.has("confirm") ? this.#run.highlighted : this.#run.picker === 0 ? pick : picker.pick;

        this.#pickUpgrade(engine, picked, picker.navigate + picker.adjust);
        break;
      }

      case "title":

      case "paused":

      case "over":
        // Every player works the menus.
        this.#menu.control({
          navigate: frames.reduce((sum, frame) => sum + frame.navigate, 0),
          adjust: frames.reduce((sum, frame) => sum + frame.adjust, 0),
          confirm: frames.some(frame => frame.pressed.has("confirm")),
          back: frames.some(frame => frame.pressed.has("pause") || frame.pressed.has("back")),
        });
        break;
    }

    const { zombies } = this.#horde;

    this.#feedback.update(real, seconds, musicMood(this.#fighting), { zombies: zombies.length, hounds: zombies.filter(zombie => zombie.kind === "hound").length }, this.#lead.player.pos, this.#lead.player.health.current / this.#lead.player.health.max);
    this.#world.seeThrough.update(this.#lead.player, real);

    // The town grows a piece a frame past the screen's edges and after a door opens, and the
    // camera's reach with it.
    if (this.#world.update(this.camera.viewport)) {
      this.#fitCamera();
    }

    this.#chroma.show(this.#lead.player, this.#lead.player.dashing.left, this.#lead.player.dashing.direction);
    this.#updateTimescale(engine);
    this.#updateHud(input.device);
    this.#updateCrosshair(input, real);

    for (const label of this.#world.labels) {
      label.reveal(this.#lead.player.pos);
    }
  }

  /**
   * Sets how fast the world runs: stopped unless playing, slowed while the player dies, and nearly
   * still during a hit-stop.
   * The only place the timescale is set.
   *
   * @param engine The engine object
   */
  #updateTimescale(engine: Engine): void {
    const playing = this.#phase === "playing" ? 1 : 0;
    const slow = this.#run.fallen ? SETTINGS.player.deathSlow : 1;

    engine.timescale = playing * slow * (this.#feedback.hold > 0 ? SETTINGS.feel.holdSlow : 1);
  }

  /**
   * Whether a fight is on, for the music: a round being fought, or the endless testing mode.
   *
   * @returns Whether fighting
   */
  get #fighting(): boolean {
    return this.#phase !== "title" && this.#phase !== "over" && (this.#endless || this.#run.rounds.phase === "fighting");
  }

  /**
   * Moves, fights, spawns, collects and resolves one frame of play: each player's turn, then the
   * town's.
   *
   * @param engine The engine object
   * @param frames Each player's input this frame, the lead's first
   * @param seconds The frame time
   */
  #simulate(engine: Engine, frames: readonly TFrameInput[], seconds: number): void {
    const lead = this.#lead;
    const before = this.#seats.map(seat => ({ x: seat.player.pos.x, y: seat.player.pos.y }));
    // Only those standing collect.
    const positions = (): TNullable<TVec>[] => this.#seats.map(seat => (seat.standing.state === "up" ? seat.player.pos : null));

    this.#run.seconds += seconds;
    this.#seats.forEach((seat, index) => this.#takeTurn(engine, seat, frames[index] ?? IDLE, seconds));
    this.#leash(before);
    this.#rig.track(this.#focus(), lead.aim);
    this.#world.carrying.update(lead.player.pos, lead.player.hands, lead.player.z, seconds, this.#world.fixtures);
    this.#spawn(seconds);
    this.#horde.update(this.#players, seconds, this.camera.viewport, this.#world.carrying);
    this.#effects.update(this.#horde.zombies, this.#players, seconds);
    this.#world.traps.update(this.#horde, this.#players, seconds, kindHealth("walker", roundPlan(this.#roundNumber).zombieHealth));
    this.#world.box.update(seconds);
    this.#powerUps.update(positions(), seconds);
    this.#horde.instakill = this.#powerUps.buffs.instakill > 0;
    this.#horde.round = this.#roundNumber;
    this.#world.barrels.update();
    this.#bullets.update(this.#horde, seconds);
    this.#explosives.update(this.#horde, seconds);
    this.#defenses.update(this.#horde, seconds);
    this.#pickups.update(positions(), seconds);
    this.#run.score = tickScore(this.#run.score, seconds);
    this.#world.barricades.update();
    this.#stand(seconds);
    this.#endRun(engine, seconds);
  }

  /**
   * One player's turn in a frame: they dash, throw and plant, move, aim, fight and use what's in
   * reach. Only the lead lifts props: the town has one pair of hands to carry with.
   *
   * @param engine The engine object
   * @param seat The player
   * @param input Their input this frame
   * @param seconds The frame time
   */
  #takeTurn(engine: Engine, seat: TSeat, input: TFrameInput, seconds: number): void {
    const { player, arsenal } = seat;
    const { pressed } = input;
    const before = { x: player.pos.x, y: player.pos.y };
    const carrying = seat === this.#lead && this.#world.carrying.carrying;
    const alive = !player.dead;

    seat.using = input.using && alive;

    // A dash goes the way the player moves, or, standing still, the way they aim.
    if (pressed.has("dash") && alive && !carrying) {
      const way = length(input.move) > 0 ? input.move : seat.aim;

      if (player.dash(way)) {
        this.#feedback.dash(player.pos, Math.atan2(way.y, way.x));
      }
    }

    if (alive && !carrying) {
      if (pressed.has("grenade")) {
        this.#throwGrenade(seat, input);
      }

      if (pressed.has("plant")) {
        this.#plantMine(seat);
      }
    }

    if (pressed.has("nextRound")) {
      this.#rush();
    }

    player.carry(carrying);
    player.burden = arsenal.burden;
    player.step(this.#level.grid("player"), input.move, input.aim, seconds, [...this.#level.playerBlockersNear(player.pos, PLAYER_REACH), ...this.#world.fixtures]);

    if (this.#owns("afterburner") && player.dashing.left > 0) {
      this.#scorch(seat);
    }

    if (alive) {
      this.#feedback.walk(before, player.pos);
    }

    if (length(input.aim) > 0) {
      seat.aim = input.aim;
    }
    else if (length(input.move) > 0) {
      seat.aim = input.move;
    }

    // A fresh pull of the trigger throws what the player carries, and the gun then waits for its
    // release; the dead let it fall.
    if (carrying && !alive) {
      this.#world.carrying.drop(player.pos);
    }
    else if (carrying && input.fire && !seat.triggerSpent) {
      this.#world.carrying.throw(player.pos, seat.aim);
      this.#feedback.sound("swing");
      seat.triggerSpent = true;
    }

    seat.triggerSpent &&= input.fire;

    // The dead and the downed don't fight, and full hands can't.
    const armed = alive && !carrying;

    arsenal.update(player, seat.aim, {
      trigger: input.fire && armed && !seat.triggerSpent,
      target: input.target,
      reload: pressed.has("reload") && alive,
      swap: pressed.has("swap") && alive,
      melee: (pressed.has("melee") || input.meleeHeld) && armed,
    }, seconds);
    this.#interact(engine, seat, pressed.has("interact") && alive, input.using && alive, seconds);
  }

  /**
   * Keeps players playing together from straying too far apart: whoever stepped away past the
   * leash goes back to where they stood.
   *
   * @param before Where each stood before their turn
   */
  #leash(before: readonly TVec[]): void {
    const away = strayed(before, this.#players.map(player => player.pos), this.#seats.map(seat => seat.standing.state === "up"), SETTINGS.coop.leash);

    this.#seats.forEach((seat, index) => {
      const was = before[index];

      if (away[index] === true && was) {
        seat.player.pos.setTo(was.x, was.y);
      }
    });
  }

  /**
   * Where the camera looks: the middle of the players still standing, or of everyone once none is.
   *
   * @returns The point
   */
  #focus(): TVec {
    const standing = this.#seats.filter(seat => seat.standing.state === "up");

    return middleOf((standing.length > 0 ? standing : this.#seats).map(seat => seat.player.pos));
  }

  /**
   * How far the camera zooms out to keep every player in view: not at all alone, and more the
   * farther apart players stand.
   *
   * @returns The share of the zoom kept
   */
  #spread(): number {
    const [first, second] = this.#players;

    return first && second ? spreadZoom(distance(first.pos, second.pos), SETTINGS.coop.zoom) : 1;
  }

  /**
   * Sees to who stands: a player who falls with a partner still up goes down, waiting to be picked
   * up; a partner holding use beside them picks them up; and the downed bleed out in time.
   *
   * @param seconds The frame time
   */
  #stand(seconds: number): void {
    const { reach } = SETTINGS.downs;

    for (const seat of this.#seats) {
      const name = SURVIVORS[this.#survivorOf(seat)].name;

      if (seat.player.dead && seat.standing.state === "up") {
        const partnered = this.#seats.some(other => other !== seat && other.standing.state === "up");

        seat.standing = partnered ? goDown(SETTINGS.downs) : { state: "out" };

        if (partnered) {
          this.#feedback.downed(name);
        }
      }

      if (seat.standing.state === "down") {
        const reviving = this.#seats.some(other => other !== seat && other.standing.state === "up" && other.using && distance(other.player.pos, seat.player.pos) <= reach);
        const step = stepDown(seat.standing, seconds, reviving, SETTINGS.downs);

        seat.standing = step.standing;

        if (step.revived) {
          seat.player.revive(SETTINGS.downs.keep);
          this.#feedback.revived(name);
        }
      }
    }
  }

  /**
   * Brings back, beside the lead, every player who bled out, with half their health: a cleared
   * round lets the fallen rejoin.
   */
  #rejoin(): void {
    const lead = this.#lead;

    for (const seat of this.#seats.filter(found => found.standing.state === "out" && found !== lead)) {
      seat.player.pos.setTo(lead.player.pos.x + PARTNER_GAP, lead.player.pos.y);
      seat.player.revive(SETTINGS.downs.keep);
      seat.standing = UP;
      this.#feedback.revived(SURVIVORS[this.#survivorOf(seat)].name);
    }
  }

  /**
   * Offers to pick up a downed partner, by holding use beside them.
   *
   * @param downed The partner
   * @param feet Where the player stands
   * @returns What's in reach
   */
  #reviveOffer(downed: TSeat, feet: TVec): TInReach {
    const offer: TOffer = { action: "revive", label: `Revive ${SURVIVORS[this.#survivorOf(downed)].name}`, price: 0, scoreGate: 0, blocked: null, hold: true };

    return { kind: "revive", seat: downed, offer, distance: distance(downed.player.pos, feet), view: downed.player };
  }

  /**
   * Gets the survivor a player plays as.
   *
   * @param seat The player
   * @returns Their survivor
   */
  #survivorOf(seat: TSeat): TSurvivorId {
    return seat === this.#lead ? this.#choice.survivor : this.#choice.partner;
  }

  /**
   * Ends the run when it's lost, once no one stands, its fall playing out in slow motion first; or
   * when the mode ends it, against the clock or at the target round.
   *
   * @param engine The engine object
   * @param seconds The frame time
   */
  #endRun(engine: Engine, seconds: number): void {
    if (noneStanding(this.#seats.map(seat => seat.standing))) {
      if (!this.#run.fallen) {
        this.#run.fallen = true;
        this.#feedback.fall();
      }

      this.#run.dying -= seconds / SETTINGS.player.deathSlow;

      if (this.#run.dying <= 0) {
        this.#setPhase(engine, "over");
      }

      return;
    }

    const outcome = this.#endless ? null : modeOutcome(this.#choice.mode, this.#run.seconds, this.#run.cleared);

    if (isDefined(outcome)) {
      this.#run.outcome = outcome;
      this.#feedback.ended();
      this.#setPhase(engine, "over");
    }
  }

  /**
   * Finds what the player can use where they stand, and uses it: stations and doors with a press,
   * windows by holding, a board at a time.
   *
   * @param engine The engine object
   * @param seat The player
   * @param pressed Whether use was pressed this frame
   * @param held Whether use is held
   * @param seconds The frame time
   */
  #interact(engine: Engine, seat: TSeat, pressed: boolean, held: boolean, seconds: number): void {
    const { score } = this.#run;
    const feet = seat.player.pos;
    const range = SETTINGS.stations.range;
    const lead = seat === this.#lead;
    // The stations show what they offer the lead; others only see what's in reach.
    const station = lead ? this.#world.stations.update(seat.arsenal.loadout, score, feet) : this.#world.stations.nearest(seat.arsenal.loadout, score, feet);

    // Full hands can only set down what they carry.
    if (lead && this.#world.carrying.carrying) {
      seat.inReach = null;
      seat.rebuilding = 0;
      this.#highlight.show(null, true, seconds);

      if (pressed && !this.#world.carrying.setDown(feet, seat.aim, this.#world.fixtures)) {
        this.#refuse();
      }

      return;
    }

    const perk = this.#world.perks.nearest(feet, score, range);
    const box = this.#world.box.nearest(feet, score, range);
    const trap = this.#world.traps.nearest(feet, score, range);
    const carry = lead ? this.#world.carrying.nearest(feet, range) : null;
    const downed = this.#seats.find(other => other !== seat && other.standing.state === "down" && distance(other.player.pos, feet) <= SETTINGS.downs.reach);
    const candidates: TInReach[] = [
      ...(downed ? [this.#reviveOffer(downed, feet)] : []),
      ...(station ? [{ kind: "station" as const, ...station }] : []),
      ...(perk ? [{ kind: "perk" as const, ...perk }] : []),
      ...(box ? [{ kind: "box" as const, ...box }] : []),
      ...(trap ? [{ kind: "trap" as const, ...trap }] : []),
      ...(carry ? [{ kind: "carry" as const, ...carry }] : []),
      ...[this.#world.barricades.nearest(feet, score, range, window => this.#occupied(window))].filter(isDefined),
    ];
    // The closest thing in reach is the one the prompt offers.
    const inReach: TNullable<TInReach> = candidates.reduce<TNullable<TInReach>>((best, candidate) => (!best || candidate.distance < best.distance ? candidate : best), null);

    seat.inReach = inReach;

    // One outline, for the lead's eyes.
    if (lead) {
      this.#highlight.show(inReach?.view ?? null, !isDefined(inReach?.offer.blocked), seconds);
    }

    // Picking up a partner is done by holding on, which the downs see to.
    if (inReach?.kind === "revive") {
      return;
    }

    if (inReach?.kind === "window" && held && !isDefined(inReach.offer.blocked)) {
      seat.rebuilding += seconds;

      if (seat.rebuilding >= SETTINGS.windows.rebuildSeconds) {
        seat.rebuilding = 0;
        this.#level.changeBoards(inReach.window, 1);
        this.#run.score = spend(this.#run.score, inReach.offer.price);
        this.#feedback.nailBoard(this.#middle(inReach.window.tiles));
      }

      return;
    }

    seat.rebuilding = 0;

    if (!pressed || !isDefined(inReach)) {
      return;
    }

    if (inReach.kind === "station") {
      this.#use(engine, seat, inReach.placed.station);

      return;
    }

    if (inReach.kind === "carry") {
      this.#world.carrying.pickUp(inReach.item);
      this.#feedback.sound("board");
      // A trigger already held when it's lifted doesn't throw it.
      seat.triggerSpent = true;

      return;
    }

    if (isDefined(inReach.offer.blocked)) {
      this.#refuse();

      return;
    }

    this.#run.score = spend(this.#run.score, inReach.offer.price);
    this.#paid();

    switch (inReach.kind) {
      case "door":
        this.#level.open(inReach.door);
        this.#world.reach(inReach.door);
        this.#feedback.openDoor(inReach.door.tiles.map(tile => tileCenter(this.#level.data.grid, tile)));
        break;

      case "perk":
        this.#world.perks.buy(inReach.perk);
        this.#applyPerk(inReach.perk);
        break;

      case "box": {
        const prize = inReach.offer.action === "takePrize" ? this.#world.box.take() : null;

        if (isDefined(prize)) {
          seat.arsenal.loadout = takePrize(seat.arsenal.loadout, prize);
        }
        else {
          this.#world.box.roll(seat.arsenal.loadout);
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
   * Puts a perk to work.
   *
   * @param perk The perk just bought
   */
  #applyPerk(perk: TPerkId): void {
    for (const seat of this.#seats) {
      this.#perkOn(seat, perk);
    }
  }

  /**
   * Puts a perk to work on one player.
   *
   * @param seat The player
   * @param perk The perk
   */
  #perkOn(seat: TSeat, perk: TPerkId): void {
    switch (perk) {
      case "quickHands":
        seat.arsenal.reloadSpeed /= PERK_EFFECTS.reload;
        break;

      case "toughSkin":
        seat.player.toughen(PERK_EFFECTS.health);
        break;

      case "fleetFoot":
        seat.player.quicken(PERK_EFFECTS.speed);
        break;

      case "packMule":
        seat.arsenal.loadout = perkLoadout(seat.arsenal.loadout, perk);
        break;

      case "heavyHitter":
        seat.arsenal.knockbackBoost = PERK_EFFECTS.knockback;
        break;

      case "secondWind":
        seat.player.secondWind = true;
        break;

      // The rest work as they happen: on kills, dashes and reloads.
      case "bloodthirst":

      case "afterburner":

      case "kickback":
        break;
    }
  }

  /**
   * Checks whether a perk was bought this run.
   *
   * @param perk The perk
   * @returns Whether the player has it
   */
  #owns(perk: TPerkId): boolean {
    return this.#world.perks.owned.has(perk);
  }

  /**
   * A reload began: its sound, and with Kickback, a blast that throws the zombies around back.
   *
   * @param seat Who's reloading
   * @param gun The gun reloading
   */
  #onReload(seat: TSeat, gun: TGunId): void {
    this.#feedback.reload(gun);

    if (this.#owns("kickback")) {
      const { radius, damage, push } = PERK_EFFECTS.kickback;

      this.#shockwave(seat.player.pos, radius, damage, push);
      this.#feedback.kickback(seat.player.pos, radius);
    }
  }

  /**
   * A second wind spared a killing blow: it throws the zombies around back, to give room to run.
   *
   * @param seat Whose killing blow it spared
   */
  #onSpared(seat: TSeat): void {
    const { radius, damage, push } = PERK_EFFECTS.secondWind;

    this.#shockwave(seat.player.pos, radius, damage, push);
    this.#feedback.spared(seat.player.pos, radius);
  }

  /**
   * With Afterburner, a dash sets alight every zombie it passes, and leaves fire behind.
   *
   * @param seat Who dashes
   */
  #scorch(seat: TSeat): void {
    const { radius, burn } = PERK_EFFECTS.afterburner;

    for (const zombie of this.#horde.bodiesWithin(seat.player.bodyCenter, radius)) {
      this.#horde.ignite(zombie, burn);
    }

    this.#feedback.scorch(seat.player.pos);
  }

  /**
   * Applies a power-up the player picked up.
   *
   * @param id The power-up
   */
  #onPowerUp(id: TPowerUpId): void {
    this.#feedback.sound("powerUp");

    switch (id) {
      case "maxAmmo":
        for (const seat of this.#seats) {
          seat.arsenal.loadout = refillAll(seat.arsenal.loadout);
        }
        break;

      case "nuke":
        // Every zombie but a boss falls at once, scored but without bursting or dropping anything.
        for (const zombie of this.#horde.cull(found => !isBoss(found.kind))) {
          this.#scoreKill(zombie);
        }

        this.#run.score = scorePickup(this.#run.score, SETTINGS.powerUps.nukePoints);
        this.#feedback.explode("nuke", this.#lead.player.pos, SETTINGS.resolution.width / 2);
        break;

      default:
        this.#powerUps.grant(id);
    }
  }

  /**
   * Handles a bullet striking something solid. An explosive barrel there blows up, hurting every
   * zombie and the player within reach, harder the closer they are, and throwing zombies back;
   * anything else throws sparks.
   *
   * @param position Where the bullet struck
   * @param direction The way it flew
   */
  #onBulletWall(position: TVec, direction: TVec): void {
    const barrel = this.#level.barrelAt(position);

    if (!isDefined(barrel)) {
      this.#feedback.ricochet(position, direction);

      return;
    }

    this.#detonate(barrel);
  }

  /**
   * Sets off an explosive barrel where it stands.
   *
   * @param barrel The barrel's index
   */
  #detonate(barrel: number): void {
    const center = this.#world.barrels.center(barrel);

    this.#level.explode(barrel);
    this.#blowUp(center);
  }

  /**
   * Sets off the explosive barrels a melee swing catches in its reach and arc.
   *
   * @param melee The weapon
   * @param origin Where the swing starts
   * @param angle The way it swings, in radians
   */
  #swingAtBarrels(melee: TMeleeId, origin: TVec, angle: number): void {
    const { reach, arc } = MELEE[melee];
    const aim = { x: Math.cos(angle), y: Math.sin(angle) };

    for (const barrel of this.#level.barrelsWithin(origin, reach + BARREL_REACH)) {
      if (this.#level.state.barrels.has(barrel) && inSwing(origin, aim, this.#world.barrels.center(barrel), reach + BARREL_REACH, arc)) {
        this.#detonate(barrel);
      }
    }
  }

  /**
   * Sets off every standing explosive barrel a blast reaches.
   *
   * @param center Where the blast is
   * @param radius How far it reaches
   */
  #setOffBarrels(center: TVec, radius: number): void {
    for (const barrel of this.#level.barrelsWithin(center, radius)) {
      // A barrel an earlier one in the chain already set off is gone by now.
      if (this.#level.state.barrels.has(barrel)) {
        this.#detonate(barrel);
      }
    }
  }

  /**
   * Blows up an explosive barrel.
   *
   * @param center Where it blows up
   */
  #blowUp(center: TVec): void {
    const { radius, playerDamage, zombieDamage } = SETTINGS.barrels;

    this.#explode(center, { radius, damage: zombieDamage, playerDamage });
  }

  /**
   * Sets off a blast: it hurts the player, throws back and hurts every zombie in reach, less the
   * farther they stand, sets them burning or scatters bomblets if it does, and sets off the
   * barrels, grenades and sensor bombs it reaches.
   *
   * @param center Where it blows up
   * @param blast How far it reaches and how hard it hits
   * @param look How it looks: a barrel's fireball, or a small pop, such as an explosive tip's
   */
  #explode(center: TVec, blast: TBlast, look: TExplosion = "barrel"): void {
    const { radius, damage, playerDamage, burn } = blast;

    this.#feedback.explode(look, center, radius);
    this.#blastAround(center, radius, playerDamage);
    // A small burst shoves less, so a fast gun's bursts don't fling the crowd about.
    this.#shockwave(center, radius, damage, SETTINGS.knockback.blast * (look === "pop" ? POP_PUSH : 1));

    if (burn) {
      for (const zombie of this.#horde.bodiesWithin(center, radius)) {
        this.#horde.ignite(zombie, burn);
      }
    }

    this.#cluster(center, blast);
    // Explosives in reach go up with it.
    this.#setOffBarrels(center, radius);
    this.#explosives.setOff(center, radius);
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
      this.#explode(at, blast);

      return;
    }

    this.#hurtAround(at, blast.radius, blast.playerDamage);

    if (kind === "acid") {
      this.#effects.spill(at);
    }

    this.#feedback.splash(kind, at, blast.radius);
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

    this.#feedback.hurl(projectile, from, ZOMBIES[zombie.kind].boss === true);
  }

  /**
   * A boss called zombies to it: bloaters step out around it.
   *
   * @param zombie The boss
   * @param count How many
   */
  #summon(zombie: Zombie, count: number): void {
    const plan = roundPlan(this.#roundNumber);

    for (let index = 0; index < count; index++) {
      const angle = (index / count) * Math.PI * 2 + this.#random();
      const at = { x: zombie.pos.x + Math.cos(angle) * SUMMON_REACH, y: zombie.pos.y + Math.sin(angle) * SUMMON_REACH };

      this.#horde.spawnAt("bloater", kindHealth("bloater", plan.zombieHealth), plan.speedFactor, at);
    }

    this.#feedback.roar();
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
      const to = { x: center.x + Math.cos(angle) * reach, y: center.y + Math.sin(angle) * reach };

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
   */
  #shockwave(center: TVec, radius: number, damage: number, push: number): void {
    for (const zombie of this.#horde.bodiesWithin(center, radius)) {
      const away = sub(zombie.pos, center);
      const reach = distance(zombie.pos, center);

      this.#horde.hit(zombie, blastDamage(reach, radius, damage), length(away) > 0 ? normalize(away) : null, blastDamage(reach, radius, push));
    }
  }

  /**
   * Arms the players for a fresh run, each as the survivor picked, with their benefits and what
   * they start with; then the testing switches can put a gun in the lead's hand, mods on it, perks
   * on everyone and defenses around them.
   */
  #arm(): void {
    const lead = this.#lead;

    for (const seat of this.#seats) {
      this.#equip(seat);
    }

    if (DEBUG.gun) {
      lead.arsenal.loadout = takeGun(lead.arsenal.loadout, DEBUG.gun);
    }

    for (const mod of DEBUG.mods) {
      lead.arsenal.loadout = modActiveGun(lead.arsenal.loadout, mod);
    }

    for (const perk of DEBUG.perks) {
      this.#world.perks.buy(perk);
      this.#applyPerk(perk);
    }

    // Each defense goes down a quarter turn further round the lead.
    DEBUG.defenses.forEach((id, index) => {
      lead.aim = { x: Math.cos((index * Math.PI) / 2), y: Math.sin((index * Math.PI) / 2) };
      this.#deploy(lead, id);
    });
  }

  /**
   * Equips a player as their survivor: their body, benefits and starting gear, and the points they
   * bring to the run.
   *
   * @param seat The player
   */
  #equip(seat: TSeat): void {
    const survivor = SURVIVORS[this.#survivorOf(seat)];
    const { gun, melee, grenades, points } = survivor.start;
    let loadout = seat.arsenal.loadout;

    seat.player.become(survivor, survivorBody(survivor.id));
    seat.arsenal.reloadSpeed = survivor.reload;
    seat.arsenal.meleeBoost = survivor.melee;
    loadout = isDefined(gun) ? takeGun(loadout, gun) : loadout;
    loadout = isDefined(melee) ? { ...loadout, melee } : loadout;
    loadout = isDefined(grenades) ? stockExplosive(loadout, "grenade", grenades) : loadout;
    seat.arsenal.loadout = loadout;

    if (isDefined(points)) {
      this.#run.score = scorePickup(this.#run.score, points);
    }
  }

  /**
   * Throws a grenade toward the point aimed at, if one's left: it arcs there, lands and goes off
   * a moment later.
   *
   * @param seat Who throws it
   * @param input The frame's input, for the point aimed at
   */
  #throwGrenade(seat: TSeat, input: TFrameInput): void {
    const spent = spendExplosive(seat.arsenal.loadout, "grenade");

    if (!spent) {
      this.#refuse();

      return;
    }

    const from = seat.player.bodyCenter;
    const { range, speed, peak } = GRENADE_THROW;
    const flight = shellFlight(from, seat.aim, input.target, range, speed);

    seat.arsenal.loadout = spent;
    this.#explosives.lob("grenade", from, flight.to, flight.seconds, peak, EXPLOSIVES.grenade.blast);
    this.#feedback.toss(from);
  }

  /**
   * Plants a sensor bomb at the player's feet, if one's left.
   *
   * @param seat Who plants it
   */
  #plantMine(seat: TSeat): void {
    const spent = spendExplosive(seat.arsenal.loadout, "mine");

    if (!spent) {
      this.#refuse();

      return;
    }

    seat.arsenal.loadout = spent;
    this.#explosives.plant({ x: seat.player.pos.x, y: seat.player.pos.y }, EXPLOSIVES.mine.blast);
  }

  /**
   * The points multiplier from double points.
   *
   * @returns 2 while double points runs, 1 otherwise
   */
  get #pointsFactor(): number {
    return this.#powerUps.buffs.doublePoints > 0 ? 2 : 1;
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
    this.#feedback.sound("buy");
    this.#hud.react("success");
  }

  /**
   * Something couldn't be used: a buzz, and the prompt shakes red.
   */
  #refuse(): void {
    this.#feedback.sound("denied");
    this.#hud.react("fail");
  }

  /**
   * Uses a station: buys or refills a weapon, or pays the bench and opens the upgrade picker.
   *
   * @param engine The engine object
   * @param seat Who uses it
   * @param station The station
   */
  #use(engine: Engine, seat: TSeat, station: TStation): void {
    const used = useStation(station, seat.arsenal.loadout, this.#run.score);

    if (!isDefined(used)) {
      this.#refuse();

      return;
    }

    seat.arsenal.loadout = used.loadout;
    this.#run.score = spend(this.#run.score, used.price);
    this.#paid();

    if (used.pick) {
      this.#run.choices = seat.arsenal.rollBench(this.#world.perks.owned);
      this.#run.picker = this.#seats.indexOf(seat);
      this.#run.highlighted = 0;
      this.#setPhase(engine, "picking");
    }

    if (isDefined(used.deploy)) {
      this.#deploy(seat, used.deploy);
    }
  }

  /**
   * Sets a defense down in the nearest clear spot in front of the player, as strong as the round's
   * zombies are tough.
   *
   * @param seat Who sets it down
   * @param id The defense
   */
  #deploy(seat: TSeat, id: TDefenseId): void {
    const feet = { x: seat.player.pos.x, y: seat.player.pos.y };
    const spot = setDownSpots(feet, seat.aim, DEPLOY_REACH).find(found => this.#defenses.clear(found)) ?? feet;

    this.#defenses.deploy(id, spot, roundPlan(this.#roundNumber).zombieHealth / roundPlan(1).zombieHealth);
    this.#feedback.clink(spot);
  }

  /**
   * Moves the picker's highlight, and applies an upgrade once one is picked. The bench is already
   * paid for, so there is no way out but picking.
   *
   * @param engine The engine object
   * @param picked The index picked this frame, or `null`
   * @param navigate How far to move the highlight
   */
  #pickUpgrade(engine: Engine, picked: TNullable<number>, navigate: number): void {
    const { choices } = this.#run;
    const seat = this.#seats[this.#run.picker] ?? this.#lead;
    const pick = isDefined(picked) ? choices[picked] : undefined;

    this.#run.highlighted = (this.#run.highlighted + navigate + choices.length) % choices.length;

    if (isDefined(pick)) {
      const was = levelOf(seat.arsenal.gun);

      seat.arsenal.improve(pick);
      this.#run.choices = [];
      this.#setPhase(engine, "playing");
      this.#celebrate(seat, was, levelOf(seat.arsenal.gun), pick);
    }
  }

  /**
   * Celebrates the gun in hand leveling up: a chime and a ring of its tier's color, with the new
   * level called out, the new tier when it reaches one, or the mod it took.
   *
   * @param seat Whose gun it is
   * @param was The gun's level before
   * @param level Its level now
   * @param pick What was picked
   */
  #celebrate(seat: TSeat, was: number, level: number, pick: TBenchPick): void {
    const gun = seat.arsenal.gun;
    const tierUp = tierAt(level) > tierAt(was);
    const calls: Readonly<Record<TBenchPick["kind"], string>> = {
      upgrade: tierUp ? `${tierFor(level).name} ${gunName(gun)}` : `Lv ${level}`,
      mod: pick.kind === "mod" ? MODS[pick.id].name : "",
      evolution: gunName(gun),
    };

    this.#feedback.upgrade(seat.player.bodyCenter, tierGlow(level, gun.evolved), calls[pick.kind], tierUp || pick.kind !== "upgrade");

    // An evolution is the biggest moment a gun has: it lands like a boss kill.
    if (pick.kind === "evolution") {
      this.#feedback.impact("bossKill");
    }
  }

  /**
   * Spawns zombies: by the round plan, or in endless mode to keep the testing count alive.
   *
   * @param seconds The frame time
   */
  #spawn(seconds: number): void {
    const alive = this.#horde.count;

    if (isDefined(this.#run.endlessTarget)) {
      this.#run.endlessTimer -= seconds;

      if (this.#run.endlessTimer <= 0 && alive < this.#run.endlessTarget) {
        const missing = this.#run.endlessTarget - alive;

        this.#run.endlessTimer = SETTINGS.endless.spawnInterval;

        for (let count = 0; count < Math.min(missing, 1 + Math.floor(missing / ENDLESS_BATCH_DIVISOR)); count++) {
          const kind = pickKind(ENDLESS_ROUND, this.#random);

          this.#horde.spawn(kind, kindHealth(kind, SETTINGS.endless.zombieHealth), 1);
        }
      }

      return;
    }

    const step = stepRounds(this.#run.rounds, seconds, alive, SETTINGS.rounds.breakSeconds);
    const plan = roundPlan(Math.max(step.state.round, 1));

    this.#run.rounds = step.state;

    for (let count = 0; count < step.spawn; count++) {
      const kind = pickKind(step.state.round, this.#random);
      // Hounds run as a pack of equals; anything else can come as an elite.
      const elite = plan.special === "hounds" ? null : rollElite(step.state.round, this.#random);

      this.#horde.spawn(kind, kindHealth(kind, plan.zombieHealth), plan.speedFactor, elite);
    }

    if (isDefined(step.started)) {
      this.#run.roundStartedAt = this.#run.seconds;
      this.#feedback.sound("roundStart");
      // Every round opens a fresh allowance of power-ups, and a fresh second wind.
      this.#powerUps.newRound();
      for (const seat of this.#seats) {
        seat.player.secondWind ||= this.#owns("secondWind");
      }

      // A boss round opens with the boss of its turn, ahead of its smaller wave, and the Butcher's
      // round with the Butcher, ahead of a full one.
      const leader = plan.special === "boss" ? bossFor(step.started) : plan.special === "butcher" ? "butcher" : null;

      if (isDefined(leader)) {
        this.#horde.spawn(leader, kindHealth(leader, plan.zombieHealth), plan.speedFactor);
        this.#feedback.roar();
      }
    }

    if (isDefined(step.cleared)) {
      this.#run.cleared = step.cleared;
      this.#rejoin();
      this.#run.score = scoreRound(this.#run.score, step.cleared, SETTINGS.scoring);
      this.#feedback.roundCleared();
      this.#pickups.gather();

      // Surviving the hounds refills every gun.
      if (specialRound(step.cleared) === "hounds") {
        this.#lead.arsenal.loadout = refillAll(this.#lead.arsenal.loadout);
      }
    }
  }

  /**
   * Starts the next round now, during a break, for a bonus that grows with the time skipped.
   */
  #rush(): void {
    const early = this.#endless ? null : startEarly(this.#run.rounds);

    if (!isDefined(early)) {
      return;
    }

    this.#run.rounds = early.state;
    this.#run.score = scoreEarly(this.#run.score, early.state.round + 1, early.skipped, SETTINGS.scoring);
    this.#feedback.rushed();
  }

  /**
   * Scores a kill by the zombie's kind and drops its pickups. A bloater bursts, hurting the player
   * nearby, and leaves a pool of acid.
   *
   * @param zombie The zombie that died
   */
  #onKill(zombie: Zombie): void {
    const position = zombie.pos.clone();

    this.#scoreKill(zombie);
    this.#feedback.kill(zombie);

    const power = rollPowerUp(this.#random, this.#powerUps.dropped, SETTINGS.powerUps);

    if (isDefined(power)) {
      this.#powerUps.drop(power, { x: position.x + 8, y: position.y });
    }

    this.#pickups.drop(rollDrops(this.#roundNumber, ZOMBIES[zombie.kind].points, SETTINGS.drops, isLow(this.#lead.arsenal.gun.ammo), this.#random), position);

    // The Butcher leaves a cache behind: a free pick at the bench, wherever the player is.
    if (zombie.kind === "butcher") {
      this.#pickups.drop([{ kind: "cache", amount: 1 }], position);
    }

    if (zombie.kind === "bloater") {
      const { blastRadius, blastDamage: damage } = SETTINGS.bloater;

      this.#feedback.explode("bloater", position, blastRadius);
      this.#effects.spill(position);
      this.#blastAround(position, blastRadius, damage);
      this.#setOffBarrels(position, blastRadius);
    }
  }

  /**
   * Scores a kill by the zombie's kind, calling out the combo when it reaches a call.
   *
   * @param zombie The zombie that died
   */
  #scoreKill(zombie: Zombie): void {
    const combo = this.#run.score.combo;

    const elite = isDefined(zombie.elite) ? ELITES[zombie.elite].points : 1;

    this.#run.score = scoreKill(this.#run.score, SETTINGS.scoring, ZOMBIES[zombie.kind].points * elite * this.#pointsFactor);
    this.#feedback.combo(combo, this.#run.score.combo);

    // Bloodthirst heals whoever made the kill: the lead, for kills no one made, such as a trap's.
    if (this.#owns("bloodthirst")) {
      (this.#seats[zombie.lastHitBy ?? 0] ?? this.#lead).player.heal(PERK_EFFECTS.lifesteal);
    }
  }

  /**
   * Lands a boss's slam: a shockwave that hurts the player nearby.
   *
   * @param position Where the boss slammed
   */
  #onSlam(position: TVec): void {
    const { slamRadius, slamDamage } = SETTINGS.powers;

    this.#feedback.explode("slam", position, slamRadius);
    this.#blastAround(position, slamRadius, slamDamage);
  }

  /**
   * Lands a blast on the player and the props around: both take more the closer they stand.
   *
   * @param position The blast's center
   * @param radius How far it reaches
   * @param damage Its damage to the player at the center
   */
  #blastAround(position: TVec, radius: number, damage: number): void {
    this.#hurtAround(position, radius, damage);
    this.#world.carrying.blast(position, radius);
  }

  /**
   * Hurts every player near a blast or splash, the more the closer they stand.
   *
   * @param position Its center
   * @param radius How far it reaches
   * @param damage Its damage at the center
   */
  #hurtAround(position: TVec, radius: number, damage: number): void {
    for (const player of this.#players) {
      const hurt = blastDamage(distance(player.pos, position), radius, damage);

      if (hurt > 0) {
        player.hurt(hurt);
      }
    }
  }

  /**
   * Applies a collected pickup.
   *
   * @param kind What it was
   * @param amount Coins, or magazines for the gun in hand
   * @param collector The player who collected it, by seat
   */
  #onCollect(kind: TDropKind, amount: number, collector: number): void {
    const seat = this.#seats[collector] ?? this.#lead;

    this.#feedback.collect(kind);

    switch (kind) {
      case "coin":
        this.#run.score = scorePickup(this.#run.score, amount * this.#pointsFactor);
        break;

      case "ammo":
        seat.arsenal.collectAmmo(amount);
        break;

      // A cache opens the bench's picker where the player stands, already paid for.
      case "cache":
        this.#run.choices = seat.arsenal.rollBench(this.#world.perks.owned);
        this.#run.picker = collector;
        this.#run.highlighted = 0;
        this.#setPhase(this.engine, "picking");
        break;
    }
  }

  /**
   * Gets the second player's corner of the HUD, when two play.
   *
   * @returns The second player, or `null` alone
   */
  #partnerHud(): TNullable<THudPartner> {
    const partner = this.#seats[1];

    if (!partner) {
      return null;
    }

    const { player, arsenal, standing, inReach } = partner;
    const { ammo } = arsenal.gun;

    return {
      portrait: PortraitUrls[this.#choice.partner],
      health: player.health.current / player.health.max,
      gun: `${gunName(arsenal.gun)} ${ammo.magazine} / ${ammo.reserve}`,
      standing: standing.state,
      bleed: standing.state === "down" ? standing.bleed : 0,
      prompt: inReach && !isDefined(inReach.offer.blocked) ? `${inReach.offer.hold ? "Hold A" : "A"}: ${inReach.offer.label}` : null,
    };
  }

  /**
   * Gets what the run's mode asks, beside the round: the time left against the clock, or the
   * round to reach.
   *
   * @returns The text, or `null` in survival
   */
  #goal(): TNullable<string> {
    const left = timeLeft(this.#choice.mode, this.#run.seconds);

    if (isDefined(left)) {
      return `${clock(left)} left`;
    }

    return this.#choice.mode === "target" ? `of ${MODE_RULES.targetRound}` : null;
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
   * Gets the message to show mid-screen, if any.
   *
   * @returns The banner, or `null`
   */
  #banner(): TNullable<TBanner> {
    if (this.#endless) {
      return null;
    }

    const { round, phase, timer } = this.#run.rounds;

    if (phase === "break") {
      const countdown = `${roundName(round + 1)} in ${Math.ceil(timer)}`;
      // Clearing a hound round refilled every gun.
      const reward = specialRound(round) === "hounds" ? "Ammo refilled · " : "";

      // Starting now pays for what's left of the break.
      const early = timer > 0 ? earlyBonus(round + 1, timer, SETTINGS.scoring) : undefined;

      return round < DEBUG.round ? { title: "Get ready", subtitle: countdown, early } : { title: `Round ${round} cleared`, subtitle: `${reward}${countdown}`, early };
    }

    if (this.#run.seconds - this.#run.roundStartedAt >= ROUND_BANNER_SECONDS) {
      return null;
    }

    const special = specialRound(round);
    const subtitles = { hounds: "The hounds are loose", boss: `The ${ZOMBIES[bossFor(round)].name} is coming`, butcher: "The Butcher is here" } as const;

    return isDefined(special) ? { title: `Round ${round}`, subtitle: subtitles[special] } : { title: `Round ${round}` };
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

    const gun = (this.#seats[this.#run.picker] ?? this.#lead).arsenal.gun;
    const level = levelOf(gun) + 1;
    const tier = lookOf(level, gun.evolved);
    const ranks = ranksOf(gun.upgrades);
    const evolution = EVOLUTIONS[gun.id];
    const owned = this.#world.perks.owned;

    return {
      // Marked for the second player when it's theirs.
      gun: `${this.#run.picker > 0 ? "P2 · " : ""}${gunName(gun)}`,
      level,
      tier: { name: tier.name, color: tierColor(tier), up: !gun.evolved && tierAt(level) > tierAt(level - 1) },
      choices: this.#run.choices.map(choice => this.#offered(choice, gun, ranks)),
      mods: gun.mods.map(mod => MODS[mod].name),
      // What the gun can become, and what it still needs, until it has.
      evolution: gun.evolved
        ? null
        : { name: evolution.name, needs: [{ name: MODS[evolution.mod].name, owned: gun.mods.includes(evolution.mod) }, { name: PERKS[evolution.perk].name, owned: owned.has(evolution.perk) }] },
      highlighted: this.#run.highlighted,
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
  #offered(pick: TBenchPick, gun: TOwnedGun, ranks: Readonly<Record<TUpgradeId, number>>): TPickerChoice {
    if (pick.kind === "mod") {
      return { kind: "mod", name: MODS[pick.id].name, description: MODS[pick.id].description };
    }

    if (pick.kind === "evolution") {
      return { kind: "evolution", name: EVOLUTIONS[gun.id].name, description: EVOLUTIONS[gun.id].description };
    }

    return { kind: "upgrade", ...UPGRADES[pick.id], rank: ranks[pick.id] + 1, stat: previewUpgrade(gun, pick.id) };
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
   * Shows the crosshair at the mouse while playing with one, its gap as wide as shots can stray
   * at the mouse's distance from the player.
   *
   * @param input The frame's input
   * @param real The real time passed
   */
  #updateCrosshair(input: TFrameInput, real: number): void {
    const visible = this.#phase === "playing" && input.device === "keyboard" && !this.#lead.player.dead && isDefined(input.target);
    const spread = visible && isDefined(input.target) ? this.#pageDistance(this.#lead.player.bodyCenter, input.target) * Math.tan(this.#lead.arsenal.spread) : 0;

    this.#crosshair.update(real, visible, spread);
  }

  /**
   * Measures how far apart two points in the world are on the page, in pixels.
   *
   * @param from One point
   * @param to The other
   * @returns The distance
   */
  #pageDistance(from: TVec, to: TVec): number {
    const page = (point: TVec): Vector => this.engine.screen.worldToPageCoordinates(vec(point.x, point.y));

    return page(from).distance(page(to));
  }

  /**
   * Shows this frame's numbers on the HUD.
   *
   * @param device The device used last
   */
  #updateHud(device: TFrameInput["device"]): void {
    const { loadout, gun } = this.#lead.arsenal;
    const { ammo } = gun;
    const level = levelOf(gun);
    const tier = lookOf(level, gun.evolved);
    const playing = this.#phase === "playing";

    this.#hud.update({
      health: this.#lead.player.health,
      score: this.#run.score.score,
      multiplier: multiplier(this.#run.score, SETTINGS.scoring),
      round: this.#endless ? null : this.#roundNumber,
      goal: this.#endless ? null : this.#goal(),
      portrait: PortraitUrls[this.#choice.survivor],
      partner: this.#partnerHud(),
      ammo: {
        magazine: ammo.magazine,
        reserve: ammo.reserve,
        reload: ammo.reloading > 0 ? 1 - ammo.reloading / ammo.reloadTime : null,
      },
      weapons: {
        gun: gun.id,
        gunName: gunName(gun),
        level,
        tierColor: tierColor(tier),
        other: loadout.guns.find((_, index) => index !== loadout.active)?.id ?? null,
        melee: loadout.melee,
        explosives: loadout.explosives,
      },
      prompt: playing ? (this.#world.carrying.heldOffer ?? this.#lead.inReach?.offer ?? null) : null,
      banner: playing ? this.#banner() : null,
      call: playing ? this.#feedback.call : null,
      boss: this.#bossBar(),
      perks: [...this.#world.perks.owned].map(perk => PERKS[perk]),
      buffs: (["doublePoints", "instakill"] as const)
        .filter(id => this.#powerUps.buffs[id] > 0)
        .map(id => ({ ...POWER_UPS[id], seconds: this.#powerUps.buffs[id] })),
      alive: this.#horde.count,
      kills: this.#run.score.kills,
      cooldowns: [this.#lead.player.dashReadiness],
      fps: this.#showFps ? this.#fps : null,
      device,
      hint: this.#run.seconds < HINT_SECONDS,
    });
    this.#hud.showPicker(this.#picker());
  }

  /**
   * Switches phase, freezing the world unless playing.
   *
   * @param engine The engine object
   * @param phase The new phase
   */
  #setPhase(engine: Engine, phase: TPhase): void {
    this.#phase = phase;
    this.#updateTimescale(engine);

    if (phase !== "playing") {
      this.#feedback.settle();
    }

    this.#hud.show(phase !== "title");

    if (phase === "over") {
      const { earned, kills, bestCombo } = this.#run.score;

      // The run is ranked by everything earned, not what was left unspent.
      this.#menu.showSummary({ round: this.#endless ? null : this.#roundNumber, score: earned, kills, bestCombo, seconds: this.#run.seconds, outcome: this.#run.outcome });
    }
    else {
      this.#menu.show(phase === "title" || phase === "paused" ? phase : null);
    }
  }

  /**
   * Builds a run's town from a fresh seed: the one in the page address, or the one the player
   * loaded, or a random one. The run's dice roll from it too, so a seed replays the same town and
   * the same rolls. Fits the camera to the town.
   *
   * @returns The town
   */
  #buildWorld(): World {
    this.#chosen = this.#chosenSeed();
    this.#seed = this.#chosen ?? randomSeed();
    this.#dice = seededRandom(mixSeed(this.#seed.value, DICE_SALT));

    // The menu doesn't exist yet for the very first town.
    if (isDefined(this.#menu)) {
      this.#menu.seed = this.#seed.text;
    }

    const world = new World({
      scene: this,
      seed: this.#seed.value,
      level: this.#level,
      horde: this.#horde,
      random: this.#random,
      carry: {
        blast: center => this.#blowUp(center),
        detonate: barrel => this.#detonate(barrel),
        land: () => this.#feedback.sound("board"),
        struck: at => this.#feedback.knock(at),
        broke: (at, chips) => this.#feedback.shatter(at, chips),
      },
      box: {
        tick: (at, step) => this.#feedback.reelTick(at, step),
        reveal: (at, color) => this.#feedback.reveal(at, color),
      },
    });

    this.#fitCamera();

    return world;
  }

  /**
   * Gets the seed the player chose: the page address's, or the one they loaded.
   *
   * @returns The seed, or `null` for a random one each run
   */
  #chosenSeed(): TSeed | null {
    return (DEBUG.seed ? seedOf(DEBUG.seed) : null) ?? this.#loaded;
  }

  /**
   * Starts a run as the player picked, once the survivor's body has loaded: on the town behind the
   * menu, refitted for that survivor, unless it isn't the town wanted, which is built first.
   *
   * @param engine The engine object
   * @param choice Who to play as, and how
   * @param loaded The seed loaded, or `null` for a random town
   */
  #choose(engine: Engine, choice: TRunChoice, loaded: TSeed | null): void {
    // Pressed again while a body loads, the first press goes on.
    if (this.#choosing) {
      return;
    }

    // Playing together needs a gamepad for the second player, which browsers only show once a
    // button on it is pressed.
    if (choice.players > 1 && !DEBUG.scripted && !engine.input.gamepads.at(0).isConnected) {
      this.#feedback.sound("denied");
      this.#menu.note("Connect a gamepad for player 2, and press a button on it");

      return;
    }

    this.#choosing = true;
    this.#loaded = loaded;

    // Both players' bodies, when two play.
    const bodies = Promise.all([choice.survivor, ...(choice.players > 1 ? [choice.partner] : [])].map(loadSurvivor));

    void tryCatch(bodies).then(([error]) => {
      // A body that won't load leaves the run to Sam, who loads with the game.
      if (error) {
        console.warn(`A survivor's body could not be loaded.`, error);
      }

      this.#choice = error ? { ...choice, survivor: "sam", partner: "sam" } : choice;
      this.#choosing = false;

      if (this.#chosenSeed()?.value !== this.#chosen?.value) {
        this.#restart(engine);
      }
      else {
        this.#refit(engine);
      }
    });
  }

  /**
   * Readies a fresh run on the town as it stands, for the survivor picked: the player, their
   * weapons and the run's score start over, and the survivor's benefits apply once.
   *
   * @param engine The engine object
   */
  #refit(engine: Engine): void {
    const { grid, playerSpawn } = this.#level.data;

    this.#defenses.reset();
    this.#seatPlayers(engine);
    this.#resetSeats(grid, playerSpawn);
    this.#run = createRun();
    this.#seats.forEach(freshen);
    this.#arm();
    this.#setPhase(engine, "playing");
  }

  /**
   * Seats as many players as picked: the lead's controls hand the gamepad to a second player, who
   * joins on it, or take it back when they leave.
   *
   * @param engine The engine object
   */
  #seatPlayers(engine: Engine): void {
    const { players } = this.#choice;

    this.#input.pad = leadPad(players);

    while (this.#seats.length > players) {
      this.#seats.pop()?.player.kill();
    }

    while (this.#seats.length < players) {
      this.#seats.push(this.#seat(DEBUG.scripted ? this.#scripted : new PadInput(engine, 0)));
    }
  }

  /**
   * Puts every player back at the start with fresh weapons, the second just beside the first.
   *
   * @param grid The map grid
   * @param spawn The start's tile
   */
  #resetSeats(grid: TGrid, spawn: TTile): void {
    this.#seats.forEach((seat, index) => {
      seat.arsenal.reset();
      seat.player.reset(grid, spawn);
      seat.player.pos.x += index * PARTNER_GAP;
    });
  }

  /**
   * Keeps the camera within the town as it stands.
   */
  #fitCamera(): void {
    const { grid, bounds } = this.#level.data;

    this.#bounds.target = new BoundingBox(bounds.left * grid.tileSize, bounds.top * grid.tileSize, bounds.right * grid.tileSize, bounds.bottom * grid.tileSize);
  }

  /**
   * Starts a fresh run.
   *
   * @param engine The engine object
   * @param phase Where the fresh run starts: playing, or on the title screen
   */
  #restart(engine: Engine, phase: TPhase = "playing"): void {
    // Every run builds its town afresh.
    this.#world.dispose();
    this.#world = this.#buildWorld();

    const { grid, playerSpawn } = this.#level.data;

    this.#horde.reset();
    this.#bullets.reset();
    this.#explosives.reset();
    this.#defenses.reset();
    this.#pickups.reset();
    this.#effects.reset();
    this.#feedback.reset();
    this.#powerUps.reset();
    this.#seatPlayers(engine);
    this.#resetSeats(grid, playerSpawn);
    this.#rig.track(this.#lead.player.pos, ZERO);
    this.#rig.snap();
    this.#run = createRun();
    this.#seats.forEach(freshen);
    this.#arm();
    this.#setPhase(engine, phase);
  }
}
