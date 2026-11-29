const KEY = 'orbits.progress';

// level id → best winning time in seconds
type Progress = Record<string, number>;

function load(): Progress {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}');
  } catch {
    return {};
  }
}

const progress = load();

export function bestTime(id: string): number | undefined {
  return progress[id];
}

export function recordWin(id: string, seconds: number) {
  const best = progress[id];
  if (best === undefined || seconds < best) progress[id] = seconds;
  try {
    localStorage.setItem(KEY, JSON.stringify(progress));
  } catch {
    // Storage can be blocked (e.g. private browsing); progress then lasts until reload.
  }
}
