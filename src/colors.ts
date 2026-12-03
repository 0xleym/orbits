import type { Owner } from './world';

export const COLORS: Record<Owner, string> = {
  player: '#4fc3f7',
  enemy: '#ff7043',
  neutral: '#555b66',
};
export const SELECTED_COLOR = '#ffffff';
export const BACKGROUND = '#0b0e14';
export const SUN_COLOR = '#ffe9b3';
export const BURNING_SUN_COLOR = '#ffc46b';

// hex must be #rrggbb
export function rgba(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}
