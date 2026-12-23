import type { Plugin } from "vite";



/**
 * The module the page loads once it knows the player's language, which is nearly all of the game.
 */
const GAME = "/src/play.ts";

/**
 * A Vite plugin that has the page fetch the game right away, while it's still finding out which language
 * to speak, rather than only after.
 *
 * @returns The plugin
 */
export function earlyGame(): Plugin {
  return {
    name: "rotline:early-game",
    apply: "build",
    transformIndexHtml(_, { bundle }) {
      const game = Object.values(bundle ?? {}).find(file => file.type === "chunk" && file.facadeModuleId?.endsWith(GAME));

      if (!game) {
        throw new Error(`No chunk was built from ${GAME}`);
      }

      return [{ tag: "link", attrs: { rel: "modulepreload", crossorigin: true, href: `./${game.fileName}` }, injectTo: "head" }];
    },
  };
}
