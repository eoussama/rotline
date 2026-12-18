import type { Engine } from "excalibur";
import type { TParsedMap } from "../core/grid";
import type { TVec } from "../core/vec";
import type { TFrameInput } from "../input/player-input";

import { invariant } from "@eoussama/core";
import { BoundingBox, Scene } from "excalibur";

import { Player } from "../actors/characters/player";
import { MapView } from "../actors/map-view";
import { survivorSkin, zombieSkins } from "../art/wardrobe";
import { parseMap } from "../core/grid";
import { add, length, scale } from "../core/vec";
import { DEBUG } from "../debug";
import { PlayerInput } from "../input/player-input";
import { TouchSticks } from "../input/touch-sticks";
import { TEST_ROOM } from "../maps/test-room";
import { SETTINGS } from "../settings";
import { Bullets } from "../systems/bullets";
import { Horde } from "../systems/horde";
import { clock, Hud } from "../ui/hud";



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
 * The playable scene: one room, the player, an endless horde, and the HUD.
 */
export class GameScene extends Scene {
  readonly #map: TParsedMap = parseMap(TEST_ROOM, SETTINGS.tileSize);
  #player!: Player;
  #horde!: Horde;
  #bullets!: Bullets;
  #input!: PlayerInput;
  #hud!: Hud;
  #phase: TPhase = "playing";
  #aim: TVec = { x: 0, y: 1 };
  #fireCooldown = 0;
  #seconds = 0;
  #fps = 60;
  #pausePressed = false;
  #confirmPressed = false;
  #interrupted = false;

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
    this.#player = new Player(survivorSkin());
    this.add(this.#player);
    this.#player.reset(grid, playerSpawn);

    this.#horde = new Horde(this, grid, enemySpawns, DEBUG.zombies, zombieSkins());
    this.#bullets = new Bullets(this, grid);
    this.#hud = new Hud(container, {
      onPause: () => {
        this.#pausePressed = true;
      },
      onConfirm: () => {
        this.#confirmPressed = true;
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

    this.#pausePressed = false;
    this.#confirmPressed = false;

    if (this.#interrupted && this.#phase === "playing") {
      this.#setPhase(engine, "paused");
    }

    this.#interrupted = false;
    this.#horde.target = Math.min(Math.max(this.#horde.target + input.zombieStep, 0), SETTINGS.horde.max);

    switch (this.#phase) {
      case "playing":
        if (pause) {
          this.#setPhase(engine, "paused");
        }
        else {
          this.#simulate(engine, input, seconds);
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

    this.#hud.update({
      health: this.#player.health,
      zombies: this.#horde.zombies.length,
      target: this.#horde.target,
      kills: this.#horde.kills,
      seconds: this.#seconds,
      fps: this.#fps,
      device: input.device,
    });
  }

  /**
   * Moves, shoots and resolves one frame of play.
   *
   * @param engine The engine object
   * @param input This frame's input
   * @param seconds The frame time
   */
  #simulate(engine: Engine, input: TFrameInput, seconds: number): void {
    const { grid } = this.#map;

    this.#seconds += seconds;
    this.#player.step(grid, input.move, input.aim, seconds);

    if (length(input.aim) > 0) {
      this.#aim = input.aim;
    }
    else if (length(input.move) > 0) {
      this.#aim = input.move;
    }

    this.#fireCooldown = Math.max(0, this.#fireCooldown - seconds);

    if (input.fire && this.#fireCooldown === 0) {
      const origin = this.#player.bodyCenter;

      this.#bullets.fire(add(origin, scale(this.#aim, MUZZLE_OFFSET)), this.#aim);
      this.#fireCooldown = SETTINGS.pistol.fireInterval;
    }

    this.#horde.update(this.#player, seconds);
    this.#bullets.update(this.#horde, seconds);

    if (this.#player.dead) {
      this.#setPhase(engine, "over");
    }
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
        this.#hud.showOverlay(undefined);
        break;

      case "paused":
        this.#hud.showOverlay("paused", "The horde waits for you.");
        break;

      case "over":
        this.#hud.showOverlay("over", `Kills ${this.#horde.kills} · Survived ${clock(this.#seconds)}`);
        break;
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
    this.#player.reset(grid, playerSpawn);
    this.#aim = { x: 0, y: 1 };
    this.#fireCooldown = 0;
    this.#seconds = 0;
    this.#setPhase(engine, "playing");
  }
}
