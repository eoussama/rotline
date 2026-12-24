import type { TNullable } from "@eoussama/core";



/**
 * Where the service that brings players together answers, or `null` for a build made without one, which shows nothing
 * of playing together. On a developer's machine it's the one run there.
 */
export const ROOMS_URL: TNullable<string> = import.meta.env.VITE_ROOMS_URL || (import.meta.env.DEV ? `ws://${globalThis.location?.hostname ?? "localhost"}:8787` : null);
