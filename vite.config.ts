import { defineConfig } from 'vite';

export default defineConfig(({ command, isPreview }) => ({
  // GitHub Pages serves the site from /orbits/; the dev server stays at /.
  base: command === 'build' || isPreview ? '/orbits/' : '/',
}));
