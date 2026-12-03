import { world } from './world';
import type { Level, Trio } from './levels';
import { SUN_BURN, FLY_SPEED } from './config';

type Point = { x: number; y: number };

const SAFE_GAP = 40; // world units the AI keeps between its swarms and a sun

let trio: Trio | null = null;
let turn = 0; // radians along the figure-eight

export function setUpSky(level: Level | null) {
  trio = level?.suns ?? null;
  turn = 0;

  if (level?.sun) {
    world.suns = [{ ...level.sun, vx: 0, vy: 0, burns: false }];
  } else if (trio) {
    const t = trio;
    world.suns = [0, 1, 2].map((i) => ({ ...place(t, turn, i), burns: true }));
  } else {
    world.suns = [];
  }
}

export function updateSky(dt: number) {
  if (!trio) return;

  const t = trio;
  turn += turnRate(t) * dt;
  world.suns.forEach((sun, i) => Object.assign(sun, place(t, turn, i)));
}

export function pathIsClear(from: Point, to: Point): boolean {
  if (!trio) return true;
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const steps = Math.max(1, Math.ceil(length / 25));
  for (let k = 1; k <= steps; k++) {
    const f = k / steps;
    const x = from.x + (to.x - from.x) * f;
    const y = from.y + (to.y - from.y) * f;
    for (const sun of sunsAhead(trio, (length * f) / FLY_SPEED)) {
      if ((x - sun.x) ** 2 + (y - sun.y) ** 2 < (SUN_BURN + SAFE_GAP) ** 2) return false;
    }
  }
  return true;
}

function sunsAhead(t: Trio, seconds: number): Point[] {
  const ahead = turn + turnRate(t) * seconds;
  return [0, 1, 2].map((i) => place(t, ahead, i));
}

function turnRate(t: Trio) {
  return (Math.PI * 2) / t.lap;
}

function place(t: Trio, angle: number, i: number) {
  const a = angle + (i * Math.PI * 2) / 3;
  const rate = turnRate(t);
  return {
    x: t.x + Math.sin(a) * t.width,
    y: t.y + Math.sin(2 * a) * t.height,
    vx: Math.cos(a) * t.width * rate,
    vy: 2 * Math.cos(2 * a) * t.height * rate,
  };
}
