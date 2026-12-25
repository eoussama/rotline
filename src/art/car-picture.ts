import type { TNullable } from "@eoussama/core";
import type { ExcaliburGraphicsContext, Material, Sprite } from "excalibur";
import type { TCarBody } from "../content/vehicles";
import type { TCarMark, TMarkShown, TWearMark } from "../core/car-marks";
import type { TCarPose } from "../core/driving";
import type { TBox, TVec } from "../core/vec";
import type { TShownProp } from "./map-art";
import type { Stage } from "./stage";

import { Actor } from "excalibur";

import { CAR_SPOTS } from "../content/car-spots";
import { holeMarks, isShot, showMark, wearMarks } from "../core/car-marks";
import { pictureFor } from "../core/slant";
import { rotate } from "../core/vec";
import { stamp } from "../fx/draw-layer";
import { shaderMaterial } from "../fx/materials";
import { drawBay } from "./car-bay";
import { markPicture } from "./car-dents";
import { carSheet } from "./car-sheets";
import { depthAt } from "./depth";
import { SHADOW_DEPTH } from "./map-art";
import { WEAR_STAGES } from "./wear";



/**
 * What a car is drawn with: its model's name, which its pictures pointing any way go by, how it looks as the town
 * parked it, whole and burned out, or `null` for charred, the way it points in that picture, which may be turned a
 * little, what its body is like, and a number of its own, which its dents and bullet holes go by.
 */
export interface TCarLooks {
  readonly model: string;
  readonly faces: number;
  readonly parked: TShownProp;
  readonly whole: Sprite;
  readonly burnt: TNullable<Sprite>;
  readonly shape: TCarBody;
  readonly own: number;
}

/**
 * How much nearer the viewer a car's marks are drawn than the car: next to nothing, so whatever stands in front of it
 * still covers them. Of all that's drawn just as near, plain pictures come before any with a material on, so with an
 * outline around it a car would cover its own marks.
 */
const NEARER = 0.000001;

/**
 * What chars a wreck there's no burned out picture of, such as one that isn't where the town parked it: the same for
 * all of them, made once one needs it.
 */
let charring: TNullable<Material> | undefined;

/**
 * A mark as it's drawn: which, and where it shows.
 */
interface TDrawnMark {
  readonly mark: TCarMark;
  readonly shown: TMarkShown;
}

/**
 * What shows a car once someone has driven it: the car, and its shadow.
 */
interface TDriven {
  readonly body: Actor;
  readonly shade: Actor;
}

/**
 * How a car looks: as the town parked it until someone drives it, and from then on pointing any way, out of a sheet
 * of it turned all the way round. Its dents, soot and bullet holes are drawn over either, so they stay where they
 * are on it as it turns.
 */
export class CarPicture {
  readonly #stage: Stage;
  readonly #looks: TCarLooks;
  /** How it stands as the town parked it, and from there to the corner its picture hangs from */
  readonly #home: TCarPose;
  readonly #corner: TVec;
  /** What shows it once it's driven */
  #driven: TNullable<TDriven> = null;
  /** Where it stands now, or `null` where the town parked it */
  #pose: TNullable<TCarPose> = null;
  /** The bottom of the ground it takes up now */
  #foot = 0;
  #burnt = false;
  /** Whether its engine is gone, which leaves its hood open on nothing */
  #gutted = false;
  /** How battered it is, 0 for whole, and the holes shot through it */
  #worn = 0;
  #shot = 0;
  /** Every mark it gets as it wears, and every hole it can have, worked out with the first */
  #marks: TNullable<{ readonly worn: readonly TWearMark[]; readonly holes: readonly TCarMark[] }> = null;
  /** The way it's drawn pointing, and the marks that show so, picked again as either changes */
  #heading: number;
  #shown: TNullable<readonly TDrawnMark[]> = null;

  /**
   * Shows a car the town just parked.
   *
   * @param stage The town's stage
   * @param looks What it's drawn with
   * @param home How it stands
   */
  constructor(stage: Stage, looks: TCarLooks, home: TCarPose) {
    const { body } = looks.parked;

    this.#stage = stage;
    this.#looks = looks;
    this.#home = home;
    this.#heading = looks.faces;
    this.#corner = { x: body.pos.x - home.at.x, y: body.pos.y - home.at.y };

    // Its marks turn with its picture.
    const corner = rotate(this.#corner, -body.rotation);

    body.graphics.onPostDraw = context => this.#mark(context, body.scale.x, corner);
  }

  /**
   * What shows it now, to light up as someone may use it.
   *
   * @returns The actor
   */
  get body(): Actor {
    return this.#pose && this.#driven?.body.graphics.isVisible ? this.#driven.body : this.#looks.parked.body;
  }

  /**
   * How far forward it's drawn.
   *
   * @returns Its draw order
   */
  get depth(): number {
    return this.body.z;
  }

  /**
   * Has it look as battered as a stage.
   *
   * @param stage How battered, 0 for whole
   */
  wear(stage: number): void {
    // Most blows leave it at the stage it was.
    if (stage !== this.#worn) {
      this.#worn = stage;
      this.#shown = null;
    }
  }

  /**
   * Has it show the holes shot through it.
   *
   * @param holes Those there are
   */
  pierce(holes: number): void {
    this.#shot = holes;
    this.#shown = null;
  }

  /**
   * Has it look as if its engine is gone, or in there.
   *
   * @param gutted Whether it's gone
   */
  gut(gutted: boolean): void {
    this.#gutted = gutted;
  }

  /**
   * Has it look burned out, or as it did before.
   *
   * @param burnt Whether it's burned out
   */
  char(burnt: boolean): void {
    const { parked, whole, burnt: charred } = this.#looks;

    this.#burnt = burnt;

    if (charred) {
      parked.body.graphics.use(burnt ? charred : whole);
    }
    else {
      this.#paint(parked.body);
    }

    if (this.#driven) {
      this.#paint(this.#driven.body);
    }
  }

  /**
   * Stands it somewhere, or back where the town parked it.
   *
   * @param pose Where it is and the way it points, or `null` for where the town parked it
   * @param ground The ground it takes up there
   */
  stand(pose: TNullable<TCarPose>, ground: TBox): void {
    this.#pose = pose;
    this.#foot = ground.bottom;
  }

  /**
   * Draws it where it is, or a little beside it as it shakes or leaps.
   *
   * @param sway How far to the right of it
   * @param height How far off the ground
   * @param near Whether it's in view or about to be: what shows it pointing any way only loads by then
   */
  draw(sway: number, height: number, near: boolean): void {
    const { model, parked: { body, shadow } } = this.#looks;
    const { at, heading } = this.#pose ?? this.#home;
    const sheet = this.#pose && (near || this.#driven) ? carSheet(model) : null;

    body.graphics.isVisible = !sheet;

    if (shadow) {
      shadow.graphics.isVisible = !this.#pose;
    }

    if (this.#driven && !sheet) {
      this.#driven.body.graphics.isVisible = false;
      this.#driven.shade.graphics.isVisible = false;
    }

    if (!sheet) {
      this.#look(this.#looks.faces);
      body.pos.setTo(at.x + this.#corner.x + sway, at.y + this.#corner.y - height);

      // Until its sheet is there, it's drawn as it was parked, wherever it goes.
      if (this.#pose) {
        body.z = depthAt(this.#foot);
        this.#stage.moved(body);
      }

      return;
    }

    const driven = this.#driven ??= this.#roll();
    const picture = pictureFor(heading, sheet.count("body"));

    this.#look(picture.heading);

    for (const [actor, look] of [[driven.shade, "shade"], [driven.body, "body"]] as const) {
      sheet.draw(actor, look, 0, picture.index);
      actor.rotation = picture.turn;
      actor.graphics.isVisible = true;
    }

    driven.shade.pos.setTo(at.x, at.y);
    driven.body.pos.setTo(at.x + sway, at.y - height);
    driven.body.z = depthAt(this.#foot);
  }

  /**
   * Shows none of it, until it's next drawn.
   */
  hide(): void {
    const { parked } = this.#looks;

    for (const actor of [parked.body, parked.shadow, this.#driven?.body, this.#driven?.shade]) {
      if (actor) {
        actor.graphics.isVisible = false;
      }
    }
  }

  /**
   * Readies what shows it pointing any way.
   *
   * @returns The car and its shadow
   */
  #roll(): TDriven {
    const driven: TDriven = { body: new Actor(), shade: new Actor({ z: SHADOW_DEPTH }) };

    driven.body.graphics.onPostDraw = context => this.#mark(context, 1, { x: 0, y: 0 });
    // It goes wherever it's driven, so it's never left out of the scene with the part of town it started in.
    this.#stage.add(driven.shade, true);
    this.#stage.add(driven.body, true);
    this.#paint(driven.body);

    return driven;
  }

  /**
   * Chars what shows it, or not.
   *
   * @param body What shows it
   */
  #paint(body: Actor): void {
    if (this.#burnt && charring === undefined) {
      charring = shaderMaterial(this.#stage.scene, "charred");
    }

    body.graphics.material = this.#burnt ? charring ?? null : null;
  }

  /**
   * Notes the way it's drawn pointing.
   *
   * @param heading The way, in radians
   */
  #look(heading: number): void {
    if (heading !== this.#heading) {
      this.#heading = heading;
      this.#shown = null;
    }
  }

  /**
   * Lists the marks that show on it now.
   *
   * @returns The marks
   */
  get #drawn(): readonly TDrawnMark[] {
    if (this.#shown) {
      return this.#shown;
    }

    const { model, own } = this.#looks;
    const spots = CAR_SPOTS.get(model) ?? [];
    const { worn, holes } = this.#marks ??= { worn: wearMarks(spots, WEAR_STAGES, own), holes: holeMarks(spots, own) };

    this.#shown = [...worn.filter(({ stage }) => stage <= this.#worn), ...holes.filter((_, index) => isShot(this.#shot, index))].flatMap((mark) => {
      const shown = showMark(mark, this.#heading);

      return shown ? [{ mark, shown }] : [];
    });

    return this.#shown;
  }

  /**
   * Draws what's missing from it and its marks over it, unless it's burned black.
   *
   * @param context The graphics context, moved to what shows it
   * @param scale How large what shows it is drawn
   * @param corner Where it's drawn from, from the car's middle on the ground
   */
  #mark(context: ExcaliburGraphicsContext, scale: number, corner: TVec): void {
    if ((this.#worn === 0 && this.#shot === 0 && !this.#gutted) || this.#burnt) {
      return;
    }

    const { opacity } = context;

    context.save();
    // An outline around the car is none around its dents.
    context.material = null;
    context.z += NEARER;
    context.scale(1 / scale, 1 / scale);
    context.translate(-corner.x, -corner.y);

    if (this.#gutted) {
      drawBay(context, this.#looks.shape, this.#heading);
    }

    for (const { mark: { kind, reach, shape }, shown } of this.#drawn) {
      const { image, scale: size } = markPicture(kind, shape);

      stamp(context, image, { x: shown.at.x, y: shown.at.y, rotation: 0, scale: reach * size, stretch: shown.width, opacity: opacity * shown.opacity });
    }

    context.restore();
  }
}
