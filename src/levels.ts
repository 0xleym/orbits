import type { Owner } from './world';
import { PERSONALITIES, type AiName } from './ai';

export interface PlanetSpec {
  x: number;
  y: number;
  owner?: Owner; // default neutral
  level?: number; // default 1
  dots?: number; // starting dots, default 0
  lap?: number; // seconds per circle around the sun; negative circles the other way
}

export interface Level {
  id: string; // file name without .json
  pack: string; // from the folder name
  name: string;
  ai: AiName;
  hint?: string;
  sun?: { x: number; y: number }; // harmless
  suns?: Trio; // three that burn
  eras?: { calm: number; chaos: number }; // seconds
  planets: PlanetSpec[];
}

// width and height are half the figure-eight's size; size is each sun's distance from the centre.
export type Trio =
  | { motion: 'figure-eight'; x: number; y: number; width: number; height: number; lap: number }
  | { motion: 'triangle'; x: number; y: number; size: number; lap: number }
  | { motion: 'gravity'; x: number; y: number; size: number; speed: number; range: number };

const files = import.meta.glob<Omit<Level, 'id' | 'pack'>>('./levels/*/*.json', { eager: true, import: 'default' });

// Play order is folder then file name; both must start with their number.
export const LEVELS: Level[] = Object.entries(files)
  .sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }))
  .map(([path, data]) => {
    const [folder, file] = path.split('/').slice(-2);
    return check({ ...data, id: file.slice(0, -'.json'.length), pack: packName(folder) });
  });

export const PACKS = [...new Set(LEVELS.map((level) => level.pack))];

function packName(folder: string) {
  return folder
    .replace(/^\d+-/, '')
    .split('-')
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(' ');
}

function check(level: Level): Level {
  const owners = level.planets.map((p) => p.owner ?? 'neutral');
  if (!owners.includes('player') || !owners.includes('enemy')) {
    throw new Error(`${level.id}: needs at least one player and one enemy planet`);
  }
  if (!(level.ai in PERSONALITIES)) {
    throw new Error(`${level.id}: unknown ai "${level.ai}"`);
  }
  if (!level.sun && !level.suns && level.planets.some((p) => p.lap)) {
    throw new Error(`${level.id}: planets with a lap need a sun`);
  }
  if (level.suns && !['figure-eight', 'triangle', 'gravity'].includes(level.suns.motion)) {
    throw new Error(`${level.id}: unknown sun motion "${level.suns.motion}"`);
  }
  return level;
}
