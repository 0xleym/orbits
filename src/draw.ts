// Read-only: never mutate world here.
import { ctx, view, worldTransform } from './view';
import { world, maxHealth, claimCost, type Planet, type Sun } from './world';
import { pointer } from './input';
import { drawHud } from './hud';
import { drawStars } from './starfield';
import { game } from './game';
import { era } from './sky';
import { COLORS, SELECTED_COLOR, BACKGROUND, SUN_COLOR, BURNING_SUN_COLOR, rgba } from './colors';
import {
  DOT_SIZE, FADE_IN, SPARK_LIFE, CLICK_SLOP, BOOST_GLOW_SECONDS, BOOST_DOWNTIME, UPGRADE_COST, MAX_LEVEL,
  SUN_BURN,
} from './config';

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

const SUN_GLOW = 90; // world units
const SUN_CORE = SUN_BURN / 2;

export function draw(dt: number) {
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  drawBackground();
  drawStars(dt);

  ctx.setTransform(...worldTransform());

  drawSky();
  for (const planet of world.planets) drawPlanet(planet);

  ctx.globalCompositeOperation = 'lighter';
  for (const unit of world.units) {
    const sprite = unit.selected ? DOT_SPRITES.selected : DOT_SPRITES[unit.owner];
    ctx.globalAlpha = Math.min(1, unit.age / FADE_IN);
    ctx.drawImage(sprite, unit.x - DOT_SIZE / 2, unit.y - DOT_SIZE / 2, DOT_SIZE, DOT_SIZE);
  }

  for (const spark of world.sparks) {
    const t = spark.age / SPARK_LIFE;
    const size = DOT_SIZE * (1 + t * 1.5);
    ctx.globalAlpha = 1 - t;
    ctx.drawImage(DOT_SPRITES[spark.owner], spark.x - size / 2, spark.y - size / 2, size, size);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';

  drawSelectionCircle();

  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  if (game.status !== 'menu') drawHud(dt);
}

function drawBackground() {
  const w = window.innerWidth;
  const h = window.innerHeight;

  const bg = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.7);
  bg.addColorStop(0, '#121a2b');
  bg.addColorStop(1, '#05070b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
}

function drawSky() {
  const chaos = era.phase === 'chaos';
  const drawn = new Set<number>();
  ctx.strokeStyle = chaos ? rgba(BURNING_SUN_COLOR, 0.18) : 'rgba(255, 255, 255, 0.06)';
  for (const { orbit } of world.planets) {
    if (!orbit || drawn.has(Math.round(orbit.distance))) continue;
    drawn.add(Math.round(orbit.distance));
    ctx.beginPath();
    ctx.arc(orbit.x, orbit.y, orbit.distance, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.globalCompositeOperation = 'lighter';
  world.suns.forEach((sun, i) => (sun.burns ? drawBurningSun(sun, i, chaos) : drawSun(sun)));
  ctx.globalCompositeOperation = 'source-over';
}

function drawSun({ x, y }: Sun) {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, SUN_GLOW);
  glow.addColorStop(0, rgba(SUN_COLOR, 0.95));
  glow.addColorStop(0.12, rgba(SUN_COLOR, 0.6));
  glow.addColorStop(0.35, rgba(SUN_COLOR, 0.12));
  glow.addColorStop(1, rgba(SUN_COLOR, 0));
  fillCircle(x, y, SUN_GLOW, glow);
}

// The glow must end at SUN_BURN: everything it covers burns.
function drawBurningSun({ x, y }: Sun, i: number, chaos: boolean) {
  const flicker = Math.sin(performance.now() / (chaos ? 60 : 160) + i * 2);
  const heat = (chaos ? 0.8 : 0.5) + flicker * 0.06;
  const glow = ctx.createRadialGradient(x, y, SUN_CORE * 0.8, x, y, SUN_BURN);
  glow.addColorStop(0, rgba(BURNING_SUN_COLOR, heat));
  glow.addColorStop(0.8, rgba(BURNING_SUN_COLOR, heat * 0.35));
  glow.addColorStop(1, rgba(BURNING_SUN_COLOR, heat * 0.25));
  fillCircle(x, y, SUN_BURN, glow);

  const core = ctx.createRadialGradient(x, y, 0, x, y, SUN_CORE);
  core.addColorStop(0, 'rgba(255, 255, 255, 1)');
  core.addColorStop(0.55, rgba(BURNING_SUN_COLOR, 1));
  core.addColorStop(1, rgba(BURNING_SUN_COLOR, 0.6));
  fillCircle(x, y, SUN_CORE, core);
}

function fillCircle(x: number, y: number, radius: number, fill: CanvasGradient) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function drawPlanet(planet: Planet) {
  const { x, y, radius } = planet;
  const color = COLORS[planet.owner];
  const owned = planet.owner !== 'neutral';

  const boosted = planet.level === MAX_LEVEL && planet.downtime <= 0;
  const glow = boosted ? breathe(performance.now() / 1000 + x * 0.002) : 0;
  const haloRadius = radius * (2.5 + glow * 0.3);

  ctx.globalCompositeOperation = 'lighter';
  const halo = ctx.createRadialGradient(x, y, radius * 0.8, x, y, haloRadius);
  halo.addColorStop(0, rgba(color, (owned ? 0.35 : 0.1) + glow * 0.1));
  halo.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y, haloRadius, 0, Math.PI * 2);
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
      drawRing(x, y, radius + 5 + i * 4, planet.health / maxHealth(planet), rgba(color, 0.8), 1.5);
    }
  } else if (planet.capturer && planet.health > 0) {
    drawRing(x, y, radius + 5, planet.health / claimCost(planet), rgba(COLORS[planet.capturer], 0.8), 1.5);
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

function breathe(seconds: number) {
  return (1 - Math.cos((seconds / BOOST_GLOW_SECONDS) * Math.PI * 2)) / 2;
}

function drawSelectionCircle() {
  const start = pointer.dragStart;
  if (!start) return;
  const r = Math.hypot(pointer.mouse.x - start.x, pointer.mouse.y - start.y);
  if (r * view.scale < CLICK_SLOP) return;

  ctx.beginPath();
  ctx.arc(start.x, start.y, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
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
