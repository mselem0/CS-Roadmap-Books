// Module worker: runs C++ (our interpreter) or Python (Pyodide + tracer.py). Protocol:
//   in : {id, lang:'cpp'|'python', source, stdin, trace, maxSteps, entry}
//   out: {id, status:'loading-python'|'running'} progress, then {id, result} (a RunResult, see trace.js)
let pyPromise;

// Base-aware, CDN-free location of the vendored Pyodide files (<base>pyodide/). BASE_URL is '/app/' (tracker server)
// or '/CS-Roadmap-Books/app/' (Pages), so this is correct for both, in dev and in the built worker chunk.
export const pyodideIndexURL = () => {
  const base = import.meta.env.BASE_URL || '/';
  const root = /^([a-z][a-z0-9+.-]*:)?\//i.test(base) ? new URL(base, self.location.origin) : new URL(base, self.location.href);
  return new URL('pyodide/', root).href;
};

const loadPython = () => (pyPromise ||= (async () => {
  const indexURL = pyodideIndexURL();
  const { loadPyodide } = await import(/* @vite-ignore */ indexURL + 'pyodide.mjs');
  const py = await loadPyodide({ indexURL });
  const tracerSrc = (await import('./python/tracer.py?raw')).default;
  const ns = py.globals.get('dict')();
  py.runPython(tracerSrc, { globals: ns });
  return { py, runUser: ns.get('run_user') };
})().catch(e => { pyPromise = null; throw e; }));

const fail = (kind, en, ar) => ({ ok: false, stdout: '', error: { kind, message_en: en, message_ar: ar, line: null }, truncated: false, stepCount: 0 });

const runPython = async m => {
  self.postMessage({ id: m.id, status: 'loading-python' });
  const { runUser } = await loadPython();
  self.postMessage({ id: m.id, status: 'running' });
  const json = runUser(m.source, m.stdin || '', !!m.trace, m.maxSteps || 20000, m.entry ? JSON.stringify(m.entry) : null);
  return JSON.parse(json);
};

const runCpp = async m => {
  const { runCpp } = await import('./cpp/index.js');
  self.postMessage({ id: m.id, status: 'running' });
  return runCpp(m.source, { stdin: m.stdin || '', trace: !!m.trace, maxSteps: m.maxSteps, entry: m.entry });
};

self.onmessage = async ({ data: m }) => {
  let result;
  try {
    result = m.lang === 'python' ? await runPython(m) : m.lang === 'cpp' ? await runCpp(m) : fail('unsupported', 'Unsupported language: ' + m.lang, 'اللغة غير مدعومة');
  } catch (e) {
    result = fail('runtime', 'Engine error: ' + (e && e.message || e), 'خطأ داخلي في المحرك: ' + (e && e.message || e));
  }
  self.postMessage({ id: m.id, result });
};
