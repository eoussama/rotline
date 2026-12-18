import { defineConfig } from "vitest/config";

import { serviceWorker } from "./config/service-worker.ts";
import { spriteBaker } from "./config/sprite-baker.ts";



export default defineConfig({
  plugins: [serviceWorker(), spriteBaker()],
  // Relative asset URLs, so the build works from any path, such as a GitHub Pages project site.
  base: "./",
  build: {
    // Excalibur is about 550 kB minified and the Tiled map plugin about 250 kB more, and the game
    // ships as one bundle.
    chunkSizeWarningLimit: 1024,
  },
  test: {
    include: ["test/**/*.spec.ts"],
  },
});
