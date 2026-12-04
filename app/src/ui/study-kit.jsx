// Study-workspace pieces: a non-modal bottom sheet with detents (the PDF behind it stays usable).
// Styles in ./study.css. Phone: peek / half / full. The caller decides when to render it (<1000px).
import { useRef, useState } from 'preact/hooks';
import { Icon } from './icons.jsx';
import { SegmentedControl } from './components.jsx';

const ORDER = ['peek', 'half', 'full'];

export function StudySheet({ detent = 'peek', onDetent, tabs, tab, onTab, status, label = 'لوحة المذاكرة', children }) {
  const start = useRef(null);
  const [dy, setDy] = useState(0);
  const idx = Math.max(0, ORDER.indexOf(detent));
  const step = d => onDetent(ORDER[Math.max(0, Math.min(ORDER.length - 1, idx + d))]);
  const down = e => { start.current = e.clientY; setDy(0); e.currentTarget.setPointerCapture?.(e.pointerId); };
  const move = e => { if (start.current != null) setDy(e.clientY - start.current); };
  const up = e => {
    if (start.current == null) return;
    const d = e.clientY - start.current; start.current = null; setDy(0);
    if (d < -36) step(1); else if (d > 36) step(-1); else step(idx === ORDER.length - 1 ? -1 : 1);
  };
  const pick = id => { onTab(id); if (detent === 'peek') onDetent('half'); };
  return (
    <section class={'study-sheet ' + detent + (start.current != null ? ' dragging' : '')} role="region" aria-label={label} style={start.current != null ? { '--drag': dy + 'px' } : undefined}>
      <div class="ss-head" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { start.current = null; setDy(0); }}>
        <span class="ss-grab" aria-hidden="true" />
      </div>
      <div class="ss-tabs">
        <SegmentedControl items={tabs} value={tab} onChange={pick} label="أقسام اللوحة" />
        {status && <span class="ss-status">{status}</span>}
        <button class="ss-toggle" onClick={() => onDetent(detent === 'peek' ? 'half' : 'peek')} aria-label={detent === 'peek' ? 'وسّع اللوحة' : 'صغّر اللوحة'} aria-expanded={detent !== 'peek'}><Icon name="chevron" size={18} style={{ transform: detent === 'peek' ? 'rotate(90deg)' : 'rotate(-90deg)' }} /></button>
      </div>
      <div class="ss-body" hidden={detent === 'peek'}>{children}</div>
    </section>
  );
}
