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
import type { Fires } from "./fires";

import { isDefined } from "@eoussama/core";

import { propSprite } from "../art/map-art";
import { dentedSprite, readyDented, WEAR_STAGES } from "../art/wear";
import { ARMOR, VEHICLES } from "../content/vehicles";
import { BoxIndex } from "../core/box-index";
import { SHAKE, shakeSway, wearOf, wearStage } from "../core/carry";
import { carTrouble, leapHeight } from "../core/cars";
import { blastDamage } from "../core/hazards";
import { ledgerSection } from "../core/ledger";
import { inSwing } from "../core/melee";
import { boxMiddle, circleTouchesBox, closestInBox, distance } from "../core/vec";
import { SETTINGS } from "../settings";
import { hoodOf } from "../world/burning";
import { CAR_PROPS } from "../world/cars";



/**
 * How wide the buckets cars are filed in are, in world units: about a car.
 */
const BUCKET = 128;

/**
 * How far out of view a car still smokes and burns, in world units.
 */
const NEAR = 120;

/**
 * Seconds between the puffs off a car that smokes, and off one on fire, and between its flames' flickers.
 */
const PUFF_EVERY = { smoke: 0.24, fire: 0.11 } as const;
const FLICKER_EVERY = 0.13;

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
  /** What tells it from the rest, the same on every device that plays along: the tile its base starts on */
  readonly key: string;
  /** Which it is, in the order they came with the town */
  readonly own: number;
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
  /** Seconds since it last puffed smoke, and since its flames last flickered */
  puffed: number;
  flickered: number;
  /** What shows its flames */
  fire: readonly Actor[];
}

/**
 * How a car that isn't as it came with the town is now.
 */
interface TCarState {
  readonly health: number;
  readonly wrecked: boolean;
}

/**
 * What cars tell the scene, for blasts, light, smoke and sound.
 */
export interface TCarListeners {
  /** A shot or a blow landed on one, and it held */
  readonly struck: (at: TVec) => void;
  /** One caught fire */
  readonly caught: (at: TVec) => void;
  /** One smokes, thick and black once it's on fire */
  readonly smoke: (at: TVec, thick: boolean) => void;
  /** One's flames flickered: where they start, and the ground they burn over */
  readonly flicker: (at: TVec, ground: TVec) => void;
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
  readonly #cars = new Map<string, TStanding>();
  /** The cars, filed by all they cover, as drawn and on the ground, which is what stops a shot */
  readonly #drawn = new BoxIndex<TStanding>(BUCKET);
  /** Those that aren't as they came with the town */
  readonly #hurt = new Set<TStanding>();
  /** Those with something still going on: they shake, smoke or burn */
  readonly #lively = new Set<TStanding>();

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
    const inWorld = ({ left, top, right, bottom }: TBox): TBox => ({ left: left * tileSize, top: top * tileSize, right: right * tileSize, bottom: bottom * tileSize });

    for (const { id, spec, image, base } of props) {
      const car = CAR_PROPS.get(spec.name);
      const body = shown.get(id)?.body;

      if (!car || !base || !body) {
        continue;
      }

      const { x, y, up } = hoodOf(car.lies, base);
      const most = VEHICLES[car.make].health * (car.armored ? ARMOR : 1);
      const ground = inWorld(base);

      const standing: TStanding = {
        key: `${Math.floor(base.left)},${Math.floor(base.top)}`,
        own: this.#cars.size,
        car,
        most,
        base: ground,
        middle: boxMiddle(ground),
        hood: { x: x * tileSize, y: y * tileSize },
        flames: { x: x * tileSize, y: (y - up) * tileSize },
        body,
        home: { x: body.pos.x, y: body.pos.y },
        look: propSprite(spec.name),
        health: most,
        stage: 0,
        wrecked: false,
        by: 0,
        fuse: SETTINGS.cars.fuse,
        shaking: 0,
        leaping: 0,
        embers: 0,
        puffed: 0,
        flickered: 0,
        fire: [],
      };

      readyDented(standing.look);
      this.#cars.set(standing.key, standing);
      // Its base starts a little lower than its picture ends.
      this.#drawn.add(inWorld({ left: Math.min(image.left, base.left), top: image.top, right: Math.max(image.right, base.right), bottom: Math.max(image.bottom, base.bottom) }), standing);
    }
  }

  /**
   * How every car that isn't as it came with the town is.
   */
  readonly ledger: TLedgerSection = ledgerSection<TCarState>({
    list: () => Array.from(this.#hurt, ({ key, health, wrecked }) => [key, { health, wrecked }] as const),
    put: (key, { health, wrecked }) => {
      const car = this.#cars.get(String(key));

      if (car) {
        this.#make(car, health, wrecked);
      }

      return isDefined(car);
    },
    drop: (key) => {
      const car = this.#cars.get(String(key));

      if (car) {
        this.#make(car, car.most, false);
      }
    },
  });

  /**
   * Makes a car as it is on another device.
   *
   * @param car The car
   * @param health How much it has left there
   * @param wrecked Whether it blew up there
   */
  #make(car: TStanding, health: number, wrecked: boolean): void {
    if (wrecked) {
      if (!car.wrecked) {
        this.#wreck(car);
      }

      return;
    }

    if (car.wrecked) {
      car.wrecked = false;
      car.embers = 0;
      car.stage = 0;
      car.fuse = SETTINGS.cars.fuse;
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
   * Lands a shot where it was stopped, on the car there, if there is one.
   *
   * @param at Where
   * @param amount How hard it hits, in pistol hits
   */
  strike(at: TVec, amount: number): void {
    const front = this.#drawn.at(at).reduce<TNullable<TStanding>>((nearest, car) => (nearest && nearest.base.bottom >= car.base.bottom ? nearest : car), null);

    if (front) {
      this.#hit(front, amount);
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
   * Finds how close the nearest car on fire is, for how loud it crackles.
   *
   * @param at Where from
   * @returns How far off it is, or `Infinity` with none
   */
  closest(at: TVec): number {
    let nearest = Infinity;

    for (const { fire, hood } of this.#lively) {
      if (fire.length > 0) {
        nearest = Math.min(nearest, distance(hood, at));
      }
    }

    return nearest;
  }

  /**
   * Lets the cars that took damage shake, smoke, burn and blow up.
   *
   * @param view What the camera shows, in world units
   * @param seconds The frame time
   */
  update(view: TBox, seconds: number): void {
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
    return this.#drawn.itemsNear({ left: at.x - reach, top: at.y - reach, right: at.x + reach, bottom: at.y + reach }).filter(({ base }) => circleTouchesBox(at, reach, base));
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

    // The next look is painted ahead of the blow that needs it, as it takes a moment.
    if (stage < WEAR_STAGES) {
      dentedSprite(look, stage + 1);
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

    car.shaking = Math.max(0, car.shaking - seconds);
    car.leaping = Math.max(0, car.leaping - seconds);

    const tremble = !wrecked && fuse < TREMBLE.seconds ? Math.sin(fuse * TREMBLE.rate) * TREMBLE.distance * (1 - fuse / TREMBLE.seconds) : 0;

    body.pos.setTo(home.x + shakeSway(car.shaking) + tremble, home.y - leapHeight(car.leaping, SETTINGS.cars.leap));
  }

  /**
   * Shows a car's flames while it's on fire, taller the nearer it is to blowing up, and dying down as it burns out.
   *
   * @param car The car
   * @param burns Whether it's on fire
   */
  #burn(car: TStanding, burns: boolean): void {
    const { flames, body, own, wrecked } = car;

    if (!burns) {
      car.fire.forEach(actor => this.#stage.remove(actor));
      car.fire = [];

      return;
    }

    if (car.fire.length === 0) {
      car.fire = this.#fires.kindle(flames, body.z + 0.001, own);

      if (!wrecked) {
        this.#on.caught(flames);
      }
    }

    const share = wrecked ? Math.min(1, (car.embers / SETTINGS.cars.embers) * 2) : 1 - car.fuse / SETTINGS.cars.fuse;
    const size = FLAMES.least + (FLAMES.most - FLAMES.least) * share;

    car.fire.forEach(actor => actor.scale.setTo(size, size));
  }

  /**
   * Has a car smoke, and its flames light up what's around it.
   *
   * @param car The car
   * @param burns Whether it's on fire
   * @param seconds The frame time
   */
  #smoke(car: TStanding, burns: boolean, seconds: number): void {
    car.puffed += seconds;
    car.flickered += seconds;

    if (car.puffed >= (burns ? PUFF_EVERY.fire : PUFF_EVERY.smoke)) {
      car.puffed = 0;
      this.#on.smoke(car.flames, burns);
    }

    if (burns && car.flickered >= FLICKER_EVERY) {
      car.flickered = 0;
      this.#on.flicker(car.flames, car.hood);
    }
  }
}
