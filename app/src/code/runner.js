// Main-thread API for Code Studio. One lazily-created module worker; timeouts terminate it (recreated on next run).
//   runCode({lang, source, stdin, trace, maxSteps, entry, timeoutMs=8000, onStatus}) -> Promise<RunResult>
//   runTests({lang, source, fnSig, cases:[{args, expected}], compare}) -> Promise<{pass,got,expected,error,stdout}[]>
const PY_LOAD_TIMEOUT_MS = 60000;

const err = (kind, en, ar, line = null) => ({ kind, message_en: en, message_ar: ar, line });

/** Coerce anything the worker sent into a well-formed RunResult. */
export function normalizeResult(r) {
  if (!r || typeof r !== 'object') return { ok: false, stdout: '', error: err('runtime', 'Empty result from engine', 'لم يُرجع المحرك أي نتيجة'), truncated: false, stepCount: 0 };
  const e = r.error;
  const error = !e ? null : {
    kind: e.kind || 'runtime',
    message_en: e.message_en ?? e.message ?? 'Error',
    message_ar: e.message_ar ?? e.message_en ?? e.message ?? 'خطأ',
    line: Number.isFinite(e.line) ? e.line : null,
  };
  const out = { ok: !error && r.ok !== false, stdout: typeof r.stdout === 'string' ? r.stdout : '', error, truncated: !!r.truncated, stepCount: Number.isFinite(r.stepCount) ? r.stepCount : (r.steps?.length || 0) };
  if (Array.isArray(r.steps)) out.steps = r.steps;
  if ('result' in r) out.result = r.result;
  return out;
}

export const timeoutResult = ms => ({ ok: false, stdout: '', error: err('timeout', `Execution timed out after ${Math.round(ms / 1000)}s (possible infinite loop).`, `انتهت مهلة التنفيذ (${Math.round(ms / 1000)} ثوانٍ). ربما توجد حلقة لا نهائية.`), truncated: false, stepCount: 0 });

const defaultFactory = () => new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });

/** Create a runner. `workerFactory` is injectable for tests. */
export function createRunner({ workerFactory = defaultFactory } = {}) {
  let worker = null, nextId = 1, pyReady = false, queue = Promise.resolve();
  let current = null; // {id, resolve, timer, onStatus, timeoutMs}

  const drop = () => { if (worker) { try { worker.terminate(); } catch {} } worker = null; pyReady = false; };
  const settle = res => { if (!current) return; const c = current; current = null; clearTimeout(c.timer); c.resolve(res); };
  const arm = (ms) => { if (!current) return; clearTimeout(current.timer); const c = current; c.timer = setTimeout(() => { if (current === c) { drop(); settle(timeoutResult(c.timeoutMs)); } }, ms); };

  const ensureWorker = () => {
    if (worker) return worker;
    const w = workerFactory();
    w.onmessage = ev => {
      const d = ev.data || {};
      if (!current || d.id !== current.id) return;
      if (d.status) {
        if (d.status === 'running') { if (current.lang === 'python') pyReady = true; arm(current.timeoutMs); }
        current.onStatus?.(d.status);
      } else if ('result' in d) settle(normalizeResult(d.result));
    };
    const crash = ev => { const msg = ev?.message || ev?.error?.message || 'worker crashed'; drop(); settle({ ok: false, stdout: '', error: err('runtime', 'Engine crashed: ' + msg, 'تعطّل المحرك: ' + msg), truncated: false, stepCount: 0 }); };
    w.onerror = crash; w.onmessageerror = crash;
    return (worker = w);
  };

  const exec = ({ lang, source, stdin = '', trace = false, maxSteps, entry = null, timeoutMs = 8000, onStatus }) => new Promise(resolve => {
    const id = nextId++;
    current = { id, resolve, onStatus, timeoutMs, lang, timer: null };
    arm(lang === 'python' && !pyReady ? PY_LOAD_TIMEOUT_MS + timeoutMs : timeoutMs);
    try { ensureWorker().postMessage({ id, lang, source, stdin, trace, maxSteps, entry }); }
    catch (e) { drop(); settle({ ok: false, stdout: '', error: err('runtime', 'Cannot start worker: ' + e.message, 'تعذّر تشغيل المحرك: ' + e.message), truncated: false, stepCount: 0 }); }
  });

  /** Runs are serialised: the worker is single-threaded and a timeout kills it. */
  const runCode = opts => { const p = queue.then(() => exec(opts)); queue = p.catch(() => {}); return p; };

  async function runTests({ lang, source, fnSig, cases, compare, timeoutMs, maxSteps, onStatus }) {
    const fn = fnSig?.fn ?? fnSig?.name, className = fnSig?.className ?? null;
    const results = []; let halt = null;
    for (const c of cases || []) {
      if (halt) { results.push({ pass: false, got: undefined, expected: c.expected, error: halt, stdout: '' }); continue; }
      const r = await runCode({ lang, source, trace: false, maxSteps, timeoutMs, onStatus, entry: { fn, className, args: c.args || [] } });
      const pass = r.ok && compareValues(r.result, c.expected, compare);
      results.push({ pass, got: r.result, expected: c.expected, error: r.error, stdout: r.stdout });
      if (r.error && ['syntax', 'unsupported', 'timeout'].includes(r.error.kind)) halt = r.error; // identical for every case / worker must reload
    }
    return results;
  }

  return { runCode, runTests, dispose: drop };
}

// ---------------------------------------------------------------- comparison
/**
 * Deep equality with float tolerance. opts: {tol=1e-6, unordered: false|true|'deep'} (compare=true means unordered).
 * unordered=true: top-level array compared as multiset; 'deep': every nested array too.
 */
export function deepEqual(a, b, opts = {}) {
  const tol = opts.tol ?? 1e-6, un = opts.unordered || false;
  const eq = (x, y, u) => {
    if (typeof x === 'number' && typeof y === 'number') return x === y || Math.abs(x - y) <= tol * Math.max(1, Math.abs(x), Math.abs(y)) || (Number.isNaN(x) && Number.isNaN(y));
    if (x == null || y == null) return x == null && y == null;
    if (Array.isArray(x) || Array.isArray(y)) {
      if (!Array.isArray(x) || !Array.isArray(y) || x.length !== y.length) return false;
      const inner = u === 'deep' ? 'deep' : false;
      if (!u) return x.every((v, i) => eq(v, y[i], inner));
      const used = new Array(y.length).fill(false);
      return x.every(v => { const j = y.findIndex((w, k) => !used[k] && eq(v, w, inner)); if (j < 0) return false; used[j] = true; return true; });
    }
    if (typeof x === 'object' && typeof y === 'object') {
      const kx = Object.keys(x), ky = Object.keys(y);
      return kx.length === ky.length && kx.every(k => k in y && eq(x[k], y[k], u === 'deep' ? 'deep' : false));
    }
    return x === y;
  };
  return eq(a, b, un);
}

export function compareValues(got, expected, compare) {
  if (typeof compare === 'function') return !!compare(got, expected);
  if (compare === true) return deepEqual(got, expected, { unordered: true });
  return deepEqual(got, expected, compare || {});
}

const shared = createRunner();
export const runCode = opts => shared.runCode(opts);
export const runTests = opts => shared.runTests(opts);
