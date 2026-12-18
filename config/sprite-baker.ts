import type { Plugin } from "vite";

import { Buffer } from "node:buffer";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";

import { SPRITE_BAKER_ROUTE } from "../tools/sprite-baker/route.ts";



/**
 * Where baked files are written, relative to the project root.
 */
export const BAKED_DIRECTORY = "assets/baked";

/**
 * A file the sprite baker sends to be saved.
 */
interface TBakedFile {
  /** The path inside the baked folder, such as `zombie.png` */
  readonly path: string;
  /** The file content: a `data:` URL for images, plain text otherwise */
  readonly content: string;
}

/**
 * Resolves a baked file's path, refusing anything outside the baked folder.
 *
 * @param root The project root
 * @param path The requested path inside the baked folder
 * @returns The absolute path, or `undefined` when the path escapes the folder or has an odd name
 */
export function resolveBakedPath(root: string, path: string): string | undefined {
  if (!/^[\w-]+(?:\/[\w-]+)*\.(?:png|webp|json)$/.test(path)) {
    return undefined;
  }

  const folder = resolve(root, BAKED_DIRECTORY);
  const target = resolve(folder, path);

  return target.startsWith(folder + sep) ? target : undefined;
}

/**
 * Decodes a baked file's content into bytes.
 *
 * @param content A `data:image/png;base64,` or `data:image/webp;base64,` URL, or plain text
 * @returns The bytes to write
 */
function decode(content: string): Buffer {
  const match = /^data:image\/(?:png|webp);base64,(.+)$/.exec(content);

  return match?.[1] ? Buffer.from(match[1], "base64") : Buffer.from(content, "utf8");
}

/**
 * A development-only Vite plugin that lets the sprite baker page save its output into
 * {@link BAKED_DIRECTORY}. It does nothing in builds.
 *
 * @returns The plugin
 */
export function spriteBaker(): Plugin {
  return {
    name: "rotline:sprite-baker",
    apply: "serve",
    // Saving a baked file would otherwise reload every open page, the baker included, mid-bake.
    // Reload the game by hand after baking.
    hotUpdate({ file }) {
      if (resolve(file).startsWith(resolve(this.environment.config.root, BAKED_DIRECTORY) + sep)) {
        return [];
      }
    },
    configureServer(server) {
      server.middlewares.use(SPRITE_BAKER_ROUTE, (request, response) => {
        if (request.method !== "POST") {
          response.statusCode = 405;
          response.end();

          return;
        }

        const chunks: Buffer[] = [];

        request.on("data", (chunk: Buffer) => chunks.push(chunk));
        request.on("end", () => {
          void (async () => {
            try {
              const files = JSON.parse(Buffer.concat(chunks).toString("utf8")) as TBakedFile[];
              const saved: string[] = [];

              for (const file of files) {
                const target = resolveBakedPath(server.config.root, file.path);

                if (!target) {
                  throw new Error(`Refused to write "${file.path}" outside ${BAKED_DIRECTORY}`);
                }

                await mkdir(dirname(target), { recursive: true });
                await writeFile(target, decode(file.content));
                saved.push(join(BAKED_DIRECTORY, file.path));
              }

              response.setHeader("Content-Type", "application/json");
              response.end(JSON.stringify({ saved }));
            }
            catch (error) {
              response.statusCode = 400;
              response.end(error instanceof Error ? error.message : String(error));
            }
          })();
        });
      });
    },
  };
}
