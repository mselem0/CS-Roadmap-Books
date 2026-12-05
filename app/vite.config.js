import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { createHash } from 'node:crypto';
import { readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

// Writes dist/sw-manifest.json: the build's asset list + a version hash (content-hashed names), read by public/sw.js on install.
const swManifest = () => ({
  name: 'sw-manifest',
  apply: 'build',
  closeBundle() {
    const out = join(process.cwd(), 'dist'), assets = [];
    const walk = dir => { for (const f of readdirSync(dir)) { const p = join(dir, f); if (statSync(p).isDirectory()) walk(p); else assets.push(relative(out, p).split('\\').join('/')); } };
    walk(out);
    const list = assets.filter(a => !/^(sw\.js|sw-manifest\.json)$/.test(a) && !a.endsWith('.map')).sort();
    const version = createHash('sha1').update(list.join('\n')).digest('hex').slice(0, 10);
    writeFileSync(join(out, 'sw-manifest.json'), JSON.stringify({ version, assets: list }));
  },
});

// Served by tracker/server.py at /app/. In dev, everything else is proxied to that server.
const target = 'http://localhost:8765';
export default defineConfig({
  base: process.env.VITE_BASE || '/app/', // GitHub Pages build sets VITE_BASE
  plugins: [preact(), swManifest()],
  build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 1500 },
  server: {
    port: 5173,
    host: true,
    proxy: Object.fromEntries(['/api', '/Study-Volumes', '/covers', '/study-days-data.js', '/tracker', '/My-Study-Notes', '/1-C++', '/2-Data Structure', '/3-Algorithms', '/4-Design Pattern', '/Extra', '/mysql'].map(p => [p, { target, changeOrigin: true }])),
  },
  test: { environment: 'node' },
});
