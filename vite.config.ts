import { defineConfig } from "vitest/config";



export default defineConfig({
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
