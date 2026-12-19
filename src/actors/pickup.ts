import type { TDebris } from "../core/debris";
import type { TDropKind } from "../core/drops";
import type { TVec } from "../core/vec";

import { Actor, Circle, Color, GraphicsGroup, Rectangle, vec } from "excalibur";

import { launch } from "../core/debris";



/**
 * A coin: a gold disc with a darker rim and a glint.
 *
 * @returns The graphic
 */
function coinGraphic(): GraphicsGroup {
  return new GraphicsGroup({
    members: [
      { graphic: new Circle({ radius: 5, color: Color.fromHex("#b8860b") }), offset: vec(0, 0) },
      { graphic: new Circle({ radius: 4, color: Color.fromHex("#ffd24a") }), offset: vec(1, 1) },
      { graphic: new Circle({ radius: 1.5, color: Color.fromHex("#fff4c2") }), offset: vec(3, 2.5) },
    ],
  });
}

/**
 * An ammo box: olive with a brass band.
 *
 * @returns The graphic
 */
function ammoGraphic(): GraphicsGroup {
  return new GraphicsGroup({
    members: [
      { graphic: new Rectangle({ width: 14, height: 10, color: Color.fromHex("#2f3a1f") }), offset: vec(0, 0) },
      { graphic: new Rectangle({ width: 12, height: 8, color: Color.fromHex("#55683a") }), offset: vec(1, 1) },
      { graphic: new Rectangle({ width: 12, height: 2, color: Color.fromHex("#d9a933") }), offset: vec(1, 4) },
    ],
  });
}

/**
 * A pickup on the ground. The pickup system moves, collects and recycles it; the actor holds its
 * state and draws it.
 */
export class Pickup extends Actor {
  kind: TDropKind = "coin";
  amount = 0;
  life = 0;
  /** Its hop out of the kill, until it settles on the ground */
  hop: TDebris = launch(0, 0, 0, 0, 0, 0);

  readonly #graphics: Readonly<Record<TDropKind, GraphicsGroup>> = { coin: coinGraphic(), ammo: ammoGraphic() };

  /**
   * Creates a pickup.
   */
  constructor() {
    // Below characters, above the map.
    super({ z: 0.5 });
  }

  /**
   * Readies the pickup on the ground, as new or reused from the pool.
   *
   * @param kind What it is
   * @param amount Coins or rounds it gives
   * @param position Where it lies
   * @param life Seconds before it disappears
   * @param hop How it pops out of the kill
   */
  drop(kind: TDropKind, amount: number, position: TVec, life: number, hop: TDebris): void {
    this.kind = kind;
    this.amount = amount;
    this.life = life;
    this.hop = hop;
    this.pos.setTo(position.x, position.y);
    this.graphics.use(this.#graphics[kind]);
    this.graphics.opacity = 1;
  }
}
