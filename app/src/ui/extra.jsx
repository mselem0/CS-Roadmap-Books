// Extra design-system pieces for M2 screens: Field, PushPage (in-tab pushed page), Menu (popover). Styles in ./extra.css.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon } from './icons.jsx';
import './extra.css';

const cx = (...a) => a.filter(Boolean).join(' ');

/** Labelled form control inside a sheet/page. `children` is the input/select/textarea. */
export function Field({ label, hint, children, class: c }) {
  return <label class={cx('fld', c)}><span class="fld-label">{label}</span>{children}{hint && <small class="fld-hint">{hint}</small>}</label>;
}
/** A field group that is not a single label (several buttons). */
export function FieldGroup({ label, hint, children, class: c }) {
  return <div class={cx('fld', c)} role="group" aria-label={typeof label === 'string' ? label : undefined}><span class="fld-label">{label}</span>{children}{hint && <small class="fld-hint">{hint}</small>}</div>;
}

/** Full-screen page that slides in over the tab (push), with a back button. Pair with history handling in the caller. */
export function PushPage({ title, onBack, backLabel = 'رجوع', trailing, children, class: c, ...rest }) {
  const [shown, setShown] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
    document.documentElement.classList.add('push-open');
    ref.current?.focus({ preventScroll: true });
    return () => { cancelAnimationFrame(id); document.documentElement.classList.remove('push-open'); };
  }, []);
  // Pop: slide out first, then let the caller unmount (instant under reduced motion).
  const leaving = useRef(false);
  const leave = () => {
    if (leaving.current) return; leaving.current = true; setShown(false);
    setTimeout(onBack, window.matchMedia?.('(prefers-reduced-motion:reduce)').matches ? 0 : 220);
  };
  return <div class={cx('push-page', shown && 'shown', c)} ref={ref} tabIndex={-1} onKeyDown={e => { if (e.key === 'Escape') leave(); }} {...rest}>
    <header class="push-bar">
      <button class="push-back" onClick={leave} aria-label={backLabel}><Icon name="back" size={20} /><span>{backLabel}</span></button>
      <h1 class="push-title">{title}</h1>
      <div class="push-trailing">{trailing}</div>
    </header>
    <div class="push-body">{children}</div>
  </div>;
}

/** Popover menu: a trigger icon button + a list of actions. items: [{ label, icon, onClick, group }] */
export function Menu({ label, icon = 'more', items, text }) {
  const [open, setOpen] = useState(false), ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const away = e => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const key = e => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } };
    document.addEventListener('pointerdown', away); document.addEventListener('keydown', key, true);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', key, true); };
  }, [open]);
  return <div class="menu" ref={ref}>
    {text ? <button class="menu-chip" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)}><span>{text}</span><Icon name="chevron" size={14} class="menu-chip-caret" /></button>
      : <button class="icon-btn" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)}><Icon name={icon} size={20} /></button>}
    {open && <ul class="menu-pop" role="menu">{items.map((it, i) => it.sep ? <li key={i} class="menu-sep" role="separator" /> : <li key={i} role="none"><button role="menuitem" onClick={() => { setOpen(false); it.onClick(); }}>{it.icon && <Icon name={it.icon} size={18} />}<span>{it.label}</span>{it.checked && <Icon name="check" size={16} class="menu-check" />}</button></li>)}</ul>}
  </div>;
}

/** Round icon button for nav bars. */
export function IconButton({ icon, label, onClick, tone, ...rest }) {
  return <button class={cx('icon-btn', tone)} aria-label={label} onClick={onClick} {...rest}><Icon name={icon} size={20} /></button>;
}
