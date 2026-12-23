import { defineConfig } from "vitest/config";

import { earlyGame } from "./config/early-game.ts";
import { serviceWorker } from "./config/service-worker.ts";
import { spriteBaker } from "./config/sprite-baker.ts";



export default defineConfig({
  plugins: [earlyGame(), serviceWorker(), spriteBaker()],
  // Relative asset URLs, so the build works from any path, such as a GitHub Pages project site.
  base: "./",
  build: {
    // Excalibur is about 550 kB minified, the Tiled map plugin about 250 kB, and the game itself the
    // rest; it ships as one chunk, beside one for each language.
    chunkSizeWarningLimit: 1280,
  },
  test: {
    include: ["test/**/*.spec.ts"],
  },
});
