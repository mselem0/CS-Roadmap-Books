// Step-through visualizer: timeline (first/back/play/next/last, scrubber, speed) + frames + heap + stdout.
// The whole panel is dir="ltr" so arrow keys and buttons are unambiguous inside the RTL page:
// ArrowLeft = step back, ArrowRight = step forward (physical directions).
import { useEffect, useRef, useState } from 'preact/hooks';
import { Frames } from './Frames.jsx';
import { HeapView } from './HeapView.jsx';
import '../code.css';

const SPEEDS = [0.5, 1, 2, 4];
const EVENT_AR = { call: 'استدعاء', line: 'سطر', return: 'عودة', exception: 'استثناء' };

export function Visualizer({ trace, result, onLine, onStep, goto }) {
  const steps = trace || [];
  const n = steps.length;
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const root = useRef(null);
  const i = Math.min(idx, Math.max(n - 1, 0));
  const raw = steps[i], prev = i > 0 ? steps[i - 1] : null;
  const step = raw && { ...raw, __tick: i }; // copy: lets views re-trigger flash animations without mutating the trace

  useEffect(() => { setIdx(0); setPlaying(false); }, [trace]);
  useEffect(() => {
    if (!playing) return;
    if (i >= n - 1) { setPlaying(false); return; }
    const t = setTimeout(() => setIdx(i + 1), 700 / speed);
    return () => clearTimeout(t);
  }, [playing, i, n, speed]);
  useEffect(() => { if (goto && goto.i >= 0) { setPlaying(false); setIdx(Math.min(goto.i, Math.max(n - 1, 0))); } }, [goto]); // jump request: {i, k} (k makes repeats distinct)
  useEffect(() => { if (step) { onLine?.(step.line); onStep?.(step, prev, i); } }, [i, trace]);

  const go = k => { setPlaying(false); setIdx(Math.max(0, Math.min(n - 1, k))); };
  const onKey = e => {
    if (e.target && /^(INPUT|SELECT)$/.test(e.target.tagName) && e.target.type !== 'range') return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(i - 1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); go(i + 1); }
    else if (e.key === 'Home') { e.preventDefault(); go(0); }
    else if (e.key === 'End') { e.preventDefault(); go(n - 1); }
    else if (e.key === ' ' && e.target === root.current) { e.preventDefault(); setPlaying(p => !p); }
  };
  const err = result && result.error;

  return <div class="cv" dir="ltr" ref={root} tabIndex={0} onKeyDown={onKey} aria-label="visualizer">
    {result && result.truncated && <div class="cv-banner warn" dir="rtl" role="status">تم اقتطاع التتبع عند حد الخطوات — الخطوات المعروضة هي البداية فقط.</div>}
    {err && <div class="cv-banner err" dir="rtl" role="alert">{err.message_ar || err.message_en}{err.line ? <> (سطر <bdi dir="ltr">{err.line}</bdi>)</> : null}</div>}
    {n === 0
      ? <div class="cv-empty cv-none" dir="rtl">شغّل الكود لتشاهد التنفيذ خطوة بخطوة.</div>
      : <>
        <div class="cv-timeline" role="toolbar" aria-label="timeline">
          <button class="cv-btn" onClick={() => go(0)} disabled={i === 0} aria-label="الخطوة الأولى">⏮</button>
          <button class="cv-btn" onClick={() => go(i - 1)} disabled={i === 0} aria-label="خطوة للخلف">◀</button>
          <button class="cv-btn primary" onClick={() => (i >= n - 1 ? (setIdx(0), setPlaying(true)) : setPlaying(p => !p))} aria-label={playing ? 'إيقاف مؤقت' : 'تشغيل'}>{playing ? '⏸' : '▶'}</button>
          <button class="cv-btn" onClick={() => go(i + 1)} disabled={i >= n - 1} aria-label="خطوة للأمام">▶❘</button>
          <button class="cv-btn" onClick={() => go(n - 1)} disabled={i >= n - 1} aria-label="الخطوة الأخيرة">⏭</button>
          <input class="cv-scrub" type="range" min="0" max={n - 1} value={i} onInput={e => go(+e.currentTarget.value)} aria-label="الخطوة" />
          <span class="cv-count">{i + 1} / {n}</span>
          <select class="cv-speed" value={speed} onChange={e => setSpeed(+e.currentTarget.value)} aria-label="السرعة">{SPEEDS.map(s => <option key={s} value={s}>{s}x</option>)}</select>
        </div>
        <div class="cv-meta" dir="rtl"><span class="cv-ev">{EVENT_AR[step.event] || step.event}</span> · سطر <bdi dir="ltr">{step.line}</bdi></div>
        <div class="cv-main">
          <Frames step={step} prev={prev} tick={i} />
          <HeapView step={step} prev={prev} />
        </div>
        {step.event === 'return' && step.ret && <div class="cv-ret">return → <b>{step.ret.t === 'prim' ? String(step.ret.v) : step.ret.t === 'null' ? '∅' : '→' + step.ret.id}</b></div>}
        <section class="cv-card cv-out"><header class="cv-card-h"><b>stdout</b></header><pre class="cv-pre">{step.stdout || (result && result.stdout && i === n - 1 ? result.stdout : '')}</pre></section>
      </>}
  </div>;
}
