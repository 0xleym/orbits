import { world, makePlanet } from './world';
import { update, spawnUnit } from './update';
import { createAI, PERSONALITIES } from './ai';
import type { Level } from './levels';

export const game = {
  level: null as Level | null,
  enemy: null as ReturnType<typeof createAI> | null,
};

export function startLevel(level: Level) {
  world.planets = level.planets.map((spec) => {
    const planet = makePlanet(spec.x, spec.y, spec.radius, spec.owner ?? 'neutral');
    planet.level = spec.level ?? 1;
    return planet;
  });
  world.units = [];
  world.sparks = [];
  level.planets.forEach((spec, i) => {
    for (let n = 0; n < (spec.dots ?? 0); n++) spawnUnit(world.planets[i]);
  });

  game.level = level;
  game.enemy = createAI('enemy', PERSONALITIES[level.ai]);
}

export function updateGame(dt: number) {
  game.enemy?.update(dt);
  update(dt);
}
