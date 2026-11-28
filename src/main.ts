const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const ctx = canvas.getContext('2d')!;

function resize() {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = window.innerWidth * dpr;
  canvas.height = window.innerHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

// --- World ---

type Owner = 'player' | 'enemy' | 'neutral';

const COLORS: Record<Owner, string> = {
  player: '#4fc3f7',
  enemy: '#ff7043',
  neutral: '#555b66',
};
const SELECTED_COLOR = '#ffffff';
const BACKGROUND = '#0b0e14';

interface Planet {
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
}

interface Unit {
  owner: Owner;
  planet: Planet;
  flying: boolean;
  spending: boolean; // diving into its own planet to pay for repair or upgrade
  x: number;
  y: number;
  angle: number; // orbit position, radians
  distance: number; // orbit radius
  selected: boolean;
  dead: boolean; // removed at the end of update()
}

const ORBIT_SPEED = 0.6; // radians/s
const FLY_SPEED = 120; // pixels/s
const CLICK_SLOP = 5; // pixels
const DOUBLE_CLICK_MS = 300;
const PLANET_HEALTH = 40;
const COMBAT_RANGE = 6;

// Levels: arrays are indexed by level - 1, and level 4 is the boost
const MAX_LEVEL = 4;
const UPGRADE_COST = [30, 60, 120];
const SPAWN_RATE = [2, 3, 4, 6]; // dots/s
const BOOST_DOWNTIME = 6; // seconds

function makePlanet(x: number, y: number, radius: number, owner: Owner): Planet {
  return {
    x, y, radius, owner,
    health: owner === 'neutral' ? 0 : PLANET_HEALTH,
    capturer: null,
    level: 1,
    upgradeProgress: 0,
    downtime: 0,
    spawnTimer: 0,
  };
}

const planets: Planet[] = [
  makePlanet(250, 400, 30, 'player'),
  makePlanet(950, 400, 30, 'enemy'),
  makePlanet(600, 200, 20, 'neutral'),
  makePlanet(600, 600, 20, 'neutral'),
];

let units: Unit[] = [];

function orbitDistance(planet: Planet) {
  return planet.radius + 8 + Math.random() * 25;
}

// --- Input ---

let dragStart: { x: number; y: number } | null = null;
let mouse = { x: 0, y: 0 };
let lastClick: { time: number; planet?: Planet } = { time: 0 };

canvas.addEventListener('mousedown', (e) => {
  dragStart = { x: e.clientX, y: e.clientY };
});

// On window, not canvas: a release outside the canvas must still end the drag.
window.addEventListener('mousemove', (e) => {
  mouse = { x: e.clientX, y: e.clientY };
});

window.addEventListener('mouseup', (e) => {
  if (!dragStart) return;
  const dragged = Math.hypot(e.clientX - dragStart.x, e.clientY - dragStart.y);
  if (dragged < CLICK_SLOP) {
    handleClick(e.clientX, e.clientY);
  } else {
    selectInCircle(dragStart.x, dragStart.y, dragged);
  }
  dragStart = null;
});

function planetAt(x: number, y: number): Planet | undefined {
  return planets.find((p) => Math.hypot(p.x - x, p.y - y) <= p.radius + 15); // hit area includes the orbit band
}

function handleClick(x: number, y: number) {
  const planet = planetAt(x, y);
  const now = performance.now();

  // Not the browser's dblclick event: it fires two click events first.
  const isDouble =
    planet !== undefined && planet === lastClick.planet && now - lastClick.time < DOUBLE_CLICK_MS;
  lastClick = isDouble ? { time: 0 } : { time: now, planet }; // reset so a third click starts fresh

  if (isDouble && planet.owner === 'player') {
    spendDotsOn(planet);
    clearSelection();
    return;
  }

  const selected = units.filter((u) => u.selected);
  if (selected.length > 0) {
    if (planet) send(selected, planet);
    clearSelection();
  } else if (planet) {
    for (const u of units) {
      u.selected = u.owner === 'player' && u.planet === planet;
    }
  }
}

function selectInCircle(cx: number, cy: number, radius: number) {
  for (const u of units) {
    u.selected = u.owner === 'player' && Math.hypot(u.x - cx, u.y - cy) <= radius;
  }
}

function clearSelection() {
  for (const u of units) u.selected = false;
}

function send(group: Unit[], target: Planet) {
  for (const u of group) {
    u.planet = target;
    u.flying = true;
    u.spending = false;
    u.distance = orbitDistance(target);
  }
}

function spendDotsOn(planet: Planet) {
  const repairNeed = PLANET_HEALTH - planet.health;
  const upgradeNeed =
    planet.level < MAX_LEVEL ? UPGRADE_COST[planet.level - 1] - planet.upgradeProgress : 0;
  const alreadyOnTheirWay = units.filter((u) => u.spending && u.planet === planet).length;
  let need = repairNeed + upgradeNeed - alreadyOnTheirWay;

  for (const u of units) {
    if (need <= 0) break;
    if (u.owner === 'player' && u.planet === planet && !u.spending) {
      u.spending = true;
      u.flying = true;
      need--;
    }
  }
}

// --- Update ---

function update(dt: number) {
  for (const planet of planets) {
    if (planet.owner === 'neutral') continue;

    if (planet.downtime > 0) {
      planet.downtime -= dt;
      continue;
    }

    planet.spawnTimer -= dt;
    if (planet.spawnTimer <= 0) {
      planet.spawnTimer += 1 / SPAWN_RATE[planet.level - 1];
      units.push({
        owner: planet.owner,
        planet,
        flying: false,
        spending: false,
        x: planet.x,
        y: planet.y,
        angle: Math.random() * Math.PI * 2,
        distance: orbitDistance(planet),
        selected: false,
        dead: false,
      });
    }
  }

  for (const unit of units) {
    const p = unit.planet;

    if (unit.flying) {
      const dx = p.x - unit.x;
      const dy = p.y - unit.y;
      const dist = Math.hypot(dx, dy);
      const parking = p.owner === unit.owner && !unit.spending;
      const stopAt = parking ? unit.distance : p.radius;

      if (dist <= stopAt) {
        if (parking) {
          unit.flying = false;
          unit.angle = Math.atan2(unit.y - p.y, unit.x - p.x);
        } else {
          hitPlanet(p, unit.owner);
          unit.dead = true;
        }
      } else {
        unit.x += (dx / dist) * FLY_SPEED * dt;
        unit.y += (dy / dist) * FLY_SPEED * dt;
      }
    } else {
      unit.angle += ORBIT_SPEED * dt;
      unit.x = p.x + Math.cos(unit.angle) * unit.distance;
      unit.y = p.y + Math.sin(unit.angle) * unit.distance;
    }
  }

  fight();

  units = units.filter((u) => !u.dead);
}

function hitPlanet(planet: Planet, who: Owner) {
  if (planet.owner === who) {
    if (planet.health < PLANET_HEALTH) {
      planet.health += 1;
    } else if (planet.level < MAX_LEVEL) {
      planet.upgradeProgress += 1;
      if (planet.upgradeProgress >= UPGRADE_COST[planet.level - 1]) {
        planet.level += 1;
        planet.upgradeProgress = 0;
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
    }
  } else {
    planet.health -= 1;
    if (planet.health <= 0) planet.capturer = null;
  }
}

// Deliberately O(n²) for now.
function fight() {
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
        a.dead = true;
        b.dead = true;
        break;
      }
    }
  }
}

// --- Draw ---

function draw() {
  ctx.fillStyle = BACKGROUND;
  ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);

  for (const planet of planets) {
    ctx.globalAlpha = planet.downtime > 0 ? 0.4 : 1;
    ctx.beginPath();
    ctx.arc(planet.x, planet.y, planet.radius, 0, Math.PI * 2);
    ctx.fillStyle = COLORS[planet.owner];
    ctx.fill();
    ctx.globalAlpha = 1;

    if (planet.owner !== 'neutral') {
      ctx.fillStyle = BACKGROUND;
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(planet.level), planet.x, planet.y);
    }

    const ringOwner = planet.owner === 'neutral' ? planet.capturer : planet.owner;
    if (ringOwner && planet.health > 0 && planet.health < PLANET_HEALTH) {
      drawRing(planet.x, planet.y, planet.radius + 5, planet.health / PLANET_HEALTH, COLORS[ringOwner], 2);
    }

    if (planet.downtime > 0) {
      drawRing(planet.x, planet.y, planet.radius - 5, 1 - planet.downtime / BOOST_DOWNTIME, '#ffffff', 3);
    } else if (planet.upgradeProgress > 0) {
      drawRing(planet.x, planet.y, planet.radius - 5, planet.upgradeProgress / UPGRADE_COST[planet.level - 1], BACKGROUND, 3);
    }
  }

  for (const unit of units) {
    ctx.fillStyle = unit.selected ? SELECTED_COLOR : COLORS[unit.owner];
    ctx.fillRect(unit.x - 1.5, unit.y - 1.5, 3, 3);
  }

  if (dragStart) {
    const r = Math.hypot(mouse.x - dragStart.x, mouse.y - dragStart.y);
    if (r >= CLICK_SLOP) {
      ctx.beginPath();
      ctx.arc(dragStart.x, dragStart.y, r, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.stroke();
    }
  }
}

function drawRing(x: number, y: number, radius: number, fraction: number, color: string, width: number) {
  const start = -Math.PI / 2;
  ctx.beginPath();
  ctx.arc(x, y, radius, start, start + fraction * Math.PI * 2);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.lineWidth = 1;
}

// --- Loop ---

let last = performance.now();

function frame(now: number) {
  // rAF pauses in background tabs; don't simulate the gap.
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;

  update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
