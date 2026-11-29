import { canvas, toWorld } from './view';
import { world, type Planet } from './world';
import { send, spendDotsOn } from './commands';
import { CLICK_SLOP, DOUBLE_CLICK_MS } from './config';

export const pointer = {
  dragStart: null as { x: number; y: number } | null,
  mouse: { x: 0, y: 0 },
};

let lastClick: { time: number; planet?: Planet } = { time: 0 };

export function setupInput() {
  canvas.addEventListener('mousedown', (e) => {
    pointer.dragStart = toWorld(e.clientX, e.clientY);
  });

  // On window, not canvas: a release outside the canvas must still end the drag.
  window.addEventListener('mousemove', (e) => {
    pointer.mouse = toWorld(e.clientX, e.clientY);
  });

  window.addEventListener('mouseup', (e) => {
    const start = pointer.dragStart;
    if (!start) return;
    const end = toWorld(e.clientX, e.clientY);
    const dragged = Math.hypot(end.x - start.x, end.y - start.y);
    if (dragged < CLICK_SLOP) {
      handleClick(end.x, end.y);
    } else {
      selectInCircle(start.x, start.y, dragged);
    }
    pointer.dragStart = null;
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
