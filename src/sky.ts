import { world, type Orbit } from './world';
import type { Level, Trio } from './levels';
import { SUN_BURN, FLY_SPEED, ERA_WARNING, ERA_EASE, CHAOS_SPIN } from './config';

type Point = { x: number; y: number };

export const era = { phase: 'calm' as 'calm' | 'warning' | 'chaos', left: 0 };

const CHAOS_TURN = 4;
const SAFE_GAP = 40; // world units the AI keeps between its swarms and a sun

let trio: Trio | null = null;
let eras: Level['eras'];
let turn = 0; // radians along the figure-eight or around the triangle
const calmSpin = new Map<Orbit, number>();
const chaosSpin = new Map<Orbit, number>();

export function setUpSky(level: Level | null) {
  trio = level?.suns ?? null;
  eras = level?.eras;
  turn = 0;
  era.phase = 'calm';
  era.left = eras ? eras.calm - ERA_WARNING : 0;
  calmSpin.clear();
  chaosSpin.clear();
  for (const { orbit } of world.planets) if (orbit) calmSpin.set(orbit, orbit.spin);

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
  if (eras) updateEras(eras, dt);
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
  const rate = (Math.PI * 2) / t.lap;
  return t.motion === 'triangle' && era.phase === 'chaos' ? rate * CHAOS_TURN : rate;
}

function place(t: Trio, angle: number, i: number) {
  const a = angle + (i * Math.PI * 2) / 3;
  const rate = turnRate(t);
  if (t.motion === 'figure-eight') {
    return {
      x: t.x + Math.sin(a) * t.width,
      y: t.y + Math.sin(2 * a) * t.height,
      vx: Math.cos(a) * t.width * rate,
      vy: 2 * Math.cos(2 * a) * t.height * rate,
    };
  }
  return {
    x: t.x + Math.cos(a) * t.size,
    y: t.y + Math.sin(a) * t.size,
    vx: -Math.sin(a) * t.size * rate,
    vy: Math.cos(a) * t.size * rate,
  };
}

// --- Eras ---

function updateEras(lengths: NonNullable<Level['eras']>, dt: number) {
  era.left -= dt;
  if (era.left <= 0) {
    if (era.phase === 'calm') {
      era.phase = 'warning';
      era.left += ERA_WARNING;
    } else if (era.phase === 'warning') {
      era.phase = 'chaos';
      era.left += lengths.chaos;
      stirOrbits();
    } else {
      era.phase = 'calm';
      era.left += lengths.calm - ERA_WARNING;
    }
  }

  const ease = 1 - Math.exp(-ERA_EASE * dt);
  for (const [orbit, calm] of calmSpin) {
    const goal = era.phase === 'chaos' ? chaosSpin.get(orbit)! : calm;
    orbit.spin += (goal - orbit.spin) * ease;
  }
}

// Planets on one ring must share a factor.
function stirOrbits() {
  const [low, high] = CHAOS_SPIN;
  const byRing = new Map<number, number>();
  for (const [orbit, calm] of calmSpin) {
    const ring = Math.round(orbit.distance);
    let factor = byRing.get(ring);
    if (factor === undefined) {
      factor = (low + Math.random() * (high - low)) * (Math.random() < 0.5 ? -1 : 1);
      byRing.set(ring, factor);
    }
    chaosSpin.set(orbit, calm * factor);
  }
}
