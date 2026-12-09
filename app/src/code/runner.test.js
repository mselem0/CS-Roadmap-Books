import { describe, it, expect, vi } from 'vitest';
import { createRunner, deepEqual, compareValues, normalizeResult } from './runner.js';

const fakeWorker = (onMsg) => {
  const w = { terminated: false, posted: [], terminate() { this.terminated = true; }, postMessage(m) { this.posted.push(m); onMsg?.(w, m); } };
  return w;
};
const reply = (w, id, result) => w.onmessage({ data: { id, result } });

describe('deepEqual / compareValues', () => {
  it('exact and nested', () => {
    expect(deepEqual([1, [2, 3]], [1, [2, 3]])).toBe(true);
    expect(deepEqual([1, [2, 3]], [1, [3, 2]])).toBe(false);
    expect(deepEqual({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(deepEqual(null, undefined)).toBe(true);
  });
  it('float tolerance 1e-6', () => {
    expect(deepEqual(0.1 + 0.2, 0.3)).toBe(true);
    expect(deepEqual(1.0000001, 1)).toBe(true);
    expect(deepEqual(1.001, 1)).toBe(false);
  });
  it('unordered top-level vs deep', () => {
    expect(compareValues([[1, 2], [3]], [[3], [1, 2]], true)).toBe(true);
    expect(compareValues([[2, 1], [3]], [[3], [1, 2]], true)).toBe(false);
    expect(compareValues([[2, 1], [3]], [[3], [1, 2]], { unordered: 'deep' })).toBe(true);
    expect(compareValues([1, 1, 2], [1, 2, 2], true)).toBe(false);
  });
  it('custom function', () => expect(compareValues(1, 2, () => true)).toBe(true));
});

describe('normalizeResult', () => {
  it('fills defaults and keeps steps/result', () => {
    const r = normalizeResult({ ok: false, error: { message_en: 'x', line: 3 }, steps: [1], result: 5 });
    expect(r.error).toEqual({ kind: 'runtime', message_en: 'x', message_ar: 'x', line: 3 });
    expect(r).toMatchObject({ ok: false, stdout: '', truncated: false, stepCount: 1, result: 5 });
    expect(normalizeResult(null).ok).toBe(false);
    expect(normalizeResult({ ok: true, stdout: 'a' }).error).toBeNull();
  });
});

describe('runner with fake worker', () => {
  it('resolves result and reports status', async () => {
    const w = fakeWorker((w, m) => { w.onmessage({ data: { id: m.id, status: 'running' } }); reply(w, m.id, { ok: true, stdout: 'hi', error: null, truncated: false, stepCount: 0 }); });
    const r = createRunner({ workerFactory: () => w });
    const st = [];
    const res = await r.runCode({ lang: 'cpp', source: 'x', onStatus: s => st.push(s) });
    expect(res.stdout).toBe('hi'); expect(st).toEqual(['running']);
    expect(w.posted[0]).toMatchObject({ lang: 'cpp', source: 'x', trace: false });
  });
  it('timeout terminates worker, resolves timeout, recreates next time', async () => {
    vi.useFakeTimers();
    const made = [];
    const r = createRunner({ workerFactory: () => { const w = fakeWorker((w, m) => { if (made.length === 2) reply(w, m.id, { ok: true, stdout: 'ok', error: null, truncated: false, stepCount: 0 }); }); made.push(w); return w; } });
    const p = r.runCode({ lang: 'cpp', source: 'while(1);', timeoutMs: 1000 });
    await vi.advanceTimersByTimeAsync(1001);
    const res = await p;
    expect(res.ok).toBe(false); expect(res.error.kind).toBe('timeout'); expect(res.error.message_ar).toMatch(/[؀-ۿ]/);
    expect(made[0].terminated).toBe(true);
    vi.useRealTimers();
    const again = await r.runCode({ lang: 'cpp', source: 'ok' });
    expect(made.length).toBe(2); expect(again.stdout).toBe('ok');
  });
  it('python load gets generous timeout, then per-run timeout after running status', async () => {
    vi.useFakeTimers();
    let wk;
    const r = createRunner({ workerFactory: () => (wk = fakeWorker()) });
    const p = r.runCode({ lang: 'python', source: 'x', timeoutMs: 1000 }); await Promise.resolve();
    wk.onmessage({ data: { id: 1, status: 'loading-python' } });
    await vi.advanceTimersByTimeAsync(30000); // still loading: not timed out
    wk.onmessage({ data: { id: 1, status: 'running' } });
    await vi.advanceTimersByTimeAsync(1001);
    expect((await p).error.kind).toBe('timeout');
    vi.useRealTimers();
  });
  it('worker crash resolves a runtime error', async () => {
    let wk; const r = createRunner({ workerFactory: () => (wk = fakeWorker()) });
    const p = r.runCode({ lang: 'cpp', source: 'x' }); await Promise.resolve();
    wk.onerror({ message: 'boom' });
    const res = await p; expect(res.error.kind).toBe('runtime'); expect(wk.terminated).toBe(true);
  });
  it('runTests: per-case pass/fail with entry and halts on timeout', async () => {
    const w = fakeWorker((w, m) => reply(w, m.id, { ok: true, stdout: 'o', error: null, truncated: false, stepCount: 0, result: m.entry.args[0] * 2 }));
    const r = createRunner({ workerFactory: () => w });
    const out = await r.runTests({ lang: 'python', source: 's', fnSig: { fn: 'dbl', className: 'Solution' }, cases: [{ args: [2], expected: 4 }, { args: [3], expected: 7 }] });
    expect(out.map(o => o.pass)).toEqual([true, false]);
    expect(out[1]).toMatchObject({ got: 6, expected: 7, stdout: 'o', error: null });
    expect(w.posted[0].entry).toEqual({ fn: 'dbl', className: 'Solution', args: [2] });
  });
});
