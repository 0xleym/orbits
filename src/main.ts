const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const ctx = canvas.getContext('2d')!;

const WORLD_W = 1200;
const WORLD_H = 800;
const view = { scale: 1, offsetX: 0, offsetY: 0, dpr: 1 };

function resize() {
  view.dpr = window.devicePixelRatio || 1;
  canvas.width = window.innerWidth * view.dpr;
  canvas.height = window.innerHeight * view.dpr;

  view.scale = Math.min(window.innerWidth / WORLD_W, window.innerHeight / WORLD_H);
  view.offsetX = (window.innerWidth - WORLD_W * view.scale) / 2;
  view.offsetY = (window.innerHeight - WORLD_H * view.scale) / 2;
}
window.addEventListener('resize', resize);
resize();

function toWorld(screenX: number, screenY: number) {
  return {
    x: (screenX - view.offsetX) / view.scale,
    y: (screenY - view.offsetY) / view.scale,
  };
}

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
  pulse: number; // 1 → 0 after a capture or level-up
}

// spend: diving into its own planet to pay for repair or upgrade
type Mode = 'orbit' | 'attack' | 'spend';

interface Unit {
  owner: Owner;
  planet: Planet;
  mode: Mode;
  x: number;
  y: number;
  vx: number; // world units/s
  vy: number;
  angle: number; // orbit slot, radians
  distance: number; // orbit slot radius
  spin: number; // radians/s
  age: number; // seconds
  selected: boolean;
  dead: boolean; // removed at the end of update()
}

interface Spark {
  x: number;
  y: number;
  owner: Owner;
  age: number;
}

const ORBIT_SPEED = 0.6; // radians/s
const FLY_SPEED = 120; // world units/s
const TURN_RATE = 6;
const FADE_IN = 0.4; // seconds
const SPARK_LIFE = 0.35; // seconds
const PULSE_TIME = 0.7; // seconds
const CLICK_SLOP = 5; // world units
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
    pulse: 0,
  };
}

const planets: Planet[] = [
  makePlanet(250, 400, 30, 'player'),
  makePlanet(950, 400, 30, 'enemy'),
  makePlanet(600, 200, 20, 'neutral'),
  makePlanet(600, 600, 20, 'neutral'),
];

let units: Unit[] = [];
let sparks: Spark[] = [];

function orbitDistance(planet: Planet) {
  return planet.radius + 20 + Math.random() * 25; // clears the level rings
}

// --- Input ---

let dragStart: { x: number; y: number } | null = null;
let mouse = { x: 0, y: 0 };
let lastClick: { time: number; planet?: Planet } = { time: 0 };

canvas.addEventListener('mousedown', (e) => {
  dragStart = toWorld(e.clientX, e.clientY);
});

// On window, not canvas: a release outside the canvas must still end the drag.
window.addEventListener('mousemove', (e) => {
  mouse = toWorld(e.clientX, e.clientY);
});

window.addEventListener('mouseup', (e) => {
  if (!dragStart) return;
  const end = toWorld(e.clientX, e.clientY);
  const dragged = Math.hypot(end.x - dragStart.x, end.y - dragStart.y);
  if (dragged < CLICK_SLOP) {
    handleClick(end.x, end.y);
  } else {
    selectInCircle(dragStart.x, dragStart.y, dragged);
  }
  dragStart = null;
});

function planetAt(x: number, y: number): Planet | undefined {
  return planets.find((p) => Math.hypot(p.x - x, p.y - y) <= p.radius + 40); // hit area includes the orbit band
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
    u.mode = target.owner === u.owner ? 'orbit' : 'attack';
    u.angle = Math.atan2(u.y - target.y, u.x - target.x);
    u.distance = orbitDistance(target);
  }
}

function spendDotsOn(planet: Planet) {
  const repairNeed = PLANET_HEALTH - planet.health;
  const upgradeNeed =
    planet.level < MAX_LEVEL ? UPGRADE_COST[planet.level - 1] - planet.upgradeProgress : 0;
  const alreadyOnTheirWay = units.filter((u) => u.mode === 'spend' && u.planet === planet).length;
  let need = repairNeed + upgradeNeed - alreadyOnTheirWay;

  for (const u of units) {
    if (need <= 0) break;
    if (u.owner === 'player' && u.planet === planet && u.mode !== 'spend') {
      u.mode = 'spend';
      need--;
    }
  }
}

// --- Update ---

function update(dt: number) {
  for (const planet of planets) {
    planet.pulse = Math.max(0, planet.pulse - dt / PULSE_TIME);

    if (planet.owner === 'neutral') continue;

    if (planet.downtime > 0) {
      planet.downtime -= dt;
      continue;
    }

    planet.spawnTimer -= dt;
    if (planet.spawnTimer <= 0) {
      planet.spawnTimer += 1 / SPAWN_RATE[planet.level - 1];
      const angle = Math.random() * Math.PI * 2;
      units.push({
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
  }

  for (const unit of units) {
    moveUnit(unit, dt);
  }

  fight();

  units = units.filter((u) => !u.dead);

  for (const s of sparks) s.age += dt;
  sparks = sparks.filter((s) => s.age < SPARK_LIFE);
}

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
  if (sparks.length < 400) {
    sparks.push({ x: unit.x, y: unit.y, owner: unit.owner, age: 0 });
  }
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
        kill(a);
        kill(b);
        break;
      }
    }
  }
}

// --- Draw ---
// Read-only: never mutate game state here.

const DOT_SIZE = 10; // world units, glow included

// hex must be #rrggbb
function rgba(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function makeGlowSprite(color: string): HTMLCanvasElement {
  const pixels = Math.ceil(DOT_SIZE * 3);
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = pixels;
  const g = sprite.getContext('2d')!;
  const r = pixels / 2;
  const glow = g.createRadialGradient(r, r, 0, r, r, r);
  glow.addColorStop(0, 'rgba(255, 255, 255, 1)');
  glow.addColorStop(0.15, rgba(color, 1));
  glow.addColorStop(0.4, rgba(color, 0.25));
  glow.addColorStop(1, rgba(color, 0));
  g.fillStyle = glow;
  g.fillRect(0, 0, pixels, pixels);
  return sprite;
}

const DOT_SPRITES = {
  player: makeGlowSprite(COLORS.player),
  enemy: makeGlowSprite(COLORS.enemy),
  neutral: makeGlowSprite(COLORS.neutral),
  selected: makeGlowSprite(SELECTED_COLOR),
};

// x and y are fractions of the window, not pixels.
const stars = Array.from({ length: 180 }, () => ({
  x: Math.random(),
  y: Math.random(),
  size: Math.random() < 0.9 ? 1 : 1.5,
  alpha: 0.1 + Math.random() * 0.4,
}));

function draw() {
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  drawBackground();

  const s = view.dpr * view.scale;
  ctx.setTransform(s, 0, 0, s, view.dpr * view.offsetX, view.dpr * view.offsetY);

  for (const planet of planets) drawPlanet(planet);

  ctx.globalCompositeOperation = 'lighter';
  for (const unit of units) {
    const sprite = unit.selected ? DOT_SPRITES.selected : DOT_SPRITES[unit.owner];
    ctx.globalAlpha = Math.min(1, unit.age / FADE_IN);
    ctx.drawImage(sprite, unit.x - DOT_SIZE / 2, unit.y - DOT_SIZE / 2, DOT_SIZE, DOT_SIZE);
  }

  for (const spark of sparks) {
    const t = spark.age / SPARK_LIFE;
    const size = DOT_SIZE * (1 + t * 1.5);
    ctx.globalAlpha = 1 - t;
    ctx.drawImage(DOT_SPRITES[spark.owner], spark.x - size / 2, spark.y - size / 2, size, size);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';

  if (dragStart) {
    const r = Math.hypot(mouse.x - dragStart.x, mouse.y - dragStart.y);
    if (r >= CLICK_SLOP) {
      ctx.beginPath();
      ctx.arc(dragStart.x, dragStart.y, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
}

function drawBackground() {
  const w = window.innerWidth;
  const h = window.innerHeight;

  const bg = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.7);
  bg.addColorStop(0, '#121a2b');
  bg.addColorStop(1, '#05070b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#ffffff';
  for (const s of stars) {
    ctx.globalAlpha = s.alpha;
    ctx.fillRect(s.x * w, s.y * h, s.size, s.size);
  }
  ctx.globalAlpha = 1;
}

function drawPlanet(planet: Planet) {
  const { x, y, radius } = planet;
  const color = COLORS[planet.owner];
  const owned = planet.owner !== 'neutral';

  ctx.globalCompositeOperation = 'lighter';
  const halo = ctx.createRadialGradient(x, y, radius * 0.8, x, y, radius * 2.5);
  halo.addColorStop(0, rgba(color, owned ? 0.35 : 0.1));
  halo.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y, radius * 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';

  ctx.globalAlpha = planet.downtime > 0 ? 0.4 : 1;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  const shine = ctx.createRadialGradient(x, y, 0, x, y, radius);
  shine.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
  shine.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = shine;
  ctx.fill(); // reuses the body path
  ctx.globalAlpha = 1;

  if (owned) {
    for (let i = 0; i < planet.level; i++) {
      drawRing(x, y, radius + 5 + i * 4, planet.health / PLANET_HEALTH, rgba(color, 0.8), 1.5);
    }
  } else if (planet.capturer && planet.health > 0) {
    drawRing(x, y, radius + 5, planet.health / PLANET_HEALTH, rgba(COLORS[planet.capturer], 0.8), 1.5);
  }

  if (planet.downtime > 0) {
    drawRing(x, y, radius - 5, 1 - planet.downtime / BOOST_DOWNTIME, '#ffffff', 3);
  } else if (planet.upgradeProgress > 0) {
    drawRing(x, y, radius - 5, planet.upgradeProgress / UPGRADE_COST[planet.level - 1], BACKGROUND, 3);
  }

  if (planet.pulse > 0) {
    const grow = 1 - planet.pulse;
    const rippleColor = owned ? color : '#ffffff';
    drawRing(x, y, radius + 5 + grow * 35, 1, rgba(rippleColor, planet.pulse * 0.7), 2);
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
