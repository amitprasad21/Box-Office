import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Ports: Vite 5173, API 4000. The browser only talks to Vite in development;
// /api is proxied so requests are same-origin and CORS is not involved (DEC-060, DEC-032).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: { '/api': { target: 'http://localhost:4000', changeOrigin: true } },
  },
  preview: { port: 4173 },
});
