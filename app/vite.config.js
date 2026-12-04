import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

// Served by tracker/server.py at /app/. In dev, everything else is proxied to that server.
const target = 'http://localhost:8765';
export default defineConfig({
  base: process.env.VITE_BASE || '/app/', // GitHub Pages build sets VITE_BASE
  plugins: [preact()],
  build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 1500 },
  server: {
    port: 5173,
    host: true,
    proxy: Object.fromEntries(['/api', '/Study-Volumes', '/covers', '/study-days-data.js', '/tracker', '/My-Study-Notes', '/1-C++', '/2-Data Structure', '/3-Algorithms', '/4-Design Pattern', '/Extra', '/mysql'].map(p => [p, { target, changeOrigin: true }])),
  },
  test: { environment: 'node' },
});
