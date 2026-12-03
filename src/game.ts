import { world, makePlanet, makeOrbit, type Owner } from './world';
import { update, spawnUnit } from './update';
import { createAI, PERSONALITIES } from './ai';
import { setUpSky } from './sky';
import { CLAIM_COST } from './config';
import { recordWin } from './progress';
import type { Level } from './levels';

export type Status = 'menu' | 'playing' | 'paused' | 'won' | 'lost';

export const game = {
  status: 'menu' as Status,
  level: null as Level | null,
  enemy: null as ReturnType<typeof createAI> | null,
  time: 0, // seconds since the level started
  round: 0, // bumps on every screen change, so views can reset
};

export function showLevels() {
  world.planets = [];
  world.units = [];
  world.sparks = [];
  setUpSky(null);
  game.level = null;
  game.enemy = null;
  game.status = 'menu';
  game.round++;
}

export function startLevel(level: Level) {
  const center = level.sun ?? level.suns;
  world.planets = level.planets.map((spec) => {
    const planet = makePlanet(spec.x, spec.y, spec.owner ?? 'neutral', spec.level ?? 1);
    if (spec.lap && center) planet.orbit = makeOrbit(center, spec.x, spec.y, spec.lap);
    return planet;
  });
  world.units = [];
  world.sparks = [];
  setUpSky(level);
  level.planets.forEach((spec, i) => {
    for (let n = 0; n < (spec.dots ?? 0); n++) spawnUnit(world.planets[i]);
  });

  game.level = level;
  game.enemy = createAI('enemy', PERSONALITIES[level.ai]);
  game.status = 'playing';
  game.time = 0;
  game.round++;
}

export function pause() {
  if (game.status === 'playing') game.status = 'paused';
}

export function resume() {
  if (game.status === 'paused') game.status = 'playing';
}

export function updateGame(dt: number) {
  if (game.status === 'paused') return;
  if (game.status === 'playing') {
    game.time += dt;
    game.enemy?.update(dt);
  }
  update(dt);
  if (game.status === 'playing') checkForEnd();
}

function checkForEnd() {
  if (isOut('enemy')) {
    game.status = 'won';
    recordWin(game.level!.id, game.time);
  } else if (isOut('player')) {
    game.status = 'lost';
  } else {
    return;
  }

  for (const u of world.units) u.selected = false;
}

// Out: no planets, and too few dots to claim even a grey one.
function isOut(owner: Owner) {
  if (world.planets.some((p) => p.owner === owner)) return false;
  let dots = 0;
  for (const u of world.units) if (u.owner === owner) dots++;
  return dots < CLAIM_COST[0];
}
