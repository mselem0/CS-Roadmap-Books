// Shared chrome for the lab widgets: card, aria-live summary, "جرّب كده" challenge list, sliders and buttons.
import { useEffect, useState } from 'preact/hooks';
import { Bx } from '../../ui/components.jsx';
import '../../ui/widgets.css';

export function useReducedMotion() {
  const q = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  const [r, set] = useState(!!q?.matches);
  useEffect(() => { if (!q) return; const f = () => set(q.matches); q.addEventListener?.('change', f); return () => q.removeEventListener?.('change', f); }, []);
  return r;
}

/** Challenges tick the first time their condition holds and stay ticked. `checks` is { id: boolean }. */
export function useTicks(checks) {
  const [got, setGot] = useState({});
  const now = { ...got };
  let changed = false;
  for (const k in checks) if (checks[k] && !got[k]) { now[k] = true; changed = true; }
  useEffect(() => { if (changed) setGot(now); });
  return now;
}

export function Widget({ title, intro, summary, challenges, ticks, controls, children, kind }) {
  const done = challenges.filter(c => ticks[c.id]).length;
  return <section class={'wgt wgt-' + kind} aria-label={title} data-widget={kind}>
    <h3 class="wgt-title"><Bx t={title} /></h3>
    {intro && <p class="wgt-intro"><Bx t={intro} /></p>}
    {children}
    {controls && <div class="wgt-controls">{controls}</div>}
    <p class="wgt-summary" role="status" aria-live="polite" data-testid="wgt-summary"><Bx t={summary} /></p>
    <div class="wgt-try">
      <h4>جرّب كده <span class="wgt-count num">{done}/{challenges.length}</span></h4>
      <ul>{challenges.map(c => <li key={c.id} class={ticks[c.id] ? 'done' : ''}>
        <span class="wgt-tick" aria-hidden="true">{ticks[c.id] ? '✓' : ''}</span>
        <span><Bx t={c.text} />{ticks[c.id] && <span class="wgt-sr"> (تمت)</span>}</span>
      </li>)}</ul>
    </div>
  </section>;
}

export const Slider = ({ label, value, min, max, onChange, suffix = '' }) =>
  <label class="wgt-slider"><span><Bx t={label} /> <b class="num">{value}{suffix}</b></span>
    <input type="range" min={min} max={max} step="1" value={value} onInput={e => onChange(+e.currentTarget.value)} /></label>;

export const Btn = ({ children, pressed, class: cls, ...p }) =>
  <button type="button" aria-pressed={pressed === undefined ? undefined : String(pressed)} {...p} class={'wgt-btn' + (cls ? ' ' + cls : '')}>{children}</button>;

export const pct = x => Math.round(x * 100);
export const Meter = ({ label, value, max = 1, text, tone = 'tint' }) =>
  <div class="wgt-meter"><span class="wgt-meter-l"><Bx t={label} /></span>
    <span class="wgt-meter-bar" aria-hidden="true"><i class={'m-' + tone} style={{ width: Math.min(100, (max ? value / max : 0) * 100) + '%' }} /></span>
    <b class="num wgt-meter-v">{text ?? pct(value) + '%'}</b></div>;
