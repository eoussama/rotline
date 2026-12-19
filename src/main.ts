import { Color, DisplayMode, Engine } from "excalibur";

import { registerServiceWorker } from "./pwa";
import { createLoader } from "./resources";
import { GameScene } from "./scenes/game";



registerServiceWorker();

// Renders at the screen's own resolution; the game scene zooms the camera so every screen
// sees the same area of the world. Images are smoothed unless they ask for pixel filtering.
// Movement and collisions are the game's own, so the engine's physics stays off.
const game = new Engine({
  displayMode: DisplayMode.FillScreen,
  antialiasing: true,
  physics: false,
  backgroundColor: Color.fromHex("#0d0f0c"),
  scenes: {
    game: GameScene,
  },
});

void game.start("game", { loader: createLoader() });
