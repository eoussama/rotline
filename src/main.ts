import { Color, DisplayMode, Engine } from "excalibur";

import { registerServiceWorker } from "./pwa";
import { createLoader } from "./resources";
import { GameScene } from "./scenes/game";
import { SETTINGS } from "./settings";



registerServiceWorker();

const game = new Engine({
  resolution: SETTINGS.resolution,
  displayMode: DisplayMode.FitScreenAndFill,
  antialiasing: false,
  backgroundColor: Color.fromHex("#0d0f0c"),
  scenes: {
    game: GameScene,
  },
});

void game.start("game", { loader: createLoader() });
