import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// GitHub Pages serves the app from https://<user>.github.io/<repo>/.
// The base path is only applied to production builds so `npm run dev` keeps
// working at http://localhost:5173/.
const PAGES_BASE = '/Toranut/';

export default defineConfig(({ command }) => ({
  base: command === 'build' ? PAGES_BASE : '/',
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
  },
}));
