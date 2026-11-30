import { world } from './world';
import { game } from './game';
import { pointer } from './input';
import { LEVELS } from './levels';
import { bestTime } from './progress';

const touch = matchMedia('(pointer: coarse)').matches;
const tap = touch ? 'tap' : 'click';
const Tap = touch ? 'Tap' : 'Click';

const STEPS: { text: string; done: () => boolean }[] = [
  {
    text: `${Tap} your blue planet to select its dots`,
    done: () => world.units.some((u) => u.selected),
  },
  {
    text: `Now ${tap} a grey planet to send them`,
    done: () => world.units.some((u) => u.owner === 'player' && u.mode === 'attack'),
  },
  {
    text: 'Keep sending until it turns blue',
    done: () => world.planets.filter((p) => p.owner === 'player').length >= 2,
  },
  {
    text: 'Drag a circle to select dots anywhere',
    done: () => pointer.drags > dragsAtStep,
  },
  {
    text: `Double-${tap} your planet to spend its dots on an upgrade`,
    done: () =>
      world.units.some((u) => u.owner === 'player' && u.mode === 'spend') ||
      world.planets.some((p) => p.owner === 'player' && p.level > 1),
  },
  {
    text: 'Take the orange planet to win',
    done: () => false,
  },
];

const hint = document.createElement('div');
hint.className = 'hint';
hint.hidden = true;
document.body.append(hint);

let round = -1;
let step = 0;
let dragsAtStep = 0;

export function syncTutorial() {
  const first = LEVELS[0];
  const active = game.status === 'playing' && game.level === first && bestTime(first.id) === undefined;
  hint.hidden = !active;
  if (!active) return;

  if (game.round !== round) {
    round = game.round;
    show(0);
  }
  if (STEPS[step].done()) show(step + 1);
}

function show(index: number) {
  step = Math.min(index, STEPS.length - 1);
  dragsAtStep = pointer.drags;
  hint.textContent = STEPS[step].text;
  hint.style.animation = 'none';
  void hint.offsetWidth; // forces a reflow so the fade-in restarts
  hint.style.animation = '';
}
