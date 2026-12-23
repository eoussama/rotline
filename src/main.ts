import { Color, DisplayMode, Engine } from "excalibur";

import { Renderers } from "./fx/renderers";
import { registerServiceWorker } from "./pwa";
import { createLoader } from "./resources";
import { GameScene } from "./scenes/game";
import { LoadingScreen } from "./ui/loading";



registerServiceWorker();

// Renders at the screen's own resolution; the game scene zooms the camera so every screen
// sees the same area of the world. Images are smoothed unless they ask for pixel filtering, and their
// edges by the game's own renderers: the engine would draw the whole screen eight times over for that.
// Movement and collisions are the game's own, so the engine's physics stays off.
const game = new Engine({
  displayMode: DisplayMode.FillScreen,
  antialiasing: { multiSampleAntialiasing: false },
  plugins: [new Renderers()],
  physics: false,
  backgroundColor: Color.fromHex("#0d0f0c"),
  scenes: {
    game: GameScene,
  },
});

// The loading screen is the title's own look, so the title takes over from it without a change.
const loading = new LoadingScreen(document.getElementById("ui") ?? document.body);

void game.start("game", { loader: createLoader(loading) }).then(() => loading.leave());
