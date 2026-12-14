import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Assets use a relative path so the same build works on any static host:
// GitHub Pages serves from https://<user>.github.io/<repo>/, while Cloudflare
// Pages, Netlify and Vercel serve from the domain root. Relative paths are
// correct in both cases (the app has no client-side routing).
export default defineConfig(({ command }) => ({
  base: command === 'build' ? './' : '/',
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
  },
}));
