/**
 * The development-server route the sprite baker posts its output to. Kept apart from the
 * server plugin, which uses Node modules the baker page can't load.
 */
export const SPRITE_BAKER_ROUTE = "/__sprite-baker/save";
