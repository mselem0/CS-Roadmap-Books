// Small shared UI helpers: bidi-safe text, Latin digits, line icons, toasts, celebration, sound.
import { render } from 'preact';
import { Bx, bx } from '../ui/components.jsx';

/** Digits stay Latin (0-9): the Arabic zero looks like a dot. Kept as a function so call sites stay uniform. */
export const AR = n => String(n ?? '');
export const mmss = ms => { const t = Math.max(0, Math.round(ms / 1000)); const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0'); };
export const mins = n => !n ? `${AR(0)} د` : n >= 60 ? `${AR(Math.floor(n / 60))} س${n % 60 ? ' ' + AR(n % 60) + ' د' : ''}` : `${AR(n)} د`;
export const fmtDate = (s, o = { weekday: 'long', day: 'numeric', month: 'long' }) => new Date(s + 'T12:00:00').toLocaleDateString('ar-EG-u-nu-latn', o);

/** Text with Latin/code runs isolated so RTL keeps "C++", "'\\n'" and "*1" readable; punctuation stays in RTL flow. */
export { Bx };

export { Icon } from '../ui/icons.jsx';

/* ---------- sound (synthesized, no files) ---------- */
let ctx = null;
const SOUNDS = {
  soft: [[660, 0], [880, .12], [1320, .24]],
  wood: [[392, 0], [523, .09], [784, .18]],
};
export function play(kind = 'soft', mood = 'up', muted = false) {
  if (muted) return;
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    const notes = mood === 'tick' ? [[880, 0]] : (SOUNDS[kind] || SOUNDS.soft);
    for (const [f, at] of notes) {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
      o.type = kind === 'wood' ? 'triangle' : 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(mood === 'tick' ? .06 : .16, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + (kind === 'wood' ? .25 : .7));
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + .8);
    }
  } catch { /* no audio */ }
}

/* ---------- toasts (XP and celebrations are small toasts) (imperative, outside the tree) ---------- */
function host(id) { let el = document.getElementById(id); if (!el) { el = document.createElement('div'); el.id = id; document.body.appendChild(el); } return el; }
let toasts = [];
function drawToasts() { render(<div class="toasts" aria-live="polite">{toasts.map(t => <div class="toast" key={t.id}><span class="big">{t.glyph}</span><div><b>{bx(t.title)}</b>{t.sub && <small>{bx(t.sub)}</small>}</div></div>)}</div>, host('toasts-host')); }
export function toast(glyph, title, sub, ms = 3600) {
  const t = { id: Math.random(), glyph, title, sub };
  toasts = [...toasts, t].slice(-3); drawToasts();
  setTimeout(() => { toasts = toasts.filter(x => x !== t); drawToasts(); }, ms);
}
/** Small, quiet feedback: a short toast instead of a floating number. */
export function floatXp(n) {
  if (!n) return;
  toast('✨', (n > 0 ? '+' : '') + AR(n) + ' XP', undefined, 1800);
}
/** Level-ups and big wins are a toast too, not a full-screen overlay. */
export function celebrate({ glyph, title, text }) {
  toast(glyph, title, text, 6000);
}
