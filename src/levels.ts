import type { Owner } from './world';
import { PERSONALITIES, type AiName } from './ai';

export interface PlanetSpec {
  x: number;
  y: number;
  radius: number;
  owner?: Owner; // default neutral
  level?: number; // default 1
  dots?: number; // starting dots, default 0
}

export interface Level {
  id: string; // file name without .json
  name: string;
  ai: AiName;
  planets: PlanetSpec[];
}

const files = import.meta.glob<Omit<Level, 'id'>>('./levels/*.json', { eager: true, import: 'default' });

// Play order is file-name order; names must start with the level number.
export const LEVELS: Level[] = Object.entries(files)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([path, data]) => check({ ...data, id: path.slice('./levels/'.length, -'.json'.length) }));

function check(level: Level): Level {
  const owners = level.planets.map((p) => p.owner ?? 'neutral');
  if (!owners.includes('player') || !owners.includes('enemy')) {
    throw new Error(`${level.id}: needs at least one player and one enemy planet`);
  }
  if (!(level.ai in PERSONALITIES)) {
    throw new Error(`${level.id}: unknown ai "${level.ai}"`);
  }
  return level;
}
