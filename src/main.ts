import { setupInput } from './input';
import { draw } from './draw';
import { showLevels, updateGame } from './game';
import { syncScreens } from './menu';
import { syncTutorial } from './tutorial';

setupInput();
showLevels();

let last = performance.now();

function frame(now: number) {
  // rAF pauses in background tabs; don't simulate the gap.
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;

  updateGame(dt);
  draw(dt);
  syncScreens();
  syncTutorial();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
