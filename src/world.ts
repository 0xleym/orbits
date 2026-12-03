import { MAX_HEALTH, CLAIM_COST, PLANET_RADIUS } from './config';

export type Owner = 'player' | 'enemy' | 'neutral';

export interface Planet {
  x: number;
  y: number;
  radius: number; // eases toward radiusFor(level)
  owner: Owner;
  health: number; // owned: hits it can take; grey: claim progress
  capturer: Owner | null; // grey planets only
  level: number; // 4 is the boost
  baseLevel: number; // the level it started the match at; it falls back to this
  upgradeProgress: number;
  downtime: number; // seconds of boost warm-up left
  spawnTimer: number;
  pulse: number; // 1 → 0 after a capture or level-up
  vx: number; // world units/s
  vy: number;
  orbit: Orbit | null;
}

export interface Orbit {
  x: number; // the sun it circles
  y: number;
  distance: number;
  angle: number; // radians
  spin: number; // radians/s
}

// spend: diving into its own planet to pay for repair or upgrade
export type Mode = 'orbit' | 'attack' | 'spend';

export interface Unit {
  owner: Owner;
  planet: Planet;
  mode: Mode;
  x: number;
  y: number;
  vx: number; // world units/s
  vy: number;
  angle: number; // orbit slot, radians
  gap: number; // orbit slot height above the planet's surface
  spin: number; // radians/s
  target: Unit | null; // defenders only: the attacker it's intercepting
  age: number; // seconds
  selected: boolean;
  dead: boolean; // removed at the end of update()
}

export interface Sun {
  x: number;
  y: number;
  vx: number; // world units/s
  vy: number;
  burns: boolean;
}

export interface Spark {
  x: number;
  y: number;
  owner: Owner;
  age: number;
}

export function radiusFor(level: number) {
  return PLANET_RADIUS[Math.min(level, PLANET_RADIUS.length) - 1];
}

export function maxHealth(planet: Planet) {
  return MAX_HEALTH[Math.min(planet.level, MAX_HEALTH.length) - 1];
}

export function claimCost(planet: Planet) {
  return CLAIM_COST[Math.min(planet.baseLevel, CLAIM_COST.length) - 1];
}

export function makePlanet(x: number, y: number, owner: Owner, level = 1): Planet {
  const planet: Planet = {
    x, y, owner, level,
    baseLevel: level,
    radius: radiusFor(level),
    health: 0,
    capturer: null,
    upgradeProgress: 0,
    downtime: 0,
    spawnTimer: 0,
    pulse: 0,
    vx: 0,
    vy: 0,
    orbit: null,
  };
  if (owner !== 'neutral') planet.health = maxHealth(planet);
  return planet;
}

export function makeOrbit(sun: { x: number; y: number }, x: number, y: number, lap: number): Orbit {
  return {
    x: sun.x,
    y: sun.y,
    distance: Math.hypot(x - sun.x, y - sun.y),
    angle: Math.atan2(y - sun.y, x - sun.x),
    spin: (Math.PI * 2) / lap,
  };
}

export function orbitGap() {
  return 20 + Math.random() * 25; // clears the level rings
}

// Must stay an object: other modules reassign its arrays.
export const world = {
  planets: [] as Planet[],
  units: [] as Unit[],
  sparks: [] as Spark[],
  suns: [] as Sun[],
};
