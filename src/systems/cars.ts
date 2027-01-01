import type { TNullable } from "@eoussama/core";
import type { Actor } from "excalibur";
import type { TShownProp } from "../art/map-art";
import type { Stage } from "../art/stage";
import type { TBlast } from "../content/weapons";
import type { TBulletIn } from "../core/car-marks";
import type { TCarWorks } from "../core/car-parts";
import type { TCarPose } from "../core/driving";
import type { TAddedProp } from "../core/fragment";
import type { TLedgerSection } from "../core/ledger";
import type { Turn } from "../core/turn";
import type { TBox, TVec } from "../core/vec";
import type { TCar } from "../world/cars";
import type { Blaze, Fires } from "./fires";
import type { TBreakable } from "./horde";
import type { Level } from "./level";

import { isDefined } from "@eoussama/core";

import { CarPicture } from "../art/car-picture";
import { depthAt, slant, straighten } from "../art/depth";
import { propSprite } from "../art/map-art";
import { WEAR_STAGES } from "../art/wear";
import { CAR_SPOTS } from "../content/car-spots";
import { vehicleOf } from "../content/vehicles";
import { BoxIndex } from "../core/box-index";
import { shotThrough } from "../core/car-marks";
import { WHOLE_WORKS } from "../core/car-parts";
import { SHAKE, shakeSway, wearOf, wearStage } from "../core/carry";
import { carTrouble } from "../core/cars";
import { carCovers, carGround, offBy, offCar, onCar } from "../core/driving";
import { blastDamage } from "../core/hazards";
import { ledgerSection } from "../core/ledger";
import { inSwing } from "../core/melee";
import { inWorld } from "../core/props";
import { shellHeight } from "../core/shot";
import { toGround, UPRIGHT } from "../core/slant";
import { boxAround, boxAroundAll, boxMiddle, circleTouchesBox, closest, closestInBox, distance, rotate } from "../core/vec";
import { SETTINGS } from "../settings";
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
 * How little a car must have moved to be taken to stand where it did, in world units, and turned, in a hundredth of
 * that in radians.
 */
const SAME = 0.01;

/**
 * How much nearer the viewer a car's flames are drawn than it is.
 */
const OVER = 0.001;

/**
 * How a car trembles as it's about to blow up: for how many seconds, how far either way, in world units, and how fast.
 */
const TREMBLE = { seconds: 1.4, distance: 1.1, rate: 58 } as const;

/**
 * How long a way round a car left in the way zombies would rather walk than beat their way through it, in tiles.
 */
const TOLL = 14;

/**
 * What was done to a car: whether its engine is gone, and how much of all that hits it wears it, from 0 to 1.
 */
export interface TCarRig {
  readonly gutted: boolean;
  readonly braced: number;
}

/**
 * A car standing about town.
 */
interface TStanding {
  /** Its map object, the same on every device that plays along */
  readonly id: number;
  readonly car: TCar;
  /** Its health when whole */
  readonly most: number;
  /** What it had left as it came with the town, or its wreck did if it was one already */
  readonly came: Pick<TCarState, "health" | "wrecked">;
  /** What it had then of all it takes to go */
  readonly works: TCarWorks;
  /** How the town parked it, and the ground it took up there */
  readonly home: TCarPose;
  readonly parked: readonly TBox[];
  readonly picture: CarPicture;
  /** How it stands now, the ground it takes up, and the box around that */
  pose: TCarPose;
  ground: readonly TBox[];
  whole: TBox;
  /** Whether it came to rest there, for zombies to walk round it */
  rests: boolean;
  /** The ground its flames burn over, and where they start */
  hood: TVec;
  flames: TVec;
  /** How much more it takes, or its wreck does once it blew up */
  health: number;
  braced: TCarRig["braced"];
  /** The holes shot through it */
  holes: number;
  /** Whether it blew up */
  wrecked: boolean;
  /** Whether its wreck was beaten apart too, which leaves nothing of it */
  gone: boolean;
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
 * A car as whoever would drive it sees it.
 */
export interface TCarSight extends Readonly<Pick<TStanding, "id" | "car" | "health" | "most" | "pose" | "works" | "gone">> {
  /** How deep it's drawn where it stands */
  readonly depth: number;
  /** What shows it, to light up as someone may use it */
  readonly view: Actor;
}

/**
 * Shows a car to whoever would drive it.
 *
 * @param standing The car
 * @returns It, as they see it
 */
function sightOf(standing: TStanding): TCarSight {
  const { id, car, health, most, pose, whole, picture, works, gone } = standing;

  return { id, car, health, most, pose, works, gone, depth: depthAt(whole.bottom), view: picture.body };
}

/**
 * Finds where a car's flames burn: over its engine.
 *
 * @param car The car
 * @param pose How it stands
 * @returns The ground they burn over, and where they start
 */
function hoodOf(car: TCar, pose: TCarPose): Pick<TStanding, "hood" | "flames"> {
  const { engine } = vehicleOf(car).body;
  const { x, y } = onCar(pose, engine);

  return { hood: { x, y }, flames: { x, y: y - engine.up * UPRIGHT } };
}

/**
 * Whether a car standing one way might as well stand another, there's so little between them.
 *
 * @param one How it would stand
 * @param other How it stands
 * @returns Whether it might
 */
function standsSame(one: TCarPose, other: TCarPose): boolean {
  const { at, heading } = offBy(one, other);

  return Math.abs(at.x) + Math.abs(at.y) < SAME && Math.abs(heading) < SAME / 100;
}

/**
 * Finds the spot on a car's sides nearest a point.
 *
 * @param car The car
 * @param car.ground The ground it takes up
 * @param at The point
 * @returns The spot, or the point itself when it's in there
 */
function nearestOn({ ground }: TStanding, at: TVec): TVec {
  return closest(ground.map(box => closestInBox(at, box)), spot => distance(at, spot), Infinity)?.item ?? at;
}

/**
 * How a car that isn't as it came with the town is now.
 */
interface TCarState {
  readonly health: number;
  /** The holes shot through it */
  readonly holes: number;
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
  /** Zombies beat on one in their way, or on what's left of it */
  readonly clawed: (at: TVec) => void;
  /** Zombies beat on one, or on whoever's in it, and it held */
  readonly beaten: (id: number) => void;
  /** One caught fire: where its flames start, and the ground they burn over */
  readonly caught: (at: TVec, ground: TVec) => void;
  /** One smokes, thick and black once it's on fire */
  readonly smoke: (at: TVec, thick: boolean) => void;
  /** One blew up, in the turn of whoever did it */
  readonly blew: (id: number, center: TVec, blast: TBlast) => void;
  /** A wreck fell apart */
  readonly fell: (at: TVec) => void;
  /** Whether one comes to no harm, whatever hits it, as with someone in it who's done with their race, or just back at a checkpoint */
  readonly spared: (id: number) => boolean;
}

/**
 * The cars standing about town. Shots, blades and blasts wear one down: it cracks and darkens, then smokes, then
 * catches fire, and a few seconds later, or at once if it's shot on, it blows up and leaves a wreck. In the rain it
 * never catches fire, but still blows up once there's nothing left of it. One left in the zombies' way they beat on
 * till it blows up, and then till its wreck falls apart.
 */
export class Cars {
  readonly #stage: Stage;
  readonly #level: Level;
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
  /** Those that stand elsewhere than the town parked them */
  readonly #away = new Set<TStanding>();

  /**
   * Starts without cars; the town adds them as it's built.
   *
   * @param stage The town's stage
   * @param level The level they stand in
   * @param turn Whose turn it is
   * @param fires What burns about town, whose flames a car's look like
   * @param on What to call as they're hit, burn and blow up
   */
  constructor(stage: Stage, level: Level, turn: Turn, fires: Fires, on: TCarListeners) {
    this.#stage = stage;
    this.#level = level;
    this.#turn = turn;
    this.#fires = fires;
    this.#on = on;
    straighten();
  }

  /**
   * Takes in the cars among what the town grew by. Wrecks that burn aren't: they do for as long as the town stands.
   *
   * @param props The new props
   * @param shown How they're drawn, by their id
   */
  add(props: readonly TAddedProp[], shown: ReadonlyMap<number, TShownProp>): void {
    const { tileSize } = SETTINGS;

    for (const { id, spec, base, ground: stands, askew, worn = 1, works = WHOLE_WORKS } of props) {
      const car = CAR_PROPS.get(spec.name);
      const parked = shown.get(id);

      if (!car || !base || !parked) {
        continue;
      }

      const { health: most } = vehicleOf(car);
      const { faces, burnt, model } = car;
      const wrecked = worn === 0;
      const health = most * (wrecked ? SETTINGS.cars.scrap : worn);
      const ground = stands.map(part => inWorld(part, tileSize));
      const home = { at: boxMiddle(inWorld(base, tileSize)), heading: faces + (askew?.turn ?? 0) };
      const looks = { model, faces, parked, whole: propSprite(spec.name), burnt: burnt === null ? null : propSprite(burnt), shape: vehicleOf(car).body, own: id };
      const picture = new CarPicture(this.#stage, looks, home);

      const standing: TStanding = {
        id,
        car,
        most,
        came: { health, wrecked },
        works,
        home,
        parked: ground,
        picture,
        pose: home,
        ground,
        whole: boxAroundAll(ground),
        rests: true,
        ...hoodOf(car, home),
        health,
        braced: 1,
        holes: 0,
        wrecked,
        gone: false,
        by: 0,
        fuse: SETTINGS.cars.fuse,
        shaking: 0,
        leaping: 0,
        embers: 0,
        puffed: 0,
        fire: null,
      };

      this.#cars.set(id, standing);
      ground.forEach(box => this.#ground.add(box, standing));
      slant(id, ground);
      picture.gut(!works.engine);

      if (wrecked) {
        picture.char(true);
      }
      else if (health < most) {
        this.#wear(standing, health);
      }
    }
  }

  /**
   * Finds how a car is, for whoever would drive it.
   *
   * @param id Its map object
   * @returns It, or `null` when there's no such car
   */
  find(id: number): TNullable<TCarSight> {
    const car = this.#cars.get(id);

    return car ? sightOf(car) : null;
  }

  /**
   * Lists the cars that stand in some ground, wrecks too, for another to run into.
   *
   * @param area The ground
   * @returns The cars
   */
  around(area: TBox): TCarSight[] {
    return this.#ground.itemsNear(area).map(sightOf);
  }

  /**
   * Finds the nearest car within reach of a point that isn't a wreck yet, however it's doing otherwise.
   *
   * @param at The point
   * @param reach How far
   * @param may Which cars will do; any by default
   * @returns It, or `null` with none near
   */
  nearest(at: TVec, reach: number, may: (car: TCarSight) => boolean = () => true): TNullable<TCarSight> {
    const found = closest(this.#within(at, reach).filter(car => !car.wrecked && may(sightOf(car))), car => distance(at, nearestOn(car, at)), reach);

    return found && sightOf(found.item);
  }

  /**
   * Stands a car somewhere else, or back where the town parked it. The ground it stood on opens up.
   *
   * @param id Its map object
   * @param pose How it stands now, or `null` for as the town parked it
   * @param rests Whether it comes to rest there, for zombies to walk round it
   */
  stand(id: number, pose: TNullable<TCarPose>, rests: boolean): void {
    const car = this.#cars.get(id);
    const away = pose !== null;

    // Someone sitting in one that doesn't move has it stand where it stands, frame after frame.
    if (!car || (pose && car.rests === rests && this.#away.has(car) && car.ground.length > 0 && standsSame(pose, car.pose))) {
      return;
    }

    this.#clear(car);
    car.pose = pose ?? car.home;
    car.rests = rests;

    if (car.gone) {
      return;
    }

    car.ground = pose ? carGround(pose, vehicleOf(car.car).build.size) : car.parked;
    car.whole = boxAroundAll(car.ground);
    Object.assign(car, hoodOf(car.car, car.pose));

    for (const box of car.ground) {
      this.#ground.add(box, car);
    }

    this.#level.move(id, away ? { boxes: car.ground, covers: carCovers(car.pose, vehicleOf(car.car).body), toll: rests ? TOLL : null } : null);
    slant(id, car.ground);
    car.picture.stand(pose, car.whole);
    car.fire?.move(car.flames, car.hood, depthAt(car.whole.bottom) + OVER);

    if (away) {
      this.#away.add(car);
    }
    else {
      this.#away.delete(car);
      this.#lively.add(car);
    }
  }

  /**
   * Notes what was done to a car: whether its engine is gone, which it looks, and how much of all that hits it still
   * wears it.
   *
   * @param id Its map object
   * @param rig What was done, or `null` for as the town parked it
   */
  rig(id: number, rig: TNullable<TCarRig>): void {
    const car = this.#cars.get(id);

    if (car) {
      car.braced = rig?.braced ?? 1;
      car.picture.gut(rig?.gutted ?? !car.works.engine);
    }
  }

  /**
   * Makes a car as good as new, putting it out if it's on fire. There's nothing to be done for a wreck.
   *
   * @param id Its map object
   */
  mend(id: number): void {
    const car = this.#cars.get(id);

    if (!car || car.wrecked) {
      return;
    }

    car.fuse = SETTINGS.cars.fuse;
    this.#pierce(car, 0);
    this.#wear(car, car.most);
  }

  /**
   * Makes a car as it came with the town again, a wreck too, whatever was done to it since.
   *
   * @param id Its map object
   */
  renew(id: number): void {
    const car = this.#cars.get(id);

    if (car) {
      this.#make(car, { ...car.came, holes: 0, by: car.by }, { fuse: SETTINGS.cars.fuse, embers: 0 });
      this.#hurt.delete(car);
    }
  }

  /**
   * Takes a car off the ground it's filed by.
   *
   * @param car The car
   */
  #clear(car: TStanding): void {
    for (const box of car.ground) {
      this.#ground.remove(box);
    }

    car.ground = [];
  }

  /**
   * What shows the cars that were driven somewhere.
   *
   * @returns The actors
   */
  get roaming(): readonly Actor[] {
    return Array.from(this.#away, ({ picture }) => picture.body);
  }

  /**
   * Lists the cars left around a point, by the strips of ground they block.
   *
   * @param point The point
   * @param reach How far around it to look
   * @returns The strips, which may lie a little farther
   */
  near(point: TVec, reach: number): TBreakable[] {
    const left = this.#away.size === 0 ? [] : this.#within(point, reach).filter(car => this.#away.has(car));

    return left.flatMap(car => car.ground.map(blocks => ({ base: car.whole, blocks, struck: blows => this.#batter(car, blows), whole: car })));
  }

  /**
   * How every car that isn't as it came with the town is.
   */
  readonly ledger: TLedgerSection = ledgerSection<TCarState, TCarTimes>({
    list: () => Array.from(this.#hurt, ({ id, health, holes, wrecked, by, fuse, embers }) => [id, { health, holes, wrecked, by }, { fuse, embers }] as const),
    put: (id, state, times) => {
      const car = this.#cars.get(Number(id));

      if (car) {
        this.#make(car, state, times);
      }

      return isDefined(car);
    },
    drop: id => this.renew(Number(id)),
  });

  /**
   * Makes a car as it is on another device.
   *
   * @param car The car
   * @param state How it is there
   * @param times How long it has left there
   */
  #make(car: TStanding, state: TCarState, times: TCarTimes): void {
    const { health, holes, wrecked, by } = state;
    const { embers, leap } = SETTINGS.cars;

    car.by = by;
    car.fuse = times.fuse;
    // Another device can say anything at all.
    this.#pierce(car, Number.isSafeInteger(holes) && holes >= 0 ? holes : 0);

    // It fell apart here, but not there.
    if (car.gone && (!wrecked || health > 0)) {
      car.gone = false;
      this.stand(car.id, car.pose === car.home ? null : car.pose, true);
    }

    if (wrecked) {
      if (!car.wrecked) {
        this.#wreck(car);
        car.embers = times.embers;

        // One that blew up a while ago has long come down.
        if (embers - times.embers > leap.seconds) {
          car.leaping = 0;
        }
      }

      car.health = health;

      if (health <= 0) {
        this.#scrap(car);
      }

      return;
    }

    if (car.wrecked) {
      car.wrecked = false;
      car.embers = 0;
      car.leaping = 0;
      car.picture.char(false);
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
   * @param into The bullet it was, on the ground, or `null` for a shot that leaves no hole
   */
  strike(prop: number, amount: number, into: TNullable<TBulletIn>): void {
    const car = this.#cars.get(prop);

    if (!car) {
      return;
    }

    // Which hole it leaves is for whoever runs the game to say, too, as everyone sees the same ones.
    if (into && !car.wrecked && !this.#turn.follows) {
      const { pose, car: { model } } = car;
      const bullet = { at: offCar(pose, into.at), way: rotate(toGround(into.way), -pose.heading) };

      this.#pierce(car, shotThrough(CAR_SPOTS.get(model) ?? [], car.holes, bullet, vehicleOf(car.car).build.size, pose.heading));
    }

    this.#hit(car, amount);
  }

  /**
   * Sets which holes are shot through a car, and shows them.
   *
   * @param car The car
   * @param holes The holes
   */
  #pierce(car: TStanding, holes: number): void {
    if (holes !== car.holes) {
      car.holes = holes;
      car.picture.pierce(holes);
    }
  }

  /**
   * Wears a car down by what it ran into, or what ran into it, which is heard and felt as more than a blow. One it's
   * too much for leaves whoever's in it a moment to get out before it goes up, and a wreck falls apart by it.
   *
   * @param id Its map object
   * @param amount How hard, in pistol hits
   */
  knock(id: number, amount: number): void {
    const car = this.#cars.get(id);

    if (car?.wrecked) {
      this.#crumble(car, amount);
    }
    else if (car) {
      this.#hit(car, amount, SETTINGS.cars.crash.fuse, true);
    }
  }

  /**
   * Wears a car down by what zombies would have hurt whoever rides it with.
   *
   * @param id Its map object
   * @param blows How hard, in a walker's blows
   */
  shield(id: number, blows: number): void {
    const car = this.#cars.get(id);

    if (car) {
      this.#batter(car, blows, true);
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
      if (inSwing(feet, aim, nearestOn(car, feet), reach, arc)) {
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
      const gap = distance(center, nearestOn(car, center));

      this.#hit(car, blastDamage(gap, radius, amount), chain.least + gap * chain.perUnit);
    }
  }

  /**
   * Lets the cars that took damage shake, smoke, burn and blow up, and shows those that were driven where they are.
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
          this.#turn.as(car.by, () => this.#on.blew(car.id, car.pose.at, vehicleOf(car.car).blast));

          continue;
        }
      }

      this.#shake(car, seconds, view);
      this.#burn(car, trouble === "fire");

      if (trouble !== "none" && circleTouchesBox(car.hood, NEAR, view)) {
        this.#smoke(car, trouble === "fire", seconds);
      }

      if (trouble === "none" && car.shaking <= 0 && car.leaping <= 0) {
        this.#lively.delete(car);
      }
    }

    for (const car of this.#away) {
      if (!this.#lively.has(car)) {
        car.picture.draw(0, 0, circleTouchesBox(car.pose.at, NEAR, view));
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
    return this.#ground.itemsNear(boxAround(at, reach)).filter(({ ground }) => ground.some(box => circleTouchesBox(at, reach, box)));
  }

  /**
   * Lands a blow on a car.
   *
   * @param car The car
   * @param amount How hard, in pistol hits
   * @param wait Seconds until it goes up, should it be too much for it
   * @param quiet Whether it's heard some other way
   */
  #hit(car: TStanding, amount: number, wait = 0, quiet = wait > 0): void {
    if (car.wrecked || amount <= 0) {
      return;
    }

    car.shaking = SHAKE.seconds;
    this.#lively.add(car);

    if (!quiet) {
      this.#on.struck(car.pose.at);
    }

    // How much it takes is for whoever runs the game to say; everyone sees it shake at once.
    if (this.#turn.follows || this.#on.spared(car.id)) {
      return;
    }

    const { health, broken } = wearOf(car.health, amount * car.braced);

    car.by = this.#turn.seat;
    this.#wear(car, health);

    if (broken) {
      car.fuse = Math.min(car.fuse, wait);
    }
  }

  /**
   * Lands a zombie's blow on a car in its way, or on what's left of one that blew up, till that falls apart. When
   * it blows up, it's still the doing of whoever last hurt it.
   *
   * @param car The car
   * @param blows How hard, in a walker's blows
   * @param quiet Whether it isn't heard, such as when it goes on and on
   */
  #batter(car: TStanding, blows: number, quiet = false): void {
    const amount = blows * SETTINGS.cars.clawed;

    if (!car.wrecked) {
      const { by } = car;

      // One that's about to go up already goes no sooner for it.
      this.#hit(car, amount, car.health > 0 ? 0 : car.fuse, true);
      car.by = by;

      if (!quiet) {
        this.#on.clawed(car.pose.at);
      }

      if (car.health > 0) {
        this.#on.beaten(car.id);
      }

      return;
    }

    if (!car.gone) {
      this.#on.clawed(car.pose.at);
      this.#crumble(car, amount);
    }
  }

  /**
   * Wears down what's left of a car that blew up, till that falls apart. How much it takes is for whoever runs the
   * game to say.
   *
   * @param car The wreck
   * @param amount How hard it's hit, in pistol hits
   */
  #crumble(car: TStanding, amount: number): void {
    if (car.gone || amount <= 0) {
      return;
    }

    car.shaking = SHAKE.seconds;
    this.#lively.add(car);

    if (this.#turn.follows) {
      return;
    }

    const { health, broken } = wearOf(car.health, amount);

    car.health = health;
    this.#hurt.add(car);

    if (broken) {
      this.#on.fell(car.flames);
      this.#scrap(car);
    }
  }

  /**
   * Clears what's left of a wreck away.
   *
   * @param car The car
   */
  #scrap(car: TStanding): void {
    if (car.gone) {
      return;
    }

    car.gone = true;
    car.health = 0;
    this.#clear(car);
    this.#level.move(car.id, { boxes: [], covers: [], toll: null });
    slant(car.id, null);
    car.picture.hide();
    this.#burn(car, false);
    this.#away.delete(car);
    this.#lively.delete(car);
  }

  /**
   * Sets how much a car has left, and shows it.
   *
   * @param car The car
   * @param health How much
   */
  #wear(car: TStanding, health: number): void {
    const { most, came } = car;

    car.health = health;
    car.picture.wear(wearStage(health, most, WEAR_STAGES));
    this.#lively.add(car);

    if (health !== came.health || came.wrecked) {
      this.#hurt.add(car);
    }
    else {
      this.#hurt.delete(car);
    }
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
    car.health = car.most * SETTINGS.cars.scrap;
    car.embers = embers;
    car.leaping = leap.seconds;
    car.shaking = 0;
    car.picture.char(true);
    this.#hurt.add(car);
    this.#lively.add(car);
  }

  /**
   * Shows a car where it is as it shakes from a blow, trembles before it blows up, and leaps as it does.
   *
   * @param car The car
   * @param seconds The frame time
   * @param view What the camera shows
   */
  #shake(car: TStanding, seconds: number, view: TBox): void {
    const { picture, pose, fuse, wrecked } = car;
    const { leap } = SETTINGS.cars;

    car.shaking = Math.max(0, car.shaking - seconds);
    car.leaping = Math.max(0, car.leaping - seconds);

    const tremble = !wrecked && fuse < TREMBLE.seconds ? Math.sin(fuse * TREMBLE.rate) * TREMBLE.distance * (1 - fuse / TREMBLE.seconds) : 0;

    picture.draw(shakeSway(car.shaking) + tremble, shellHeight(car.leaping / leap.seconds, leap.height), circleTouchesBox(pose.at, NEAR, view));
  }

  /**
   * Shows a car's flames while it's on fire, taller the nearer it is to blowing up, and dying down as it burns out.
   *
   * @param car The car
   * @param burns Whether it's on fire
   */
  #burn(car: TStanding, burns: boolean): void {
    const { flames, hood, picture, id, wrecked } = car;

    if (!burns) {
      if (car.fire) {
        this.#fires.douse(car.fire);
        car.fire = null;
      }

      return;
    }

    if (!car.fire) {
      car.fire = this.#fires.light(flames, hood, picture.depth + OVER, id);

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
