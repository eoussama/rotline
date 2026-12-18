import type { TNullable } from "@eoussama/core";
import type { Engine } from "excalibur";
import type { TAmmo } from "../core/ammo";
import type { TDropKind } from "../core/drops";
import type { TParsedMap } from "../core/grid";
import type { TRoundState } from "../core/rounds";
import type { TScore } from "../core/scoring";
import type { TVec } from "../core/vec";
import type { TFrameInput } from "../input/player-input";
import type { TBanner } from "../ui/hud";

import { invariant, isDefined } from "@eoussama/core";
import { BoundingBox, Scene } from "excalibur";

import { Player } from "../actors/characters/player";
import { MapView } from "../actors/map-view";
import { createSurvivorSkin, zombieSkins } from "../art/wardrobe";
import { addAmmo, createAmmo, fire, isLow, startReload, tickAmmo } from "../core/ammo";
import { rollDrops } from "../core/drops";
import { parseMap } from "../core/grid";
import { createRounds, roundPlan, stepRounds } from "../core/rounds";
import { createScore, multiplier, scoreKill, scoreRound, tickScore } from "../core/scoring";
import { add, length, scale } from "../core/vec";
import { DEBUG } from "../debug";
import { PlayerInput } from "../input/player-input";
import { TouchSticks } from "../input/touch-sticks";
import { TEST_ROOM } from "../maps/test-room";
import { SETTINGS } from "../settings";
import { Bullets } from "../systems/bullets";
import { Horde } from "../systems/horde";
import { Pickups } from "../systems/pickups";
import { clock, Hud, points } from "../ui/hud";



/**
 * Whether the game is running, paused or over.
 */
type TPhase = "playing" | "paused" | "over";

/**
 * How far in front of the player bullets appear.
 */
const MUZZLE_OFFSET = 6;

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
 * How much the + and - testing keys change the endless zombie count.
 */
const ENDLESS_STEP = 25;

/**
 * In endless mode, each spawn tick adds one zombie, plus one for every this many missing.
 */
const ENDLESS_BATCH_DIVISOR = 20;

/**
 * Everything one run tracks, from the first round to death. Restarting replaces it whole.
 */
interface TRun {
  aim: TVec;
  fireCooldown: number;
  seconds: number;
  rounds: TRoundState;
  roundStartedAt: number;
  score: TScore;
  coins: number;
  ammo: TAmmo;
  /** The endless testing mode's zombie count, or `null` to play rounds */
  endlessTarget: TNullable<number>;
  endlessTimer: number;
}

/**
 * Creates a fresh run: a full pistol, no score or coins, and the break before round 1.
 *
 * @returns The run
 */
function createRun(): TRun {
  const { magazine, reserve, maxReserve, reloadTime } = SETTINGS.pistol;

  return {
    aim: { x: 0, y: 1 },
    fireCooldown: 0,
    seconds: 0,
    rounds: createRounds(SETTINGS.rounds.firstBreak),
    roundStartedAt: -Infinity,
    score: createScore(),
    coins: 0,
    ammo: createAmmo(magazine, reserve, maxReserve, reloadTime),
    endlessTarget: DEBUG.zombies,
    endlessTimer: 0,
  };
}

/**
 * The playable scene: one room, the player, rounds of zombies, pickups, and the HUD.
 */
export class GameScene extends Scene {
  readonly #map: TParsedMap = parseMap(TEST_ROOM, SETTINGS.tileSize);
  #player!: Player;
  #horde!: Horde;
  #bullets!: Bullets;
  #pickups!: Pickups;
  #input!: PlayerInput;
  #hud!: Hud;
  #phase: TPhase = "playing";
  #run: TRun = createRun();
  #fps = 60;
  #pausePressed = false;
  #confirmPressed = false;
  #reloadPressed = false;
  #interrupted = false;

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
   * Builds the room, the player, the systems, input and HUD.
   *
   * @param engine The engine object
   */
  override onInitialize(engine: Engine): void {
    const { grid, playerSpawn, enemySpawns } = this.#map;
    const container = document.getElementById("ui");

    invariant(container, "The page has no #ui element for the HUD");

    this.add(new MapView(grid, enemySpawns));
    this.#player = new Player(createSurvivorSkin());
    this.add(this.#player);
    this.#player.reset(grid, playerSpawn);

    this.#horde = new Horde(this, grid, enemySpawns, zombieSkins(), position => this.#onKill(position));
    this.#bullets = new Bullets(this, grid);
    this.#pickups = new Pickups(this, (kind, amount) => this.#onCollect(kind, amount));
    this.#hud = new Hud(container, {
      onPause: () => {
        this.#pausePressed = true;
      },
      onConfirm: () => {
        this.#confirmPressed = true;
      },
      onReload: () => {
        this.#reloadPressed = true;
      },
    });
    this.#input = new PlayerInput(engine, new TouchSticks(engine.canvas, this.#hud.sticks));

    this.camera.strategy.lockToActor(this.#player);
    this.camera.strategy.limitCameraBounds(new BoundingBox(0, 0, grid.width * grid.tileSize, grid.height * grid.tileSize));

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

    this.camera.zoom = Math.min(screen.width / SETTINGS.resolution.width, screen.height / SETTINGS.resolution.height);

    const seconds = Math.min(elapsed / 1000, MAX_FRAME_SECONDS);
    // Aim is measured from the body, and aim assist pulls toward bodies, not feet.
    const input = this.#input.read(this.#player.bodyCenter, this.#horde.zombies.map(zombie => zombie.bodyCenter));
    const pause = input.pause || this.#pausePressed;
    const confirm = input.confirm || this.#confirmPressed;
    const reload = input.reload || this.#reloadPressed;

    this.#pausePressed = false;
    this.#confirmPressed = false;
    this.#reloadPressed = false;

    if (this.#interrupted && this.#phase === "playing") {
      this.#setPhase(engine, "paused");
    }

    this.#interrupted = false;

    if (isDefined(this.#run.endlessTarget)) {
      this.#run.endlessTarget = Math.min(Math.max(this.#run.endlessTarget + Math.sign(input.zombieStep) * ENDLESS_STEP, 0), SETTINGS.endless.max);
    }

    switch (this.#phase) {
      case "playing":
        if (pause) {
          this.#setPhase(engine, "paused");
        }
        else {
          this.#simulate(engine, input, reload, seconds);
        }
        break;

      case "paused":
        if (pause || confirm) {
          this.#setPhase(engine, "playing");
        }
        break;

      case "over":
        if (pause || confirm) {
          this.#restart(engine);
        }
        break;
    }

    this.#updateHud(input.device);
  }

  /**
   * Moves, shoots, spawns and resolves one frame of play.
   *
   * @param engine The engine object
   * @param input This frame's input
   * @param reload Whether reload was pressed, on any device
   * @param seconds The frame time
   */
  #simulate(engine: Engine, input: TFrameInput, reload: boolean, seconds: number): void {
    const { grid } = this.#map;

    this.#run.seconds += seconds;
    this.#player.step(grid, input.move, input.aim, seconds);

    if (length(input.aim) > 0) {
      this.#run.aim = input.aim;
    }
    else if (length(input.move) > 0) {
      this.#run.aim = input.move;
    }

    this.#shoot(input.fire, reload, seconds);
    this.#spawn(seconds);
    this.#horde.update(this.#player, seconds);
    this.#bullets.update(this.#horde, seconds);
    this.#pickups.update(this.#player.pos, seconds);
    this.#run.score = tickScore(this.#run.score, seconds, SETTINGS.scoring);

    if (this.#player.dead) {
      this.#setPhase(engine, "over");
    }
  }

  /**
   * Reloads and fires the pistol.
   *
   * @param trigger Whether fire is held
   * @param reload Whether reload was pressed
   * @param seconds The frame time
   */
  #shoot(trigger: boolean, reload: boolean, seconds: number): void {
    this.#run.ammo = tickAmmo(this.#run.ammo, seconds);

    if (reload) {
      this.#run.ammo = startReload(this.#run.ammo);
    }

    this.#run.fireCooldown = Math.max(0, this.#run.fireCooldown - seconds);

    if (!trigger || this.#run.fireCooldown > 0) {
      return;
    }

    const shot = fire(this.#run.ammo);

    this.#run.ammo = shot.ammo;

    if (shot.fired) {
      this.#bullets.fire(add(this.#player.bodyCenter, scale(this.#run.aim, MUZZLE_OFFSET)), this.#run.aim);
      this.#run.fireCooldown = SETTINGS.pistol.fireInterval;
    }
  }

  /**
   * Spawns zombies: by the round plan, or in endless mode to keep the testing count alive.
   *
   * @param seconds The frame time
   */
  #spawn(seconds: number): void {
    const alive = this.#horde.zombies.length;

    if (isDefined(this.#run.endlessTarget)) {
      this.#run.endlessTimer -= seconds;

      if (this.#run.endlessTimer <= 0 && alive < this.#run.endlessTarget) {
        const missing = this.#run.endlessTarget - alive;

        this.#run.endlessTimer = SETTINGS.endless.spawnInterval;

        for (let count = 0; count < Math.min(missing, 1 + Math.floor(missing / ENDLESS_BATCH_DIVISOR)); count++) {
          this.#horde.spawn(SETTINGS.endless.zombieHealth, 1);
        }
      }

      return;
    }

    const step = stepRounds(this.#run.rounds, seconds, alive, SETTINGS.rounds.breakSeconds);
    const plan = roundPlan(Math.max(step.state.round, 1));

    this.#run.rounds = step.state;

    for (let count = 0; count < step.spawn; count++) {
      this.#horde.spawn(plan.zombieHealth, plan.speedFactor);
    }

    if (isDefined(step.started)) {
      this.#run.roundStartedAt = this.#run.seconds;
    }

    if (isDefined(step.cleared)) {
      this.#run.score = scoreRound(this.#run.score, step.cleared, SETTINGS.scoring);
    }
  }

  /**
   * Scores a kill and drops its pickups.
   *
   * @param position Where the zombie fell
   */
  #onKill(position: TVec): void {
    this.#run.score = scoreKill(this.#run.score, SETTINGS.scoring);
    this.#pickups.drop(rollDrops(this.#roundNumber, SETTINGS.drops, SETTINGS.drops.ammoRounds, isLow(this.#run.ammo), Math.random), position);
  }

  /**
   * Applies a collected pickup.
   *
   * @param kind What it was
   * @param amount Coins or rounds it gives
   */
  #onCollect(kind: TDropKind, amount: number): void {
    if (kind === "coin") {
      this.#run.coins += amount;
    }
    else {
      this.#run.ammo = addAmmo(this.#run.ammo, amount);
    }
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
      const countdown = `Round ${round + 1} in ${Math.ceil(timer)}`;

      return round === 0 ? { title: "Get ready", subtitle: countdown } : { title: `Round ${round} cleared`, subtitle: countdown };
    }

    return this.#run.seconds - this.#run.roundStartedAt < ROUND_BANNER_SECONDS ? { title: `Round ${round}` } : null;
  }

  /**
   * Shows this frame's numbers on the HUD.
   *
   * @param device The device used last
   */
  #updateHud(device: TFrameInput["device"]): void {
    const ammo = this.#run.ammo;

    this.#hud.update({
      health: this.#player.health,
      coins: this.#run.coins,
      score: this.#run.score.score,
      multiplier: multiplier(this.#run.score, SETTINGS.scoring),
      round: this.#endless ? null : this.#roundNumber,
      ammo: {
        magazine: ammo.magazine,
        reserve: ammo.reserve,
        reload: ammo.reloading > 0 ? 1 - ammo.reloading / ammo.reloadTime : null,
      },
      banner: this.#phase === "playing" ? this.#banner() : null,
      alive: this.#horde.zombies.length,
      fps: this.#fps,
      device,
    });
  }

  /**
   * Switches phase, freezing the world while paused or over.
   *
   * @param engine The engine object
   * @param phase The new phase
   */
  #setPhase(engine: Engine, phase: TPhase): void {
    this.#phase = phase;
    engine.timescale = phase === "playing" ? 1 : 0;

    switch (phase) {
      case "playing":
        this.#hud.showOverlay(null);
        break;

      case "paused":
        this.#hud.showOverlay("paused", "The horde waits for you.");
        break;

      case "over": {
        const { score, kills, bestCombo } = this.#run.score;
        const reached = this.#endless ? "" : `Round ${this.#roundNumber} · `;

        this.#hud.showOverlay("over", `${reached}Score ${points(score)} · Kills ${kills} · Best combo ${bestCombo} · Survived ${clock(this.#run.seconds)}`);
        break;
      }
    }
  }

  /**
   * Starts a fresh run.
   *
   * @param engine The engine object
   */
  #restart(engine: Engine): void {
    const { grid, playerSpawn } = this.#map;

    this.#horde.reset();
    this.#bullets.reset();
    this.#pickups.reset();
    this.#player.reset(grid, playerSpawn);
    this.#run = createRun();
    this.#setPhase(engine, "playing");
  }
}
