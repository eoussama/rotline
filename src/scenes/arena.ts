import { Scene } from "excalibur";

import { Enemy } from "../actors/characters/enemy";
import { Player } from "../actors/characters/player";



/**
 * The arena the player fights in.
 */
export class Arena extends Scene {
  /**
   * Places an enemy and the player in the arena.
   */
  override onInitialize(): void {
    this.add(new Enemy());
    this.add(new Player());
  }
}
