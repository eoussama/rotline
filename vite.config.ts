import { defineConfig } from "vitest/config";

import { serviceWorker } from "./config/service-worker.ts";
import { spriteBaker } from "./config/sprite-baker.ts";



export default defineConfig({
  plugins: [serviceWorker(), spriteBaker()],
  // Relative asset URLs, so the build works from any path, such as a GitHub Pages project site.
  base: "./",
  build: {
    // Excalibur alone is about 550 kB minified, and the game ships as one bundle.
    chunkSizeWarningLimit: 700,
  },
  test: {
    include: ["test/**/*.spec.ts"],
  },
});
