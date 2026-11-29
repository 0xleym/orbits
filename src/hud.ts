import { ctx } from './view';
import { world, type Owner } from './world';
import { SPAWN_RATE, HUD_EASE } from './config';
import { COLORS, rgba } from './colors';
import { game } from './game';

interface Strength {
  dots: number;
  rate: number; // dots/s
  levels: number[]; // one entry per owned planet
}

function strengthOf(owner: Owner): Strength {
  let dots = 0;
  for (const u of world.units) if (u.owner === owner) dots++;

  let rate = 0;
  const levels: number[] = [];
  for (const p of world.planets) {
    if (p.owner !== owner) continue;
    levels.push(p.level);
    if (p.downtime <= 0) rate += SPAWN_RATE[p.level - 1];
  }
  return { dots, rate, levels };
}

// Display-only state: keep it out of world.
const shown = { player: 0, enemy: 0, round: -1 };

export function drawHud(dt: number) {
  if (shown.round !== game.round) {
    shown.player = 0;
    shown.enemy = 0;
    shown.round = game.round;
  }

  const you = strengthOf('player');
  const them = strengthOf('enemy');

  const ease = 1 - Math.exp(-HUD_EASE * dt);
  shown.player += (you.dots - shown.player) * ease;
  shown.enemy += (them.dots - shown.enemy) * ease;

  const total = shown.player + shown.enemy;
  const share = total > 0.5 ? shown.player / total : 0.5;

  const width = Math.min(420, window.innerWidth * 0.4);
  const left = (window.innerWidth - width) / 2;
  const right = left + width;
  const y = 26;
  const seam = left + width * share;

  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  bar(left, right, y);

  const blue = ctx.createLinearGradient(left, 0, seam, 0);
  blue.addColorStop(0, rgba(COLORS.player, 0.15));
  blue.addColorStop(1, rgba(COLORS.player, 0.95));
  ctx.fillStyle = blue;
  bar(left, seam, y);

  const orange = ctx.createLinearGradient(seam, 0, right, 0);
  orange.addColorStop(0, rgba(COLORS.enemy, 0.95));
  orange.addColorStop(1, rgba(COLORS.enemy, 0.15));
  ctx.fillStyle = orange;
  bar(seam, right, y);

  ctx.globalCompositeOperation = 'lighter';
  const glow = ctx.createRadialGradient(seam, y, 0, seam, y, 14);
  glow.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
  glow.addColorStop(0.3, 'rgba(255, 255, 255, 0.25)');
  glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(seam - 14, y - 14, 28, 28);
  ctx.globalCompositeOperation = 'source-over';

  drawNumbers(shown.player, you.rate, COLORS.player, left - 16, 'right', y);
  drawNumbers(shown.enemy, them.rate, COLORS.enemy, right + 16, 'left', y);

  drawPips(you.levels, COLORS.player, left, +1, y + 12);
  drawPips(them.levels, COLORS.enemy, right, -1, y + 12);
}

function bar(x1: number, x2: number, y: number) {
  if (x2 - x1 < 0.5) return;
  ctx.beginPath();
  ctx.roundRect(x1, y - 2, x2 - x1, 4, 2);
  ctx.fill();
}

function drawNumbers(dots: number, rate: number, color: string, x: number, align: CanvasTextAlign, y: number) {
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';

  ctx.fillStyle = color;
  ctx.font = '600 16px system-ui, -apple-system, sans-serif';
  ctx.fillText(formatCount(Math.round(dots)), x, y);

  ctx.fillStyle = rgba(color, 0.55);
  ctx.font = '11px system-ui, -apple-system, sans-serif';
  ctx.fillText(`+${rate}/s`, x, y + 15);
}

// Rounds down, so it never shows 1k before reaching 1000.
export function formatCount(n: number): string {
  if (n < 1000) return String(n);
  if (n < 10_000) return `${Math.floor(n / 100) / 10}k`;
  if (n < 1_000_000) return `${Math.floor(n / 1000)}k`;
  return `${Math.floor(n / 100_000) / 10}M`;
}

function drawPips(levels: number[], color: string, fromX: number, direction: 1 | -1, y: number) {
  ctx.fillStyle = color;
  levels.forEach((level, i) => {
    ctx.beginPath();
    ctx.arc(fromX + direction * (4 + i * 11), y, 1.5 + level * 0.6, 0, Math.PI * 2);
    ctx.fill();
  });
}
