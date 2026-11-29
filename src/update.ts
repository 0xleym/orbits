import { world, orbitDistance, type Owner, type Planet, type Unit } from './world';
import {
  ORBIT_SPEED, FLY_SPEED, TURN_RATE, PLANET_HEALTH, COMBAT_RANGE,
  MAX_LEVEL, UPGRADE_COST, SPAWN_RATE, BOOST_DOWNTIME, SPARK_LIFE, PULSE_TIME,
} from './config';

export function update(dt: number) {
  for (const planet of world.planets) {
    planet.pulse = Math.max(0, planet.pulse - dt / PULSE_TIME);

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

  for (const unit of world.units) {
    moveUnit(unit, dt);
  }

  fight();

  world.units = world.units.filter((u) => !u.dead);

  for (const s of world.sparks) s.age += dt;
  world.sparks = world.sparks.filter((s) => s.age < SPARK_LIFE);
}

function spawnUnit(planet: Planet) {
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
    distance: orbitDistance(planet),
    spin: ORBIT_SPEED * (0.7 + Math.random() * 0.6),
    age: 0,
    selected: false,
    dead: false,
  });
}

// --- Movement ---

function moveUnit(unit: Unit, dt: number) {
  unit.age += dt;
  const p = unit.planet;

  if (unit.mode === 'attack' && p.owner === unit.owner) unit.mode = 'orbit';

  let goalX = p.x;
  let goalY = p.y;
  if (unit.mode === 'orbit') {
    // The slot stays put until we arrive.
    if (Math.hypot(unit.x - p.x, unit.y - p.y) < unit.distance + 30) {
      unit.angle += unit.spin * dt;
    }
    goalX = p.x + Math.cos(unit.angle) * unit.distance;
    goalY = p.y + Math.sin(unit.angle) * unit.distance;
  }

  const dx = goalX - unit.x;
  const dy = goalY - unit.y;
  const dist = Math.hypot(dx, dy);

  if (unit.mode !== 'orbit' && dist <= p.radius) {
    hitPlanet(p, unit.owner);
    kill(unit);
    return;
  }

  const speed = unit.mode === 'orbit' ? Math.min(FLY_SPEED, dist * 3) : FLY_SPEED;
  const wantVx = dist > 0 ? (dx / dist) * speed : 0;
  const wantVy = dist > 0 ? (dy / dist) * speed : 0;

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
    if (planet.health < PLANET_HEALTH) {
      planet.health += 1;
    } else if (planet.level < MAX_LEVEL) {
      planet.upgradeProgress += 1;
      if (planet.upgradeProgress >= UPGRADE_COST[planet.level - 1]) {
        planet.level += 1;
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
      planet.level = 1;
      planet.upgradeProgress = 0;
      planet.downtime = 0;
      planet.pulse = 1;
    }
    return;
  }

  if (planet.capturer === null || planet.capturer === who) {
    planet.capturer = who;
    planet.health += 1;
    if (planet.health >= PLANET_HEALTH) {
      planet.owner = who;
      planet.health = PLANET_HEALTH;
      planet.capturer = null;
      planet.pulse = 1;
    }
  } else {
    planet.health -= 1;
    if (planet.health <= 0) planet.capturer = null;
  }
}

// --- Combat ---

// Deliberately O(n²) for now.
function fight() {
  const units = world.units;
  const rangeSquared = COMBAT_RANGE * COMBAT_RANGE;

  for (let i = 0; i < units.length; i++) {
    const a = units[i];
    if (a.dead) continue;

    for (let j = i + 1; j < units.length; j++) {
      const b = units[j];
      if (b.dead || b.owner === a.owner) continue;

      const dx = a.x - b.x;
      const dy = a.y - b.y;
      if (dx * dx + dy * dy <= rangeSquared) {
        kill(a);
        kill(b);
        break;
      }
    }
  }
}
