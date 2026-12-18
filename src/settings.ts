/**
 * Tuning values for the game, in world units (pixels at 1× zoom) and seconds.
 */
export const SETTINGS = {
  /** The logical screen size; larger screens see the same area, scaled up */
  resolution: { width: 960, height: 540 },
  tileSize: 32,
  player: {
    radius: 10,
    speed: 150,
    health: 100,
    regenDelay: 3,
    regenRate: 25,
    spriteScale: 2,
  },
  zombie: {
    /** Body radius for crowding and walls */
    radius: 9,
    /** Radius bullets hit, matching the visible body, which is wider than the crowding radius */
    hitRadius: 13,
    speed: 55,
    speedVariance: 12,
    health: 2,
    damage: 10,
    /** Seconds of contact before a zombie's first hit */
    windUp: 0.5,
    attackCooldown: 1,
    spriteScale: 2,
  },
  horde: {
    /** How many zombies are kept alive by default; `?zombies=N` in the URL overrides it */
    target: 12,
    max: 400,
    spawnInterval: 0.25,
  },
  pistol: {
    fireInterval: 0.2,
    bulletSpeed: 720,
    bulletLife: 0.9,
    damage: 1,
  },
  aimAssist: {
    /** The widest correction, in radians, for touch aiming */
    angle: 0.22,
    range: 420,
  },
} as const;
