import { Resources } from "../../resources";
import { Character } from "./character";



/**
 * An enemy. It stands still for now, and borrows the hero's sprite sheet.
 */
export class Enemy extends Character {
  /**
   * Creates an enemy with the hero's sprite sheet.
   */
  constructor() {
    super(Resources.hero);
  }
}
