import { DisplayMode, Engine } from "excalibur";

import { registerServiceWorker } from "./pwa";
import { createLoader } from "./resources";
import { Arena } from "./scenes/arena";



registerServiceWorker();

const game = new Engine({
  displayMode: DisplayMode.FillScreen,
  antialiasing: false,
  scenes: {
    arena: Arena,
  },
});

void game.start("arena", { loader: createLoader() });
