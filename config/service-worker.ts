import type { Plugin } from "vite";

import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";



/**
 * The service worker file, written at the root of the build output.
 */
export const SERVICE_WORKER_FILE = "sw.js";

/**
 * Builds the source of a service worker that precaches every given file, so the game runs offline.
 * Navigations are served from the network when online and fall back to the cached page offline;
 * every other precached request is served from the cache.
 *
 * @param files Paths of the built files, relative to the output root, with forward slashes
 * @param version A version that changes whenever any file changes, which replaces the old cache
 * @returns The service worker source
 */
export function createServiceWorker(files: readonly string[], version: string): string {
  const urls = ["./", ...files.map(file => `./${file}`)];

  return `// Generated at build time. Do not edit.
const CACHE = ${JSON.stringify(`rotline-${version}`)};
const URLS = ${JSON.stringify(urls)};

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(URLS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key.startsWith("rotline-") && key !== CACHE).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  const { request } = event;

  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.match("./", { ignoreSearch: true })));
    return;
  }

  event.respondWith(caches.match(request).then(cached => cached ?? fetch(request)));
});
`;
}

/**
 * Lists every file under a folder, relative to it, with forward slashes.
 *
 * @param root The folder to list
 * @returns The relative file paths, sorted
 */
async function listFiles(root: string): Promise<string[]> {
  const entries = await readdir(root, { recursive: true, withFileTypes: true });

  return entries
    .filter(entry => entry.isFile())
    .map(entry => relative(root, join(entry.parentPath, entry.name)).split(sep).join("/"))
    .sort();
}

/**
 * A Vite plugin that writes a precaching service worker into the build output.
 *
 * @returns The plugin
 */
export function serviceWorker(): Plugin {
  let outDir = "dist";

  return {
    name: "rotline:service-worker",
    apply: "build",
    configResolved(config) {
      outDir = config.build.outDir;
    },
    async closeBundle() {
      const files = (await listFiles(outDir)).filter(file => file !== SERVICE_WORKER_FILE);
      const hash = createHash("sha256");

      for (const file of files) {
        hash.update(file).update(await readFile(join(outDir, file)));
      }

      await writeFile(join(outDir, SERVICE_WORKER_FILE), createServiceWorker(files, hash.digest("hex").slice(0, 12)));
    },
  };
}
