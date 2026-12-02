import './menu.css';
import { game, pause, resume, showLevels, startLevel } from './game';
import { LEVELS, PACKS } from './levels';
import { bestTime } from './progress';

const levels = overlay();
const end = overlay();
const paused = overlay();
const back = button('‹ Levels', showLevels);
back.classList.add('back');
back.hidden = true;
const pauseButton = button('', pause);
pauseButton.classList.add('pause-btn');
pauseButton.setAttribute('aria-label', 'Pause');
pauseButton.hidden = true;
document.body.append(levels, end, paused, back, pauseButton);

let shownFor = '';
let pack: string | null = null;

export function syncScreens() {
  const key = `${game.status}:${game.round}`;
  if (key === shownFor) return;
  shownFor = key;
  if (game.level) pack = game.level.pack;

  levels.hidden = game.status !== 'menu';
  end.hidden = game.status !== 'won' && game.status !== 'lost';
  paused.hidden = game.status !== 'paused';
  back.hidden = game.status !== 'playing';
  pauseButton.hidden = game.status !== 'playing';

  if (!levels.hidden) renderLevels();
  if (!end.hidden) renderEnd();
  if (!paused.hidden) renderPaused();
}

function renderPaused() {
  const level = game.level!;
  const buttons = el('div', 'buttons');
  buttons.append(
    button('Resume', resume, true),
    button('Restart', () => startLevel(level)),
    button('Levels', showLevels),
  );

  const panel = el('div', 'panel');
  panel.append(
    el('h1', 'title', 'Paused'),
    el('p', 'detail', `${LEVELS.indexOf(level) + 1}. ${level.name} · ${formatTime(game.time)}`),
    buttons,
  );
  paused.replaceChildren(panel);
}

function renderLevels() {
  pack ??= LEVELS.find((level, i) => isUnlocked(i) && bestTime(level.id) === undefined)?.pack ?? PACKS[0];

  const tabs = el('div', 'tabs');
  for (const name of PACKS) {
    const tab = button(name, () => {
      pack = name;
      renderLevels();
    });
    tab.classList.add('tab');
    tab.classList.toggle('active', name === pack);
    tabs.append(tab);
  }

  const grid = el('div', 'grid');
  LEVELS.forEach((level, i) => {
    if (level.pack !== pack) return;
    const best = bestTime(level.id);
    const unlocked = isUnlocked(i);

    const tile = el('button', best === undefined ? 'tile' : 'tile beaten');
    tile.disabled = !unlocked;
    tile.append(
      el('span', 'num', String(i + 1)),
      el('span', 'name', level.name),
      el('span', 'best', best !== undefined ? formatTime(best) : unlocked ? 'new' : 'locked'),
    );
    tile.addEventListener('click', () => startLevel(level));
    grid.append(tile);
  });

  const panel = el('div', 'panel wide');
  panel.append(el('h1', 'logo', 'Orbits'), el('p', 'detail', 'Choose a level'), tabs, grid);
  levels.replaceChildren(panel);
}

function isUnlocked(index: number) {
  return index === 0 || bestTime(LEVELS[index - 1].id) !== undefined;
}

function renderEnd() {
  const level = game.level!;
  const index = LEVELS.indexOf(level);
  const next = LEVELS[index + 1];
  const won = game.status === 'won';

  const buttons = el('div', 'buttons');
  if (won && next) buttons.append(button('Next level', () => startLevel(next), true));
  buttons.append(button(won ? 'Replay' : 'Retry', () => startLevel(level), !won));
  buttons.append(button('Levels', showLevels, won && !next));

  const best = bestTime(level.id);
  const record = won && best === game.time ? ' · new best' : best !== undefined ? ` · best ${formatTime(best)}` : '';

  const panel = el('div', 'panel');
  panel.append(
    el('h1', `title ${game.status}`, won ? (next ? 'Victory' : 'All levels cleared') : 'Defeat'),
    el('p', 'detail', `${index + 1}. ${level.name} · ${formatTime(game.time)}${record}`),
    buttons,
  );
  end.replaceChildren(panel);
}

export function formatTime(seconds: number) {
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function overlay() {
  const node = el('div', 'overlay');
  node.hidden = true;
  return node;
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
