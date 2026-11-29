import { setupInput } from './input';
import { update } from './update';
import { draw } from './draw';
import { createAI, BALANCED } from './ai';

setupInput();
const enemy = createAI('enemy', BALANCED);

let last = performance.now();

function frame(now: number) {
  // rAF pauses in background tabs; don't simulate the gap.
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;

  enemy.update(dt);
  update(dt);
  draw(dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
