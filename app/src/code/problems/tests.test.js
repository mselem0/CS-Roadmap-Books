import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { PROBLEMS } from './tests.js';
import { getProblem, hasTests, stubFor, withPrelude, caseEntry, formatValue } from './harness.js';
import { compareValues } from '../runner.js';

const TYPES = ['int', 'long', 'double', 'bool', 'string', 'char', 'int[]', 'int[][]', 'string[]', 'string[][]', 'char[][]', 'ListNode', 'TreeNode'];

// All curriculum text (plan + stages) so we can assert every slug is really linked from the curriculum.
const dataDir = fileURLToPath(new URL('../../data/', import.meta.url));
const walk = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') ? [p] : []; });
const curriculum = walk(dataDir).map(f => readFileSync(f, 'utf8')).join('\n');

describe('problem pack schema', () => {
  it('has a healthy number of unique problems', () => {
    expect(PROBLEMS.length).toBeGreaterThanOrEqual(40);
    expect(new Set(PROBLEMS.map(p => p.slug)).size).toBe(PROBLEMS.length);
  });
  it('lookup helpers', () => {
    expect(hasTests('two-sum')).toBe(true); expect(hasTests('nope')).toBe(false);
    expect(getProblem('two-sum').fn).toBe('twoSum'); expect(getProblem('nope')).toBeNull();
    expect(stubFor('two-sum', 'python')).toContain('def twoSum'); expect(stubFor('nope', 'cpp')).toBe('');
    expect(formatValue([1, null, 'a', [2]])).toBe('[1,null,"a",[2]]');
  });
  for (const p of PROBLEMS) {
    it(`schema: ${p.slug}`, () => {
      expect(p.className).toBe('Solution');
      expect(p.fn).toMatch(/^[a-z]\w*$/i);
      expect(curriculum).toContain(`'${p.slug}'`);
      for (const x of [...p.params, { name: 'ret', type: p.returns }]) { expect(x.name).toBeTruthy(); expect(TYPES).toContain(x.type); }
      expect(p.hint_ar).toMatch(/[؀-ۿ]/);
      for (const lang of ['cpp', 'python']) {
        expect(p.stubs[lang]).toContain(p.fn);
        expect(p.refs[lang]).toContain(p.fn);
        expect(p.refs[lang]).toContain('class Solution');
      }
      expect(p.stubs.cpp).toContain('public:');
      expect(p.cases.length).toBeGreaterThanOrEqual(4);
      expect(p.cases.length).toBeLessThanOrEqual(8);
      for (const c of p.cases) {
        expect(c.args.length).toBe(p.params.length);
        expect('expected' in c).toBe(true);
      }
      const blob = JSON.stringify(p);
      expect(blob).not.toMatch(/[٠-٩۰-۹]/); // Arabic-Indic / Persian digits
    });
  }
});

describe('python reference solutions (Pyodide)', () => {
  let runUser = null, loadError = null;
  beforeAll(async () => {
    try {
      const { loadPyodide } = await import('pyodide');
      const { createRequire } = await import('node:module');
      const indexURL = createRequire(import.meta.url).resolve('pyodide/package.json').replace('package.json', '');
      const py = await loadPyodide({ indexURL });
      const ns = py.globals.get('dict')();
      py.runPython(readFileSync(fileURLToPath(new URL('../python/tracer.py', import.meta.url)), 'utf8'), { globals: ns });
      runUser = ns.get('run_user');
    } catch (e) { loadError = e; console.warn('pyodide unavailable in test env, skipping python refs:', e.message); }
  }, 120000);

  for (const p of PROBLEMS) {
    it(`python ref passes all cases: ${p.slug}`, async ctx => {
      if (!runUser) return ctx.skip();
      const src = withPrelude(p.refs.python, 'python', p);
      p.cases.forEach((c, i) => {
        const r = JSON.parse(runUser(src, '', false, 2000000, JSON.stringify(caseEntry(p, c))));
        expect(r.error, `case ${i} error`).toBeNull();
        expect(compareValues(r.result, c.expected, p.compare), `case ${i}: got ${formatValue(r.result)} expected ${formatValue(c.expected)}`).toBe(true);
      });
    }, 60000);
  }
});

describe('cpp reference solutions', () => {
  const idx = fileURLToPath(new URL('../cpp/index.js', import.meta.url));
  const have = existsSync(idx);
  let runCpp = null;
  beforeAll(async () => { if (have) runCpp = (await import(/* @vite-ignore */ pathToFileURL(idx).href)).runCpp; });

  for (const p of PROBLEMS) {
    const name = `cpp ref passes all cases: ${p.slug}`;
    if (!have) { it.skip(`${name} (src/code/cpp/index.js not present yet - rerun once the C++ interpreter lands)`, () => {}); continue; }
    it(name, () => {
      const src = withPrelude(p.refs.cpp, 'cpp', p);
      p.cases.forEach((c, i) => {
        const r = runCpp(src, { entry: caseEntry(p, c) });
        expect(r.ok, `case ${i}: ${r.error?.message_en || r.error?.message || JSON.stringify(r.error)}`).toBe(true);
        expect(compareValues(r.result, c.expected, p.compare), `case ${i}: got ${formatValue(r.result)} expected ${formatValue(c.expected)}`).toBe(true);
      });
    }, 60000);
  }
});
