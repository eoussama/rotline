import { registerServiceWorker } from "./pwa";
import { learnLanguage } from "./systems/language";



/**
 * Starts the game once it knows the player's language: everything it says is looked up as its content is
 * read, so nothing that says anything may load before.
 *
 * @returns When it has started
 */
async function start(): Promise<void> {
  await learnLanguage();
  await import("./play");
}

registerServiceWorker();
void start();
