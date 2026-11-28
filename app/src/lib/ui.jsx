// Small shared UI helpers: bidi-safe text, Arabic digits, line icons, toasts, celebration, sound.
import { render } from 'preact';

export const AR = n => String(n ?? '').replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
export const mmss = ms => { const t = Math.max(0, Math.round(ms / 1000)); const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0'); };
export const mins = n => !n ? `${AR(0)} د` : n >= 60 ? `${AR(Math.floor(n / 60))} س${n % 60 ? ' ' + AR(n % 60) + ' د' : ''}` : `${AR(n)} د`;
export const fmtDate = (s, o = { weekday: 'long', day: 'numeric', month: 'long' }) => new Date(s + 'T12:00:00').toLocaleDateString('ar-EG', o);

const LATIN = /[A-Za-z0-9#*'"<(\[][A-Za-z0-9+#:/<>&.,'"\\_\-=*\[\](){}!? —–]*[A-Za-z0-9+)\]'">*]|[A-Za-z]/g;
/** Text with Latin/code runs isolated so RTL keeps "C++", "'\n'" and "*1" readable. */
export function Bx({ t }) {
  const s = String(t ?? ''), out = [];
  let p = 0, k = 0;
  for (const m of s.matchAll(LATIN)) { if (m.index > p) out.push(s.slice(p, m.index)); out.push(<bdi key={k++} dir="ltr">{m[0]}</bdi>); p = m.index + m[0].length; }
  if (p < s.length) out.push(s.slice(p));
  return <>{out}</>;
}

const P = { fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
const ICONS = {
  map: <><path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20z" /><path d="M9 4v13.5M15 6.5V20" /></>,
  study: <><path d="M4 5.5C6.5 4 9.5 4 12 5.5 14.5 4 17.5 4 20 5.5V19c-2.5-1.5-5.5-1.5-8 0-2.5-1.5-5.5-1.5-8 0z" /><path d="M12 5.5V19" /></>,
  read: <><path d="M4 5.5C6.5 4 9.5 4 12 5.5 14.5 4 17.5 4 20 5.5V19c-2.5-1.5-5.5-1.5-8 0-2.5-1.5-5.5-1.5-8 0z" /><path d="M12 5.5V19" /></>,
  solve: <><path d="m8 8-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14" /></>,
  recall: <><circle cx="12" cy="12" r="8.5" /><path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.6M12 16.6v.1" /></>,
  redo: <><path d="M4 12a8 8 0 0 1 13.7-5.6L20 9" /><path d="M20 4v5h-5" /><path d="M20 12a8 8 0 0 1-13.7 5.6L4 15" /></>,
  video: <><rect x="3" y="6" width="13" height="12" rx="2.5" /><path d="m16 10.5 5-3v9l-5-3" /></>,
  build: <><path d="M14.5 6.5a4 4 0 0 0-5.3 5.2L4 17l3 3 5.3-5.2a4 4 0 0 0 5.2-5.3l-2.6 2.6-2.4-.6-.6-2.4z" /></>,
  mentor: <><path d="M5 18.5V6.8A2.8 2.8 0 0 1 7.8 4h8.4A2.8 2.8 0 0 1 19 6.8v6.4a2.8 2.8 0 0 1-2.8 2.8H9z" /><path d="M9 9.5h6M9 12.5h3.5" /></>,
  notes: <><path d="M6 3.5h9l3.5 3.5V20.5H6z" /><path d="M15 3.5V7h3.5M9 11h6M9 14h6M9 17h3.5" /></>,
  trophy: <><path d="M8 4h8v5a4 4 0 0 1-8 0z" /><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v3.5M8.5 20h7M10 16.5h4V20h-4z" /></>,
  chart: <><path d="M4 20V4M4 20h16" /><path d="m8 15 3.5-4 3 2.5L19 8" /></>,
  gear: <><circle cx="12" cy="12" r="3" /><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21M5.6 5.6l1 1M17.4 17.4l1 1M5.6 18.4l1-1M17.4 6.6l1-1" /></>,
  play: <path d="M8 5.5v13l10.5-6.5z" />,
  pause: <><path d="M8.5 5.5v13M15.5 5.5v13" /></>,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  crop: <><path d="M7 3v14h14" /><path d="M3 7h14v14" /></>,
  send: <path d="M20 4 3 11l7 2.5L12.5 21z" />,
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M9 21h6" /></>,
  live: <><circle cx="12" cy="12" r="2.2" /><path d="M8.2 8.2a5.4 5.4 0 0 0 0 7.6M15.8 8.2a5.4 5.4 0 0 1 0 7.6M5.2 5.2a9.6 9.6 0 0 0 0 13.6M18.8 5.2a9.6 9.6 0 0 1 0 13.6" /></>,
  spark: <><path d="M12 3v4M12 17v4M3 12h4M17 12h4" /><path d="m7.5 7.5 2 2M14.5 14.5l2 2M7.5 16.5l2-2M14.5 9.5l2-2" /></>,
  panel: <><rect x="3" y="4" width="18" height="16" rx="2.5" /><path d="M9 4v16" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  flame: <path d="M12 21c-4 0-6.5-2.7-6.5-6.2 0-3.4 2.4-5.5 3.6-8.3.6 1.8 1.6 2.9 2.8 3.4.3-2.6 1.6-4.8 3.6-6.4-.3 3.3 3 5.7 3 10.2 0 4.1-2.6 7.3-6.5 7.3z" />,
  snow: <><path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9" /><path d="m9.5 4.5 2.5 2 2.5-2M9.5 19.5l2.5-2 2.5 2" /></>,
  pen: <><path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" /><path d="m15 5 4 4" /></>,
  highlight: <><path d="m9 11-6 6v3h9l3-3" /><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4" /><path d="m14 4 6 6" /></>,
  eraser: <><path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21" /><path d="M22 21H7" /><path d="m5 11 9 9" /></>,
  rect: <rect x="3.5" y="5.5" width="17" height="13" rx="2" />,
  arrow: <><path d="M5 19 19 5" /><path d="M10 5h9v9" /></>,
  pin: <><path d="M12 17v5" /><path d="M9 4h6l1 6 2.5 2.5v1.5h-13v-1.5L8 10z" /></>,
  undo: <><path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5v0a5.5 5.5 0 0 1-5.5 5.5H11" /></>,
  redoStroke: <><path d="m15 14 5-5-5-5" /><path d="M20 9H9.5A5.5 5.5 0 0 0 4 14.5v0A5.5 5.5 0 0 0 9.5 20H13" /></>,
  trash: <><path d="M3 6h18" /><path d="M8 6V4h8v2" /><path d="M6 6v13a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V6" /><path d="M10 11v5M14 11v5" /></>,
  bookmark: <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />,
  singlePage: <rect x="6" y="3.5" width="12" height="17" rx="2" />,
  scrollPages: <><rect x="6" y="2.5" width="12" height="8" rx="1.5" /><rect x="6" y="13.5" width="12" height="8" rx="1.5" /></>,
  spreadPages: <><rect x="2.5" y="4.5" width="8.5" height="15" rx="1.5" /><rect x="13" y="4.5" width="8.5" height="15" rx="1.5" /></>,
  expand: <><path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3" /></>,
  hand: <><path d="M18 11V6a1.5 1.5 0 0 0-3 0v4" /><path d="M15 10V4.5a1.5 1.5 0 0 0-3 0V10" /><path d="M12 9.5V5.5a1.5 1.5 0 0 0-3 0V12" /><path d="M9 11a1.5 1.5 0 0 0-3 0v4a6 6 0 0 0 12 0v-4a1.5 1.5 0 0 0-3 0" /></>,
  ruler: <><path d="M4 12h16" /><path d="M6 9v3M10 10v2M14 10v2M18 9v3" /></>,
  underline: <><path d="M6 4v6a6 6 0 0 0 12 0V4" /><path d="M4 20h16" /></>,
  laser: <><circle cx="12" cy="12" r="3" /><path d="M12 2v4M12 18v4M2 12h4M18 12h4M4.9 4.9l2.8 2.8M16.3 16.3l2.8 2.8M19.1 4.9l-2.8 2.8M7.7 16.3l-2.8 2.8" /></>,
  stamp: <><path d="M5 20h14" /><path d="M6 16h12l-1-4H7z" /><path d="M10 12V7a2 2 0 1 1 4 0v5" /></>,
  stylus: <><path d="m15 4 5 5L8 21H3v-5z" /><path d="m13 6 5 5" /><path d="M3 21l3-3" /></>,
  eyeLine: <><path d="M3 9h18M3 15h18" /><rect x="3" y="9" width="18" height="6" rx="1" fill="currentColor" fill-opacity=".18" /></>,
  text: <><path d="M5 6V4h14v2" /><path d="M12 4v16" /><path d="M8 20h8" /></>,
  translate: <><path d="m5 8 6 6" /><path d="m4 14 6-6 2-3" /><path d="M2 5h12" /><path d="M7 2h1" /><path d="m22 22-5-10-5 10" /><path d="M14 18h6" /></>,
  copy: <><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></>,
  volume: <><path d="M11 5 6 9H2v6h4l5 4V5z" /><path d="M15.5 8.5a5 5 0 0 1 0 7" /><path d="M19 5a10 10 0 0 1 0 14" /></>,
  move: <><path d="M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20" /></>,
};
export function Icon({ name, size = 20, ...rest }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" {...P} {...rest}>{ICONS[name] || ICONS.spark}</svg>;
}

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

/* ---------- toasts / floats / celebration (imperative, outside the tree) ---------- */
function host(id) { let el = document.getElementById(id); if (!el) { el = document.createElement('div'); el.id = id; document.body.appendChild(el); } return el; }
let toasts = [];
function drawToasts() { render(<div class="toasts" aria-live="polite">{toasts.map(t => <div class="toast" key={t.id}><span class="big">{t.glyph}</span><div><b>{t.title}</b>{t.sub && <small>{t.sub}</small>}</div></div>)}</div>, host('toasts-host')); }
export function toast(glyph, title, sub, ms = 3600) {
  const t = { id: Math.random(), glyph, title, sub };
  toasts = [...toasts, t].slice(-3); drawToasts();
  setTimeout(() => { toasts = toasts.filter(x => x !== t); drawToasts(); }, ms);
}
export function floatXp(n, at) {
  if (!n) return;
  const el = document.createElement('div');
  el.className = 'xp-float num';
  el.textContent = (n > 0 ? '+' : '') + AR(n) + ' XP';
  const r = at?.getBoundingClientRect?.();
  el.style.left = (r ? r.left + r.width / 2 - 30 : window.innerWidth / 2 - 30) + 'px';
  el.style.top = (r ? r.top - 8 : window.innerHeight - 160) + 'px';
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1300);
}
export function celebrate({ glyph, title, text, cta = 'تمام' }) {
  const el = host('celebrate-host');
  const close = () => render(null, el);
  render(<div class="overlay" onClick={e => e.target === e.currentTarget && close()}><div class="card celebrate" role="dialog" aria-modal="true"><span class="glyph">{glyph}</span><h2 class="display">{title}</h2><p class="muted">{text}</p><button class="btn primary lg" onClick={close} autoFocus>{cta}</button></div></div>, el);
}
