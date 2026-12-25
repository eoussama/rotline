import type { TNullable } from "@eoussama/core";
import type { Actor, Sprite } from "excalibur";
import type { TShownProp } from "../art/map-art";
import type { Stage } from "../art/stage";
import type { TBlast } from "../content/weapons";
import type { TAddedProp } from "../core/fragment";
import type { TLedgerSection } from "../core/ledger";
import type { Turn } from "../core/turn";
import type { TBox, TVec } from "../core/vec";
import type { TCar } from "../world/cars";
import type { Blaze, Fires } from "./fires";

import { isDefined } from "@eoussama/core";

import { propSprite } from "../art/map-art";
import { dentedSprite, WEAR_STAGES } from "../art/wear";
import { ARMOR, VEHICLES } from "../content/vehicles";
import { BoxIndex } from "../core/box-index";
import { SHAKE, shakeSway, wearOf, wearStage } from "../core/carry";
import { carTrouble } from "../core/cars";
import { blastDamage } from "../core/hazards";
import { ledgerSection } from "../core/ledger";
import { inSwing } from "../core/melee";
import { inWorld } from "../core/props";
import { shellHeight } from "../core/shot";
import { boxAround, boxMiddle, circleTouchesBox, closestInBox, distance } from "../core/vec";
import { SETTINGS } from "../settings";
import { hoodOf } from "../world/burning";
import { CAR_PROPS } from "../world/cars";



/**
 * How wide the buckets cars are filed in are, in world units: about a car.
 */
const BUCKET = 128;

/**
 * How far out of view a car still smokes, in world units.
 */
const NEAR = 120;

/**
 * Seconds between the puffs off a car that smokes, and off one on fire.
 */
const PUFF_EVERY = { smoke: 0.24, fire: 0.11 } as const;

/**
 * How large a car's flames are as it catches fire, and by the time it blows up, against a burning wreck's.
 */
const FLAMES = { least: 0.45, most: 1.15 } as const;

/**
 * How a car trembles as it's about to blow up: for how many seconds, how far either way, in world units, and how fast.
 */
const TREMBLE = { seconds: 1.4, distance: 1.1, rate: 58 } as const;

/**
 * A car standing about town.
 */
interface TStanding {
  /** Its map object, the same on every device that plays along */
  readonly id: number;
  readonly car: TCar;
  /** Its health when whole */
  readonly most: number;
  readonly base: TBox;
  readonly middle: TVec;
  /** The ground its flames burn over, and where they start */
  readonly hood: TVec;
  readonly flames: TVec;
  readonly body: Actor;
  /** Where its actor is as it stands still */
  readonly home: TVec;
  /** Its sprite whole, which its battered looks are painted from */
  readonly look: Sprite;
  health: number;
  /** How battered it looks now, 0 for whole */
  stage: number;
  /** Whether it blew up */
  wrecked: boolean;
  /** The seat of whoever last hurt it, whose doing it is once it blows up */
  by: number;
  /** Seconds until it blows up, counted down as it burns, or once it has nothing left */
  fuse: number;
  /** Seconds left of its shaking from a blow, of its leap as it blew up, and of its burning out after */
  shaking: number;
  leaping: number;
  embers: number;
  /** Seconds since it last puffed smoke */
  puffed: number;
  /** Its flames, while it's on fire */
  fire: TNullable<Blaze>;
}

/**
 * How a car that isn't as it came with the town is now.
 */
interface TCarState {
  readonly health: number;
  readonly wrecked: boolean;
  /** The seat of whoever last hurt it, for a device that takes over the run */
  readonly by: number;
}

/**
 * How long a car on fire has before it blows up, and its wreck before it burns out, in seconds.
 */
interface TCarTimes {
  readonly fuse: number;
  readonly embers: number;
}

/**
 * What cars tell the scene, for blasts, light, smoke and sound.
 */
export interface TCarListeners {
  /** A shot or a blow landed on one, and it held */
  readonly struck: (at: TVec) => void;
  /** One caught fire: where its flames start, and the ground they burn over */
  readonly caught: (at: TVec, ground: TVec) => void;
  /** One smokes, thick and black once it's on fire */
  readonly smoke: (at: TVec, thick: boolean) => void;
  /** One blew up, in the turn of whoever did it */
  readonly blew: (center: TVec, blast: TBlast) => void;
}

/**
 * The cars standing about town. Shots, blades and blasts wear one down: it cracks and darkens, then smokes, then
 * catches fire, and a few seconds later, or at once if it's shot on, it blows up and leaves a wreck. In the rain it
 * never catches fire, but still blows up once there's nothing left of it.
 */
export class Cars {
  readonly #stage: Stage;
  readonly #turn: Turn;
  readonly #fires: Fires;
  readonly #on: TCarListeners;
  readonly #cars = new Map<number, TStanding>();
  /** The cars, filed by the ground they stand on */
  readonly #ground = new BoxIndex<TStanding>(BUCKET);
  /** Those that aren't as they came with the town */
  readonly #hurt = new Set<TStanding>();
  /** Those with something still going on: they shake, smoke or burn */
  readonly #lively = new Set<TStanding>();
  /** The battered looks still to paint, one a frame, ahead of the first blow to a car that looks so */
  readonly #unpainted: (readonly [look: Sprite, stage: number])[] = [];
  readonly #painted = new Set<string>();

  /**
   * Starts without cars; the town adds them as it's built.
   *
   * @param stage The town's stage
   * @param turn Whose turn it is
   * @param fires What burns about town, whose flames a car's look like
   * @param on What to call as they're hit, burn and blow up
   */
  constructor(stage: Stage, turn: Turn, fires: Fires, on: TCarListeners) {
    this.#stage = stage;
    this.#turn = turn;
    this.#fires = fires;
    this.#on = on;
  }

  /**
   * Takes in the cars among what the town grew by. Wrecks aren't: there's nothing left of them to blow up.
   *
   * @param props The new props
   * @param shown How they're drawn, by their id
   */
  add(props: readonly TAddedProp[], shown: ReadonlyMap<number, TShownProp>): void {
    const { tileSize } = SETTINGS;

    for (const { id, spec, base } of props) {
      const car = CAR_PROPS.get(spec.name);
      const body = shown.get(id)?.body;

      if (!car || !base || !body) {
        continue;
      }

      const { x, y, up } = hoodOf(car.lies, base);
      const most = VEHICLES[car.make].health * (car.armored ? ARMOR : 1);
      const ground = inWorld(base, tileSize);
      const look = propSprite(spec.name);

      const standing: TStanding = {
        id,
        car,
        most,
        base: ground,
        middle: boxMiddle(ground),
        hood: { x: x * tileSize, y: y * tileSize },
        flames: { x: x * tileSize, y: (y - up) * tileSize },
        body,
        home: { x: body.pos.x, y: body.pos.y },
        look,
        health: most,
        stage: 0,
        wrecked: false,
        by: 0,
        fuse: SETTINGS.cars.fuse,
        shaking: 0,
        leaping: 0,
        embers: 0,
        puffed: 0,
        fire: null,
      };

      this.#cars.set(id, standing);
      this.#ground.add(ground, standing);

      if (!this.#painted.has(spec.name)) {
        this.#painted.add(spec.name);

        for (let stage = 1; stage <= WEAR_STAGES; stage++) {
          this.#unpainted.push([look, stage]);
        }
      }
    }
  }

  /**
   * How every car that isn't as it came with the town is.
   */
  readonly ledger: TLedgerSection = ledgerSection<TCarState, TCarTimes>({
    list: () => Array.from(this.#hurt, ({ id, health, wrecked, by, fuse, embers }) => [id, { health, wrecked, by }, { fuse, embers }] as const),
    put: (id, state, times) => {
      const car = this.#cars.get(Number(id));

      if (car) {
        this.#make(car, state, times);
      }

      return isDefined(car);
    },
    drop: (id) => {
      const car = this.#cars.get(Number(id));

      if (car) {
        this.#make(car, { health: car.most, wrecked: false, by: car.by }, { fuse: SETTINGS.cars.fuse, embers: 0 });
      }
    },
  });

  /**
   * Makes a car as it is on another device.
   *
   * @param car The car
   * @param state How it is there
   * @param times How long it has left there
   */
  #make(car: TStanding, state: TCarState, times: TCarTimes): void {
    const { health, wrecked, by } = state;
    const { embers, leap } = SETTINGS.cars;

    car.by = by;
    car.fuse = times.fuse;

    if (wrecked) {
      if (!car.wrecked) {
        this.#wreck(car);
        car.embers = times.embers;

        // One that blew up a while ago has long come down.
        if (embers - times.embers > leap.seconds) {
          car.leaping = 0;
        }
      }

      return;
    }

    if (car.wrecked) {
      car.wrecked = false;
      car.embers = 0;
      car.leaping = 0;
      car.stage = 0;
      car.body.graphics.use(car.look);
    }

    if (health < car.health) {
      car.shaking = SHAKE.seconds;
    }

    this.#wear(car, health);
  }

  /**
   * Checks whether a car that can still blow up stands within reach of a point.
   *
   * @param at The point
   * @param reach How far
   * @returns Whether one does
   */
  stands(at: TVec, reach: number): boolean {
    return this.#within(at, reach).some(({ wrecked }) => !wrecked);
  }

  /**
   * Lands a shot on what stopped it, if that's a car.
   *
   * @param prop What stopped it, by its map object
   * @param amount How hard it hits, in pistol hits
   */
  strike(prop: number, amount: number): void {
    const car = this.#cars.get(prop);

    if (car) {
      this.#hit(car, amount);
    }
  }

  /**
   * Swings a melee weapon at the cars in its reach and arc.
   *
   * @param feet Where whoever swings stands
   * @param aim The way they swing, a unit vector
   * @param reach How far it reaches
   * @param arc How wide it sweeps, in radians
   * @param amount How hard it hits, in pistol hits
   */
  swingAt(feet: TVec, aim: TVec, reach: number, arc: number, amount: number): void {
    for (const car of this.#within(feet, reach)) {
      if (inSwing(feet, aim, closestInBox(feet, car.base), reach, arc)) {
        this.#hit(car, amount);
      }
    }
  }

  /**
   * Lands a blast on every car it reaches, more the closer they stand. One it's too much for goes up a moment
   * after, so a row of them goes one by one.
   *
   * @param center Where the blast is
   * @param radius How far it reaches
   * @param amount How hard it hits at its middle, in pistol hits
   */
  blast(center: TVec, radius: number, amount: number): void {
    const { chain } = SETTINGS.cars;

    for (const car of this.#within(center, radius)) {
      const gap = distance(center, closestInBox(center, car.base));

      this.#hit(car, blastDamage(gap, radius, amount), chain.least + gap * chain.perUnit);
    }
  }

  /**
   * Lets the cars that took damage shake, smoke, burn and blow up.
   *
   * @param view What the camera shows, in world units
   * @param seconds The frame time
   */
  update(view: TBox, seconds: number): void {
    const [next] = this.#unpainted.splice(0, 1);

    if (next) {
      dentedSprite(...next);
    }

    for (const car of this.#lively) {
      const { health, most, wrecked } = car;
      const trouble = wrecked ? (car.embers > 0 && !this.#fires.wet ? "fire" : "none") : carTrouble(health, most, this.#fires.wet, SETTINGS.cars);

      car.embers = Math.max(0, car.embers - seconds);

      if (!wrecked && (health <= 0 || trouble === "fire")) {
        car.fuse = Math.max(0, car.fuse - seconds);

        // Whether it's time is for whoever runs the game to say.
        if (car.fuse === 0 && !this.#turn.follows) {
          this.#wreck(car);
          this.#turn.as(car.by, () => this.#on.blew(car.middle, VEHICLES[car.car.make].blast));

          continue;
        }
      }

      this.#move(car, seconds);
      this.#burn(car, trouble === "fire");

      if (trouble !== "none" && circleTouchesBox(car.hood, NEAR, view)) {
        this.#smoke(car, trouble === "fire", seconds);
      }

      if (trouble === "none" && car.shaking <= 0 && car.leaping <= 0) {
        this.#lively.delete(car);
      }
    }
  }

  /**
   * Lists the cars within reach of a point.
   *
   * @param at The point
   * @param reach How far
   * @returns The cars
   */
  #within(at: TVec, reach: number): TStanding[] {
    return this.#ground.itemsNear(boxAround(at, reach)).filter(({ base }) => circleTouchesBox(at, reach, base));
  }

  /**
   * Lands a blow on a car.
   *
   * @param car The car
   * @param amount How hard, in pistol hits
   * @param wait Seconds until it goes up, should it be too much for it
   */
  #hit(car: TStanding, amount: number, wait = 0): void {
    if (car.wrecked || amount <= 0) {
      return;
    }

    car.shaking = SHAKE.seconds;
    this.#lively.add(car);

    if (wait === 0) {
      this.#on.struck(car.middle);
    }

    // How much it takes is for whoever runs the game to say; everyone sees it shake at once.
    if (this.#turn.follows) {
      return;
    }

    const { health, broken } = wearOf(car.health, amount);

    car.by = this.#turn.seat;
    this.#wear(car, health);

    if (broken) {
      car.fuse = Math.min(car.fuse, wait);
    }
  }

  /**
   * Sets how much a car has left, and shows it.
   *
   * @param car The car
   * @param health How much
   */
  #wear(car: TStanding, health: number): void {
    const { look, most } = car;
    const stage = wearStage(health, most, WEAR_STAGES);

    car.health = health;
    this.#lively.add(car);

    if (health < most) {
      this.#hurt.add(car);
    }
    else {
      this.#hurt.delete(car);
    }

    if (stage === car.stage) {
      return;
    }

    car.stage = stage;

    const sprite = dentedSprite(look, stage);

    void sprite.image.ready.then(() => {
      // Hit again or blown up meanwhile, it looks another way by now.
      if (car.stage === stage && !car.wrecked) {
        car.body.graphics.use(sprite);
      }
    });
  }

  /**
   * Leaves a wreck where a car stood: it leaps off the ground and comes back down burned black, and burns a
   * while longer.
   *
   * @param car The car
   */
  #wreck(car: TStanding): void {
    const { embers, leap } = SETTINGS.cars;

    car.wrecked = true;
    car.health = 0;
    car.embers = embers;
    car.leaping = leap.seconds;
    car.shaking = 0;
    car.body.graphics.use(propSprite(car.car.burnt));
    this.#hurt.add(car);
    this.#lively.add(car);
  }

  /**
   * Moves a car as it shakes from a blow, trembles before it blows up, and leaps as it does.
   *
   * @param car The car
   * @param seconds The frame time
   */
  #move(car: TStanding, seconds: number): void {
    const { body, home, fuse, wrecked } = car;
    const { leap } = SETTINGS.cars;

    car.shaking = Math.max(0, car.shaking - seconds);
    car.leaping = Math.max(0, car.leaping - seconds);

    const tremble = !wrecked && fuse < TREMBLE.seconds ? Math.sin(fuse * TREMBLE.rate) * TREMBLE.distance * (1 - fuse / TREMBLE.seconds) : 0;

    body.pos.setTo(home.x + shakeSway(car.shaking) + tremble, home.y - shellHeight(car.leaping / leap.seconds, leap.height));
  }

  /**
   * Shows a car's flames while it's on fire, taller the nearer it is to blowing up, and dying down as it burns out.
   *
   * @param car The car
   * @param burns Whether it's on fire
   */
  #burn(car: TStanding, burns: boolean): void {
    const { flames, hood, body, id, wrecked } = car;

    if (!burns) {
      if (car.fire) {
        this.#fires.douse(car.fire);
        car.fire = null;
      }

      return;
    }

    if (!car.fire) {
      car.fire = this.#fires.light(flames, hood, body.z + 0.001, id);

      if (!wrecked) {
        this.#on.caught(flames, hood);
      }
    }

    const share = wrecked ? Math.min(1, (car.embers / SETTINGS.cars.embers) * 2) : 1 - car.fuse / SETTINGS.cars.fuse;

    car.fire.resize(FLAMES.least + (FLAMES.most - FLAMES.least) * share);
  }

  /**
   * Has a car smoke.
   *
   * @param car The car
   * @param burns Whether it's on fire
   * @param seconds The frame time
   */
  #smoke(car: TStanding, burns: boolean, seconds: number): void {
    car.puffed += seconds;

    if (car.puffed >= (burns ? PUFF_EVERY.fire : PUFF_EVERY.smoke)) {
      car.puffed = 0;
      this.#on.smoke(car.flames, burns);
    }
  }
}
