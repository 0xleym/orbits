import { PLANET_HEALTH } from './config';

export type Owner = 'player' | 'enemy' | 'neutral';

export interface Planet {
  x: number;
  y: number;
  radius: number;
  owner: Owner;
  health: number; // owned: hits it can take; grey: claim progress
  capturer: Owner | null; // grey planets only
  level: number; // 4 is the boost
  upgradeProgress: number;
  downtime: number; // seconds of boost warm-up left
  spawnTimer: number;
  pulse: number; // 1 → 0 after a capture or level-up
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
  distance: number; // orbit slot radius
  spin: number; // radians/s
  target: Unit | null; // defenders only: the attacker it's intercepting
  age: number; // seconds
  selected: boolean;
  dead: boolean; // removed at the end of update()
}

export interface Spark {
  x: number;
  y: number;
  owner: Owner;
  age: number;
}

export function makePlanet(x: number, y: number, radius: number, owner: Owner): Planet {
  return {
    x, y, radius, owner,
    health: owner === 'neutral' ? 0 : PLANET_HEALTH,
    capturer: null,
    level: 1,
    upgradeProgress: 0,
    downtime: 0,
    spawnTimer: 0,
    pulse: 0,
  };
}

export function orbitDistance(planet: Planet) {
  return planet.radius + 20 + Math.random() * 25; // clears the level rings
}

// Must stay an object: other modules reassign its arrays.
export const world = {
  planets: [
    makePlanet(250, 400, 30, 'player'),
    makePlanet(950, 400, 30, 'enemy'),
    makePlanet(600, 200, 20, 'neutral'),
    makePlanet(600, 600, 20, 'neutral'),
  ],
  units: [] as Unit[],
  sparks: [] as Spark[],
};
