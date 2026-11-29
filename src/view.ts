import { WORLD_W, WORLD_H } from './config';

export const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
export const ctx = canvas.getContext('2d')!;

export const view = { scale: 1, offsetX: 0, offsetY: 0, dpr: 1 };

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

export function toWorld(screenX: number, screenY: number) {
  return {
    x: (screenX - view.offsetX) / view.scale,
    y: (screenY - view.offsetY) / view.scale,
  };
}
