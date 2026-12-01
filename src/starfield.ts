import { ctx } from './view';
import { game } from './game';
import { STAR_DRIFT, WARP_IN, WARP_OUT, WARP_FADE } from './config';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const STREAK_SECONDS = 0.08;

// x and y in -1..1 across the view; z is depth, 1 = far away, 0 = at the screen.
interface Star {
  x: number;
  y: number;
  z: number;
  size: number;
}

function newStar(z = 1): Star {
  return { x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, z, size: Math.random() < 0.9 ? 1 : 1.5 };
}

const stars = Array.from({ length: 220 }, () => newStar(0.05 + Math.random() * 0.95));

let warp = 0;
let lastRound = -1;
let lastStatus = game.status;

export function drawStars(dt: number) {
  if (game.round !== lastRound && game.status === 'playing') warp = WARP_IN;
  if (game.status === 'won' && lastStatus !== 'won') warp = WARP_OUT;
  lastRound = game.round;
  lastStatus = game.status;

  const frozen = reducedMotion || game.status === 'paused';
  const speed = frozen ? 0 : STAR_DRIFT * (1 + warp);
  if (!frozen) warp *= Math.exp(-WARP_FADE * dt);

  const w = window.innerWidth;
  const h = window.innerHeight;
  const focal = Math.max(w, h) / 2;
  const project = (s: Star, z: number) => [w / 2 + (s.x / z) * focal, h / 2 + (s.y / z) * focal];

  ctx.strokeStyle = '#ffffff';
  ctx.lineCap = 'round';
  for (const s of stars) {
    s.z -= speed * dt;
    const [x, y] = project(s, s.z);
    if (s.z <= 0.01 || x < -20 || x > w + 20 || y < -20 || y > h + 20) {
      Object.assign(s, newStar());
      continue;
    }
    const [tailX, tailY] = project(s, s.z + speed * STREAK_SECONDS);

    ctx.globalAlpha = Math.min(1, 0.1 + (1 - s.z) * 0.5);
    ctx.lineWidth = s.size;
    ctx.beginPath();
    ctx.moveTo(tailX, tailY);
    ctx.lineTo(x, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
