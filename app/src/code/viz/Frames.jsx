// Call stack (newest on top) with locals; values changed since the previous step flash.
import { diffLocals } from './layout.js';
import { preview } from './views.jsx';

export function Frames({ step, prev, tick = 0 }) {
  if (!step) return null;
  const changed = diffLocals(prev, step);
  const frames = step.stack.map((f, i) => ({ f, i })).reverse();
  return <div class="cv-frames" role="list" aria-label="call stack">{frames.map(({ f, i }, k) => <section key={i + f.fn} role="listitem" class={'cv-card cv-frame' + (k === 0 ? ' cur' : '')}>
    <header class="cv-card-h"><b>{f.fn}()</b><span>line {f.line}</span></header>
    <div class="cv-locals">
      {Object.entries(f.locals || {}).map(([n, v]) => <div key={n + (changed[i].has(n) ? ':' + tick : '')} class={'cv-local' + (changed[i].has(n) ? ' flash' : '')}>
        <span class="cv-ln">{n}</span><span class="cv-lv">{preview(v, step)}</span>
      </div>)}
      {!Object.keys(f.locals || {}).length && <span class="cv-empty">—</span>}
    </div>
  </section>)}</div>;
}
