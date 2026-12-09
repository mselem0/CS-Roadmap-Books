import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { createHash } from 'node:crypto';
import { readdirSync, statSync, writeFileSync, readFileSync, mkdirSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative, dirname, resolve } from 'node:path';

// Writes dist/sw-manifest.json: the build's asset list + a version hash (content-hashed names), read by public/sw.js on install.
const swManifest = () => ({
  name: 'sw-manifest',
  apply: 'build',
  closeBundle() {
    const out = join(process.cwd(), 'dist'), assets = [];
    const walk = dir => { for (const f of readdirSync(dir)) { const p = join(dir, f); if (statSync(p).isDirectory()) walk(p); else assets.push(relative(out, p).split('\\').join('/')); } };
    walk(out);
    const list = assets.filter(a => !/^(sw\.js|sw-manifest\.json)$/.test(a) && !a.endsWith('.map') && !a.startsWith('pyodide/')).sort(); // pyodide/ is cached lazily by sw.js in its own cache
    const version = createHash('sha1').update(list.join('\n')).digest('hex').slice(0, 10);
    writeFileSync(join(out, 'sw-manifest.json'), JSON.stringify({ version, assets: list }));
  },
});

// Self-hosted Pyodide (no CDN): only the files the runtime needs are copied to dist/pyodide/ and served at <base>pyodide/ in dev.
const pyodideDir = dirname(createRequire(import.meta.url).resolve('pyodide/package.json'));
const pyodideVersion = JSON.parse(readFileSync(join(pyodideDir, 'package.json'), 'utf8')).version;
const PYODIDE_FILES = ['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json'].filter(f => existsSync(join(pyodideDir, f)));
const PYODIDE_TYPES = { '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.zip': 'application/zip', '.json': 'application/json' };
// The loader embeds a jsdelivr fallback URL that is never used (we always pass indexURL); neutralise it so nothing points at a CDN.
const pyodideBytes = f => { const b = readFileSync(join(pyodideDir, f)); return f.endsWith('.mjs') ? Buffer.from(b.toString('utf8').replaceAll('cdn.jsdelivr.net', 'cdn.invalid')) : b; };
const pyodideAssets = () => { let outDir; return {
  name: 'pyodide-assets',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const m = /\/pyodide\/([^/?#]+)(?:[?#].*)?$/.exec(req.url || '');
      if (!m || !PYODIDE_FILES.includes(m[1])) return next();
      res.setHeader('Content-Type', PYODIDE_TYPES[m[1].slice(m[1].lastIndexOf('.'))] || 'application/octet-stream');
      res.end(pyodideBytes(m[1]));
    });
  },
  configResolved(c) { outDir = resolve(c.root, c.build.outDir); },
  closeBundle() {
    if (this.meta?.watchMode) return;
    const out = outDir || join(process.cwd(), 'dist');
    if (!existsSync(out)) return;
    mkdirSync(join(out, 'pyodide'), { recursive: true });
    for (const f of PYODIDE_FILES) writeFileSync(join(out, 'pyodide', f), pyodideBytes(f));
    const sw = join(out, 'sw.js');
    if (existsSync(sw)) writeFileSync(sw, readFileSync(sw, 'utf8').replaceAll('__PYODIDE_VERSION__', pyodideVersion));
  },
}; };

// Served by tracker/server.py at /app/. In dev, everything else is proxied to that server.
const target = 'http://localhost:8765';
export default defineConfig({
  base: process.env.VITE_BASE || '/app/', // GitHub Pages build sets VITE_BASE
  plugins: [preact(), pyodideAssets(), swManifest()], // pyodideAssets must run before swManifest (order of closeBundle)
  worker: { format: 'es' },
  build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 1500 },
  server: {
    port: 5173,
    host: true,
    proxy: Object.fromEntries(['/api', '/Study-Volumes', '/covers', '/study-days-data.js', '/tracker', '/My-Study-Notes', '/1-C++', '/2-Data Structure', '/3-Algorithms', '/4-Design Pattern', '/Extra', '/mysql'].map(p => [p, { target, changeOrigin: true }])),
  },
  test: { environment: 'node' },
});
