import { setupInput } from './input';
import { draw } from './draw';
import { LEVELS } from './levels';
import { startLevel, updateGame } from './game';
import { syncScreens } from './menu';

setupInput();
startLevel(LEVELS[0]);

let last = performance.now();

function frame(now: number) {
  // rAF pauses in background tabs; don't simulate the gap.
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;

  updateGame(dt);
  draw(dt);
  syncScreens();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
