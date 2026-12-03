export const WORLD_W = 1200;
export const WORLD_H = 800;

// Movement
export const ORBIT_SPEED = 0.6; // radians/s
export const FLY_SPEED = 120; // world units/s
export const TURN_RATE = 6;

// Planets and combat
export const MAX_HEALTH = [80, 100, 120]; // hits a planet takes at levels 1–3; the boost keeps level 3's
export const CLAIM_COST = [40, 60, 80]; // dots to claim a grey planet, by its starting level
export const PLANET_RADIUS = [20, 26, 32]; // world units at levels 1–3; the boost keeps level 3's size
export const COMBAT_RANGE = 6;
export const DEFEND_RADIUS = 150; // measured from the planet's surface

// Levels: arrays are indexed by level - 1, and level 4 is the boost
export const MAX_LEVEL = 4;
export const UPGRADE_COST = [30, 60, 120];
export const SPAWN_RATE = [2, 3, 4, 6]; // dots/s
export const BOOST_DOWNTIME = 6; // seconds

// Suns
export const SUN_BURN = 48; // world units: dots this close to a burning sun's centre die
export const ERA_WARNING = 3; // seconds of warning before a burst of chaos
export const ERA_EASE = 1.5; // how fast rings change speed when chaos starts or ends
export const CHAOS_SPIN = [1.5, 3]; // in chaos a ring turns this many times faster, either way round

// Controls
export const CLICK_SLOP = 10; // screen pixels
export const DOUBLE_CLICK_MS = 300;

// Effects
export const DOT_SIZE = 10; // world units, glow included
export const FADE_IN = 0.4; // seconds
export const SPARK_LIFE = 0.35; // seconds
export const PULSE_TIME = 0.7; // seconds
export const HUD_EASE = 4;
export const GROW_RATE = 5;
export const BOOST_GLOW_SECONDS = 3; // one slow swell of a boosted planet's glow
export const STAR_DRIFT = 0.02; // depth per second the background stars fly toward you
export const WARP_IN = 60; // star speed multiplier when a level starts
export const WARP_OUT = 30; // and when you win
export const WARP_FADE = 2; // how fast a warp settles back to the drift, per second
