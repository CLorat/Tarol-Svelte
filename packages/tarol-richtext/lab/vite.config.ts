import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

// The page is built, not served from a development server: only so does the strict policy count, which refuses the style
// elements and the inline scripts that a development server adds.
const policy = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' blob: data:",
  "require-trusted-types-for 'script'",
  'trusted-types tarol-richtext svelte-trusted-html',
].join('; ');

export default defineConfig({
  root: import.meta.dirname,
  base: './',
  plugins: [svelte()],
  build: {
    outDir: '../lab-dist',
    emptyOutDir: true,
    target: 'es2023',
    modulePreload: { polyfill: false },
    rolldownOptions: { input: ['lab', 'component'].map((page) => `${import.meta.dirname}/${page}.html`) },
  },
  preview: {
    host: '127.0.0.1',
    port: Number(process.env['RICHTEXT_PORT'] ?? 5199),
    strictPort: true,
    headers: { 'content-security-policy': policy },
  },
});
