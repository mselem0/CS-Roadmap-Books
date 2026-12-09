// Editor + run/visualize panel shared by the studio, problem mode and the notes sheet.
// The panel row is LTR inside the RTL page: editor left, visualizer right on wide screens, stacked on phones.
import { useEffect, useRef, useState } from 'preact/hooks';
import { CodeEditor, SymbolBar } from './CodeEditor.jsx';
import { Visualizer } from './viz/Visualizer.jsx';
import { runCode } from './runner.js';
import { withPrelude, preludeLines } from './problems/harness.js';
import { shiftError, shiftSteps, firstBreakStep } from './examples.js';
import { Button, Bx } from '../ui/index.js';
import { AR } from '../lib/ui.jsx';
import './code.css';

const STATUS_AR = { 'loading-python': 'بنحمّل Python أول مرة (حوالي 13MB)…', running: 'بيشتغل…' };

/**
 * props: lang, value, onChange, stdin, problem (for the prelude), apiRef (gets {visualize(entry), run(entry)}), toolbar (extra nodes), hideStdin
 */
export function Playground({ lang, value, onChange, stdin = '', onStdin, problem = null, apiRef, toolbar, hideStdin = false, children }) {
  const [busy, setBusy] = useState(false), [status, setStatus] = useState('');
  const [out, setOut] = useState(null); // {stdout, error, stepCount, truncated, traced}
  const [trace, setTrace] = useState(null), [result, setResult] = useState(null);
  const [line, setLine] = useState(null), [prev, setPrev] = useState(null), [bps, setBps] = useState([]), [goto, setGoto] = useState(null);
  const view = useRef(null), alive = useRef(true), seq = useRef(0);
  useEffect(() => () => { alive.current = false; }, []);
  useEffect(() => { setTrace(null); setResult(null); setLine(null); setPrev(null); setOut(null); }, [lang]);

  const exec = async (traceOn, entry = null) => {
    if (busy) return null;
    const id = ++seq.current;
    setBusy(true); setStatus('');
    const src = problem ? withPrelude(value, lang, problem) : value;
    const off = problem ? preludeLines(value, lang, problem) : 0;
    const r = await runCode({ lang, source: src, stdin, trace: traceOn, entry, onStatus: s => { if (alive.current && id === seq.current) setStatus(s); } });
    if (!alive.current) return r;
    setBusy(false); setStatus('');
    const error = shiftError(r.error, off);
    setOut({ stdout: r.stdout, error, stepCount: r.stepCount, truncated: r.truncated, traced: traceOn, result: r.result, hasEntry: !!entry });
    if (traceOn) { setTrace(shiftSteps(r.steps, off)); setResult({ ...r, error }); setLine(null); setPrev(null); }
    return { ...r, error };
  };
  useEffect(() => { if (apiRef) apiRef.current = { visualize: entry => exec(true, entry), run: entry => exec(false, entry) }; });

  const toggleBp = n => setBps(b => (b.includes(n) ? b.filter(x => x !== n) : [...b, n].sort((a, c) => a - c)));
  const onStep = (step, p) => { setLine(step.line); setPrev(p ? p.line : null); };
  const runToBp = () => { const i = firstBreakStep(trace, bps, 0); if (i >= 0) setGoto({ i, k: Date.now() }); };
  const hasViz = trace && trace.length > 0;
  const err = out?.error;

  return <div class="cs-wrap"><div class="cs-panel">
    <div class="cs-left">
      <div class="cs-bar">
        <Button icon="play" size="sm" disabled={busy} onClick={() => exec(false, null)}>▶ تشغيل</Button>
        <Button icon="spark" size="sm" variant="tinted" disabled={busy} onClick={() => exec(true, null)}>👁 تخيّل</Button>
        {bps.length > 0 && hasViz && <Button size="sm" variant="tinted" onClick={runToBp}>شغّل لحد النقطة</Button>}
        {toolbar}
      </div>
      {busy && <p class="cs-status" role="status">{STATUS_AR[status] || 'بيشتغل…'}</p>}
      <CodeEditor value={value} lang={lang} onChange={onChange} activeLine={line} prevLine={prev} breakpoints={bps} onToggleBreakpoint={toggleBp} viewRef={view} />
      <SymbolBar getView={() => view.current} />
      {!hideStdin && onStdin && <label class="cs-stdin"><span>stdin</span><textarea dir="ltr" rows="2" value={stdin} onInput={e => onStdin(e.currentTarget.value)} placeholder="مدخلات البرنامج (اختياري)" /></label>}
      {out && !out.traced && <div class="cs-out" role="status">
        {err && <p class="cs-err" role="alert">{err.message_ar || err.message_en}{err.line ? <> (سطر <bdi dir="ltr">{AR(err.line)}</bdi>)</> : null}</p>}
        {!err && !out.hasEntry && <><b>stdout</b><pre dir="ltr">{out.stdout || '(مفيش output)'}</pre></>}
        {!err && out.hasEntry && <><b>النتيجة</b><pre dir="ltr">{JSON.stringify(out.result)}</pre></>}
        {out.stdout && (err || out.hasEntry) && <><b>stdout</b><pre dir="ltr">{out.stdout}</pre></>}
        <small class="faint">{AR(out.stepCount || 0)} خطوة{out.truncated ? ' (اتقطع عند الحد)' : ''}</small>
      </div>}
      {children}
    </div>
    <div class="cs-right">
      {out?.traced || trace ? <Visualizer trace={trace} result={result} onLine={() => {}} onStep={onStep} goto={goto} />
        : <div class="cs-hint" dir="rtl"><Bx t="اضغط 👁 تخيّل عشان تشوف الكود وهو بيتنفّذ خطوة بخطوة (المتغيّرات، المؤشرات، الـ heap)." /></div>}
    </div>
  </div></div>;
}
