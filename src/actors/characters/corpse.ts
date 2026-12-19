import type { TCharacterSkin } from "../../art/skin";
import type { TVec } from "../../core/vec";

import { depthWithin } from "../../art/depth";
import { FrameAnimation } from "../../art/frame-animation";
import { Character } from "./character";



/**
 * Corpses lie on the ground: over the map, under pickups and everyone standing.
 */
const CORPSE_DEPTH = { from: 0.3, to: 0.6 } as const;

/**
 * A fallen zombie: it plays its death where it fell, lies there, then fades away.
 */
export class Corpse extends Character {
  /** Seconds left before it is gone */
  life = 0;
  /** Seconds it takes to fade at the end */
  fade = 1;

  /**
   * Creates a corpse.
   *
   * @param skin How the zombie it was is drawn
   */
  constructor(skin: TCharacterSkin) {
    super(skin);
    this.pose = "death";
  }

  /**
   * Lays the corpse where a zombie fell, starting its death from the first frame.
   *
   * @param position Where it fell
   * @param facing The way it faced
   * @param life Seconds before it is gone
   * @param fade Seconds it takes to fade at the end
   */
  lay(position: TVec, facing: TVec, life: number, fade: number): void {
    this.pos.setTo(position.x, position.y);
    this.face(facing);
    this.life = life;
    this.fade = fade;
    this.graphics.opacity = 1;

    const shown = this.graphics.current;

    if (shown instanceof FrameAnimation) {
      shown.reset();
    }
  }

  /**
   * Keeps the corpse on the ground, under the living.
   */
  override onPostUpdate(): void {
    super.onPostUpdate();
    this.z = depthWithin(this.pos.y, CORPSE_DEPTH);
    this.graphics.opacity = Math.min(1, this.life / this.fade);
  }
}
