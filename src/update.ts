import {
  world, orbitGap, radiusFor, maxHealth, claimCost, type Orbit, type Owner, type Planet, type Unit,
} from './world';
import {
  ORBIT_SPEED, FLY_SPEED, TURN_RATE, COMBAT_RANGE, DEFEND_RADIUS,
  MAX_LEVEL, UPGRADE_COST, SPAWN_RATE, BOOST_DOWNTIME, SPARK_LIFE, PULSE_TIME, GROW_RATE, SUN_BURN,
} from './config';
import { updateSky } from './sky';

export function update(dt: number) {
  updateSky(dt);

  for (const planet of world.planets) {
    if (planet.orbit) circle(planet, planet.orbit, dt);
    planet.pulse = Math.max(0, planet.pulse - dt / PULSE_TIME);
    planet.radius += (radiusFor(planet.level) - planet.radius) * (1 - Math.exp(-GROW_RATE * dt));

    if (planet.owner === 'neutral') continue;

    if (planet.downtime > 0) {
      planet.downtime -= dt;
      continue;
    }

    planet.spawnTimer -= dt;
    if (planet.spawnTimer <= 0) {
      planet.spawnTimer += 1 / SPAWN_RATE[planet.level - 1];
      spawnUnit(planet);
    }
  }

  assignDefenders();

  for (const unit of world.units) {
    moveUnit(unit, dt);
  }

  burn();
  fight();

  world.units = world.units.filter((u) => !u.dead);

  for (const s of world.sparks) s.age += dt;
  world.sparks = world.sparks.filter((s) => s.age < SPARK_LIFE);
}

export function spawnUnit(planet: Planet) {
  const angle = Math.random() * Math.PI * 2;
  world.units.push({
    owner: planet.owner,
    planet,
    mode: 'orbit',
    x: planet.x + Math.cos(angle) * planet.radius,
    y: planet.y + Math.sin(angle) * planet.radius,
    vx: 0,
    vy: 0,
    angle,
    gap: orbitGap(),
    spin: ORBIT_SPEED * (0.7 + Math.random() * 0.6),
    target: null,
    age: 0,
    selected: false,
    dead: false,
  });
}

function circle(planet: Planet, orbit: Orbit, dt: number) {
  orbit.angle += orbit.spin * dt;
  const cos = Math.cos(orbit.angle);
  const sin = Math.sin(orbit.angle);
  planet.x = orbit.x + cos * orbit.distance;
  planet.y = orbit.y + sin * orbit.distance;
  planet.vx = -sin * orbit.distance * orbit.spin;
  planet.vy = cos * orbit.distance * orbit.spin;
}

function burn() {
  for (const sun of world.suns) {
    if (!sun.burns) continue;
    for (const unit of world.units) {
      if (!unit.dead && (unit.x - sun.x) ** 2 + (unit.y - sun.y) ** 2 < SUN_BURN ** 2) kill(unit);
    }
  }
}

// --- Defenders ---

let nearby = new Map<Planet, { attackers: Unit[]; defenders: Unit[] }>();

// Pairs persist until one side dies; don't re-pair every frame.
function assignDefenders() {
  const covered = new Set<Unit>();
  for (const u of world.units) {
    const t = u.target;
    if (t && !t.dead && t.mode === 'attack' && t.planet === u.planet && u.mode === 'orbit') {
      covered.add(t);
    } else {
      u.target = null;
    }
  }

  nearby = new Map();
  for (const u of world.units) {
    if (u.mode === 'spend') continue;
    const p = u.planet;
    if (distSq(u, p) > (p.radius + DEFEND_RADIUS) ** 2) continue;

    let group = nearby.get(p);
    if (!group) {
      group = { attackers: [], defenders: [] };
      nearby.set(p, group);
    }
    (u.mode === 'attack' ? group.attackers : group.defenders).push(u);
  }

  for (const [planet, { attackers, defenders }] of nearby) {
    attackers.sort((a, b) => distSq(a, planet) - distSq(b, planet));

    for (const attacker of attackers) {
      if (covered.has(attacker)) continue;
      let best: Unit | null = null;
      let bestDist = Infinity;
      for (const d of defenders) {
        if (d.target || d.owner === attacker.owner) continue;
        const dd = distSq(d, attacker);
        if (dd < bestDist) {
          bestDist = dd;
          best = d;
        }
      }
      if (!best) break;
      best.target = attacker;
    }
  }
}

function blockerFor(attacker: Unit, planet: Planet): Unit | undefined {
  let fallback: Unit | undefined;
  for (const d of nearby.get(planet)?.defenders ?? []) {
    if (d.dead || d.mode !== 'orbit' || d.owner === attacker.owner) continue;
    if (d.target === attacker) return d;
    fallback ??= d;
  }
  return fallback;
}

function distSq(a: { x: number; y: number }, b: { x: number; y: number }) {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
}

// --- Movement ---

function moveUnit(unit: Unit, dt: number) {
  unit.age += dt;
  const p = unit.planet;

  if (unit.mode === 'attack' && p.owner === unit.owner) unit.mode = 'orbit';
  if (unit.mode === 'orbit' && p.owner !== unit.owner && p.owner !== 'neutral') unit.mode = 'attack';

  let goalX = p.x;
  let goalY = p.y;
  let arrived = false;
  if (unit.target) {
    const t = unit.target;
    const meetIn = Math.hypot(t.x - unit.x, t.y - unit.y) / (FLY_SPEED * 2); // assumes a head-on approach
    goalX = t.x + t.vx * meetIn;
    goalY = t.y + t.vy * meetIn;
  } else if (unit.mode === 'orbit') {
    // The slot stays put until we arrive.
    const slot = p.radius + unit.gap;
    arrived = Math.hypot(unit.x - p.x, unit.y - p.y) < slot + 30;
    if (arrived) unit.angle += unit.spin * dt;
    goalX = p.x + Math.cos(unit.angle) * slot;
    goalY = p.y + Math.sin(unit.angle) * slot;
  }

  const dx = goalX - unit.x;
  const dy = goalY - unit.y;
  const dist = Math.hypot(dx, dy);

  if (unit.mode !== 'orbit' && dist <= p.radius) {
    const blocker = unit.mode === 'attack' ? blockerFor(unit, p) : undefined;
    if (blocker) kill(blocker);
    else hitPlanet(p, unit.owner);
    kill(unit);
    return;
  }

  const settling = unit.mode === 'orbit' && !unit.target;
  const speed = settling ? Math.min(FLY_SPEED, dist * 3) : FLY_SPEED;
  let wantVx = dist > 0 ? (dx / dist) * speed : 0;
  let wantVy = dist > 0 ? (dy / dist) * speed : 0;
  if (arrived) {
    wantVx += p.vx;
    wantVy += p.vy;
  }

  const ease = 1 - Math.exp(-TURN_RATE * dt); // frame-rate independent
  unit.vx += (wantVx - unit.vx) * ease;
  unit.vy += (wantVy - unit.vy) * ease;

  unit.x += unit.vx * dt;
  unit.y += unit.vy * dt;
}

function kill(unit: Unit) {
  unit.dead = true;
  if (world.sparks.length < 400) {
    world.sparks.push({ x: unit.x, y: unit.y, owner: unit.owner, age: 0 });
  }
}

// --- Planet hits ---

function hitPlanet(planet: Planet, who: Owner) {
  if (planet.owner === who) {
    if (planet.health < maxHealth(planet)) {
      planet.health += 1;
    } else if (planet.level < MAX_LEVEL) {
      planet.upgradeProgress += 1;
      if (planet.upgradeProgress >= UPGRADE_COST[planet.level - 1]) {
        const before = maxHealth(planet);
        planet.level += 1;
        planet.health += maxHealth(planet) - before;
        planet.upgradeProgress = 0;
        planet.pulse = 1;
        if (planet.level === MAX_LEVEL) planet.downtime = BOOST_DOWNTIME;
      }
    }
    return;
  }

  if (planet.owner !== 'neutral') {
    planet.health -= 1;
    if (planet.health <= 0) {
      planet.owner = 'neutral';
      planet.health = 0;
      planet.capturer = null;
      planet.level = planet.baseLevel;
      planet.upgradeProgress = 0;
      planet.downtime = 0;
      planet.pulse = 1;
    }
    return;
  }

  if (planet.capturer === null || planet.capturer === who) {
    planet.capturer = who;
    planet.health += 1;
    if (planet.health >= claimCost(planet)) {
      planet.owner = who;
      planet.health = maxHealth(planet);
      planet.capturer = null;
      planet.pulse = 1;
    }
  } else {
    planet.health -= 1;
    if (planet.health <= 0) planet.capturer = null;
  }
}

// --- Combat ---

// Cells must be at least COMBAT_RANGE wide, or neighbouring cells miss pairs.
const CELL = COMBAT_RANGE;

function cellKey(cx: number, cy: number) {
  return (cx + 4096) * 8192 + (cy + 4096);
}

function fight() {
  const grid = new Map<number, Unit[]>();
  for (const u of world.units) {
    const key = cellKey(Math.floor(u.x / CELL), Math.floor(u.y / CELL));
    const cell = grid.get(key);
    if (cell) cell.push(u);
    else grid.set(key, [u]);
  }

  for (const a of world.units) {
    if (a.dead) continue;
    const b = enemyInRange(a, grid);
    if (b) {
      kill(a);
      kill(b);
    }
  }
}

function enemyInRange(a: Unit, grid: Map<number, Unit[]>): Unit | undefined {
  const rangeSquared = COMBAT_RANGE * COMBAT_RANGE;
  const cx = Math.floor(a.x / CELL);
  const cy = Math.floor(a.y / CELL);

  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      const cell = grid.get(cellKey(cx + dx, cy + dy));
      if (!cell) continue;
      for (const b of cell) {
        if (b.dead || b.owner === a.owner) continue;
        if ((a.x - b.x) ** 2 + (a.y - b.y) ** 2 <= rangeSquared) return b;
      }
    }
  }
  return undefined;
}
