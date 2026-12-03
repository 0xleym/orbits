import { world } from './world';
import { game } from './game';
import { pointer } from './input';
import { LEVELS } from './levels';
import { bestTime } from './progress';
import { era } from './sky';

const touch = matchMedia('(pointer: coarse)').matches;
const tap = touch ? 'tap' : 'click';
const Tap = touch ? 'Tap' : 'Click';
const HINT_SECONDS = 8;
const CHAOS_WARNING = 'Chaos incoming: the orbits are about to go wild';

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
  const level = game.status === 'playing' ? game.level : null;

  if (level && level === LEVELS[0] && bestTime(level.id) === undefined) {
    hint.hidden = false;
    hint.style.opacity = '';
    if (game.round !== round) goTo(0);
    else if (STEPS[step].done()) goTo(step + 1);
  } else if (level?.hint && game.time < HINT_SECONDS) {
    hint.hidden = false;
    hint.style.opacity = String(Math.min(1, HINT_SECONDS - game.time));
    if (game.round !== round) show(level.hint);
  } else if (level && era.phase === 'warning') {
    hint.hidden = false;
    hint.style.opacity = '';
    if (hint.textContent !== CHAOS_WARNING) show(CHAOS_WARNING);
  } else {
    hint.hidden = true;
  }
  round = game.round;
}

function goTo(index: number) {
  step = Math.min(index, STEPS.length - 1);
  dragsAtStep = pointer.drags;
  show(STEPS[step].text);
}

function show(text: string) {
  hint.textContent = text;
  hint.style.animation = 'none';
  void hint.offsetWidth; // forces a reflow so the fade-in restarts
  hint.style.animation = '';
}
