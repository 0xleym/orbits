import { WORLD_W, WORLD_H } from './config';

export const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
export const ctx = canvas.getContext('2d')!;

// rotated: the world is turned 90° for tall screens, with the player's side at the bottom.
export const view = { scale: 1, offsetX: 0, offsetY: 0, dpr: 1, rotated: false };

function resize() {
  view.dpr = window.devicePixelRatio || 1;
  canvas.width = window.innerWidth * view.dpr;
  canvas.height = window.innerHeight * view.dpr;

  view.rotated = window.innerHeight > window.innerWidth;
  const [shownW, shownH] = view.rotated ? [WORLD_H, WORLD_W] : [WORLD_W, WORLD_H];
  view.scale = Math.min(window.innerWidth / shownW, window.innerHeight / shownH);
  view.offsetX = (window.innerWidth - shownW * view.scale) / 2;
  view.offsetY = (window.innerHeight - shownH * view.scale) / 2;
}
window.addEventListener('resize', resize);
resize();

// Must stay the exact inverse of worldTransform().
export function toWorld(screenX: number, screenY: number) {
  const sx = (screenX - view.offsetX) / view.scale;
  const sy = (screenY - view.offsetY) / view.scale;
  return view.rotated ? { x: WORLD_W - sy, y: sx } : { x: sx, y: sy };
}

export function worldTransform(): [number, number, number, number, number, number] {
  const s = view.dpr * view.scale;
  const e = view.dpr * view.offsetX;
  const f = view.dpr * view.offsetY;
  return view.rotated ? [0, -s, s, 0, e, f + WORLD_W * s] : [s, 0, 0, s, e, f];
}
