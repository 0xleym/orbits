import { canvas, toWorld, view } from './view';
import { world, type Planet } from './world';
import { send, spendDotsOn } from './commands';
import { CLICK_SLOP, DOUBLE_CLICK_MS } from './config';
import { game, pause, resume } from './game';

export const pointer = {
  dragStart: null as { x: number; y: number } | null,
  mouse: { x: 0, y: 0 },
  drags: 0,
};

let lastClick: { time: number; planet?: Planet } = { time: 0 };

export function setupInput() {
  canvas.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || game.status !== 'playing') return;
    pointer.dragStart = toWorld(e.clientX, e.clientY);
    pointer.mouse = pointer.dragStart; // touch has no hover, so mouse would be stale
  });

  // On window, not canvas: a release outside the canvas must still end the drag.
  window.addEventListener('pointermove', (e) => {
    if (!e.isPrimary) return;
    pointer.mouse = toWorld(e.clientX, e.clientY);
  });

  window.addEventListener('pointerup', (e) => {
    if (!e.isPrimary) return;
    const start = pointer.dragStart;
    pointer.dragStart = null;
    if (!start || game.status !== 'playing') return;
    const end = toWorld(e.clientX, e.clientY);
    const dragged = Math.hypot(end.x - start.x, end.y - start.y);
    if (dragged * view.scale < CLICK_SLOP) {
      handleClick(end.x, end.y);
    } else {
      selectInCircle(start.x, start.y, dragged);
      pointer.drags++;
    }
  });

  window.addEventListener('pointercancel', () => {
    pointer.dragStart = null;
  });

  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' && e.key.toLowerCase() !== 'p') return;
    if (game.status === 'playing') pause();
    else if (game.status === 'paused') resume();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
  });
}

function planetAt(x: number, y: number): Planet | undefined {
  return world.planets.find((p) => Math.hypot(p.x - x, p.y - y) <= p.radius + 40); // hit area includes the orbit band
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

  const selected = world.units.filter((u) => u.selected);
  if (selected.length > 0) {
    if (planet) send(selected, planet);
    clearSelection();
  } else if (planet) {
    for (const u of world.units) {
      u.selected = u.owner === 'player' && u.planet === planet;
    }
  }
}

function selectInCircle(cx: number, cy: number, radius: number) {
  for (const u of world.units) {
    u.selected = u.owner === 'player' && Math.hypot(u.x - cx, u.y - cy) <= radius;
  }
}

function clearSelection() {
  for (const u of world.units) u.selected = false;
}
