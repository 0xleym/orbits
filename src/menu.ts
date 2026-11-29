import './menu.css';
import { game, startLevel } from './game';

const end = el('div', 'overlay');
end.hidden = true;
document.body.append(end);

let shownFor = '';

export function syncScreens() {
  const key = `${game.status}:${game.round}`;
  if (key === shownFor) return;
  shownFor = key;

  end.hidden = game.status === 'playing';
  if (!end.hidden) renderEnd();
}

function renderEnd() {
  const level = game.level!;
  const won = game.status === 'won';

  const panel = el('div', 'panel');
  const buttons = el('div', 'buttons');
  buttons.append(button('Play again', () => startLevel(level), true));
  panel.append(
    el('h1', `title ${game.status}`, won ? 'Victory' : 'Defeat'),
    el('p', 'detail', `${level.name} · ${formatTime(game.time)}`),
    buttons,
  );
  end.replaceChildren(panel);
}

export function formatTime(seconds: number) {
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function button(label: string, onClick: () => void, primary = false) {
  const b = el('button', primary ? 'btn primary' : 'btn', label);
  b.addEventListener('click', onClick);
  return b;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}
