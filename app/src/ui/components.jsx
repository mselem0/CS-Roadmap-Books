// Design-system components. Plain Preact, no deps. Styles in ./components.css (logical properties only).
import { createContext } from 'preact';
import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import { Icon } from './icons.jsx';
import { bidiSegments } from '../lib/bidi.js';

const cx = (...a) => a.filter(Boolean).join(' ');

/** Bidi-safe text: Latin/code runs inside Arabic text are isolated LTR. Never wrap mixed text in a bare <bdi>
    (it auto-detects direction from the first strong char, so "C++: تثبيت" would go LTR). */
export function Bx({ t }) {
  return <>{bidiSegments(t).map((x, i) => x.ltr ? <bdi key={i} dir="ltr">{x.text}</bdi> : x.text)}</>;
}
/** Strings (and numbers) get bidi isolation; elements pass through untouched. */
export const bx = x => (typeof x === 'string' ? <Bx t={x} /> : x);

/* ---- NavBar: compact bar + large title that collapses on scroll ---- */
export function useScrolled(threshold = 24) {
  const [on, set] = useState(false);
  useEffect(() => {
    let raf = 0;
    const f = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => set(window.scrollY > threshold)); };
    f(); window.addEventListener('scroll', f, { passive: true });
    return () => { window.removeEventListener('scroll', f); cancelAnimationFrame(raf); };
  }, [threshold]);
  return on;
}
/** true once scrolled down past `threshold`; flips back to false on any upward scroll (rAF, direction-tracking). */
export function useScrollCompact(threshold = 60) {
  const [on, set] = useState(false);
  useEffect(() => {
    let raf = 0, last = window.scrollY;
    const f = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => {
      const y = window.scrollY, d = y - last;
      if (y <= threshold) set(false);
      else if (d > 4) set(true);
      else if (d < -4) set(false);
      if (Math.abs(d) > 4) last = y;
    }); };
    window.addEventListener('scroll', f, { passive: true });
    return () => { window.removeEventListener('scroll', f); cancelAnimationFrame(raf); };
  }, [threshold]);
  return [on, set];
}
export function Avatar({ onClick, label = 'حسابك' }) {
  return <button class="avatar" onClick={onClick} aria-label={label}><Icon name="user" size={20} /></button>;
}
export function BackButton({ label = 'رجوع', onClick }) {
  return <button class="nav-back" onClick={onClick} aria-label={label}><Icon name="back" size={20} /><span>{bx(label)}</span></button>;
}
/** Push-stack page: remounts on `k` and slides in from the push side (RTL: from the left) or the pop side. `depth` orders the stack. */
export function RouteView({ k, depth = 0, children }) {
  const r = useRef({ k, depth, dir: 'none' });
  if (r.current.k !== k) r.current = { k, dir: depth === r.current.depth ? 'none' : depth > r.current.depth ? 'push' : 'pop', depth };
  return <div class="route-view" data-dir={r.current.dir} key={k}>{children}</div>;
}
/** Content (e.g. the running-timer pill) every NavBar shows next to its trailing items. Provided once by the app shell. */
export const NavExtra = createContext(null);
/** Compact running-timer pill. tone: '' | 'paused' | 'over'. */
export function TimerPill({ text, tone = '', label, onClick }) {
  return <button class={cx('timer-pill', tone)} onClick={onClick} aria-label={label}><Icon name="clock" size={15} /><bdi dir="ltr" class="num">{text}</bdi></button>;
}
export function NavBar({ title, leading, trailing, large = true, onAvatar }) {
  const collapsed = useScrolled(large ? 28 : 0), extra = useContext(NavExtra);
  return <>
    <header class={cx('navbar', (collapsed || !large) && 'is-collapsed')}>
      <div class="navbar-bar">
        <div class="navbar-side">{leading}</div>
        <div class="navbar-title" aria-hidden={large ? 'true' : undefined}>{bx(title)}</div>
        <div class="navbar-side end">{extra}{trailing}{onAvatar && <Avatar onClick={onAvatar} />}</div>
      </div>
    </header>
    {large && <h1 class="large-title">{bx(title)}</h1>}
  </>;
}
/** Screen frame: nav bar + content column. */
export function Page({ title, leading, trailing, onAvatar, large = true, wide, children, ...rest }) {
  return <><NavBar title={title} leading={leading} trailing={trailing} onAvatar={onAvatar} large={large} /><main class={cx('page', wide && 'page-wide')} id="main" {...rest}>{children}</main></>;
}

/* ---- TabBar / Sidebar ---- */
export function TabBar({ tabs, current, onSelect }) {
  const [compact, setCompact] = useScrollCompact(60);
  return <nav class={cx('tabbar', compact && 'is-compact')} aria-label="الشاشات" onFocusIn={() => setCompact(false)}>{tabs.map(t => <button key={t.id} aria-current={current === t.id ? 'page' : undefined} onClick={() => onSelect(t.id)}><Icon name={t.icon} size={24} /><span>{t.label}</span></button>)}</nav>;
}
export function Sidebar({ tabs, current, onSelect, onAccount, status, timer }) {
  return <aside class="sidebar">
    <div class="sidebar-brand"><span class="seal-mark" aria-hidden="true">ر</span><b>رحلتي</b></div>
    <nav aria-label="الشاشات">{tabs.map(t => <button key={t.id} aria-current={current === t.id ? 'page' : undefined} onClick={() => onSelect(t.id)}><Icon name={t.icon} size={22} /><span>{t.label}</span></button>)}</nav>
    {timer && <div class="sidebar-timer">{timer}</div>}
    <div class="sidebar-foot"><button onClick={onAccount}><Icon name="user" size={22} /><span>حسابك</span></button>{status && <small role="status">{status}</small>}</div>
  </aside>;
}

/* ---- Bidi-safe text ----
   Mixed Arabic / Latin / digit runs reorder badly when they share one bidi paragraph ("0 من 1 س 30 د" reads "101").
   `Parts` isolates each piece in its own <bdi> and joins them with a visible dot. Falsy pieces are dropped. */
export function Parts({ children }) {
  const items = (Array.isArray(children) ? children : [children]).flat().filter(x => x !== false && x != null && x !== '');
  return <>{items.map((x, i) => <span key={i}>{i > 0 && <span class="dot" aria-hidden="true" />}<bdi dir="rtl">{bx(x)}</bdi></span>)}</>;
}
/** A "done / total" counter: always left-to-right, like "3/6". */
export const Frac = ({ a, b }) => <bdi dir="ltr" class="frac">{a}/{b}</bdi>;

/* ---- Lists ---- */
export function ListSection({ header, footer, children, class: c }) {
  return <section class={cx('list-section', c)}>{header && <h2 class="list-header">{bx(header)}</h2>}<ul class="list">{children}</ul>{footer && <p class="list-footer">{bx(footer)}</p>}</section>;
}
export function ListRow({ icon, tone, title, subtitle, value, chevron, onClick, href, toggle, destructive, leading, trailing, selected, hitClass, ...rest }) {
  if (Array.isArray(subtitle)) subtitle = <Parts>{subtitle}</Parts>;
  const body = <>
    {(icon || leading) && <span class={cx('row-icon', tone)}>{leading || <Icon name={icon} size={20} />}</span>}
    <span class="row-main"><span class="row-title">{bx(title)}</span>{subtitle && <span class="row-sub">{bx(subtitle)}</span>}</span>
    {value != null && <span class="row-value">{bx(value)}</span>}
    {trailing}
    {toggle && <span class={cx('switch', toggle.checked && 'on')} aria-hidden="true"><i /></span>}
    {selected && <Icon name="check" size={18} class="row-check" />}
    {chevron && <Icon name="chevron" size={16} class="row-chev" />}
  </>;
  if (href) return <li class={cx('row', destructive && 'destructive')}><a class={cx("row-hit", hitClass)} href={href} target="_blank" rel="noopener noreferrer" {...rest}>{body}</a></li>;
  if (toggle) return <li class={cx('row', destructive && 'destructive')}><button type="button" role="switch" aria-checked={Boolean(toggle.checked)} class="row-hit" onClick={() => toggle.onChange(!toggle.checked)} {...rest}>{body}</button></li>;
  if (onClick) return <li class={cx('row', destructive && 'destructive')}><button type="button" class={cx("row-hit", hitClass)} onClick={onClick} {...rest}>{body}</button></li>;
  return <li class={cx('row', destructive && 'destructive')}><div class="row-hit static" {...rest}>{body}</div></li>;
}

/* ---- Card, Button, Badge, EmptyState ---- */
export function Card({ children, class: c, as: Tag = 'section', ...rest }) { return <Tag class={cx('ui-card', c)} {...rest}>{children}</Tag>; }
export function Button({ variant = 'filled', tone, size, block, icon, children, class: c, type = 'button', ...rest }) {
  return <button type={type} class={cx('btn-ui', variant, tone, size, block && 'block', c)} {...rest}>{icon && <Icon name={icon} size={size === 'lg' ? 22 : 18} />}{bx(children)}</button>;
}
export const Badge = ({ tone = 'neutral', children }) => <span class={cx('badge', tone)}>{children}</span>;
export function EmptyState({ icon = 'spark', title, text, action }) {
  return <div class="empty-state"><span class="empty-icon"><Icon name={icon} size={30} /></span><h3>{bx(title)}</h3>{text && <p>{bx(text)}</p>}{action}</div>;
}

/* ---- Controls ---- */
export function SegmentedControl({ items, value, onChange, label }) {
  return <div class="segmented" role="group" aria-label={label}>{items.map(i => <button key={i.id} aria-pressed={value === i.id} class={value === i.id ? 'on' : ''} onClick={() => onChange(i.id)}>{i.label}</button>)}</div>;
}
export function SearchField({ value, onInput, placeholder = 'بحث', label = 'بحث', ...rest }) {
  return <label class="searchfield"><Icon name="search" size={18} /><input type="search" aria-label={label} value={value} placeholder={placeholder} onInput={e => onInput(e.currentTarget.value)} {...rest} />{value && <button type="button" class="clear" aria-label="مسح" onClick={() => onInput('')}><Icon name="close" size={14} /></button>}</label>;
}

/* ---- ProgressRing ---- */
export function ProgressRing({ value = 0, size = 96, stroke = 9, tone, children, label }) {
  const v = Math.max(0, Math.min(1, value)), r = (size - stroke) / 2, c = 2 * Math.PI * r;
  return <div class={cx('ring', tone)} style={{ width: size + 'px', height: size + 'px' }} role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(v * 100)} aria-label={label}>
    <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden="true">
      <circle class="ring-track" cx={size / 2} cy={size / 2} r={r} fill="none" stroke-width={stroke} />
      <circle class="ring-fill" cx={size / 2} cy={size / 2} r={r} fill="none" stroke-width={stroke} stroke-linecap="round" stroke-dasharray={c} stroke-dashoffset={c * (1 - v)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
    </svg>
    <div class="ring-center">{children}</div>
  </div>;
}

/* ---- Sheet: bottom sheet with detents on phones, modal (or side panel) on large screens ---- */
const DETENTS = { peek: .32, half: .58, full: .94 };
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])';
const reduced = () => window.matchMedia?.('(prefers-reduced-motion:reduce)').matches;
const isLarge = () => window.matchMedia?.('(min-width:700px)').matches;

export function Sheet({ open, onClose, title, detents = ['full'], initial, variant = 'modal', children }) {
  const [mounted, setMounted] = useState(open), [shown, setShown] = useState(false);
  const [detent, setDetent] = useState(initial || detents.at(-1));
  const [drag, setDrag] = useState(null); // px offset while dragging
  const ref = useRef(null), startY = useRef(null), last = useRef(null);
  useEffect(() => {
    if (open) { setMounted(true); setDetent(initial || detents.at(-1)); const id = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true))); return () => cancelAnimationFrame(id); }
    setShown(false);
    const t = setTimeout(() => setMounted(false), reduced() ? 0 : 320);
    return () => clearTimeout(t);
  }, [open]);
  useEffect(() => {
    if (!mounted || !open) return;
    const prev = document.activeElement;
    document.documentElement.classList.add('sheet-open');
    setTimeout(() => ref.current?.focus(), 30);
    return () => { document.documentElement.classList.remove('sheet-open'); prev?.focus?.(); };
  }, [mounted && open]);
  if (!mounted) return null;
  const fullH = DETENTS.full, h = d => DETENTS[d] ?? DETENTS.full;
  const offsetFor = d => (1 - h(d) / fullH) * 100; // % of own height to push down
  const key = e => {
    if (e.key === 'Escape') { e.stopPropagation(); onClose(); return; }
    if (e.key !== 'Tab') return;
    const els = [...ref.current.querySelectorAll(FOCUSABLE)].filter(x => x.offsetParent !== null);
    if (!els.length) { e.preventDefault(); return; }
    const first = els[0], lastEl = els.at(-1);
    if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) { e.preventDefault(); lastEl.focus(); }
    else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); first.focus(); }
  };
  const down = e => { if (isLarge()) return; startY.current = e.clientY; last.current = { y: e.clientY, t: performance.now(), v: 0 }; e.currentTarget.setPointerCapture?.(e.pointerId); setDrag(0); };
  const move = e => {
    if (startY.current == null) return;
    const now = performance.now(), l = last.current;
    last.current = { y: e.clientY, t: now, v: (e.clientY - l.y) / Math.max(1, now - l.t) };
    const full = ref.current.offsetHeight, base = offsetFor(detent) / 100 * full;
    setDrag(Math.max(-base, e.clientY - startY.current));
  };
  const up = () => {
    if (startY.current == null) return;
    const full = ref.current.offsetHeight, base = offsetFor(detent) / 100 * full, pos = base + (drag || 0) + (last.current?.v || 0) * 160;
    startY.current = null; setDrag(null);
    const cands = [...detents.map(d => [d, offsetFor(d) / 100 * full]), ['close', full]];
    const best = cands.sort((a, b) => Math.abs(a[1] - pos) - Math.abs(b[1] - pos))[0][0];
    if (best === 'close') onClose(); else setDetent(best);
  };
  const base = shown ? offsetFor(detent) : 100;
  const style = !isLarge() ? { transform: `translateY(calc(${base}% + ${drag || 0}px))`, transition: drag != null ? 'none' : undefined, height: `${fullH * 100}dvh` } : undefined;
  return <div class={cx('sheet-root', variant, shown && 'shown')} onKeyDown={key}>
    <div class="sheet-scrim" onClick={onClose} />
    <div class="sheet" ref={ref} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} style={style}>
      <div class="sheet-head" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <span class="sheet-grab" aria-hidden="true" />
        <div class="sheet-bar"><h2>{bx(title)}</h2><button class="sheet-close" onClick={onClose} aria-label="إغلاق" onPointerDown={e => e.stopPropagation()}><Icon name="close" size={16} /></button></div>
      </div>
      <div class="sheet-body">{children}</div>
    </div>
  </div>;
}
