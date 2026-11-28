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

interface Planet {
  x: number;
  y: number;
  radius: number;
  owner: Owner;
  spawnTimer: number;
}

interface Unit {
  owner: Owner;
  planet: Planet;
  flying: boolean;
  x: number;
  y: number;
  angle: number; // orbit position, radians
  distance: number; // orbit radius
  selected: boolean;
}

const planets: Planet[] = [
  { x: 250, y: 400, radius: 30, owner: 'player',  spawnTimer: 0 },
  { x: 950, y: 400, radius: 30, owner: 'enemy',   spawnTimer: 0 },
  { x: 600, y: 200, radius: 20, owner: 'neutral', spawnTimer: 0 },
  { x: 600, y: 600, radius: 20, owner: 'neutral', spawnTimer: 0 },
];

const units: Unit[] = [];

const SPAWN_INTERVAL = 0.5; // seconds
const ORBIT_SPEED = 0.6; // radians/s
const FLY_SPEED = 120; // pixels/s
const CLICK_SLOP = 5; // pixels

function orbitDistance(planet: Planet) {
  return planet.radius + 8 + Math.random() * 25;
}

// --- Input ---

let dragStart: { x: number; y: number } | null = null;
let mouse = { x: 0, y: 0 };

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
    u.distance = orbitDistance(target);
  }
}

// --- Update ---

function update(dt: number) {
  for (const planet of planets) {
    if (planet.owner === 'neutral') continue;

    planet.spawnTimer -= dt;
    if (planet.spawnTimer <= 0) {
      planet.spawnTimer += SPAWN_INTERVAL;
      units.push({
        owner: planet.owner,
        planet,
        flying: false,
        x: planet.x,
        y: planet.y,
        angle: Math.random() * Math.PI * 2,
        distance: orbitDistance(planet),
        selected: false,
      });
    }
  }

  for (const unit of units) {
    const p = unit.planet;

    if (unit.flying) {
      const dx = p.x - unit.x;
      const dy = p.y - unit.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= unit.distance) {
        unit.flying = false;
        unit.angle = Math.atan2(unit.y - p.y, unit.x - p.x);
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
}

// --- Draw ---

function draw() {
  ctx.fillStyle = '#0b0e14';
  ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);

  for (const planet of planets) {
    ctx.beginPath();
    ctx.arc(planet.x, planet.y, planet.radius, 0, Math.PI * 2);
    ctx.fillStyle = COLORS[planet.owner];
    ctx.fill();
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
