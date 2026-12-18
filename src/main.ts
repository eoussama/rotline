import { DisplayMode, Engine } from "excalibur";

import { createLoader } from "./resources";
import { Arena } from "./scenes/arena";



const game = new Engine({
  displayMode: DisplayMode.FillScreen,
  antialiasing: false,
  scenes: {
    arena: Arena,
  },
});

void game.start("arena", { loader: createLoader() });
