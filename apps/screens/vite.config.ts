import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

// The app calls `/api` on its own origin; the dev and preview servers forward it to the rentals host
// (TAROL_SCREENS_API, default http://127.0.0.1:5090), so the host needs no CORS.
const api = process.env['TAROL_SCREENS_API'] ?? 'http://127.0.0.1:5090';
const proxy = { '/api': { target: api, changeOrigin: true, rewrite: (p: string) => p.replace(/^\/api/, '') } };
export default defineConfig({
  plugins: [svelte()],
  build: { target: 'es2022' },
  server: { port: 5174, strictPort: true, proxy },
  preview: { port: 5174, strictPort: true, proxy },
});
