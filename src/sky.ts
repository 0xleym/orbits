import { world, type Orbit } from './world';
import type { Level, Trio } from './levels';
import { SUN_BURN, FLY_SPEED, ERA_WARNING, ERA_EASE, CHAOS_SPIN } from './config';

type Point = { x: number; y: number };
type Gravity = Extract<Trio, { motion: 'gravity' }>;

export const era = { phase: 'calm' as 'calm' | 'warning' | 'chaos', left: 0 };

const SOFTENING = 20; // world units
const TETHER = 3; // per second², for each unit a sun strays beyond its range
const MAX_SPEED = 2.5; // times the starting speed
const CHAOS_TURN = 4;
const SAFE_GAP = 40; // world units the AI keeps between its swarms and a sun

let trio: Trio | null = null;
let eras: Level['eras'];
let turn = 0; // radians along the figure-eight or around the triangle
let pull = 0;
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
  } else if (trio?.motion === 'gravity') {
    world.suns = launch(trio);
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

  if (trio.motion === 'gravity') {
    pullTogether(trio, dt);
  } else {
    const t = trio;
    turn += turnRate(t) * dt;
    world.suns.forEach((sun, i) => Object.assign(sun, place(t, turn, i)));
  }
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

// Gravity suns are guessed in a straight line; the others follow their path exactly.
function sunsAhead(t: Trio, seconds: number): Point[] {
  if (t.motion === 'gravity') {
    return world.suns.map((sun) => ({ x: sun.x + sun.vx * seconds, y: sun.y + sun.vy * seconds }));
  }
  const ahead = turn + turnRate(t) * seconds;
  return [0, 1, 2].map((i) => place(t, ahead, i));
}

function turnRate(t: Exclude<Trio, Gravity>) {
  const rate = (Math.PI * 2) / t.lap;
  return t.motion === 'triangle' && era.phase === 'chaos' ? rate * CHAOS_TURN : rate;
}

function place(t: Exclude<Trio, Gravity>, angle: number, i: number) {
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

// --- Gravity ---

// A spinning triangle balances but is unstable, so the nudges grow into chaos.
function launch(t: Gravity) {
  pull = t.speed ** 2 * Math.sqrt(3) * t.size;
  const start = Math.random() * Math.PI * 2;
  return [0, 1, 2].map((i) => {
    const a = start + (i * Math.PI * 2) / 3;
    const nudge = 1 + (Math.random() - 0.5) * 0.1;
    return {
      x: t.x + Math.cos(a) * t.size,
      y: t.y + Math.sin(a) * t.size,
      vx: -Math.sin(a) * t.speed * nudge,
      vy: Math.cos(a) * t.speed * nudge,
      burns: true,
    };
  });
}

function pullTogether(t: Gravity, dt: number) {
  const steps = 4;
  const h = dt / steps;
  const maxSpeed = t.speed * MAX_SPEED;

  for (let step = 0; step < steps; step++) {
    for (const sun of world.suns) {
      let ax = 0;
      let ay = 0;
      for (const other of world.suns) {
        if (other === sun) continue;
        const dx = other.x - sun.x;
        const dy = other.y - sun.y;
        const d2 = dx * dx + dy * dy + SOFTENING ** 2;
        const f = pull / (d2 * Math.sqrt(d2));
        ax += dx * f;
        ay += dy * f;
      }

      const fromX = sun.x - t.x;
      const fromY = sun.y - t.y;
      const distance = Math.hypot(fromX, fromY);
      if (distance > t.range) {
        ax -= (fromX / distance) * (distance - t.range) * TETHER;
        ay -= (fromY / distance) * (distance - t.range) * TETHER;
      }

      sun.vx += ax * h;
      sun.vy += ay * h;
      const speed = Math.hypot(sun.vx, sun.vy);
      if (speed > maxSpeed) {
        sun.vx *= maxSpeed / speed;
        sun.vy *= maxSpeed / speed;
      }
    }
    for (const sun of world.suns) {
      sun.x += sun.vx * h;
      sun.y += sun.vy * h;
    }
  }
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
